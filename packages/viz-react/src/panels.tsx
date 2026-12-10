import type { AlgorithmMeta, Step } from "@shivumat/viz-core";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { changedVars, formatValue } from "./describe.js";

type HeadingLevel = "h2" | "h3" | "h4";

function Panel({
  title,
  as: Heading = "h2",
  className,
  children,
}: {
  title: string;
  as?: HeadingLevel | undefined;
  className?: string;
  children: ReactNode;
}) {
  const headingId = useId();
  return (
    <section className={`vr-panel ${className ?? ""}`} aria-labelledby={headingId}>
      <Heading id={headingId} className="vr-panel-title">
        {title}
      </Heading>
      {children}
    </section>
  );
}

export interface CodePanelProps {
  code: AlgorithmMeta["code"];
  /** 1-based line the current step executes; null for setup and summary steps. */
  line: number | null;
  headingLevel?: HeadingLevel;
}

/** The algorithm's code with the current line tinted and barred, and announced as the current line. */
/** The parts of an element `revealInBox` reads and writes, so it can be tested without a DOM. */
interface ScrollBox {
  scrollTop: number;
  clientHeight: number;
  scrollHeight: number;
  getBoundingClientRect(): { top: number; bottom: number };
}

/**
 * Scrolls `box` (and only `box`) so `target` is inside it. `scrollIntoView` would also scroll
 * every ancestor, the window included: on a phone, where the code panel sits below the stage,
 * that pulled the page down to the panel on load and on every step.
 */
export function revealInBox(
  box: ScrollBox,
  target: { getBoundingClientRect(): { top: number; bottom: number } },
): void {
  if (box.scrollHeight <= box.clientHeight) return;
  const b = box.getBoundingClientRect();
  const t = target.getBoundingClientRect();
  if (t.top < b.top) box.scrollTop -= b.top - t.top;
  else if (t.bottom > b.bottom) box.scrollTop += t.bottom - b.bottom;
}

export function CodePanel({ code, line, headingLevel }: CodePanelProps) {
  const boxRef = useRef<HTMLPreElement>(null);
  const currentRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    // Keep the current line in view inside the panel, never by scrolling the page.
    if (boxRef.current && currentRef.current) revealInBox(boxRef.current, currentRef.current);
  }, [line]);
  const status = line === null ? "Not on a line" : `Line ${line} of ${code.lines.length}`;
  return (
    <Panel title="Code" as={headingLevel} className="vr-code-panel">
      <p className="vr-panel-meta" aria-live="polite">
        {status}
      </p>
      <pre
        ref={boxRef}
        className="vr-code"
        tabIndex={0}
        aria-label={`Code, ${status.toLowerCase()}`}
      >
        <code>
          {code.lines.map((text, i) => {
            const current = i + 1 === line;
            return (
              <span
                key={i}
                ref={current ? currentRef : undefined}
                className="vr-code-line"
                data-current={current || undefined}
                aria-current={current ? "step" : undefined}
              >
                <span className="vr-code-number" aria-hidden="true">
                  {i + 1}
                </span>
                <span className="vr-code-text">{text || " "}</span>
              </span>
            );
          })}
        </code>
      </pre>
    </Panel>
  );
}

export interface VariablesPanelProps {
  step: Pick<Step, "vars">;
  /** The step before, so changed values can be marked. */
  previous?: Pick<Step, "vars"> | undefined;
  headingLevel?: HeadingLevel;
}

/** Variables in scope; a value that changed this step carries the change encoding and its old value. */
export function VariablesPanel({ step, previous, headingLevel }: VariablesPanelProps) {
  const names = Object.keys(step.vars);
  const changed = changedVars(step, previous);
  return (
    <Panel title="Variables" as={headingLevel} className="vr-vars-panel">
      {names.length === 0 ? (
        <p className="vr-empty">No variables yet.</p>
      ) : (
        <dl className="vr-pairs">
          {names.map((name) => {
            const value = step.vars[name] ?? null;
            const isChanged = changed.has(name);
            const before = previous?.vars[name];
            return (
              <div key={name} className="vr-pair" data-changed={isChanged || undefined}>
                <dt>{name}</dt>
                <dd>
                  <span className="vr-value" data-change={isChanged || undefined}>
                    {formatValue(value)}
                  </span>
                  {isChanged ? (
                    <span className="vr-was">
                      {previous && name in previous.vars ? `was ${formatValue(before)}` : "new"}
                    </span>
                  ) : null}
                </dd>
              </div>
            );
          })}
        </dl>
      )}
    </Panel>
  );
}

export interface CostPanelProps {
  step: Pick<Step, "counters">;
  previous?: Pick<Step, "counters"> | undefined;
  headingLevel?: HeadingLevel;
}

/** Running cost counters, with this step's increase beside each one. */
export function CostPanel({ step, previous, headingLevel }: CostPanelProps) {
  const names = Object.keys(step.counters);
  return (
    <Panel title="Cost" as={headingLevel} className="vr-cost-panel">
      {names.length === 0 ? (
        <p className="vr-empty">Nothing counted yet.</p>
      ) : (
        <dl className="vr-pairs">
          {names.map((name) => {
            const value = step.counters[name] ?? 0;
            const delta = previous ? value - (previous.counters[name] ?? 0) : 0;
            return (
              <div key={name} className="vr-pair" data-changed={delta > 0 || undefined}>
                <dt>{name}</dt>
                <dd>
                  <span className="vr-value">{value}</span>
                  {delta > 0 ? (
                    <span className="vr-delta">
                      <span aria-hidden="true">+{delta}</span>
                      <span className="vr-sr-only">, up {delta} this step</span>
                    </span>
                  ) : null}
                </dd>
              </div>
            );
          })}
        </dl>
      )}
    </Panel>
  );
}

/** The step's sentence, announced politely whenever the step changes. */
export function Narration({ step }: { step: Pick<Step, "narration"> }) {
  return (
    <p className="vr-narration" aria-live="polite">
      {step.narration}
    </p>
  );
}
