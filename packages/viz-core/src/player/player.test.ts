import { describe, expect, it } from "vitest";
import { createPlayer, MAX_SPEED, MIN_SPEED, type PlayerOptions } from "./player.js";

/** A clock the test moves by hand. */
function fakeClock() {
  let t = 0;
  return { now: () => t, advance: (ms: number) => (t += ms) };
}

function setup(extra: Partial<PlayerOptions> = {}) {
  const clock = fakeClock();
  const player = createPlayer({ length: 5, stepMs: 100, clock, ...extra });
  const elapse = (ms: number) => {
    clock.advance(ms);
    player.tick();
  };
  return { player, clock, elapse, s: () => player.getState() };
}

describe("idle", () => {
  it("starts idle at step 0 at speed 1", () => {
    expect(setup().s()).toMatchObject({ mode: "idle", index: 0, progress: 0, speed: 1, length: 5 });
  });

  it("idle → playing on play; ticks do nothing while idle", () => {
    const { player, elapse, s } = setup();
    elapse(500);
    expect(s().index).toBe(0);
    player.play();
    expect(s().mode).toBe("playing");
  });

  it("play at the last step restarts from 0", () => {
    const { player, s } = setup();
    player.seek(4);
    player.play();
    expect(s()).toMatchObject({ mode: "playing", index: 0 });
  });

  it("a one-step trace cannot play", () => {
    const { player, s } = setup({ length: 1 });
    player.play();
    expect(s().mode).toBe("idle");
  });

  it("rejects an empty trace", () => {
    expect(() => createPlayer({ length: 0 })).toThrow(RangeError);
  });
});

describe("playing", () => {
  it("advances progress with time and speed, then the index", () => {
    const { player, elapse, s } = setup();
    player.play();
    elapse(50);
    expect(s()).toMatchObject({ index: 0, progress: 0.5 });
    elapse(60);
    expect(s().index).toBe(1);
    expect(s().progress).toBeCloseTo(0.1);
    player.setSpeed(2);
    elapse(50);
    expect(s().index).toBe(2);
    expect(s().progress).toBeCloseTo(0.1);
  });

  it("crosses several steps in one long frame", () => {
    const { player, elapse, s } = setup();
    player.play();
    elapse(250);
    expect(s()).toMatchObject({ index: 2, mode: "playing" });
    expect(s().progress).toBeCloseTo(0.5);
  });

  it("playing → idle at the last step", () => {
    const { player, elapse, s } = setup();
    player.play();
    elapse(10_000);
    expect(s()).toMatchObject({ mode: "idle", index: 4, progress: 0 });
  });

  it("playing → idle on pause, snapping to the current step", () => {
    const { player, elapse, s } = setup();
    player.play();
    elapse(130);
    player.pause();
    expect(s()).toMatchObject({ mode: "idle", index: 1, progress: 0 });
  });

  it("toggle switches between playing and idle", () => {
    const { player, s } = setup();
    player.toggle();
    expect(s().mode).toBe("playing");
    player.toggle();
    expect(s().mode).toBe("idle");
  });

  it("time spent idle is not replayed when playback resumes", () => {
    const { player, clock, elapse, s } = setup();
    player.play();
    player.pause();
    clock.advance(10_000);
    player.play();
    elapse(50);
    expect(s()).toMatchObject({ index: 0, progress: 0.5 });
  });
});

describe("manual navigation (from any mode, lands on a step, stops playback)", () => {
  it("stepForward / stepBack / seek clamp to the trace", () => {
    const { player, s } = setup();
    player.stepBack();
    expect(s().index).toBe(0);
    player.stepForward();
    player.stepForward();
    expect(s().index).toBe(2);
    player.seek(99);
    expect(s().index).toBe(4);
    player.stepForward();
    expect(s().index).toBe(4);
    player.seek(-3);
    expect(s().index).toBe(0);
  });

  it("stepping while playing stops playback", () => {
    const { player, elapse, s } = setup();
    player.play();
    elapse(30);
    player.stepForward();
    expect(s()).toMatchObject({ mode: "idle", index: 1, progress: 0 });
  });

  it("stepBack mid-transition returns to the step being left", () => {
    const { player, elapse, s } = setup();
    player.play();
    elapse(140);
    player.stepBack();
    expect(s()).toMatchObject({ mode: "idle", index: 1, progress: 0 });
  });

  it("speed is clamped to 0.25–4×", () => {
    const { player, s } = setup();
    player.setSpeed(100);
    expect(s().speed).toBe(MAX_SPEED);
    player.setSpeed(0);
    expect(s().speed).toBe(MIN_SPEED);
  });
});

describe("scrubbing", () => {
  it("idle → scrubbing → idle, landing on the nearest step", () => {
    const { player, s } = setup();
    player.beginScrub();
    expect(s().mode).toBe("scrubbing");
    player.scrubTo(2.4);
    expect(s()).toMatchObject({ index: 2 });
    expect(s().progress).toBeCloseTo(0.4);
    player.scrubTo(2.6);
    player.endScrub();
    expect(s()).toMatchObject({ mode: "idle", index: 3, progress: 0 });
  });

  it("playing → scrubbing → playing resumes where the scrub landed", () => {
    const { player, elapse, s } = setup();
    player.play();
    player.beginScrub();
    elapse(500);
    expect(s().index).toBe(0);
    player.scrubTo(1.2);
    player.endScrub();
    expect(s()).toMatchObject({ mode: "playing", index: 1, progress: 0 });
  });

  it("scrubbing clamps to the ends and does not resume at the last step", () => {
    const { player, s } = setup();
    player.play();
    player.beginScrub();
    player.scrubTo(-5);
    expect(s()).toMatchObject({ index: 0, progress: 0 });
    player.scrubTo(50);
    expect(s()).toMatchObject({ index: 4, progress: 0 });
    player.endScrub();
    expect(s().mode).toBe("idle");
  });

  it("scrubTo and endScrub do nothing outside a scrub", () => {
    const { player, s } = setup();
    player.scrubTo(3);
    player.endScrub();
    expect(s()).toMatchObject({ mode: "idle", index: 0 });
  });
});

describe("predicting", () => {
  const asksBefore = (i: number) => i === 2;

  it("playing → predicting before a step with a question, then → playing on answer", () => {
    const { player, elapse, s } = setup({ asksBefore });
    player.play();
    elapse(150);
    expect(s()).toMatchObject({ mode: "predicting", index: 1, progress: 0 });
    elapse(1_000);
    expect(s().index).toBe(1);
    player.answer();
    expect(s().mode).toBe("playing");
    elapse(100);
    expect(s().index).toBe(2);
  });

  it("idle → predicting when play starts right before a question", () => {
    const { player, s } = setup({ asksBefore });
    player.seek(1);
    player.play();
    expect(s()).toMatchObject({ mode: "predicting", index: 1 });
    player.play();
    expect(s().mode).toBe("predicting");
  });

  it("answer does nothing outside predict mode", () => {
    const { player, s } = setup();
    player.answer();
    expect(s().mode).toBe("idle");
  });
});

describe("subscriptions", () => {
  it("notifies on change only, and unsubscribes", () => {
    const { player } = setup();
    const seen: string[] = [];
    const off = player.subscribe((st) => seen.push(`${st.mode}:${st.index}`));
    player.seek(0);
    player.stepForward();
    player.play();
    off();
    player.pause();
    expect(seen).toEqual(["idle:1", "playing:1"]);
  });
});
