# viz-engine

A TypeScript engine that turns any algorithm, written as a generator, into a scrubbable step-by-step animation, and the DSA Visualizer built on it.

<picture>
  <source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="docs/media/poster-dark.png">
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/media/poster-light.png">
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/loop-dark.gif">
  <img src="docs/media/loop-light.gif" width="800" alt="The live Visualizer on merge sort: the step strip is dragged forwards and then back, and the recursion layers, the highlighted code line, the variables and the cost meters move with it, frame for frame in both directions.">
</picture>

A 48-second trailer with sound and captions is on [shivumat.me](https://www.shivumat.me/#pkg-visualizer).

<!-- Max 3 badges: CI, npm version, maintenance status. -->

[![ci](https://github.com/shivumat/viz-engine/actions/workflows/ci.yml/badge.svg)](https://github.com/shivumat/viz-engine/actions/workflows/ci.yml)
![status: active](https://img.shields.io/badge/status-active-brightgreen)

**Try it:** https://visualizer-nine-alpha.vercel.app (57 algorithms in 17 topics). Step back, scrub, compare sorts, answer "what happens next?", and ask the Tutor about any step.

## Run it locally

The packages aren't on npm yet (planned for v1.0), so run them from the repo. You need Node 24 or later and pnpm 10.

```sh
git clone https://github.com/shivumat/viz-engine.git
cd viz-engine
pnpm install
pnpm build                                  # the packages, then the Visualizer
pnpm --filter @shivumat/visualizer start    # http://localhost:3000
```

`pnpm test` runs the unit tests for every package.

## Example

An algorithm is a generator. Each `yield` is one step the player can show, with the code line it ran, a sentence for screen readers, and the state to draw:

```ts
import { recordTrace, type Algorithm } from "@shivumat/viz-core";

const linearSearch: Algorithm<{ list: number[]; target: number }, { list: number[] }> = {
  meta: {
    id: "linear-search",
    topic: "searching",
    title: "Linear search",
    complexity: { time: "O(n)", space: "O(1)" },
    code: {
      language: "ts",
      lines: ["for (const [i, x] of a.entries())", "  if (x === target) return i;"],
    },
  },
  *run({ list, target }) {
    for (const [i, x] of list.entries()) {
      yield {
        line: 2,
        narration: `Is ${x} the target ${target}? ${x === target ? "Yes." : "No."}`,
        state: { list },
        vars: { i },
        highlights: [],
        counters: { reads: i + 1 },
      };
      if (x === target) return;
    }
  },
};

const trace = recordTrace(linearSearch, { list: [4, 8, 15, 16, 23], target: 15 });
trace.length; // 3
trace.getStep(2).narration; // "Is 15 the target 15? Yes."
```

This example runs as a test: [`packages/viz-core/src/readme-example.test.ts`](packages/viz-core/src/readme-example.test.ts).

## Packages

| Package                                     | What it does                                                                                                         |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| [`viz-core`](packages/viz-core)             | Trace recorder, player state machine and the reversible tween maths. No DOM.                                         |
| [`viz-algorithms`](packages/viz-algorithms) | The Visualizer's algorithms as pure generators, one step per meaningful action.                                      |
| [`viz-react`](packages/viz-react)           | React views: bars, layers, graphs and grids, plus the code, variables and cost panels, each with a text alternative. |
| [`viz-tutor`](packages/viz-tutor)           | The Step Tutor's grounded prompts and the check that rejects an explanation that contradicts the step.               |
| [`apps/visualizer`](apps/visualizer)        | The DSA Visualizer (Next.js, static pages).                                                                          |

## Numbers

Every number links to how it was measured.

| Metric                                             | Value                                    | How it was measured                                                                                         |
| -------------------------------------------------- | ---------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Trace memory, 151,513 steps (bubble sort, n = 450) | 94 MB, against 580 MB for full snapshots | [Trace recorder note](docs/notes/trace-recorder.md#measured-151513-steps-bubble-sort-on-450-values-node-24) |
| Random access to any step, p95                     | 0.029 ms                                 | Same run                                                                                                    |
| Mobile INP at 4× CPU slowdown, worst of 6 pages    | 192 ms (bar: under 200 ms)               | [v0.3 go/no-go](docs/notes/v0.3-go-no-go.md#mobile-inp-at-4-cpu)                                            |
| Step Tutor contradictions                          | 1 of 100 hand-checked steps (withdrawn)  | [Eval report](https://www.shivumat.me/evals/step-tutor), [method](docs/evals/step-tutor.md)                 |
| Tutor judge agreement with hand labels             | κ 0.733 on 30 labels                     | [Method](docs/evals/step-tutor.md), run live in CI                                                          |

CI also fails a pull request below Lighthouse 0.9 on a phone, 0.95 on desktop or 100 for accessibility on 8 pages, on any axe violation, or past the first-load JavaScript budgets in [`.size-limit.js`](apps/visualizer/.size-limit.js).

## How it works

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/how-it-works-dark.svg">
  <img src="docs/media/how-it-works-light.svg" width="800" alt="An algorithm is a generator yielding one step per action. The trace recorder stores a patch per step and a checkpoint every 64 steps (151,513 steps in 94 MB, against 580 MB for full snapshots; any step p95 0.029 ms). A clock-driven player drives time, each frame is a pure function of that time, and the views draw it with a screen-reader sentence per step. The Step Tutor and share links read the same trace.">
</picture>

1. **Record.** `recordTrace` runs the generator once and stores each step as a small patch against the previous one, with a full checkpoint every 64 steps. Any step is rebuilt from the nearest checkpoint, so a share link can open at step 5,000 without replaying from the start ([note](docs/notes/trace-recorder.md)).
2. **Play.** The player is a state machine driven by an injected clock: play, pause, step, scrub and predict are transitions with unit tests ([note](docs/notes/player.md)).
3. **Draw.** Every frame is a pure function of the player's time, so dragging backwards through a transition shows exactly the frames you saw going forwards ([scene engine](docs/notes/scene-engine.md), [visual language](docs/notes/visual-language.md)).
4. **Explain.** The Step Tutor's explanations are written ahead of time for each preset input and checked against the step's data. The site makes no live model calls ([note](docs/notes/step-tutor.md)).

## Status and roadmap

- **Status:** active. The Visualizer launched as v0.3 on 5 December 2026.
- **Next:** v1.0, with a frozen API, typed errors, API docs and the packages on npm; a full predict mode and an embeddable player.

## How this was built

Built with AI coding tools. The paths in [HANDWRITTEN.md](HANDWRITTEN.md) (the trace recorder and the player) are owner-reviewed: they arrive with tests first and a design note, and merge only after the owner has reviewed them.

## Licence

MIT
