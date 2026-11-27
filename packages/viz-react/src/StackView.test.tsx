/**
 * StackView (D47 phase 3c): the markup at the end of every transition is the next step at rest.
 */
import { nQueens, subsets } from "@shivumat/viz-algorithms";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { StackView } from "./StackView.js";

describe("StackView", () => {
  for (const reducedMotion of [false, true]) {
    it(`ends every transition on the next step at rest (reduced motion: ${reducedMotion})`, () => {
      for (const run of [[...subsets.run([1, 2, 3])], [...nQueens.run(5)]]) {
        const actions = run.map((s) => s.action);
        for (let k = 0; k + 1 < actions.length; k++) {
          const end = renderToStaticMarkup(
            <StackView
              action={actions[k]}
              next={{ action: actions[k + 1], t: 1 }}
              maxDepth={6}
              reducedMotion={reducedMotion}
            />,
          );
          const rest = renderToStaticMarkup(
            <StackView action={actions[k + 1]} maxDepth={6} reducedMotion={reducedMotion} />,
          );
          expect(end, `step ${k}`).toBe(rest);
        }
      }
    });
  }

  it("names every live call, the newest marked current", () => {
    const run = [...nQueens.run(4)];
    const k = run.findIndex((s) => s.action?.verb === "undo");
    const out = renderToStaticMarkup(<StackView action={run[k]?.action} maxDepth={4} />);
    expect(out.match(/class="vr-stack-card"/g)?.length).toBe(run[k]?.action?.detail?.depth);
    expect(out).toMatch(/aria-current="step"[^>]*>.*undo col \d+<\/span><\/li><\/ol>/);
  });
});
