import type { StepAction } from "@shivumat/viz-core";
import {
  exchange,
  mix,
  phase,
  physicsFor,
  prism,
  snap,
  spring,
  travel,
  type Physics,
} from "@shivumat/tokens/choreo";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { RangeNode } from "./semantics/recursion.js";

/** Merge lanes: the two halves being merged and how much of each has gone up. */
export interface MergeLanes {
  left: readonly number[];
  right: readonly number[];
  i: number;
  j: number;
}

export interface LayersViewProps {
  /** One recursion layout per step (`recursionLayouts`), computed once per trace. */
  layouts: readonly (readonly RangeNode[])[];
  /** The shown step. */
  index: number;
  values: readonly number[];
  lanes?: MergeLanes | undefined;
  next?:
    | {
        values: readonly number[];
        lanes?: MergeLanes | undefined;
        action?: StepAction | undefined;
        t: number;
      }
    | undefined;
  reducedMotion?: boolean;
  physics?: Physics | undefined;
  label?: string;
  /** What the shown step did; a compare outlines the values compared. */
  action?: StepAction | undefined;
  /** The run's smallest and largest value, so heights keep one scale for the whole run. */
  domain?: readonly [number, number] | undefined;
}

const CW = 44; // slot width
const GAP = 14; // gap at each split point, below the split
const DX = 26; // oblique shift per layer
const LH = 96; // layer height
const TOP = 64;
const HMAX = 50;
const HMIN = 10;
const DEPTH = { ox: 8, oy: 6 };

const keyOf = (r: { lo: number; hi: number }) => `${r.lo}-${r.hi}`;
const slotOf = (target: string | undefined) => {
  const m = /^array\[(\d+)\]$/.exec(target ?? "");
  return m ? Number(m[1]) : undefined;
};

/** The figure never shrinks below this, so phones scroll it sideways to keep its labels readable. */
const LAYERS_MIN_WIDTH = 560;

/** Whether a scroll box's content is wider than the box, kept current as either resizes. */
function useOverflowsX<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [overflows, setOverflows] = useState(false);
  useEffect(() => {
    const box = ref.current;
    if (!box || typeof ResizeObserver === "undefined") return;
    const check = () => setOverflows(box.scrollWidth > box.clientWidth + 1);
    const observer = new ResizeObserver(check);
    observer.observe(box);
    if (box.firstElementChild) observer.observe(box.firstElementChild);
    check();
    return () => observer.disconnect();
  }, []);
  return [ref, overflows] as const;
}

/**
 * Divide and conquer as layers (D47): each range of the recursion sits on its own layer in 2.5D,
 * one layer per level of depth. Halves descend when a range splits; during a merge each value
 * travels up from its half into the next slot of the parent. The text alternative names the
 * ranges and what is happening at this step.
 */
