"use client";

import {
  createPlayer,
  type Player,
  type PlayerOptions,
  type PlayerState,
} from "@shivumat/viz-core";
import {
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type KeyboardEvent,
  type PointerEvent,
} from "react";

/**
 * Creates a viz-core player for a trace of `length` steps and keeps React in sync with it.
 * While playing, it calls tick() once per animation frame; otherwise no frames run.
 */
export function usePlayer(
  length: number,
  options: Omit<PlayerOptions, "length"> = {},
): [PlayerState, Player] {
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const player = useMemo(
    () => createPlayer({ ...optionsRef.current, length }),
    // A new trace length means a new player; option changes go through setSpeed etc.
    [length],
  );
  const state = useSyncExternalStore(player.subscribe, player.getState, player.getState);

  useEffect(() => {
    if (state.mode !== "playing") return;
    let frame = requestAnimationFrame(function loop() {
      player.tick();
      frame = requestAnimationFrame(loop);
    });
    return () => cancelAnimationFrame(frame);
  }, [player, state.mode]);

  return [state, player];
}

/** True when the reader asked the OS for less motion. */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia("(prefers-reduced-motion: reduce)");
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false,
  );
}

/**
 * Global shortcuts while the page has focus: Space play/pause, ← → step, Home/End jump.
 * Ignored while typing in a field or when a control that uses those keys has focus. Pass
 * `enabled: false` when the reader has turned single-key shortcuts off (WCAG 2.1.4).
 */
export function usePlayerKeys(player: Player, enabled = true): void {
  useEffect(() => {
    if (!enabled) return;
    function onKey(e: globalThis.KeyboardEvent) {
      // A control (the strip, a slider) already handled it: don't act twice.
      if (e.defaultPrevented) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, select, textarea, [role='slider'], [contenteditable='true']")) {
        return;
      }
      // On a focused button Space presses the button; arrows and Home/End still drive the player.
      if (e.key === " " && target?.closest("button")) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const actions: Record<string, () => void> = {
        " ": () => player.toggle(),
        ArrowRight: () => player.stepForward(),
        ArrowLeft: () => player.stepBack(),
        Home: () => player.seek(0),
        End: () => player.seek(player.getState().length - 1),
      };
      const action = actions[e.key];
      if (!action) return;
      e.preventDefault();
      action();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [player, enabled]);
}

export interface Marker {
  index: number;
  label: string;
}

export interface PlayerControlsProps {
  state: PlayerState;
  player: Player;
  /** Steps worth noticing (drawn as ticks under the scrubber). */
  markers?: readonly Marker[];
  speeds?: readonly number[];
}

const DEFAULT_SPEEDS = [0.25, 0.5, 1, 1.5, 2, 4] as const;

/**
 * Transport controls and a scrubber. Every control is native (buttons, select, range), so
 * all of it works by keyboard: Tab between controls; on the scrubber, arrows step one step,
 * Home/End jump; dragging with a pointer scrubs continuously through in-between frames.
 */
export function PlayerControls({
  state,
  player,
  markers = [],
  speeds = DEFAULT_SPEEDS,
}: PlayerControlsProps) {
  const last = state.length - 1;
  const position = state.index + state.progress;
  const playing = state.mode === "playing";

  function onScrubKey(e: KeyboardEvent<HTMLInputElement>) {
    const actions: Record<string, () => void> = {
      ArrowRight: () => player.stepForward(),
      ArrowUp: () => player.stepForward(),
      ArrowLeft: () => player.stepBack(),
      ArrowDown: () => player.stepBack(),
      PageUp: () => player.seek(state.index + 10),
      PageDown: () => player.seek(state.index - 10),
      Home: () => player.seek(0),
      End: () => player.seek(last),
    };
    const action = actions[e.key];
    if (!action) return;
    e.preventDefault();
    action();
  }

  return (
    <div className="vr-controls">
      <div className="vr-transport">
        <button
          type="button"
          onClick={() => player.seek(0)}
          disabled={state.index === 0 && state.progress === 0}
        >
          First
        </button>
        <button
          type="button"
          onClick={() => player.stepBack()}
          disabled={state.index === 0 && state.progress === 0}
        >
          Previous
        </button>
        <button
          type="button"
          className="vr-play"
          onClick={() => player.toggle()}
          aria-label={playing ? "Pause" : "Play"}
        >
          {playing ? "Pause" : "Play"}
        </button>
        <button type="button" onClick={() => player.stepForward()} disabled={state.index === last}>
          Next
        </button>
        <button type="button" onClick={() => player.seek(last)} disabled={state.index === last}>
          Last
        </button>
        <label className="vr-speed">
          <span>Speed</span>
          <select
            value={String(state.speed)}
            onChange={(e) => player.setSpeed(Number(e.target.value))}
          >
            {speeds.map((s) => (
              <option key={s} value={String(s)}>
                {s}×
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="vr-scrubber">
        <input
          type="range"
          min={0}
          max={last}
          step="any"
          value={position}
          aria-label="Step"
          aria-valuetext={`Step ${state.index + 1} of ${state.length}`}
          disabled={last === 0}
          onPointerDown={(e: PointerEvent<HTMLInputElement>) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            player.beginScrub();
          }}
          onChange={(e) => {
            const value = Number(e.target.value);
            if (player.getState().mode === "scrubbing") player.scrubTo(value);
            else player.seek(value);
          }}
          onPointerUp={() => player.endScrub()}
          onLostPointerCapture={() => player.endScrub()}
          onKeyDown={onScrubKey}
        />
        {markers.length > 0 && last > 0 ? (
          // Decorative ticks: dense markers can't each be a 24px target (WCAG 2.5.8), and
          // the scrubber already seeks anywhere by pointer and by keyboard.
          <ol className="vr-markers" aria-hidden="true">
            {markers.map((m) => (
              <li key={m.index} style={{ left: `${(m.index / last) * 100}%` }} title={m.label} />
            ))}
          </ol>
        ) : null}
        <p className="vr-position">
          Step {state.index + 1} of {state.length}
        </p>
      </div>
    </div>
  );
}
