import {
  sceneFrame,
  type Highlight,
  type SceneState,
  type StepAction,
  type VizState,
} from "@shivumat/viz-core";
import { physicsFor, type Physics } from "@shivumat/tokens/choreo";
import { useId, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { sceneMarks } from "./semantics/scene.js";

const NODE_W = 52;
const NODE_H = 40;
const R = 22;
const PAD = 40;
/** Smallest scale at which node labels stay legible (1rem text at 60% is about 10px). */
const MIN_FIT = 0.6;
/** Approximate advance of a 1rem monospace glyph, for fitting labels inside their box. */
const CHAR_W = 9.6;

/** textLength props that squeeze a label into `room` px, only when it would overflow. */
const fit = (text: string, room: number) =>
  text.length * CHAR_W > room
    ? { textLength: room, lengthAdjust: "spacingAndGlyphs" as const }
    : {};

export interface SceneTransition {
  scene: SceneState;
  highlights: readonly Highlight[];
  t: number;
  /** What the next step does (D47); known verbs draw their explanation. */
  action?: StepAction | undefined;
}

export interface SceneViewProps {
  scene: SceneState;
  highlights: readonly Highlight[];
  next?: SceneTransition | undefined;
  reducedMotion?: boolean;
  label?: string;
  /** What the shown step did (D47): its explanation is drawn finished at rest. */
  action?: StepAction | undefined;
  physics?: Physics | undefined;
}

function useWidth<T extends HTMLElement>(): [RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(720);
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

const PRIORITY: readonly VizState[] = ["fail", "change", "compare", "active", "evidence", "done"];

/** Winning state and labels per node id. */
function nodeMarks(highlights: readonly Highlight[]) {
  const out = new Map<string, { state: VizState | undefined; labels: string[] }>();
  for (const h of highlights) {
    // Nodes are keyed by id; edges by "edge:<id>" so both can share one map.
    const m = /^(node|edge)\.(.+)$/.exec(h.target);
    if (!m?.[2]) continue;
    const key = m[1] === "edge" ? `edge:${m[2]}` : m[2];
    const cur = out.get(key) ?? { state: undefined, labels: [] };
    if (h.label) cur.labels.push(h.label);
    if (cur.state === undefined || PRIORITY.indexOf(h.state) < PRIORITY.indexOf(cur.state))
      cur.state = h.state;
    out.set(key, cur);
  }
  return out;
}

/**
 * Node-and-edge structures (stack, queue, linked list, tree, graph) drawn from the scene
 * tween engine: nodes slide by identity, labels cross-fade, arrows draw in, retract or
 * swing to a new target. Pointer labels (top, front, prev, curr...) sit beside a column or
 * under a row. The structure's own description is the text alternative.
 */
export function SceneView({
  scene,
  highlights,
  next,
  reducedMotion = false,
  label = "Structure",
  action,
  physics = physicsFor("notebook"),
}: SceneViewProps) {
  const descriptionId = useId();
  const arrowId = useId().replace(/:/g, "");
  const [ref, available] = useWidth<HTMLDivElement>();
  const frame = sceneFrame(scene, next?.scene ?? scene, next?.t ?? 0, { reducedMotion });
  const marks = nodeMarks(next && frame.showing === "to" ? next.highlights : highlights);

  // Layout units → px: fit the union of both scenes to the stage width.
  const all = [...scene.nodes, ...(next?.scene.nodes ?? [])];
  const xs = all.map((n) => n.x);
  const ys = all.map((n) => n.y);
  const minX = Math.min(0, ...all.map((n) => n.x - (n.w ?? 0) / 2));
  const maxX = Math.max(0, ...all.map((n) => n.x + (n.w ?? 0) / 2));
  const minY = Math.min(0, ...ys);
  const maxY = Math.max(0, ...ys);
  const vertical = all.length > 1 && xs.every((x) => x === xs[0]);
  const unit = Math.max(
    60,
    Math.min(110, (available - PAD * 2 - NODE_W) / Math.max(1, maxX - minX)),
  );
  const px = (x: number) => PAD + NODE_W / 2 + (x - minX) * unit;
  const py = (y: number) => PAD + 24 + (y - minY) * (vertical ? 56 : unit * 0.8);
  const width = Math.max(available, px(maxX) + NODE_W / 2 + PAD + (vertical ? 120 : 0));
  const height = py(maxY) + NODE_H / 2 + PAD + (vertical ? 0 : 56);
  // Fit wide structures to the stage (phones especially) while labels stay readable; past
  // that, draw at full size and let the stage scroll sideways instead.
  const stageFit = width > available ? available / width : 1;
  const scaled = stageFit < 1 && stageFit >= MIN_FIT;

  const inset = (x1: number, y1: number, x2: number, y2: number, circle: boolean) => {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const r = circle ? R + 4 : NODE_W / 2 + 4;
    return { x: x2 - (dx / len) * r, y: y2 - (dy / len) * r, ux: dx / len, uy: dy / len };
  };
  const shapeOf = new Map(frame.nodes.map((n) => [n.id, n.shape]));

  return (
    <figure className="vr-array vr-scene" aria-label={label} aria-describedby={descriptionId}>
      <div
        ref={ref}
        className="vr-array-scroll"
        tabIndex={0}
        role="group"
        aria-label={`${label}, scrolls sideways`}
      >
        <svg
          width={scaled ? available : width}
          height={scaled ? height * stageFit : height}
          viewBox={`0 0 ${width} ${height}`}
          aria-hidden="true"
          focusable="false"
        >
          <defs>
            <marker
              id={arrowId}
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="8"
              markerHeight="8"
              orient="auto-start-reverse"
            >
              <path className="vr-arrowhead" d="M0 0 L10 5 L0 10 z" />
            </marker>
            <marker
              id={`${arrowId}-why`}
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path className="vr-why-head" d="M0 0 L10 5 L0 10 z" />
            </marker>
          </defs>

          {frame.edges.map((ed) => {
            const x1 = px(ed.x1);
            const y1 = py(ed.y1);
            const end = inset(x1, y1, px(ed.x2), py(ed.y2), shapeOf.get(ed.to) === "circle");
            const start = inset(px(ed.x2), py(ed.y2), x1, y1, shapeOf.get(ed.from) === "circle");
            const hx = start.x + (end.x - start.x) * ed.drawn;
            const hy = start.y + (end.y - start.y) * ed.drawn;
            if (ed.drawn <= 0.01) return null;
            const edgeMark = marks.get(`edge:${ed.id}`);
            return (
              <g
                key={ed.id}
                className="vr-edge-group"
                data-viz={edgeMark?.state}
                opacity={ed.opacity === 1 ? undefined : ed.opacity}
              >
                <line
                  className="vr-edge"
                  x1={start.x}
                  y1={start.y}
                  x2={hx}
                  y2={hy}
                  markerEnd={!ed.undirected && ed.drawn > 0.6 ? `url(#${arrowId})` : undefined}
                />
                {ed.label && ed.drawn > 0.6 ? (
                  <text
                    className="vr-edge-label"
                    x={(start.x + end.x) / 2}
                    y={(start.y + end.y) / 2 - 6}
                    textAnchor="middle"
                  >
                    {ed.label}
                  </text>
                ) : null}
              </g>
            );
          })}

          {(() => {
            // The step's reasoning on top (semantics/scene.ts): pulses, verdict chips, index arcs.
            const why = sceneMarks({
              current: action,
              next: next?.action,
              t: next?.t ?? 0,
              physics,
              reducedMotion,
            });
            const at = new Map(frame.nodes.map((n) => [n.id, [px(n.x), py(n.y)] as const]));
            return (
              <g className="vr-why">
                {why.arcs.map((a, k) => {
                  const f = at.get(a.from);
                  const t = at.get(a.to);
                  if (!f || !t) return null;
                  const y = Math.min(f[1], t[1]) - NODE_H / 2 - 4;
                  const mx = (f[0] + t[0]) / 2;
                  return (
                    <g key={`arc:${k}`} className="vr-why-arc" opacity={a.opacity}>
                      <path
                        d={`M${f[0]} ${y} Q${mx} ${y - 46} ${t[0]} ${y}`}
                        markerEnd={`url(#${arrowId}-why)`}
                      />
                      <text x={mx} y={y - 30} textAnchor="middle">
                        {a.text}
                      </text>
                    </g>
                  );
                })}
                {why.pulses.map((p, k) => {
                  // Along a path (a find climbing to its root) or straight from one node to another.
                  const pts = (p.path ?? [p.from, p.to])
                    .map((id) => at.get(id))
                    .filter((q): q is readonly [number, number] => !!q);
                  if (pts.length < 2) return null;
                  const [x, y] = alongPolyline(pts, p.along);
                  return (
                    <g key={`pulse:${k}`} className="vr-why-pulse">
                      <circle cx={x} cy={y} r={7} />
                      <text x={x} y={y - 14} textAnchor="middle">
                        {p.text}
                      </text>
                    </g>
                  );
                })}
                {why.chips.map((c, k) => {
                  const a = c.at ? at.get(c.at) : undefined;
                  const e1 = c.edge ? at.get(c.edge[0]) : undefined;
                  const e2 = c.edge ? at.get(c.edge[1]) : undefined;
                  // Beside the node on the right; above it (kept inside) when the right is out of room.
                  const cw = chipWidth(c.text);
                  const right = a ? a[0] + NODE_W / 2 + cw / 2 + 2 : 0;
                  const roomy = right + cw / 2 <= width;
                  const pos = a
                    ? roomy
                      ? ([right, a[1] - NODE_H / 2 - 10] as const)
                      : ([
                          Math.min(Math.max(a[0], cw / 2 + 2), width - cw / 2 - 2),
                          a[1] - NODE_H / 2 - 26,
                        ] as const)
                    : e1 && e2
                      ? ([
                          (e1[0] + e2[0]) / 2 + chipWidth(c.text) / 2 - 4,
                          (e1[1] + e2[1]) / 2 - 6,
                        ] as const)
                      : undefined;
                  if (!pos) return null;
                  return (
                    <g
                      key={`chip:${k}`}
                      className="vr-why-chip"
                      data-tone={c.tone}
                      opacity={c.opacity}
                      transform={`translate(${pos[0]} ${pos[1]}) scale(${c.scale})`}
                    >
                      <rect
                        x={-chipWidth(c.text) / 2}
                        y={-13}
                        width={chipWidth(c.text)}
                        height={24}
                        rx={12}
                      />
                      <text y={4} textAnchor="middle">
                        {c.text}
                      </text>
                    </g>
                  );
                })}
              </g>
            );
          })()}

          {frame.nodes.map((n) => {
            const mark = marks.get(n.id);
            const room = (n.shape === "circle" ? R * 2 : Math.max(NODE_W, n.w * unit)) - 8;
            const cx = px(n.x);
            const cy = py(n.y);
            if (n.shape === "label") {
              // A caption for a row or column (e.g. "stack", "next greater"): text only.
              return (
                <text
                  key={n.id}
                  className="vr-node-caption"
                  data-mark={mark?.state}
                  x={cx}
                  y={cy}
                  textAnchor="middle"
                  dominantBaseline="central"
                  opacity={n.opacity === 1 ? undefined : n.opacity}
                >
                  {n.label}
                </text>
              );
            }
            return (
              <g
                key={n.id}
                className="vr-node"
                data-viz={mark?.state}
                transform={`translate(${cx} ${cy}) scale(${n.scale})`}
                opacity={n.opacity === 1 ? undefined : n.opacity}
              >
                {n.shape === "circle" ? (
                  <circle className="vr-node-shape" r={R} />
                ) : (
                  <rect
                    className="vr-node-shape"
                    x={-Math.max(NODE_W, n.w * unit) / 2}
                    y={-NODE_H / 2}
                    width={Math.max(NODE_W, n.w * unit)}
                    height={NODE_H}
                    rx={6}
                  />
                )}
                {n.previousLabel !== undefined ? (
                  <text
                    className="vr-node-label"
                    textAnchor="middle"
                    dominantBaseline="central"
                    opacity={1 - n.labelMix}
                    {...fit(n.previousLabel, room)}
                  >
                    {n.previousLabel}
                  </text>
                ) : null}
                <text
                  className="vr-node-label"
                  textAnchor="middle"
                  dominantBaseline="central"
                  opacity={n.labelMix === 1 ? undefined : n.labelMix}
                  {...fit(n.label, room)}
                >
                  {n.label}
                </text>
                {(mark?.labels ?? []).map((p, i) =>
                  vertical ? (
                    <text
                      key={p}
                      className="vr-pointer-label"
                      x={NODE_W / 2 + 14 + i * 44}
                      y={4}
                      textAnchor="start"
                    >
                      ← {p}
                    </text>
                  ) : (
                    <g key={p} className="vr-pointer">
                      <path
                        className="vr-pointer-caret"
                        d={`M-5 ${NODE_H / 2 + 12} L0 ${NODE_H / 2 + 6} L5 ${NODE_H / 2 + 12} Z`}
                      />
                      <text
                        className="vr-pointer-label"
                        y={NODE_H / 2 + 26 + i * 16}
                        textAnchor="middle"
                      >
                        {p}
                      </text>
                    </g>
                  ),
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <figcaption id={descriptionId} className="vr-sr-only">
        {scene.alt ?? `${scene.nodes.length} nodes: ${scene.nodes.map((n) => n.label).join(", ")}.`}
      </figcaption>
    </figure>
  );
}

/** A chip wide enough for its text (caption-size mono, about 7.5px a character). */
const chipWidth = (text: string) => Math.max(56, Math.round([...text].length * 7.5 + 22));

/** The point a fraction `along` of the way down a polyline, by length. */
function alongPolyline(
  pts: readonly (readonly [number, number])[],
  along: number,
): [number, number] {
  const lengths = pts
    .slice(1)
    .map((q, i) => Math.hypot(q[0] - (pts[i]?.[0] ?? 0), q[1] - (pts[i]?.[1] ?? 0)));
  const total = lengths.reduce((a, b) => a + b, 0);
  let left = along * total;
  for (let i = 0; i < lengths.length; i++) {
    const len = lengths[i] ?? 0;
    const a = pts[i] ?? [0, 0];
    const b = pts[i + 1] ?? a;
    if (left <= len || i === lengths.length - 1) {
      const f = len === 0 ? 1 : Math.min(1, left / len);
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    }
    left -= len;
  }
  const last = pts.at(-1) ?? [0, 0];
  return [last[0], last[1]];
}
