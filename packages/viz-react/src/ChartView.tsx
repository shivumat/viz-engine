import { ease, seriesAt, type ChartState, type Highlight } from "@shivumat/viz-core";
import { useId, useLayoutEffect, useRef, useState } from "react";

export interface ChartViewProps {
  state: ChartState;
  highlights: readonly Highlight[];
  /** The next step's state and progress towards it, so the curves grow while playing. */
  next?: { state: ChartState; t: number } | undefined;
  reducedMotion?: boolean;
  label?: string;
}

const H = 340;
const M = { top: 20, right: 132, bottom: 44, left: 52 };
/** Dash patterns per series, in order: a non-colour way to tell the curves apart. */
const DASHES = ["", "2 5", "10 5", "1 3", "14 4 3 4", "6 3"];
const LABEL_GAP = 15;

const fmt = (v: number) =>
  v >= 1e6
    ? v.toExponential(1).replace("e+", "e")
    : v >= 100
      ? Math.round(v).toLocaleString("en")
      : v >= 10
        ? v.toFixed(0)
        : v.toFixed(1).replace(/\.0$/, "");

/**
 * Growth curves, drawn up to the current n. Each curve has its own dash pattern and an end label
 * with its value, so nothing depends on colour. A curve that passes the top of the chart stops
 * there and says so.
 */
export function ChartView({
  state,
  highlights,
  next,
  reducedMotion = false,
  label = "Growth chart",
}: ChartViewProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(720);
  const descriptionId = useId();
  const useIso = typeof window === "undefined" ? () => undefined : useLayoutEffect;
  useIso(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setWidth(Math.max(300, Math.round(el.clientWidth)));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const { chart } = state;
  const t = next ? (reducedMotion ? (next.t < 0.5 ? 0 : 1) : ease(next.t)) : 0;
  const n = next ? chart.n + (next.state.chart.n - chart.n) * t : chart.n;
  const nMax = Math.max(2, ...chart.series.map((s) => s.values.length));
  const plotW = width - M.left - M.right;
  const plotH = H - M.top - M.bottom;
  const px = (x: number) => M.left + ((x - 1) / (nMax - 1)) * plotW;
  const py = (y: number) => M.top + plotH - (Math.min(y, chart.yMax) / chart.yMax) * plotH;
  const marked = new Map(
    highlights
      .map((h) => /^series\.(.+)$/.exec(h.target)?.[1])
      .flatMap((id, i) => (id ? [[id, highlights[i]?.state] as const] : [])),
  );

  // Each curve up to n, stopping where it leaves the top of the chart.
  const curves = chart.series.map((s, k) => {
    const pts: [number, number][] = [];
    let off: number | undefined;
    for (let x = 1; x <= n + 1e-9; x += 0.25) {
      const v = seriesAt(s.values, x);
      if (v > chart.yMax) {
        // Find where it crosses the top between the last point and this one.
        const prev = pts.at(-1);
        const lastX = prev ? x - 0.25 : x;
        const lastV = seriesAt(s.values, lastX);
        const cross = v === lastV ? x : lastX + ((chart.yMax - lastV) / (v - lastV)) * 0.25;
        pts.push([px(cross), py(chart.yMax)]);
        off = x;
        break;
      }
      pts.push([px(x), py(v)]);
    }
    if (off === undefined && pts.length && Math.abs((pts.length - 1) * 0.25 + 1 - n) > 1e-6) {
      pts.push([px(n), py(seriesAt(s.values, n))]);
    }
    const value = seriesAt(s.values, n);
    return { s, dash: DASHES[k % DASHES.length] ?? "", pts, off: off !== undefined, value };
  });

  // End labels, pushed apart so they never overlap.
  const labels = curves
    .map((c) => {
      const end = c.pts.at(-1) ?? [M.left, M.top + plotH];
      return {
        id: c.s.id,
        x: end[0],
        y: end[1],
        text: `${c.s.label}${c.off ? " ↑ off the chart" : ` = ${fmt(c.value)}`}`,
      };
    })
    .sort((a, b) => b.y - a.y);
  for (let i = 1; i < labels.length; i++) {
    const below = labels[i - 1];
    const cur = labels[i];
    if (below && cur && below.y - cur.y < LABEL_GAP) cur.y = below.y - LABEL_GAP;
  }
  // Then from the top down, so labels pushed past the top edge come back without overlapping.
  for (let i = labels.length - 1; i >= 0; i--) {
    const l = labels[i];
    const above = labels[i + 1];
    if (!l) continue;
    l.y = Math.max(l.y, M.top + 4, above ? above.y + LABEL_GAP : -Infinity);
  }

  const xTicks = Array.from({ length: 5 }, (_, i) => Math.round(1 + ((nMax - 1) * i) / 4));
  const yTicks = [0, chart.yMax / 2, chart.yMax];

  return (
    <figure className="vr-array vr-chart" aria-label={label} aria-describedby={descriptionId}>
      <div ref={ref} className="vr-chart-box">
        <svg
          width={width}
          height={H}
          viewBox={`0 0 ${width} ${H}`}
          aria-hidden="true"
          focusable="false"
        >
          {yTicks.map((y) => (
            <g key={y}>
              <line
                className="vr-chart-grid"
                x1={M.left}
                x2={M.left + plotW}
                y1={py(y)}
                y2={py(y)}
              />
              <text
                className="vr-chart-tick"
                x={M.left - 8}
                y={py(y)}
                textAnchor="end"
                dominantBaseline="central"
              >
                {fmt(y)}
              </text>
            </g>
          ))}
          {xTicks.map((x) => (
            <text
              key={x}
              className="vr-chart-tick"
              x={px(x)}
              y={M.top + plotH + 18}
              textAnchor="middle"
            >
              {x}
            </text>
          ))}
          <text className="vr-chart-axis" x={M.left + plotW / 2} y={H - 6} textAnchor="middle">
            {chart.xLabel}
          </text>
          <text
            className="vr-chart-axis"
            transform={`translate(14 ${M.top + plotH / 2}) rotate(-90)`}
            textAnchor="middle"
          >
            {chart.yLabel}
          </text>
          <line className="vr-chart-now" x1={px(n)} x2={px(n)} y1={M.top} y2={M.top + plotH} />
          {curves.map((c) => (
            <polyline
              key={c.s.id}
              className="vr-chart-line"
              data-mark={marked.get(c.s.id)}
              points={c.pts.map((p) => p.join(",")).join(" ")}
              strokeDasharray={c.dash || undefined}
            />
          ))}
          {labels.map((l) => (
            <text
              key={l.id}
              className="vr-chart-label"
              data-mark={marked.get(l.id)}
              x={Math.min(l.x + 8, width - M.right + 8)}
              y={Math.max(M.top + 4, l.y)}
              dominantBaseline="central"
            >
              {l.text}
            </text>
          ))}
        </svg>
      </div>
      <figcaption id={descriptionId} className="vr-sr-only">
        {state.alt ?? `${chart.yLabel} against ${chart.xLabel} up to ${Math.round(n)}.`}
      </figcaption>
    </figure>
  );
}
