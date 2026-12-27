// The motion and the sounds of every slide, and of the changes between them.
//
// `play(element, frames, { at, lasts, ease, loop })` adds one animation, and `cue.name(at)` one
// sound. All times are milliseconds from the start of the slide.

import { find, findAll } from "./page.js";
import { hoursLine } from "./paths.js";

const FALL = "cubic-bezier(.55, 0, .9, .45)"; // Speeds up like something heavy.
const GRAVITY = "cubic-bezier(.33, 0, .67, .33)"; // A steady fall, for long ways down.
const RISE = "cubic-bezier(.1, .7, .3, 1)"; // Slows down like something thrown up.
const smooth = (t) => t * t * (3 - 2 * t);
const speedUp = (t) => t * t;
const slowDown = (t) => 1 - (1 - t) ** 2;

const u = (value) => `calc(${value} * var(--u))`;
const move = (x, y, z = 0) => `translate3d(${u(x)}, ${u(y)}, ${u(z)})`;

/* Motions that several slides use */

// Something heavy lands on `element`: it drops a little and springs back.
function jolt(play, element, at, depth, lasts = 260) {
  play(element, [
    { translate: "0 0" },
    { translate: `0 ${u(depth)}`, offset: 0.2 },
    { translate: `0 ${u(-depth * 0.4)}`, offset: 0.55 },
    { translate: "0 0" },
  ], { at, lasts });
}

const dropHeading = (play, slide) => dropIn(play, find(`${slide} h2`), 40);

function dropIn(play, element, at) {
  play(element, [
    { transform: `${move(0, -170)} rotateZ(-6deg)`, easing: FALL },
    { transform: `${move(0, 0)} rotateZ(0deg)`, offset: 0.6 },
    { transform: `${move(0, -8)} rotateZ(1deg)`, offset: 0.8 },
    { transform: `${move(0, 0)} rotateZ(0deg)` },
  ], { at, lasts: 440 });
}

// Plays `frames` with one more step at the end of every transform. Flat pieces that get the same
// frames and a different step move like one solid thing.
function playMoved(play, element, step, frames, options) {
  play(element, frames.map((frame) => ({ ...frame, transform: `${frame.transform} ${step}` })), options);
}

// Text that is thrown up from below and settles.
function throwUp(play, element, at, height = 60) {
  play(element, [
    { transform: `${move(0, height)} rotateZ(4deg)`, opacity: 0, easing: RISE },
    { transform: `${move(0, height / 2)} rotateZ(3deg)`, opacity: 1, offset: 0.2, easing: RISE },
    { transform: `${move(0, -9)} rotateZ(-2deg)`, opacity: 1, offset: 0.62, easing: "ease-in" },
    { transform: `${move(0, 0)} rotateZ(0deg)`, opacity: 1 },
  ], { at, lasts: 560 });
}

// Text that comes down on the page like a stamp.
function stamp(play, element, at) {
  play(element, [
    { transform: "scale(2.2) rotate(-7deg)", opacity: 0, easing: FALL },
    { transform: "scale(.95) rotate(0deg)", opacity: 1, offset: 0.6 },
    { transform: "scale(1.02) rotate(0deg)", opacity: 1, offset: 0.8 },
    { transform: "scale(1) rotate(0deg)", opacity: 1 },
  ], { at, lasts: 320 });
}

// Spins `element` up to speed and keeps it turning. `turn` is the time of one turn.
function spin(play, element, { at = 0, turn = 1800, direction = 1 } = {}) {
  // This curve ends at twice its average speed, so half a turn in one `turn` joins the loop smoothly.
  play(element, [{ transform: "rotate(0deg)" }, { transform: `rotate(${direction * 180}deg)` }], {
    at, lasts: turn, ease: "cubic-bezier(.33, 0, .67, .33)",
  });
  play(element, [{ transform: `rotate(${direction * 180}deg)` }, { transform: `rotate(${direction * 540}deg)` }], {
    at: at + turn, lasts: turn, loop: true,
  });
}

/* The slides */

