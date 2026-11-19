/**
 * Reversible tween engine for array states.
 *
 * `arrayFrame(from, to, t)` describes the picture at progress t ∈ [0, 1] between two
 * steps. It is a pure function of its arguments: the frame at t is the same whether t was
 * reached playing forward or scrubbing back, which is what makes scrubbing exact.
 *
 * - Values present in both steps are matched (k-th occurrence to k-th occurrence), and
 *   slide from their old slot to their new one along an arc: rightward moves arc up,
 *   leftward moves arc down, so two swapping values pass each other instead of colliding.
 * - Values only in `from` fade out in place; values only in `to` fade in (overwrites in
 *   insertion and merge sort).
 * - Reduced motion: no in-between frames; the picture switches at t = 0.5.
 *
 * Design note: docs/notes/player.md.
 */

export interface FrameItem {
  /** Stable for the duration of one transition. */
  key: string;
  value: number;
  /** Horizontal position in slots (0 = first slot); fractional while moving. */
  x: number;
  /** Arc offset in [-1, 1]: negative is up. 0 when not moving. */
  lift: number;
  opacity: number;
  /** The slot this item is leaving (null if it is arriving). */
  fromIndex: number | null;
  /** The slot this item is going to (null if it is leaving). */
  toIndex: number | null;
}

export interface ArrayFrame {
  items: FrameItem[];
  /** Eased progress actually drawn (0 or 1 under reduced motion). */
  t: number;
  /** Whose highlights to draw: the step being left, or the one arriving. */
  showing: "from" | "to";
}

export interface FrameOptions {
  reducedMotion?: boolean;
}

/** Ease in-out cubic: gentle start and end, so values settle into place. */
export function ease(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

/**
 * Pairs the k-th occurrence of each value in `from` with its k-th occurrence in `to`.
 * Stable matching tells the truth about shifts: when [4, 4] moves one slot right, each 4
 * moves one slot, instead of one staying and the other jumping over it.
 */
function match(from: readonly number[], to: readonly number[]): Map<number, number> {
  const pairs = new Map<number, number>(); // toIndex → fromIndex
  const waiting = new Map<number, number[]>();
  from.forEach((v, i) => {
    const list = waiting.get(v);
    if (list) list.push(i);
    else waiting.set(v, [i]);
  });
  to.forEach((v, j) => {
    const i = waiting.get(v)?.shift();
    if (i !== undefined) pairs.set(j, i);
  });
  return pairs;
}

export function arrayFrame(
  from: readonly number[],
  to: readonly number[],
  t: number,
  options: FrameOptions = {},
): ArrayFrame {
  const clamped = Math.min(1, Math.max(0, t));
  const e = options.reducedMotion ? (clamped < 0.5 ? 0 : 1) : ease(clamped);
  const pairs = match(from, to);
  const matchedFrom = new Set(pairs.values());
  const items: FrameItem[] = [];

  to.forEach((value, j) => {
    const i = pairs.get(j);
    if (i === undefined) {
      items.push({ key: `in:${j}`, value, x: j, lift: 0, opacity: e, fromIndex: null, toIndex: j });
      return;
    }
    const moving = i !== j;
    items.push({
      key: `from:${i}`,
      value,
      x: i + (j - i) * e,
      // Exactly 0 at the ends: sin(π) is 1.2e-16, not 0.
      lift: moving && e > 0 && e < 1 ? -Math.sign(j - i) * Math.sin(Math.PI * e) : 0,
      opacity: 1,
      fromIndex: i,
      toIndex: j,
    });
  });
  from.forEach((value, i) => {
    if (matchedFrom.has(i)) return;
    items.push({
      key: `from:${i}`,
      value,
      x: i,
      lift: 0,
      opacity: 1 - e,
      fromIndex: i,
      toIndex: null,
    });
  });

  // Normalise -0 so frames compare equal however they were reached.
  for (const item of items) item.lift = item.lift === 0 ? 0 : item.lift;
  return { items, t: e, showing: clamped < 0.5 ? "from" : "to" };
}
