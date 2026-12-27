// Draws the loose tape as a real strip: a line pushed back into depth, with light on it.

const STEP = 4; // Length of one flat piece of tape, in drawing units.

const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/// Turns "M x y L x y C ..." into a list of evenly spaced [x, y] points.
export function points(path) {
  const parts = path.match(/[MLC]|-?[\d.]+(?:e-?\d+)?/g);
  const result = [];
  let at;
  let command;
  const take = () => [Number(parts.shift()), Number(parts.shift())];
  while (parts.length) {
    if (/[MLC]/.test(parts[0])) command = parts.shift();
    if (command === "M") {
      at = take();
      result.push(at);
      continue;
    }
    const [a, b, end] = command === "C" ? [take(), take(), take()] : [at, null, take()];
    const from = at;
    const length = command === "C" ? distance(from, a) + distance(a, b) + distance(b, end) : distance(from, end);
    const count = Math.max(Math.round(length / STEP), 1);
    for (let index = 1; index <= count; index += 1) {
      const t = index / count;
      const s = 1 - t;
      result.push(
        [0, 1].map((axis) =>
          command === "C"
            ? s ** 3 * from[axis] + 3 * s * s * t * a[axis] + 3 * s * t * t * b[axis] + t ** 3 * end[axis]
            : s * from[axis] + t * end[axis],
        ),
      );
    }
    at = end;
  }
  return result;
}

/// A smooth join from the end of one line to the start of the next.
export function join(before, after) {
  const [a, b] = [before.at(-2), before.at(-1)];
  const [c, d] = [after[0], after[1]];
  const reach = distance(b, c) * 0.45;
  const handle = (from, to, start, sign) => {
    const length = distance(from, to) || 1;
    return [0, 1].map((axis) => start[axis] + (sign * reach * (to[axis] - from[axis])) / length);
  };
  const [h1, h2] = [handle(a, b, b, 1), handle(c, d, c, -1)];
  return points(`M ${b.join(" ")} C ${h1.join(" ")} ${h2.join(" ")} ${c.join(" ")}`);
}

// Two sides, from shadow to full light.
const LEVELS = 24;
const shades = (dark, middle, light) =>
  Array.from({ length: LEVELS }, (_, index) => {
    const t = (index / (LEVELS - 1)) * 2;
    const [from, to, part] = t < 1 ? [dark, middle, t] : [middle, light, t - 1];
    return `rgb(${from.map((value, channel) => Math.round(value + (to[channel] - value) * part)).join(" ")})`;
  });
// The outside is brown tape. The inside is red, so every loop shows which way it turns.
const SIDES = [shades([60, 26, 20], [122, 60, 40], [214, 132, 92]), shades([132, 30, 16], [216, 64, 27], [250, 134, 90])];
const EDGE = "rgb(255 190 148)";
const LIGHT = [-0.55, -0.83];

