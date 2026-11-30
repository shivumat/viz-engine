"use client";

/**
 * The value surface (D47 phase 5) drawn in WebGL: each DP cell is a column as tall as its value,
 * so the shape of the answer is visible at a glance. The meaning (heights, roles, beams, the rule)
 * comes from viz-react's `valueSurface`; drawing lives in surface-draw.ts.
 *
 * - Off the main thread where the browser allows it (D48): the canvas is handed to a Web Worker
 *   as an OffscreenCanvas, so WebGL's synchronous calls never block the page. Without
 *   OffscreenCanvas it draws on the main thread, as before.
 * - three.js loads on first use, so only pages with a table pay for it.
 * - Numbers are HTML, placed where the renderer says, so they stay crisp.
 * - Frames are a pure function of the surface passed in: nothing animates here on its own, the
 *   player's time does (D37), and a frame is drawn only when the surface changes.
 * - Without WebGL, or until the first frame is drawn, the 2D table (`fallback`) is shown.
 */
import type { Surface } from "@shivumat/viz-react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  createRig,
  drawFrame,
  resolveTones,
  type FromWorker,
  type Label,
  type Rig,
  type Tones,
  type ToWorker,
} from "./surface-draw";

/**
 * The token colours as raw CSS values. Reading custom properties is cheap; turning them into
 * rgb() needs a canvas, which the worker (or, without one, the first frame) does once.
 */
const cssTones = (el: Element): Tones => {
  const css = getComputedStyle(el);
  const v = (name: string) => css.getPropertyValue(name).trim();
  return {
    empty: v("--tk-line"),
    filled: v("--tk-muted"),
    source: v("--tk-warning"),
    change: v("--tk-accent"),
    kept: v("--tk-critical"),
  };
};

/** Draws frames either in a worker (an OffscreenCanvas) or here (a canvas), behind one interface. */
interface Painter {
  draw(width: number, height: number, surface: Surface, tones: Tones): void;
  dispose(): void;
}

