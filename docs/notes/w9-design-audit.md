# Week-9 design audit (10 Dec 2026)

Impeccable audit of the Visualizer home, two algorithm pages (merge sort, Dijkstra) and shivumat.me's home and /work, against production. Method: the Impeccable detector at 1280×800 and 390×844; Playwright in Chrome at 390 and 1440, light and dark, with axe, a horizontal-overflow check and a tap-target scan (under 24 px); a JavaScript-disabled load at 390; screenshots of every case.

## Score

| # | Dimension | Score | Key finding |
| - | --------- | ----- | ----------- |
| 1 | Accessibility | 3 | axe: 0 serious; 1 minor role error on /work tabs (fixed) |
| 2 | Performance | 3 | Home CLS 0.13 on phones from a font-swap wrap (fixed); fonts 139 KB against a 120 KB budget (open) |
| 3 | Theming | 4 | Colours from `@shivumat/tokens` moods in both themes |
| 4 | Responsive | 3 | No horizontal overflow anywhere; the phone page-jump was the one High (fixed) |
| 5 | Implementation integrity | 3 | Detector hits are mostly the briefs' own choices (below) |
| | **Total** | **16/20** | Good |

## Findings

| Severity | Finding | Where | Status |
| -------- | ------- | ----- | ------ |
| **High** | On a phone the algorithm page jumped 636 px down to the code panel about 300 ms after load, and again on every step: the title and input were scrolled away. `scrollIntoView` on the current code line scrolled the window as well as the panel. | `packages/viz-react/src/panels.tsx` (CodePanel) | **Fixed:** `revealInBox` scrolls only the panel's own box; tests added. Verified on a local build: scrollY stays 0 on load and while stepping. |
| Medium | The Visualizer home shifted 37 px on phones about 150 ms after load (CLS 0.13 at 390 px). The bold title fits one line in the metric-matched fallback font (sized from the 400 weight) but wraps in Plex, so the font swap pushed the lede, actions and hero bench down. Hit 375 to 394 px viewports, most iPhones. | `apps/visualizer/app/globals.css` (`.vz-hero-title`) | **Fixed:** below 25 rem the title is capped at 10.5 em, so it wraps the same in both fonts. CLS is now 0 at 390 and 393 px and 0.0005 at 375. Algorithm pages measured 0 to 0.018 (Dijkstra at 375, same cause on a longer title): within budget, left. |
| Medium | Footer text sat flush to the viewport edge below 64 rem: the footer had no inline padding while the header and main did. | `apps/visualizer/app/globals.css` (`.vz-footer`) | **Fixed:** same max width and gutters as `.vz-main` (16 px at 390). |
| Medium | `/work` (home page case studies) put `role="tabpanel"` on an `<article>`, which ARIA in HTML doesn't allow (axe `aria-allowed-role`). | portfolio `components/site/Work.tsx` | **Fixed:** the enhanced tabs render a `div`; without JavaScript it stays an `article`. |
| Medium | The Layers view keeps a 560 px minimum so its labels stay readable, so on a phone it scrolls sideways, with nothing showing that it does; at step 1 the empty depth rows also take about 300 px above the controls. | `packages/viz-react/src/LayersView.tsx` (`.vr-array-scroll` wrapper) | Open: add an edge fade and a "scroll sideways" caption when the figure overflows; collapse empty depth rows on phones. |
| Medium | With JavaScript off, an algorithm page shows its title, summary and values, but the stage is empty and the transport buttons render as if they work. | `apps/visualizer/components/AlgorithmBench.tsx` | Open: part of the V-19 reading-section task (server-rendered step 0); hide the transport under `<noscript>` or render it inert. |
| Low | The roles line under the home page name is joined with middle dots, and says "Fullstack" where the rest of the site says "full-stack". | portfolio `components/site/Hero.tsx:20`, `lib/data.ts:103` | Open: owner's copy. |
| Low | "All algorithms" breadcrumb is 18 px tall: under 24 px, but it passes WCAG 2.5.8's spacing exception (no other target nearby). | `apps/visualizer/app/[topic]/[algo]/page.tsx` | Keep; pad it if the crumbs ever gain neighbours. |

## Detector hits that are the brief, not defects

- **Cream palette** (every page): riso and marginalia are newsprint moods by decision (D40).
- **Hard offset shadow** on the home page case-study panel: riso's second-ink misregistration.
- **Spring easing** `cubic-bezier(.34, 1.4, .64, 1)`: the tokens' `--tk-ease-spring`, used for view transitions.
- **Nested cards** in the Tutor panel and the speed control: instrument panels on the bench, which is the Visualizer's own layout.

## What works

No horizontal overflow at 390 or 1440 on any page; axe finds nothing serious or critical; every page has its heading and text without JavaScript (the Visualizer home has 11.5K characters); keyboard focus survives the transport ends (fixed in #29); /work reads cleanly in both themes.
