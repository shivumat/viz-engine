# Owner-reviewed zones

Code in these paths is the learning core of the project. Under decision D38 (which replaces the hand-written rule of D3) it may be AI-written, but it ships with tests first and with a design note in `docs/notes/` that covers the problem, the approach, complexity, trade-offs and rejected alternatives. It counts as done only after the owner has reviewed it and can explain it.

| Path                            | Why it matters                                         |
| ------------------------------- | ------------------------------------------------------ |
| `packages/viz-core/src/trace/`  | Trace recorder: deltas, checkpoints, `getStep(i)` (W2) |
| `packages/viz-core/src/player/` | Player state machine and reversible tween engine (W2)  |

Review rule: a PR touching a path above links its design note and is reviewed by the owner before merge.
