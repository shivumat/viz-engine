# Design note: the scene engine (data structures)

`packages/viz-core/src/player/scene.ts` (owner-reviewed zone, D38). Read with the player note.

## Problem

Arrays animate by position: a value moves from slot i to slot j. Data structures don't work that way. A tree node keeps its identity while the whole layout shifts to make room for an insert, and a linked-list node stays put while its `next` pointer swings to a different node. If you match by position, an insert into a BST looks like every node changing value at once.

## Approach

A **scene** is nodes `{ id, label, x, y, shape }` and edges `{ id, from, to }`, all JSON, carried in a Step's `state`. Each structure's generator does its own layout: a stack is a column, a queue is a row, a linked list is a row with null sentinels, and a BST uses x = in-order rank and y = depth. The engine stays generic and knows nothing about trees.

`sceneFrame(from, to, t)` matches by **id**:

| Case                      | Frame                                                         |
| ------------------------- | ------------------------------------------------------------- |
| Node in both              | Position eases from old to new; a changed label cross-fades   |
| Node only in `from`       | Shrinks to 60% and fades out in place                         |
| Node only in `to`         | Grows from 60% and fades in                                   |
| Edge in both, same target | Follows its endpoints as they move                            |
| Edge in both, new target  | The head swings from the old target's position to the new one |
| Edge only in `to`         | Draws in from its source (`drawn` 0 → 1)                      |
| Edge only in `from`       | Retracts toward its source and fades                          |

Like `arrayFrame`, it's a pure function of (from, to, t), so scrubbing stays exact. Reduced motion switches at t = 0.5.

## Why the BST reflow is free

The tidy layout puts each node at its in-order rank. Inserting a value shifts the rank of every node after it by one, so `sceneFrame` slides all of them right as the new node grows in. No special "make room" animation exists: it falls out of identity matching plus a deterministic layout.

## Trade-offs and rejected alternatives

- **Force-directed layout per frame:** organic, but non-deterministic and jittery, and it can't scrub exactly. Structures supply exact layouts instead, and real graphs will use fixed coordinates or graph-canvas later.
- **Animating edges as their own objects with ids per endpoint pair:** a redirected pointer would then be "one edge removed, one added" and would fade rather than swing. Giving an edge its owner's identity (`next.<node>`) is what makes the swing possible.
- **Physics or spring easing:** livelier, but overshoot breaks "the frame at t is the same either way". The ease-in-out curve is monotonic.

## Verified

- 6 engine tests, including purity, the pointer swing and the reduced-motion snap.
- Structure property tests, 500 random runs each, against reference implementations:
  - Stack and queue match an array driven by the same operations.
  - Linked-list reversal points every node left, with exactly n pointer updates.
  - BST in-order matches the sorted input, with n − 1 edges and at most n(n−1)/2 comparisons.
- Every step is schema-valid, and every highlight and edge refers to a node that exists.

## Stretched boxes, captions and recursion trees (batch D)

- `SceneNode.w` is a width in layout units. Interval bars use it (centre x, width = end − start), and it tweens like x and y, so a merged block visibly stretches. Recursion-tree nodes use a fixed `w` just under one column so labels like `f(3)=2` have room.
- A label that would still overflow its box is squeezed with `textLength` (only then), so a narrow phone layout never lets labels collide.
- Captions (`shape: "label"`) can now be highlighted: they turn bold and underlined (`data-mark`, not `data-viz`, so the shared viz.css state styles never stroke text). DP tables use this for the row and column a cell is built from.
- Recursion trees (`layoutCalls`) are built in full before the first step and revealed node by node, so nothing jumps when a branch appears: leaves take consecutive columns and parents sit over their children.

## Growth chart (batch E)

The Big-O page is a trace like any other: each step adds one to n, so the transport, strip and keyboard all scrub n. Its state is a `ChartState` (viz-core `player/chart.ts`) rather than a scene, and `ChartView` tweens n between steps so the curves draw forward smoothly (or jump, under reduced motion). Every curve has its own dash pattern and an end label with its value; the curve the step is about is thicker and in the accent. A curve that passes the top stops there with "off the chart". End labels are spread first upwards from the bottom, then downwards from the top, so they never overlap at any width.
