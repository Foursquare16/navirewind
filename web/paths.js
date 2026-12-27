// Where the tape runs on each slide, on a sheet 390 wide.

import { find, findAll } from "./page.js";
import { join, makeTape, points } from "./tape.js";

const BACK = 0; // Tape layers: behind the objects and in front of them.
const FRONT = 1;

// Every digit is one line on a sheet 80 wide and 160 tall, so the tape can write any year in one go.
const DIGITS = [
  "M 2 96 C 2 40 16 0 42 0 C 68 0 80 40 80 80 C 80 128 66 160 42 160 C 14 160 0 124 4 70 C 8 26 24 0 52 6",
  "M 12 54 C 30 42 42 22 46 0 L 46 128 C 46 156 56 162 78 156",
  "M 4 40 C 10 -12 78 -14 78 38 C 78 86 22 118 6 156 C 22 142 44 162 78 156",
  "M 6 26 C 18 -10 74 -8 72 34 C 70 62 46 70 30 70 C 60 68 80 84 78 110 C 74 152 18 154 6 122 C -6 150 14 176 46 172 C 62 170 74 164 86 156",
  "M 42 2 C 32 40 14 84 2 106 L 80 106 C 88 106 88 100 80 100 L 64 100 L 62 44 L 58 50 L 58 136 C 58 158 72 162 86 156",
  "M 10 6 L 72 2 C 84 2 84 10 72 10 L 16 12 C 14 30 10 50 10 66 C 30 48 80 52 78 100 C 76 148 22 154 6 122 C -6 150 14 176 46 172 C 62 170 74 164 86 156",
  "M 4 112 C 14 66 78 66 78 114 C 78 168 4 172 2 112 C 2 60 36 20 70 0",
  "M 4 12 C 24 4 50 10 74 4 C 60 40 36 90 32 140 C 30 166 56 164 84 156",
  "M 76 124 C 76 84 10 74 10 36 C 10 -12 72 -12 72 36 C 72 74 4 84 4 124 C 4 172 76 172 76 124",
  "M 4 60 C 4 -14 74 -14 74 42 C 74 94 8 96 6 46 C 6 2 70 -6 76 40 C 80 80 72 118 74 140 C 76 160 84 162 92 156",
];

// At the end of a year nothing follows, so this 6 can finish inside itself like a written one.
const LAST_SIX = "M 2 112 C 2 60 36 20 70 0 C 46 24 12 62 7 112 C 6 172 78 172 78 114 C 78 68 24 66 14 108";

// The points that write `year` with its top left corner at x, y.
function writeYear(year, { x, y, scale, gap }) {
  let line = [];
  [...String(year)].forEach((digit, index, all) => {
    const shape = digit === "6" && index === all.length - 1 ? LAST_SIX : DIGITS[digit];
    const next = points(shape).map(([px, py]) => [x + index * (80 * scale + gap) + px * scale, y + py * scale]);
    line = line.length ? [...line, ...join(line, next), ...next] : next;
  });
  return line;
}

/// Makes the tape of every slide in `ids` that has one.
export function makeTapes(ids, report) {
  const makers = {
    intro: () => layYear("#intro", report.year),
    minutes: () => makeTape(findAll("#minutes canvas"), [8, 9], layMinutes),
    songs: () => makeTape(findAll("#songs canvas"), [6, 7], laySongs),
    artist: () => makeTape(findAll("#artist canvas"), [8, 10], layArtist),
    albums: () => makeTape(findAll("#albums canvas"), [8, 5], layAlbums),
    genres: () => makeTape(findAll("#genres canvas"), [4, -21], layGenres),
    days: () => makeTape(findAll("#days canvas"), [7, 9], layDays),
    hours: () => makeTape(findAll("#hours canvas"), [-9, 13], (place) => ({ pieces: [{ layer: BACK, line: hoursLine(place) }] })),
    summary: () => layYear("#summary", report.year),
  };
  return Object.fromEntries(ids.map((id) => [id, makers[id]()]));
}

// Out of the lid, round the side of the player and up into the year. The two layers overlap
// beside the player, so no gap opens between them when the camera turns.
const layYear = (slide, year) =>
  makeTape(findAll(`${slide} canvas`), [13, 11], (place) => {
    const digits = writeYear(year, { x: 36, y: 12, scale: 0.86, gap: 13 });
    const [startX, startY] = digits[0];
    const { y: top, height } = place(find(`${slide} .player`));
    return {
      pieces: [
        { layer: FRONT, line: points(`M 48 ${top + 128} C 20 ${top + 134} 3 ${top + 110} 3 ${top + 70} L 3 ${top - 22}`) },
        { layer: BACK, line: points(`M 3 ${top + 14} L 3 ${top - 22} C 3 ${top - 60} 12 ${startY + 50} ${startX - 9} ${startY + 22} L ${startX} ${startY}`) },
        { layer: BACK, line: digits },
      ],
      shadow: [20, top, 350, height],
    };
  });

