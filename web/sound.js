// Makes every sound in the browser from noise and simple tones, so there are no audio files.
//
// All sounds of a slide are planned the moment it starts and pass through one gain, `slide`.
// Skipping cuts that gain. Pausing stops the audio clock, which freezes sounds in the middle.

const LOUDNESS = 0.55;

let context = null; // Stays null without Web Audio. Everything below then does nothing.
let volume;
let slide;
let noise;
let sources = [];
let muted = false;
let pausedByStory = false;

export const isReady = () => context !== null;
export const isMuted = () => muted;

/// Browsers only allow sound after a tap, so this has to run inside a click.
/// The silent story also starts it, muted, so that the mute button can switch the sound on later.
export function startSound(startMuted) {
  try {
    context = new AudioContext();
    // Pausing takes a moment. Playing again within it can get lost, so check when it is done.
    context.onstatechange = () => {
      if ((context.state === "running") === pausedByStory) setPaused(pausedByStory);
    };
    noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const samples = noise.getChannelData(0);
    for (let index = 0; index < samples.length; index += 1) samples[index] = Math.random() * 2 - 1;
    volume = context.createGain();
    // Holds the level down when several sounds land together.
    volume.connect(context.createDynamicsCompressor()).connect(context.destination);
    // Set at once. The fade in setMuted would let the first click of a silent story through.
    muted = startMuted;
    volume.gain.value = muted ? 0 : LOUDNESS;
    stopSounds();
  } catch (error) {
    console.warn("This browser has no Web Audio, so the story is silent.", error);
    context = null;
  }
}

export function setMuted(value) {
  muted = value;
  volume?.gain.setTargetAtTime(muted ? 0 : LOUDNESS, context.currentTime, 0.01);
}

export function setPaused(paused) {
  pausedByStory = paused;
  // A browser may refuse, for example during a phone call. The story goes on without sound.
  (paused ? context?.suspend() : context?.resume())?.catch(() => {});
}

/// Ends all sounds, including the ones that are planned but have not started.
export function stopSounds() {
  if (!context) return;
  const now = context.currentTime;
  slide?.gain.setTargetAtTime(0, now, 0.006); // A short fade, because a sudden stop clicks.
  for (const source of sources) source.stop(now + 0.04);
  sources = [];
  slide = context.createGain();
  slide.connect(volume);
}

// Shapes one source: up in `attack` ms, held for `hold` ms, then fading until `lasts`.
function shape(source, at, lasts, level, { attack = 2, hold = 0, filter = null, shake = 0 } = {}) {
  const start = context.currentTime + at / 1000;
  const gain = context.createGain();
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(level, start + attack / 1000);
  gain.gain.setValueAtTime(level, start + (attack + hold) / 1000);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + lasts / 1000);
  (filter ? source.connect(filter) : source).connect(gain).connect(slide);
  play(source, start, lasts);
  if (shake) {
    // Shaking the level makes noise sound like something mechanical that turns.
    const motor = context.createOscillator();
    const depth = context.createGain();
    motor.type = "triangle";
    motor.frequency.value = shake;
    depth.gain.setValueAtTime(level * 0.6, start);
    depth.gain.linearRampToValueAtTime(0, start + lasts / 1000);
    motor.connect(depth).connect(gain.gain);
    play(motor, start, lasts);
  }
}

function play(source, start, lasts) {
  source.start(start);
  source.stop(start + lasts / 1000);
  sources.push(source);
  source.onended = () => (sources = sources.filter((other) => other !== source));
}

function slideFrequency(frequency, at, lasts, from, to) {
  const start = context.currentTime + at / 1000;
  frequency.setValueAtTime(from, start);
  frequency.exponentialRampToValueAtTime(to, start + lasts / 1000);
}

function tone(at, lasts, level, from, to, options = {}) {
  const source = context.createOscillator();
  source.type = options.wave ?? "sine";
  slideFrequency(source.frequency, at, lasts, from, to);
  shape(source, at, lasts, level, options);
}

function hiss(at, lasts, level, from, to, { type = "bandpass", sharp = 1, ...options } = {}) {
  const source = context.createBufferSource();
  source.buffer = noise;
  source.loop = true;
  const filter = context.createBiquadFilter();
  filter.type = type;
  filter.Q.value = sharp;
  slideFrequency(filter.frequency, at, lasts, from, to);
  shape(source, at, lasts, level, { ...options, filter });
}

const SOUNDS = {
  /// The lid: two small plastic clicks.
  click(at) {
    hiss(at, 22, 0.5, 3400, 2200, { sharp: 2 });
    hiss(at + 42, 34, 0.7, 2100, 1300, { sharp: 2 });
    tone(at + 42, 55, 0.22, 320, 150);
  },
  /// A heavy button of the player going down.
  clunk(at) {
    hiss(at, 26, 0.6, 1900, 900);
    tone(at, 110, 0.55, 170, 70);
    hiss(at + 62, 18, 0.3, 2800, 1800, { sharp: 2 });
  },
  /// One tooth of a ratchet or one number of a counter.
  tick(at, pitch = 1) {
    hiss(at, 16, 0.32, 2600 * pitch, 1700 * pitch, { sharp: 4 });
  },
  /// A cassette case landing on others.
  land(at) {
    hiss(at, 45, 0.6, 1500, 600);
    tone(at, 80, 0.4, 240, 110);
    hiss(at + 95, 24, 0.22, 1700, 1000); // The small second bounce.
  },
  /// Number 1.
  thud(at) {
    tone(at, 340, 0.95, 120, 38);
    tone(at, 90, 0.3, 300, 110); // A phone's small speaker cannot play the deep part.
    hiss(at, 150, 0.7, 700, 120, { type: "lowpass" });
    hiss(at, 30, 0.4, 2400, 1200);
  },
  /// The motor and the reels.
  whir(at, lasts) {
    const steady = { attack: 140, hold: lasts * 0.6 };
    tone(at, lasts, 0.045, 92, 128, { ...steady, wave: "sawtooth" });
    hiss(at, lasts, 0.1, 620, 900, { ...steady, sharp: 3, shake: 13 });
  },
  /// Tape being pulled out fast.
  pull(at, lasts) {
    hiss(at, lasts, 0.3, 700, 3000, { sharp: 3, attack: lasts * 0.25, hold: lasts * 0.3, shake: 47 });
  },
  /// Tape racing back in, higher and higher.
  rewind(at, lasts) {
    const steady = { attack: lasts * 0.3, hold: lasts * 0.5 };
    hiss(at, lasts, 0.22, 900, 4200, { ...steady, sharp: 5, shake: 31 });
    tone(at, lasts, 0.05, 260, 940, { ...steady, wave: "triangle" });
  },
  /// Paper or tape flying past.
  whoosh(at, lasts) {
    hiss(at, lasts, 0.34, 420, 1500, { sharp: 0.8, attack: lasts * 0.45 });
  },
  /// A calendar page turning over.
  flap(at) {
    hiss(at, 60, 0.4, 900, 2300, { sharp: 1.2, attack: 14 });
  },
};

/// The sounds above, for a slide that starts `offset` ms from now.
export function cues(offset) {
  return Object.fromEntries(
    Object.entries(SOUNDS).map(([name, make]) => [
      name,
      (at, ...options) => context && make(offset + at, ...options),
    ]),
  );
}
