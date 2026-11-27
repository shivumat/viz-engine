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
