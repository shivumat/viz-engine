import { arrayFrame, type Highlight, type VizState } from "@shivumat/viz-core";
import { viz } from "@shivumat/tokens";
import { useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import type { ArrayTransition } from "./ArrayView.js";
import { cellHighlights, describeArray } from "./describe.js";

const GAP = 10;
const TOP = 56; // headroom for arcs and the compare bracket
const H = 220; // tallest bar
const MIN_H = 28;
const VALUE_ROW = 26;
const INDEX_ROW = 18;
const POINTER_ROW = 26;
const LIFT = 40;

export interface BarsViewProps {
  values: readonly number[] | undefined;
  highlights: readonly Highlight[];
  next?: ArrayTransition | undefined;
  /** The range still in play ([lo, hi] inclusive); bars outside it dim. */
  inPlay?: readonly [number, number] | undefined;
  reducedMotion?: boolean;
  label?: string;
}

/** 1 inside the window (or with no window), DIM outside it. */
const DIM = 0.22;
const lit = (slot: number, w: readonly [number, number] | undefined) =>
  !w || (slot >= w[0] && slot <= w[1]) ? 1 : DIM;

/** Bars fill the measured stage width at 1:1 scale, so text keeps its real size. */
function barWidth(n: number, available: number): number {
  return Math.max(14, Math.min(120, Math.floor((available - GAP * (n - 1)) / n)));
}

/** Measured content width of an element (server render assumes 720px). */
function useWidth<T extends HTMLElement>(): [RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(720);
  // useLayoutEffect on the server is a no-op warning in React 19; guard for SSR.
  const useIsoLayoutEffect = typeof window === "undefined" ? () => undefined : useLayoutEffect;
  useIsoLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setWidth(Math.round(el.clientWidth));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

function Mark({ state, w }: { state: VizState; w: number }): ReactNode {
  const cx = w / 2;
  const cy = -12;
  switch (viz[state].mark) {
    case "dot":
      return <circle className="vr-mark-fill" cx={cx} cy={cy} r={4} />;
    case "arrow":
      return (
        <path
          className="vr-mark"
          d={`M${cx - 5} ${cy - 4} L${cx + 1} ${cy} L${cx - 5} ${cy + 4}`}
        />
      );
    case "check":
      return (
        <path
          className="vr-mark"
          d={`M${cx - 5} ${cy} L${cx - 1} ${cy + 4} L${cx + 6} ${cy - 5}`}
        />
      );
    case "cross":
      return (
        <path
          className="vr-mark"
          d={`M${cx - 4} ${cy - 4} L${cx + 4} ${cy + 4} M${cx + 4} ${cy - 4} L${cx - 4} ${cy + 4}`}
        />
      );
    case "pin":
      return (
        <path
          className="vr-mark"
          d={`M${cx} ${cy + 5} L${cx} ${cy - 1} M${cx - 3} ${cy - 4} a3 3 0 1 0 6 0 a3 3 0 1 0 -6 0`}
        />
      );
    default:
      return null;
  }
}

/** Slot index of every pointer label in a set of highlights. */
function pointerSlots(highlights: readonly Highlight[], n: number): Map<string, number> {
  const out = new Map<string, number>();
  for (const cell of cellHighlights(highlights, n))
    for (const label of cell.labels) out.set(label, cell.index);
  return out;
}

/**
 * The array as bars whose height is the value: the classic sort picture, made scrubbable.
 * In-between frames come from the tween engine; on top of that, pointers slide between
 * slots, the compared pair is joined by a bracket, a moved bar leaves a fading trail, and
 * a bar that reaches its final place pops as it locks in. The text alternative describes
 * the current step only.
 */
export function BarsView({
  values,
  highlights,
  next,
  inPlay,
  reducedMotion = false,
  label = "Array",
}: BarsViewProps) {
  const descriptionId = useId();
  const [scrollRef, available] = useWidth<HTMLDivElement>();
  if (!values) {
    return (
      <p className="vr-empty" role="note">
        This step has no array to draw.
      </p>
    );
  }
  const toValues = next?.values ?? values;
  const frame = arrayFrame(values, toValues, next?.t ?? 0, { reducedMotion });
  const e = frame.t;
  const moving = next !== undefined && e > 0 && e < 1;
  const showingNext = next !== undefined && frame.showing === "to";
  const shownHighlights = showingNext ? next.highlights : highlights;
  const n = Math.max(values.length, toValues.length, 1);
  const w = barWidth(n, available);
  const step = w + GAP;
  const all = [...values, ...toValues];
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const heightOf = (v: number) =>
    hi === lo ? H * 0.6 : MIN_H + ((v - lo) / (hi - lo)) * (H - MIN_H);

  const cells = cellHighlights(shownHighlights, n);
  const doneBefore = new Set(
    cellHighlights(highlights, n)
      .filter((c) => c.state === "done")
      .map((c) => c.index),
  );
  const fromPointers = pointerSlots(highlights, n);
  const toPointers = next ? pointerSlots(next.highlights, n) : fromPointers;
  const pointerLabels = [...new Set([...fromPointers.keys(), ...toPointers.keys()])];
  // Pointer positions (sliding between slots) and their rows: labels stack only when
  // they share a slot, so lo and hi sit on one line until they meet.
  const pointers = pointerLabels.map((p) => {
    const a = fromPointers.get(p);
    const b = toPointers.get(p);
    const slotPos =
      a !== undefined && b !== undefined ? a + (b - a) * (next ? e : 0) : (b ?? a ?? 0);
    const opacity = a === undefined ? e : b === undefined ? 1 - e : 1;
    return { label: p, slotPos, opacity, row: 0 };
  });
  const taken = new Map<number, number>();
  for (const ptr of pointers) {
    const key = Math.round(ptr.slotPos);
    ptr.row = taken.get(key) ?? 0;
    taken.set(key, ptr.row + 1);
  }
  const pointerRows = Math.max(1, ...pointers.map((ptr) => ptr.row + 1));
  const width = n * step - GAP;
  const baseY = TOP + H;
  const height = baseY + VALUE_ROW + INDEX_ROW + pointerRows * POINTER_ROW + 6;

  // The compared pair (exactly two compare cells) gets a bracket above the taller bar.
  const compared = cells.filter((c) => c.state === "compare").map((c) => c.index);
  const shownValues = showingNext ? toValues : values;
  const bracket =
    compared.length === 2
      ? (() => {
          const [a, b] = compared as [number, number];
          const top =
            baseY - Math.max(heightOf(shownValues[a] ?? lo), heightOf(shownValues[b] ?? lo)) - 18;
          return { x1: a * step + w / 2, x2: b * step + w / 2, y: top };
        })()
      : undefined;
  const bracketNew =
    next !== undefined &&
    cellHighlights(highlights, n).filter((c) => c.state === "compare").length !== 2;

  return (
    <figure className="vr-array vr-bars" aria-label={label} aria-describedby={descriptionId}>
      <div
        ref={scrollRef}
        className="vr-array-scroll"
        tabIndex={0}
        role="group"
        aria-label={`${label}, scrolls sideways`}
      >
        <svg
          data-slot={step}
          data-baseline={baseY}
          viewBox={`0 0 ${width} ${height}`}
          aria-hidden="true"
          focusable="false"
          style={{
            width: "100%",
            minWidth: Math.min(width, n * 26),
            height: "auto",
            overflow: "visible",
          }}
        >
          <line className="vr-baseline" x1={-4} x2={width + 4} y1={baseY + 0.5} y2={baseY + 0.5} />

          {/* Trails: where a moving bar came from, fading as it travels. */}
          {moving
            ? frame.items
                .filter(
                  (item) =>
                    item.fromIndex !== null &&
                    item.toIndex !== null &&
                    item.fromIndex !== item.toIndex,
                )
                .map((item) => {
                  const h = heightOf(item.value);
                  return (
                    <rect
                      key={`trail:${item.key}`}
                      className="vr-trail"
                      x={(item.fromIndex ?? 0) * step}
                      y={baseY - h}
                      width={w}
                      height={h}
                      rx={4}
                      opacity={0.5 * (1 - e)}
                    />
                  );
                })
            : null}

          {frame.items.map((item) => {
            const slot = showingNext
              ? (item.toIndex ?? item.fromIndex)
              : (item.fromIndex ?? item.toIndex);
            const state = slot === null ? undefined : cells[slot]?.state;
            const h = heightOf(item.value);
            const tx = item.x * step;
            const ty = item.lift * LIFT;
            const lockingIn =
              showingNext && slot !== null && state === "done" && !doneBefore.has(slot);
            const pop =
              lockingIn && !reducedMotion
                ? 1 + 0.14 * Math.sin(Math.PI * Math.min(1, (e - 0.5) * 2))
                : 1;
            // Ruled-out bars fade as the window closes: blend the dimming of both steps.
            const near = Math.round(item.x);
            const fromLit = lit(near, inPlay);
            const toLit = next ? lit(near, next.inPlay ?? inPlay) : fromLit;
            const opacity = item.opacity * (fromLit + (toLit - fromLit) * e);
            return (
              <g
                key={item.key}
                className="vr-bar"
                data-viz={state}
                transform={`translate(${tx} ${baseY + ty}) translate(${w / 2} 0) scale(${pop}) translate(${-w / 2} 0)`}
                opacity={opacity === 1 ? undefined : opacity}
              >
                <rect className="vr-bar-fill" x={0} y={-h} width={w} height={h} rx={4} />
                {state ? (
                  <g transform={`translate(0 ${-h})`}>
                    <Mark state={state} w={w} />
                  </g>
                ) : null}
                <text className="vr-bar-value" x={w / 2} y={18} textAnchor="middle">
                  {item.value}
                </text>
              </g>
            );
          })}

          {bracket ? (
            <path
              className="vr-bracket"
              d={`M${bracket.x1} ${bracket.y + 10} V${bracket.y} H${bracket.x2} V${bracket.y + 10}`}
              opacity={bracketNew ? e : 1}
            />
          ) : null}

          {Array.from({ length: n }, (_, i) => (
            <text
              key={`i:${i}`}
              className="vr-cell-index"
              x={i * step + w / 2}
              y={baseY + VALUE_ROW + 12}
              textAnchor="middle"
            >
              {i}
            </text>
          ))}

          {/* Pointers slide between slots instead of jumping. */}
          {pointers.map(({ label: p, slotPos, opacity, row }) => {
            const x = slotPos * step + w / 2;
            const y = baseY + VALUE_ROW + INDEX_ROW + row * POINTER_ROW;
            return (
              <g
                key={`p:${p}`}
                className="vr-pointer"
                opacity={opacity === 1 ? undefined : opacity}
              >
                <path
                  className="vr-pointer-caret"
                  d={`M${x - 5} ${y + 8} L${x} ${y + 2} L${x + 5} ${y + 8} Z`}
                />
                <text className="vr-pointer-label" x={x} y={y + 21} textAnchor="middle">
                  {p}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <figcaption id={descriptionId} className="vr-sr-only">
        {describeArray(values, highlights)}
      </figcaption>
    </figure>
  );
}
