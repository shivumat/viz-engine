# Visualizer analytics (PM week-1 spec)

**Question:** do people actually step through algorithms, or do they press Play and leave? The Visualizer's whole bet is that looking back at a step teaches more than watching.

## Events

Sent through Vercel Web Analytics via `lib/analytics.ts`, which is the only file to change if the provider changes.

| Event                | When                                                                       | Data                                                        |
| -------------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `session_start`      | Once per browser session (sessionStorage)                                  | `entry` (route, or `home`), `device` (`touch` or `pointer`) |
| `play_or_step`       | Once per algorithm page view: Play, or a forward step                      | `algo`                                                      |
| `step_back_or_scrub` | Once per algorithm page view: a backward step, or dragging the trace strip | `algo`                                                      |
| `share_created`      | "Copy link to this step" succeeded                                         | `algo`, `step`                                              |
| `tutor_opened`       | The Step Tutor panel opened                                                | `algo`                                                      |

The step a shared `?step=` link opens at doesn't count as movement. The once-per-page caps keep a long session from swamping the ratio.

## Activation

`activation = sessions with ≥1 step_back_or_scrub ÷ sessions with ≥1 play_or_step`

That's people who went back to look again, out of people who started moving. Segment it by `entry` (the home page vs a shared algorithm link) and `device` (touch vs pointer).

## Privacy

- No cookies, no IDs, no free text.
- Page views carry the route, referrer, country, browser, OS and device type. Vercel's visitor hash is discarded after 24 hours.
- Browsers sending Do Not Track or Global Privacy Control send nothing: page views are dropped in `beforeSend`, and events are skipped in `vizEvent`.
- The footer says this and links to https://www.shivumat.me/privacy.

## Caveats

- Custom events are stored only on Vercel plans that include them. On Hobby, page views work and custom events are accepted but not shown. Check the project's Analytics tab after deploying, and move to another cookieless provider through `lib/analytics.ts` if needed.
- `<Analytics>` hydrates inside a Suspense boundary, so `vizEvent` creates the same `window.va` queue stub the library creates. Without it, `session_start` was silently dropped. A test covers this.
