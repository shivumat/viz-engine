import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const viewports = [
  { name: "mobile", width: 390, height: 844 },
  { name: "desktop", width: 1440, height: 900 },
] as const;

for (const vp of viewports) {
  for (const theme of ["light", "dark"] as const) {
    for (const algo of ["bubble-sort", "binary-search", "merge-sort"]) {
      test(`${algo} ${vp.name} ${theme}: axe clean, no sideways page scroll`, async ({ page }) => {
        await page.setViewportSize(vp);
        await page.emulateMedia({ colorScheme: theme });
        await page.goto(`/?theme=${theme}&algo=${algo}&step=2`);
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
        await page.screenshot({
          path: `test-results/shots/${algo}-${vp.name}-${theme}.png`,
          fullPage: true,
        });
      });
    }
  }
}

test("panels and the text alternative follow the step", async ({ page }) => {
  await page.goto("/?algo=binary-search&step=0");
  const figure = page.getByRole("figure", { name: "Array" });
  const code = page.locator(".vr-code-line[aria-current='step']");

  await expect(page.locator(".vr-narration")).toHaveText(/lo starts at index 0/);
  await expect(code).toContainText("let lo = 0");
  await expect(figure).toHaveAccessibleDescription(/Pointers lo at index 0 and hi at index 5/);

  await page.getByRole("button", { name: "Next" }).click();
  await expect(code).toContainText("const mid");
  await expect(figure).toHaveAccessibleDescription(/Comparing index 2 \(5\)/);
  await expect(page.locator(".vr-vars-panel")).toContainText("was —");

  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.locator(".vr-cost-panel")).toContainText("+2");
  await expect(page.locator(".vr-vars-panel")).toContainText("was 0");

  await page.getByRole("button", { name: "Previous" }).click();
  await expect(code).toContainText("const mid");
  await expect(page.getByText("Step 2 of 7")).toBeVisible();
});

test("controls are reachable by keyboard and the array scroller is focusable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?algo=merge-sort");
  const scroller = page.getByRole("group", { name: "Array, scrolls sideways" });
  await scroller.focus();
  await expect(scroller).toBeFocused();
  await page.getByRole("button", { name: "Next" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Step 2 of")).toBeVisible();
});