export function LayersView({
  layouts,
  index,
  values,
  lanes,
  next,
  reducedMotion = false,
  physics = physicsFor("notebook"),
  label = "Recursion layers",
  domain,
  action,
}: LayersViewProps) {
  const descId = useId();
  const [scrollRef, overflows] = useOverflowsX<HTMLDivElement>();
  const current = layouts[index] ?? [];
  const all = layouts[layouts.length - 1] ?? current;
  const n = values.length;
  const maxDepth = Math.max(0, ...all.map((r) => r.depth));
  const lo = domain?.[0] ?? Math.min(...values);
  const hi = domain?.[1] ?? Math.max(...values);
  const h = (v: number) =>
    hi === lo ? (HMIN + HMAX) / 2 : HMIN + ((v - lo) / (hi - lo)) * (HMAX - HMIN);

  // Stable positions from the whole run's tree: a slot shifts right by one gap for every split
  // above this layer whose right half starts at or before it.
  const splits = all.filter((r) => all.some((c) => c.parent === keyOf(r)));
  const rightStart = new Map(
    splits.map((r) => [
      keyOf(r),
      Math.min(
        ...all
          .filter((c) => c.parent === keyOf(r))
          .map((c) => c.lo)
          .filter((l) => l > r.lo),
      ),
    ]),
  );
  const x = (i: number, depth: number) => {
    let gaps = 0;
    for (const s of splits) {
      const start = rightStart.get(keyOf(s)) ?? Infinity;
      if (s.depth < depth && i >= start && i <= s.hi) gaps += 1;
    }
    return i * CW + depth * DX + gaps * GAP;
  };
  const y = (depth: number) => TOP + HMAX + depth * LH;
  const width = n * CW + Math.max(0, n - 1) * GAP * 0.5 + maxDepth * DX + 40;
  const height = y(maxDepth) + 40;

  const t = next?.t ?? 0;
  const moving = next !== undefined && t > 0 && t < 1;
  const late = reducedMotion ? snap(t) === 1 : t >= 0.5;
  const shown = next && late ? (layouts[index + 1] ?? current) : current;
  const shownValues = next && late ? next.values : values;
  const shownLanes = next && late ? next.lanes : lanes;
  const currentKeys = new Set(current.map(keyOf));
  const byKey = new Map(shown.map((r) => [keyOf(r), r]));

  // A write in flight: one value rises from its half's lane into the parent's next slot.
  let flight:
    { value: number; from: number; fromDepth: number; to: number; toDepth: number } | undefined;
  if (next?.action?.verb === "write" && lanes && moving && !reducedMotion) {
    const to = slotOf(next.action.targets[0]);
    const parent = current.find((r) => r.status === "merging");
    const kids = parent
      ? current.filter((c) => c.parent === keyOf(parent)).sort((a, b) => a.lo - b.lo)
      : [];
    const side = next.action.detail?.from === "right" ? 1 : 0;
    const kid = kids[side];
    const offset = side === 0 ? lanes.i : lanes.j;
    const value = (side === 0 ? lanes.left : lanes.right)[offset];
    if (to !== undefined && parent && kid && value !== undefined) {
      flight = { value, from: kid.lo + offset, fromDepth: kid.depth, to, toDepth: parent.depth };
    }
  }

  // A swap in flight inside one layer (quicksort's partition): the larger value goes over the top.
  let swapFlight:
    | {
        depth: number;
        slots: number[];
        bodies: { from: number; value: number; dx: number; dy: number }[];
      }
    | undefined;
  if (next?.action?.verb === "swap" && moving && !reducedMotion) {
    const [i, j] = next.action.targets.map(slotOf);
    const home =
      i === undefined || j === undefined
        ? undefined
        : current
            .filter((r) => r.lo <= Math.min(i, j) && r.hi >= Math.max(i, j))
            .sort((a, b) => b.depth - a.depth)[0];
    if (home && i !== undefined && j !== undefined && i !== j) {
      const [a, b] = (values[i] ?? 0) >= (values[j] ?? 0) ? [i, j] : [j, i];
      const ex = exchange(t, (x(b, home.depth) - x(a, home.depth)) / CW, physics);
      swapFlight = {
        depth: home.depth,
        slots: [i, j],
        bodies: [
          { from: a, value: values[a] ?? 0, dx: ex.a.dx, dy: ex.a.dy },
          { from: b, value: values[b] ?? 0, dx: ex.b.dx, dy: ex.b.dy },
        ],
      };
    }
  }

  const body = (
    key: string,
    value: number | null,
    px: number,
    baseline: number,
    style: string,
    opacity = 1,
  ): ReactNode => {
    const w = CW - 10;
    if (value === null) {
      return (
        <rect
          key={key}
          className="vr-layer-slot"
          x={px}
          y={baseline - 14}
          width={w}
          height={14}
          rx={2}
          opacity={opacity}
        />
      );
    }
    const p = prism(px, baseline, w, h(value), DEPTH);
    return (
      <g key={key} className={`vr-layer-body ${style}`} opacity={opacity}>
        <polygon className="vr-prism-side" points={p.side} />
        <polygon className="vr-prism-top" points={p.top} />
        <polygon className="vr-prism-front" points={p.front} />
        <text
          className="vr-layer-value"
          x={px + w / 2}
          y={baseline - h(value) - 12}
          textAnchor="middle"
        >
          {value}
        </text>
      </g>
    );
  };

  const nodes: ReactNode[] = [];
  for (const r of shown) {
    const isNew = next !== undefined && late && !currentKeys.has(keyOf(r));
    const parent = r.parent ? byKey.get(r.parent) : undefined;
    // New halves descend from their parent's layer.
    const e = isNew && moving && !reducedMotion ? spring(t, physics) : 1;
    const fade = isNew && moving && !reducedMotion ? phase(t, 0, 0.35) : 1;
    const depthNow = parent && isNew ? mix(parent.depth, r.depth, e) : r.depth;
    const plateL = x(r.lo, r.depth) - 8;
    const plateR = x(r.hi, r.depth) + CW - 2;
    const yb = y(depthNow);
    nodes.push(
      <polygon
        key={`plate:${keyOf(r)}`}
        className={`vr-layer-plate`}
        data-status={r.status}
        points={`${plateL},${yb + 4} ${plateR},${yb + 4} ${plateR + 22},${yb - 14} ${plateL + 22},${yb - 14}`}
        opacity={fade * (r.status === "spent" ? 0.35 : 1)}
      />,
    );
    for (let i = r.lo; i <= r.hi; i++) {
      const px = mix(parent && isNew ? x(i, parent.depth) : x(i, r.depth), x(i, r.depth), e);
      let value: number | null = shownValues[i] ?? null;
      let opacity = fade;
      let style = r.status === "sorted" ? "is-sorted" : "";
      const isPivot = r.pivot !== undefined && i === r.pivot;
      if (r.status === "split" && !isPivot) opacity *= 0.28;
      if (isPivot && r.status === "split") style = "is-sorted";
      if (isPivot && r.status === "partitioning") style = "is-pivot";
      // The value compared with the pivot, while that compare is the step shown.
      const shownAction = next && late ? next.action : action;
      if (
        r.status === "partitioning" &&
        !isPivot &&
        shownAction?.verb === "compare" &&
        shownAction.targets.includes(`array[${i}]`)
      )
        style = "is-feeding";
      if (r.status === "spent") {
        value = null;
        opacity *= 0.5;
      }
      if (r.status === "merging" && i >= r.lo + r.written) value = null;
      if (r.status === "feeding" && shownLanes && parent) {
        const left = r.lo === parent.lo;
        const lane = left ? shownLanes.left : shownLanes.right;
        const used = left ? shownLanes.i : shownLanes.j;
        const k = i - r.lo;
        value = k >= used ? (lane[k] ?? null) : null;
        style = "is-feeding";
      }
      if (swapFlight && r.depth === swapFlight.depth && swapFlight.slots.includes(i)) value = null;
      // The value in flight is drawn once, travelling; its slots stay empty meanwhile.
      if (
        flight &&
        ((i === flight.from && r.depth === flight.fromDepth) ||
          (i === flight.to && r.depth === flight.toDepth))
      )
        value = null;
      nodes.push(body(`${keyOf(r)}:${i}`, value, px, yb, style, opacity));
    }
  }
  for (const b of swapFlight?.bodies ?? []) {
    const d = swapFlight?.depth ?? 0;
    nodes.push(body(`swap:${b.from}`, b.value, x(b.from, d) + b.dx * CW, y(d) + b.dy, "is-moving"));
  }
  if (flight) {
    const [fx, fy] = travel(
      [
        [x(flight.from, flight.fromDepth), y(flight.fromDepth)],
        [x(flight.from, flight.fromDepth), y(flight.fromDepth) - LH * 0.55],
        [x(flight.to, flight.toDepth), y(flight.toDepth)],
      ],
      t,
    );
    nodes.push(body("flight", flight.value, fx, fy, "is-moving"));
  }

  // Describes what is drawn: the next step once the transition has passed half way.
  const merging = shown.find((r) => r.status === "merging");
  const part = shown.find((r) => r.status === "partitioning");
  const description = merging
    ? `Merging indices ${merging.lo} to ${merging.hi} at depth ${merging.depth}: ${merging.written} of ${merging.hi - merging.lo + 1} slots filled from its two halves.`
    : part
      ? `Partitioning indices ${part.lo} to ${part.hi} at depth ${part.depth} around the pivot ${shownValues[part.pivot ?? part.hi]}.`
      : `${shown.length} ranges across ${maxDepth + 1} layers of recursion; the deepest layer in use is ${Math.max(0, ...shown.map((r) => r.depth))}.`;

  return (
    <figure className="vr-layers" aria-label={label} aria-describedby={descId}>
      <div
        ref={scrollRef}
        className="vr-array-scroll"
        tabIndex={0}
        role="group"
        aria-label={`${label}, scrolls sideways`}
      >
        <svg
          viewBox={`-76 0 ${width + 56} ${height}`}
          aria-hidden="true"
          focusable="false"
          // Readable on phones: the figure keeps a minimum width and scrolls sideways.
          style={{
            width: "100%",
            minWidth: Math.min(width + 56, LAYERS_MIN_WIDTH),
            height: "auto",
            overflow: "visible",
          }}
        >
          {Array.from({ length: maxDepth + 1 }, (_, d) => (
            <text
              key={`d:${d}`}
              className="vr-layer-depth"
              x={x(0, d) - 14}
              y={y(d) - 4}
              textAnchor="end"
            >
              {`depth ${d}`}
            </text>
          ))}
          {nodes}
        </svg>
      </div>
      {/* Only while the figure is wider than its box; screen readers already hear "scrolls
          sideways" in the group's name. */}
      {overflows ? (
        <p className="vr-scroll-hint" aria-hidden="true">
          Scroll sideways for the whole figure
        </p>
      ) : null}
      <figcaption id={descId} className="vr-sr-only">
        {description}
      </figcaption>
    </figure>
  );
}
