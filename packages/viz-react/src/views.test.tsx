import { readFileSync } from "node:fs";
import type { Step, Trace } from "@shivumat/viz-core";
import { parseTrace } from "@shivumat/viz-core/schema";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ArrayView } from "./ArrayView.js";
import { SceneView } from "./SceneView.js";
import { cellHighlights, changedVars, describeArray } from "./describe.js";
import { CodePanel, CostPanel, Narration, VariablesPanel, revealInBox } from "./panels.js";

const trace = (name: string): Trace =>
  parseTrace(
    JSON.parse(
      readFileSync(new URL(`../../viz-core/fixtures/${name}.json`, import.meta.url), "utf8"),
    ),
  );

const bubble = trace("bubble-sort.small");
const search = trace("binary-search.predict");
const step = (t: Trace, i: number): Step => {
  const s = t.steps[i];
  if (!s) throw new Error(`no step ${i}`);
  return s;
};
const arrayOf = (s: Step) => (s.state as { array: number[] }).array;

describe("text alternatives", () => {
  it("describes comparisons, pointers and values from the step", () => {
    const s = step(bubble, 1);
    expect(describeArray(arrayOf(s), s.highlights)).toBe(
      "Array of 3 values: 3, 1, 2. Comparing index 0 (3) and index 1 (1). Pointer j at index 0.",
    );
  });

  it("names several pointers and final cells", () => {
    const s = step(search, 1);
    expect(describeArray(arrayOf(s), s.highlights)).toBe(
      "Array of 6 values: 1, 3, 5, 7, 9, 11. Comparing index 2 (5). Active index 0 (1) and index 5 (11). Pointers lo at index 0, mid at index 2 and hi at index 5.",
    );
    const last = step(bubble, 8);
    expect(describeArray(arrayOf(last), last.highlights)).toContain(
      "Final index 0 (1), index 1 (2) and index 2 (3).",
    );
  });

  it("lets the most informative state win a cell and keeps every label", () => {
    const cells = cellHighlights(
      [
        { target: "array[1]", state: "done" },
        { target: "array[1]", state: "change", label: "k" },
        { target: "stack", state: "active" },
      ],
      3,
    );
    expect(cells[1]).toEqual({ index: 1, state: "change", labels: ["k"] });
    expect(cells[0]?.state).toBeUndefined();
  });

  it("handles an empty array", () => {
    expect(describeArray([], [])).toBe("Empty array.");
  });
});

describe("ArrayView", () => {
  it("renders one cell per value with its state, and the description as the figure's text alternative", () => {
    const s = step(bubble, 1);
    const html = renderToStaticMarkup(<ArrayView values={arrayOf(s)} highlights={s.highlights} />);
    expect(html.match(/class="vr-cell"/g)).toHaveLength(3);
    expect(html.match(/class="vr-cell" data-viz="compare"/g)).toHaveLength(2);
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain("Comparing index 0 (3) and index 1 (1).");
    expect(html).toMatch(/aria-describedby="[^"]+"/);
  });

  it("draws tiles mid-flight toward the next step, but describes only the current step", () => {
    const now = step(bubble, 1);
    const after = step(bubble, 2);
    const html = renderToStaticMarkup(
      <ArrayView
        values={arrayOf(now)}
        highlights={now.highlights}
        next={{ values: arrayOf(after), highlights: after.highlights, t: 0.5 }}
      />,
    );
    // 3 and 1 swap: both tiles are half-way (28px) and arcing.
    expect(html.match(/translate\(28 -?\d+(\.\d+)?\)/g)).toHaveLength(2);
    expect(html).toContain("Comparing index 0 (3) and index 1 (1).");
  });

  it("with reduced motion, draws no in-between positions", () => {
    const now = step(bubble, 1);
    const after = step(bubble, 2);
    const html = renderToStaticMarkup(
      <ArrayView
        values={arrayOf(now)}
        highlights={now.highlights}
        next={{ values: arrayOf(after), highlights: after.highlights, t: 0.4 }}
        reducedMotion
      />,
    );
    expect(html.match(/translate\((\d+) 30\)/g)).toHaveLength(3);
  });

  it("shows an explicit empty state when the step has no array", () => {
    expect(renderToStaticMarkup(<ArrayView values={undefined} highlights={[]} />)).toContain(
      "This step has no array to draw.",
    );
  });
});

