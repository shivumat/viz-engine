/**
 * Scene semantics (D47 phase 4): marks that explain graph and heap steps, drawn over SceneView.
 * - `relax` (Dijkstra): a pulse carries d(u)+w along the edge, then a chip at v says whether the
 *   candidate beats the old distance ("6 < ∞") or is refused ("11 ≥ 10 ✗").
 * - `check` (heaps): the heap rule on one edge ("8 ≤ 2 ✗"), and the parent arithmetic drawn on
 *   the array ("parent = ⌊(5−1)/2⌋ = 2").
 * Same contract as the array marks: a step's own marks are drawn finished at rest; in a transition
 * they fade out while the next step's come in, so the end of a transition is the next step at rest.
 */
import type { StepAction } from "@shivumat/viz-core";
import { phase, snap, stamp, type Physics } from "@shivumat/tokens/choreo";

export interface SceneMarkInput {
  current: StepAction | undefined;
  next: StepAction | undefined;
  t: number;
  physics: Physics;
  reducedMotion: boolean;
}

export interface Pulse {
  from: string;
  to: string;
  /** 0 at `from`, 1 at `to`. */
  along: number;
  text: string;
  /** Node ids to travel through, from `from` to `to` (a find climbing to its root). */
  path?: string[];
}
export interface Chip {
  /** Beside a node... */
  at?: string;
  /** ...or at the middle of an edge (from, to). */
  edge?: [string, string];
  text: string;
  tone: "ok" | "fail" | "change";
  scale: number;
  opacity: number;
}
export interface IndexArc {
  from: string;
  to: string;
  text: string;
  opacity: number;
}
export interface SceneMarks {
  pulses: Pulse[];
  chips: Chip[];
  arcs: IndexArc[];
}

const nodeId = (target: string | undefined) => (target ?? "").replace(/^node\./, "");
const fmt = (v: unknown) => (v === null || v === undefined ? "∞" : String(v));

function marksOf(
  action: StepAction | undefined,
  p: number,
  weight: number,
  physics: Physics,
  reduced: boolean,
  into: SceneMarks,
  moving: boolean,
) {
  if (!action || weight <= 0) return;
  const d = action.detail ?? {};
  const local = reduced ? 1 : p;
  const chip = stamp(reduced ? 1 : phase(local, 0.55, 1), physics);
  switch (action.verb) {
    case "relax": {
      const [u, v] = action.targets;
      const along = phase(local, 0, 0.55);
      // The pulse exists only while it travels; at rest the chip tells the outcome.
      if (moving && !reduced && along > 0 && along < 1) {
        into.pulses.push({
          from: nodeId(u),
          to: nodeId(v),
          along,
          text: `${fmt(d.from)}+${fmt(d.weight)}`,
        });
      }
      if (chip.opacity * weight <= 0) return;
      into.chips.push({
        at: nodeId(v),
        text: d.better
          ? `${fmt(d.through)} < ${fmt(d.old)}`
          : `${fmt(d.through)} ≥ ${fmt(d.old)} ✗`,
        tone: d.better ? "change" : "fail",
        scale: chip.scale,
        opacity: chip.opacity * weight,
      });
      return;
    }
    case "check": {
      const [parent, child, arrParent, arrChild] = action.targets;
      const opacity = (reduced ? 1 : phase(local, 0, 0.35)) * weight;
      if (opacity > 0 && arrParent && arrChild) {
        into.arcs.push({
          from: nodeId(arrChild),
          to: nodeId(arrParent),
          text: `parent = ⌊(${fmt(d.i)}−1)/2⌋ = ${fmt(d.p)}`,
          opacity,
        });
      }
      if (chip.opacity * weight <= 0) return;
      into.chips.push({
        edge: [nodeId(parent), nodeId(child)],
        text: `${fmt(d.parent)} ≤ ${fmt(d.child)} ${d.ok ? "✓" : "✗"}`,
        tone: d.ok ? "ok" : "fail",
        scale: chip.scale,
        opacity: chip.opacity * weight,
      });
      return;
    }
    default:
      graphMarks(action, local, weight, chip, reduced, moving, into);
      return;
  }
}

/**
 * The rest of the graph family: BFS (explore, dequeue), DFS (visit, descend, back, return),
 * Kahn (take, remove-edge) and union-find (find, compress, union). A pulse travels while the
 * step is moving; a chip at rest says what the step concluded.
 */
function graphMarks(
  action: StepAction,
  local: number,
  weight: number,
  chip: { scale: number; opacity: number },
  reduced: boolean,
  moving: boolean,
  into: SceneMarks,
) {
  const d = action.detail ?? {};
  const t = action.targets.map(nodeId);
  const along = phase(local, 0, 0.55);
  const pulse = (
    from: string | undefined,
    to: string | undefined,
    text: string,
    path?: string[],
  ) => {
    if (!from || !to || !moving || reduced || along <= 0 || along >= 1) return;
    into.pulses.push({ from, to, along, text, ...(path ? { path } : {}) });
  };
  const say = (at: string | undefined, text: string, tone: Chip["tone"]) => {
    if (!at || chip.opacity * weight <= 0) return;
    into.chips.push({ at, text, tone, scale: chip.scale, opacity: chip.opacity * weight });
  };
  switch (action.verb) {
    case "explore":
      pulse(t[0], t[1], "+1");
      if (d.fresh) say(t[1], `d = ${fmt(d.distance)}, queued`, "change");
      else say(t[1], "seen already ✗", "fail");
      return;
    case "dequeue":
      say(t[0], `next out, d = ${fmt(d.distance)}`, "ok");
      return;
    case "visit":
      say(t[0], `visit #${fmt(d.order)}`, "change");
      return;
    case "descend":
      pulse(t[0], t[1], "deeper");
      say(t[1], "unvisited", "change");
      return;
    case "back":
      pulse(t[0], t[1], "return");
      return;
    case "return":
      say(t[0], "done, return", "ok");
      return;
    case "take":
      say(t[0], `#${fmt(d.position)} in order`, "change");
      return;
    case "remove-edge":
      pulse(t[0], t[1], "−1");
      say(
        t[1],
        d.ready ? "in-degree 0 ✓" : `in-degree ${fmt(d.indegree)}`,
        d.ready ? "ok" : "change",
      );
      return;
    case "find": {
      const path = t;
      pulse(path[0], path.at(-1), "find", path.length > 1 ? path : undefined);
      say(path.at(-1), `root ${fmt(d.root)}`, "ok");
      return;
    }
    case "compress":
      for (const m of t) say(m, `→ ${fmt(d.root)}`, "change");
      return;
    case "union":
      if (d.joined) say(t[0], `→ root ${fmt(d.ra)}`, "change");
      else say(t[0], "same set ✗", "fail");
      return;
    default:
      return;
  }
}

export function sceneMarks(input: SceneMarkInput): SceneMarks {
  const { current, next, t, physics, reducedMotion: reduced } = input;
  const marks: SceneMarks = { pulses: [], chips: [], arcs: [] };
  const moving = next !== undefined && t > 0 && t < 1;
  // Leaving the step fades its marks even when the next step has no action of its own.
  const going = t > 0;
  const outgoing = !going ? 0 : reduced ? snap(t) : phase(t, 0, 0.3);
  const incoming = !going ? 0 : reduced ? snap(t) : t;
  marksOf(current, 1, 1 - outgoing, physics, reduced, marks, false);
  marksOf(next, incoming, incoming > 0 ? 1 : 0, physics, reduced, marks, moving);
  return marks;
}
