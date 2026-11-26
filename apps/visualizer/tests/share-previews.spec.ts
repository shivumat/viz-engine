/**
 * Share previews (docs/notes/share-previews.md). The W9 done-when: an oversized URL gets the
 * static preview and a valid one renders that step.
 */
import { expect, test } from "@playwright/test";

const BUBBLE = "/sorting/bubble-sort";

test("a valid share URL draws that step, cached by the CDN", async ({ request }) => {
  const res = await request.get(`/og${BUBBLE}?values=5,1,4,2,8&step=3`, { maxRedirects: 0 });
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("image/png");
  expect(res.headers()["cache-control"]).toContain("s-maxage=31536000");
  const png = await res.body();
  expect(png.subarray(1, 4).toString()).toBe("PNG");

  // A different step is a different picture.
  const other = await (
    await request.get(`/og${BUBBLE}?values=5,1,4,2,8&step=4`, { maxRedirects: 0 })
  ).body();
  expect(Buffer.compare(png, other)).not.toBe(0);
});

test("an oversized or invalid share URL gets the static preview", async ({ request }) => {
  const oversized = `/og${BUBBLE}?values=${"1,".repeat(1100)}1`; // over 2 KB of query
  const cases: [string, RegExp][] = [
    [oversized, /2 KB/],
    [`/og${BUBBLE}?step=2001`, /2,000/],
    [`/og${BUBBLE}?step=abc`, /whole number/],
    [`/og${BUBBLE}?step=99999999`, /2,000/],
    [`/og${BUBBLE}?step=1999`, /past the end/],
    [`/og${BUBBLE}?values=a,b,c`, /./],
  ];
  for (const [path, reason] of cases) {
    const res = await request.get(path, { maxRedirects: 0 });
    expect(res.status(), path.slice(0, 60)).toBe(307);
    expect(res.headers()["location"]).toBe(`${BUBBLE}/opengraph-image`);
    expect(res.headers()["x-share-fallback"]).toMatch(reason);
    expect(res.headers()["cache-control"]).toBe("no-store");
  }
  // The fallback itself is the static image built at deploy time.
  const fallback = await request.get(`${BUBBLE}/opengraph-image`);
  expect(fallback.status()).toBe(200);
  expect(fallback.headers()["content-type"]).toBe("image/png");
});

test("an unknown algorithm is a 404, not a fallback", async ({ request }) => {
  expect((await request.get("/og/sorting/not-real?step=2", { maxRedirects: 0 })).status()).toBe(
    404,
  );
  expect((await request.get("/s/sorting/not-real", { maxRedirects: 0 })).status()).toBe(404);
});

test("the share page points link previews at this step and sends people to the page", async ({
  request,
  page,
}) => {
  const res = await request.get(`/s${BUBBLE}?values=5,1,4,2,8&step=3&utm=x`);
  expect(res.status()).toBe(200);
  const html = await res.text();
  const meta = (property: string) =>
    new RegExp(`<meta (?:property|name)="${property}" content="([^"]*)"`)
      .exec(html)?.[1]
      ?.replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)));
  expect(meta("og:image")).toMatch(/\/og\/sorting\/bubble-sort\?values=5%2C1%2C4%2C2%2C8&step=3$/);
  expect(meta("og:title")).toMatch(/^Bubble sort, step 3 of \d+$/);
  expect(meta("og:description")?.length).toBeGreaterThan(10);
  expect(meta("twitter:card")).toBe("summary_large_image");
  expect(meta("robots")).toBe("noindex");
  // Only the known keys survive into the HTML.
  expect(html).not.toContain("utm");

  await page.goto(`/s${BUBBLE}?values=5,1,4,2,8&step=3`);
  await expect(page).toHaveURL(/\/sorting\/bubble-sort\?values=5%2C1%2C4%2C2%2C8&step=3$/);
  await page.locator(".vz-bench[data-ready]").waitFor();
  await expect(page.getByRole("slider", { name: "Step" })).toHaveAttribute(
    "aria-valuetext",
    /^Step 3 of/,
  );
});

test("a hostile query never reaches the share page's HTML", async ({ request }) => {
  const evil = encodeURIComponent('"><script>alert(1)</script>');
  const html = await (await request.get(`/s${BUBBLE}?values=${evil}&step=2`)).text();
  expect(html).not.toContain("<script>");
  expect(html).not.toContain("alert(1)");
});

test("one client drawing new previews in a loop is sent to the static one after 20", async ({
  request,
}) => {
  const ip = { "x-forwarded-for": "203.0.113.77" }; // documentation range; this test's own bucket
  const statuses: number[] = [];
  for (let i = 0; i < 24; i++) {
    const res = await request.get(`/og${BUBBLE}?values=5,1,4,2,${10 + i}&step=2`, {
      headers: ip,
      maxRedirects: 0,
    });
    statuses.push(res.status());
    if (res.status() === 307) expect(res.headers()["x-share-fallback"]).toBe("rate-limited");
  }
  expect(statuses.slice(0, 20).every((s) => s === 200)).toBe(true);
  expect(statuses.slice(20).every((s) => s === 307)).toBe(true);
});
