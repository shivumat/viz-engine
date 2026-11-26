/**
 * The array family's marks (D47 phase 2). The property that matters most is continuity: the
 * last frame of a transition equals the next step drawn at rest, so playing, scrubbing and
 * stepping never jump. Checked over every consecutive pair of steps of the six sorts.
 */
import type { StepAction } from "@shivumat/viz-core";
import { physicsFor } from "@shivumat/tokens/choreo";
import {
  bubbleSort,
  heapSort,
  insertionSort,
  mergeSort,
  quickSort,
  selectionSort,
} from "@shivumat/viz-algorithms";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { arrayMarks, type MarkInput } from "./array.js";

const SORTS = [bubbleSort, insertionSort, mergeSort, selectionSort, quickSort, heapSort];
const physics = physicsFor("lab");

function pairs(input: number[]) {
  const out: {
    a: StepAction | undefined;
    b: StepAction | undefined;
    from: number[];
    to: number[];
  }[] = [];
  for (const algo of SORTS) {
    const steps = [...algo.run(input)];
    for (let k = 0; k + 1 < steps.length; k++) {
      const s = steps[k],
        n = steps[k + 1];
      if (!s || !n) continue;
      out.push({ a: s.action, b: n.action, from: s.state.array, to: n.state.array });
    }
  }
  return out;
}

const base = (over: Partial<MarkInput>): MarkInput => ({
  values: [],
  toValues: [],
  current: undefined,
  next: undefined,
  t: 0,
  physics,
  reducedMotion: false,
  ...over,
});

describe("continuity", () => {
  for (const reducedMotion of [false, true]) {
    it(`the end of every transition is the next step at rest (reduced motion: ${reducedMotion})`, () => {
      fc.assert(
        fc.property(fc.array(fc.integer({ min: 0, max: 9 }), { maxLength: 7 }), (input) => {
          for (const { a, b, from, to } of pairs(input)) {
            const end = arrayMarks(
              base({ values: from, toValues: to, current: a, next: b, t: 1, reducedMotion }),
            );
            const rest = arrayMarks(
              base({ values: to, toValues: to, current: b, t: 0, reducedMotion }),
            );
            expect(end).toEqual(rest);
          }
        }),
        { numRuns: 60 },
      );
    });

    it(`the start of every transition is the current step at rest (reduced motion: ${reducedMotion})`, () => {
      for (const { a, b, from, to } of pairs([4, 1, 3, 1, 5, 2])) {
        const start = arrayMarks(
          base({ values: from, toValues: to, current: a, next: b, t: 0, reducedMotion }),
        );
        const rest = arrayMarks(
          base({ values: from, toValues: from, current: a, t: 0, reducedMotion }),
        );
        expect(start).toEqual(rest);
      }
    });
  }
});

describe("what the marks say", () => {
  const compare = (i: number, j: number, left: number, right: number): StepAction => ({
    verb: "compare",
    targets: [`array[${i}]`, `array[${j}]`],
    detail: { left, right, relation: left > right ? ">" : left < right ? "<" : "≤" },
  });

  it("a compare lifts both values and tips the beam toward the larger, with the relation as text", () => {
    const m = arrayMarks(base({ values: [5, 1], toValues: [5, 1], current: compare(0, 1, 5, 1) }));
    expect(m.lift[0]).toBe(-physics.lift);
    expect(m.lift[1]).toBe(-physics.lift);
    expect(m.beams).toHaveLength(1);
    expect(m.beams[0]).toMatchObject({ a: 0, b: 1, text: "5 > 1", opacity: 1 });
    expect(m.beams[0]?.angle).toBeLessThan(0); // the left (larger) end goes down
    const right = arrayMarks(
      base({ values: [1, 5], toValues: [1, 5], current: compare(0, 1, 1, 5) }),
    );
    expect(right.beams[0]?.angle).toBeGreaterThan(0);
  });

  it("a swap sends the larger value over the top and the smaller underneath", () => {
    const swap: StepAction = { verb: "swap", targets: ["array[0]", "array[1]"] };
    const m = arrayMarks(base({ values: [5, 1], toValues: [1, 5], next: swap, t: 0.5 }));
    expect(m.exchange).toBeDefined();
    const ex = m.exchange;
    if (!ex) return;
    const over = ex.a === 0 ? ex.dyA : ex.dyB; // slot 0 holds the larger value, 5
    const under = ex.a === 0 ? ex.dyB : ex.dyA;
    expect(over).toBeLessThan(0);
    expect(under).toBeGreaterThan(0);
  });

  it("reduced motion: no lifts and no exchange, but the beam and its text are drawn finished", () => {
    const m = arrayMarks(
      base({
        values: [5, 1],
        toValues: [5, 1],
        next: compare(0, 1, 5, 1),
        t: 0.7,
        reducedMotion: true,
      }),
    );
    expect(m.lift).toEqual({});
    expect(m.exchange).toBeUndefined();
    expect(m.beams[0]).toMatchObject({ opacity: 1, chipOpacity: 1, chipScale: 1 });
  });

  it("an unknown verb draws nothing extra: the default tween stays in charge", () => {
    const m = arrayMarks(
      base({
        values: [1],
        toValues: [1],
        next: { verb: "teleport", targets: ["array[0]"] },
        t: 0.5,
      }),
    );
    expect(m).toEqual({ lift: {}, beams: [] });
  });
});
