/**
 * Visual regression (D48). One page of each kind the Visualizer draws, at phone and desktop width,
 * light and dark: 32 screenshots compared against committed baselines.
 *
 * - Baselines come from Linux CI only, inside the Playwright container, never from a dev machine
 *   (fonts and anti-aliasing differ). Locally and in the main e2e job these tests are skipped;
 *   the `visual` CI job runs them with VR=1.
 * - Reduced motion on and CSS animations off, so every shot is a step at rest.
 * - The WebGL canvas is masked: software rendering is not guaranteed to be bit-identical. The
 *   mask covers the canvas's whole box, numbers over it included; the e2e suite checks those
 *   (the formula text, and the pixel colour of the filled column).
 */
import { expect, test } from "@playwright/test";

test.skip(!process.env.VR, "visual baselines are compared on Linux CI only (D48)");

const PAGES = [
  ["home", "/"],
  ["bubble-sort", "/sorting/bubble-sort?step=8"],
  ["merge-sort-layers", "/sorting/merge-sort?step=12"],
  ["dijkstra", "/graphs/dijkstra?step=6"],
  ["min-heap", "/heaps/min-heap?step=4"],
  ["n-queens", "/backtracking/n-queens?step=12"],
  ["knapsack-surface", "/dynamic-programming/knapsack?step=14"],
  ["big-o-surface", "/complexity/big-o-growth?step=9"],
] as const;

const SIZES = [
  ["phone", { width: 390, height: 844 }],
  ["desktop", { width: 1440, height: 900 }],
] as const;

for (const [name, path] of PAGES) {
  for (const [size, viewport] of SIZES) {
    for (const scheme of ["light", "dark"] as const) {
      test(`${name} ${size} ${scheme}`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
        await page.goto(path);
        await page.evaluate(() => document.fonts.ready);
        if (path !== "/") await page.locator(".vz-bench[data-ready]").waitFor();
        // A surface page is only at rest once its first frame and numbers are drawn.
        if (name.endsWith("-surface"))
          await page.locator(".vz-surface[data-status=ready]").waitFor({ timeout: 15_000 });
        await expect(page).toHaveScreenshot(`${name}-${size}-${scheme}.png`, {
          fullPage: true,
          animations: "disabled",
          caret: "hide",
          mask: [page.locator(".vz-surface-canvas")],
          maxDiffPixelRatio: 0.002,
        });
      });
    }
  }
}
