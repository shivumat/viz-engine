# W7 primitive review: linked lists and trees

Checked on 10 Dec 2026 in colour and in greyscale (dark, desktop): reverse a linked list, delete from a linked list and BST delete. States come from `data-viz` on scene nodes and edges, so each one carries a dash as well as a colour.

## Results

| Page                      | What a reader must see                                               | Before                                                                                                      | After                                                                                                                                          |
| ------------------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Reverse a linked list     | Which pointer flips, and prev, curr and next                         | Passes: `compare` is dashed, `change` is dash-dot, and the three pointers have captions                     | No change                                                                                                                                      |
| Delete from a linked list | The predecessor's pointer jumping past the node, then the node going | The step said "point 4.next past it" but still drew 4 → 9; the node simply vanished on the next step        | New step: the node drops below the row (dotted, captioned "delete") and `4.next` is drawn to 1 as a dash-dot `change` edge. Then it is removed |
| BST delete (two children) | Which 80 is the copy and which is the node to remove                 | Two "80" nodes, one dash-dot and one dotted, with no captions: hard to tell apart in greyscale at this size | Captions "copy" and "delete" on the two nodes                                                                                                  |

The dotted `fail` outline is the "dashed ghost" for a deleted node, so no separate ghost primitive is needed.

## Effect on the Step Tutor

The tutor fingerprint covers the step count and narration. The BST change only adds captions, so its explanations stay valid. The list-delete change adds a step, so `public/tutor/linked-lists/linked-list-delete.json` is stale: until it is redone, the panel says "The explanations were written for an earlier version of this algorithm and are being redone". Redoing it is a paid batch run, estimated at about $0.01.

## Not changed

- A one-child BST delete still goes straight from "splice it out" to the final tree, without a relink step. That edge-case path is short, and its narration names both nodes.
- Tidy layout: trees use the existing layered layout, and nothing overlapped in the default inputs.
