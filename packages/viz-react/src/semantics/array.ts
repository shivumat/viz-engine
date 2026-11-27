/**
 * The array family's semantics (D47): which marks each step's action draws, and how they move.
 * Verbs come from the generators (`Step.action`); motion comes from `@shivumat/tokens/choreo`.
 * Tokens never see these names: this file is where "compare" becomes "lift both, tip a beam".
 *
 * Pure: the marks are a function of (values, actions, t), like the frames. A step's own action
 * is drawn finished while the step is shown; during the transition to the next step the current
 * marks fade out and the next action's marks come in, so the last frame of a transition is
 * exactly the next step at rest (tested over every step pair of the six sorts).
 */
import type { StepAction } from "@shivumat/viz-core";
import { exchange, lift, phase, snap, stamp, tip, type Physics } from "@shivumat/tokens/choreo";

export interface MarkInput {
  /** The shown step's values. */
  values: readonly number[];
  /** The next step's values (the same as `values` at rest). */
  toValues: readonly number[];
  /** What the algorithm did to reach the shown step. */
  current: StepAction | undefined;
  /** What it does to reach the next step; undefined at rest. */
  next: StepAction | undefined;
  /** Progress of the transition, 0 to 1. */
  t: number;
  physics: Physics;
  reducedMotion: boolean;
}

/** A balance over a compared pair (or a chip over one value compared with a held key). */
export interface Beam {
  a: number;
  /** The second slot; equal to `a` when one value was compared with a held value. */
  b: number;
  /** Degrees; negative tips the left end down (the larger value is on the left). */
  angle: number;
  opacity: number;
  /** "5 > 1" */
  text: string;
  chipScale: number;
  chipOpacity: number;
}

export interface ArrayMarks {
  /** Extra vertical offset in px (negative is up), by slot of the shown step. */
  lift: Record<number, number>;
  beams: Beam[];
  /** A swap in flight: slot offsets (dx in slots, dy in px) for the two bodies. */
  exchange?: {
    a: number;
    b: number;
    dxA: number;
    dyA: number;
    dxB: number;
    dyB: number;
    squash: number;
  };
}

const slotOf = (target: string | undefined): number | undefined => {
  const m = /^array\[(\d+)\]$/.exec(target ?? "");
  return m ? Number(m[1]) : undefined;
};

const BEAM_DEG = 11;

/** The marks one action draws at local progress `p` (1 = finished), scaled by `weight`. */
function marksOf(
  action: StepAction | undefined,
  values: readonly number[],
  p: number,
  weight: number,
  physics: Physics,
  reduced: boolean,
  into: ArrayMarks,
) {
  if (!action || weight <= 0) return;
  const slots = action.targets.map(slotOf).filter((s): s is number => s !== undefined);
  const addLift = (slot: number, dy: number) => {
    if (reduced || dy === 0) return;
    into.lift[slot] = (into.lift[slot] ?? 0) + dy * weight;
  };
  switch (action.verb) {
    case "compare": {
      const a = slots[0];
      if (a === undefined) return;
      const b = slots[1] ?? a;
      for (const s of new Set([a, b])) addLift(s, lift(p, physics.lift, physics));
      const d = action.detail ?? {};
      const left = typeof d.left === "number" ? d.left : (values[a] ?? 0);
      const right = typeof d.right === "number" ? d.right : (values[b] ?? 0);
      const relation = typeof d.relation === "string" ? d.relation : left > right ? ">" : "≤";
      const sign = left > right ? -1 : 1;
      const local = reduced ? 1 : p;
      const chip = stamp(reduced ? 1 : phase(local, 0.55, 1), physics);
      const opacity = (reduced ? 1 : phase(local, 0, 0.25)) * weight;
      if (opacity <= 0) return;
      into.beams.push({
        a,
        b,
        angle: a === b ? 0 : tip(reduced ? 1 : phase(local, 0.35, 1), sign, BEAM_DEG, physics),
        opacity,
        text: `${left} ${relation} ${right}`,
        chipScale: chip.scale,
        chipOpacity: chip.opacity * weight,
      });
      return;
    }
    case "pick": {
      const [a] = slots;
      if (a !== undefined) addLift(a, lift(p, physics.lift, physics));
      return;
    }
    default:
      return;
  }
}

export function arrayMarks(input: MarkInput): ArrayMarks {
  const { values, toValues, current, next, t, physics, reducedMotion: reduced } = input;
  const marks: ArrayMarks = { lift: {}, beams: [] };
  // Leaving the step fades its marks even when the next step has no action of its own.
  const moving = t > 0;
  // Reduced motion: no in-between; the next step's marks replace the current ones half way.
  const outgoing = !moving ? 0 : reduced ? snap(t) : phase(t, 0, 0.3);
  const incoming = !moving ? 0 : reduced ? snap(t) : t;

  marksOf(current, values, 1, 1 - outgoing, physics, reduced, marks);
  marksOf(next, toValues, incoming, incoming > 0 ? 1 : 0, physics, reduced, marks);

  // A swap in flight: the larger value travels over the top, the smaller underneath.
  if (next?.verb === "swap" && moving && t < 1 && !reduced) {
    const [i, j] = next.targets.map(slotOf);
    if (i !== undefined && j !== undefined && i !== j) {
      const [a, b] = (values[i] ?? 0) >= (values[j] ?? 0) ? [i, j] : [j, i];
      const ex = exchange(t, b - a, physics);
      marks.exchange = {
        a,
        b,
        dxA: ex.a.dx,
        dyA: ex.a.dy,
        dxB: ex.b.dx,
        dyB: ex.b.dy,
        squash: ex.squash,
      };
    }
  }
  // Tidy: no zero lifts, so "nothing moves" compares equal however it was reached.
  marks.lift = Object.fromEntries(Object.entries(marks.lift).filter(([, dy]) => dy !== 0));
  return marks;
}
