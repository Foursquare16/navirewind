// Loads the report, asks about sound and starts the story.

import { showCard } from "./card.js";
import { startStory } from "./controls.js";
import { fillSlides, formatDate } from "./fill.js";
import { copyTemplates, find, setText } from "./page.js";
import { makeTapes } from "./paths.js";
import { goBack, makeSlides } from "./slides.js";
import { startSound } from "./sound.js";

async function loadReport() {
  const response = await fetch("report.json");
  if (!response.ok) throw new Error(`report.json: ${response.status}`);
  return response.json();
}

function showMessage(title, detail) {
  setText("#message h1", title);
  setText("#message p", detail);
}

function start(ids, report, muted) {
  startSound(muted);
  find("#start").hidden = true;
  startStory(makeSlides(ids, makeTapes(ids, report)), goBack, () => showCard(report));
}

copyTemplates();

try {
  const report = await loadReport();
  document.title = `${report.username}’s ${report.year} in music`;

  if (report.total_plays > 0) {
    // The tape is fitted round the text and the card is a canvas, so the font has to be there first.
    // If it is blocked, the story uses the system's font.
    await Promise.allSettled([document.fonts.load("400 1em 'Google Sans Flex'"), document.fonts.load("800 1em 'Google Sans Flex'")]);
    const ids = fillSlides(report);
    find("#message").hidden = true;
    find("#start").hidden = false;
    find("#with-sound").addEventListener("click", () => start(ids, report, false));
    find("#without-sound").addEventListener("click", () => start(ids, report, true));
  } else if (report.recording_started) {
    showMessage(
      `No plays in ${report.year}`,
      `${report.username}’s history starts on ${formatDate(report.recording_started)}. Try another year.`,
    );
  } else {
    showMessage("No plays yet", `Play some music as ${report.username}, then take a new snapshot.`);
  }
} catch (error) {
  console.error(error);
  showMessage("Your year did not load", "Check that navirewind is still running, then reload this page.");
}
