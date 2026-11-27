"use client";

/**
 * Predict-lite (D46). While playing, the player pauses before a step that carries a question;
 * the reader picks an answer, sees whether it was right and why, then reveals the step.
 * Keyboard first: the first choice takes focus, Escape skips the question, and predictions can
 * be switched off for the whole bench with a toggle that is always visible.
 */
import type { Predict } from "@shivumat/viz-core";
import { useEffect, useId, useRef, useState } from "react";
import { vizEvent } from "../lib/analytics";

const KEY = "vz-predict";

/** Whether the reader wants questions. On by default; the choice is remembered per browser. */
export function usePredictPreference(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(true);
  useEffect(() => {
    try {
      if (window.localStorage.getItem(KEY) === "off") setOn(false);
    } catch {
      // Storage can be blocked; the default stands.
    }
  }, []);
  return [
    on,
    (next) => {
      setOn(next);
      try {
        window.localStorage.setItem(KEY, next ? "on" : "off");
      } catch {
        // Not remembered, still applied.
      }
    },
  ];
}

export function PredictToggle({
  on,
  onChange,
  algo,
}: {
  on: boolean;
  onChange: (on: boolean) => void;
  algo: string;
}) {
  return (
    <button
      type="button"
      className="vz-sound"
      aria-pressed={on}
      data-tk-lift
      onClick={() => {
        if (on) vizEvent("predict_skipped", { algo, scope: "all" });
        onChange(!on);
      }}
    >
      {on ? "Predictions on" : "Predictions off"}
    </button>
  );
}

export function PredictCard({
  predict,
  algo,
  step,
  onReveal,
}: {
  predict: Predict;
  algo: string;
  /** The 1-based step the answer reveals, for analytics. */
  step: number;
  onReveal: () => void;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  const titleId = useId();
  const firstRef = useRef<HTMLButtonElement>(null);
  const revealRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    firstRef.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (picked !== null) revealRef.current?.focus({ preventScroll: true });
  }, [picked]);

  const right = picked === predict.answer;
  return (
    <section
      className="vz-predict"
      aria-labelledby={titleId}
      onKeyDown={(e) => {
        // Arrows move between choices here instead of stepping the player (which would leave
        // the question). preventDefault tells the bench's global keys to stand down.
        const arrows: Record<string, number> = {
          ArrowRight: 1,
          ArrowDown: 1,
          ArrowLeft: -1,
          ArrowUp: -1,
        };
        const move = arrows[e.key];
        if (move !== undefined) {
          e.preventDefault();
          const choices = [
            ...e.currentTarget.querySelectorAll<HTMLButtonElement>(".vz-predict-choice"),
          ];
          const at = choices.indexOf(document.activeElement as HTMLButtonElement);
          const n = choices.length;
          choices[at === -1 ? 0 : (at + move + n) % n]?.focus();
          return;
        }
        if (e.key !== "Escape") return;
        e.preventDefault();
        if (picked === null) vizEvent("predict_skipped", { algo, scope: "one" });
        onReveal();
      }}
    >
      <h2 id={titleId} className="vz-predict-question">
        <span className="vz-predict-label">Predict</span> {predict.question}
      </h2>
      <div className="vz-predict-choices" role="group" aria-label="Choices">
        {predict.choices.map((choice, i) => (
          <button
            key={choice}
            ref={i === 0 ? firstRef : undefined}
            type="button"
            className="vz-predict-choice"
            data-state={
              picked === null
                ? undefined
                : i === predict.answer
                  ? "answer"
                  : i === picked
                    ? "wrong"
                    : "other"
            }
            aria-disabled={picked !== null || undefined}
            onClick={() => {
              if (picked !== null) return;
              setPicked(i);
              vizEvent("predict_answered", {
                algo,
                step,
                correct: i === predict.answer ? 1 : 0,
              });
            }}
          >
            {choice}
            {picked !== null && i === predict.answer ? (
              <span className="vz-predict-mark"> ✓</span>
            ) : null}
            {picked === i && !right ? <span className="vz-predict-mark"> ✗</span> : null}
          </button>
        ))}
      </div>
      <div className="vz-predict-after" aria-live="polite">
        {picked === null ? (
          <p className="vz-predict-hint">
            Pick one, or press <kbd>Esc</kbd> to skip.
          </p>
        ) : (
          <>
            <p className="vz-predict-verdict" data-right={right || undefined}>
              {right ? "Right." : `Not quite: ${predict.choices[predict.answer] ?? ""}.`}
              {predict.explanation ? ` ${predict.explanation}` : ""}
            </p>
            <button ref={revealRef} type="button" className="vz-predict-reveal" onClick={onReveal}>
              Show the step
            </button>
          </>
        )}
      </div>
      {picked === null ? (
        <button
          type="button"
          className="vz-predict-skip"
          onClick={() => {
            vizEvent("predict_skipped", { algo, scope: "one" });
            onReveal();
          }}
        >
          Skip this question
        </button>
      ) : null}
    </section>
  );
}
