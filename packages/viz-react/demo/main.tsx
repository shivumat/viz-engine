/**
 * Demo harness for the views. Prev/Next only moves an index through a recorded list of
 * steps; it is NOT the player (state machine and tweens are hand-written in viz-core).
 */
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@shivumat/tokens/tokens.css";
import "@shivumat/tokens/viz.css";
import "@shivumat/tokens/base.css";
import "../src/styles.css";
import "./demo.css";

import type { Trace } from "@shivumat/viz-core";
import { mergeSort } from "@shivumat/viz-algorithms";
import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import binarySearch from "../../viz-core/fixtures/binary-search.predict.json";
import bubbleSort from "../../viz-core/fixtures/bubble-sort.small.json";
import { ArrayView, CodePanel, CostPanel, Narration, VariablesPanel } from "../src/index.js";

const merge: Trace = {
  version: 1,
  algorithm: mergeSort.meta,
  input: [38, 27, 43, 3, 9, 82, 10, 3, 61],
  steps: [...mergeSort.run([38, 27, 43, 3, 9, 82, 10, 3, 61])].map((s, index) => ({ index, ...s })),
};

const traces: Record<string, Trace> = {
  "bubble-sort": bubbleSort as Trace,
  "binary-search": binarySearch as Trace,
  "merge-sort": merge,
};

function Demo() {
  const params = new URLSearchParams(location.search);
  const [id, setId] = useState(params.get("algo") ?? "bubble-sort");
  const [index, setIndex] = useState(Number(params.get("step") ?? 0));
  const trace = traces[id] ?? merge;
  const last = trace.steps.length - 1;
  const at = Math.min(Math.max(0, index), last);
  const step = trace.steps[at];
  if (!step) return null;
  const previous = trace.steps[at - 1];
  const array = (step.state as { array?: number[] }).array;

  return (
    <main className="demo">
      <header className="demo-header">
        <div>
          <h1 className="demo-title">{trace.algorithm.title}</h1>
          <p className="demo-meta">
            {trace.algorithm.complexity.time} time · {trace.algorithm.complexity.space} space
          </p>
        </div>
        <label className="demo-select">
          <span>Algorithm</span>
          <select
            value={id}
            onChange={(e) => {
              setId(e.target.value);
              setIndex(0);
            }}
          >
            {Object.entries(traces).map(([key, t]) => (
              <option key={key} value={key}>
                {t.algorithm.title}
              </option>
            ))}
          </select>
        </label>
      </header>

      <section className="demo-stage" aria-label="Current step">
        <Narration step={step} />
        <ArrayView values={array} highlights={step.highlights} />
        <div className="demo-controls">
          <button type="button" onClick={() => setIndex(at - 1)} disabled={at === 0}>
            Previous
          </button>
          <p className="demo-position">
            Step {at + 1} of {last + 1}
          </p>
          <button type="button" onClick={() => setIndex(at + 1)} disabled={at === last}>
            Next
          </button>
        </div>
      </section>

      <div className="demo-panels">
        <CodePanel code={trace.algorithm.code} line={step.line} />
        <VariablesPanel step={step} previous={previous} />
        <CostPanel step={step} previous={previous} />
      </div>
    </main>
  );
}

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <Demo />
    </StrictMode>,
  );
}
