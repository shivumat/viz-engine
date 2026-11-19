/**
 * Scene tween engine: frames for node-and-edge structures (stacks, queues, linked lists,
 * trees, heaps, graphs). Like `arrayFrame`, `sceneFrame(from, to, t)` is a pure function of
 * its arguments, so scrubbing reproduces forward frames exactly.
 *
 * Identity, not position, decides what animates: nodes and edges are matched by `id`.
 * - A node in both scenes slides to its new position (eased); if its label changed, the old
 *   and new labels cross-fade.
 * - A node only in `from` shrinks and fades out; a node only in `to` grows and fades in.
 * - An edge in both keeps following its endpoints; if its target changed (a pointer was
 *   redirected), the arrow's head swings from the old target to the new one.
 * - An edge only in `to` draws in from its source; an edge only in `from` retracts.
 * - Reduced motion: no in-between frames; the picture switches at t = 0.5.
 *
 * Positions are in layout units chosen by the structure (the view scales them).
 * Design note: docs/notes/scene-engine.md.
 */
import { ease } from "./tween.js";

// Type aliases, not interfaces: scene state travels as JSON inside a Step (viz-core `Json`).
// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
export type SceneNode = {
  id: string;
  label: string;
  x: number;
  y: number;
  shape?: "box" | "circle" | "label";
  /** Width in layout units for a stretched box (an interval, a bar); omitted = standard size. */
  w?: number;
};
// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
export type SceneEdge = {
  id: string;
  from: string;
  to: string;
  label?: string;
  undirected?: boolean;
};
// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
export type SceneState = { nodes: SceneNode[]; edges: SceneEdge[]; alt?: string };

export interface FrameNode {
  id: string;
  label: string;
  /** The label being replaced, while it fades out (only during a change of value). */
  previousLabel: string | undefined;
  /** 0 → showing previousLabel, 1 → showing label. */
  labelMix: number;
  x: number;
  y: number;
  opacity: number;
  scale: number;
  shape: "box" | "circle" | "label";
  /** Width in layout units; 0 = standard node size. */
  w: number;
}

export interface FrameEdge {
  id: string;
  from: string;
  to: string;
  label: string | undefined;
  undirected: boolean;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** How much of the edge is drawn, from its source: 0 to 1. */
  drawn: number;
  opacity: number;
}

export interface SceneFrame {
  nodes: FrameNode[];
  edges: FrameEdge[];
  /** Eased progress actually drawn (0 or 1 under reduced motion). */
  t: number;
  showing: "from" | "to";
}

const lerp = (a: number, b: number, e: number) => a + (b - a) * e;

export function sceneFrame(
  from: SceneState,
  to: SceneState,
  t: number,
  options: { reducedMotion?: boolean } = {},
): SceneFrame {
  const clamped = Math.min(1, Math.max(0, t));
  const e = options.reducedMotion ? (clamped < 0.5 ? 0 : 1) : ease(clamped);
  const fromNodes = new Map(from.nodes.map((n) => [n.id, n]));
  const toNodes = new Map(to.nodes.map((n) => [n.id, n]));

  const nodes: FrameNode[] = [];
  for (const n of to.nodes) {
    const before = fromNodes.get(n.id);
    if (before) {
      const changed = before.label !== n.label;
      nodes.push({
        id: n.id,
        label: n.label,
        previousLabel: changed ? before.label : undefined,
        labelMix: changed ? e : 1,
        x: lerp(before.x, n.x, e),
        y: lerp(before.y, n.y, e),
        opacity: 1,
        scale: 1,
        shape: n.shape ?? "box",
        w: lerp(before.w ?? 0, n.w ?? 0, e),
      });
    } else {
      nodes.push({
        id: n.id,
        label: n.label,
        previousLabel: undefined,
        labelMix: 1,
        x: n.x,
        y: n.y,
        opacity: e,
        scale: 0.6 + 0.4 * e,
        shape: n.shape ?? "box",
        w: n.w ?? 0,
      });
    }
  }
  for (const n of from.nodes) {
    if (toNodes.has(n.id)) continue;
    nodes.push({
      id: n.id,
      label: n.label,
      previousLabel: undefined,
      labelMix: 1,
      x: n.x,
      y: n.y,
      opacity: 1 - e,
      scale: 1 - 0.4 * e,
      shape: n.shape ?? "box",
      w: n.w ?? 0,
    });
  }

  const at = new Map(nodes.map((n) => [n.id, n]));
  const pos = (id: string) => at.get(id) ?? { x: 0, y: 0 };
  const fromEdges = new Map(from.edges.map((ed) => [ed.id, ed]));
  const toEdges = new Map(to.edges.map((ed) => [ed.id, ed]));
  const edges: FrameEdge[] = [];

  for (const ed of to.edges) {
    const before = fromEdges.get(ed.id);
    const source = pos(ed.from);
    if (before) {
      // Same edge: the head swings if the pointer was redirected.
      const oldHead = pos(before.to);
      const newHead = pos(ed.to);
      edges.push({
        id: ed.id,
        from: ed.from,
        to: ed.to,
        label: ed.label,
        undirected: ed.undirected ?? false,
        x1: source.x,
        y1: source.y,
        x2: before.to === ed.to ? newHead.x : lerp(oldHead.x, newHead.x, e),
        y2: before.to === ed.to ? newHead.y : lerp(oldHead.y, newHead.y, e),
        drawn: 1,
        opacity: 1,
      });
    } else {
      const head = pos(ed.to);
      edges.push({
        id: ed.id,
        from: ed.from,
        to: ed.to,
        label: ed.label,
        undirected: ed.undirected ?? false,
        x1: source.x,
        y1: source.y,
        x2: head.x,
        y2: head.y,
        drawn: e,
        opacity: 1,
      });
    }
  }
  for (const ed of from.edges) {
    if (toEdges.has(ed.id)) continue;
    const source = pos(ed.from);
    const head = pos(ed.to);
    edges.push({
      id: ed.id,
      from: ed.from,
      to: ed.to,
      label: ed.label,
      undirected: ed.undirected ?? false,
      x1: source.x,
      y1: source.y,
      x2: head.x,
      y2: head.y,
      drawn: 1 - e,
      opacity: 1 - e,
    });
  }

  return { nodes, edges, t: e, showing: clamped < 0.5 ? "from" : "to" };
}
