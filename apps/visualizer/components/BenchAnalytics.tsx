"use client";

/**
 * Bench events for the activation ratio (lib/analytics.ts): play_or_step when the reader moves
 * forward, step_back_or_scrub when they go back or drag the strip. Each at most once per page
 * view, so a long session can't flood the counts. The step a shared link opens at doesn't count.
 * Also the "Copy link to this step" button (share_created).
 */
import type { PlayerState } from "@shivumat/viz-core";
import { useEffect, useRef, useState } from "react";
import { routeOf, vizEvent } from "../lib/analytics";
import { shareUrl } from "../lib/share";

export function useBenchAnalytics(state: Pick<PlayerState, "mode" | "index">, ready: boolean) {
  const prev = useRef<number | null>(null);
  const sent = useRef({ forward: false, back: false });

  useEffect(() => {
    if (!ready) return;
    const algo = routeOf(window.location.pathname);
    if (prev.current === null) {
      prev.current = state.index;
      return;
    }
    const went = state.index - prev.current;
    prev.current = state.index;
    if (!sent.current.back && (state.mode === "scrubbing" || went < 0)) {
      sent.current.back = true;
      vizEvent("step_back_or_scrub", { algo });
    }
    if (
      !sent.current.forward &&
      (state.mode === "playing" || (went > 0 && state.mode !== "scrubbing"))
    ) {
      sent.current.forward = true;
      vizEvent("play_or_step", { algo });
    }
  }, [ready, state.index, state.mode]);
}

/** Copies a share link to the current step: its preview shows this step (lib/share.ts). */
export function ShareStep({ index }: { index: number }) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  useEffect(() => {
    if (status === "idle") return;
    const t = setTimeout(() => setStatus("idle"), 2400);
    return () => clearTimeout(t);
  }, [status]);

  const copy = async () => {
    const url = new URL(window.location.href);
    if (index === 0) url.searchParams.delete("step");
    else url.searchParams.set("step", String(index + 1));
    try {
      // The share route (/s/…) gives link previews an image of this exact step.
      await navigator.clipboard.writeText(shareUrl(url));
      setStatus("copied");
      vizEvent("share_created", { algo: routeOf(url.pathname), step: index + 1 });
    } catch {
      setStatus("failed");
    }
  };

  return (
    <>
      <button type="button" className="vz-sound" data-tk-lift onClick={copy}>
        {status === "copied"
          ? "Link copied"
          : status === "failed"
            ? "Couldn't copy: use the address bar"
            : "Copy link to this step"}
      </button>
      <span className="vr-sr-only" role="status">
        {status === "copied"
          ? "Link to this step copied."
          : status === "failed"
            ? "Couldn't copy. The address bar has the link to this step."
            : ""}
      </span>
    </>
  );
}