describe("panels follow the step", () => {
  it("CodePanel marks exactly the current line", () => {
    const s = step(bubble, 2);
    const html = renderToStaticMarkup(<CodePanel code={bubble.algorithm.code} line={s.line} />);
    expect(html.match(/aria-current="step"/g)).toHaveLength(1);
    expect(html).toContain("Line 5 of 10");
    expect(renderToStaticMarkup(<CodePanel code={bubble.algorithm.code} line={null} />)).toContain(
      "Not on a line",
    );
  });

  it("VariablesPanel marks values that changed since the previous step, with the old value", () => {
    const html = renderToStaticMarkup(
      <VariablesPanel step={step(search, 2)} previous={step(search, 1)} />,
    );
    expect(changedVars(step(search, 2), step(search, 1))).toEqual(new Set(["lo"]));
    expect(html.match(/data-change="true"/g)).toHaveLength(1);
    expect(html).toContain("was 0");
    expect(renderToStaticMarkup(<VariablesPanel step={step(bubble, 0)} />)).toContain(
      "No variables yet.",
    );
  });

  it("CostPanel shows this step's increase", () => {
    const html = renderToStaticMarkup(
      <CostPanel step={step(search, 2)} previous={step(search, 1)} />,
    );
    expect(html).toContain("+2");
    expect(html).toContain("up 2 this step");
    expect(renderToStaticMarkup(<CostPanel step={{ counters: {} }} />)).toContain(
      "Nothing counted yet.",
    );
  });

  it("Narration announces the step sentence politely", () => {
    const html = renderToStaticMarkup(<Narration step={step(bubble, 2)} />);
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain("3 is greater than 1, so swap them.");
  });
});

describe("revealInBox", () => {
  const rect = (top: number, bottom: number) => ({
    getBoundingClientRect: () => ({ top, bottom }),
  });
  const box = (scrollHeight: number) => ({
    scrollTop: 0,
    clientHeight: 100,
    scrollHeight,
    ...rect(0, 100),
  });

  it("scrolls a box that overflows so the target line is inside it", () => {
    const b = box(400);
    revealInBox(b, rect(130, 150));
    expect(b.scrollTop).toBe(50);
    revealInBox(b, rect(-30, -10));
    expect(b.scrollTop).toBe(20);
  });

  it("leaves a box that doesn't overflow alone (and never touches the page)", () => {
    const b = box(100);
    revealInBox(b, rect(600, 620));
    expect(b.scrollTop).toBe(0);
  });
});

describe("SceneView twins", () => {
  const scene = {
    nodes: [
      { id: "h0", label: "5", x: 0, y: 0, shape: "circle" as const },
      { id: "arr-h0", label: "5", x: 0, y: 2 },
      { id: "solo", label: "9", x: 1, y: 2 },
    ],
    edges: [],
  };
  it("makes a node with a twin focusable and names it, and leaves the rest alone", () => {
    const twins = new Map([
      ["h0", { twin: "arr-h0", name: "5 in the tree, array index 0" }],
      ["arr-h0", { twin: "h0", name: "5 at array index 0" }],
    ]);
    const html = renderToStaticMarkup(<SceneView scene={scene} highlights={[]} twins={twins} />);
    expect(html).toContain('aria-label="5 in the tree, array index 0"');
    expect(html).toContain('aria-label="5 at array index 0"');
    // The scroll box plus the two twins; the drawing is a group, no longer hidden.
    expect(html.match(/tabindex="0"/g)).toHaveLength(3);
    expect(html).not.toContain('focusable="false"');
    expect(html).toContain('role="group" aria-label="Structure: each value in both views"');
  });
  it("adds nothing without twins", () => {
    const html = renderToStaticMarkup(<SceneView scene={scene} highlights={[]} />);
    expect(html.match(/tabindex="0"/g)).toHaveLength(1);
    expect(html).toContain('aria-hidden="true" focusable="false"');
  });
});
