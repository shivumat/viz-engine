/**
 * LayersView (D47 phase 3a): the markup at the end of every transition is exactly the next
 * step at rest, so playing, stepping and scrubbing never jump; a write in flight is drawn once.
 */
import { mergeSort, type ArrayState } from "@shivumat/viz-algorithms";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LayersView } from "./LayersView.js";
import { recursionLayouts } from "./semantics/recursion.js";

const input = [38, 27, 43, 3, 9, 82, 10];
const steps = [...mergeSort.run(input)];
const layouts = recursionLayouts(
  steps.map((s) => s.action),
  input.length,
);
const at = (k: number) => steps[k]?.state as ArrayState;
const domain = [Math.min(...input), Math.max(...input)] as const;

// useId differs between separate renders; compare markup with ids normalised.
const html = (el: React.ReactElement) =>
  renderToStaticMarkup(el).replace(/_r_[^"]*_|:r[0-9a-z]+:/gi, "ID");

describe("LayersView", () => {
  for (const reducedMotion of [false, true]) {
    it(`ends every transition on the next step at rest (reduced motion: ${reducedMotion})`, () => {
      for (let k = 0; k + 1 < steps.length; k++) {
        const s = at(k),
          n = at(k + 1);
        const end = html(
          <LayersView
            domain={domain}
            layouts={layouts}
            index={k}
            values={s.array}
            lanes={s.lanes}
            next={{ values: n.array, lanes: n.lanes, action: steps[k + 1]?.action, t: 1 }}
            reducedMotion={reducedMotion}
          />,
        );
        const rest = html(
          <LayersView
            domain={domain}
            layouts={layouts}
            index={k + 1}
            values={n.array}
            lanes={n.lanes}
            reducedMotion={reducedMotion}
          />,
        );
        expect(end, `step ${k} → ${k + 1}`).toBe(rest);
      }
    });
  }

  it("draws a write in flight once, rising from its half", () => {
    const k = steps.findIndex(
      (s, i) => s.action?.verb === "merge" && steps[i + 1]?.action?.verb === "write",
    );
    const s = at(k),
      n = at(k + 1);
    const mid = html(
      <LayersView
        domain={domain}
        layouts={layouts}
        index={k}
        values={s.array}
        lanes={s.lanes}
        next={{ values: n.array, lanes: n.lanes, action: steps[k + 1]?.action, t: 0.4 }}
      />,
    );
    expect(mid.match(/is-moving/g)).toHaveLength(1);
    const still = html(
      <LayersView
        domain={domain}
        layouts={layouts}
        index={k}
        values={s.array}
        lanes={s.lanes}
        next={{ values: n.array, lanes: n.lanes, action: steps[k + 1]?.action, t: 0.4 }}
        reducedMotion
      />,
    );
    expect(still).not.toContain("is-moving");
  });

  it("describes the step in text", () => {
    const k = steps.findIndex((s) => s.action?.verb === "merge");
    const s = at(k);
    const out = html(
      <LayersView domain={domain} layouts={layouts} index={k} values={s.array} lanes={s.lanes} />,
    );
    expect(out).toMatch(/Merging indices \d+ to \d+ at depth \d: 0 of \d+ slots filled/);
  });
});