// In from the left, behind the counter, down the right side and on to the big reel.
function layMinutes(place) {
  const block = place(find("#minutes .block"));
  const reel = place(find("#minutes .big-reel"));
  const middle = block.y + block.height / 2;
  const radius = reel.width / 2;
  // The tape has to meet the reel's edge in the direction that the edge moves.
  const angle = Math.acos(Math.min(175 / radius, 0.8));
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  const x = reel.x + radius + radius * cos;
  const y = reel.y + radius - radius * sin;
  return {
    pieces: [
      { layer: BACK, line: points(`M -20 ${middle} L 346 ${middle}`) },
      { layer: FRONT, line: points(`M 346 ${middle} C 366 ${middle} 364 ${middle + 16} 364 ${middle + 40} L 364 ${y - 90} C 364 ${y - 50} ${x - sin * 30} ${y - cos * 30} ${x} ${y}`) },
    ],
  };
}

// Starts hidden behind the lowest case, then is laced round the pile: behind a case, then back
// along the gap above it.
function laySongs(place) {
  const pieces = [];
  for (const element of findAll("#songs .case").reverse()) {
    const { y: top, height } = place(element);
    const middle = top + height / 2 - 4;
    const gap = top - 9;
    const before = pieces.at(-1)?.line.at(-1)[1];
    const start = pieces.length
      ? `M 10 ${before + 8} L 10 ${before + 4} C 10 ${middle + 4} 16 ${middle} 40 ${middle}`
      : `M 60 ${middle}`;
    pieces.push({ layer: BACK, line: points(`${start} L 350 ${middle} C 368 ${middle} 374 ${middle - 5} 374 ${middle - 14} L 374 ${middle - 18}`) });
    pieces.push({ layer: FRONT, line: points(`M 374 ${middle - 10} L 374 ${middle - 14} C 374 ${gap + 4} 368 ${gap} 350 ${gap} L 38 ${gap} C 18 ${gap} 10 ${gap - 5} 10 ${gap - 14} L 10 ${gap - 18}`) });
  }

  const { y: top, height } = place(find("#songs .winner"));
  if (pieces.length === 0) {
    // One song and no pile: the tape comes along the ground in front of it.
    pieces.push({ layer: FRONT, line: points(`M 400 ${top + height - 3} L 60 ${top + height - 3}`) });
  }

  // The last gap runs on into the 1: a loop for its foot, up the stem, folded over for the flag.
  const peak = Math.max(top * 0.3, 6);
  const last = pieces.at(-1);
  const cut = last.line.findIndex(([x]) => x < 100);
  last.line = last.line.slice(0, cut);
  const [x, y] = last.line.at(-1);
  const one = points(`M ${x} ${y} L 50 ${y} C 12 ${y} 10 ${y - 44} 36 ${y - 42} C 56 ${y - 40} 58 ${y - 60} 58 ${y - 84} L 58 ${peak} C 50 ${peak + 30} 32 ${peak + 50} 8 ${peak + 58}`);
  // The strip grows wider as it climbs.
  const climb = (py) => 1 + 2 * Math.min(Math.max((y - 24 - py) / 60, 0), 1);
  const turn = one.findIndex(([, py]) => py <= peak + 0.5);
  pieces.push({ layer: FRONT, line: one.map(([px, py], index) => [px, py, index > turn ? 3 : climb(py)]) });
  return { pieces, shadow: [36, top, 318, 2000] };
}

// Makes a long name smaller until the label shows all of it. The room depends on the screen.
function fitArtist(name) {
  for (let size = 1; size > 0.2; size -= 0.04) {
    name.style.setProperty("--fit", size);
    // Some letters are a little taller than their line, which does not count.
    if (name.scrollHeight - name.clientHeight < 0.1 * parseFloat(getComputedStyle(name).fontSize)) return;
  }
}

