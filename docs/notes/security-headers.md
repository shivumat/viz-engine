# Security headers

Set for every route in `apps/visualizer/next.config.ts` from [`lib/security-headers.ts`](../../apps/visualizer/lib/security-headers.ts). Tested in `tests/security-headers.spec.ts`.

## What is sent

| Header                       | Value                                                                                                                                                                                                                                                                                                                                      | Why                                                                                                                        |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| `Content-Security-Policy`    | `default-src 'self'`; `script-src 'self' 'unsafe-inline'`; `style-src 'self' 'unsafe-inline'`; `img-src 'self' data: blob:`; `font-src`, `connect-src`, `media-src`, `worker-src`, `manifest-src 'self'`; `object-src 'none'`; `base-uri 'self'`; `form-action 'self'`; `frame-ancestors 'none'`; `upgrade-insecure-requests` (HTTPS only) | Everything the site loads comes from its own origin (fonts are self-hosted, analytics is served from `/_vercel/insights`). |
| `Strict-Transport-Security`  | `max-age=63072000; includeSubDomains` (HTTPS only)                                                                                                                                                                                                                                                                                         | Two years. Not submitted to the preload list, which is slow to undo.                                                       |
| `X-Frame-Options`            | `DENY`                                                                                                                                                                                                                                                                                                                                     | Older browsers that ignore `frame-ancestors`.                                                                              |
| `X-Content-Type-Options`     | `nosniff`                                                                                                                                                                                                                                                                                                                                  |                                                                                                                            |
| `Referrer-Policy`            | `strict-origin-when-cross-origin`                                                                                                                                                                                                                                                                                                          | Share URLs carry the input and step; other sites see only the origin.                                                      |
| `Permissions-Policy`         | camera, microphone, geolocation and payment off                                                                                                                                                                                                                                                                                            | The site uses none of them.                                                                                                |
| `Cross-Origin-Opener-Policy` | `same-origin`                                                                                                                                                                                                                                                                                                                              |                                                                                                                            |

`/embed/*` is the one route meant to be framed by other sites: it gets `frame-ancestors *` and no `X-Frame-Options`, with every other header the same. The two header rules match disjoint paths (`/((?!embed$|embed/).*)` and `/embed/:path*`), so no rule has to override another, and `/embedded` is not mistaken for the embed route.

## Why the CSP has no nonce

The plan asked for a nonce-based CSP. With Next 16, a nonce makes every page render per request: no static pages, no CDN cache, slower first loads and more serverless usage. That's a poor fit for a static site at launch. **The owner chose the static policy (26 Nov, recorded as D45).**

The cost is `'unsafe-inline'` in `script-src`. Next's hydration data is written as inline scripts. The test proves it: removing `'unsafe-inline'` makes the "no CSP violation" test fail on the first page load. What remains strict:

- no script from any other origin, and no `eval`;
- no plugins;
- no `<base>` hijacking;
- forms post only here;
- no framing.

The site has no accounts, no stored user content and no secrets in the page. Its one input, the share URL, is parsed and rendered through React, which escapes it.

**Revisit** if Next's hash-based CSP (`experimental.sri`) covers the inline hydration scripts, or if the site ever renders user-submitted HTML.

## Tests

- **Every header, exactly, on `/`, `/sorting/bubble-sort` and `/sorting/compare`.** HSTS is checked absent there, because `next start` serves plain HTTP.
- **`/embed/…`** may be framed; `/embedded` may not.
- **No CSP violations** while the app loads, steps forwards and back, and moves between pages. The test listens for `securitypolicyviolation` events and console reports. Checked against a policy without `'unsafe-inline'`, it fails as it should.
