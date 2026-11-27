# Design note: the visual language (D47)

- **Decision:** D47 (owner, 26 Nov 2026). Specimen: https://claude.ai/artifact/X9AUVeV1fsXabMDVK3uMWQ
- **Zones:** the frame functions in `packages/viz-core/src/player/` are owner-reviewed (D38). Every phase that touches them ships with tests first and owner review.
- **Status:** phases 0–6 landed (27 Nov 2026), covering every family named below.
- **Correction (phase 1):** `Step` lives in `viz-core/src/types.ts` and `schema.ts`, outside the owner-reviewed `trace/` and `player/`. The recorder keeps fields it doesn't intern (`...rest`), so `action` passes through it unchanged. Phase 1 therefore needs no change in an owner-reviewed path; the frame functions change from phase 2.

## The problem

The stages draw **state**: bars, circles, coloured strokes. The **reasoning** is left to the narration text:

- the outcome of a comparison;
- the candidate distance in a relaxation;
- the heap rule that forces a swap;
- the recursion that structures merge sort.

Any engineer would draw it the same way, so it doesn't show the engine's real strength: every step is a recorded, scrubbable fact.

## The approach

**Every step answers three questions on screen: what the algorithm looked at, what it decided, and what now holds.**

| Family           | Looked at                                | Decided                                   | Now holds                             |
| ---------------- | ---------------------------------------- | ----------------------------------------- | ------------------------------------- |
| Sorting (flat)   | the pair lifts onto a beam               | the beam tips to the larger               | a "final places" shelf grows          |
| Recursion (2.5D) | the two fronts of the halves             | the smaller rises first                   | layers: log n deep, n moves each      |
| Graphs           | a pulse carries d(u)+w along the edge    | old distance struck, or candidate refused | settled region and shortest-path tree |
| Heaps            | the parent index arithmetic on the array | the edge's rule fails, so they trade      | ✓ on every edge                       |
| DP tables (3D)   | the cells the recurrence reads           | skip or take, the winner solid            | the value surface rises to the answer |

**Depth only where it carries data.**

- **2.5D, drawn by our own engine in SVG:** recursion, where depth is the call depth (merge sort, quicksort, backtracking, call stacks).
- **WebGL:** value surfaces (DP tables, Big-O). three.js only draws; the engine computes every frame.
- **Flat:** where perspective would distort the comparison the learner is making (sorting bars, graph layouts, small trees).

## The split

| Layer                       | Owns                                                                                                                                                                               | Never                                                     |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `@shivumat/tokens/choreo`   | Generic primitives: `spring`, `lift`, `tip`, `exchange`, `travel`, `stamp`, `strike`, `grow`, `ripple`, `stagger`, `snap`, oblique projection and prism geometry; per-mood physics | Knows a data structure or decides when to use a primitive |
| `viz-core` (owner-reviewed) | `Step.action`: the step's verb and arguments, emitted by generators (`compare(i,j)`, `relax(u,v)`, `siftUp(i)`…); frame functions stay pure                                        | Draws                                                     |
| `viz-react`                 | `semantics/`: maps each verb to primitives and decides what they act on; the views                                                                                                 | Defines motion curves                                     |

**The commit rule:** every primitive returns exactly the start state at t = 0 and exactly the end state at t = 1. That keeps a step scrubbable, reversible and safe to abandon midway, and it is the property the tokens' tests check for every mood.

## Phases

| #   | Repo                                           | What                                                                                                                                                                                                                          | Done when                                                                                                                                                                                 |
| --- | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0   | design-tokens                                  | `choreo` module, mood physics, projection helpers; tokens 0.3.0                                                                                                                                                               | the commit rule holds for every primitive × every mood in tests                                                                                                                           |
| 1   | viz-engine (viz-core contract, viz-algorithms) | optional `Step.action` in the contract; the six sorts emit it                                                                                                                                                                 | a property test: every action is true to the states (a `swap` really swapped, a `settle` index holds its final value)                                                                     |
| 2   | viz-engine (viz-react)                         | sorting family: `semantics/array.ts` marks (balance for compares, exchange for swaps) over the unchanged `arrayFrame`                                                                                                         | continuity over every step pair of the six sorts; e2e and axe pass; reduced motion keeps bars on the grid                                                                                 |
| 3   | viz-engine (viz-react)                         | 3a: merge sort as recursion layers (`recursionLayouts` from the actions, `LayersView` in 2.5D, a Layers/Bars switch); 3b: quicksort (partition, the pivot lands, the sides descend); later: backtracking and call-stack cards | depths are real recursion depths; sorted means sorted (merge) or final (quicksort), by property tests; every transition ends on the next step at rest (markup equality); e2e and axe pass |
| 4   | viz-engine                                     | graphs (relax pulse, frontier, queue tray) and heaps (threaded twin, invariant marks)                                                                                                                                         | Dijkstra and heap pages render it; e2e pass                                                                                                                                               |
| 5   | viz-engine                                     | WebGL surfaces for DP tables and Big-O, three.js loaded only on those pages, **numbers projected as HTML labels**                                                                                                             | the 2D text alternative matches; a page without WebGL falls back to flat                                                                                                                  |
| 6   | viz-engine                                     | predict-lite (D46) in the new language                                                                                                                                                                                        | a keyboard-only run can answer, reveal and skip                                                                                                                                           |

