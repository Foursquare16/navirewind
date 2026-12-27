// The share card: one picture of the whole year, drawn on a canvas.

import { minutesUnit, number, playCount, sinceText } from "./fill.js";
import { find } from "./page.js";
import { drawTape, points } from "./tape.js";

const WIDTH = 1080;
const HEIGHT = 1920;
const UNIT = WIDTH / 390; // Like the slides, the card is drawn on a sheet 390 wide. It is 693 tall.
const LEFT = 30;
const ROOM = 330; // Width for text.

const PAPER = "#d9e5e6";
const INK = "#2a1a40";
const RED = "#d8401b";
const YELLOW = "#f7b500";
const BLUE = "#2f9fd0";
const TAPE = "#8a4b35";
const GROOVE = "#6d3626";

const REEL = { x: 195, y: 672, radius: 205 };

/// Shows the finished picture and waits until it is closed.
export async function showCard(report) {
  const dialog = find("#card");
  const closed = new Promise((resolve) => dialog.addEventListener("close", resolve, { once: true }));
  dialog.showModal();

  const image = find("img", dialog);
  if (!image.src) {
    await document.fonts.load("800 1em 'Google Sans Flex'"); // A canvas does not wait for a font.
    image.src = drawCard(report).toDataURL("image/png");
    image.alt = describe(report);
    const link = find("a", dialog);
    link.href = image.src;
    link.download = `navirewind-${report.year}.png`;
  }
  await closed;
}

function describe(report) {
  const names = (list) => list.map(({ name }) => name).join(", ");
  return [
    `${report.username}’s ${report.year} in music`,
    sinceText(report),
    `${number(report.estimated_minutes)} ${minutesUnit(report.estimated_minutes)}, ${playCount(report.total_plays)}`,
    report.top_artists.length > 0 && `Top artists: ${names(report.top_artists)}`,
    report.top_songs.length > 0 && `Top songs: ${names(report.top_songs)}`,
  ]
    .filter(Boolean)
    .join(". ");
}

export function drawCard(report) {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext("2d");
  context.scale(UNIT, UNIT);
  context.fillStyle = PAPER;
  context.fillRect(0, 0, 390, HEIGHT / UNIT);

  let y = write(context, `${report.username}’s`, 38, { size: 29, min: 19 });
  y = write(context, `${report.year} in music`, y, { size: 29 });
  if (report.partial_year) y = write(context, sinceText(report), y + 2, { size: 14, weight: 600 });

  const lists = [
    { title: "Top artists", items: report.top_artists },
    { title: "Top songs", items: report.top_songs, by: report.top_songs[0]?.artist },
  ].filter(({ items }) => items.length > 0);
  const top = y + 9;
  const dividers = drawLists(context, lists, top + 16);

  drawTape(context, layTape(top, dividers), [6, 7]);
  drawReel(context, report);
  return canvas;
}

/// Draws the lists below each other and returns the height of the line between them, if any.
function drawLists(context, lists, top) {
  const bottom = REEL.y - REEL.radius - 12;
  const gap = 26; // Between two lists. The tape runs through it.
  const label = 17;
  const others = lists.reduce((sum, { items }) => sum + items.length - 1, 0);
  const row = others > 4 ? 22 : 29;
  const used = others * row + lists.reduce((sum, { by }) => sum + label + (by ? 20 : 0), 0) + gap * (lists.length - 1);
  const room = (bottom - top - used) / lists.length; // For the name of each number 1.

  const dividers = [];
  let y = top;
  for (const { title, items, by } of lists) {
    if (y > top) {
      dividers.push(y + 8);
      y += gap;
    }
    y = write(context, title, y, { size: 14, weight: 600, height: label });
    // One line, unless two lines can be larger.
    const first = [1, 2]
      .map((lines) => fit(context, items[0].name, { size: Math.min(56, (room - 3) / lines / 1.06), min: 16, lines }))
      .reduce((one, two) => (one.cut || two.size > one.size ? two : one));
    const height = first.lines.length * first.size * 1.06;
    y = paint(context, first, y + (room - height) / 2) + (room - height) / 2;
    if (by) y = write(context, by, y, { size: 15, min: 13, weight: 600, height: 20 });
    items.slice(1).forEach(({ name }, index) => {
      write(context, String(index + 2), y, { size: row * 0.77, color: RED, height: row });
      y = write(context, name, y, { size: row * 0.77, min: 14, x: LEFT + 22, height: row });
    });
  }
  return dividers;
}

