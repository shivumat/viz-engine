/**
 * Call-stack cards (D47 phase 3c): backtracking drawn as the stack it runs on. Each live call is a
 * card naming the call and what it is doing ("place(3)", "col 2 attacked"); the newest is on top.
 * - A call that returns lifts off the stack and fades; a new call drops onto it.
 * - What a frame is doing switches half way through the transition.
 * Frames come from each step's action (`detail.stack`, bottom first, keyed per call), so the cards
 * are exactly the recursion at that step. The end of a transition is the next step at rest.
 */
import type { StepAction } from "@shivumat/viz-core";
import { ease, phase, snap, type Physics } from "@shivumat/tokens/choreo";

export interface StackFrame {
  key: string;
  name: string;
  doing: string;
}

export interface StackCard {
  key: string;
  depth: number;
  name: string;
  doing: string;
  top: boolean;
  /** Vertical offset in card steps: negative is up (lifting off, or not yet landed). */
  dy: number;
  opacity: number;
}

export interface StackInput {
  action: StepAction | undefined;
  next?: { action: StepAction | undefined; t: number } | undefined;
  physics: Physics;
  reducedMotion: boolean;
}

/** The frames a step ran under, or undefined when the step carries no stack. */
export function framesOf(action: StepAction | undefined): StackFrame[] | undefined {
  const s = action?.detail?.stack;
  if (!Array.isArray(s)) return undefined;
  return s.map((f) => {
    const o = (f ?? {}) as Record<string, unknown>;
    return { key: String(o.key ?? ""), name: String(o.name ?? ""), doing: String(o.doing ?? "") };
  });
}

/** True when a run shows a call stack. */
export const isStackRun = (actions: readonly (StepAction | undefined)[]) =>
  actions.some((a) => framesOf(a) !== undefined);

const LIFT = 0.8;

export function stackCards(input: StackInput): StackCard[] {
  const { action, next, reducedMotion: reduced } = input;
  const now = framesOf(action) ?? [];
  const t = next ? next.t : 0;
  if (!next || t <= 0) {
    return now.map((f, depth) => ({
      key: f.key,
      depth,
      name: f.name,
      doing: f.doing,
      top: depth === now.length - 1,
      dy: 0,
      opacity: 1,
    }));
  }
  const after = framesOf(next.action) ?? [];
  const late = reduced ? snap(t) === 1 : t >= 0.5;
  const leaving = reduced ? snap(t) : phase(t, 0, 0.5);
  const landing = reduced ? snap(t) : ease(phase(t, 0.3, 0.9));
  const arriving = reduced ? snap(t) : phase(t, 0.3, 0.6);
  const kept = new Map(after.map((f, d) => [f.key, d]));
  const was = new Set(now.map((f) => f.key));
  const topKey = (late ? after : now).at(-1)?.key;

  const cards: StackCard[] = [];
  now.forEach((f, depth) => {
    const d = kept.get(f.key);
    if (d === undefined) {
      // Returned: lifts off and fades.
      if (leaving < 1)
        cards.push({
          key: f.key,
          depth,
          name: f.name,
          doing: f.doing,
          top: f.key === topKey,
          dy: 0 - LIFT * leaving,
          opacity: 1 - leaving,
        });
      return;
    }
    const to = after[d] as StackFrame;
    cards.push({
      key: f.key,
      depth: d,
      name: to.name,
      doing: late ? to.doing : f.doing,
      top: f.key === topKey,
      dy: 0,
      opacity: 1,
    });
  });
  after.forEach((f, depth) => {
    if (was.has(f.key)) return;
    // Called: drops onto the stack.
    if (arriving > 0)
      cards.push({
        key: f.key,
        depth,
        name: f.name,
        doing: f.doing,
        top: f.key === topKey,
        dy: 0 - LIFT * (1 - landing), // 0 - x keeps a landed card at +0, not -0
        opacity: arriving,
      });
  });
  return cards.sort((a, b) => a.depth - b.depth || a.key.localeCompare(b.key));
}
