# W8 primitive review: trie, grid and SVG graph

Checked on 10 Dec 2026 in greyscale (dark, desktop, and the grid on a phone) against the viz.css encoding: trie insert and search, shortest path on a grid (BFS), graph BFS and topological sort. The task is done when BFS on a grid shows its queue in a second channel besides colour.

## Results

| Page                          | Second channel besides colour                                                                                                                             | Verdict                                                                                                                                                                                                                                                                     |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shortest path on a grid (BFS) | Distances are written in reached cells, but the queue was not drawn: which cells wait, and in what order, showed only as the `change` colour on new cells | **Fixed:** the queue is now a row under the grid, front first, each entry labelled with its distance (the same channel graph BFS uses). The waves read left to right ("6, 6", then "6, 7"), new entries are dash-dot `change`, and the text alternative lists the queue too |
| Graph BFS (SVG)               | A queue row under the graph; distances in node labels ("B·1"); "seen already ✗" chip with a dotted edge                                                   | Passes                                                                                                                                                                                                                                                                      |
| Topological sort (SVG)        | An "order" row; in-degrees in labels ("202·0"); the removed edge is dotted; "in-degree 0 ✓" chip                                                          | Passes                                                                                                                                                                                                                                                                      |
| Trie                          | ✓ on word-ending nodes; the compared node is dashed with an "← a" pointer                                                                                 | Passes                                                                                                                                                                                                                                                                      |

A property test checks the grid row against the trace for random grids: one entry per queued cell (`vars.queued`), FIFO order, distances never falling and spanning at most two waves, and each label matching the distance its cell shows.

## Low findings, not changed

- Grid walls are a narrow "█" glyph inside an outlined cell, so a wall reads like a cell with a mark rather than a solid block. A filled wall cell would read faster.
- Topological-sort labels ("301·2") are squeezed to fit the circle at desktop size; they stay legible but tight.
- On a phone the 8-column grid scrolls sideways; the edge shadows from the scroll-cue work (#38) show it.

## graph-canvas

The SVG graph's states already come from `data-viz` on nodes and edges. graph-canvas (W12 to W14) does not exist yet. Its default style API is to read the same `--tk-viz-*` encoding tokens, so the side-by-side check belongs to that task.

## Effect on the Step Tutor

Narration is unchanged, so the published grid explanations keep their fingerprint. The step facts now include the queue labels, and no grid rows are in the judge calibration set or the eval sample, so nothing needs a paid re-run.
