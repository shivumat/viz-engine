"use client";

import type { Player, PlayerState, Step } from "@shivumat/viz-core";
import { useMemo, useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";

/* Trace strip ------------------------------------------------------------ */

export type StepKind = "settle" | "write" | "compare" | "other";

/** What a step does, for the strip: something settled, something was written, or a comparison. */
export function stepKind(
  step: Pick<Step, "highlights">,
  previous?: Pick<Step, "highlights">,
): StepKind {
  const done = (s: Pick<Step, "highlights">) =>
    s.highlights.filter((h) => h.state === "done").length;
  if (previous && done(step) > done(previous)) return "settle";
  if (step.highlights.some((h) => h.state === "change")) return "write";
  if (step.highlights.some((h) => h.state === "compare")) return "compare";
  return "other";
}

const KIND_RANK: Record<StepKind, number> = { other: 0, compare: 1, write: 2, settle: 3 };
const KIND_HEIGHT: Record<StepKind, number> = { other: 5, compare: 12, write: 22, settle: 34 };
const MAX_COLUMNS = 480;

export interface TraceStripProps {
  steps: readonly Pick<Step, "highlights">[];
  state: PlayerState;
  player: Player;
}

/**
 * The whole run at a glance: one mark per step, its height and colour by what the step
 * does (compare, write, settle), so the shape of the algorithm is visible before you play
 * it. It is also the scrubber: drag along it, or focus it and use the arrow keys.
 */
export function TraceStrip({ steps, state, player }: TraceStripProps) {
  const ref = useRef<HTMLDivElement>(null);
  const last = steps.length - 1;
  const columns = useMemo(() => {
    const kinds = steps.map((s, i) => stepKind(s, steps[i - 1]));
    if (kinds.length <= MAX_COLUMNS) return kinds;
    // Long runs: bucket, keeping the most significant kind in each column.
    const size = kinds.length / MAX_COLUMNS;
    return Array.from({ length: MAX_COLUMNS }, (_, c) => {
      let best: StepKind = "other";
      for (let i = Math.floor(c * size); i < Math.floor((c + 1) * size); i++) {
        const k = kinds[i] ?? "other";
        if (KIND_RANK[k] > KIND_RANK[best]) best = k;
      }
      return best;
    });
  }, [steps]);

  const position = state.index + state.progress;
  const fraction = last > 0 ? position / last : 0;
  const positionAt = (clientX: number) => {
    const box = ref.current?.getBoundingClientRect();
    if (!box || box.width === 0) return 0;
    return ((clientX - box.left) / box.width) * last;
  };

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const actions: Record<string, () => void> = {
      ArrowRight: () => player.stepForward(),
      ArrowUp: () => player.stepForward(),
      ArrowLeft: () => player.stepBack(),
      ArrowDown: () => player.stepBack(),
      PageUp: () => player.seek(state.index + 10),
      PageDown: () => player.seek(state.index - 10),
      Home: () => player.seek(0),
      End: () => player.seek(last),
    };
    const action = actions[e.key];
    if (!action) return;
    e.preventDefault();
    action();
  }

  return (
    <div className="vr-strip-wrap">
      <div
        ref={ref}
        className="vr-strip"
        role="slider"
        tabIndex={0}
        aria-label="Step"
        aria-valuemin={1}
        aria-valuemax={steps.length}
        aria-valuenow={state.index + 1}
        aria-valuetext={`Step ${state.index + 1} of ${steps.length}`}
        onKeyDown={onKeyDown}
        onPointerDown={(e: PointerEvent<HTMLDivElement>) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          player.beginScrub();
          player.scrubTo(positionAt(e.clientX));
        }}
        onPointerMove={(e) => {
          if (player.getState().mode === "scrubbing") player.scrubTo(positionAt(e.clientX));
        }}
        onPointerUp={() => player.endScrub()}
        onLostPointerCapture={() => player.endScrub()}
      >
        <svg
          viewBox={`0 0 ${columns.length} 36`}
          preserveAspectRatio="none"
          aria-hidden="true"
          focusable="false"
        >
          {columns.map((kind, i) => (
            <rect
              key={i}
              className={`vr-strip-mark vr-strip-${kind}`}
              x={i + 0.12}
              width={0.76}
              y={36 - KIND_HEIGHT[kind]}
              height={KIND_HEIGHT[kind]}
            />
          ))}
          <rect
            className="vr-strip-future"
            x={fraction * columns.length}
            width={columns.length * (1 - fraction)}
            y={0}
            height={36}
          />
        </svg>
        <span className="vr-strip-head" style={{ left: `${fraction * 100}%` }} aria-hidden="true" />
      </div>
      <ul className="vr-strip-legend" aria-label="Strip legend">
        <li>
          <span className="vr-strip-key vr-strip-compare" aria-hidden="true" />
          compare
        </li>
        <li>
          <span className="vr-strip-key vr-strip-write" aria-hidden="true" />
          swap or write
        </li>
        <li>
          <span className="vr-strip-key vr-strip-settle" aria-hidden="true" />
          settled
        </li>
      </ul>
    </div>
  );
}

