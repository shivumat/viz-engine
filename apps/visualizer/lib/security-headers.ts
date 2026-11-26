/**
 * Security headers for every route (docs/notes/security-headers.md).
 *
 * Static CSP, no nonce (owner decision, 26 Nov): a nonce would make every page render per request,
 * giving up static pages and the CDN cache. Everything loads from this origin, so every directive
 * is 'self'. The one loosening is 'unsafe-inline' for scripts and styles: Next's inline hydration
 * scripts and React's style attributes need it.
 *
 * Framing: no page may be framed (frame-ancestors 'none', X-Frame-Options DENY), except /embed,
 * which exists to be framed by other sites.
 */

export interface HeaderOptions {
  /** `next dev` needs 'unsafe-eval' for its hot reload. */
  dev: boolean;
  /** Served over HTTPS (Vercel): ask browsers to upgrade any http subresource. */
  https: boolean;
}

interface Header {
  key: string;
  value: string;
}

export function contentSecurityPolicy(options: HeaderOptions & { frameable: boolean }): string {
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${options.dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self'",
    "media-src 'self'",
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    `frame-ancestors ${options.frameable ? "*" : "'none'"}`,
    ...(options.https ? ["upgrade-insecure-requests"] : []),
  ];
  return directives.join("; ");
}

function common(options: HeaderOptions): Header[] {
  return [
    // Two years; subdomains too. Not on the preload list: that is a separate, slow-to-undo step.
    ...(options.https
      ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]
      : []),
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ];
}

/**
 * The `headers()` entries for next.config.ts. The two sources never overlap, so no header has to
 * override another: every route except /embed gets the deny rules, /embed gets the frameable CSP.
 */
export function securityHeaders(options: HeaderOptions) {
  return [
    {
      source: "/((?!embed$|embed/).*)",
      headers: [
        ...common(options),
        { key: "X-Frame-Options", value: "DENY" },
        {
          key: "Content-Security-Policy",
          value: contentSecurityPolicy({ ...options, frameable: false }),
        },
      ],
    },
    {
      // X-Frame-Options has no "anyone" value, so here frame-ancestors alone decides.
      source: "/embed/:path*",
      headers: [
        ...common(options),
        {
          key: "Content-Security-Policy",
          value: contentSecurityPolicy({ ...options, frameable: true }),
        },
      ],
    },
  ];
}