// Under the title, down the right side, back between the lists and down the left side to the reel.
function layTape(top, dividers) {
  let path = `M -20 ${top} L 346 ${top} C 366 ${top} 375 ${top + 8} 375 ${top + 28}`;
  for (const y of dividers) {
    path += ` L 375 ${y - 28} C 375 ${y - 8} 366 ${y} 346 ${y} L 38 ${y} C 18 ${y} 9 ${y + 8} 9 ${y + 28}`;
  }
  return points(`${path} L ${dividers.length % 2 ? 9 : 375} ${REEL.y - 80}`);
}

function drawReel(context, report) {
  const { x, y, radius } = REEL;
  const disc = (size, color) => {
    context.beginPath();
    context.arc(x, y, size, 0, 2 * Math.PI);
    context.fillStyle = color;
    context.fill();
  };
  disc(radius, TAPE);
  context.strokeStyle = GROOVE;
  context.lineWidth = 1.4;
  for (let groove = radius - 6; groove > radius - 32; groove -= 6) {
    context.beginPath();
    context.arc(x, y, groove, 0, 2 * Math.PI);
    context.stroke();
  }
  [BLUE, YELLOW, RED, INK].forEach((color, index) => disc(radius - 32 - index * 13, color));

  const middle = { align: "center", x, color: "#fff" };
  let at = write(context, number(report.estimated_minutes), 566, { ...middle, size: 54, min: 24, width: 172 });
  at = write(context, minutesUnit(report.estimated_minutes), at - 1, { ...middle, size: 21, weight: 700 });
  write(context, playCount(report.total_plays), at + 1, { ...middle, size: 17, weight: 700, color: YELLOW });
  write(context, "navirewind", 670, { ...middle, size: 13, weight: 700 });
}

/* Text. A canvas cannot wrap or shorten it, so that happens here. */

const setFont = (context, size, weight) =>
  (context.font = `${weight} ${size}px "Google Sans Flex", system-ui, sans-serif`);

// Whole letters: an emoji or a Korean syllable can be several characters.
const letters = (text) => [...new Intl.Segmenter().segment(text)].map(({ segment }) => segment);

const NO_SPACES = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

/// Breaks at spaces. A word wider than a line breaks anywhere. In Chinese and Japanese that is
/// normal, but in other languages it counts as broken.
function wrap(context, text, width) {
  const fits = (line) => context.measureText(line.trimEnd()).width <= width;
  const lines = [""];
  let broken = false;
  for (const word of text.split(/(?<=\s)/)) {
    if (fits(lines.at(-1) + word)) {
      lines[lines.length - 1] += word;
      continue;
    }
    if (lines.at(-1)) lines.push("");
    for (const letter of letters(word)) {
      if (lines.at(-1) && !fits(lines.at(-1) + letter)) {
        lines.push("");
        broken ||= !NO_SPACES.test(letter);
      }
      lines[lines.length - 1] += letter;
    }
  }
  return { lines: lines.map((line) => line.trim()), broken };
}

/// Finds the largest size at which the text fits. At the smallest one it ends in an ellipsis.
function fit(context, text, { size, min = size, lines: most = 1, width = ROOM, weight = 800 }) {
  for (let at = size; ; at = Math.max(at - 1, min)) {
    setFont(context, at, weight);
    const { lines, broken } = wrap(context, text, width);
    const cut = lines.length > most;
    if ((!cut && !broken) || at <= min) {
      if (cut) {
        const end = letters(lines[most - 1]);
        while (end.length > 0 && context.measureText(`${end.join("").trimEnd()}…`).width > width) end.pop();
        lines.splice(most - 1, Infinity, `${end.join("").trimEnd()}…`);
      }
      return { lines, cut, size: at, weight };
    }
  }
}

function paint(context, { lines, size, weight }, top, { x = LEFT, color = INK, align = "left" } = {}) {
  setFont(context, size, weight);
  context.fillStyle = color;
  context.textAlign = align;
  lines.forEach((line, index) => {
    context.direction = /^\P{L}*[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(line) ? "rtl" : "ltr";
    context.fillText(line, x, top + size * (0.86 + index * 1.06));
  });
  return top + lines.length * size * 1.06;
}

/// Writes one line and returns where the next one starts, `height` further down if it is given.
function write(context, text, top, { height, ...options }) {
  const width = options.width ?? (options.x && options.align !== "center" ? LEFT + ROOM - options.x : ROOM);
  const block = fit(context, text, { ...options, width });
  const middle = height ? (height - block.size * 1.06) / 2 : 0;
  const end = paint(context, block, top + middle, options);
  return height ? top + height : end;
}
