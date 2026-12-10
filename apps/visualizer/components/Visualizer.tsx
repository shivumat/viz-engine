"use client";

/**
 * The bench (D39): stage, trace strip and transport on the left; code, variables and cost
 * pinned on the right, so the moving picture and the line it runs are always seen together.
 * The viz-core player drives time; the tween engine draws in-between frames.
 */
import { heapTwins, type ArrayState } from "@shivumat/viz-algorithms";
import type { ChartState, SceneState, Trace } from "@shivumat/viz-core";
import {
  BarsView,
  CodePanel,
  CostMeter,
  LanesView,
  LayersView,
  recursionLayouts,
  formulaOf,
  framesOf,
  isStackRun,
  StackView,
  growthSurface,
  isTableRun,
  surfaceMax,
  valueSurface,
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
import { physicsFor } from "@shivumat/tokens/choreo";
import { createSonifier } from "@shivumat/tokens/moods";
import { useEffect, useMemo, useRef, useState } from "react";
import type { StageState } from "../lib/catalog";
import { useShortcutsOn } from "../lib/shortcuts";
import { ShareStep, useBenchAnalytics } from "./BenchAnalytics";
import { KeyboardHelp } from "./KeyboardHelp";
import { SoundToggle, useLabEffects } from "./LabEffects";
import { SurfaceView } from "./SurfaceView";
import { PredictCard, PredictToggle, usePredictPreference } from "./PredictCard";
import { TutorPanel, type TutorTarget } from "./TutorPanel";

type Sheet = "code" | "tutor" | "vars" | "cost";
const SHEETS: readonly (readonly [Sheet, string])[] = [
  ["code", "Code"],
  ["tutor", "Tutor"],
  ["vars", "Variables"],
  ["cost", "Cost"],
];

const isScene = (s: StageState): s is SceneState => "nodes" in s;
const isChart = (s: StageState): s is ChartState => "chart" in s;
/** The series a Big-O step is about, from its `series.<id>` highlight. */
const focusOf = (highlights: readonly { target: string }[]) =>
  highlights.find((h) => h.target.startsWith("series."))?.target.slice("series.".length);

export function Visualizer({
  trace,
  bounds,
  tutor,
}: {
  trace: Trace<StageState>;
  bounds: Record<string, CostBound>;
  tutor?: TutorTarget | undefined;
}) {
  // Predict-lite (D46): while playing, pause before a step that asks a question. The player
  // keeps the options it was made with, so the check reads the latest preference through refs.
  const [predicting, setPredicting] = usePredictPreference();
  const askRef = useRef({ on: predicting, trace });
  askRef.current = { on: predicting, trace };
  const [state, player] = usePlayer(trace.steps.length, {
    stepMs: 650,
    asksBefore: (i) => askRef.current.on && !!askRef.current.trace.steps[i]?.predict,
  });
  const hasQuestions = useMemo(() => trace.steps.some((s) => s.predict), [trace]);
  const question = state.mode === "predicting" ? trace.steps[state.index + 1]?.predict : undefined;
  usePlayerKeys(player, useShortcutsOn());
  const reducedMotion = usePrefersReducedMotion();
  const [ready, setReady] = useState(false);
  const [sheet, setSheet] = useState<Sheet>("code");
  const stageRef = useRef<HTMLDivElement>(null);
  const sparkRef = useRef<HTMLCanvasElement>(null);
  const sonifier = useMemo(() => createSonifier(), []);
  useLabEffects(stageRef, sparkRef, state.index, state.mode === "scrubbing", sonifier, ready);
  useBenchAnalytics(state, ready);
  // Divide-and-conquer runs (merge sort splits, quicksort partitions) can be shown as layers (D47).
  const layouts = useMemo(() => {
    const recursive = (verb: string | undefined) => verb === "split" || verb === "partition";
    if (!trace.steps.some((s) => recursive(s.action?.verb))) return undefined;
    const first = trace.steps[0]?.state;
    const n = first && "array" in first ? first.array.length : 0;
    return recursionLayouts(
      trace.steps.map((s) => s.action),
      n,
    );
  }, [trace]);
  // DP tables can be shown as a value surface in WebGL (D47 phase 5).
  const tableMax = useMemo(
    () =>
      isTableRun(trace.steps.map((s) => s.action))
        ? surfaceMax(trace.steps.map((s) => s.state).filter(isScene))
        : undefined,
    [trace],
  );
  const views = layouts
    ? ([
        ["layers", "Layers"],
        ["bars", "Bars"],
      ] as const)
    : tableMax !== undefined
      ? ([
          ["surface", "Surface"],
          ["table", "Table"],
        ] as const)
      : trace.steps[0] && isChart(trace.steps[0].state)
        ? ([
            ["surface", "Surface"],
            ["chart", "Chart"],
          ] as const)
        : undefined;
  // Backtracking runs carry their call stack (D47 phase 3c); size the view for the deepest one.
  const stackDepth = useMemo(() => {
    if (!isStackRun(trace.steps.map((s) => s.action))) return undefined;
    return Math.max(1, ...trace.steps.map((s) => framesOf(s.action)?.length ?? 0));
  }, [trace]);
  const [chosen, setView] = useState<string | undefined>(undefined);
  const view = views?.some(([key]) => key === chosen) ? chosen : views?.[0][0];
  // One height scale for the whole run, so layers never resize mid-merge.
  const domain = useMemo((): [number, number] | undefined => {
    const first = trace.steps[0]?.state;
    if (!first || !("array" in first) || first.array.length === 0) return undefined;
    return [Math.min(...first.array), Math.max(...first.array)];
  }, [trace]);

  useEffect(() => {
    const fromUrl = Number(new URLSearchParams(window.location.search).get("step"));
    // A step the run doesn't have is ignored here; AlgorithmBench tells the person why.
    if (Number.isInteger(fromUrl) && fromUrl >= 1 && fromUrl <= trace.steps.length)
      player.seek(fromUrl - 1);
    setReady(true);
  }, [player, trace]);

  useEffect(() => {
    if (!ready || state.mode === "playing" || state.mode === "scrubbing") return;
    const url = new URL(window.location.href);
    if (state.index === 0) url.searchParams.delete("step");
    else url.searchParams.set("step", String(state.index + 1));
    window.history.replaceState(null, "", url);
  }, [ready, state.index, state.mode]);

  const step = trace.steps[state.index];
  // The heap is drawn twice (tree and array): hovering or focusing either copy rings both.
  const twins = useMemo(
    () =>
      trace.algorithm.id === "min-heap" && step && isScene(step.state)
        ? heapTwins(step.state)
        : undefined,
    [trace.algorithm.id, step],
  );
  if (!step) return null;
  const following = state.progress > 0 ? trace.steps[state.index + 1] : undefined;
  const previous = trace.steps[state.index - 1];

  return (
    <div className="vz-bench" data-mood="lab" data-ready={ready || undefined}>
      <section className="vz-bench-main" aria-label="Current step">
        <Narration step={step} />
        {question ? (
          <PredictCard
            key={state.index}
            predict={question}
            algo={trace.algorithm.id}
            step={state.index + 2}
            onReveal={() => player.answer()}
          />
        ) : null}
        {views ? (
          <fieldset className="vz-view">
            <legend>View</legend>
            {views.map(([key, name]) => (
              <label key={key}>
                <input
                  type="radio"
                  name="stage-view"
                  value={key}
                  checked={view === key}
                  onChange={() => setView(key)}
                />
                {name}
              </label>
            ))}
          </fieldset>
        ) : null}
        <div className="vz-stage" ref={stageRef}>
          <canvas ref={sparkRef} className="vz-sparks" aria-hidden="true" />
          {isChart(step.state) && view === "surface" ? (
            <SurfaceView
              surface={growthSurface({
                state: step.state,
                focus: focusOf(step.highlights),
                next:
                  following && isChart(following.state)
                    ? {
                        state: following.state,
                        focus: focusOf(following.highlights),
                        t: state.progress,
                      }
                    : undefined,
                physics: BENCH_PHYSICS,
                reducedMotion,
              })}
              description={step.state.alt ?? ""}
              fallback={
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
              }
            />
          ) : isChart(step.state) ? (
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
          ) : isScene(step.state) && tableMax !== undefined && view === "surface" ? (
            <SurfaceView
              surface={valueSurface({
                state: step.state,
                action: step.action,
                next:
                  following && isScene(following.state)
                    ? { state: following.state, action: following.action, t: state.progress }
                    : undefined,
                max: tableMax,
                physics: BENCH_PHYSICS,
                reducedMotion,
              })}
              description={`${step.state.alt ?? ""} ${formulaOf(step.action) ?? ""}`.trim()}
              fallback={
                <SceneView
                  scene={step.state}
                  highlights={step.highlights}
                  action={step.action}
                  physics={BENCH_PHYSICS}
                  next={
                    following && isScene(following.state)
                      ? {
                          scene: following.state,
                          highlights: following.highlights,
                          t: state.progress,
                          action: following.action,
                        }
                      : undefined
                  }
                  reducedMotion={reducedMotion}
                />
              }
            />
          ) : isScene(step.state) ? (
            <>
              <SceneView
                scene={step.state}
                highlights={step.highlights}
                action={step.action}
                physics={BENCH_PHYSICS}
                twins={twins}
                next={
                  following && isScene(following.state)
                    ? {
                        scene: following.state,
                        highlights: following.highlights,
                        t: state.progress,
                        action: following.action,
                      }
                    : undefined
                }
                reducedMotion={reducedMotion}
              />
              {stackDepth !== undefined ? (
                <StackView
                  action={step.action}
                  next={following ? { action: following.action, t: state.progress } : undefined}
                  maxDepth={stackDepth}
                  physics={BENCH_PHYSICS}
                  reducedMotion={reducedMotion}
                />
              ) : null}
            </>
          ) : layouts && view === "layers" && "array" in step.state ? (
            <LayersView
              layouts={layouts}
              index={state.index}
              values={step.state.array}
              lanes={step.state.lanes}
              next={
                following && "array" in following.state
                  ? {
                      values: following.state.array,
                      lanes: following.state.lanes,
                      action: following.action,
                      t: state.progress,
                    }
                  : undefined
              }
              reducedMotion={reducedMotion}
              physics={BENCH_PHYSICS}
              domain={domain}
              action={step.action}
            />
          ) : (
            <ArrayStage
              state={step.state}
              highlights={step.highlights}
              action={step.action}
              following={
                following && !isScene(following.state) && !isChart(following.state)
                  ? {
                      state: following.state,
                      highlights: following.highlights,
                      action: following.action,
                    }
                  : undefined
              }
              t={state.progress}
              reducedMotion={reducedMotion}
            />
          )}
        </div>
        <TraceStrip steps={trace.steps} state={state} player={player} />
      </section>

      <aside className="vz-bench-side" aria-label="Code and state" data-sheet={sheet}>
        {/* Below 48rem the panels are one-at-a-time sheets; above, all show and this is hidden. */}
        <div className="vz-sheet-tabs" role="group" aria-label="Show panel">
          {SHEETS.filter(([key]) => key !== "tutor" || tutor).map(([key, name]) => (
            <button
              key={key}
              type="button"
              className="vz-sheet-tab"
              aria-pressed={sheet === key}
              onClick={() => setSheet(key)}
            >
              {name}
            </button>
          ))}
        </div>
        <div className="vz-sheet" data-for="code">
          <CodePanel code={trace.algorithm.code} line={step.line} />
        </div>
        {tutor ? (
          <div className="vz-sheet" data-for="tutor">
            <TutorPanel target={tutor} trace={trace} index={state.index} />
          </div>
        ) : null}
        <div className="vz-readouts">
          <div className="vz-sheet" data-for="vars">
            <VariablesPanel step={step} previous={previous} />
          </div>
          <div className="vz-sheet" data-for="cost">
            <section className="vr-panel" aria-labelledby="cost-title">
              <h2 id="cost-title" className="vr-panel-title">
                Cost against the bound
              </h2>
              <CostMeter counters={step.counters} previous={previous?.counters} bounds={bounds} />
            </section>
          </div>
        </div>
      </aside>

      <div className="vz-bench-controls" role="group" aria-label="Playback">
        <Transport state={state} player={player} />
        <div className="vz-bench-extras">
          <SoundToggle sonifier={sonifier} />
          {hasQuestions ? (
            <PredictToggle
              on={predicting}
              algo={trace.algorithm.id}
              onChange={(on) => {
                setPredicting(on);
                if (!on && state.mode === "predicting") player.answer();
              }}
            />
          ) : null}
          <ShareStep index={state.index} />
          <KeyboardHelp />
        </div>
        <p className="vz-hint">
          <kbd>Space</kbd> play · <kbd>←</kbd> <kbd>→</kbd> step · <kbd>Home</kbd> <kbd>End</kbd>{" "}
          jump · drag the strip to scrub · <kbd>?</kbd> all keys
        </p>
      </div>
    </div>
  );
}

/** The bench is in the lab mood (D40), so bodies move with lab's physics (D47). */
const BENCH_PHYSICS = physicsFor("lab");

export function ArrayStage({
  state,
  highlights,
  action,
  following,
  t,
  reducedMotion,
}: {
  state: ArrayState;
  highlights: Trace<ArrayState>["steps"][number]["highlights"];
  action?: Trace<ArrayState>["steps"][number]["action"];
  following:
    | {
        state: ArrayState;
        highlights: Trace<ArrayState>["steps"][number]["highlights"];
        action?: Trace<ArrayState>["steps"][number]["action"];
      }
    | undefined;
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
                action: following.action,
              }
            : undefined
        }
        inPlay={state.window}
        action={action}
        physics={BENCH_PHYSICS}
        reducedMotion={reducedMotion}
      />
      <LanesView lanes={state.lanes} />
    </>
  );
}
