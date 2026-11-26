/**
 * Per-IP limit on drawing share previews: a token bucket per IP, in this function instance's
 * memory. The CDN answers repeats of the same URL, so only new URLs reach the function; this
 * stops one client from generating new ones in a loop. Per instance, not global: a WAF rate
 * rule in Vercel would be global (docs/notes/share-previews.md).
 */
const CAPACITY = 20;
const REFILL_PER_SEC = 20 / 60; // 20 a minute
const MAX_TRACKED = 10_000;

const buckets = new Map<string, { tokens: number; at: number }>();

/** The client's IP as the platform reports it, or "unknown". */
export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip") || "unknown";
}

/** True if this IP may draw one more preview now. */
export function takeRender(ip: string, now = Date.now()): boolean {
  const b = buckets.get(ip) ?? { tokens: CAPACITY, at: now };
  b.tokens = Math.min(CAPACITY, b.tokens + (Math.max(0, now - b.at) / 1000) * REFILL_PER_SEC);
  b.at = now;
  // Re-insert so the map stays in least-recently-used order, then drop the oldest if too big.
  buckets.delete(ip);
  buckets.set(ip, b);
  if (buckets.size > MAX_TRACKED) {
    const oldest = buckets.keys().next().value;
    if (oldest !== undefined) buckets.delete(oldest);
  }
  if (b.tokens < 1) return false;
  b.tokens -= 1;
  return true;
}
