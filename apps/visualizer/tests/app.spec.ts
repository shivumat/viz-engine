import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const pages = ["/", "/sorting/bubble-sort", "/sorting/merge-sort"];
const viewports = [
  { name: "mobile", width: 390, height: 844 },
  { name: "desktop", width: 1440, height: 900 },
] as const;

for (const path of pages) {
  for (const vp of viewports) {
    for (const scheme of ["light", "dark"] as const) {
      test(`${path} ${vp.name} ${scheme}`, async ({ page }) => {
        await page.setViewportSize(vp);
        await page.emulateMedia({ colorScheme: scheme });
        await page.goto(path === "/" ? path : `${path}?step=3`);
        await page.evaluate(() => document.fonts.ready);
        const results = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
          .analyze();
        const bad = results.violations.filter(
          (v) => v.impact === "serious" || v.impact === "critical",
        );
        expect(
          bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`),
        ).toEqual([]);
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
        ).toBeLessThanOrEqual(0);
        const name = path === "/" ? "home" : path.split("/").at(-1);
        await page.screenshot({
          path: `test-results/shots/${name}-${vp.name}-${scheme}.png`,
          fullPage: true,
        });
      });
    }
  }
}

test("keyboard steps, the URL is shareable, and a shared link opens on its step", async ({
  page,
}) => {
  await page.goto("/sorting/bubble-sort");
  await page.locator(".vz-stage[data-ready]").waitFor();
  await expect(page.getByText(/^Step 1 of \d+$/)).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText(/^Step 3 of/)).toBeVisible();
  await expect(page).toHaveURL(/\?step=3$/);
  await page.keyboard.press("End");
  await expect(page.locator(".vr-narration")).toHaveText(/The array is sorted: 1, 2, 3, 4, 5, 8\./);
  await page.keyboard.press("Home");
  await expect(page).not.toHaveURL(/step=/);

  await page.goto("/sorting/merge-sort?step=5");
  await page.locator(".vz-stage[data-ready]").waitFor();
  await expect(page.getByText(/^Step 5 of/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Previous" })).toBeEnabled();
});

test("home links to every algorithm and unknown pages 404", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: /Merge sort/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Merge sort");
  const res = await page.goto("/sorting/not-real");
  expect(res?.status()).toBe(404);
});
