/**
 * A share link: `/s/<topic>/<algo>?values=…&step=N`. Link previews (Slack, X, LinkedIn…) read its
 * Open Graph tags, which point at the image for this exact step; people are sent straight on to
 * the static algorithm page with the same query. Keeping this route separate keeps the algorithm
 * pages static (docs/notes/share-previews.md).
 */
import { SITE_NAME, SITE_URL } from "../../../../lib/site";
import { escapeHtml, parseShare } from "../../../../lib/share";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ topic: string; algo: string }> },
) {
  const { topic, algo } = await params;
  const share = parseShare(topic, algo, new URL(request.url).search);
  if (!share.def) return new Response("Not found", { status: 404 });

  // Only re-serialised, validated values ever reach the HTML.
  const query = share.ok && share.query ? `?${share.query}` : "";
  // Absolute for link previews; relative for the person, who is already on this origin.
  const pagePath = `/${topic}/${algo}${query}`;
  const page = `${SITE_URL}${pagePath}`;
  const image = share.ok
    ? `${SITE_URL}/og/${topic}/${algo}${query}`
    : `${SITE_URL}/${topic}/${algo}/opengraph-image`;
  const title = share.ok
    ? `${share.def.meta.title}, step ${share.step} of ${share.steps}`
    : share.def.meta.title;
  const description = share.ok ? share.current.narration : share.def.summary;

  const e = escapeHtml;
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${e(title)} · ${e(SITE_NAME)}</title>
<meta name="robots" content="noindex">
<link rel="canonical" href="${e(page)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${e(SITE_NAME)}">
<meta property="og:title" content="${e(title)}">
<meta property="og:description" content="${e(description)}">
<meta property="og:url" content="${e(page)}">
<meta property="og:image" content="${e(image)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta http-equiv="refresh" content="0; url=${e(pagePath)}">
</head>
<body>
<p><a href="${e(pagePath)}">${e(title)}</a></p>
</body>
</html>`;

  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "public, max-age=3600, s-maxage=31536000, immutable",
    },
  });
}