function playIntro(play, cue, tape) {
  const player = find("#intro .jolt");
  const pose = (x, y, z, tilt, turn) => `${move(x, y, z)} rotateX(${tilt}deg) rotateY(${turn}deg)`;

  // The camera starts close, pulls back, then swings past the tape while it writes.
  play(find("#intro .camera"), [
    { transform: pose(-14, -96, 60, -20, -34), easing: "cubic-bezier(.4, 0, .5, 1)" },
    { transform: pose(-4, -100, 90, -12, -16), offset: 0.36, easing: "cubic-bezier(.6, 0, .3, 1)" },
    { transform: pose(0, 0, 0, -9, -9), offset: 0.6, easing: "ease-in-out" },
    { transform: pose(0, 0, 0, -7, 5) },
  ], { lasts: 3100 });
  play(find("#intro .camera"), [{ transform: pose(0, 0, 0, -7, 5) }, { transform: pose(0, 0, 0, -8, -5) }], {
    at: 3100, lasts: 4000, ease: "ease-in-out", loop: "alternate",
  });

  play(find("#intro .cassette"), [
    { transform: `${move(40, -560, 120)} rotateZ(-24deg)`, easing: FALL },
    { transform: `${move(0, 3, 4)} rotateZ(0deg)`, offset: 0.62 },
    { transform: `${move(0, -12, 4)} rotateZ(1.5deg)`, offset: 0.8, easing: FALL },
    { transform: `${move(0, 0, 4)} rotateZ(0deg)` },
  ], { at: 80, lasts: 600 });
  jolt(play, player, 450, 9);
  cue.land(450);

  const lid = (angle) => `translateZ(${u(16)}) rotateX(${angle}deg)`;
  play(find("#intro .lid"), [
    { transform: lid(-118), easing: "cubic-bezier(.7, 0, .9, .5)" },
    { transform: lid(0), offset: 0.7 },
    { transform: lid(-7), offset: 0.83 },
    { transform: lid(0) },
  ], { at: 700, lasts: 400 });
  jolt(play, player, 980, 6, 200);
  cue.click(970);
  play(find("#intro .glare"), [
    { transform: "translateX(-200%) rotate(18deg)" },
    { transform: "translateX(560%) rotate(18deg)", offset: 0.99 },
    { transform: "translateX(0) rotate(18deg)" },
  ], { at: 970, lasts: 480, ease: "ease-in-out" });

  play(find("#intro .play-key"), [{ transform: move(0, 0) }, { transform: move(0, 5) }], { at: 1120, lasts: 80, ease: FALL });
  cue.clunk(1180);
  for (const reel of findAll("#intro .reel")) spin(play, reel, { at: 1180, turn: 900, direction: -1 });
  cue.whir(1200, 2000);

  // The tape bursts out of the lid and writes the year.
  tape.move(play, [[0, 0, speedUp], [0.2, 2], [0.75, 2.7, slowDown], [1, 3]], { at: 1400, lasts: 1600 });
  jolt(play, player, 1400, 7);
  cue.pull(1400, 1650);
  play(find("#intro .pack.left"), [{ transform: "scale(1)" }, { transform: "scale(.72)" }], { at: 1400, lasts: 1600 });
  play(find("#intro .pack.right"), [{ transform: "scale(.4)" }, { transform: "scale(.56)" }], { at: 1400, lasts: 1600 });

  // Finished: the player lands hard. Once it is still, the words drop in above the year.
  jolt(play, player, 2960, 14, 380);
  cue.thud(3000);
  dropIn(play, find("#intro .title"), 3200);
  cue.land(3460);
}

