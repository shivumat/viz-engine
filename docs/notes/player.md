# Design note: the player and the reversible tween engine

`packages/viz-core/src/player/` (owner-reviewed zone, D38). Read with `player.ts` and `tween.ts`.

## Problem

A trace is a list of discrete steps, but people want to watch it play, pause it, scrub back and forth and answer "what happens next?" questions. Two requirements make this harder than a timer that increments an index:

1. **Scrubbing must be exact.** Dragging backwards through a transition must show exactly the frames you saw playing forwards. A timer-based animation that mutates the DOM can't promise that.
2. **Time must be testable.** Every transition of the state machine needs a unit test, so time can't come from `Date.now()` inside the logic.

## Player: a clock-driven state machine

States: `idle`, `playing`, `scrubbing` and `predicting`. Position is `index` (the step shown) plus `progress` ∈ [0, 1) toward the next step.

| From                  | Event                             | To                                                                         |
| --------------------- | --------------------------------- | -------------------------------------------------------------------------- |
| idle                  | `play` (not at the end)           | playing, or predicting if the next step asks a question                    |
| idle at the last step | `play`                            | playing from step 0                                                        |
| playing               | `tick`                            | playing (progress += dt × speed / stepMs, possibly crossing several steps) |
| playing               | reaches the last step             | idle                                                                       |
| playing               | next step asks a question         | predicting                                                                 |
| playing               | `pause`                           | idle, snapped to the current step                                          |
| any                   | `stepForward`, `stepBack`, `seek` | idle, on an exact step                                                     |
| any                   | `beginScrub`                      | scrubbing (remembers whether it was playing)                               |
| scrubbing             | `scrubTo(p)`                      | scrubbing at floor(p), with progress p − floor(p)                          |
| scrubbing             | `endScrub`                        | idle at round(p), or playing again if it was playing                       |
| predicting            | `answer`                          | playing                                                                    |

- **Injected clock:** `createPlayer({ clock })`. Tests move a fake clock by hand; the app passes `performance.now`. `tick()` measures elapsed time since the last tick, so idle time is never replayed and a long frame can cross several steps.
- **Quantised progress:** playback reaches a position by adding time slices, while scrubbing reaches it as `position − index`. In floating point these differ in the 17th decimal, so the same position would draw two different frames. Progress is rounded to 1e-9 of a step, which makes "the same position draws the same frame" exactly true. A test caught this.
- **Subscribe, not React state:** the player is framework-free (viz-core has no DOM). The React layer subscribes and drives `tick()` from `requestAnimationFrame` while playing.

## Tween engine: frames as a pure function

`arrayFrame(from, to, t)` returns the picture at progress t. Because it depends only on its arguments, reversibility comes from purity, not from recording frames.

- **Matching:** the k-th occurrence of a value in `from` is paired with its k-th occurrence in `to` (stable). An earlier version first pinned values that stayed at the same index. That misrepresented shifts: when insertion sort moves `[4, 4]` right, pinning the second 4 made the first one jump over it. The test caught it and the rule was simplified.
- **Motion:** matched values slide along an arc of height sin(π·e(t)), rightward moves above the row and leftward below, so two swapping values cross instead of overlapping. Unmatched values cross-fade, for overwrites in insertion and merge sort.
- **Easing:** cubic ease-in-out, so values settle into place. The arc is exactly 0 at both ends (sin(π) is 1.2e-16 in floating point, not 0, and a test caught that too).
- **Reduced motion:** there are no in-between frames; the picture switches at t = 0.5. Scrubbing still works, it just steps.

## Trade-offs and rejected alternatives

- **An animation library (GSAP, Motion):** excellent for time-based animation, but scrubbing then means seeking the library's timeline, and the frame is owned by the library rather than derived from the trace. A pure frame function is smaller (about 100 lines) and is reversible by construction.
- **CSS transitions between steps:** can't be scrubbed or reversed precisely, and they fight with fast stepping.
- **Recording frames:** memory grows with frame rate × length. Recomputing a frame costs O(n) for n values, which is far cheaper.
- **Hungarian or minimum-movement matching:** it would minimise travel distance but isn't stable and would misrepresent shifts. Stable matching is O(n) and truthful for sorts.

## Interview angles

- Why make the frame a pure function of (from, to, t), and what that buys: reversibility, testability, no frame storage.
- Floating-point determinism: two paths to "the same" number, and the fix.
- How you would extend this to trees and graphs: match by node identity instead of value, and lay out positions with a layout function (the graph-canvas work later).
