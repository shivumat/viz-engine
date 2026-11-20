"use client";

/**
 * The home page's one authored moment: a small bench running quick sort on a loop. The first
 * step is rendered on the server, so the picture is there without JavaScript; playback only
 * starts when motion is allowed and the bench is on screen, and the reader can pause it.
 */
import type { ArrayState } from "@shivumat/viz-algorithms";
import type { Trace } from "@shivumat/viz-core";
import { BarsView, usePlayer, usePrefersReducedMotion } from "@shivumat/viz-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

const LOOP_PAUSE_MS = 2200;

export function HeroBench({ trace, href }: { trace: Trace<ArrayState>; href: string }) {
  const [state, player] = usePlayer(trace.steps.length, { stepMs: 520 });
  const reducedMotion = usePrefersReducedMotion();
  const [stopped, setStopped] = useState(false);
  const [visible, setVisible] = useState(false);
  const ref = useRef<HTMLElement>(null);
  const running = !stopped && !reducedMotion && visible;

  // Only run while on screen.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setVisible(Boolean(entry?.isIntersecting)));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (running) player.play();
    else player.pause();
  }, [running, player]);

  // Loop: rest on the sorted result, then start again.
  const atEnd = state.index === trace.steps.length - 1 && state.mode !== "playing";
  useEffect(() => {
    if (!running || !atEnd) return;
    const timer = window.setTimeout(() => {
      player.seek(0);
      player.play();
    }, LOOP_PAUSE_MS);
    return () => window.clearTimeout(timer);
  }, [running, atEnd, player]);

  const step = trace.steps[state.index];
  const following = state.progress > 0 ? trace.steps[state.index + 1] : undefined;
  if (!step) return null;

  return (
    <figure
      ref={ref}
      className="vz-bench vz-hero-bench"
      data-mood="lab"
      aria-label="Quick sort, running"
    >
      <div className="vz-hero-bench-head">
        <p className="vz-hero-bench-title">{trace.algorithm.title}</p>
        {reducedMotion ? null : (
          <button
            type="button"
            className="vz-hero-bench-toggle"
            aria-pressed={stopped}
            onClick={() => setStopped((s) => !s)}
          >
            {stopped ? "Play" : "Pause"}
          </button>
        )}
      </div>
      <p className="vz-hero-bench-narration">{step.narration}</p>
      <BarsView
        values={step.state.array}
        highlights={step.highlights}
        next={
          following
            ? {
                values: following.state.array,
                highlights: following.highlights,
                t: state.progress,
                inPlay: following.state.window,
              }
            : undefined
        }
        inPlay={step.state.window}
        reducedMotion={reducedMotion}
      />
      <figcaption className="vz-hero-bench-foot">
        <span className="vz-hero-bench-count">
          step {state.index + 1} of {trace.steps.length}
        </span>
        <Link href={href} className="vz-hero-bench-link">
          Step through it yourself
        </Link>
      </figcaption>
    </figure>
  );
}
