// Plays the demo in real browsers. The browser gets the made-up report, changed where a test needs it.

import { expect, test } from "@playwright/test";

const SLIDES = ["intro", "minutes", "songs", "artist", "albums", "genres", "days", "hours", "summary"];

let errors;
test.beforeEach(({ page }) => {
  errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
});
test.afterEach(() => expect(errors).toEqual([]));

async function start(page, { changes = {}, button = "#without-sound" } = {}) {
  await page.route("**/report.json", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ json: { ...(await response.json()), ...changes } });
  });
  await page.goto("/");
  await page.click(button);
}

// While one slide changes into the next, both are visible.
const expectSlide = (page, id) => expect(page.locator("section:not([hidden], .leaving)")).toHaveId(id);

async function goTo(page, id) {
  for (const next of SLIDES.slice(1, SLIDES.indexOf(id) + 1)) {
    await page.keyboard.press("ArrowRight");
    await expectSlide(page, next);
  }
}

test("goes through every slide and rewinds to the first", async ({ page }) => {
  await start(page);
  await expectSlide(page, "intro");
  await goTo(page, "summary");
  await page.click("#rewind");
  await expectSlide(page, "intro");
});

test("opens the share card and goes back to the story", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await start(page);
  await goTo(page, "summary");
  await page.click("#save");
  const picture = page.getByRole("img", { name: "demo-user’s 2026 in music" });
  await expect(picture).toBeVisible();
  expect(await picture.evaluate((image) => [image.naturalWidth, image.naturalHeight])).toEqual([1080, 1920]);
  await page.getByRole("button", { name: "Close" }).click();
  await expect(picture).toBeHidden();
  await expect(page.locator("#save")).toBeFocused();
});

test("shows when the history starts only if that is during the year", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const [recording_started, text] of [
    ["2026-09-10", "Recorded since 10 September 2026"],
    ["2025-12-03", ""],
  ]) {
    await start(page, { changes: { recording_started, partial_year: true } });
    await expect(page.locator("#intro .since")).toHaveText(text);
  }
});

test("starts when the browser blocks the font", async ({ page }) => {
  await page.route("**/*.woff2", (route) => route.abort());
  await start(page);
  await expectSlide(page, "intro");
});

test("moves on after a pause at the very end of a slide", async ({ page }) => {
  await start(page);
  await goTo(page, "minutes");
  await page.evaluate(async () => {
    const pause = document.querySelector("#pause");
    const timer = document.getAnimations().find(({ effect }) => effect.target.matches(".progress i"));
    pause.click();
    await timer.ready;
    timer.currentTime = timer.effect.getComputedTiming().endTime;
    pause.click();
  });
  await expectSlide(page, "songs");
});

test("shows the whole tape after switching to reduced motion", async ({ page }) => {
  await start(page);
  await goTo(page, "minutes");
  await expect(page.locator("#intro")).toBeHidden(); // Its tape has been wound in.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.keyboard.press("ArrowLeft");
  await expectSlide(page, "intro");
  const isPainted = (canvas) =>
    canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data.some((value) => value > 0);
  await expect.poll(() => page.locator("#intro .tape-back").evaluate(isPainted)).toBe(true);
});

test("makes no sound when started without it", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  // Renders the same sounds into memory, where they can be measured.
  await page.addInitScript(() => {
    window.AudioContext = function () {
      window.recording = new OfflineAudioContext(1, 44100, 44100);
      window.recording.resume = window.recording.suspend = async () => {};
      return window.recording;
    };
  });
  const loudest = () =>
    page.evaluate(async () => {
      const samples = (await window.recording.startRendering()).getChannelData(0);
      return samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);
    });
  await start(page, { button: "#with-sound" });
  expect(await loudest()).toBeGreaterThan(0);
  await start(page, { button: "#without-sound" });
  expect(await loudest()).toBe(0);
});

test("tells a screen reader about the slides you move to, not about those from the timer", async ({ page }) => {
  await start(page);
  const main = page.locator("main");
  await goTo(page, "minutes");
  await expect(main).toHaveAttribute("aria-live", "polite");
  await page.evaluate(() =>
    document
      .getAnimations()
      .find(({ effect }) => effect.target.matches(".progress i"))
      .finish(),
  );
  await expectSlide(page, "songs");
  await expect(main).toHaveAttribute("aria-live", "off");
  await page.keyboard.press("ArrowRight");
  await expectSlide(page, "artist");
  await expect(main).toHaveAttribute("aria-live", "polite");
});

for (const name of [
  "The Three Word Trio",
  "The Honourable Society of Midnight Gardeners & Friends Orchestra",
  "夜明けの喫茶店で君を待つ星屑郵便局と青い自転車の楽団",
]) {
  test(`shows the whole name of ${name}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const { top_artists: others } = await (await page.request.get("/report.json")).json();
    await start(page, { changes: { top_artists: [{ name, plays: 1234 }, ...others.slice(1)] } });
    await goTo(page, "artist");
    const label = page.locator("#artist .sticker .name");
    // In parts of a letter. Tall letters may reach a little out of the box.
    const cut = (element) => (element.scrollHeight - element.clientHeight) / parseFloat(getComputedStyle(element).fontSize);
    await expect.poll(() => label.evaluate(cut)).toBeLessThan(0.1);
    expect(await label.evaluate((element) => parseFloat(getComputedStyle(element).fontSize))).toBeGreaterThan(24);
  });
}

for (const hour of [0, 23]) {
  test(`keeps the label of hour ${hour} on the screen`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await start(page, { changes: { plays_by_hour: Array.from({ length: 24 }, (_, index) => (index === hour ? 9 : 1)) } });
    await goTo(page, "hours");
    const { x, width } = await page.locator("#hours .rider span").boundingBox();
    expect(x).toBeGreaterThan(0);
    expect(x + width).toBeLessThan(390);
  });
}
