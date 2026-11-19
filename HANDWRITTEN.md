# Hand-written zones

Code in these paths is written by hand, not generated, because learning it is part of the goal (decision D3 in the portfolio plan). AI tools may review it and suggest tests, but not write it. Everything outside these paths may be AI-assisted, provided tests arrive first.

| Path                            | Why it is hand-written                                 |
| ------------------------------- | ------------------------------------------------------ |
| `packages/viz-core/src/trace/`  | Trace recorder: deltas, checkpoints, `getStep(i)` (W2) |
| `packages/viz-core/src/player/` | Player state machine and reversible tween engine (W2)  |

Review rule: a PR that touches a path above states in its description that the change was written by hand.
