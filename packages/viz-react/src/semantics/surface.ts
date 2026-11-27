/**
 * Value surfaces (D47 phase 5): a DP table drawn as a field of columns whose height is the value
 * in the cell, so the shape of the solution (the ridge of an LCS, the terraces of a knapsack) can
 * be seen, not only read. This module is the meaning; renderers (WebGL, or anything else) draw it.
 *
 * - Cells come from the scene: `d{i}-{j}` is row i, column j; `d{i}` is column i of one row.
 * - A `fill` step lifts its target column and draws a beam from each source cell, with the rule as
 *   a formula ("max(5, 3+6) = 9").
 * - Same contract as the other marks: a step's own marks are drawn finished at rest; in a
 *   transition they fade while the next step's come in, and the column grows to its new height.
 *   The end of a transition is exactly the next step at rest. Reduced motion snaps half way.
 */
import type { ChartState, SceneState, StepAction } from "@shivumat/viz-core";
import { grow, mix, phase, snap, type Physics } from "@shivumat/tokens/choreo";

export type ColumnTone = "empty" | "filled" | "source" | "change" | "kept";

export interface Column {
  id: string;
  row: number;
  col: number;
  /** null when the cell is empty or unreachable (∞). */
  value: number | null;
  label: string;
  /** 0..1 of the surface's height. */
  height: number;
  tone: ColumnTone;
}
export interface Beam {
  from: string;
  to: string;
  /** 0 at the source, 1 at the target. */
  along: number;
  opacity: number;
}
export interface Header {
  /** "row" headers sit before row `at`; "col" headers above column `at`. */
  axis: "row" | "col";
  at: number;
  label: string;
}
export interface Surface {
  rows: number;
  cols: number;
  columns: Column[];
  beams: Beam[];
  headers: Header[];
  formula: { at: string; text: string; opacity: number } | null;
}

export interface SurfaceInput {
  state: SceneState;
  action: StepAction | undefined;
  next?: { state: SceneState; action: StepAction | undefined; t: number } | undefined;
  /** The largest value in the whole run, so heights never rescale mid-run. */
  max: number;
  physics: Physics;
  reducedMotion: boolean;
}

const CELL = /^d(\d+)(?:-(\d+))?$/;

interface Cell {
  id: string;
  row: number;
  col: number;
  value: number | null;
  label: string;
}

function cellsOf(state: SceneState): Cell[] {
  const out: Cell[] = [];
  for (const node of state.nodes) {
    const m = CELL.exec(node.id);
    if (!m) continue;
    const two = m[2] !== undefined;
    const label = node.label ?? "";
    const n = Number(label);
    out.push({
      id: node.id,
      row: two ? Number(m[1]) : 0,
      col: two ? Number(m[2]) : Number(m[1]),
      value: label === "" || !Number.isFinite(n) ? null : n,
      label,
    });
  }
  return out;
}

/** Row and column headers from a 2D table's captions: above the grid, or to its left. */
function headersOf(state: SceneState, cells: Cell[]): Header[] {
  if (!cells.some((c) => c.row > 0)) return [];
  const ref = cells.find((c) => c.col > 0);
  const node = ref && state.nodes.find((n) => n.id === ref.id);
  const step = ref && node ? node.x / ref.col : 0;
  if (!(step > 0)) return [];
  const out: Header[] = [];
  for (const n of state.nodes) {
    if (!n.id.startsWith("cap-")) continue;
    if (n.y < 0) out.push({ axis: "col", at: Math.round(n.x / step), label: n.label ?? "" });
    else if (n.x < 0) out.push({ axis: "row", at: Math.round(n.y / step), label: n.label ?? "" });
  }
  return out;
}

const id = (target: string | undefined) => (target ?? "").replace(/^node\./, "");
const show = (v: unknown) => (v === null || v === undefined ? "∞" : String(v));

