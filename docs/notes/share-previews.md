# Share previews

A shared link shows a preview of the **exact step** it points at, not the generic algorithm card, while the algorithm pages stay static.

## The problem

Link previews (Slack, X, LinkedIn, iMessage) read `og:image` from the HTML of the shared URL. The algorithm pages are prerendered, so their HTML is the same for every query string: every shared step got the same generic card. Reading the query in `generateMetadata` would fix that, but it makes every algorithm page render per request. That is the trade-off D45 already turned down for the CSP.

## The approach

Two small dynamic routes beside the static pages:

| Route                                        | What it returns                                                                                                                                                                                                                                                                                                            |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/s/<topic>/<algo>?values=…&target=…&step=N` | A tiny HTML page with Open Graph and Twitter tags for that step (title "Bubble sort, step 3 of 18", the step's narration as the description, the image below), `noindex`, and a meta refresh plus a link to the static page with the same query. Link previews read the tags; people land on the real page a moment later. |
| `/og/<topic>/<algo>?…`                       | The 1200 × 630 PNG for that step: the same card as the static preview, with the step's narration and the array as it is at that step.                                                                                                                                                                                      |

"Copy link to this step" now copies the `/s/` URL. The algorithm page's own URL (`/sorting/bubble-sort?step=3`) still works as before. It just gets the generic preview when pasted.

### Limits (the plan's)

`lib/share.ts` validates every request before anything is drawn:

- the query is at most **2 KB**, and `step` is a whole number from **1 to 2,000**, within the run's length;
- the values go through the same `parseInput` as the page's input box, with the same per-algorithm limits.

Anything else is redirected (`307`, `no-store`) to the algorithm's **static preview**, built at deploy time. The `x-share-fallback` header says why. An unknown algorithm is a 404.

### Caching

The same query always draws the same picture, so `/og/` responses are `s-maxage=31536000, immutable`, and the `/s/` page likewise. Vercel's CDN answers every repeat, and only a new URL reaches the function. Fallback redirects are not cached, so a rate-limited request can succeed later.

### Per-IP limit

`lib/render-limit.ts` is a token bucket per client IP: 20 drawings a minute, in the function instance's memory, with a bounded LRU of 10,000 IPs. With the CDN in front, only clients generating new URLs in a loop are affected, and they get the static preview, not an error.

It's per instance, not global. A determined client spread across instances gets more. The stronger option is a Vercel WAF rate-limit rule on `/og/*`. That changes the project's firewall settings, so it's left to the owner. The IP comes from `x-forwarded-for` or `x-real-ip`, which Vercel sets itself.

### Safety

Only values that passed `parseInput` are written back. The query is rebuilt from parsed values with unknown keys dropped, and every string in the HTML is escaped. A test sends `"><script>…` and checks that it never reaches the page.

## Alternatives rejected

| Alternative                                                     | Why not                                                                            |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `generateMetadata` reading `searchParams` on the algorithm page | Makes every algorithm page dynamic (D45's reason).                                 |
| Pre-rendering images for every step                             | Default inputs only, thousands of images, and still nothing for custom inputs.     |
| Returning 429 when rate-limited                                 | A link preview with no image is worse than the generic one.                        |
| A server-side 302 from `/s/` to the page                        | Some preview bots follow redirects and would read the page's generic tags instead. |

## Tests

`tests/share-previews.spec.ts`:

- a valid URL renders that step as a cached PNG, and different steps give different images;
- oversized, out-of-range, past-the-end and unparseable queries get the static preview (the plan's done-when);
- unknown algorithms are a 404;
- the share page carries the step's tags and sends a browser to the page at that step;
- unknown keys and injected HTML never reach the page;
- the 21st new drawing from one IP within a minute falls back.
