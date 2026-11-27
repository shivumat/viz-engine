/**
 * Scene step actions are true to the trace (D47 phase 4). Dijkstra's `relax` and `settle` agree
 * with the distances in the node labels; the heap's `check` agrees with the values on that edge.
 */
import type { SceneState, Step } from "@shivumat/viz-core";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { dijkstra, minHeap } from "./index.js";

/** The distance in a Dijkstra node label ("C 7", "E ∞"); null for ∞. */
function distanceOf(state: SceneState, nodeTarget: string): number | null {
  const id = nodeTarget.replace(/^node\./, "");
  const label = state.nodes.find((n) => n.id === id)?.label ?? "";
  const d = label.split(" ").at(-1);
  return d === "∞" || d === undefined ? null : Number(d);
}
const labelOf = (state: SceneState, nodeTarget: string) =>
  state.nodes.find((n) => n.id === nodeTarget.replace(/^node\./, ""))?.label;

const names = ["A", "B", "C", "D", "E", "F"];
const graphs = fc
  .array(
    fc.record({
      a: fc.constantFrom(...names),
      b: fc.constantFrom(...names),
      w: fc.integer({ min: 1, max: 9 }),
    }),
    { minLength: 1, maxLength: 9 },
  )
  .map((es) => es.filter((e) => e.a !== e.b).map((e) => `${e.a}-${e.b}:${e.w}`))
  .filter((es) => es.length > 0);

describe("Dijkstra actions", () => {
  it("relax and settle agree with the labelled distances, on random graphs", () => {
    fc.assert(
      fc.property(graphs, (edges) => {
        const start = edges[0]?.[0] ?? "A";
        const steps: Step<SceneState>[] = [...dijkstra.run({ edges, start })].map((s, index) => ({
          index,
          ...s,
        }));
        const settled = new Set<string>();
        steps.forEach((step, k) => {
          const a = step.action;
          if (!a) return;
          const prev = steps[k - 1]?.state;
          if (a.verb === "relax") {
            const [u, v] = a.targets as [string, string];
            const d = a.detail ?? {};
            expect(distanceOf(step.state, u)).toBe(d.from);
            expect(d.through).toBe(Number(d.from) + Number(d.weight));
            if (prev) expect(distanceOf(prev, v)).toBe(d.old);
            const better = d.old === null || Number(d.through) < Number(d.old);
            expect(d.better).toBe(better);
            expect(distanceOf(step.state, v)).toBe(better ? d.through : d.old);
            expect(settled.has(v)).toBe(false);
          }
          if (a.verb === "settle") {
            const [u] = a.targets as [string];
            const du = distanceOf(step.state, u);
            expect(du).toBe(a.detail?.distance);
            // Final: no unsettled node is closer.
            for (const n of step.state.nodes) {
              const dn = distanceOf(step.state, `node.${n.id}`);
              if (
                n.id.startsWith("g-") &&
                !settled.has(`node.${n.id}`) &&
                `node.${n.id}` !== u &&
                dn !== null
              )
                expect(dn).toBeGreaterThanOrEqual(du ?? 0);
            }
            settled.add(u);
          }
        });
      }),
      { numRuns: 200 },
    );
  });
});

describe("min-heap actions", () => {
  const ops = fc.array(fc.oneof(fc.integer({ min: 0, max: 40 }).map(String), fc.constant("pop")), {
    maxLength: 14,
  });
  it("every check names a real parent and child edge and the rule's true outcome", () => {
    fc.assert(
      fc.property(ops, (list) => {
        for (const step of minHeap.run({ ops: list })) {
          const a = step.action;
          if (a?.verb !== "check") continue;
          const [parent, child] = a.targets as [string, string];
          const d = a.detail ?? {};
          expect(Number(labelOf(step.state, parent))).toBe(d.parent);
          expect(Number(labelOf(step.state, child))).toBe(d.child);
          expect(d.ok).toBe(Number(d.parent) <= Number(d.child));
          expect(d.p).toBe((Number(d.i) - 1) >> 1);
          const edge = step.state.edges.find(
            (e) => `node.${e.from}` === parent && `node.${e.to}` === child,
          );
          expect(edge, `edge ${parent} → ${child}`).toBeDefined();
        }
      }),
      { numRuns: 300 },
    );
  });
});
