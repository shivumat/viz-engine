import type { Highlight, VizState } from "@shivumat/viz-core";
import { viz } from "@shivumat/tokens";
import { useId, type ReactNode } from "react";
import { cellHighlights, describeArray } from "./describe.js";

const CELL = 48;
const GAP = 8;
const MARK_PAD = 10;
const INDEX_ROW = 18;
const POINTER_ROW = 24;
/** Smallest scale before the array scrolls instead (48px cells → 36px). */
const MIN_SCALE = 0.75;

export interface ArrayViewProps {
  /** The values to draw, usually `step.state.array`. */
  values: readonly number[] | undefined;
  highlights: readonly Highlight[];
  /** Accessible name of the figure. Default "Array". */
  label?: string;
}

/** The glyph that backs up each state's colour (WCAG 1.4.1), drawn in the cell's top-right. */
function Mark({ state, x }: { state: VizState; x: number }): ReactNode {
  const cx = x + CELL - 11;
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
 * An array drawn as a row of cells, with indices underneath and pointer labels (lo, mid,
 * j...) below their cells like margin annotations. Each highlighted cell takes its state's
 * stroke, dash and mark from viz.css, so state never depends on colour alone. A sentence
 * built from the same data is the text alternative.
 */
export function ArrayView({ values, highlights, label = "Array" }: ArrayViewProps) {
  const descriptionId = useId();
  if (!values) {
    return (
      <p className="vr-empty" role="note">
        This step has no array to draw.
      </p>
    );
  }
  const cells = cellHighlights(highlights, values.length);
  const pointerRows = Math.max(0, ...cells.map((c) => c.labels.length));
  const width = Math.max(1, values.length) * (CELL + GAP) - GAP;
  const height = MARK_PAD + CELL + INDEX_ROW + pointerRows * POINTER_ROW + 4;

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
          style={{ width: "100%", maxWidth: width, minWidth: width * MIN_SCALE, height: "auto" }}
        >
          {cells.map((cell) => {
            const x = cell.index * (CELL + GAP);
            const value = values[cell.index];
            return (
              <g key={cell.index} className="vr-cell" data-viz={cell.state}>
                <rect
                  className="vr-cell-box"
                  x={x + 1}
                  y={MARK_PAD + 1}
                  width={CELL - 2}
                  height={CELL - 2}
                  rx={4}
                />
                {cell.state ? <Mark state={cell.state} x={x} /> : null}
                <text
                  className="vr-cell-value"
                  x={x + CELL / 2}
                  y={MARK_PAD + CELL / 2}
                  dominantBaseline="central"
                  textAnchor="middle"
                >
                  {value}
                </text>
                <text
                  className="vr-cell-index"
                  x={x + CELL / 2}
                  y={MARK_PAD + CELL + 13}
                  textAnchor="middle"
                >
                  {cell.index}
                </text>
                {cell.labels.map((pointer, row) => {
                  const y = MARK_PAD + CELL + INDEX_ROW + row * POINTER_ROW;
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
        </svg>
      </div>
      <figcaption id={descriptionId} className="vr-sr-only">
        {describeArray(values, highlights)}
      </figcaption>
    </figure>
  );
}
