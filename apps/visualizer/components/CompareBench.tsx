"use client";

/**
 * Compare mode: two sorting algorithms on the same input, driven by one player so they race
 * step for step. Each side stops on its own last step; the counters show what each one spent.
 * The race remounts (keyed) whenever the input or a choice changes, so it always starts at 0.
 */
import type { ArrayState } from "@shivumat/viz-algorithms";
import type { Trace } from "@shivumat/viz-core";
import { Transport, usePlayer, usePlayerKeys, usePrefersReducedMotion } from "@shivumat/viz-react";
import { useShortcutsOn } from "../lib/shortcuts";
import { useEffect, useId, useMemo, useState, type FormEvent } from "react";
import { CATALOG, parseInput, randomInput, type AlgorithmDef } from "../lib/catalog";
import { ArrayStage } from "./Visualizer";

const SORTS = CATALOG.filter((d) => d.meta.topic === "sorting" && d.kind === "sort");
const DEFAULT_VALUES = [42, 7, 88, 15, 63, 29, 94, 3, 51, 76, 20, 68];

function Side({
  def,
  trace,
  index,
  progress,
  reducedMotion,
  onChange,
  other,
}: {
  def: AlgorithmDef;
  trace: Trace<ArrayState>;
  index: number;
  progress: number;
  reducedMotion: boolean;
  onChange: (id: string) => void;
  other: string;
}) {
  const selectId = useId();
  const last = trace.steps.length - 1;
  const at = Math.min(index, last);
  const step = trace.steps[at];
  const following = at < last && progress > 0 ? trace.steps[at + 1] : undefined;
  if (!step) return null;
  return (
    <section className="vz-compare-side" aria-label={def.meta.title}>
      <div className="vz-compare-head">
        <label htmlFor={selectId} className="vr-sr-only">
          Algorithm
        </label>
        <select
          id={selectId}
          className="vz-select"
          value={def.meta.id}
          onChange={(e) => onChange(e.target.value)}
        >
          {SORTS.map((d) => (
            <option key={d.meta.id} value={d.meta.id} disabled={d.meta.id === other}>
              {d.meta.title}
            </option>
          ))}
        </select>
        <p className="vz-compare-status">
          {index >= last ? `Done: ${last + 1} steps` : `Step ${at + 1} of ${last + 1}`}
        </p>
      </div>
      <p className="vz-compare-narration">{step.narration}</p>
      <div className="vz-stage">
        <ArrayStage
          state={step.state}
          highlights={step.highlights}
          action={step.action}
          following={
            following
              ? {
                  state: following.state,
                  highlights: following.highlights,
                  action: following.action,
                }
              : undefined
          }
          t={progress}
          reducedMotion={reducedMotion}
        />
      </div>
      <dl className="vz-compare-counters">
        {Object.entries(step.counters).map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Race({
  left,
  right,
  values,
  onPick,
}: {
  left: AlgorithmDef;
  right: AlgorithmDef;
  values: number[];
  onPick: (side: 0 | 1, id: string) => void;
}) {
  const [lt, rt] = useMemo(
    () => [left, right].map((d) => d.record({ values }) as Trace<ArrayState>),
    [left, right, values],
  );
  const length = Math.max(lt?.steps.length ?? 1, rt?.steps.length ?? 1);
  const [state, player] = usePlayer(length, { stepMs: 450 });
  usePlayerKeys(player, useShortcutsOn());
  const reducedMotion = usePrefersReducedMotion();
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  if (!lt || !rt) return null;
  const a = lt.steps.length;
  const b = rt.steps.length;
  const verdict =
    a === b
      ? `Both take ${a} steps on this input.`
      : `${(a < b ? left : right).meta.title} finishes ${Math.abs(a - b)} step${Math.abs(a - b) === 1 ? "" : "s"} ahead (${Math.min(a, b)} against ${Math.max(a, b)}).`;

  return (
    <div className="vz-bench vz-compare" data-mood="lab" data-ready={ready || undefined}>
      <p className="vz-compare-verdict">{verdict}</p>
      <div className="vz-compare-grid">
        <Side
          def={left}
          trace={lt}
          index={state.index}
          progress={state.progress}
          reducedMotion={reducedMotion}
          onChange={(id) => onPick(0, id)}
          other={right.meta.id}
        />
        <Side
          def={right}
          trace={rt}
          index={state.index}
          progress={state.progress}
          reducedMotion={reducedMotion}
          onChange={(id) => onPick(1, id)}
          other={left.meta.id}
        />
      </div>
      <Transport state={state} player={player} />
      <p className="vz-hint">
        <kbd>Space</kbd> play · <kbd>←</kbd> <kbd>→</kbd> step · <kbd>Home</kbd> <kbd>End</kbd> jump
      </p>
    </div>
  );
}

export function CompareBench() {
  const [ids, setIds] = useState<[string, string]>([
    SORTS[0]?.meta.id ?? "",
    SORTS.find((d) => d.meta.id === "merge-sort")?.meta.id ?? SORTS[1]?.meta.id ?? "",
  ]);
  const [values, setValues] = useState<number[]>(DEFAULT_VALUES);
  const [text, setText] = useState(DEFAULT_VALUES.join(", "));
  const [error, setError] = useState<string | undefined>();
  const errorId = useId();
  const left = SORTS.find((d) => d.meta.id === ids[0]);
  const right = SORTS.find((d) => d.meta.id === ids[1]);

  function run(next: number[]) {
    setValues(next);
    setText(next.join(", "));
    setError(undefined);
  }
  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = parseInput("sort", text, "");
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    run(parsed.input.values);
  }
  if (!left || !right) return null;

  return (
    <>
      <form className="vz-input-form vz-compare-form" onSubmit={onSubmit} noValidate>
        <label className="vz-field">
          <span>Values for both</span>
          <input
            type="text"
            inputMode="text"
            autoComplete="off"
            spellCheck={false}
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
          />
          <span className="vz-field-hint">2 to 40 whole numbers from -999 to 999.</span>
        </label>
        <div className="vz-input-actions">
          <button type="submit" className="vz-button vz-button-primary">
            Race
          </button>
          <button
            type="button"
            className="vz-button"
            onClick={() => run(randomInput("sort").values)}
          >
            Random
          </button>
        </div>
        {error ? (
          <p id={errorId} className="vz-input-error" role="alert">
            {error}
          </p>
        ) : null}
      </form>
      <Race
        key={`${ids.join("|")}|${values.join(",")}`}
        left={left}
        right={right}
        values={values}
        onPick={(side, id) => setIds((cur) => (side === 0 ? [id, cur[1]] : [cur[0], id]))}
      />
    </>
  );
}
