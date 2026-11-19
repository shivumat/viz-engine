"use client";

/**
 * Owns the input for one algorithm page. The page is prerendered with the default input;
 * a ?values=…&target=… (or ?ops=…) link, or the Input panel, records a new trace in the
 * browser with the viz-core recorder and remounts the bench on it.
 */
import type { Trace } from "@shivumat/viz-core";
import { useEffect, useId, useMemo, useState, type FormEvent } from "react";
import {
  fieldSpec,
  findDef,
  parseInput,
  randomInput,
  TARGET_KINDS,
  type StageState,
  type UserInput,
} from "../lib/catalog";
import { Visualizer } from "./Visualizer";

const items = (input: UserInput) => input.ops ?? input.values.map(String);
const show = (input: UserInput) => items(input).join(", ").replace(", |, ", " | ");
/** The second field as text: one number, or "p, q" for a pair of keys. */
const targetOf = (input: UserInput) =>
  input.start ??
  (input.target2 !== undefined ? `${input.target}, ${input.target2}` : String(input.target ?? ""));
const keyOf = (input: UserInput) => `${items(input).join(",")}|${targetOf(input)}`;
const sameInput = (a: UserInput, b: UserInput) => keyOf(a) === keyOf(b);

export function AlgorithmBench({
  topic,
  id,
  initialTrace,
}: {
  topic: string;
  id: string;
  initialTrace: Trace<StageState>;
}) {
  const def = findDef(topic, id);
  const defaults = def?.defaults ?? { values: [] };
  const [input, setInput] = useState<UserInput>(defaults);
  const [open, setOpen] = useState(false);
  const [valuesText, setValuesText] = useState(show(defaults));
  const [targetText, setTargetText] = useState(targetOf(defaults));
  const [error, setError] = useState<{ field: "values" | "target"; message: string } | undefined>();
  const [note, setNote] = useState<string | undefined>();
  const panelId = useId();
  const errorId = useId();

  // A shared link carries its input: apply it once on load.
  useEffect(() => {
    if (!def) return;
    const params = new URLSearchParams(window.location.search);
    const text = params.get("values") ?? params.get("ops");
    if (!text) return;
    const parsed = parseInput(def.kind, text, params.get("target") ?? "");
    if (parsed.ok) {
      setInput(parsed.input);
      setValuesText(show(parsed.input));
      setTargetText(targetOf(parsed.input));
    }
  }, [def]);

  const custom = def ? !sameInput(input, def.defaults) : false;
  const trace = useMemo(
    () => (def && custom ? def.record(input) : initialTrace),
    [def, custom, input, initialTrace],
  );
  const bounds = useMemo(() => def?.bounds(input) ?? {}, [def, input]);
  if (!def) return null;

  const spec = fieldSpec(def.kind);
  const needsTarget = TARGET_KINDS.includes(def.kind);
  const valuesLabel = spec.values;
  const targetLabel = spec.target ?? "Target";
  const valuesHint = spec.hint;

  function apply(next: UserInput, message?: string) {
    setInput(next);
    setValuesText(show(next));
    setTargetText(targetOf(next));
    setError(undefined);
    setNote(message);
    const url = new URL(window.location.href);
    for (const k of ["step", "values", "ops", "target"]) url.searchParams.delete(k);
    if (def && !sameInput(next, def.defaults)) {
      url.searchParams.set(next.ops ? "ops" : "values", items(next).join(","));
      if (next.target !== undefined || next.start !== undefined)
        url.searchParams.set("target", targetOf(next).replace(/\s/g, ""));
    }
    window.history.replaceState(null, "", url);
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!def) return;
    const parsed = parseInput(def.kind, valuesText, targetText);
    if (!parsed.ok) {
      setError({ field: parsed.field, message: parsed.error });
      setNote(undefined);
      return;
    }
    apply(parsed.input, parsed.note);
  }

  return (
    <>
      <section className="vz-input" aria-label="Input">
        <div className="vz-input-summary">
          <p className="vz-input-current">
            <span className="vz-input-label">{spec.values}</span>
            <span className="vz-input-values">{show(input)}</span>
            {needsTarget ? (
              <span className="vz-input-target">
                {spec.short ?? targetLabel.toLowerCase()} {targetOf(input)}
              </span>
            ) : null}
            {custom ? <span className="vz-input-badge">yours</span> : null}
          </p>
          <button
            type="button"
            className="vz-button"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen((o) => !o)}
          >
            {open ? "Close" : "Try your own"}
          </button>
        </div>
        {open ? (
          <form id={panelId} className="vz-input-form" onSubmit={onSubmit} noValidate>
            <label className="vz-field">
              <span>{valuesLabel}</span>
              <input
                type="text"
                inputMode="text"
                autoComplete="off"
                spellCheck={false}
                value={valuesText}
                onChange={(e) => setValuesText(e.target.value)}
                aria-invalid={error?.field === "values" || undefined}
                aria-describedby={error?.field === "values" ? errorId : undefined}
              />
              <span className="vz-field-hint">{valuesHint}</span>
            </label>
            {needsTarget ? (
              <label className="vz-field vz-field-narrow">
                <span>{targetLabel}</span>
                <input
                  type="text"
                  inputMode={def.kind === "graph" || def.kind === "wgraph" ? "text" : "numeric"}
                  autoComplete="off"
                  value={targetText}
                  onChange={(e) => setTargetText(e.target.value)}
                  aria-invalid={error?.field === "target" || undefined}
                  aria-describedby={error?.field === "target" ? errorId : undefined}
                />
              </label>
            ) : null}
            <div className="vz-input-actions">
              <button type="submit" className="vz-button vz-button-primary">
                Run it
              </button>
              <button
                type="button"
                className="vz-button"
                onClick={() => apply(randomInput(def.kind))}
              >
                Random
              </button>
              <button
                type="button"
                className="vz-button"
                onClick={() => apply(def.defaults)}
                disabled={!custom}
              >
                Reset
              </button>
            </div>
            {error ? (
              <p id={errorId} className="vz-input-error" role="alert">
                {error.message}
              </p>
            ) : null}
            {note ? (
              <p className="vz-input-note" role="status">
                {note}
              </p>
            ) : null}
          </form>
        ) : null}
      </section>
      <Visualizer key={keyOf(input)} trace={trace} bounds={bounds} tutor={{ topic, id, custom }} />
    </>
  );
}