/** The rule a fill applied, written out: "3 + 5 = 8", "max(2, 3) = 3", "1 + 1 = 2 < 3". */
export function formulaOf(action: StepAction | undefined): string | null {
  if (action?.verb !== "fill") return null;
  const d = action.detail ?? {};
  const terms = (d.terms as unknown[] | undefined) ?? [];
  switch (d.rule) {
    case "sum":
      return `${terms.map(show).join(" + ")} = ${show(d.value)}`;
    case "diagonal":
      return `${show(terms[0])} + 1 = ${show(d.value)}`;
    case "max":
      return `max(${terms.map(show).join(", ")}) = ${show(d.value)}`;
    case "knapsack":
      return d.candidate === null || d.candidate === undefined
        ? `doesn't fit: ${show(d.value)}`
        : `max(${show(terms[0])}, ${show(terms[1])}+${show(d.add)}) = ${show(d.value)}`;
    case "coin":
      return d.changed
        ? `${show(terms[0])} + 1 = ${show(d.candidate)}`
        : `${show(terms[0])} + 1 = ${show(d.candidate)} ≥ ${show(d.before)} ✗`;
    default:
      return null;
  }
}

function roles(action: StepAction | undefined): Map<string, ColumnTone> {
  const out = new Map<string, ColumnTone>();
  if (action?.verb !== "fill") return out;
  const [target, ...sources] = action.targets;
  for (const s of sources) out.set(id(s), "source");
  // A coin that doesn't improve a cell leaves it as it was.
  out.set(id(target), action.detail?.changed === false ? "kept" : "change");
  return out;
}

function beamsOf(action: StepAction | undefined, along: number, opacity: number, into: Beam[]) {
  if (action?.verb !== "fill" || opacity <= 0) return;
  const [target, ...sources] = action.targets;
  for (const s of sources) into.push({ from: id(s), to: id(target), along, opacity });
}

export function valueSurface(input: SurfaceInput): Surface {
  const { state, action, next, max, physics, reducedMotion: reduced } = input;
  const t = next ? next.t : 0;
  const going = t > 0;
  const outgoing = !going ? 0 : reduced ? snap(t) : phase(t, 0, 0.3);
  const incoming = !going ? 0 : reduced ? snap(t) : t;
  // Roles and labels switch half way; heights grow continuously.
  const late = going && (reduced ? snap(t) === 1 : t >= 0.5);
  const lift = !going ? 0 : reduced ? snap(t) : grow(t, physics);

  const now = cellsOf(state);
  const after = next ? new Map(cellsOf(next.state).map((c) => [c.id, c])) : undefined;
  const role = roles(late && next ? next.action : action);
  const scale = (v: number | null) => (v === null || max <= 0 ? 0 : Math.max(0, v) / max);

  let rows = 0;
  let cols = 0;
  const columns = now.map((c): Column => {
    const to = after?.get(c.id) ?? c;
    rows = Math.max(rows, c.row + 1);
    cols = Math.max(cols, c.col + 1);
    const shown = late ? to : c;
    return {
      id: c.id,
      row: c.row,
      col: c.col,
      value: shown.value,
      label: shown.label,
      height: mix(scale(c.value), scale(to.value), lift),
      tone: role.get(c.id) ?? (shown.value === null ? "empty" : "filled"),
    };
  });

  const beams: Beam[] = [];
  beamsOf(action, 1, 1 - outgoing, beams);
  beamsOf(next?.action, reduced ? 1 : phase(incoming, 0, 0.6), incoming, beams);

  const mine = formulaOf(action);
  const theirs = formulaOf(next?.action);
  const formula =
    late && theirs && next?.action
      ? { at: id(next.action.targets[0]), text: theirs, opacity: reduced ? 1 : phase(t, 0.5, 0.8) }
      : !late && mine && action && 1 - outgoing > 0
        ? { at: id(action.targets[0]), text: mine, opacity: 1 - outgoing }
        : null;

  return { rows, cols, columns, beams, headers: headersOf(state, now), formula };
}

/** The largest finite value any cell holds over the run (at least 1). */
export function surfaceMax(states: readonly SceneState[]): number {
  let max = 1;
  for (const s of states)
    for (const c of cellsOf(s)) if (c.value !== null) max = Math.max(max, c.value);
  return max;
}

/** True when a run is a DP table a surface can draw: it fills cells. */
export const isTableRun = (actions: readonly (StepAction | undefined)[]) =>
  actions.some((a) => a?.verb === "fill");

