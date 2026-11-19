# Design note: the trace recorder

`packages/viz-core/src/trace/` (owner-reviewed zone, D38). Read with `recorder.ts` and `patch.ts`.

## Problem

An algorithm is a generator that yields one step per meaningful action. The player needs **random access** to any step (scrubbing, share links that open at step 5,000) and **cheap sequential access** (playing). Storing every step's full state is simple but costs O(steps × state size). Bubble sort on 450 values yields 151,513 steps, and full snapshots take **580 MB**.

Budgets from the plan: a 100K-step trace in **< 150 MB**, `getStep` p95 **< 1 ms**.

## Approach

**Checkpoints plus structural patches**, the same idea as video keyframes and delta frames, or a database snapshot plus its log.

1. Every `K` steps (default 64) the full state is kept as a **checkpoint**.
2. Between checkpoints only a **structural patch** is kept: `diff(previous, next)` walks both JSON trees and records just the changed paths (`array[17] := 3`, `array[18] := 9`).
3. `apply(base, patch)` copies only the containers on the changed path, so unchanged subtrees are **shared** between rebuilt states (structural sharing, as in persistent data structures and Immer).
4. Small per-step fields (vars, counters, highlights) are **interned**: when equal to the previous step's, the same object is reused.
5. `getStep(i)` starts from checkpoint `⌊i/K⌋·K` and applies at most `K−1` patches. A **cursor** remembers the last rebuilt step, so stepping forward applies one patch.

## Complexity

| Operation                         | Cost                                                                  |
| --------------------------------- | --------------------------------------------------------------------- |
| Record                            | O(steps × patch size) time; memory O(steps/K × state + steps × patch) |
| `getStep(i)` random               | O(K × patch size), at most K−1 patch applications                     |
| `getStep(i+1)` after `getStep(i)` | O(patch size), one application                                        |

## Measured (151,513 steps, bubble sort on 450 values, Node 24)

| Storage              | Heap      | Random p95   | Sequential per step |
| -------------------- | --------- | ------------ | ------------------- |
| Full snapshots       | 580 MB    | –            | –                   |
| K = 16               | 118 MB    | 0.013 ms     | 0.0005 ms           |
| **K = 64 (default)** | **94 MB** | **0.029 ms** | 0.0005 ms           |
| K = 256              | 89 MB     | 0.096 ms     | 0.0005 ms           |

Past K = 64, memory barely improves because the per-step metadata (narration strings, variable objects) dominates, not the state. That is the next thing to optimise if traces grow: intern narration templates, store vars as patches too.

## Trade-offs and rejected alternatives

- **Full snapshots:** simplest, O(1) access, but 6× the memory. Rejected because of the budget.
- **Patches only, no checkpoints:** smallest memory, but random access is O(i). Scrubbing to the end of a 100K trace would replay 100K patches. Rejected.
- **Re-running the generator to step i:** no storage, but O(i) and it requires generators to be cheap to rerun. Rejected for scrubbing, though it stays a valid fallback for huge inputs.
- **Recording inverse patches to step backwards:** doubles patch memory and complicates the format. The cursor plus checkpoints already make backward steps cheap (at most K−1 applications).
- **Immutable.js or Immer:** they give structural sharing, but add a runtime dependency to a no-DOM core with a 150 KB first-load budget. A 90-line JSON patch is enough for JSON state.

## A bug the tests caught

The property test `apply(a, diff(a, b)) == b` over 10,000 random JSON pairs found that `key in obj` sees **inherited** names. A state key named `valueOf` could never be deleted, and assigning a `__proto__` key changed the object's prototype (prototype pollution) instead of setting a field. The fix uses own-property checks (`Object.hasOwn`) and `Object.defineProperty` for writes. A dedicated test pins it.

## Interview angles

- Why checkpoints every K, and how you would pick K. It's a memory-versus-latency curve: measure it and choose the knee.
- Structural sharing and why returned steps must be treated as immutable.
- How you would make this work for a 10M-step trace: chunked storage, lazily materialised blocks, a worker thread, or compressing checkpoints.
