"use client";

/**
 * The bench (D39): stage, trace strip and transport on the left; code, variables and cost
 * pinned on the right, so the moving picture and the line it runs are always seen together.
 * The viz-core player drives time; the tween engine draws in-between frames.
 */
import type { ArrayState } from "@shivumat/viz-algorithms";
import type { ChartState, SceneState, Trace } from "@shivumat/viz-core";
import {
  BarsView,
  CodePanel,
  CostMeter,
  LanesView,
  Narration,
  ChartView,
  SceneView,
  TraceStrip,
  Transport,
  usePlayer,
  usePlayerKeys,
  usePrefersReducedMotion,
  VariablesPanel,
  type CostBound,
} from "@shivumat/viz-react";
import { useEffect, useState } from "react";
import type { StageState } from "../lib/catalog";
import { TutorPanel, type TutorTarget } from "./TutorPanel";

const isScene = (s: StageState): s is SceneState => "nodes" in s;
const isChart = (s: StageState): s is ChartState => "chart" in s;

export function Visualizer({
  trace,
  bounds,
  tutor,
}: {
  trace: Trace<StageState>;
  bounds: Record<string, CostBound>;
  tutor?: TutorTarget | undefined;
}) {
  const [state, player] = usePlayer(trace.steps.length, { stepMs: 650 });
  usePlayerKeys(player);
  const reducedMotion = usePrefersReducedMotion();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const fromUrl = Number(new URLSearchParams(window.location.search).get("step"));
    if (Number.isInteger(fromUrl) && fromUrl >= 1) player.seek(fromUrl - 1);
    setReady(true);
  }, [player]);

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
    <div className="vz-bench" data-ready={ready || undefined}>
      <section className="vz-bench-main" aria-label="Current step">
        <Narration step={step} />
        <div className="vz-stage">
          {isChart(step.state) ? (
            <ChartView
              state={step.state}
              highlights={step.highlights}
              next={
                following && isChart(following.state)
                  ? { state: following.state, t: state.progress }
                  : undefined
              }
              reducedMotion={reducedMotion}
            />
          ) : isScene(step.state) ? (
            <SceneView
              scene={step.state}
              highlights={step.highlights}
              next={
                following && isScene(following.state)
                  ? { scene: following.state, highlights: following.highlights, t: state.progress }
                  : undefined
              }
              reducedMotion={reducedMotion}
            />
          ) : (
            <ArrayStage
              state={step.state}
              highlights={step.highlights}
              following={
                following && !isScene(following.state) && !isChart(following.state)
                  ? { state: following.state, highlights: following.highlights }
                  : undefined
              }
              t={state.progress}
              reducedMotion={reducedMotion}
            />
          )}
        </div>
        <TraceStrip steps={trace.steps} state={state} player={player} />
        <Transport state={state} player={player} />
        <p className="vz-hint">
          <kbd>Space</kbd> play · <kbd>←</kbd> <kbd>→</kbd> step · <kbd>Home</kbd> <kbd>End</kbd>{" "}
          jump · drag the strip to scrub
        </p>
      </section>

      <aside className="vz-bench-side" aria-label="Code and state">
        <CodePanel code={trace.algorithm.code} line={step.line} />
        {tutor ? <TutorPanel target={tutor} trace={trace} index={state.index} /> : null}
        <div className="vz-readouts">
          <VariablesPanel step={step} previous={previous} />
          <section className="vr-panel" aria-labelledby="cost-title">
            <h2 id="cost-title" className="vr-panel-title">
              Cost against the bound
            </h2>
            <CostMeter counters={step.counters} previous={previous?.counters} bounds={bounds} />
          </section>
        </div>
      </aside>
    </div>
  );
}

export function ArrayStage({
  state,
  highlights,
  following,
  t,
  reducedMotion,
}: {
  state: ArrayState;
  highlights: Trace<ArrayState>["steps"][number]["highlights"];
  following:
    { state: ArrayState; highlights: Trace<ArrayState>["steps"][number]["highlights"] } | undefined;
  t: number;
  reducedMotion: boolean;
}) {
  return (
    <>
      <BarsView
        values={state.array}
        highlights={highlights}
        next={
          following
            ? {
                values: following.state.array,
                highlights: following.highlights,
                t,
                inPlay: following.state.window,
              }
            : undefined
        }
        inPlay={state.window}
        reducedMotion={reducedMotion}
      />
      <LanesView lanes={state.lanes} />
    </>
  );
}
