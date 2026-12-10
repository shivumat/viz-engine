# W5 primitive review: chart, hash map, stack, queue

Checked on 10 Dec 2026 against the viz.css encoding in `@shivumat/tokens`. A state is a colour (`--tk-viz-color`) plus a dash (`--tk-viz-dash`) plus a stroke width (`--tk-viz-stroke-width`), so colour is never the only signal. Each primitive was screenshotted in colour and in greyscale (dark, desktop) on these pages: stack, queue and circular buffer (`/stacks-and-queues/*`), hash chaining and linear probing (`/hashing/*`) and Big-O growth (`/complexity/big-o-growth`).

## Results

| Primitive                              | Where its states come from                                               | Greyscale                                                            | Raw values                         | Verdict                              |
| -------------------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------- | ---------------------------------- | ------------------------------------ |
| Stack (scene)                          | `data-viz` on `g.vr-node` (SceneView)                                    | Top told apart by stroke and a "top" pointer label                   | None                               | Passes                               |
| Queue and circular buffer (scene)      | `data-viz` on `g.vr-node`                                                | Front and rear told apart by captions; changed nodes by stroke       | None                               | Passes                               |
| Hash map, chaining and probing (scene) | `data-viz` on slots and nodes; edges via `data-viz` too                  | The new key is dashed and captioned "new"                            | None                               | Passes                               |
| Big-O chart (ChartView)                | `data-mark` on the curve and its label: accent, 3.5px stroke, bold label | Marked curve told apart by weight; each series also has its own dash | None                               | Passes; see note 2                   |
| Call-stack cards (StackView)           | `data-top` on the front card: accent border and an inset ring            | Front card told apart by border and position                         | One raw shadow, `rgb(0 0 0 / 0.6)` | **Fixed:** now `var(--tk-shadow-md)` |

## Notes

1. The chart and the call-stack cards do not use `data-viz`, and they should not. They mark _emphasis_ (the curve the step is about, the running call), not one of the algorithm states (active, compare, change, done, fail, evidence). Putting them on `data-viz` would make them take a state colour that means something else. Both already pair colour with a second signal: stroke weight on the chart, and border plus position on the cards.
2. The chart's y-axis is fixed at the trace's `yMax` (400 on Big-O growth), so in early steps the curves sit in the bottom strip. This is deliberate: the figure shows how much growth is still to come. Labels at the bottom can crowd when several curves are near zero. They are bounded by `Math.max(M.top + 4, l.y)` but not de-overlapped. Revisit only if a reader says the early steps are hard to read.
3. The timeline strip below every figure encodes the step kind by bar height as well as colour (compare short, swap or write taller, settled tallest), and its legend swatches repeat those heights, so it also passes in greyscale.

## Done when

Every primitive's state styling uses only the encoding tokens or other `--tk-*` tokens, with no raw colours, shadows or sizes. After this change, `packages/viz-react/src/styles.css` has no raw `rgb()`, `rgba()` or hex colour.
