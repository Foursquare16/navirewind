// Moves between the slides: taps, keys, the timer, pausing and muting.
//
// Every slide's CSS is its finished picture. An animation only describes how to get there, so
// reduced motion, a skipped slide and a replay all end in the same place.

import { find } from "./page.js";
import * as sound from "./sound.js";

const TAP_MS = 250; // A touch longer than this is a hold, not a tap.
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

/// `slides` is a list of { id, seconds, ground, bar, enter(play, cue), leave(play, cue, from, next) }.
/// `leave` animates the change to the next slide and returns the time in milliseconds when that
/// slide starts. `goBack` does the same for a step back. `showCard` ends when the card is closed.
export function startStory(slides, goBack, showCard) {
  let current = 0;
  let paused = false;
  let animations = [];

  const main = find("main");
  const sections = slides.map((slide) => find(`#${slide.id}`));
  const [back, pause, next, mute] = ["#back", "#pause", "#next", "#mute"].map((id) => find(id));
  const last = slides.length - 1;
  const bars = slides.map(() => {
    const bar = document.createElement("i");
    const track = document.createElement("span");
    track.append(bar);
    find(".progress").append(track);
    return bar;
  });

  // Makes a function that adds animations to the current slide, all starting `offset` ms from now.
  function player(offset) {
    const latest = new Map(); // The last animation of every property, for each element.
    return (element, frames, { at = 0, lasts = 600, ease = "linear", loop = false } = {}) => {
      const before = latest.get(element) ?? {};
      const properties = Object.keys(frames[0]).filter((name) => name !== "offset" && name !== "easing");
      const previous = properties.map((name) => before[name]).find(Boolean);

      const effect = new KeyframeEffect(element, frames, {
        delay: offset + at,
        duration: lasts,
        easing: ease,
        iterations: loop ? Infinity : 1,
        direction: loop === "alternate" ? "alternate" : "normal",
        // Only the first one may hold its first frame while it waits.
        fill: previous ? "forwards" : "both",
      });
      const animation = new Animation(effect);
      animations.push(animation);
      latest.set(element, { ...before, ...Object.fromEntries(properties.map((name) => [name, animation])) });

      // Safari drops a running animation when a later one of the same property is waiting on the
      // same element. So the later one is only added when the earlier one has finished.
      if (previous) {
        previous.addEventListener("finish", () => {
          if (previous.playState !== "finished") return; // Cancelled in the meantime.
          animation.play();
          animation.startTime = previous.startTime; // Keeps them on one clock, whatever was paused.
          if (paused) animation.pause();
        });
      } else {
        animation.play();
      }
      return animation;
    };
  }

  function show(index, { direction = 1, byTimer = false } = {}) {
    if (index > last) return;
    index = Math.max(index, 0); // Back on the first slide plays it again.
    // A slide takes longer to read out than to watch, so those from the timer would pile up.
    main.setAttribute("aria-live", byTimer ? "off" : "polite");

    // Cancelling everything first is what makes fast taps and replays safe.
    animations.forEach((animation) => animation.cancel());
    animations = [];
    sound.stopSounds();
    setPaused(false);

    const from = sections[current];
    const to = sections[index];
    const slide = slides[index];
    const leave = direction < 0 ? goBack : slides[current].leave;
    for (const section of sections) {
      section.hidden = section !== to;
      section.classList.remove("leaving");
      section.removeAttribute("aria-hidden");
    }
    current = index;

    bars.forEach((bar, number) => (bar.style.transform = `scaleX(${number <= index ? 1 : 0})`));
    back.textContent = index === 0 ? "Replay" : "Back";
    next.textContent = index === last ? "Rewind" : "Next";

    pause.hidden = reducedMotion.matches;
    if (reducedMotion.matches) {
      color(slide);
      sound.cues(0).click(0);
      if (from !== to) player(0)(to, [{ opacity: 0 }, { opacity: 1 }], { lasts: 250 });
      return;
    }

    let start = 0;
    if (from !== to) {
      from.hidden = false;
      from.classList.add("leaving");
      from.setAttribute("aria-hidden", "true");
      const play = player(0);
      start = leave(play, sound.cues(0), from, slide);
      play(from, [{ visibility: "visible" }, { visibility: "hidden" }], { lasts: start }).onfinish = () => {
        from.hidden = true;
        color(slide);
      };
    } else {
      color(slide);
    }
    slide.enter(player(start), sound.cues(start));

    // The progress bar is also the timer.
    const timer = player(start)(bars[index], [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], {
      lasts: slide.seconds * 1000,
    });
    timer.onfinish = () => show(current + 1, { byTimer: true });
  }

  function color({ ground, bar }) {
    document.body.style.setProperty("--ground", ground);
    document.body.style.setProperty("--bar", bar);
    find("meta[name=theme-color]").content = ground;
  }

  function setPaused(value) {
    paused = value;
    pause.textContent = paused ? "Play" : "Pause";
    sound.setPaused(paused);
    for (const animation of animations) {
      if (paused && animation.playState === "running") animation.pause();
      // A finished animation would start again, so only paused ones may play.
      if (!paused && animation.playState === "paused") {
        // Pausing takes a moment, and an animation can reach its end within it.
        if (animation.currentTime < animation.effect.getComputedTiming().endTime) animation.play();
        else animation.finish();
      }
    }
  }

  function rewind() {
    show(0);
    main.focus({ preventScroll: true }); // The button that was pressed may be gone.
  }

  // Tap to move, hold to pause.
  let touch = null;
  main.addEventListener("pointerdown", (event) => {
    if (touch || event.button !== 0 || event.target.closest("button")) return;
    touch = { id: event.pointerId, time: event.timeStamp, wasPaused: paused };
    main.setPointerCapture(event.pointerId);
    setPaused(true);
  });
  main.addEventListener("pointerup", (event) => {
    if (event.pointerId !== touch?.id) return;
    const { time, wasPaused } = touch;
    touch = null;
    if (event.timeStamp - time > TAP_MS) {
      setPaused(wasPaused);
    } else if (event.clientX < innerWidth / 3) {
      show(current - 1, { direction: -1 });
    } else if (current < last) {
      show(current + 1);
    } else {
      setPaused(wasPaused);
    }
  });
  main.addEventListener("pointercancel", (event) => {
    if (event.pointerId !== touch?.id) return;
    setPaused(touch.wasPaused);
    touch = null;
  });
  main.addEventListener("contextmenu", (event) => event.preventDefault());

  back.addEventListener("click", () => show(current - 1, { direction: -1 }));
  next.addEventListener("click", () => (current === last ? rewind() : show(current + 1)));
  pause.addEventListener("click", () => setPaused(!paused));
  find("#rewind").addEventListener("click", rewind);
  const save = find("#save");
  save.addEventListener("click", async () => {
    const wasPaused = paused;
    setPaused(true);
    await showCard();
    setPaused(wasPaused);
    save.focus({ preventScroll: true }); // Safari does not focus a button that is tapped.
  });
  document.addEventListener("keydown", (event) => {
    if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
    if (find("#card").open) return;
    if (event.key === "ArrowRight") show(current + 1);
    if (event.key === "ArrowLeft") show(current - 1, { direction: -1 });
    if (event.key === " " && !reducedMotion.matches && !event.target.closest("button")) setPaused(!paused);
  });

  // The pressed state is what a screen reader announces.
  const showMuted = () => mute.setAttribute("aria-pressed", sound.isMuted());
  mute.hidden = !sound.isReady();
  mute.addEventListener("click", () => {
    sound.setMuted(!sound.isMuted());
    showMuted();
  });
  showMuted();

  // Nobody is watching a hidden tab.
  let pausedByTab = false;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && !paused) {
      pausedByTab = true;
      setPaused(true);
    } else if (!document.hidden && pausedByTab) {
      pausedByTab = false;
      setPaused(false);
    }
  });
  reducedMotion.addEventListener("change", () => show(current));

  find("nav").hidden = false;
  main.focus({ preventScroll: true });
  show(0);
}