export function SurfaceView({
  surface,
  description,
  fallback,
}: {
  surface: Surface;
  /** What the surface shows, in words, for screen readers. */
  description: string;
  fallback: ReactNode;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const painterRef = useRef<Painter | null>(null);
  const tonesRef = useRef<Tones | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [labels, setLabels] = useState<Label[]>([]);
  // Ready means a frame is on screen, not just that the renderer exists.
  const [drawn, setDrawn] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    // No probe for WebGL here: creating a context just to test for one is expensive on the
    // main thread. The worker (or createRig below) finds out by trying, and the page falls back.
    if (!canvas) {
      setStatus("failed");
      return;
    }
    let cancelled = false;
    const shown = (next: Label[]) => {
      if (cancelled) return;
      setLabels(next);
      setDrawn(true);
    };

    // Start once the page has loaded and the browser is idle, so three.js never competes with
    // the page's own fonts and scripts on a slow connection. Until then the 2D table shows.
    const start = () => {
      if (cancelled) return;
      if (typeof canvas.transferControlToOffscreen === "function" && typeof Worker === "function") {
        const worker = new Worker(new URL("./surface.worker.ts", import.meta.url), {
          type: "module",
        });
        let seq = 0;
        let latest = 0;
        worker.onmessage = (event: MessageEvent<FromWorker>) => {
          const m = event.data;
          if (m.type === "ready") setStatus("ready");
          else if (m.type === "failed") setStatus("failed");
          // Labels for a frame that has since been replaced are dropped.
          else if (m.seq >= latest) shown(m.labels);
        };
        worker.onerror = () => setStatus("failed");
        const offscreen = canvas.transferControlToOffscreen();
        const init: ToWorker = {
          type: "init",
          canvas: offscreen,
          pixelRatio: window.devicePixelRatio,
        };
        worker.postMessage(init, [offscreen]);
        painterRef.current = {
          draw(width, height, s, tones) {
            latest = ++seq;
            const frame: ToWorker = {
              type: "frame",
              seq: latest,
              width,
              height,
              surface: s,
              tones,
            };
            worker.postMessage(frame);
          },
          dispose: () => worker.terminate(),
        };
        setStatus("ready");
      } else {
        let rig: Rig | undefined;
        let resolved: Tones | undefined;
        import("./surface-three")
          .then((three) => {
            if (cancelled) return;
            rig = createRig(three, canvas, window.devicePixelRatio); // throws without WebGL
            painterRef.current = {
              draw(width, height, s, raw) {
                resolved ??= resolveTones(
                  raw,
                  document.createElement("canvas").getContext("2d", { willReadFrequently: true }),
                );
                if (rig) shown(drawFrame(rig, width, height, s, resolved));
              },
              dispose: () => rig?.renderer.dispose(),
            };
            setStatus("ready");
          })
          .catch(() => {
            if (!cancelled) setStatus("failed");
          });
      }
    };
    let idle: number | undefined;
    // The surface is an enhancement over the 2D table, so it waits for the page's main content:
    // after load, until the largest paint has settled (no new one for 600 ms, at most 3 s), then
    // for idle time. Text can repaint late when a web font arrives, so load alone isn't enough.
    // Browsers without the paint API wait for load and idle only.
    let settle: number | undefined;
    let lcp: PerformanceObserver | undefined;
    const goIdle = () => {
      if (cancelled) return;
      lcp?.disconnect();
      idle =
        typeof requestIdleCallback === "function"
          ? requestIdleCallback(start, { timeout: 2000 })
          : window.setTimeout(start, 200);
    };
    const whenIdle = () => {
      const lcpSupported = PerformanceObserver.supportedEntryTypes?.includes(
        "largest-contentful-paint",
      );
      if (!lcpSupported) {
        goIdle();
        return;
      }
      const deadline = window.setTimeout(goIdle, 3000);
      const quiet = () => {
        window.clearTimeout(settle);
        settle = window.setTimeout(() => {
          window.clearTimeout(deadline);
          goIdle();
        }, 600);
      };
      lcp = new PerformanceObserver(quiet);
      lcp.observe({ type: "largest-contentful-paint", buffered: true });
      quiet();
    };
    if (document.readyState === "complete") whenIdle();
    else window.addEventListener("load", whenIdle, { once: true });
    return () => {
      cancelled = true;
      window.removeEventListener("load", whenIdle);
      lcp?.disconnect();
      window.clearTimeout(settle);
      if (idle !== undefined) {
        if (typeof cancelIdleCallback === "function") cancelIdleCallback(idle);
        window.clearTimeout(idle);
      }
      painterRef.current?.dispose();
      painterRef.current = null;
    };
  }, []);

  // Draw a frame whenever the surface (or the box it lives in) changes.
  useLayoutEffect(() => {
    const painter = painterRef.current;
    const wrap = wrapRef.current;
    if (status !== "ready" || !painter || !wrap) return;
    const tones = (tonesRef.current ??= cssTones(wrap));
    const draw = () => painter.draw(wrap.clientWidth, wrap.clientHeight, surface, tones);
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [status, surface]);

  if (status === "failed") return <>{fallback}</>;
  const showing = status === "ready" && drawn;
  return (
    <div className="vz-surface" ref={wrapRef} data-status={showing ? "ready" : "loading"}>
      {showing ? null : <div className="vz-surface-wait">{fallback}</div>}
      <canvas ref={canvasRef} className="vz-surface-canvas" aria-hidden="true" />
      <div className="vz-surface-labels" aria-hidden="true">
        {labels.map((l) => (
          <span
            key={l.key}
            className="vz-surface-label"
            data-kind={l.kind}
            style={{
              transform: `translate(${l.x}px, ${l.y}px) ${
                l.kind === "row-header"
                  ? "translate(-100%, -50%)"
                  : l.kind === "header"
                    ? "translate(-50%, 0)"
                    : "translate(-50%, -100%)"
              }`,
              opacity: l.opacity,
            }}
          >
            {l.text}
          </span>
        ))}
      </div>
      <p className="vr-sr-only">{description}</p>
    </div>
  );
}
