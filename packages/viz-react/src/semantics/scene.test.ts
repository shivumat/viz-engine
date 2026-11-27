/**
 * Scene marks (D47 phase 4): Dijkstra's relax pulse and verdict chip, the heap's rule on an edge.
 * Continuity: the end of every transition equals the next step at rest.
 */
import type { StepAction } from "@shivumat/viz-core";
import { physicsFor } from "@shivumat/tokens/choreo";
import { bfs, dfs, dijkstra, minHeap, topoSort, unionFind } from "@shivumat/viz-algorithms";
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
  ...[bfs, dfs].map((algo) =>
    [...algo.run({ edges: ["A-B", "A-C", "B-D", "C-D", "D-E", "C-F"], start: "A" })].map(
      (s) => s.action,
    ),
  ),
  [...topoSort.run({ edges: ["A-C", "B-C", "C-D", "B-E", "E-D"], start: "A" })].map(
    (s) => s.action,
  ),
  [
    ...unionFind.run({
      size: 8,
      unions: [
        [0, 1],
        [2, 3],
        [1, 3],
        [4, 5],
        [6, 7],
        [5, 7],
        [3, 7],
        [0, 6],
      ],
    }),
  ].map((s) => s.action),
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

  it("a find sends one pulse up the whole parent path and names the root", () => {
    const find: StepAction = {
      verb: "find",
      targets: ["node.u3", "node.u1", "node.u0"],
      detail: { x: 3, root: 0, path: [3, 1, 0] },
    };
    const mid = sceneMarks(base({ next: find, t: 0.3 }));
    expect(mid.pulses).toEqual([
      expect.objectContaining({ path: ["u3", "u1", "u0"], text: "find" }),
    ]);
    expect(sceneMarks(base({ current: find })).chips[0]).toMatchObject({
      at: "u0",
      text: "root 0",
    });
  });

  it("BFS says whether a neighbour is new or seen; Kahn says when a node is ready", () => {
    const explore = (fresh: boolean): StepAction => ({
      verb: "explore",
      targets: ["node.g-A", "node.g-B", "edge.A-B"],
      detail: { fresh, distance: 1 },
    });
    expect(sceneMarks(base({ current: explore(true) })).chips[0]?.text).toBe("d = 1, queued");
    expect(sceneMarks(base({ current: explore(false) })).chips[0]).toMatchObject({ tone: "fail" });
    const removed: StepAction = {
      verb: "remove-edge",
      targets: ["node.g-A", "node.g-C", "edge.A-C"],
      detail: { indegree: 0, ready: true },
    };
    expect(sceneMarks(base({ current: removed })).chips[0]).toMatchObject({
      text: "in-degree 0 ✓",
      tone: "ok",
    });
  });
});
