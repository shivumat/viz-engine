/**
 * Call-stack cards (D47 phase 3c): the live calls of a backtracking run as a fanned stack in 2.5D,
 * the first call at the back and the newest in front. Each card names the call and what it is
 * doing. A frame of the view is a pure function of the step and the transition progress.
 */
import type { StepAction } from "@shivumat/viz-core";
import { physicsFor, type Physics } from "@shivumat/tokens/choreo";
import { stackCards } from "./semantics/stack.js";

export interface StackViewProps {
  action: StepAction | undefined;
  next?: { action: StepAction | undefined; t: number } | undefined;
  /** The deepest the stack gets in the run, so the view never resizes mid-run. */
  maxDepth: number;
  physics?: Physics;
  reducedMotion?: boolean;
}

/** Pixels between cards, up the stack. */
const STEP = 26;
/** Pixels each deeper card shifts right, for depth. */
const SHIFT = 14;
const CARD = 44;

export function StackView({
  action,
  next,
  maxDepth,
  physics = physicsFor("notebook"),
  reducedMotion = false,
}: StackViewProps) {
  const cards = stackCards({ action, next, physics, reducedMotion });
  const slots = Math.max(1, maxDepth);
  const height = CARD + (slots - 1) * STEP;
  return (
    <section className="vr-stack" aria-label="Call stack">
      {/* Not a heading: it would break the page outline (h1, then h2 panels); the region is named. */}
      <p className="vr-stack-title" aria-hidden="true">
        Call stack
      </p>
      <ol className="vr-stack-cards" style={{ height }} reversed>
        {cards.length === 0 ? <li className="vr-stack-empty">empty</li> : null}
        {cards.map((c) => {
          const settled = c.dy === 0 && c.opacity === 1;
          return (
            <li
              key={c.key}
              className="vr-stack-card"
              data-top={c.top || undefined}
              aria-current={c.top ? "step" : undefined}
              aria-hidden={settled ? undefined : true}
              style={{
                top: (slots - 1 - c.depth) * STEP,
                zIndex: c.depth * 2 + (settled ? 0 : 1),
                opacity: c.opacity,
                transform: `translate(${c.depth * SHIFT}px, ${c.dy * STEP}px)`,
              }}
            >
              <span className="vr-stack-name">{c.name}</span>
              <span className="vr-sr-only">: </span>
              <span className="vr-stack-doing">{c.doing}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
