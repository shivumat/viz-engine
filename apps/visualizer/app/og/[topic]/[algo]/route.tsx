/**
 * The preview image for one shared step: `/og/<topic>/<algo>?values=…&step=N`.
 * Invalid, oversized or rate-limited requests are redirected to the algorithm's static preview.
 * A drawn image is cached by the CDN for a year: the same query always draws the same picture.
 */
import { TOPICS, type StageState } from "../../../../lib/catalog";
import { ogImage } from "../../../../lib/og";
import { clientIp, takeRender } from "../../../../lib/render-limit";
import { parseShare } from "../../../../lib/share";

const FOREVER = "public, max-age=86400, s-maxage=31536000, immutable";

const isArray = (s: StageState): s is StageState & { array: number[] } =>
  "array" in s && Array.isArray((s as { array?: unknown }).array);

export async function GET(
  request: Request,
  { params }: { params: Promise<{ topic: string; algo: string }> },
) {
  const { topic, algo } = await params;
  const url = new URL(request.url);
  const share = parseShare(topic, algo, url.search);

  if (!share.ok || !takeRender(clientIp(request.headers))) {
    if (!share.def) return new Response("Not found", { status: 404 });
    return fallback(topic, algo, share.ok ? "rate-limited" : share.reason);
  }

  const { def, current, step, steps } = share;
  try {
    const image = await ogImage({
      context: `DSA Visualizer · ${TOPICS[topic]?.title ?? topic}`,
      title: `${def.meta.title}, step ${step} of ${steps}`,
      summary: current.narration,
      meta: `${def.meta.complexity.time} time`,
      bars: isArray(current.state) ? current.state.array : undefined,
    });
    // Draw the whole image here, so a rendering failure is caught below, not mid-stream.
    const png = await image.arrayBuffer();
    return new Response(png, {
      headers: { "content-type": "image/png", "cache-control": FOREVER },
    });
  } catch (error) {
    // A link preview with the generic card beats a broken image.
    console.error("share preview failed to draw", error);
    return fallback(topic, algo, "render-error");
  }
}

function fallback(topic: string, algo: string, reason: string) {
  // The static preview, built at deploy time. Not cached: a rate-limited request may succeed
  // later, and an invalid one costs only this redirect.
  return new Response(null, {
    status: 307,
    headers: {
      location: `/${topic}/${algo}/opengraph-image`,
      "cache-control": "no-store",
      "x-share-fallback": reason,
    },
  });
}