export interface GrowthInput {
  state: ChartState;
  /** The series the step is about (from its `series.<id>` highlight). */
  focus: string | undefined;
  next?: { state: ChartState; focus: string | undefined; t: number } | undefined;
  physics: Physics;
  reducedMotion: boolean;
}

/**
 * Big-O growth as a surface: one row of columns per growth class (cheapest in front, so the steep
 * ones never hide them), n across, height = steps, capped at the chart's top. The newest n grows
 * in; a value past the top is marked as leaving the chart.
 */
export function growthSurface(input: GrowthInput): Surface {
  const { state, focus, next, physics, reducedMotion: reduced } = input;
  const { series, yMax } = state.chart;
  const t = next ? next.t : 0;
  const going = t > 0;
  const late = going && (reduced ? snap(t) === 1 : t >= 0.5);
  const lift = !going ? 0 : reduced ? snap(t) : grow(t, physics);
  const nNow = state.chart.n;
  const nTo = next ? next.state.chart.n : nNow;
  const nShown = late ? nTo : nNow;
  const focused = late && next ? next.focus : focus;
  const rows = series.length;
  const cols = Math.max(1, ...series.map((s) => s.values.length));
  const h = (v: number | undefined) =>
    v === undefined || yMax <= 0 ? 0 : Math.min(v, yMax) / yMax;
  const fmt = (v: number) => v.toLocaleString("en");

  const columns: Column[] = [];
  series.forEach((s, k) => {
    const row = rows - 1 - k;
    s.values.forEach((v, i) => {
      const n = i + 1;
      const from = n <= nNow ? h(v) : 0;
      const to = n <= nTo ? h(v) : 0;
      const shown = n <= nShown;
      const current = n === nShown && s.id === focused;
      columns.push({
        id: `${s.id}-${n}`,
        row,
        col: i,
        value: shown ? v : null,
        label: shown ? fmt(v) : "",
        height: mix(from, to, lift),
        tone: !shown ? "empty" : current ? (v > yMax ? "kept" : "change") : "filled",
      });
    });
  });

  const at = focused ? `${focused}-${nShown}` : undefined;
  const fs = series.find((s) => s.id === focused);
  const v = fs?.values[nShown - 1];
  const formula =
    at && fs && v !== undefined
      ? {
          at,
          text: `${fs.label} at n = ${nShown}: ${fmt(v)}${v > yMax ? " (off the chart)" : ""}`,
          opacity: !going ? 1 : late ? (reduced ? 1 : phase(t, 0.5, 0.8)) : 1 - phase(t, 0, 0.3),
        }
      : null;

  return {
    rows,
    cols,
    columns,
    beams: [],
    headers: [
      ...series.map((s, k): Header => ({ axis: "row", at: rows - 1 - k, label: s.label })),
      ...Array.from({ length: cols }, (_, i): Header => ({
        axis: "col",
        at: i,
        label: String(i + 1),
      })),
    ],
    formula: formula && formula.opacity > 0 ? formula : null,
  };
}

/**
 * A page of a wide surface for a narrow screen: `size` columns at a time, the page holding the
 * newest filled column. Pages switch once per `size` steps, so the field never slides every step.
 */
export function pageSurface(s: Surface, size: number): Surface {
  if (s.cols <= size) return s;
  const filled = s.columns.filter((c) => c.value !== null).map((c) => c.col);
  const newest = filled.length ? Math.max(...filled) : 0;
  const from = Math.min(Math.floor(newest / size) * size, s.cols - size);
  const inPage = (col: number) => col >= from && col < from + size;
  const columns = s.columns.filter((c) => inPage(c.col)).map((c) => ({ ...c, col: c.col - from }));
  const kept = new Set(columns.map((c) => c.id));
  return {
    ...s,
    cols: size,
    columns,
    beams: s.beams.filter((b) => kept.has(b.from) && kept.has(b.to)),
    headers: s.headers
      .filter((h) => h.axis === "row" || inPage(h.at))
      .map((h) => (h.axis === "col" ? { ...h, at: h.at - from } : h)),
    formula: s.formula && kept.has(s.formula.at) ? s.formula : null,
  };
}