function playMinutes(play, cue, tape) {
  const pose = (y, z, tilt, turn) => `${move(0, y, z)} rotateX(${tilt}deg) rotateY(${turn}deg)`;
  // The front and back plates of the counter move as one.
  const playBlock = (frames, options) => {
    playMoved(play, find("#minutes .block-front"), "", frames, options);
    playMoved(play, find("#minutes .block-back"), `translateZ(${u(-30)})`, frames, options);
  };
  dropHeading(play, "#minutes");
  playBlock([
    { transform: pose(-460, 200, 70, -60), easing: "cubic-bezier(.45, 0, .8, .6)" },
    { transform: pose(6, 0, -14, -16), offset: 0.6, easing: "ease-out" },
    { transform: pose(-12, 0, -4, -8), offset: 0.8, easing: "ease-in" },
    { transform: pose(0, 0, -9, -11) },
  ], { at: 60, lasts: 700 });
  cue.land(480);

  // The tape runs through the counter and drives its wheels.
  tape.move(play, [[0, 0, speedUp], [0.45, 1], [1, 2]], { at: 620, lasts: 620 });
  cue.pull(620, 620);
  const start = 1000;
  const wheels = findAll("#minutes .wheels > span");
  const stop = (index) => 2500 + index * 190;
  wheels.forEach((wheel, index) => {
    const column = wheel.firstElementChild;
    const top = (cells) => `translateY(calc(${-cells} * var(--cell)))`;
    const last = Number(column.style.getPropertyValue("--last"));
    play(column, [
      { transform: top(0), easing: "cubic-bezier(.35, 0, .3, 1)" },
      { transform: top(last + 0.14), offset: 0.94, easing: "ease-out" },
      { transform: top(last) },
    ], { at: start, lasts: stop(index) - start });
  });
  const end = stop(wheels.length - 1);
  // The numbers fly past, then slow down until the last wheel locks.
  for (let index = 0; index < 34; index += 1) cue.tick(start + (end - start) * (index / 34) ** 1.6, 0.8 + (index % 3) * 0.1);
  cue.whir(start, end - start);

  // The big reel takes up the tape.
  const wound = find("#minutes .wound");
  play(wound, [{ transform: "scale(.72)" }, { transform: "scale(1)" }], { at: 1240, lasts: end - 1240, ease: "cubic-bezier(.3, 0, .3, 1)" });
  play(find("#minutes .hub"), [{ transform: "rotate(0deg)" }, { transform: "rotate(1080deg)" }], { at: 1100, lasts: end - 1100, ease: "cubic-bezier(.4, 0, .5, .9)" });
  play(find("#minutes .hub"), [{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)" }], { at: end, lasts: 5000, loop: true });

  cue.clunk(end);
  jolt(play, find("#minutes .counter"), end - 20, 12, 340);
  throwUp(play, find("#minutes .total"), end + 40);
  throwUp(play, find("#minutes .machine > .plays"), end + 260);
  cue.tick(end + 420);
  play(find("#minutes .note"), [{ opacity: 0 }, { opacity: 1 }], { at: end + 700, lasts: 300 });
  playBlock([{ transform: pose(0, 0, -9, -11) }, { transform: pose(0, 0, -7, 9) }], {
    at: end + 500, lasts: 3600, ease: "ease-in-out", loop: "alternate",
  });
}

function playSongs(play, cue, tape) {
  const winner = find("#songs .winner");
  const cases = findAll("#songs .case").reverse();

  play(find("#songs .desk"), [{ transform: "translateY(100%)" }, { transform: "translateY(0)" }], { lasts: 380, ease: "cubic-bezier(.2, .8, .3, 1)" });
  dropHeading(play, "#songs");

  // 5, 4, 3, 2 tumble down. The tape ties each one to the pile as soon as it lands.
  const every = 680;
  const landing = (index) => 120 + index * every + 390;
  cases.forEach((row, index) => {
    const side = index % 2 ? 1 : -1;
    const above = -tape.place(row).y - 340; // Out of sight, however low its place is.
    play(row, [
      { transform: `${move(side * 110, above, 260)} rotateX(${side * 150}deg) rotateZ(${side * 38}deg)`, easing: "cubic-bezier(.45, 0, .8, .6)" },
      { transform: `${move(side * 4, 0, 0)} rotateX(0deg) rotateZ(${side * -2.5}deg)`, offset: 0.68, easing: "ease-out" },
      { transform: `${move(side * 2, -7, 0)} rotateX(0deg) rotateZ(${side * 1.5}deg)`, offset: 0.83, easing: "ease-in" },
      { transform: `${move(0, 0, 0)} rotateX(0deg) rotateZ(0deg)` },
    ], { at: landing(index) - 390, lasts: 560 });
    cases.slice(0, index).forEach((below, depth) => jolt(play, below, landing(index) - 10 + depth * 12, 4));
    cue.land(landing(index));
    cue.pull(landing(index) + 40, every - 180);
  });

  // Number 1 hangs in the air, turns to show its face, then slams down.
  const slam = 1530 + cases.length * every;
  cue.whoosh(slam - 1500, 700);
  const flight = [
    { transform: `${move(0, -520, 120)} rotateY(-200deg) rotateZ(-14deg)`, easing: RISE },
    { transform: `${move(0, -6, 170)} rotateY(-160deg) rotateZ(-9deg)`, offset: 0.27, easing: "cubic-bezier(.45, 0, .3, 1)" },
    { transform: `${move(0, -16, 200)} rotateY(8deg) rotateZ(5deg)`, offset: 0.8, easing: "ease-in-out" },
    { transform: `${move(0, -34, 230)} rotateY(0deg) rotateZ(3deg)`, offset: 0.92, easing: "cubic-bezier(.8, 0, 1, .6)" },
    { transform: `${move(0, 0, 0)} rotateY(0deg) rotateZ(0deg)` },
  ];
  playMoved(play, find(".face", winner), "", flight, { at: slam - 1500, lasts: 1500 });
  playMoved(play, find(".back", winner), "rotateY(180deg)", flight, { at: slam - 1500, lasts: 1500 });
  play(find(".cassette", winner), [
    { transform: "scale(1)" },
    { transform: "scale(1.05, .9)", offset: 0.2 },
    { transform: "scale(.985, 1.03)", offset: 0.55 },
    { transform: "scale(1)" },
  ], { at: slam, lasts: 360 });
  // The whole pile takes the hit, tape and all.
  jolt(play, find("#songs .stack"), slam, 11, 340);
  cue.thud(slam);

  // The impact shoots the loose end up into a 1.
  const total = slam + 900;
  const pieces = Math.max(cases.length * 2, 1);
  const ties = cases.flatMap((_, index) => {
    const last = index === cases.length - 1;
    return [
      [landing(index) / total, index * 2, smooth],
      [(landing(index) + (last ? 640 : every - 40)) / total, index * 2 + 2],
    ];
  });
  tape.move(play, [[0, 0], ...ties, [(slam + 60) / total, ties.length ? pieces : 0, smooth], [1, pieces + 1]], { at: 0, lasts: total });
  cue.pull(slam + 80, 800);
  // The camera leans in on it.
  play(find("#songs .scene"), [
    { transform: "scale(1)" },
    { transform: "scale(1.045)", offset: 0.4 },
    { transform: "scale(1)" },
  ], { at: slam + 350, lasts: 900, ease: "ease-in-out" });
  for (const reel of findAll(".reel", winner)) spin(play, reel, { at: slam + 250, turn: 1500, direction: -1 });
}

function playArtist(play, cue, tape) {
  const sticker = find("#artist .sticker");
  dropHeading(play, "#artist");
  play(find("#artist .big-window"), [{ transform: "translateY(120%)" }, { transform: "translateY(0)" }], { at: 0, lasts: 420, ease: "cubic-bezier(.2, .8, .3, 1)" });

  // The label is slapped on to the cassette.
  play(sticker, [
    { transform: `${move(60, 260, 420)} rotateX(64deg) rotateZ(-16deg)`, opacity: 0, easing: FALL },
    { transform: `${move(30, 130, 210)} rotateX(32deg) rotateZ(-8deg)`, opacity: 1, offset: 0.35, easing: FALL },
    { transform: `${move(0, 0, 0)} rotateX(0deg) rotateZ(1.2deg)`, opacity: 1, offset: 0.75, easing: "ease-out" },
    { transform: `${move(0, 0, 0)} rotateX(0deg) rotateZ(0deg)`, opacity: 1 },
  ], { at: 260, lasts: 560 });
  cue.whoosh(260, 420);
  cue.land(680);
  jolt(play, find("#artist .close-up"), 680, 8);

  const name = find("#artist .name");
  stamp(play, name, 1150);
  cue.thud(1340);
  jolt(play, sticker, 1340, 9, 320);

  // The tape comes out of the reel, underlines the name and throws a loop round the plays.
  for (const reel of findAll("#artist .reel")) spin(play, reel, { at: 1500, turn: 1100, direction: -1 });
  cue.whir(1500, 2400);
  tape.move(play, [[0, 0, speedUp], [0.3, 1], [0.55, 2, smooth], [1, 3]], { at: 1750, lasts: 1700 });
  cue.pull(1750, 1000);
  cue.pull(2700, 760);
  const plays = find("#artist .plays");
  play(plays, [{ opacity: 0 }, { opacity: 1 }], { at: 2450, lasts: 200 });
  play(plays, [
    { transform: "scale(1)" },
    { transform: "scale(1.22) rotate(-4deg)", offset: 0.35 },
    { transform: "scale(.97)", offset: 0.7 },
    { transform: "scale(1)" },
  ], { at: 3400, lasts: 420 });
  cue.clunk(3450);

  // Then the other artists come out of the label maker, one long slide each.
  findAll("#artist .strip").forEach((strip, index) => {
    const at = 4500 + index * 560;
    const tilt = "rotate(var(--tilt))";
    play(strip, [
      { transform: `${move(430, -30, 90)} rotate(11deg)`, easing: "cubic-bezier(.25, .5, .4, 1)" },
      { transform: `${move(-7, 0, 40)} ${tilt}`, offset: 0.72, easing: "ease-in" },
      { transform: `${move(0, 0, 0)} ${tilt}` },
    ], { at, lasts: 640 });
    cue.pull(at, 420);
    cue.click(at + 590);
  });
}

function playAlbums(play, cue, tape) {
  const albums = findAll("#albums .album").reverse();
  const first = albums.at(-1);
  const every = 480;
  const fall = 560;
  dropHeading(play, "#albums");

  // The tape falls down from above like a rope ladder.
  tape.move(play, [[0, 0, speedUp], [1, 1]], { lasts: 620 });
  cue.pull(0, 620);

  // Each album falls from above the screen all the way to its own place, the lowest one first.
  // One long fall per album stays smooth where several short pushes looked like jumps.
  albums.forEach((row, index) => {
    const isFirst = row === first;
    const at = 380 + index * every + (isFirst ? 220 : 0);
    const landed = at + fall;
    const { y, height } = tape.place(row);
    play(row, [
      { transform: `${move(0, -y - height - 30)} rotateX(${isFirst ? -360 : -50}deg)`, easing: GRAVITY },
      { transform: `${move(0, 0)} rotateX(0deg)`, offset: 0.64, easing: "ease-out" },
      { transform: `${move(0, 9)} rotateX(9deg)`, offset: 0.75, easing: "ease-in-out" },
      { transform: `${move(0, -4)} rotateX(-4deg)`, offset: 0.89, easing: "ease-in-out" },
      { transform: `${move(0, 0)} rotateX(0deg)` },
    ], { at, lasts: fall / 0.64 });
    if (isFirst) {
      cue.whoosh(at, 500);
      cue.thud(landed);
      // The hit runs down the ladder.
      albums.slice(0, -1).reverse().forEach((below, depth) => swing(play, below, landed + 60 + depth * 80));
      play(find("#albums .ladder"), [
        { transform: "rotate(0deg)" },
        { transform: "rotate(1.6deg)", offset: 0.25 },
        { transform: "rotate(-1deg)", offset: 0.6 },
        { transform: "rotate(0deg)" },
      ], { at: landed, lasts: 900, ease: "ease-in-out" });
    } else {
      cue.land(landed);
      cue.tick(landed + 120, 0.7);
    }
  });
}

function swing(play, element, at) {
  play(element, [
    { rotate: "x 0deg" },
    { rotate: "x 26deg", offset: 0.25 },
    { rotate: "x -14deg", offset: 0.55 },
    { rotate: "x 5deg", offset: 0.8 },
    { rotate: "x 0deg" },
  ], { at, lasts: 620 });
}

function playGenres(play, cue, tape) {
  const rows = findAll("#genres .genre").reverse();
  const every = 520;
  const total = rows.length * every + 500;
  dropHeading(play, "#genres");

  // One strip after the other is pulled out of its reel. The last pull is the longest.
  const stops = [[0, 0]];
  rows.forEach((row, index) => {
    const at = 420 + index * every;
    const isFirst = index === rows.length - 1;
    const lasts = isFirst ? 700 : 360;
    stops.push([(at - 420) / total, index, slowDown], [(at - 420 + lasts) / total, index + 1]);
    play(row, [
      { transform: `${move(-70, 0)}`, opacity: 0, easing: "cubic-bezier(.2, .8, .3, 1)" },
      { transform: move(0, 0), opacity: 1 },
    ], { at: at - 240, lasts: 300 });
    play(find(".reel", row), [{ transform: "rotate(0deg)" }, { transform: `rotate(${isFirst ? 1440 : 720}deg)` }], { at, lasts: lasts + 500, ease: "cubic-bezier(.1, .6, .3, 1)" });
    for (const text of findAll(".name, .plays", row)) {
      play(text, [
        { transform: "rotateX(-95deg)", opacity: 0, easing: "ease-out" },
        { transform: "rotateX(-70deg)", opacity: 1, offset: 0.1, easing: "ease-out" },
        { transform: "rotateX(28deg)", opacity: 1, offset: 0.5, easing: "ease-in-out" },
        { transform: "rotateX(-10deg)", opacity: 1, offset: 0.75, easing: "ease-in-out" },
        { transform: "rotateX(0deg)", opacity: 1 },
      ], { at: at + (text.className === "plays" ? lasts * 0.6 : 40), lasts: 460 });
    }
    cue.pull(at, lasts + 60);
    cue.tick(at + lasts, 0.9);
    if (isFirst) {
      cue.clunk(at + lasts);
      jolt(play, find("#genres .strips"), at + lasts - 40, 10, 340);
    }
  });
  stops.push([1, rows.length]);
  tape.move(play, stops, { at: 420, lasts: total });
}

function playDays(play, cue, tape) {
  const calendar = find("#days .calendar");
  const [busiestTitle, streakTitle] = findAll("#days h2");
  dropHeading(play, "#days");
  play(calendar, [
    { transform: `${move(-60, -420, 200)} rotateX(-80deg) rotateZ(-20deg)`, easing: FALL },
    { transform: `${move(0, 4, 0)} rotateX(0deg) rotateZ(1.5deg)`, offset: 0.62, easing: "ease-out" },
    { transform: `${move(0, -8, 0)} rotateX(0deg) rotateZ(-1deg)`, offset: 0.82, easing: "ease-in" },
    { transform: `${move(0, 0, 0)} rotateX(0deg) rotateZ(0deg)` },
  ], { at: 120, lasts: 620 });
  cue.land(500);
  jolt(play, busiestTitle, 500, 4);

  // The pages fly over until the right day is on top.
  const leaves = findAll("#days .leaves i").reverse();
  leaves.forEach((leaf, index) => {
    const at = 800 + 130 * index ** 1.2;
    play(leaf, [{ visibility: "visible" }, { visibility: "hidden" }], { at: 0, lasts: at + 300 });
    play(leaf, [{ transform: "rotateX(0deg)" }, { transform: "rotateX(165deg)" }], { at, lasts: 300, ease: "ease-in" });
    cue.flap(at + 60);
  });
  const found = 800 + 130 * (leaves.length - 1) ** 1.2 + 300;
  stamp(play, find("#days .date"), found - 140);
  cue.thud(found + 50);
  jolt(play, calendar, found + 50, 10, 340);

  // The streak lands day by day, and the tape threads the days together.
  const blocks = findAll("#days .blocks i");
  const start = found + 500;
  play(streakTitle, [{ transform: move(-380, 0) }, { transform: move(6, 0), offset: 0.7 }, { transform: move(0, 0) }], { at: start - 120, lasts: 360, ease: "ease-out" });
  blocks.forEach((block, index) => {
    const at = start + 140 + index * 95;
    play(block, [
      { transform: `${move(0, -90)} rotate(-14deg)`, opacity: 0, easing: FALL },
      { transform: `${move(0, 0)} rotate(0deg)`, opacity: 1, offset: 0.7 },
      { transform: `${move(0, -5)} rotate(2deg)`, opacity: 1, offset: 0.85 },
      { transform: `${move(0, 0)} rotate(0deg)`, opacity: 1 },
    ], { at, lasts: 300 });
    cue.tick(at + 210, 0.6 + index * 0.05);
  });
  const threaded = start + 1150;
  tape.move(play, [[0, 0, speedUp], [0.4, 1], [1, tapePieces(blocks)]], { at: threaded - 350, lasts: 1300 });
  cue.pull(threaded - 350, 1300);
  blocks.forEach((block, index) => jolt(play, block, threaded + 180 + index * 80, 6));

  stamp(play, find("#days .streak"), threaded + 950);
  cue.clunk(threaded + 1140);
  play(find("#days .streak-dates"), [{ opacity: 0 }, { opacity: 1 }], { at: threaded + 1300, lasts: 250 });
}

// One piece to the first block, one per block, and a loose end when the streak stops there.
const tapePieces = (blocks) => 1 + blocks.length + (find("#days .blocks").dataset.more === "true" ? 0 : 1);

function playHours(play, cue, tape) {
  dropHeading(play, "#hours");
  const start = 500;
  const lasts = 3000;
  const rider = find("#hours .rider");
  const line = hoursLine(tape.place);

  // The rider follows the end of the tape, so both need the distance along the line.
  const distance = [0];
  for (let index = 1; index < line.length; index += 1) {
    distance.push(distance[index - 1] + Math.hypot(line[index][0] - line[index - 1][0], line[index][1] - line[index - 1][1]));
  }
  const length = distance.at(-1);
  const pillars = findAll("#hours .pillars i");
  const peak = pillars.findIndex((pillar) => pillar.className === "highest");
  const width = line.at(-1)[0] - line[0][0];
  const pointAt = (hour) => line.findIndex(([x]) => x >= line[0][0] + (hour / 23) * width - 0.01);
  const top = pointAt(peak);
  const frame = (index, offset) => ({ transform: move(line[index][0] - line[top][0], line[index][1] - line[top][1]), offset });

  const ride = line.map((_, index) => frame(index, distance[index] / length)).filter((_, index) => index % 2 === 0 || index === line.length - 1);
  play(rider, ride, { at: start, lasts });
  tape.move(play, [[0, 0], [1, 1]], { at: start, lasts });
  play(find("#hours .rider svg"), [{ transform: "rotate(0deg)" }, { transform: "rotate(1800deg)" }], { at: start, lasts });
  cue.whir(start, lasts);
  pillars.forEach((pillar, hour) => {
    const at = start + (distance[pointAt(hour)] / length) * lasts;
    play(pillar, [{ transform: "scaleY(0)" }, { transform: "scaleY(1)" }], { at: at - 60, lasts: 260, ease: "cubic-bezier(.2, .9, .3, 1.2)" });
    // The higher the hour, the higher the click.
    cue.tick(at, 0.5 + 0.9 * Number(pillar.style.getPropertyValue("--share")));
  });

  // It rolls back to the busiest hour.
  const back = start + lasts + 250;
  if (top < line.length - 1) {
    const rest = length - distance[top];
    const home = line.map((_, index) => index).slice(top).reverse();
    play(rider, home.map((index) => frame(index, (length - distance[index]) / rest)), { at: back, lasts: 750, ease: "ease-in-out" });
  }
  play(find("#hours .rider svg"), [{ transform: "rotate(1800deg)" }, { transform: "rotate(360deg)" }], { at: back, lasts: 750, ease: "ease-in-out" });
  cue.rewind(back, 720);

  const arrived = back + 760;
  cue.clunk(arrived);
  jolt(play, find("#hours .track"), arrived, 7);
  play(find("#hours .rider span"), [
    { transform: "translateX(-50%) scale(0) rotate(-30deg)" },
    { transform: "translateX(-50%) scale(1.25) rotate(6deg)", offset: 0.6 },
    { transform: "translateX(-50%) scale(1) rotate(0deg)" },
  ], { at: arrived, lasts: 340, ease: "ease-out" });
  throwUp(play, find("#hours .peak"), arrived + 120, 40);
}

function playSummary(play, cue, tape) {
  const player = find("#summary .jolt");
  const insert = find("#summary .insert");
  play(player, [{ transform: move(0, 500) }, { transform: move(0, 0) }], { lasts: 420, ease: "cubic-bezier(.2, .8, .3, 1)" });

  // The year that the tape wrote on the first slide winds back into the player.
  // It writes it once more when the insert is out.
  const end = 4900;
  tape.move(play, [[0, 3], [340 / end, 3, speedUp], [1550 / end, 1], [1900 / end, 0], [3560 / end, 0, speedUp], [3900 / end, 2], [1, 3]], { at: 0, lasts: end });
  cue.clunk(300);
  cue.rewind(340, 1520);
  for (const reel of findAll("#summary .reel")) {
    play(reel, [{ transform: "rotate(0deg)" }, { transform: "rotate(2700deg)" }], { at: 340, lasts: 1560, ease: "cubic-bezier(.5, 0, .9, .8)" });
  }
  play(find("#summary .pack.left"), [{ transform: "scale(.72)" }, { transform: "scale(1)" }], { at: 340, lasts: 1560 });
  jolt(play, player, 1900, 12, 340);
  cue.clunk(1900);

  // The lid springs open and the cassette jumps out, turning over on its way up.
  const lid = (angle) => `translateZ(${u(16)}) rotateX(${angle}deg)`;
  play(find("#summary .lid"), [
    { transform: lid(0), easing: "cubic-bezier(.2, .8, .3, 1)" },
    { transform: lid(-179), offset: 0.7 },
    { transform: lid(-172) },
  ], { at: 2150, lasts: 380 });
  cue.click(2150);
  const cassette = find("#summary .cassette");
  play(cassette, [
    { transform: `${move(0, 0, 4)} rotateX(0deg) rotateY(0deg)`, easing: RISE },
    { transform: `${move(0, -190, 120)} rotateX(-30deg) rotateY(0deg)`, offset: 0.55, easing: "ease-in" },
    { transform: `${move(0, -150, 200)} rotateX(0deg) rotateY(90deg)` },
  ], { at: 2400, lasts: 640 });
  play(cassette, [{ visibility: "visible" }, { visibility: "hidden" }], { at: 0, lasts: 3040 });
  cue.whoosh(2400, 640);

  // Seen from behind it is the paper insert, with the whole year on it.
  const middle = insert.offsetTop + insert.offsetHeight / 2;
  play(insert, [
    { transform: `translateY(calc(110 * var(--u) - ${middle}px)) scale(.6) rotateY(-90deg) rotateZ(-6deg)`, easing: "cubic-bezier(.3, .4, .4, 1)" },
    { transform: `translateY(calc(8 * var(--u))) scale(1.04) rotateY(14deg) rotateZ(2deg)`, offset: 0.6, easing: "ease-in-out" },
    { transform: `translateY(0) scale(1) rotateY(0deg) rotateZ(0deg)` },
  ], { at: 3040, lasts: 620 });
  play(insert, [{ visibility: "hidden" }, { visibility: "visible" }], { at: 0, lasts: 3041, ease: "steps(1, end)" });
  cue.land(3480);
  cue.pull(3560, 1300);

  findAll("#summary dl > div").forEach((row, index) => {
    const at = 3600 + index * 170;
    play(row, [{ opacity: 0, transform: move(-26, 0) }, { opacity: 1, transform: move(4, 0), offset: 0.7 }, { opacity: 1, transform: move(0, 0) }], { at, lasts: 260, ease: "ease-out" });
    cue.tick(at + 40, 0.8 + index * 0.06);
  });
  const ready = 3600 + 7 * 170;
  play(find("#summary .actions"), [{ transform: move(0, 140) }, { transform: move(0, -6), offset: 0.7 }, { transform: move(0, 0) }], { at: ready, lasts: 380, ease: "ease-out" });
  cue.clunk(ready + 260);
}

/* The changes between the slides. Each returns the time when the next slide starts. */

// The tape is yanked back in and drags the camera into the reel.
const dive = (tape) => (play, cue, from, next) => {
  const lasts = 820;
  const camera = find(".camera", from);
  const hub = find(".reel.left", from).getBoundingClientRect();
  const box = camera.getBoundingClientRect();
  const x = hub.left + hub.width / 2;
  const y = hub.top + hub.height / 2;
  const origin = `${x - box.left}px ${y - box.top}px`;

  tape.move(play, [[0, 3, speedUp], [1, 0]], { lasts: 520 });
  cue.rewind(0, 700);
  cue.whoosh(360, 460);
  for (const reel of findAll(".reel", from)) {
    play(reel, [{ transform: "rotate(0deg)" }, { transform: "rotate(1500deg)" }], { lasts, ease: "cubic-bezier(.5, 0, 1, 1)" });
  }
  play(find(".pack.left", from), [{ transform: "scale(.72)" }, { transform: "scale(1)" }], { lasts: 520 });
  play(camera, [{ transformOrigin: origin }, { transformOrigin: origin }], { lasts });
  play(camera, [
    { transform: "scale(1) rotate(0deg)" },
    { transform: "scale(.95) rotate(-3deg)", offset: 0.35, easing: "cubic-bezier(.7, 0, .9, .4)" },
    { transform: "scale(2.1) rotate(24deg)" },
  ], { lasts });
  play(find(".title", from), [{ transform: move(0, 0) }, { transform: move(0, -220) }], { at: 120, lasts: 360, ease: FALL });

  // A big reel grows over the small one. That costs far less than zooming the whole player.
  // Its open middle shows the next slide's colour and is 54 px from its centre to its teeth.
  const portal = find(".portal");
  portal.style.color = next.ground;
  const zoom = (scale, turn) => `translate(${x}px, ${y}px) scale(${scale}) rotate(${turn}deg)`;
  const cover = Math.hypot(innerWidth, innerHeight) / 54;
  play(portal, [{ opacity: 0 }, { opacity: 1 }], { at: 260, lasts: 60 });
  play(portal, [
    { transform: zoom(hub.width / 204, 0) },
    { transform: zoom((hub.width / 204) * 1.3, 200), offset: 0.45, easing: "cubic-bezier(.75, 0, .9, .45)" },
    { transform: zoom(cover, 420) },
  ], { lasts: 760 });
  play(portal, [{ visibility: "visible" }, { visibility: "hidden" }], { lasts });
  // The player is out of sight by now, so it need not be drawn.
  play(find(".world", from), [{ visibility: "visible" }, { visibility: "hidden" }], { at: 720, lasts: 1 });
  return lasts;
};

// Five strips of tape race across the screen. The slides change while they cover it.
const sweep = (angle) => (play, cue) => {
  const strips = find(".sweep");
  play(strips, [{ transform: `rotate(${angle}deg)` }, { transform: `rotate(${angle}deg)` }], { lasts: 800 });
  play(strips, [{ visibility: "visible" }, { visibility: "hidden" }], { lasts: 800 });
  findAll("i", strips).forEach((strip, index) => {
    play(strip, [{ transform: "translateX(-100%)" }, { transform: "translateX(62%)" }], { at: ((index * 2) % 5) * 30, lasts: 640 });
  });
  cue.whoosh(0, 640);
  cue.pull(40, 480);
  return 400;
};

/// A step back: the slide drops away.
export function goBack(play, cue, from) {
  play(from, [{ transform: "none" }, { transform: "translateY(110%) rotate(5deg)" }], { lasts: 380, ease: FALL });
  cue.whoosh(0, 380);
  return 380;
}

/// `bar` is the colour of the progress bars and the mute button on that `ground`.
export function makeSlides(ids, tapes) {
  const [ink, paper] = ["#2a1a40", "#d9e5e6"];
  const others = findAll("#artist .strip").length; // Each one needs time to arrive and be read.
  const all = {
    intro: { seconds: 6.5, ground: "#2f9fd0", bar: ink, enter: playIntro, leave: dive(tapes.intro) },
    minutes: { seconds: 8, ground: ink, bar: paper, enter: playMinutes, leave: sweep(-12) },
    songs: { seconds: 11, ground: "#f7b500", bar: ink, enter: playSongs, leave: sweep(8) },
    artist: { seconds: others ? 8.5 + others * 0.8 : 7.5, ground: "#d8401b", bar: "#ffffff", enter: playArtist, leave: sweep(90) },
    albums: { seconds: 8.5, ground: "#2f9fd0", bar: ink, enter: playAlbums, leave: sweep(-12) },
    genres: { seconds: 8, ground: paper, bar: ink, enter: playGenres, leave: sweep(172) },
    days: { seconds: 9, ground: "#f7b500", bar: ink, enter: playDays, leave: sweep(-90) },
    hours: { seconds: 9, ground: ink, bar: paper, enter: playHours, leave: sweep(8) },
    summary: { seconds: 9, ground: "#2f9fd0", bar: ink, enter: playSummary, leave: sweep(188) },
  };
  return ids.map((id) => ({ id, ...all[id], enter: (play, cue) => all[id].enter(play, cue, tapes[id]) }));
}
