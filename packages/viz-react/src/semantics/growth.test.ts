/**
 * Big-O as a surface (D47 phase 5): every step's columns are the run's values, capped at the
 * chart's top; the end of every transition is the next step at rest.
 */
import type { ChartState } from "@shivumat/viz-core";
import { physicsFor } from "@shivumat/tokens/choreo";
import { bigOGrowth } from "@shivumat/viz-algorithms";
import { describe, expect, it } from "vitest";
import { growthSurface } from "./surface.js";

const physics = physicsFor("lab");
const steps = [...bigOGrowth.run(12)];
const focusOf = (k: number) => steps[k]?.highlights[0]?.target.replace(/^series\./, "");
const at = (k: number, reducedMotion = false, t?: number) =>
  growthSurface({
    state: steps[k]?.state as ChartState,
    focus: focusOf(k),
    next:
      t === undefined
        ? undefined
        : { state: steps[k + 1]?.state as ChartState, focus: focusOf(k + 1), t },
    physics,
    reducedMotion,
  });

describe("growth surface", () => {
  for (const reduced of [false, true]) {
    it(`the end of every transition is the next step at rest (reduced motion: ${reduced})`, () => {
      for (let k = 0; k + 1 < steps.length; k++)
        expect(at(k, reduced, 1), `step ${k}`).toEqual(at(k + 1, reduced));
    });
  }

  it("columns up to n hold the values, capped at the top; later ones are empty", () => {
    for (let k = 0; k < steps.length; k++) {
      const { chart } = steps[k]?.state as ChartState;
      const s = at(k);
      for (const c of s.columns) {
        const series = chart.series.find((x) => c.id.startsWith(`${x.id}-`));
        const v = series?.values[c.col] ?? 0;
        if (c.col + 1 <= chart.n) {
          expect(c.value).toBe(v);
          expect(c.height).toBeCloseTo(Math.min(v, chart.yMax) / chart.yMax, 12);
        } else expect(c).toMatchObject({ value: null, height: 0, tone: "empty" });
      }
    }
  });

  it("puts the cheapest class in front and marks a value leaving the chart", () => {
    const k = steps.findIndex((s) => s.narration.includes("leaves the chart"));
    const s = at(k);
    const front = s.headers.find((h) => h.axis === "row" && h.at === s.rows - 1);
    expect(front?.label).toBe("O(1)");
    expect(s.columns.find((c) => c.tone === "kept")?.id).toMatch(/^exp-/);
    expect(s.formula?.text).toMatch(/off the chart/);
  });
});
