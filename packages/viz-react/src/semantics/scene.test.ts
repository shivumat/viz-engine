/**
 * Scene marks (D47 phase 4): Dijkstra's relax pulse and verdict chip, the heap's rule on an edge.
 * Continuity: the end of every transition equals the next step at rest.
 */
import type { StepAction } from "@shivumat/viz-core";
import { physicsFor } from "@shivumat/tokens/choreo";
import { dijkstra, minHeap } from "@shivumat/viz-algorithms";
import { describe, expect, it } from "vitest";
import { sceneMarks, type SceneMarkInput } from "./scene.js";

const physics = physicsFor("lab");
const base = (over: Partial<SceneMarkInput>): SceneMarkInput => ({
  current: undefined,
  next: undefined,
  t: 0,
  physics,
  reducedMotion: false,
  ...over,
});

const runs: (StepAction | undefined)[][] = [
  [
    ...dijkstra.run({
      edges: ["A-B:4", "A-C:1", "C-B:2", "B-D:1", "C-D:5", "C-E:9", "B-E:8", "D-E:3"],
      start: "A",
    }),
  ].map((s) => s.action),
  [...minHeap.run({ ops: ["5", "3", "8", "1", "pop", "9", "2", "pop", "pop"] })].map(
    (s) => s.action,
  ),
];

describe("scene marks", () => {
  for (const reducedMotion of [false, true]) {
    it(`the end of every transition is the next step at rest (reduced motion: ${reducedMotion})`, () => {
      for (const actions of runs) {
        for (let k = 0; k + 1 < actions.length; k++) {
          const end = sceneMarks(
            base({ current: actions[k], next: actions[k + 1], t: 1, reducedMotion }),
          );
          const rest = sceneMarks(base({ current: actions[k + 1], reducedMotion }));
          expect(end, `step ${k}`).toEqual(rest);
        }
      }
    });
  }

  const relax = (better: boolean): StepAction => ({
    verb: "relax",
    targets: ["node.g-C", "node.g-D", "edge.e3"],
    detail: { from: 1, weight: 5, through: 6, old: better ? null : 4, better },
  });

  it("a relax sends a pulse carrying d(u)+w, then a chip says whether it beats the old distance", () => {
    const mid = sceneMarks(base({ next: relax(true), t: 0.3 }));
    expect(mid.pulses).toEqual([expect.objectContaining({ from: "g-C", to: "g-D", text: "1+5" })]);
    const rest = sceneMarks(base({ current: relax(true) }));
    expect(rest.pulses).toEqual([]);
    expect(rest.chips).toEqual([
      expect.objectContaining({ at: "g-D", text: "6 < ∞", tone: "change", opacity: 1 }),
    ]);
    const refused = sceneMarks(base({ current: relax(false) }));
    expect(refused.chips[0]).toMatchObject({ text: "6 ≥ 4 ✗", tone: "fail" });
  });

  it("a heap check marks the edge with the rule and draws the parent arithmetic on the array", () => {
    const check: StepAction = {
      verb: "check",
      targets: ["node.h2", "node.h5", "node.arr-h2", "node.arr-h5"],
      detail: { parent: 8, child: 2, p: 2, i: 5, ok: false },
    };
    const m = sceneMarks(base({ current: check }));
    expect(m.chips).toEqual([
      expect.objectContaining({ edge: ["h2", "h5"], text: "8 ≤ 2 ✗", tone: "fail" }),
    ]);
    expect(m.arcs).toEqual([
      expect.objectContaining({ from: "arr-h5", to: "arr-h2", text: "parent = ⌊(5−1)/2⌋ = 2" }),
    ]);
  });

  it("reduced motion: no pulse, chips drawn finished", () => {
    const m = sceneMarks(base({ next: relax(true), t: 0.7, reducedMotion: true }));
    expect(m.pulses).toEqual([]);
    expect(m.chips[0]).toMatchObject({ opacity: 1, scale: 1 });
  });
});
