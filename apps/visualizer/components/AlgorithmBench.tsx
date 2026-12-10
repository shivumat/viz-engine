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
import { SHARE_LIMITS } from "../lib/share";
import { Visualizer } from "./Visualizer";

const items = (input: UserInput) => input.ops ?? input.values.map(String);
const show = (input: UserInput) => items(input).join(", ").replace(", |, ", " | ");
/** The second field as text: one number, or "p, q" for a pair of keys. */
const targetOf = (input: UserInput) =>
  input.start ??
  (input.target2 !== undefined ? `${input.target}, ${input.target2}` : String(input.target ?? ""));
const keyOf = (input: UserInput) => `${items(input).join(",")}|${targetOf(input)}`;
const sameInput = (a: UserInput, b: UserInput) => keyOf(a) === keyOf(b);
/** The query keys a link may carry for the bench. */
const LINK_KEYS = ["step", "values", "ops", "target"] as const;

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
  /** Why a link's input or step wasn't used, shown above the bench until the input changes. */
  const [linkIssue, setLinkIssue] = useState<string | undefined>();
  // Bumped when a link's input is turned down, so the bench remounts on step 1 of the default
  // run (it may already have opened on the link's step before the link was checked). A step the
  // run doesn't have needs no remount: the Visualizer never seeks to one.
  const [restart, setRestart] = useState(0);
  const panelId = useId();
  const errorId = useId();

  // A shared link carries its input: apply it once on load. A link that can't be used (over the
  // 2 KB share limit, input that doesn't parse, a step the run doesn't have) says so and drops the
  // bad keys from the address bar, so copying it again doesn't pass the problem on.
  useEffect(() => {
    if (!def) return;
    const url = new URL(window.location.href);
    const drop = (keys: readonly string[]) => {
      for (const k of keys) url.searchParams.delete(k);
      window.history.replaceState(null, "", url);
    };
    // The input is turned down: start the default run again from step 1.
    const restartDefault = () => {
      drop(LINK_KEYS);
      setRestart((n) => n + 1);
    };
    const raw = url.search.slice(1);
    if (!raw) return;
    if (new TextEncoder().encode(raw).length > SHARE_LIMITS.maxQueryBytes) {
      restartDefault();
      setLinkIssue(
        "This link is longer than 2 KB, more than any run needs, so it was ignored. You're seeing the default run.",
      );
      return;
    }
    let next = def.defaults;
    const text = url.searchParams.get("values") ?? url.searchParams.get("ops");
    if (text) {
      const parsed = parseInput(def.kind, text, url.searchParams.get("target") ?? "");
      if (!parsed.ok) {
        restartDefault();
        setLinkIssue(
          `This link's input couldn't be used, so you're seeing the default run. ${parsed.error}`,
        );
        return;
      }
      next = parsed.input;
      setInput(next);
      setValuesText(show(next));
      setTargetText(targetOf(next));
    }
    const stepText = url.searchParams.get("step");
    if (stepText !== null) {
      const step = Number(stepText);
      const steps = (sameInput(next, def.defaults) ? initialTrace : def.record(next)).steps.length;
      if (!Number.isInteger(step) || step < 1 || step > steps) {
        drop(["step"]);
        setLinkIssue(
          `This link points at step ${stepText.slice(0, 12)}, but this run has steps 1 to ${steps}, so it starts at step 1.`,
        );
      }
    }
  }, [def, initialTrace]);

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
    setLinkIssue(undefined);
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
        {linkIssue ? (
          <p className="vz-input-note vz-link-issue" role="status">
            {linkIssue}
          </p>
        ) : null}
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
      <Visualizer
        key={`${keyOf(input)}#${restart}`}
        trace={trace}
        bounds={bounds}
        tutor={{ topic, id, custom }}
      />
    </>
  );
}
