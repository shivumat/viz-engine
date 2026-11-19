/**
 * Player: owns time and position in a trace, as a small state machine.
 *
 *   idle ──play──▶ playing ──(reaches last step | pause)──▶ idle
 *     ▲               │  tick: progress += dt · speed / stepMs
 *     │               └──(next step has a question)──▶ predicting ──answer──▶ playing
 *   endScrub ◀── scrubbing ◀── beginScrub (from any state)
 *
 * Position is `index` (the step shown) plus `progress` in [0, 1) toward `index + 1`, so a
 * view can draw an in-between frame (see tween.ts). Time comes from an injected clock, so
 * every transition is deterministic in tests. Design note: docs/notes/player.md.
 */

export type PlayerMode = "idle" | "playing" | "scrubbing" | "predicting";

export interface PlayerState {
  readonly mode: PlayerMode;
  /** The step shown (or being left, while progress > 0). */
  readonly index: number;
  /** Fraction of the way from `index` to `index + 1`, in [0, 1). */
  readonly progress: number;
  /** Playback rate, 0.25 to 4. */
  readonly speed: number;
  readonly length: number;
}

export interface Clock {
  now(): number;
}

export interface PlayerOptions {
  length: number;
  /** Milliseconds per step at speed 1. Default 700. */
  stepMs?: number;
  speed?: number;
  clock?: Clock;
  /** Pause before revealing step i to ask a question (predict mode). */
  asksBefore?: (index: number) => boolean;
}

export interface Player {
  getState(): PlayerState;
  subscribe(listener: (state: PlayerState) => void): () => void;
  play(): void;
  pause(): void;
  toggle(): void;
  stepForward(): void;
  stepBack(): void;
  seek(index: number): void;
  setSpeed(speed: number): void;
  beginScrub(): void;
  /** Continuous position in steps, e.g. 12.4 = 40% of the way from step 12 to 13. */
  scrubTo(position: number): void;
  endScrub(): void;
  /** Leaves predict mode and reveals the next step. */
  answer(): void;
  /** Advances playback by the time elapsed since the last tick. Call once per frame. */
  tick(): void;
}

/** performance.now where it exists (browsers, Node, workers); viz-core assumes no DOM types. */
const defaultClock: Clock = {
  now: () => (globalThis as { performance?: { now(): number } }).performance?.now() ?? Date.now(),
};

export const MIN_SPEED = 0.25;
export const MAX_SPEED = 4;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Progress is quantised to a billionth of a step. Playback reaches a position by adding
 * time slices and scrubbing reaches it as `position - index`; without quantising, the two
 * differ in the 17th decimal and the same position draws two different frames.
 */
const quantise = (p: number) => Math.round(p * 1e9) / 1e9;

export function createPlayer(options: PlayerOptions): Player {
  if (!Number.isInteger(options.length) || options.length < 1) {
    throw new RangeError("A player needs at least one step.");
  }
  const stepMs = options.stepMs ?? 700;
  const clock = options.clock ?? defaultClock;
  const asksBefore = options.asksBefore ?? (() => false);
  const last = options.length - 1;

  let state: PlayerState = {
    mode: "idle",
    index: 0,
    progress: 0,
    speed: clamp(options.speed ?? 1, MIN_SPEED, MAX_SPEED),
    length: options.length,
  };
  let lastTick = clock.now();
  let resumeAfterScrub = false;
  const listeners = new Set<(s: PlayerState) => void>();

  function set(next: Partial<PlayerState>): void {
    const merged = { ...state, ...next };
    if (
      merged.mode === state.mode &&
      merged.index === state.index &&
      merged.progress === state.progress &&
      merged.speed === state.speed
    ) {
      return;
    }
    state = merged;
    for (const listener of listeners) listener(state);
  }

  /** Manual navigation always lands exactly on a step and stops playback. */
  function goTo(index: number): void {
    set({ mode: "idle", index: clamp(Math.round(index), 0, last), progress: 0 });
  }

  const player: Player = {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    play() {
      if (state.mode === "playing" || state.mode === "predicting") return;
      lastTick = clock.now();
      // Playing from the end starts over.
      const index = state.index >= last ? 0 : state.index;
      if (last === 0) return;
      if (asksBefore(index + 1)) set({ mode: "predicting", index, progress: 0 });
      else set({ mode: "playing", index });
    },
    pause() {
      if (state.mode === "playing") set({ mode: "idle", progress: 0 });
    },
    toggle() {
      if (state.mode === "playing") player.pause();
      else player.play();
    },
    stepForward: () => goTo(state.index + 1),
    stepBack: () => goTo(state.progress > 0 ? state.index : state.index - 1),
    seek: (index) => goTo(index),
    setSpeed(speed) {
      set({ speed: clamp(speed, MIN_SPEED, MAX_SPEED) });
    },
    beginScrub() {
      if (state.mode === "scrubbing") return;
      resumeAfterScrub = state.mode === "playing";
      set({ mode: "scrubbing" });
    },
    scrubTo(position) {
      if (state.mode !== "scrubbing") return;
      const p = clamp(position, 0, last);
      const index = Math.min(Math.floor(p), last);
      set({ index, progress: index === last ? 0 : quantise(p - index) });
    },
    endScrub() {
      if (state.mode !== "scrubbing") return;
      const landed = clamp(Math.round(state.index + state.progress), 0, last);
      set({ mode: "idle", index: landed, progress: 0 });
      if (resumeAfterScrub && landed < last) {
        lastTick = clock.now();
        set({ mode: "playing" });
      }
      resumeAfterScrub = false;
    },
    answer() {
      if (state.mode !== "predicting") return;
      lastTick = clock.now();
      set({ mode: "playing" });
    },
    tick() {
      const now = clock.now();
      const dt = Math.max(0, now - lastTick);
      lastTick = now;
      if (state.mode !== "playing") return;
      let index = state.index;
      let progress = state.progress + (dt * state.speed) / stepMs;
      while (progress >= 1 && index < last) {
        index += 1;
        progress -= 1;
        if (index < last && asksBefore(index + 1)) {
          set({ mode: "predicting", index, progress: 0 });
          return;
        }
      }
      if (index >= last) set({ mode: "idle", index: last, progress: 0 });
      else set({ index, progress: quantise(progress) });
    },
  };
  return player;
}