/* Transport -------------------------------------------------------------- */

function Icon({ d, size = 20 }: { d: string; size?: number }): ReactNode {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={d} />
    </svg>
  );
}

const ICONS = {
  first: "M6 5h2v14H6zM20 5v14l-10-7z",
  prev: "M6 5h2v14H6zM18 5v14l-9-7z",
  play: "M8 5v14l11-7z",
  pause: "M7 5h4v14H7zM13 5h4v14h-4z",
  next: "M16 5h2v14h-2zM6 5v14l9-7z",
  last: "M16 5h2v14h-2zM4 5v14l10-7z",
};

export interface TransportProps {
  state: PlayerState;
  player: Player;
  speeds?: readonly number[];
}

/**
 * Media-style transport: icon buttons (with names), a round Play, speed as a segmented control.
 * The step buttons use aria-disabled, not disabled: a button disabled while it has focus (Previous
 * on reaching step 1) drops keyboard focus to the page (found in the NVDA + Firefox pass, Dec 2026).
 */
export function Transport({ state, player, speeds = [0.5, 1, 2, 4] }: TransportProps) {
  const last = state.length - 1;
  const atStart = state.index === 0 && state.progress === 0;
  const atEnd = state.index === last;
  const playing = state.mode === "playing";
  return (
    <div className="vr-transport-bar">
      <div className="vr-transport-buttons">
        <button
          type="button"
          className="vr-icon-button"
          onClick={() => !atStart && player.seek(0)}
          aria-disabled={atStart || undefined}
          aria-label="First step"
          title="First step (Home)"
        >
          <Icon d={ICONS.first} />
        </button>
        <button
          type="button"
          className="vr-icon-button"
          onClick={() => !atStart && player.stepBack()}
          aria-disabled={atStart || undefined}
          aria-label="Previous step"
          title="Previous step (←)"
        >
          <Icon d={ICONS.prev} />
        </button>
        <button
          type="button"
          className="vr-play-button"
          onClick={() => player.toggle()}
          aria-label={playing ? "Pause" : "Play"}
          title={playing ? "Pause (Space)" : "Play (Space)"}
        >
          <Icon d={playing ? ICONS.pause : ICONS.play} size={26} />
        </button>
        <button
          type="button"
          className="vr-icon-button"
          onClick={() => !atEnd && player.stepForward()}
          aria-disabled={atEnd || undefined}
          aria-label="Next step"
          title="Next step (→)"
        >
          <Icon d={ICONS.next} />
        </button>
        <button
          type="button"
          className="vr-icon-button"
          onClick={() => !atEnd && player.seek(last)}
          aria-disabled={atEnd || undefined}
          aria-label="Last step"
          title="Last step (End)"
        >
          <Icon d={ICONS.last} />
        </button>
      </div>
      <p className="vr-step-count">
        <span className="vr-step-now">{state.index + 1}</span>
        <span className="vr-step-of"> / {state.length}</span>
      </p>
      <fieldset className="vr-segmented">
        <legend className="vr-sr-only">Speed</legend>
        {speeds.map((s) => (
          <label key={s}>
            <input
              type="radio"
              name="vr-speed"
              value={s}
              checked={state.speed === s}
              onChange={() => player.setSpeed(s)}
            />
            <span>{s}×</span>
          </label>
        ))}
      </fieldset>
    </div>
  );
}

/* Cost meter ------------------------------------------------------------- */

export interface CostBound {
  max: number;
  /** How the bound is derived, e.g. "n(n−1)/2". */
  formula: string;
}

export interface CostMeterProps {
  counters: Record<string, number>;
  previous?: Record<string, number> | undefined;
  bounds?: Record<string, CostBound> | undefined;
}

/** Each counter as a gauge filling toward its theoretical bound, with this step's increase. */
export function CostMeter({ counters, previous, bounds = {} }: CostMeterProps) {
  const names = Object.keys(counters);
  if (names.length === 0) return <p className="vr-empty">Nothing counted yet.</p>;
  return (
    <ul className="vr-meters">
      {names.map((name) => {
        const value = counters[name] ?? 0;
        const delta = previous ? value - (previous[name] ?? 0) : 0;
        const bound = bounds[name];
        const ratio = bound && bound.max > 0 ? Math.min(1, value / bound.max) : undefined;
        return (
          <li key={name} className="vr-meter" data-changed={delta > 0 || undefined}>
            <div className="vr-meter-head">
              <span className="vr-meter-name">{name}</span>
              <span className="vr-meter-value">
                {value}
                {bound ? <span className="vr-meter-of"> / {bound.max}</span> : null}
                {delta > 0 ? (
                  <span className="vr-delta">
                    <span aria-hidden="true">+{delta}</span>
                    <span className="vr-sr-only">, up {delta} this step</span>
                  </span>
                ) : null}
              </span>
            </div>
            {ratio !== undefined ? (
              <>
                <div className="vr-meter-track" aria-hidden="true">
                  <div className="vr-meter-fill" style={{ transform: `scaleX(${ratio})` }} />
                </div>
                <p className="vr-meter-formula">bound {bound?.formula}</p>
              </>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
