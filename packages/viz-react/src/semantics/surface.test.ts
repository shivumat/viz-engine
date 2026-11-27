/**
 * Value surfaces (D47 phase 5): heights are true to the table, the end of every transition is the
 * next step at rest, and a fill says its rule.
 */
import type { SceneState, Step } from "@shivumat/viz-core";
import { physicsFor } from "@shivumat/tokens/choreo";
import { coinChange, fibTable, knapsack, lcs } from "@shivumat/viz-algorithms";
import { describe, expect, it } from "vitest";
import { surfaceMax, valueSurface, type SurfaceInput } from "./surface.js";

const physics = physicsFor("lab");
const runs: Step<SceneState>[][] = [
  [...fibTable.run(9)],
  [...coinChange.run({ coins: [1, 3, 4], amount: 10 })],
  [...lcs.run({ a: "ABCBDAB", b: "BDCABA" })],
  [...knapsack.run({ weights: [1, 3, 4], values: [15, 20, 30], capacity: 6 })],
].map((r) => r.map((s, index) => ({ index, ...s })));

const at = (steps: Step<SceneState>[], k: number, over: Partial<SurfaceInput> = {}) => {
  const s = steps[k] as Step<SceneState>;
  return valueSurface({
    state: s.state,
    action: s.action,
    max: surfaceMax(steps.map((x) => x.state)),
    physics,
    reducedMotion: false,
    ...over,
  });
};

describe("value surface", () => {
  for (const reducedMotion of [false, true]) {
    it(`the end of every transition is the next step at rest (reduced motion: ${reducedMotion})`, () => {
      for (const steps of runs) {
        for (let k = 0; k + 1 < steps.length; k++) {
          const n = steps[k + 1] as Step<SceneState>;
          const end = at(steps, k, {
            reducedMotion,
            next: { state: n.state, action: n.action, t: 1 },
          });
          expect(end, `step ${k}`).toEqual(at(steps, k + 1, { reducedMotion }));
        }
      }
    });
  }

  it("heights are the cell values over the run's maximum, and empty cells are flat", () => {
    const steps = runs[3] as Step<SceneState>[];
    const max = surfaceMax(steps.map((s) => s.state));
    expect(max).toBe(45); // items 1 and 3: 1kg + 4kg, $15 + $30
    const last = at(steps, steps.length - 1);
    expect(last.rows).toBe(4);
    expect(last.cols).toBe(7);
    const corner = last.columns.find((c) => c.row === 3 && c.col === 6);
    expect(corner).toMatchObject({ value: 45, height: 1 });
    const early = at(steps, 1);
    const unfilled = early.columns.find((c) => c.row === 3 && c.col === 6);
    expect(unfilled).toMatchObject({ value: null, height: 0, tone: "empty" });
  });

  it("a fill marks its target and sources, beams from each source, and writes its rule", () => {
    const steps = runs[2] as Step<SceneState>[];
    const k = steps.findIndex((s) => s.action?.detail?.rule === "diagonal");
    const s = at(steps, k);
    const target = (steps[k]?.action?.targets[0] ?? "").replace("node.", "");
    expect(s.columns.find((c) => c.id === target)?.tone).toBe("change");
    expect(s.beams).toHaveLength(1);
    expect(s.formula?.text).toMatch(/^\d+ \+ 1 = \d+$/);
    // Row and column headers come from the letters.
    expect(
      s.headers
        .filter((h) => h.axis === "col")
        .map((h) => h.label)
        .join(""),
    ).toBe("BDCABA");
  });

  it("a column grows into its new value during the transition, and the label switches half way", () => {
    const steps = runs[0] as Step<SceneState>[];
    const n = steps[3] as Step<SceneState>;
    const mid = at(steps, 2, { next: { state: n.state, action: n.action, t: 0.3 } });
    const target = mid.columns.find((c) => c.id === "d4");
    expect(target?.label).toBe("");
    expect(target?.height).toBeGreaterThan(0);
    const late = at(steps, 2, { next: { state: n.state, action: n.action, t: 0.6 } });
    expect(late.columns.find((c) => c.id === "d4")?.label).toBe("3");
    expect(late.formula?.text).toBe("2 + 1 = 3");
  });

  it("a coin that doesn't help is shown as kept, with the refusal in the formula", () => {
    const steps = runs[1] as Step<SceneState>[];
    const k = steps.findIndex((s) => s.action?.detail?.changed === false);
    const s = at(steps, k);
    expect(s.formula?.text).toMatch(/≥ .* ✗$/);
    expect(s.columns.some((c) => c.tone === "kept")).toBe(true);
  });
});
