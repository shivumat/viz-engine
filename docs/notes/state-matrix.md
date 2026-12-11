# State matrix

Every state a Visualizer control can be in, what the person sees, what a screen reader hears, and the
test that holds it. Screenshots are at 390 px, light scheme, reduced motion, from a production build;
they live in `docs/media/states/`. Add a row when a control gains a state.

## Share flow (design W4)

| State                                                              | What shows                                                                                                                                                    | Screen reader                                                       | Test (`apps/visualizer/tests/app.spec.ts`)                                     | Screenshot                                                 |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| Idle                                                               | "Copy link to this step" in the bench toolbar                                                                                                                 | Button name                                                         | analytics: "session_start once, … share and tutor"                             | [share-idle](../media/states/share-idle.png)               |
| Copied                                                             | The button reads "Link copied"; the clipboard holds `/s/<topic>/<algo>?…&step=N`, the link whose preview shows this step                                      | Status: "Link to this step copied."                                 | Same test: checks the label and the clipboard                                  | [share-copied](../media/states/share-copied.png)           |
| Copy refused (no clipboard permission, insecure context)           | The button reads "Couldn't copy: use the address bar"; the address bar always carries the step                                                                | Status: "Couldn't copy. The address bar has the link to this step." | "a copy the browser refuses says so on the button, not only to screen readers" | [share-copy-failed](../media/states/share-copy-failed.png) |
| Link input invalid (`?values=3,x,5`)                               | Default run on step 1, with a note under the input summary: why, and the field error the input form would give                                                | Status note                                                         | "a link it can't use says why, opens on the default, and drops the bad part"   | [link-bad-input](../media/states/link-bad-input.png)       |
| Link step outside the run (`?step=9999`)                           | The link's input, on step 1, with a note giving the run's step range                                                                                          | Status note                                                         | Same test                                                                      | [link-bad-step](../media/states/link-bad-step.png)         |
| Link oversized (query over 2 KB, `SHARE_LIMITS` in `lib/share.ts`) | Default run on step 1, with a note that the link was longer than any run needs                                                                                | Status note                                                         | Same test                                                                      | [link-too-long](../media/states/link-too-long.png)         |
| Canonical clean link                                               | Algorithm pages declare `<link rel="canonical">` without the query; `/s/…` share pages are `noindex` and point canonical at the page with its validated query | n/a                                                                 | "SEO: sitemap lists every page, pages carry OG images, canonical and JSON-LD"  | n/a (markup)                                               |

In the three link states the bad keys are removed from the address bar, so copying the link again
doesn't pass the problem on. The note clears as soon as the person runs their own input. Link
previews for the same bad links fall back to the algorithm's static image (`parseShare`,
`docs/notes/share-previews.md`).

## Topics 1–6 (design W6)

Reviewed 11 Dec against a production build, at 390 px, light, reduced motion: every algorithm in
complexity, arrays, sorting, searching, two pointers and sliding window (14 pages plus sorting
compare) was driven through an empty, blank, malformed, one-value and out-of-range input, and its
tutor through a slow, failed and missing explanations file. One algorithm per topic is pictured;
the others behave the same, from the same components.

| State   | What shows                                                                                                                                                                                                                                                                                       | Screen reader                                                           | Held by                                                                        |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Empty   | Running with nothing (or only spaces) keeps the last good run on screen and says what the field takes, under the actions. The field gets a dashed error border, so the state doesn't rest on colour.                                                                                             | `role="alert"` message; the field is `aria-invalid` and described by it | "dynamic array: an empty or over-long run says what it takes…"                 |
| Invalid | The same place names the bad token (`"x" is not a whole number…`) or the range (`Enter a window size from 1 to 3.`, `Use a number from 0 to 2000.`). A bad target or window marks that field, not the values.                                                                                    | As above, on the field at fault                                         | "stack runs your own operations and explains a bad one"                        |
| Loading | Pages are static: the first step, its narration and the controls are in the HTML, so there is no spinner for the run. The tutor fetches only when asked and says "Loading explanations…". The Big-O surface shows its 2D table until the first frame, and stays on it without WebGL or a worker. | Tutor text is in the panel the button controls                          | "tutor states: a slow fetch shows a loading line…"; surface: `SurfaceView.tsx` |
| Error   | A failed tutor fetch says "Couldn't load the explanations." with a Try again button; a missing file says the explanations haven't been written yet. An unknown algorithm URL gets "No algorithm here" with a link to all of them.                                                                | Button name; 404 page heading                                           | "tutor states: a failed fetch… / a missing file…"; `app/not-found.tsx`         |

Runs that find nothing end on a plain last step, never a blank stage: "lo passed hi, so 4 is not in
the array.", "l met r, so no two values add up to 100.", and the sorts say "The array is sorted: …"
for sorted, all-equal and 40-value inputs.

| Topic          | Empty                                                      | Invalid                                                      | Loading (tutor)                                                    | Error (tutor)                                                    |
| -------------- | ---------------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------ | ---------------------------------------------------------------- |
| Complexity     | [big-o-growth](../media/states/complexity-empty.png)       | [big-o-growth](../media/states/complexity-invalid.png)       | [big-o-growth](../media/states/complexity-tutor-loading.png)       | [big-o-growth](../media/states/complexity-tutor-error.png)       |
| Arrays         | [dynamic-array](../media/states/arrays-empty.png)          | [dynamic-array](../media/states/arrays-invalid.png)          | [dynamic-array](../media/states/arrays-tutor-loading.png)          | [dynamic-array](../media/states/arrays-tutor-error.png)          |
| Sorting        | [bubble-sort](../media/states/sorting-empty.png)           | [bubble-sort](../media/states/sorting-invalid.png)           | [bubble-sort](../media/states/sorting-tutor-loading.png)           | [bubble-sort](../media/states/sorting-tutor-error.png)           |
| Searching      | [binary-search](../media/states/searching-empty.png)       | [binary-search](../media/states/searching-invalid.png)       | [binary-search](../media/states/searching-tutor-loading.png)       | [binary-search](../media/states/searching-tutor-error.png)       |
| Two pointers   | [two-sum-sorted](../media/states/two-pointers-empty.png)   | [two-sum-sorted](../media/states/two-pointers-invalid.png)   | [two-sum-sorted](../media/states/two-pointers-tutor-loading.png)   | [two-sum-sorted](../media/states/two-pointers-tutor-error.png)   |
| Sliding window | [max-window-sum](../media/states/sliding-window-empty.png) | [max-window-sum](../media/states/sliding-window-invalid.png) | [max-window-sum](../media/states/sliding-window-tutor-loading.png) | [max-window-sum](../media/states/sliding-window-tutor-error.png) |

Fixed in this review:

- The dynamic array's empty message read "Enter some operations, like: 3, 8, pop, ." (it padded a
  second operation word that doesn't exist). It now lists only real words: "like: 3, 8, pop."
- The dynamic array's hint promised "Up to 20" while the parser took 24 (the stack, queue and heap
  limit). Operation limits are now per kind (`MAX_OPS`), so 21 says "Use at most 20 operations".
- Integer square root answered `-4` with "Enter one whole number, like 30.", though -4 is one. A
  negative number now gets the range, like an over-large one does.
