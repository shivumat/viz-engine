import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createPlayer } from "./player.js";
import { arrayFrame, ease, type ArrayFrame } from "./tween.js";

/** The array a frame shows: visible items ordered by position. */
const shown = (frame: ArrayFrame) =>
  frame.items
    .filter((i) => i.opacity > 0)
    .sort((a, b) => a.x - b.x)
    .map((i) => i.value);

describe("arrayFrame", () => {
  it("shows exactly `from` at t = 0 and exactly `to` at t = 1, with nothing in flight", () => {
    const from = [3, 1, 2, 2];
    const to = [1, 2, 2, 3];
    expect(shown(arrayFrame(from, to, 0))).toEqual(from);
    const end = arrayFrame(from, to, 1);
    expect(shown(end)).toEqual(to);
    for (const item of end.items) {
      expect(Number.isInteger(item.x)).toBe(true);
      expect(item.lift).toBe(0);
    }
  });

  it("a swap crosses: one value arcs up, the other down, and both are mid-way at t = 0.5", () => {
    const frame = arrayFrame([5, 9], [9, 5], 0.5);
    const nine = frame.items.find((i) => i.value === 9);
    const five = frame.items.find((i) => i.value === 5);
    expect(five?.lift).toBeLessThan(0); // moving right → up
    expect(nine?.lift).toBeGreaterThan(0); // moving left → down
    expect(five?.x).toBeCloseTo(0.5);
    expect(nine?.x).toBeCloseTo(0.5);
  });

  it("matches equal values in order (stable), so a shift moves each value one slot", () => {
    const frame = arrayFrame([7, 4, 4, 1], [7, 1, 4, 4], 0.3);
    // Insertion of 1: both 4s shift right by one; 7 stays.
    const seven = frame.items.find((i) => i.value === 7);
    expect(seven).toMatchObject({ x: 0, lift: 0, fromIndex: 0, toIndex: 0 });
    const fours = frame.items
      .filter((i) => i.value === 4)
      .sort((a, b) => (a.fromIndex ?? 0) - (b.fromIndex ?? 0));
    expect(fours.map((i) => i.toIndex)).toEqual([2, 3]);
  });

  it("fades overwritten values out and written values in", () => {
    const frame = arrayFrame([3, 8], [3, 3], 0.5);
    const leaving = frame.items.find((i) => i.toIndex === null);
    const arriving = frame.items.find((i) => i.fromIndex === null);
    expect(leaving).toMatchObject({ value: 8, x: 1 });
    expect(arriving).toMatchObject({ value: 3, x: 1 });
    expect((leaving?.opacity ?? 0) + (arriving?.opacity ?? 0)).toBeCloseTo(1);
  });

  it("reduced motion never draws an in-between frame", () => {
    for (const t of [0, 0.2, 0.49]) {
      expect(
        arrayFrame([1, 2], [2, 1], t, { reducedMotion: true }).items.every(
          (i) => i.x % 1 === 0 && i.lift === 0,
        ),
      ).toBe(true);
    }
    expect(shown(arrayFrame([1, 2], [2, 1], 0.6, { reducedMotion: true }))).toEqual([2, 1]);
  });

  it("is a pure function: any (from, to, t) gives the same frame every time", () => {
    const arr = fc.array(fc.integer({ min: 0, max: 5 }), { maxLength: 10 });
    fc.assert(
      fc.property(arr, arr, fc.double({ min: 0, max: 1, noNaN: true }), (from, to, t) => {
        expect(arrayFrame(from, to, t)).toEqual(arrayFrame(from, to, t));
      }),
      { numRuns: 1_000 },
    );
  });

  it("ease is monotonic from 0 to 1", () => {
    expect(ease(0)).toBe(0);
    expect(ease(1)).toBe(1);
    for (let t = 0; t < 1; t += 0.01) expect(ease(t + 0.01)).toBeGreaterThanOrEqual(ease(t));
  });
});

describe("plan check: scrubbing back reproduces forward frames exactly", () => {
  it("frames captured while playing forward equal frames scrubbed backwards through the same positions", () => {
    const states = [
      [5, 1, 4, 2],
      [1, 5, 4, 2],
      [1, 4, 5, 2],
      [1, 4, 2, 5],
      [1, 2, 4, 5],
    ];
    let now = 0;
    const clock = { now: () => now };
    const player = createPlayer({ length: states.length, stepMs: 100, clock });
    const frameAt = () => {
      const { index, progress } = player.getState();
      const to = states[Math.min(index + 1, states.length - 1)] ?? [];
      return { position: index + progress, frame: arrayFrame(states[index] ?? [], to, progress) };
    };

    const forward: ReturnType<typeof frameAt>[] = [];
    player.play();
    while (player.getState().mode === "playing") {
      forward.push(frameAt());
      now += 7; // an uneven frame time, so positions are not round numbers
      player.tick();
    }

    player.beginScrub();
    for (const { position, frame } of [...forward].reverse()) {
      player.scrubTo(position);
      expect(frameAt().frame).toEqual(frame);
    }
    player.endScrub();
    expect(forward.length).toBeGreaterThan(40);
  });
});
