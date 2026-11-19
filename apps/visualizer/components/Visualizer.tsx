"use client";

/**
 * The Visualizer screen: the viz-core player drives position and time, the tween engine
 * draws in-between frames, and the panels show the current step. A ?step= link opens on
 * that step and stays in sync while you navigate (not on every animation frame).
 */
import type { ArrayState } from "@shivumat/viz-algorithms";
import type { Trace } from "@shivumat/viz-core";
import {
  ArrayView,
  CodePanel,
  CostPanel,
  Narration,
  PlayerControls,
  usePlayer,
  usePlayerKeys,
  usePrefersReducedMotion,
  VariablesPanel,
  type Marker,
} from "@shivumat/viz-react";
import { useEffect, useMemo, useState } from "react";

/** Steps where a value reached its final place: worth a tick on the scrubber. */
function milestones(trace: Trace<ArrayState>): Marker[] {
  const out: Marker[] = [];
  let doneBefore = 0;
  for (const step of trace.steps) {
    const done = step.highlights.filter((h) => h.state === "done").length;
    if (done > doneBefore && step.index > 0) out.push({ index: step.index, label: step.narration });
    doneBefore = done;
  }
  return out;
}

export function Visualizer({ trace }: { trace: Trace<ArrayState> }) {
  const [state, player] = usePlayer(trace.steps.length, { stepMs: 650 });
  usePlayerKeys(player);
  const reducedMotion = usePrefersReducedMotion();
  const markers = useMemo(() => milestones(trace), [trace]);
  const [ready, setReady] = useState(false);

  // Open on ?step= (1-based), once.
  useEffect(() => {
    const fromUrl = Number(new URLSearchParams(window.location.search).get("step"));
    if (Number.isInteger(fromUrl) && fromUrl >= 1) player.seek(fromUrl - 1);
    setReady(true);
  }, [player]);

  // Keep the link shareable when the step settles (not during playback or a scrub).
  useEffect(() => {
    if (!ready || state.mode === "playing" || state.mode === "scrubbing") return;
    const url = new URL(window.location.href);
    if (state.index === 0) url.searchParams.delete("step");
    else url.searchParams.set("step", String(state.index + 1));
    window.history.replaceState(null, "", url);
  }, [ready, state.index, state.mode]);

  const step = trace.steps[state.index];
  if (!step) return null;
  const following = state.progress > 0 ? trace.steps[state.index + 1] : undefined;
  const previous = trace.steps[state.index - 1];

  return (
    <>
      <section className="vz-stage" aria-label="Current step" data-ready={ready || undefined}>
        <Narration step={step} />
        <ArrayView
          values={step.state.array}
          highlights={step.highlights}
          next={
            following
              ? {
                  values: following.state.array,
                  highlights: following.highlights,
                  t: state.progress,
                }
              : undefined
          }
          reducedMotion={reducedMotion}
        />
        <PlayerControls state={state} player={player} markers={markers} />
        <p className="vz-hint">
          Keys: <kbd>Space</kbd> play or pause, <kbd>←</kbd> <kbd>→</kbd> step, <kbd>Home</kbd>{" "}
          <kbd>End</kbd> jump.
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
