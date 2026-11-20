"use client";

/**
 * The lab mood's bench effects (D40), layered on the stage the player already drew:
 * sparks where an element changes (a swap, a write), and, only if the reader turns sound
 * on, the compared values played as notes on a pentatonic scale. Both read the stage's own
 * `data-viz` elements, so they work for bars, scenes and charts alike. Sparks are skipped
 * under reduced motion and the "still" motion dial; nothing runs while scrubbing.
 */
import { sparks, type createSonifier } from "@shivumat/tokens/moods";
import { useEffect, useRef, useState, type RefObject } from "react";

type Sonifier = ReturnType<typeof createSonifier>;

const numberIn = (el: Element) => {
  const n = Number((el.querySelector(".vr-bar-value") ?? el).textContent?.trim());
  return Number.isFinite(n) ? n : null;
};

export function useLabEffects(
  stage: RefObject<HTMLElement | null>,
  canvas: RefObject<HTMLCanvasElement | null>,
  index: number,
  scrubbing: boolean,
  sonifier: Sonifier,
  ready: boolean,
) {
  const burstRef = useRef<((x: number, y: number) => void) | null>(null);
  /** The step the page opened on (a shared ?step= link): no effects until the reader moves. */
  const armedAt = useRef<number | null>(null);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const s = sparks(c);
    burstRef.current = s.burst;
    return () => {
      s.stop();
      burstRef.current = null;
    };
  }, [canvas]);

  useEffect(() => {
    if (!ready) return;
    if (armedAt.current === null) {
      armedAt.current = index;
      return;
    }
    if (scrubbing) return;
    const raf = requestAnimationFrame(() => {
      const root = stage.current;
      const c = canvas.current;
      if (!root || !c) return;
      const origin = c.getBoundingClientRect();
      for (const el of Array.from(root.querySelectorAll('[data-viz="change"]')).slice(0, 4)) {
        const r = el.getBoundingClientRect();
        burstRef.current?.(r.left - origin.left + r.width / 2, r.top - origin.top + 4);
      }
      if (!sonifier.enabled) return;
      const all = Array.from(root.querySelectorAll(".vr-bar"))
        .map(numberIn)
        .filter((n): n is number => n !== null);
      const picked = Array.from(root.querySelectorAll('[data-viz="compare"], [data-viz="change"]'))
        .map(numberIn)
        .filter((n): n is number => n !== null)
        .slice(0, 3);
      if (picked.length === 0 || all.length === 0) return;
      const lo = Math.min(...all);
      const span = Math.max(...all) - lo || 1;
      sonifier.play(...picked.map((v) => Math.round(((v - lo) / span) * 11)));
    });
    return () => cancelAnimationFrame(raf);
  }, [index, scrubbing, stage, canvas, sonifier, ready]);
}

/** Off by default; the first press creates the audio context (browsers need the gesture). */
export function SoundToggle({ sonifier }: { sonifier: Sonifier }) {
  const [on, setOn] = useState(false);
  useEffect(() => () => sonifier.close(), [sonifier]);
  return (
    <button
      type="button"
      className="vz-sound"
      aria-pressed={on}
      data-tk-lift
      onClick={() => {
        if (on) {
          sonifier.disable();
          setOn(false);
        } else setOn(sonifier.enable());
      }}
    >
      {on ? "Sound on" : "Sound off"}
    </button>
  );
}
