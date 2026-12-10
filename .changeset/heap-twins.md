---
"@shivumat/viz-react": minor
"@shivumat/viz-algorithms": minor
---

Twinned scene nodes: `SceneView` takes a `twins` map, and the twinned nodes become focusable and named. Hovering or focusing one rings it and its twin. `heapTwins(scene)` pairs each heap tree node with its array cell, and the heap scene lists the whole tree before the array, so keyboard focus walks the tree first.
