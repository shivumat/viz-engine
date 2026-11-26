import { arrayFrame, type Highlight, type StepAction, type VizState } from "@shivumat/viz-core";
import { viz } from "@shivumat/tokens";
import { useId, type ReactNode } from "react";
import { cellHighlights, describeArray } from "./describe.js";

const CELL = 48;
const GAP = 8;
const MARK_PAD = 10;
const INDEX_ROW = 18;
const POINTER_ROW = 24;
/** How far a moving value arcs above or below the row, in px. */
const LIFT = 30;
/** Headroom so a tile arcing upward is not clipped by the scroll container. */
const TOP = LIFT;
/** Smallest scale before the array scrolls instead (48px cells → 36px). */
const MIN_SCALE = 0.75;

export interface ArrayTransition {
  /** The next step's values and highlights. */
  values: readonly number[];
  highlights: readonly Highlight[];
  /** Progress toward the next step, 0 to 1 (from the player). */
  t: number;
  /** The next step's range still in play, if the algorithm narrows one. */
  inPlay?: readonly [number, number] | undefined;
  /** What the next step does (D47); views that know the verb animate its meaning. */
  action?: StepAction | undefined;
}

export interface ArrayViewProps {
  /** The current step's values, usually `step.state.array`. */
  values: readonly number[] | undefined;
  highlights: readonly Highlight[];
  /** While playing: the step being moved toward, and how far along. */
  next?: ArrayTransition | undefined;
  /** No in-between frames (prefers-reduced-motion). */
  reducedMotion?: boolean;
  /** Accessible name of the figure. Default "Array". */
  label?: string;
}

/** The glyph that backs up each state's colour (WCAG 1.4.1), drawn in the cell's top-right. */
function Mark({ state }: { state: VizState }): ReactNode {
  const cx = CELL - 11;
  const cy = MARK_PAD + 11;
  switch (viz[state].mark) {
    case "dot":
      return <circle className="vr-mark-fill" cx={cx} cy={cy} r={3.5} />;
    case "arrow":
      return (
        <path
          className="vr-mark"
          d={`M${cx - 4} ${cy - 4} L${cx + 2} ${cy} L${cx - 4} ${cy + 4}`}
        />
      );
    case "check":
      return (
        <path
          className="vr-mark"
          d={`M${cx - 5} ${cy} L${cx - 2} ${cy + 3} L${cx + 4} ${cy - 4}`}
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

/**
 * An array drawn as a row of value tiles over fixed slots. Slots carry the index and the
 * pointer labels (lo, mid, j...) like margin annotations; tiles carry the value and the
 * state outline, dash and mark from viz.css, so state never depends on colour alone.
 *
 * Given `next`, tiles move toward the next step along the tween engine's frame (arcs for
 * swaps, cross-fades for overwrites). The text alternative always describes the current
 * step, so screen readers hear whole steps, never in-between frames.
 */
export function ArrayView({
  values,
  highlights,
  next,
  reducedMotion = false,
  label = "Array",
}: ArrayViewProps) {
  const descriptionId = useId();
  if (!values) {
    return (
      <p className="vr-empty" role="note">
        This step has no array to draw.
      </p>
    );
  }
  const frame = arrayFrame(values, next?.values ?? values, next?.t ?? 0, { reducedMotion });
  const showingNext = next !== undefined && frame.showing === "to";
  const shownValues = showingNext ? next.values : values;
  const shownHighlights = showingNext ? next.highlights : highlights;
  const slots = Math.max(values.length, next?.values.length ?? 0);
  const cells = cellHighlights(shownHighlights, Math.max(slots, shownValues.length));
  const pointerRows = Math.max(0, ...cells.map((c) => c.labels.length));
  const width = Math.max(1, slots) * (CELL + GAP) - GAP;
  const height = TOP + MARK_PAD + CELL + INDEX_ROW + pointerRows * POINTER_ROW + 4;
  const slotX = (i: number) => i * (CELL + GAP);

  return (
    <figure className="vr-array" aria-label={label} aria-describedby={descriptionId}>
      <div
        className="vr-array-scroll"
        tabIndex={0}
        role="group"
        aria-label={`${label}, scrolls sideways`}
      >
        <svg
          viewBox={`0 0 ${width} ${height}`}
          aria-hidden="true"
          focusable="false"
          // Scales down to fit narrow screens, never below MIN_SCALE; past that the row scrolls.
          style={{
            width: "100%",
            maxWidth: width,
            minWidth: width * MIN_SCALE,
            height: "auto",
            overflow: "visible",
          }}
        >
          {cells.slice(0, slots).map((cell) => {
            const x = slotX(cell.index);
            return (
              <g key={`slot:${cell.index}`} className="vr-slot" data-viz={cell.state}>
                <text
                  className="vr-cell-index"
                  x={x + CELL / 2}
                  y={MARK_PAD + CELL + 13}
                  textAnchor="middle"
                >
                  {cell.index}
                </text>
                {cell.labels.map((pointer, row) => {
                  const y = TOP + MARK_PAD + CELL + INDEX_ROW + row * POINTER_ROW;
                  return (
                    <g key={pointer} className="vr-pointer">
                      <path
                        className="vr-pointer-caret"
                        d={`M${x + CELL / 2 - 4} ${y + 7} L${x + CELL / 2} ${y + 2} L${x + CELL / 2 + 4} ${y + 7} Z`}
                      />
                      <text
                        className="vr-pointer-label"
                        x={x + CELL / 2}
                        y={y + 20}
                        textAnchor="middle"
                      >
                        {pointer}
                      </text>
                    </g>
                  );
                })}
              </g>
            );
          })}
          {frame.items.map((item) => {
            const slot = showingNext
              ? (item.toIndex ?? item.fromIndex)
              : (item.fromIndex ?? item.toIndex);
            const state = slot === null ? undefined : cells[slot]?.state;
            const tx = item.x * (CELL + GAP);
            const ty = TOP + item.lift * LIFT;
            return (
              <g
                key={item.key}
                className="vr-cell"
                data-viz={state}
                transform={`translate(${tx} ${ty})`}
                opacity={item.opacity === 1 ? undefined : item.opacity}
              >
                <rect
                  className="vr-cell-box"
                  x={1}
                  y={MARK_PAD + 1}
                  width={CELL - 2}
                  height={CELL - 2}
                  rx={4}
                />
                {state ? <Mark state={state} /> : null}
                <text
                  className="vr-cell-value"
                  x={CELL / 2}
                  y={MARK_PAD + CELL / 2}
                  dominantBaseline="central"
                  textAnchor="middle"
                >
                  {item.value}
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
