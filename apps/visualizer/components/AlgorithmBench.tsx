"use client";

/**
 * Owns the input for one algorithm page. The page is prerendered with the default input;
 * a ?values=…&target=… link (or the Input panel) records a new trace in the browser with
 * the viz-core recorder and remounts the bench on it.
 */
import type { ArrayState } from "@shivumat/viz-algorithms";
import type { Trace } from "@shivumat/viz-core";
import { useEffect, useId, useMemo, useState, type FormEvent } from "react";
import { findDef, LIMITS, parseInput, randomInput, type UserInput } from "../lib/catalog";
import { Visualizer } from "./Visualizer";

const show = (input: UserInput) => input.values.join(", ");
const sameInput = (a: UserInput, b: UserInput) =>
  a.target === b.target &&
  a.values.length === b.values.length &&
  a.values.every((v, i) => v === b.values[i]);

export function AlgorithmBench({
  topic,
  id,
  initialTrace,
}: {
  topic: string;
  id: string;
  initialTrace: Trace<ArrayState>;
}) {
  const def = findDef(topic, id);
  const defaults = def?.defaults ?? { values: [] };
  const [input, setInput] = useState<UserInput>(defaults);
  const [open, setOpen] = useState(false);
  const [valuesText, setValuesText] = useState(show(defaults));
  const [targetText, setTargetText] = useState(String(defaults.target ?? ""));
  const [error, setError] = useState<{ field: "values" | "target"; message: string } | undefined>();
  const [note, setNote] = useState<string | undefined>();
  const panelId = useId();
  const errorId = useId();
  const noteId = useId();

  // A shared link carries its input: apply it once on load.
  useEffect(() => {
    if (!def) return;
    const params = new URLSearchParams(window.location.search);
    const values = params.get("values");
    if (!values) return;
    const parsed = parseInput(def.kind, values, params.get("target") ?? "");
    if (parsed.ok) {
      setInput(parsed.input);
      setValuesText(show(parsed.input));
      setTargetText(String(parsed.input.target ?? ""));
    }
  }, [def]);

  const custom = def ? !sameInput(input, def.defaults) : false;
  const trace = useMemo(
    () => (def && custom ? def.record(input) : initialTrace),
    [def, custom, input, initialTrace],
  );
  const bounds = useMemo(() => def?.bounds(input) ?? {}, [def, input]);
  if (!def) return null;
  const needsTarget = def.kind !== "sort";

  function apply(next: UserInput, message?: string) {
    setInput(next);
    setValuesText(show(next));
    setTargetText(String(next.target ?? ""));
    setError(undefined);
    setNote(message);
    const url = new URL(window.location.href);
    url.searchParams.delete("step");
    if (def && sameInput(next, def.defaults)) {
      url.searchParams.delete("values");
      url.searchParams.delete("target");
    } else {
      url.searchParams.set("values", next.values.join(","));
      if (next.target !== undefined) url.searchParams.set("target", String(next.target));
      else url.searchParams.delete("target");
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
            <span className="vz-input-label">Input</span>
            <span className="vz-input-values">{show(input)}</span>
            {needsTarget ? <span className="vz-input-target">target {input.target}</span> : null}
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
              <span>Values</span>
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
              <span className="vz-field-hint">
                {LIMITS.minValues}–{LIMITS.maxValues} whole numbers from {LIMITS.min} to{" "}
                {LIMITS.max}, separated by commas{needsTarget ? "; sorted for you if needed" : ""}.
              </span>
            </label>
            {needsTarget ? (
              <label className="vz-field vz-field-narrow">
                <span>{def.kind === "pair" ? "Target sum" : "Target"}</span>
                <input
                  type="text"
                  inputMode="numeric"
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
              <p id={noteId} className="vz-input-note" role="status">
                {note}
              </p>
            ) : null}
          </form>
        ) : null}
      </section>
      <Visualizer
        key={`${input.values.join(",")}|${input.target ?? ""}`}
        trace={trace}
        bounds={bounds}
      />
    </>
  );
}