/// `layers` are canvases, so tape can run behind an object on one and in front of it on another.
/// `depth` is how far the strip is pushed back, as [x, y].
/// `build(place)` returns { pieces: [{ layer, line }], shadow }, where a line is a list of
/// [x, y, size] and shadow is the [x, y, width, height] of a surface the tape lies on, if any.
/// The pieces follow each other along the tape. `place(element)` tells where an element is.
export function makeTape(layers, depth, build) {
  let tape = null;
  let shown = 1; // How much of the tape is out, from 0 to 1.
  let run = null;

  // Where an element rests, in drawing units. Unlike getBoundingClientRect, this ignores animations.
  function place(element) {
    const [canvas] = layers;
    const unit = canvas.clientWidth / 390;
    let x = -canvas.offsetLeft;
    let y = 0;
    for (let at = element; at !== canvas.offsetParent; at = at.offsetParent) {
      x += at.offsetLeft;
      y += at.offsetTop;
    }
    return { x: x / unit, y: y / unit, width: element.offsetWidth / unit, height: element.offsetHeight / unit };
  }

  function measure() {
    if (!layers[0].clientWidth) return; // The slide is hidden.
    if (run?.playState === "idle") shown = 1; // Cancelled, maybe with the tape wound in.
    const unit = layers[0].clientWidth / 390;
    const { pieces, shadow } = build(place);
    const strips = layers.map(() => []);
    const ends = [];
    let length = 0;
    for (const { layer, line } of pieces) {
      for (let index = 1; index < line.length; index += 1) {
        const strip = makeStrip(line[index - 1], line[index], depth);
        if (!strip) continue;
        length += strip.long;
        strips[layer].push({ ...strip, at: length });
      }
      ends.push(length);
    }
    // Whatever lies further along the depth line is nearer to the viewer.
    strips.forEach((list) => list.sort((a, b) => a.order - b.order));
    const ratio = Math.min(devicePixelRatio, 2); // Sharper than this is not visible in motion.
    layers.forEach((canvas) => {
      canvas.width = Math.round(canvas.clientWidth * ratio);
      canvas.height = Math.round(canvas.clientHeight * ratio);
    });
    tape = { strips, shadow, ends, length, scale: unit * ratio, tops: layers.map((canvas) => canvas.offsetTop / unit) };
    draw();
  }

  function draw() {
    if (!tape) return;
    const limit = shown * tape.length;
    layers.forEach((canvas, layer) => {
      const context = canvas.getContext("2d");
      const { scale } = tape;
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.setTransform(scale, 0, 0, scale, 0, -tape.tops[layer] * scale);
      const strips = tape.strips[layer].filter((strip) => strip.at <= limit);
      if (layer === layers.length - 1 && tape.shadow) drawShadow(context, strips, tape.shadow);
      drawStrips(context, strips);
    });
  }

  /// Moves the end of the tape. `stops` is a list of [time from 0 to 1, number of pieces out].
  /// An empty animation keeps the time, so holding, skipping and replaying work as they do elsewhere.
  function move(play, stops, options) {
    const clock = play(layers[0], [{ outlineOffset: "0px" }, { outlineOffset: "1px" }], options);
    const out = (count) => {
      const whole = Math.floor(count);
      const start = whole ? tape.ends[whole - 1] : 0;
      return (start + ((tape.ends[whole] ?? start) - start) * (count - whole)) / tape.length;
    };
    const show = () => {
      const time = clock.effect.getComputedTiming().progress ?? 0;
      const index = Math.max(stops.findIndex(([end]) => time <= end), 1);
      const [[t0, from, ease = (t) => t], [t1, to]] = [stops[index - 1], stops[index]];
      const next = out(from) + (out(to) - out(from)) * ease(Math.max((time - t0) / (t1 - t0), 0));
      if (next === shown) return;
      shown = next;
      draw();
    };
    run = clock;
    if (!tape) measure();
    show();
    const tick = () => {
      if (run !== clock) return;
      if (clock.playState === "idle") {
        run = null;
        shown = 1;
        draw();
        return;
      }
      show();
      if (clock.playState !== "finished") requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  // Also runs when a hidden slide appears, so the tape is there without any animation.
  new ResizeObserver(measure).observe(layers[0]);
  return { move, place };
}

/// Draws one line of tape in a still picture.
export function drawTape(context, line, depth) {
  // A picture is sharper than a slide, so a longer overlap would show as small teeth.
  const strips = line.slice(1).map((point, index) => makeStrip(line[index], point, depth, 0.15));
  drawStrips(context, strips.filter(Boolean).sort((a, b) => a.order - b.order));
}

// One flat piece of tape from a to b, with its light worked out from the way it faces.
function makeStrip(a, b, depth, overlap = 0.5) {
  const long = distance(a, b);
  if (long < 0.01) return null;
  const size = b[2] ?? 1;
  const [dx, dy] = [depth[0] * size, depth[1] * size];
  const [tx, ty] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
  const side = tx * dy - ty * dx > 0 ? 0 : 1;
  const sign = side ? 1 : -1;
  const bright = 0.5 + 0.5 * (sign * ty * LIGHT[0] - sign * tx * LIGHT[1]);
  return {
    long,
    order: a[0] * depth[0] + a[1] * depth[1],
    color: SIDES[side][Math.round(Math.min(Math.max(bright, 0), 1) * (LEVELS - 1))],
    // A little longer than it is, so no gap shows between two pieces.
    quad: [a[0] - tx * overlap, a[1] - ty * overlap, b[0] + tx * overlap, b[1] + ty * overlap, dx, dy],
  };
}

function trace(context, [ax, ay, bx, by, dx, dy], x = 0, y = 0) {
  context.moveTo(ax + x, ay + y);
  context.lineTo(bx + x, by + y);
  context.lineTo(bx + dx + x, by + dy + y);
  context.lineTo(ax + dx + x, ay + dy + y);
}

function drawShadow(context, strips, surface) {
  context.save();
  context.beginPath();
  context.rect(...surface);
  context.clip();
  context.beginPath();
  for (const { quad } of strips) trace(context, quad, 6, 9);
  context.fillStyle = "rgb(20 8 32 / 0.3)";
  context.fill();
  context.restore();
}

function drawStrips(context, strips) {
  context.lineWidth = 1.3;
  context.strokeStyle = EDGE;
  for (const { quad, color } of strips) {
    context.beginPath();
    trace(context, quad);
    context.fillStyle = color;
    context.fill();
    context.beginPath();
    context.moveTo(quad[0], quad[1]);
    context.lineTo(quad[2], quad[3]);
    context.stroke();
  }
}