// Up from the reel, along the edge of the label, under the name and round the number of plays.
function layArtist(place) {
  fitArtist(find("#artist .sticker .name"));
  const reel = place(find("#artist .big-window"));
  const name = place(find("#artist .sticker .name"));
  const plays = place(find("#artist .plays"));
  const under = name.y + name.height + 12;
  const [x, y] = [plays.x + plays.width / 2 - 4, plays.y + plays.height / 2 - 5];
  const [rx, ry] = [plays.width / 2 + 34, plays.height / 2 + 20];
  const [hx, hy] = [rx * 0.55, ry * 0.55];
  return {
    pieces: [
      { layer: BACK, line: points(`M 84 ${reel.y + 44} C 40 ${reel.y + 30} 5 ${reel.y + 20} 5 ${reel.y - 20} L 5 ${under + 30} C 5 ${under + 6} 14 ${under} 40 ${under}`) },
      { layer: BACK, line: points(`M 40 ${under} C 120 ${under - 8} 200 ${under + 8} 300 ${under}`) },
      {
        layer: BACK,
        line: points(
          `M 300 ${under} C 380 ${under - 6} 384 ${y - ry} ${x} ${y - ry} C ${x - hx} ${y - ry} ${x - rx} ${y - hy} ${x - rx} ${y}` +
            ` C ${x - rx} ${y + hy} ${x - hx} ${y + ry} ${x} ${y + ry} C ${x + hx} ${y + ry} ${x + rx} ${y + hy} ${x + rx} ${y}` +
            ` C ${x + rx} ${y - hy} ${x + hx * 1.4} ${y - ry - 2} ${x + hx * 0.4} ${y - ry - 12}`,
        ),
      },
    ],
    shadow: [22, 0, 346, reel.y],
  };
}

// Two lines from the top of the screen that meet below the lowest card, like a rope ladder.
function layAlbums(place) {
  const { y, height } = place(findAll("#albums .album").at(-1));
  const end = y + height - 6;
  return { pieces: [{ layer: BACK, line: points(`M 12 -20 L 12 ${end} C 12 ${end + 24} 50 ${end + 16} 191 ${end + 16} C 332 ${end + 16} 370 ${end + 24} 370 ${end} L 370 -20`) }] };
}

// One strip per genre, measured from the edge of its reel. The curl at the end turns back, so the
// outermost point is the share.
function layGenres(place) {
  const pieces = findAll("#genres .genre").reverse().map((row) => {
    const reel = place(find(".reel", row));
    const start = reel.x + reel.width;
    const length = Number(row.dataset.share) * (372 - start);
    const y = reel.y + 37;
    const r = Math.min(9, length / 3);
    const x = start + length - r - 4;
    const k = r * 0.55;
    const curl = `C ${x + k} ${y} ${x + r} ${y + r - k} ${x + r} ${y + r} C ${x + r} ${y + r + k} ${x + k} ${y + 2 * r} ${x} ${y + 2 * r} C ${x - k} ${y + 2 * r} ${x - r * 0.8} ${y + r + k} ${x - r * 0.8} ${y + r}`;
    return { layer: BACK, line: points(`M ${start - 14} ${y} L ${x} ${y} ${curl}`) };
  });
  return { pieces };
}

// Behind the calendar, down the left side, then over and under the day blocks.
function layDays(place) {
  const calendar = place(find("#days .calendar"));
  const blocks = findAll("#days .blocks i").map(place);
  const top = calendar.y + 2;
  const y = blocks[0].y + blocks[0].height - 24;
  const pieces = [
    { layer: BACK, line: points(`M 410 ${top} L 40 ${top} C 12 ${top} 5 ${top + 8} 5 ${top + 40} L 5 ${y - 40} C 5 ${y - 4} 6 ${y} ${blocks[0].x - 7} ${y}`) },
  ];
  blocks.forEach((block, index) => {
    const [from, to] = [block.x - 7, block.x + block.width + 7];
    const swing = index % 2 ? -9 : 9;
    pieces.push({ layer: index % 2 ? BACK : FRONT, line: points(`M ${from} ${y} C ${from + 16} ${y + swing} ${to - 16} ${y + swing} ${to} ${y}`) });
  });
  if (find("#days .blocks").dataset.more !== "true") {
    const { x, width } = blocks.at(-1);
    const end = x + width + 7;
    pieces.push({ layer: FRONT, line: points(`M ${end} ${y} C ${end + 34} ${y - 4} ${end + 34} ${y - 38} ${end + 14} ${y - 36} C ${end + 2} ${y - 34} ${end + 6} ${y - 18} ${end + 18} ${y - 20}`) });
  }
  return { pieces };
}

/// The day as a line: one point per hour, level at each of them so that it never swings past.
export function hoursLine(place) {
  const pillars = findAll("#hours .pillars i").map(place);
  const spots = pillars.map(({ x, y, width }) => [x + width / 2, y]);
  const path = spots.slice(1).map(([x, y], index) => {
    const [fromX, fromY] = spots[index];
    const middle = (fromX + x) / 2;
    return `C ${middle} ${fromY} ${middle} ${y} ${x} ${y}`;
  });
  return points(`M ${spots[0].join(" ")} ${path.join(" ")}`);
}