Phases 2–6 each land per family, so the site never mixes half a family.

## What each phase covers

- **Phase 3c, recursion as call-stack cards:** subsets, permutations, N-Queens and both Fibonacci call trees (plain and memoised) carry their call stack on every step (`detail.stack`, bottom first, one key per call). `StackView` draws it as fanned 2.5D cards under the tree or board; a returning call lifts off and a new one drops on. Truth tests: the stack is the recursion path, and every N-Queens frame below the top holds the queen the board shows.
- **Phase 4, graphs and heaps:** the whole graph family explains its steps on the graph.
  - Dijkstra: relax pulse and verdict chip.
  - BFS: a pulse along each explored edge, then "d = 2, queued" or "seen already ✗".
  - DFS: visit numbers, a pulse going deeper and one returning.
  - Kahn: a "−1" pulse and the new in-degree, "in-degree 0 ✓" when ready.
  - Union-find: one pulse climbing the parent path to the root, the compressed nodes, and the root that now points to the other root.
  - Min-heap: the rule on an edge and the index arithmetic.
  - Chips size to their text, and move above the node when the right side is out of room.
- **Phase 5, value surfaces:** Fibonacci table, coin change, LCS, knapsack and Big-O as a WebGL value surface (heights are values, beams from sources, the rule on the cell). On a narrow stage a wide surface shows ten columns at a time and turns the page as n grows (`pageSurface`), so Big-O stays legible on a phone. Without WebGL the page shows the 2D view. An e2e test reads the WebGL canvas back and checks that the filled column is drawn in the accent colour and that the canvas isn't blank (the renderer keeps its drawing buffer for this).
- **Phase 6, predict-lite (D46):** questions wherever the next step is a real decision:
  - binary search (where mid lands), insertion sort (shift or insert), bubble sort (swap or leave), selection sort (which value lands in the slot);
  - BST insert (left or right), the heap (swap up or stay, swap down or stop);
  - BFS (which node leaves the queue), DFS (deeper or return), Dijkstra (which node settles), grid BFS (same wave or the next).
  - Every answer is checked against the step it reveals, on random inputs. Answers and skips are counted (`predict_answered`, `predict_skipped`), with no free text.

## Complexity and budgets

- **Frame cost:** each frame is still O(elements). The new marks (beam, pulse, chips) are O(1) per step.
- **INP under 200 ms:** stepping redraws one stage. WebGL renders only on a frame change, never in a loop.
- **Bundle:**
  - `choreo` is 2.8 KB gzipped unminified (7.1 KB raw), less after minifying;
  - three.js 0.187 (185 KB gzipped, measured) loads only on the DP and Big-O pages, behind a dynamic import. No page's HTML references its chunk.

## Trade-offs and alternatives rejected

| Alternative                                              | Why not                                                                                                        |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| An animation library (GSAP, Motion) for the choreography | Owns time, so scrubbing means seeking its timeline (D37). Pure functions of t give reversibility for free      |
| 3D everywhere                                            | Perspective distorts bar comparisons and graph layouts; depth must carry data                                  |
| Choreography decided in tokens ("heap swap animation")   | Ties the design system to one product's vocabulary; the owner set the boundary at "how", not "when"            |
| Inferring the verb from highlights                       | Fragile and ambiguous (a highlighted pair could be a compare or a swap); generators know exactly what they did |
| CSS transitions between steps                            | Can't be scrubbed or reversed precisely                                                                        |

## Risks

- **Scope:** about 57 algorithms. Phases ship by family; families not yet converted keep today's rendering until their phase lands.
- **Accessibility:** every new mark has a text form in the narration, and non-colour signals stay. The WebGL view has a 2D text alternative.
- **The launch bar (D9):** none of this is on the bar. If W9 slips, phases after 2 wait until after launch.
