/**
 * Call-stack cards (D47 phase 3c): the end of every transition is the next step at rest, a return
 * lifts a card away, a call drops one on, and reduced motion snaps.
 */
import { physicsFor } from "@shivumat/tokens/choreo";
import { nQueens, permutations, subsets } from "@shivumat/viz-algorithms";
import { describe, expect, it } from "vitest";
import { stackCards, type StackInput } from "./stack.js";

const physics = physicsFor("lab");
const runs = [
  [...subsets.run([1, 2, 3])],
  [...permutations.run([1, 2, 3])],
  [...nQueens.run(6)],
].map((r) => r.map((s) => s.action));
const cards = (over: Partial<StackInput>) =>
  stackCards({ action: undefined, physics, reducedMotion: false, ...over });

describe("stack cards", () => {
  for (const reducedMotion of [false, true]) {
    it(`the end of every transition is the next step at rest (reduced motion: ${reducedMotion})`, () => {
      for (const actions of runs) {
        for (let k = 0; k + 1 < actions.length; k++) {
          const end = cards({
            action: actions[k],
            next: { action: actions[k + 1], t: 1 },
            reducedMotion,
          });
          expect(end, `step ${k}`).toEqual(cards({ action: actions[k + 1], reducedMotion }));
        }
      }
    });
  }

  it("at rest the cards are the frames, bottom first, with the newest call on top", () => {
    const actions = runs[2] ?? [];
    const k = actions.findIndex((a) => a?.verb === "undo");
    const rest = cards({ action: actions[k] });
    expect(rest.map((c) => c.name)).toEqual(rest.map((_, d) => `place(${d + 1})`));
    expect(rest.filter((c) => c.top)).toEqual([rest.at(-1)]);
    expect(rest.at(-1)?.doing).toMatch(/^undo col \d+$/);
  });

  it("a returning call lifts off and fades while a new one drops on", () => {
    const actions = runs[0] ?? [];
    // A leaf records, then the next call is a sibling: one frame leaves, one arrives.
    const k = actions.findIndex(
      (a, i) => a?.verb === "record" && actions[i + 1]?.verb === "record",
    );
    const mid = cards({ action: actions[k], next: { action: actions[k + 1], t: 0.4 } });
    const leaving = mid.filter((c) => c.dy < 0 && c.opacity < 1);
    expect(leaving.length).toBeGreaterThanOrEqual(2);
    const still = cards({
      action: actions[k],
      next: { action: actions[k + 1], t: 0.4 },
      reducedMotion: true,
    });
    expect(still.every((c) => c.dy === 0 && c.opacity === 1)).toBe(true);
  });
});
