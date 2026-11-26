/**
 * Security headers (docs/notes/security-headers.md): every header on three routes, the /embed
 * framing exception, and no CSP violations while the app loads and runs.
 */
import { expect, test, type Page } from "@playwright/test";

const ROUTES = ["/", "/sorting/bubble-sort", "/sorting/compare"];

const EXPECTED: Record<string, string> = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=()",
  "cross-origin-opener-policy": "same-origin",
  "x-frame-options": "DENY",
};

/** CSP directives as a map, so the test reads one directive at a time. */
function directives(csp: string | undefined): Map<string, string> {
  const map = new Map<string, string>();
  for (const part of (csp ?? "").split(";")) {
    const [name, ...values] = part.trim().split(/\s+/);
    if (name) map.set(name, values.join(" "));
  }
  return map;
}

/** Collects CSP violations the page reports, from the DOM event and the console. */
async function watchViolations(page: Page): Promise<string[]> {
  const violations: string[] = [];
  page.on("console", (msg) => {
    if (/Content Security Policy/i.test(msg.text())) violations.push(msg.text());
  });
  await page.exposeFunction("__cspViolation", (v: string) => violations.push(v));
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) => {
      (window as unknown as { __cspViolation: (v: string) => void }).__cspViolation(
        `${e.violatedDirective} blocked ${e.blockedURI}`,
      );
    });
  });
  return violations;
}

for (const route of ROUTES) {
  test(`security headers on ${route}`, async ({ request }) => {
    const res = await request.get(route);
    expect(res.status()).toBe(200);
    const headers = res.headers();
    for (const [name, value] of Object.entries(EXPECTED)) {
      expect(headers[name], name).toBe(value);
    }
    const csp = directives(headers["content-security-policy"]);
    expect(csp.get("default-src")).toBe("'self'");
    expect(csp.get("script-src")).toBe("'self' 'unsafe-inline'");
    expect(csp.get("object-src")).toBe("'none'");
    expect(csp.get("base-uri")).toBe("'self'");
    expect(csp.get("form-action")).toBe("'self'");
    expect(csp.get("frame-ancestors")).toBe("'none'");
    expect(csp.get("connect-src")).toBe("'self'");
    // HSTS and upgrade-insecure-requests are HTTPS-only (Vercel); `next start` here is HTTP.
    expect(headers["strict-transport-security"]).toBeUndefined();
    expect(headers["x-powered-by"]).toBeUndefined();
  });
}

test("/embed may be framed by any site; nothing else may", async ({ request }) => {
  const embed = (await request.get("/embed/sorting/bubble-sort")).headers();
  expect(directives(embed["content-security-policy"]).get("frame-ancestors")).toBe("*");
  expect(embed["x-frame-options"]).toBeUndefined();
  expect(embed["x-content-type-options"]).toBe("nosniff");

  // A path that only starts with "embed" is not the embed route.
  const lookalike = (await request.get("/embedded")).headers();
  expect(lookalike["x-frame-options"]).toBe("DENY");
});

test("the app loads and runs with no CSP violation", async ({ page }) => {
  const violations = await watchViolations(page);
  await page.goto("/sorting/bubble-sort");
  await page.getByRole("button", { name: "Next step" }).click();
  await page.getByRole("button", { name: "Previous step" }).click();
  await page.goto("/sorting/compare");
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  expect(violations).toEqual([]);
});
