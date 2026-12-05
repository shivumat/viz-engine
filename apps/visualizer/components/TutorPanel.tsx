"use client";

/**
 * Step Tutor (D9, D15): a two-sentence explanation of the current step, written ahead of time
 * for the preset input and published as static JSON. Closed by default; once opened it follows
 * the step. Nothing is fetched until the reader asks, so it adds no cost and no layout shift.
 */
import type { Trace } from "@shivumat/viz-core";
import { routeOf, vizEvent } from "../lib/analytics";
import { traceFingerprint, type TutorFile } from "@shivumat/viz-tutor";
import { useEffect, useId, useMemo, useState } from "react";

/** The published eval behind the panel's accuracy claim (D21). */
const EVAL_URL = "https://www.shivumat.me/evals/step-tutor";

type Load =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "missing" }
  | { kind: "error" }
  | { kind: "ready"; file: TutorFile };

const cache = new Map<string, Promise<TutorFile | null>>();

function load(topic: string, id: string): Promise<TutorFile | null> {
  const url = `/tutor/${topic}/${id}.json`;
  let p = cache.get(url);
  if (!p) {
    p = fetch(url).then((r) => {
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(String(r.status));
      return r.json() as Promise<TutorFile>;
    });
    cache.set(url, p);
    p.catch(() => cache.delete(url));
  }
  return p;
}

export interface TutorTarget {
  topic: string;
  id: string;
  /** True when the reader is running their own input, which has no precomputed answers. */
  custom: boolean;
}

export function TutorPanel({
  target,
  trace,
  index,
}: {
  target: TutorTarget;
  trace: Trace;
  index: number;
}) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<Load>({ kind: "idle" });
  const [attempt, setAttempt] = useState(0);
  const bodyId = useId();
  const fingerprint = useMemo(() => traceFingerprint(trace), [trace]);

  useEffect(() => {
    if (!open || target.custom) return;
    let live = true;
    setState({ kind: "loading" });
    load(target.topic, target.id).then(
      (file) => live && setState(file ? { kind: "ready", file } : { kind: "missing" }),
      () => live && setState({ kind: "error" }),
    );
    return () => {
      live = false;
    };
  }, [open, target.custom, target.topic, target.id, attempt]);

  let body: React.ReactNode;
  if (target.custom) {
    body = (
      <p className="vz-tutor-note">
        The tutor explains the preset input only. Use Reset in the input panel to read its
        explanations.
      </p>
    );
  } else if (state.kind === "loading" || state.kind === "idle") {
    body = <p className="vz-tutor-note">Loading explanations…</p>;
  } else if (state.kind === "missing") {
    body = (
      <p className="vz-tutor-note">Explanations for this algorithm haven’t been written yet.</p>
    );
  } else if (state.kind === "error") {
    body = (
      <p className="vz-tutor-note">
        Couldn’t load the explanations.{" "}
        <button type="button" className="vz-tutor-retry" onClick={() => setAttempt((a) => a + 1)}>
          Try again
        </button>
      </p>
    );
  } else if (state.file.fingerprint !== fingerprint) {
    body = (
      <p className="vz-tutor-note">
        The explanations were written for an earlier version of this algorithm and are being redone.
      </p>
    );
  } else {
    const text = state.file.explanations[index];
    body = (
      <>
        <p className="vz-tutor-answer">
          <span className="vz-tutor-step">Step {index + 1}</span>{" "}
          {text ??
            "No explanation for this step: the one written didn’t pass the check against the step’s data."}
        </p>
        <p className="vz-tutor-provenance">
          Written ahead of time for this input and checked against the step’s data. In 100
          hand-checked steps, one contradicted its step, and it has been withdrawn.{" "}
          <a href={EVAL_URL}>How this was measured</a>
        </p>
      </>
    );
  }

  return (
    <section className="vr-panel vz-tutor" aria-labelledby={`${bodyId}-title`}>
      <div className="vz-tutor-head">
        <h2 id={`${bodyId}-title`} className="vr-panel-title">
          Tutor
        </h2>
        <button
          type="button"
          className="vz-tutor-toggle"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => {
            if (!open) vizEvent("tutor_opened", { algo: routeOf(window.location.pathname) });
            setOpen((o) => !o);
          }}
        >
          {open ? "Hide" : "Explain this step"}
        </button>
      </div>
      <div id={bodyId} hidden={!open}>
        {open ? body : null}
      </div>
    </section>
  );
}
