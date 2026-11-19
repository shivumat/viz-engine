import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { sceneFrame, type SceneState } from "./scene.js";

const node = (id: string, label: string, x: number, y = 0) => ({ id, label, x, y });
const edge = (id: string, from: string, to: string) => ({ id, from, to });

/** a → b → c */
const list: SceneState = {
  nodes: [node("a", "1", 0), node("b", "2", 1), node("c", "3", 2)],
  edges: [edge("a.next", "a", "b"), edge("b.next", "b", "c")],
};

describe("sceneFrame", () => {
  it("shows exactly `from` at t = 0 and exactly `to` at t = 1", () => {
    const to: SceneState = {
      nodes: [node("a", "1", 0), node("b", "9", 3)],
      edges: [edge("a.next", "a", "b")],
    };
    const start = sceneFrame(list, to, 0);
    const visibleAt = (f: typeof start) =>
      f.nodes
        .filter((n) => n.opacity > 0)
        .map((n) => ({ id: n.id, x: n.x, label: n.labelMix === 1 ? n.label : n.previousLabel }));
    expect(visibleAt(start)).toEqual([
      { id: "a", x: 0, label: "1" },
      { id: "b", x: 1, label: "2" },
      { id: "c", x: 2, label: "3" },
    ]);
    const end = sceneFrame(list, to, 1);
    expect(visibleAt(end)).toEqual([
      { id: "a", x: 0, label: "1" },
      { id: "b", x: 3, label: "9" },
    ]);
    expect(end.edges.filter((e) => e.drawn > 0).map((e) => e.id)).toEqual(["a.next"]);
  });

  it("slides a moved node and cross-fades a changed label", () => {
    const to: SceneState = {
      nodes: [node("a", "1", 0), node("b", "5", 1, 2), node("c", "3", 2)],
      edges: list.edges,
    };
    const mid = sceneFrame(list, to, 0.5);
    const b = mid.nodes.find((n) => n.id === "b");
    expect(b?.y).toBeCloseTo(1);
    expect(b).toMatchObject({ label: "5", previousLabel: "2" });
    expect(b?.labelMix).toBeCloseTo(0.5);
  });

  it("grows new nodes in, shrinks removed ones out, draws and retracts edges", () => {
    const to: SceneState = {
      nodes: [node("a", "1", 0), node("b", "2", 1), node("d", "4", 3)],
      edges: [edge("a.next", "a", "b"), edge("b.next2", "b", "d")],
    };
    const mid = sceneFrame(list, to, 0.5);
    const c = mid.nodes.find((n) => n.id === "c");
    const d = mid.nodes.find((n) => n.id === "d");
    expect(c?.opacity).toBeCloseTo(0.5);
    expect(d?.opacity).toBeCloseTo(0.5);
    expect(d?.scale).toBeLessThan(1);
    expect(mid.edges.find((e) => e.id === "b.next2")?.drawn).toBeCloseTo(0.5);
    expect(mid.edges.find((e) => e.id === "b.next")?.drawn).toBeCloseTo(0.5);
  });

  it("swings a redirected pointer's head from the old target to the new one", () => {
    // Reversal step: b.next now points back at a.
    const to: SceneState = {
      nodes: list.nodes,
      edges: [edge("a.next", "a", "b"), edge("b.next", "b", "a")],
    };
    const mid = sceneFrame(list, to, 0.5);
    const bNext = mid.edges.find((e) => e.id === "b.next");
    expect(bNext?.x1).toBe(1);
    expect(bNext?.x2).toBeCloseTo(1); // half-way from c (x 2) to a (x 0)
    expect(bNext?.drawn).toBe(1);
  });

  it("reduced motion never draws an in-between frame", () => {
    const to: SceneState = { nodes: [node("a", "1", 5)], edges: [] };
    for (const t of [0.1, 0.3, 0.49]) {
      const f = sceneFrame(list, to, t, { reducedMotion: true });
      expect(f.nodes.find((n) => n.id === "a")?.x).toBe(0);
      expect(f.nodes.every((n) => n.opacity === 0 || n.opacity === 1)).toBe(true);
    }
  });

  it("is a pure function of (from, to, t)", () => {
    const scene = fc.record({
      nodes: fc.uniqueArray(
        fc.record({
          id: fc.constantFrom("a", "b", "c", "d"),
          label: fc.string({ maxLength: 2 }),
          x: fc.integer({ min: 0, max: 5 }),
          y: fc.integer({ min: 0, max: 3 }),
        }),
        { selector: (n) => n.id, maxLength: 4 },
      ),
      edges: fc.constant([] as SceneState["edges"]),
    });
    fc.assert(
      fc.property(scene, scene, fc.double({ min: 0, max: 1, noNaN: true }), (a, b, t) => {
        expect(sceneFrame(a, b, t)).toEqual(sceneFrame(a, b, t));
      }),
      { numRuns: 500 },
    );
  });
});
