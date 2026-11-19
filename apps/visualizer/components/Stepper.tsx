"use client";

/**
 * Step-through for a recorded trace: Previous / Next, keyboard (← → Home End) and a
 * shareable ?step= link. Steps switch instantly (D37). This is a placeholder for the
 * hand-written player and tween engine in viz-core, which will own time and motion.
 */
import type { ArrayState } from "@shivumat/viz-algorithms";
import type { Trace } from "@shivumat/viz-core";
import { ArrayView, CodePanel, CostPanel, Narration, VariablesPanel } from "@shivumat/viz-react";
import { useCallback, useEffect, useState } from "react";

export function Stepper({ trace }: { trace: Trace<ArrayState> }) {
  const last = trace.steps.length - 1;
  const [index, setIndex] = useState(0);
  // Set once hydrated, so tests (and styles, if ever needed) know the keys are live.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  const go = useCallback((next: number) => setIndex(Math.min(Math.max(0, next), last)), [last]);

  // Read ?step= once on load (1-based in the URL, like the "Step n of m" label).
  useEffect(() => {
    const fromUrl = Number(new URLSearchParams(window.location.search).get("step"));
    if (Number.isInteger(fromUrl) && fromUrl >= 1) go(fromUrl - 1);
  }, [go]);

  // Keep the URL shareable without adding history entries.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (index === 0) url.searchParams.delete("step");
    else url.searchParams.set("step", String(index + 1));
    window.history.replaceState(null, "", url);
  }, [index]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, select, textarea, [contenteditable='true']")) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const moves: Record<string, () => number> = {
        ArrowRight: () => index + 1,
        ArrowLeft: () => index - 1,
        Home: () => 0,
        End: () => last,
      };
      const move = moves[e.key];
      if (!move) return;
      e.preventDefault();
      go(move());
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, index, last]);

  const step = trace.steps[index];
  if (!step) return null;
  const previous = trace.steps[index - 1];

  return (
    <>
      <section className="vz-stage" aria-label="Current step" data-ready={ready || undefined}>
        <Narration step={step} />
        <ArrayView values={step.state.array} highlights={step.highlights} />
        <div className="vz-controls">
          <button type="button" onClick={() => go(0)} disabled={index === 0}>
            First
          </button>
          <button type="button" onClick={() => go(index - 1)} disabled={index === 0}>
            Previous
          </button>
          <p className="vz-position" aria-live="off">
            Step {index + 1} of {last + 1}
          </p>
          <button type="button" onClick={() => go(index + 1)} disabled={index === last}>
            Next
          </button>
          <button type="button" onClick={() => go(last)} disabled={index === last}>
            Last
          </button>
        </div>
        <p className="vz-hint">
          Keys: <kbd>←</kbd> <kbd>→</kbd> step, <kbd>Home</kbd> <kbd>End</kbd> jump.
        </p>
      </section>

      <div className="vz-panels">
        <CodePanel code={trace.algorithm.code} line={step.line} />
        <VariablesPanel step={step} previous={previous} />
        <CostPanel step={step} previous={previous} />
      </div>
    </>
  );
}
