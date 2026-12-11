import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { CATALOG } from "../lib/catalog";
import { LAUNCHED } from "../lib/site";

const pages = ["/", "/sorting/compare", ...CATALOG.map(({ meta }) => `/${meta.topic}/${meta.id}`)];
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
        await page.goto(path === "/" ? path : `${path}?step=${path.includes("merge") ? 12 : 3}`);
        await page.evaluate(() => document.fonts.ready);
        // Let the entrance finish first: mid-fade text is half its contrast, and axe sampling it
        // failed about 1 run in 10. Looping animations are left alone.
        if (path !== "/") await page.locator(".vz-bench[data-ready]").first().waitFor();
        await page.evaluate(() =>
          Promise.all(
            document
              .getAnimations()
              .filter((a) => a.effect?.getTiming().iterations !== Infinity)
              .map((a) => a.finished.catch(() => undefined)),
          ),
        );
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
  await page.locator(".vz-bench[data-ready]").waitFor();
  await expect(page.getByRole("slider", { name: "Step" })).toHaveAttribute(
    "aria-valuetext",
    /^Step 1 of/,
  );
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("slider", { name: "Step" })).toHaveAttribute(
    "aria-valuetext",
    /^Step 3 of/,
  );
  await expect(page).toHaveURL(/\?step=3$/);
  await page.keyboard.press("End");
  await expect(page.locator(".vr-narration")).toHaveText(/The array is sorted: 1, 2, 3, 4, 5, 8\./);
  await page.keyboard.press("Home");
  await expect(page).not.toHaveURL(/step=/);

  await page.goto("/sorting/merge-sort?step=5");
  await page.locator(".vz-bench[data-ready]").waitFor();
  await expect(page.getByRole("slider", { name: "Step" })).toHaveAttribute(
    "aria-valuetext",
    /^Step 5 of/,
  );
  await expect(page.getByRole("button", { name: "Previous step" })).toBeEnabled();
});

test("? opens the keyboard sheet, and turning single-key shortcuts off stops them", async ({
  page,
}) => {
  await page.goto("/sorting/bubble-sort");
  await page.locator(".vz-bench[data-ready]").waitFor();
  const step = page.getByRole("slider", { name: "Step" });
  await page.keyboard.press("?");
  const sheet = page.getByRole("dialog", { name: "Keyboard" });
  await expect(sheet).toBeVisible();
  await sheet.getByRole("checkbox").uncheck();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await page.keyboard.press("ArrowRight");
  await expect(step).toHaveAttribute("aria-valuetext", /^Step 1 of/);
  await page.keyboard.press("?");
  await expect(sheet).toBeHidden();
  // The choice is remembered, and the button still opens the sheet to turn them back on.
  await page.reload();
  await page.locator(".vz-bench[data-ready]").waitFor();
  await page.keyboard.press("ArrowRight");
  await expect(step).toHaveAttribute("aria-valuetext", /^Step 1 of/);
  await page.getByRole("button", { name: "Keys" }).click();
  await sheet.getByRole("checkbox").check();
  await page.keyboard.press("Escape");
  await page.keyboard.press("ArrowRight");
  await expect(step).toHaveAttribute("aria-valuetext", /^Step 2 of/);
});

test("home links to every algorithm and unknown pages 404", async ({ page }) => {
  await page.goto("/#topic-sorting");
  await page.getByRole("link", { name: /Merge sort/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Merge sort");
  const res = await page.goto("/sorting/not-real");
  expect(res?.status()).toBe(404);
});

test("Play animates between steps and stops at the end", async ({ page }) => {
  await page.goto("/sorting/bubble-sort");
  await page.locator(".vz-bench[data-ready]").waitFor();
  // Bubble sort asks predict questions while playing (D46); this test is about the animation.
  await page.getByRole("button", { name: "Predictions on" }).click();
  await page.getByRole("button", { name: "Play" }).click();
  // Sample every animation frame for 2 s: some tile must sit between slots (mid-swap).
  const sawMidFlight = await page.evaluate(
    () =>
      new Promise<boolean>((resolve) => {
        const end = performance.now() + 2_000;
        const check = () => {
          const slot = Number(document.querySelector("svg[data-slot]")?.getAttribute("data-slot"));
          const moving = [...document.querySelectorAll("g.vr-bar")].some((el) => {
            const x = Number(/translate\(([-\d.]+)/.exec(el.getAttribute("transform") ?? "")?.[1]);
            return Math.abs(x / slot - Math.round(x / slot)) > 0.05;
          });
          if (moving) resolve(true);
          else if (performance.now() > end) resolve(false);
          else requestAnimationFrame(check);
        };
        requestAnimationFrame(check);
      }),
  );
  expect(sawMidFlight).toBe(true);
  await page.getByRole("button", { name: "Pause" }).click();
  await expect(page.getByRole("button", { name: "Play" })).toBeVisible();
  await page.getByRole("radio", { name: "4×" }).check();
  await page.getByRole("button", { name: "Play" }).click();
  await expect(page.locator(".vr-narration")).toHaveText(/The array is sorted/, {
    timeout: 30_000,
  });
  await expect(page.getByRole("button", { name: "Play" })).toBeVisible();
});

test("every control works by keyboard alone", async ({ page }) => {
  await page.goto("/sorting/merge-sort");
  await page.locator(".vz-bench[data-ready]").waitFor();
  const scrubber = page.getByRole("slider", { name: "Step" });
  await scrubber.focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(scrubber).toHaveAttribute("aria-valuetext", /^Step 3 of/);
  await page.keyboard.press("End");
  await expect(page.locator(".vr-narration")).toHaveText(/The array is sorted/);
  await page.keyboard.press("Home");
  await expect(scrubber).toHaveAttribute("aria-valuetext", /^Step 1 of/);
  await page.keyboard.press("PageUp");
  await expect(scrubber).toHaveAttribute("aria-valuetext", /^Step 11 of/);
  // Buttons: Tab to Next and press Enter.
  await page.getByRole("button", { name: "Next step" }).focus();
  await page.keyboard.press("Enter");
  await expect(scrubber).toHaveAttribute("aria-valuetext", /^Step 12 of/);
  // Space on the page (nothing focused) toggles playback.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("Home");
  await page.keyboard.press(" ");
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  await page.keyboard.press(" ");
  await expect(page.getByRole("button", { name: "Play" })).toBeVisible();
});

test("reduced motion: playback steps without in-between frames", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/sorting/bubble-sort");
  await page.locator(".vz-bench[data-ready]").waitFor();
  await page.getByRole("button", { name: "Play" }).click();
  for (let k = 0; k < 15; k++) {
    const offGrid = await page.locator("g.vr-bar").evaluateAll((els) => {
      const svg = document.querySelector("svg[data-slot]");
      const slot = Number(svg?.getAttribute("data-slot"));
      const base = Number(svg?.getAttribute("data-baseline"));
      return els.some((el) => {
        const m = /translate\(([-\d.]+) ([-\d.]+)\)/.exec(el.getAttribute("transform") ?? "");
        return Number(m?.[1]) % slot !== 0 || Number(m?.[2]) !== base;
      });
    });
    expect(offGrid).toBe(false);
    await page.waitForTimeout(80);
  }
});

test("merge lanes appear during a merge and binary search dims the ruled-out range", async ({
  page,
}) => {
  await page.goto("/sorting/merge-sort?step=12");
  await page.locator(".vz-bench[data-ready]").waitFor();
  // Merge sort opens in the layers view (D47); the lanes belong to the bars view.
  await page.getByRole("radio", { name: "Bars" }).check();
  await expect(page.getByRole("group", { name: "Merge lanes" })).toBeVisible();
  await page.goto("/searching/binary-search?step=3");
  await page.locator(".vz-bench[data-ready]").waitFor();
  const dimmed = await page.locator("g.vr-bar[opacity]").count();
  expect(dimmed).toBeGreaterThan(0);
  await page.keyboard.press("End");
  await expect(page.locator(".vr-narration")).toHaveText(/found at index 5/);
});

test.describe("custom input", () => {
  test("runs your own values and puts them in the link", async ({ page }) => {
    await page.goto("/sorting/bubble-sort");
    await page.locator(".vz-bench[data-ready]").waitFor();
    await page.getByRole("button", { name: "Try your own" }).click();
    await page.getByRole("textbox", { name: "Values" }).fill("9, 4, 7");
    await page.getByRole("button", { name: "Run it" }).click();
    await expect(page.locator(".vr-narration")).toHaveText("Start with the array 9, 4, 7.");
    await expect(page).toHaveURL(/values=9%2C4%2C7|values=9,4,7/);
    await expect(page.getByText("yours")).toBeVisible();
    await page.keyboard.press("End");
    await expect(page.locator(".vr-narration")).toHaveText(/sorted: 4, 7, 9/);
  });

  test("explains bad input next to the field", async ({ page }) => {
    await page.goto("/sorting/merge-sort");
    await page.getByRole("button", { name: "Try your own" }).click();
    const values = page.getByRole("textbox", { name: "Values" });
    await values.fill("3, x, 5");
    await page.getByRole("button", { name: "Run it" }).click();
    await expect(page.locator(".vz-input-error")).toHaveText(/"x" is not a whole number/);
    await expect(values).toHaveAttribute("aria-invalid", "true");
    await values.fill("4");
    await page.getByRole("button", { name: "Run it" }).click();
    await expect(page.locator(".vz-input-error")).toHaveText(/at least 2 numbers/);
  });

  test("sorts search input for you and says so; Reset restores the default", async ({ page }) => {
    await page.goto("/searching/binary-search");
    await page.getByRole("button", { name: "Try your own" }).click();
    await page.getByRole("textbox", { name: "Values" }).fill("30, 10, 20");
    await page.getByRole("textbox", { name: "Target" }).fill("20");
    await page.getByRole("button", { name: "Run it" }).click();
    await expect(page.locator(".vz-input-note")).toHaveText(/Sorted for you/);
    await expect(page.locator(".vz-input-values")).toHaveText("10, 20, 30");
    await page.getByRole("button", { name: "Reset" }).click();
    await expect(page).not.toHaveURL(/values=/);
  });

  test("a shared link opens with its input", async ({ page }) => {
    await page.goto("/two-pointers/two-sum-sorted?values=2,7,11,15&target=9");
    await page.locator(".vz-bench[data-ready]").waitFor();
    await expect(page.locator(".vz-input-values")).toHaveText("2, 7, 11, 15");
    await page.keyboard.press("End");
    await expect(page.locator(".vr-narration")).toHaveText(/9 is the target: indices 0 and 1/);
  });

  test("a link it can't use says why, opens on the default, and drops the bad part", async ({
    page,
  }) => {
    const issue = page.locator(".vz-link-issue");

    await page.goto("/sorting/merge-sort?values=3,x,5&step=4");
    await page.locator(".vz-bench[data-ready]").waitFor();
    await expect(issue).toHaveText(/input couldn't be used.*"x" is not a whole number/);
    await expect(issue).toHaveAttribute("role", "status");
    await expect(page.locator(".vz-input-badge")).toHaveCount(0);
    await expect(page).not.toHaveURL(/values=|step=/);

    await page.goto("/sorting/merge-sort?step=9999");
    await page.locator(".vz-bench[data-ready]").waitFor();
    await expect(issue).toHaveText(
      /step 9999, but this run has steps 1 to \d+, so it starts at step 1/,
    );
    await expect(page.locator(".vr-step-now")).toHaveText("1");
    await expect(page).not.toHaveURL(/step=/);

    await page.goto(`/sorting/merge-sort?values=${"1,".repeat(1100)}1`);
    await page.locator(".vz-bench[data-ready]").waitFor();
    await expect(issue).toHaveText(/longer than 2 KB/);
    await expect(page).not.toHaveURL(/values=/);

    // Running your own input clears the message.
    await page.getByRole("button", { name: "Try your own" }).click();
    await page.getByRole("textbox", { name: "Values" }).fill("3, 1, 2");
    await page.getByRole("button", { name: "Run it" }).click();
    await expect(issue).toHaveCount(0);
  });
});

test.describe("tutor states", () => {
  async function openTutor(page: Page) {
    await page.goto("/sorting/bubble-sort");
    await page.locator(".vz-bench[data-ready]").waitFor();
    const tab = page.getByRole("button", { name: "Tutor", exact: true });
    if (await tab.isVisible()) await tab.click();
    await page.getByRole("button", { name: "Explain this step" }).click();
  }

  test("a failed fetch says so and Try again recovers", async ({ page }) => {
    let fail = true;
    await page.route("**/tutor/**", (route) => (fail ? route.abort() : route.continue()));
    await openTutor(page);
    await expect(page.locator(".vz-tutor")).toContainText("Couldn’t load the explanations.");
    fail = false;
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.locator(".vz-tutor-answer")).toContainText("Step 1");
  });

  test("a missing file says the explanations aren't written yet", async ({ page }) => {
    await page.route("**/tutor/**", (route) => route.fulfill({ status: 404, body: "" }));
    await openTutor(page);
    await expect(page.locator(".vz-tutor")).toContainText(
      "Explanations for this algorithm haven’t been written yet.",
    );
  });

  test("a slow fetch shows a loading line, not an empty panel", async ({ page }) => {
    let release: (() => void) | undefined;
    const held = new Promise<void>((r) => (release = r));
    await page.route("**/tutor/**", async (route) => {
      await held;
      await route.continue();
    });
    await openTutor(page);
    await expect(page.locator(".vz-tutor")).toContainText("Loading explanations…");
    release?.();
    await expect(page.locator(".vz-tutor-answer")).toContainText("Step 1");
  });
});

test.describe("data structures", () => {
  test("dynamic array: an empty or over-long run says what it takes, as its hint does", async ({
    page,
  }) => {
    await page.goto("/arrays/dynamic-array");
    await page.locator(".vz-bench[data-ready]").waitFor();
    await page.getByRole("button", { name: "Try your own" }).click();
    const ops = page.getByRole("textbox", { name: "Operations" });
    const error = page.locator(".vz-input-error");
    await ops.fill("");
    await page.getByRole("button", { name: "Run it" }).click();
    await expect(error).toHaveText("Enter some operations, like: 3, 8, pop.");
    await expect(ops).toHaveAttribute("aria-invalid", "true");
    await ops.fill(Array.from({ length: 21 }, (_, i) => i).join(", "));
    await page.getByRole("button", { name: "Run it" }).click();
    await expect(error).toHaveText("Use at most 20 operations (you entered 21).");
    await expect(page.getByText("Up to 20, separated by commas.")).toBeVisible();
  });

  test("stack runs your own operations and explains a bad one", async ({ page }) => {
    await page.goto("/stacks-and-queues/stack");
    await page.locator(".vz-bench[data-ready]").waitFor();
    await page.getByRole("button", { name: "Try your own" }).click();
    const ops = page.getByRole("textbox", { name: "Operations" });
    await ops.fill("1, 2, shove");
    await page.getByRole("button", { name: "Run it" }).click();
    await expect(page.locator(".vz-input-error")).toHaveText(/"shove" is not an operation/);
    await ops.fill("1, 2, pop, 9");
    await page.getByRole("button", { name: "Run it" }).click();
    await page.keyboard.press("End");
    await expect(page.getByRole("figure", { name: "Structure" })).toHaveAccessibleDescription(
      "Stack, top to bottom: 9, 1.",
    );
    await expect(page).toHaveURL(/ops=1%2C2%2Cpop%2C9|ops=1,2,pop,9/);
  });

  test("linked list reversal ends reversed, described for screen readers", async ({ page }) => {
    await page.goto("/linked-lists/reverse-linked-list");
    await page.locator(".vz-bench[data-ready]").waitFor();
    await page.keyboard.press("End");
    await expect(page.locator(".vr-narration")).toHaveText(/5 → 4 → 3 → 2 → 1/);
    await expect(page.getByRole("figure", { name: "Structure" })).toHaveAccessibleDescription(
      /2 points to 1/,
    );
  });
});

test("compare mode races two sorts and reports which finishes first", async ({ page }) => {
  await page.goto("/sorting/compare");
  await page.waitForSelector("[data-ready]");
  await expect(page.locator(".vz-compare-verdict")).toContainText("Merge sort");
  await page.keyboard.press("End");
  await expect(page.locator(".vz-compare-status").first()).toContainText("Done");
  await page.getByLabel("Values for both").fill("3, 1, 2");
  await page.getByRole("button", { name: "Race" }).click();
  await expect(page.locator(".vz-compare-status").first()).toContainText("Step 1");
  await page.locator("select").first().selectOption("insertion-sort");
  await expect(page.locator(".vz-compare-side").first()).toHaveAttribute("aria-label", /Insertion/);
});

test("home: every topic is on the learning path once, and search narrows the pages", async ({
  page,
}) => {
  const { PATH } = await import("../lib/path");
  const { TOPICS } = await import("../lib/catalog");
  const onPath = PATH.flatMap((g) => g.topics);
  expect([...onPath].sort()).toEqual(Object.keys(TOPICS).sort());
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: /Search \d+ pages/ }).click();
  const box = page.getByRole("combobox", { name: "Find an algorithm or structure" });
  await expect(box).toBeFocused();
  const options = page.getByRole("option");
  const all = await options.count();
  await box.fill("shortest path");
  await expect(page.locator(".vz-palette .vz-find-status")).toContainText("of");
  expect(await options.count()).toBeLessThan(all);
  await expect(page.getByRole("option", { name: /Dijkstra/ })).toBeVisible();
  await box.fill("zzzz");
  await expect(page.locator(".vz-palette .vz-find-status")).toContainText("Nothing matches");
  await page.keyboard.press("Escape");
  await expect(page.locator(".vz-palette")).not.toBeVisible();
  // "/" opens it from anywhere; Enter opens the highlighted page.
  await page.keyboard.press("/");
  await box.fill("bubble");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/sorting\/bubble-sort$/);
});

test("home: the path map shows one topic at a time, with a link per topic", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await expect(page.locator(".vz-topic:visible")).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThan(3600);
  await page.getByRole("link", { name: /^Graphs \d+/ }).click();
  await expect(page).toHaveURL(/#topic-graphs$/);
  await expect(page.locator(".vz-topic:visible h2")).toHaveText("Graphs");
  await expect(page.getByRole("link", { name: /^Graphs \d+/ })).toHaveAttribute(
    "aria-current",
    "true",
  );
  await page.goto("/#topic-heaps");
  await expect(page.locator(".vz-topic:visible h2")).toHaveText("Heaps");
});

test("home without JavaScript: every topic and card is in the page", async ({ browser }) => {
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  const page = await ctx.newPage();
  await page.goto("/");
  const { TOPICS } = await import("../lib/catalog");
  await expect(page.locator(".vz-topic")).toHaveCount(Object.keys(TOPICS).length);
  expect(await page.locator(".vz-card").count()).toBeGreaterThan(50);
  await ctx.close();
});

test("home: the hero bench pauses on request and stays still under reduced motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator(".vz-hero-bench")).toBeVisible();
  await expect(page.locator(".vz-hero-bench-toggle")).toHaveCount(0);
  await expect(page.locator(".vz-hero-bench-count")).toContainText("step 1 of");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.reload();
  const toggle = page.getByRole("button", { name: "Pause" });
  await toggle.click();
  await expect(page.getByRole("button", { name: "Play" })).toHaveAttribute("aria-pressed", "true");
});

test.describe("Step Tutor panel", () => {
  const fixture = async (fingerprint?: string) => {
    const { findDef } = await import("../lib/catalog");
    const { traceFingerprint } = await import("@shivumat/viz-tutor");
    const def = findDef("sorting", "bubble-sort");
    if (!def) throw new Error("missing def");
    const trace = def.record(def.defaults);
    return {
      version: 1,
      topic: "sorting",
      algorithm: "bubble-sort",
      fingerprint: fingerprint ?? traceFingerprint(trace as never),
      model: "fixture",
      generatedAt: "2026-11-19T00:00:00Z",
      explanations: trace.steps.map((_, i) => (i === 0 ? null : `Fixture explanation ${i + 1}.`)),
    };
  };

  test("follows the step, says when a step has no answer, and stays axe-clean", async ({
    page,
  }) => {
    const body = await fixture();
    await page.route("**/tutor/sorting/bubble-sort.json", (r) => r.fulfill({ json: body }));
    await page.goto("/sorting/bubble-sort");
    await page.waitForSelector("[data-ready]");
    await page.getByRole("button", { name: "Explain this step" }).click();
    const panel = page.locator(".vz-tutor");
    await expect(panel).toContainText("Step 1");
    await expect(panel).toContainText("didn’t pass the check");
    await page.keyboard.press("ArrowRight");
    await expect(panel).toContainText("Step 2 Fixture explanation 2.");
    // The accuracy claim links to the published eval (D21).
    await expect(panel.getByRole("link", { name: "How this was measured" })).toHaveAttribute(
      "href",
      "https://www.shivumat.me/evals/step-tutor",
    );
    const results = await new AxeBuilder({ page }).include(".vz-tutor").analyze();
    expect(
      results.violations.filter((v) => v.impact === "serious" || v.impact === "critical"),
    ).toEqual([]);
  });

  test("explains when nothing is written yet, or the answers are stale", async ({ page }) => {
    await page.route("**/tutor/sorting/bubble-sort.json", (r) =>
      r.fulfill({ status: 404, body: "" }),
    );
    await page.goto("/sorting/bubble-sort");
    await page.waitForSelector("[data-ready]");
    await page.getByRole("button", { name: "Explain this step" }).click();
    await expect(page.locator(".vz-tutor")).toContainText("haven’t been written yet");

    const stale = await fixture("0-00000000");
    await page.unroute("**/tutor/sorting/bubble-sort.json");
    await page.route("**/tutor/sorting/insertion-sort.json", (r) =>
      r.fulfill({ json: { ...stale, algorithm: "insertion-sort" } }),
    );
    await page.goto("/sorting/insertion-sort");
    await page.waitForSelector("[data-ready]");
    await page.getByRole("button", { name: "Explain this step" }).click();
    await expect(page.locator(".vz-tutor")).toContainText("earlier version");
  });

  test("points custom input back to the preset", async ({ page }) => {
    await page.goto("/sorting/bubble-sort?values=3,1,2");
    await page.waitForSelector("[data-ready]");
    await page.getByRole("button", { name: "Explain this step" }).click();
    await expect(page.locator(".vz-tutor")).toContainText("preset input only");
  });
});

test("mobile watch mode: sticky controls, one panel at a time, focus never hidden", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/sorting/bubble-sort");
  await page.waitForSelector("[data-ready]");
  const controls = page.locator(".vz-bench-controls");
  // Pinned to the bottom of the screen while the stage is in view.
  const box = await controls.boundingBox();
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(844 + 1);
  await expect(page.locator(".vr-code")).toBeVisible();
  await page.getByRole("button", { name: "Cost" }).click();
  await expect(page.getByRole("button", { name: "Cost" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Cost against the bound")).toBeVisible();
  await expect(page.locator(".vr-code")).toBeHidden();
  // Tabbing to the sheet buttons keeps them clear of the sticky bar (WCAG 2.4.11).
  await page.getByRole("button", { name: "Code" }).focus();
  const tab = await page.getByRole("button", { name: "Code" }).boundingBox();
  const bar = await controls.boundingBox();
  expect((tab?.y ?? 0) + (tab?.height ?? 0)).toBeLessThanOrEqual(bar?.y ?? 0);
});

test("SEO: sitemap lists every page, pages carry OG images, canonical and JSON-LD", async ({
  page,
  request,
}) => {
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap.match(/<url>/g)?.length).toBe(CATALOG.length + 2);
  await page.goto("/graphs/dijkstra");
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    "content",
    /\/graphs\/dijkstra\/opengraph-image/,
  );
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    /\/graphs\/dijkstra$/,
  );
  const ld = JSON.parse(
    (await page.locator('script[type="application/ld+json"]').first().textContent()) ?? "{}",
  );
  expect(ld["@type"]).toBe("LearningResource");
  const img = await request.get("/graphs/dijkstra/opengraph-image");
  expect(img.headers()["content-type"]).toBe("image/png");
  // Indexable once launched (lib/site.ts LAUNCHED); noindex before.
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    LAUNCHED ? /^index, follow$/ : /noindex/,
  );
});

test.describe("lab mood on the bench (D40)", () => {
  const painted = () =>
    document
      .querySelector<HTMLCanvasElement>(".vz-sparks")
      ?.getContext("2d")
      ?.getImageData(0, 0, 4000, 4000)
      .data.some((v, i) => i % 4 === 3 && v > 0) ?? false;

  test("sparks on a swap the reader steps to, never on load; sound starts off", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/sorting/bubble-sort?step=3");
    await expect(page.locator(".vz-bench")).toHaveAttribute("data-mood", "lab");
    await expect(page.locator("html")).toHaveAttribute("data-mood", "marginalia");
    await page.waitForTimeout(400);
    expect(await page.evaluate(painted)).toBe(false);
    // Step 3 is a swap (opened by link: no sparks); step 4 compares; step 5 swaps again.
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(150);
    expect(await page.evaluate(painted)).toBe(false);
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(120);
    expect(await page.evaluate(painted)).toBe(true);
    const sound = page.getByRole("button", { name: "Sound off" });
    await expect(sound).toHaveAttribute("aria-pressed", "false");
    await sound.click();
    await expect(page.getByRole("button", { name: "Sound on" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  test("no sparks under reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/sorting/bubble-sort?step=3");
    await page.waitForTimeout(300);
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(150);
    expect(await page.evaluate(painted)).toBe(false);
  });

  test("home: the pen marks the claim and the evidence, as decoration", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("h1")).toHaveText("Watch an algorithm think");
    await expect(page.locator(".vz-hero-text svg[aria-hidden='true'] path.tk-pen")).toHaveCount(3, {
      timeout: 4000,
    });
  });
});

test.describe("analytics (PM W1 spec)", () => {
  const events = () =>
    ((window as unknown as { vaq?: unknown[][] }).vaq ?? [])
      .filter((e) => e[0] === "event")
      .map((e) => (e[1] as { name: string }).name);

  test("session_start once, forward and back once each, share and tutor", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/sorting/bubble-sort?step=3");
    await page.waitForTimeout(400);
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await page.getByRole("button", { name: "Copy link to this step" }).click();
    await expect(page.getByRole("button", { name: "Link copied" })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(
      /\/s\/sorting\/bubble-sort\?step=3$/,
    );
    await page.getByRole("button", { name: "Explain this step" }).click();
    const names = await page.evaluate(events);
    expect(names.filter((n) => n === "session_start")).toHaveLength(1);
    expect(names.filter((n) => n === "play_or_step")).toHaveLength(1);
    expect(names.filter((n) => n === "step_back_or_scrub")).toHaveLength(1);
    expect(names).toContain("share_created");
    expect(names).toContain("tutor_opened");
    // A second page in the same session does not start a new session.
    await page.goto("/sorting/insertion-sort");
    await page.waitForTimeout(300);
    expect((await page.evaluate(events)).filter((n) => n === "session_start")).toHaveLength(0);
  });

  test("a copy the browser refuses says so on the button, not only to screen readers", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      navigator.clipboard.writeText = () => Promise.reject(new Error("denied"));
    });
    await page.goto("/sorting/bubble-sort?step=3");
    await page.locator(".vz-bench[data-ready]").waitFor();
    await page.getByRole("button", { name: "Copy link to this step" }).click();
    await expect(
      page.getByRole("button", { name: "Couldn't copy: use the address bar" }),
    ).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: "Couldn't copy" })).toHaveCount(1);
  });

  test("sends nothing when the browser asks not to be tracked", async ({ page }) => {
    await page.addInitScript(() =>
      Object.defineProperty(navigator, "doNotTrack", { get: () => "1" }),
    );
    await page.goto("/sorting/bubble-sort?step=3");
    await page.waitForTimeout(400);
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowLeft");
    expect(await page.evaluate(events)).toEqual([]);
  });

  test("the footer says what is counted and links to the privacy note", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".vz-footer")).toContainText("no cookies");
    await expect(page.locator(".vz-footer a")).toHaveAttribute(
      "href",
      "https://www.shivumat.me/privacy",
    );
  });
});

test("a compare step shows the balance: the beam and the relation as text (D47)", async ({
  page,
}) => {
  await page.goto("/sorting/bubble-sort?step=2");
  await page.locator(".vz-bench[data-ready]").waitFor();
  await expect(page.locator(".vr-beam-chip text")).toHaveText("5 > 1");
  await expect(page.locator(".vr-beam-bar")).toHaveCount(1);
  // The old bracket gives way to the beam.
  await expect(page.locator(".vr-bracket")).toHaveCount(0);
});

test("the layers figure says it scrolls sideways only when it is wider than its box", async ({
  page,
}) => {
  const hint = page.locator(".vr-scroll-hint");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/sorting/merge-sort?step=8");
  await page.locator(".vz-bench[data-ready]").waitFor();
  await expect(hint).toHaveText("Scroll sideways for the whole figure");
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(hint).toHaveCount(0);
});

test("merge sort shows its recursion as layers, and can switch to bars (D47)", async ({ page }) => {
  await page.goto("/sorting/merge-sort?step=8");
  await page.locator(".vz-bench[data-ready]").waitFor();
  const layers = page.getByRole("figure", { name: "Recursion layers" });
  await expect(layers).toBeVisible();
  await expect(page.getByRole("radio", { name: "Layers" })).toBeChecked();
  // The default input has 7 values: depths 0 to 3.
  await expect(layers.locator(".vr-layer-depth")).toHaveText([
    "depth 0",
    "depth 1",
    "depth 2",
    "depth 3",
  ]);
  const results = await new AxeBuilder({ page }).include(".vz-stage").analyze();
  expect(
    results.violations.filter((v) => v.impact === "serious" || v.impact === "critical"),
  ).toEqual([]);
  await page.getByRole("radio", { name: "Bars" }).check();
  await expect(layers).toHaveCount(0);
  await expect(page.locator("g.vr-bar").first()).toBeVisible();
  // Algorithms without recursion have no view switch.
  await page.goto("/sorting/bubble-sort");
  await page.locator(".vz-bench[data-ready]").waitFor();
  await expect(page.getByRole("radio", { name: "Layers" })).toHaveCount(0);
});

test("quicksort shows its partitions as layers, with the pivot named (D47)", async ({ page }) => {
  await page.goto("/sorting/quick-sort?step=14");
  await page.locator(".vz-bench[data-ready]").waitFor();
  const layers = page.getByRole("figure", { name: "Recursion layers" });
  await expect(layers).toBeVisible();
  await expect(layers.locator(".vr-layer-body.is-pivot")).toHaveCount(1);
  await expect(layers.locator("figcaption")).toHaveText(
    /Partitioning indices \d+ to \d+ at depth \d around the pivot \d+\./,
  );
  const results = await new AxeBuilder({ page }).include(".vz-stage").analyze();
  expect(
    results.violations.filter((v) => v.impact === "serious" || v.impact === "critical"),
  ).toEqual([]);
});

test("Dijkstra explains a relaxation, and the heap shows its rule and index arithmetic (D47)", async ({
  page,
}) => {
  await page.goto("/graphs/dijkstra?step=6");
  await page.locator(".vz-bench[data-ready]").waitFor();
  await expect(page.locator(".vr-why-chip text")).toHaveText("3 < 4");
  await page.goto("/heaps/min-heap?step=4");
  await page.locator(".vz-bench[data-ready]").waitFor();
  await expect(page.locator(".vr-why-chip text")).toHaveText("50 ≤ 20 ✗");
  await expect(page.locator(".vr-why-arc text")).toHaveText("parent = ⌊(1−1)/2⌋ = 0");
  const results = await new AxeBuilder({ page }).include(".vz-stage").analyze();
  expect(
    results.violations.filter((v) => v.impact === "serious" || v.impact === "critical"),
  ).toEqual([]);
});

test("the heap's tree and array light up together on hover and on focus", async ({ page }) => {
  await page.goto("/heaps/min-heap?step=12");
  await page.locator(".vz-bench[data-ready]").waitFor();
  const linked = page.locator(".vz-stage .vr-node[data-twin]");
  await expect(linked).toHaveCount(0);

  // Hover a cell in the array: it and its tree node are both marked.
  const cell = page.locator('.vz-stage .vr-node[aria-label$="at array index 2"]');
  await cell.hover();
  await expect(linked).toHaveCount(2);
  await expect(
    page.locator('.vz-stage .vr-node[data-twin][aria-label$="in the tree, array index 2"]'),
  ).toHaveCount(1);
  await page.mouse.move(0, 0);
  await expect(linked).toHaveCount(0);

  // Focus a tree node from the keyboard: same pair, and leaving it clears the mark.
  const node = page.locator('.vz-stage .vr-node[aria-label$="in the tree, array index 1"]');
  await node.focus();
  await expect(linked).toHaveCount(2);
  await expect(
    page.locator('.vz-stage .vr-node[data-twin][aria-label$="at array index 1"]'),
  ).toHaveCount(1);
  await node.blur();
  await expect(linked).toHaveCount(0);

  const results = await new AxeBuilder({ page }).include(".vz-stage").analyze();
  expect(
    results.violations.filter((v) => v.impact === "serious" || v.impact === "critical"),
  ).toEqual([]);
});

test("predict-lite: a keyboard-only reader can answer, reveal and skip (D46)", async ({ page }) => {
  await page.goto("/searching/binary-search");
  await page.locator(".vz-bench[data-ready]").waitFor();
  await page.locator("body").press("Space");
  const card = page.getByRole("region", { name: /Which index is mid\?/ });
  await expect(card).toBeVisible();
  await expect(page.locator(".vz-predict-choice").first()).toBeFocused();
  // Arrows move between choices; they don't step the player out of the question.
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".vz-predict-choice").nth(1)).toBeFocused();
  await expect(card).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(card.locator(".vz-predict-verdict")).toContainText("Right.");
  await expect(card.getByRole("button", { name: "Show the step" })).toBeFocused();
  const axe = await new AxeBuilder({ page }).include(".vz-predict").analyze();
  expect(axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual(
    [],
  );
  await page.keyboard.press("Enter");
  await expect(page.locator(".vr-narration")).toContainText("mid is index 4");
  // The next question arrives while playing; Escape skips it.
  await expect(page.locator(".vz-predict")).toBeVisible({ timeout: 5000 });
  await page.keyboard.press("Escape");
  await expect(page.locator(".vz-predict")).toBeHidden();
  // Switching predictions off plays straight through.
  await page.getByRole("button", { name: "Predictions on" }).click();
  await expect(page.getByRole("button", { name: "Predictions off" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  // Space on the focused toggle would press it again; play from the page instead.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("Home");
  await page.keyboard.press("Space");
  await expect(page.locator(".vr-narration")).toContainText("found at index", { timeout: 8000 });
  await expect(page.locator(".vz-predict")).toHaveCount(0);
});

test("DP tables rise as a value surface with the rule on the cell, and fall back to 2D (D47)", async ({
  page,
}) => {
  await page.goto("/dynamic-programming/knapsack?step=14");
  await expect(page.locator(".vz-surface[data-status=ready]")).toBeVisible({ timeout: 10000 });
  await expect(page.locator('.vz-surface-label[data-kind="formula"]')).toHaveText(
    "max(1, 1+4) = 5",
  );
  await expect(page.locator(".vz-surface .vr-sr-only")).toContainText("max(1, 1+4) = 5");
  const axe = await new AxeBuilder({ page }).include(".vz-bench-main").analyze();
  expect(axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual(
    [],
  );
  await page.getByLabel("Table").check();
  await expect(page.locator(".vz-surface")).toHaveCount(0);
  await expect(page.locator(".vz-stage svg").first()).toBeVisible();
});

test("Big-O growth rises as a surface, a class leaving the chart marked, with the chart one tap away", async ({
  page,
}) => {
  await page.goto("/complexity/big-o-growth?step=9");
  await expect(page.locator(".vz-surface[data-status=ready]")).toBeVisible({ timeout: 10000 });
  await expect(page.locator('.vz-surface-label[data-kind="formula"]')).toHaveText(
    "O(2ⁿ) at n = 9: 512 (off the chart)",
  );
  await expect(page.locator('.vz-surface-label[data-kind="kept"]')).toHaveText("512");
  await page.getByLabel("Chart").check();
  await expect(page.locator(".vz-surface")).toHaveCount(0);
});

test("without WebGL the DP page shows the 2D table", async ({ page }) => {
  await page.addInitScript(() => {
    // An init script can't reach a worker, so also take away OffscreenCanvas: the surface then
    // tries WebGL on the page, fails, and falls back.
    Object.defineProperty(HTMLCanvasElement.prototype, "transferControlToOffscreen", {
      value: undefined,
    });
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      kind: string,
      ...rest: unknown[]
    ) {
      if (kind.startsWith("webgl")) return null;
      return (original as (...a: unknown[]) => unknown).call(this, kind, ...rest);
    } as typeof original;
  });
  await page.goto("/dynamic-programming/longest-common-subsequence?step=10");
  await page.locator(".vz-bench[data-ready]").waitFor();
  await expect(page.locator(".vz-surface")).toHaveCount(0);
  await expect(page.locator(".vz-stage svg").first()).toBeVisible();
});

test("backtracking shows its call stack as cards, the newest call current (D47)", async ({
  page,
}) => {
  await page.goto("/backtracking/n-queens?step=12");
  await page.locator(".vz-bench[data-ready]").waitFor();
  const stack = page.getByRole("region", { name: "Call stack" });
  await expect(stack.locator(".vr-stack-card")).toHaveCount(3);
  await expect(stack.locator('[aria-current="step"]')).toHaveText(/place\(3\).*col 1 attacked/);
  await expect(stack.locator(".vr-stack-card").first()).toHaveText(/place\(1\).*queen at col 1/);
  const axe = await new AxeBuilder({ page }).include(".vr-stack").analyze();
  expect(axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual(
    [],
  );
});

/** The default trace of an algorithm page, recorded the way the page records it. */
const traceOf = (id: string) => {
  const def = CATALOG.find((d) => d.meta.id === id);
  if (!def) throw new Error(`no ${id}`);
  return { path: `/${def.meta.topic}/${def.meta.id}`, trace: def.record(def.defaults) };
};
/** The 1-based step (as in ?step=) of the first step matching. */
const stepWhere = (
  id: string,
  match: (a: { verb: string; detail?: Record<string, unknown> | undefined }) => boolean,
) => {
  const { path, trace } = traceOf(id);
  const k = trace.steps.findIndex((s) => s.action && match(s.action));
  if (k < 0) throw new Error(`${id}: no matching step`);
  return { url: `${path}?step=${k + 1}`, step: trace.steps[k] };
};

test("BFS, DFS, topological sort and union-find explain their steps on the graph (D47)", async ({
  page,
}) => {
  const cases = [
    {
      ...stepWhere("bfs", (a) => a.verb === "explore" && a.detail?.fresh === true),
      text: /^d = \d+, queued$/,
    },
    {
      ...stepWhere("bfs", (a) => a.verb === "explore" && a.detail?.fresh === false),
      text: /^seen already ✗$/,
    },
    { ...stepWhere("dfs", (a) => a.verb === "descend"), text: /^unvisited$/ },
    {
      ...stepWhere("topological-sort", (a) => a.verb === "remove-edge" && a.detail?.ready === true),
      text: /^in-degree 0 ✓$/,
    },
    { ...stepWhere("union-find", (a) => a.verb === "find"), text: /^root \d+$/ },
    {
      ...stepWhere("union-find", (a) => a.verb === "union" && a.detail?.joined === true),
      text: /^→ root \d+$/,
    },
  ];
  for (const c of cases) {
    await page.goto(c.url);
    await page.locator(".vz-bench[data-ready]").waitFor();
    await expect(page.locator(".vr-why-chip text").first(), c.url).toHaveText(c.text);
  }
  const axe = await new AxeBuilder({ page }).include(".vz-stage").analyze();
  expect(axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual(
    [],
  );
});

test("predictions on a BST: answer by keyboard, and the answer matches the step (D46)", async ({
  page,
}) => {
  const { path, trace } = traceOf("bst-insert");
  const k = trace.steps.findIndex((s, i) => i > 0 && s.predict);
  const ask = trace.steps[k]?.predict;
  if (!ask) throw new Error("no BST question");
  await page.goto(`${path}?step=${k}`); // the step before the question
  await page.locator(".vz-bench[data-ready]").waitFor();
  await page.locator("body").press("Space");
  await expect(page.locator(".vz-predict")).toBeVisible();
  for (let i = 0; i < ask.answer; i++) await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(page.locator(".vz-predict-verdict")).toContainText("Right.");
  await page.keyboard.press("Enter");
  await expect(page.locator(".vr-narration")).toContainText(
    ask.answer === 0 ? "go left" : "go right",
  );
});

test("Fibonacci recursion shows its call stack as cards (D47)", async ({ page }) => {
  for (const id of ["fibonacci-recursion", "fibonacci-memo"]) {
    const { url, step } = stepWhere(id, (a) => a.verb === "return");
    await page.goto(url);
    await page.locator(".vz-bench[data-ready]").waitFor();
    const stack = page.getByRole("region", { name: "Call stack" });
    const frames = (step?.action?.detail?.stack ?? []) as { name: string }[];
    await expect(stack.locator(".vr-stack-card")).toHaveCount(frames.length);
    await expect(stack.locator('[aria-current="step"]')).toContainText(frames.at(-1)?.name ?? "");
  }
});

test("the WebGL surface really draws: the filled column is the accent colour, not a blank canvas", async ({
  page,
}) => {
  await page.goto("/dynamic-programming/knapsack?step=14");
  await expect(page.locator(".vz-surface[data-status=ready]")).toBeVisible({ timeout: 10000 });
  // The canvas is drawn in a worker (OffscreenCanvas), and reading its pixels back from the page
  // is not reliable across browsers. So check what is actually on screen: a screenshot of the
  // canvas's box, with the HTML numbers hidden so only the WebGL drawing is measured.
  const probe = await page.evaluate(() => {
    const canvas = document.querySelector<HTMLElement>(".vz-surface-canvas");
    const label = document.querySelector<HTMLElement>('.vz-surface-label[data-kind="change"]');
    const labels = document.querySelector<HTMLElement>(".vz-surface-labels");
    if (!canvas || !label || !labels) return null;
    const box = canvas.getBoundingClientRect();
    const l = label.getBoundingClientRect();
    labels.style.visibility = "hidden";
    // The pixel just under the target's number lies on the top of its column.
    return { x: l.left + l.width / 2 - box.left, y: l.bottom - box.top + 6 };
  });
  expect(probe, "surface, canvas and the filled column's label").not.toBeNull();
  const png = await page.locator(".vz-surface-canvas").screenshot();
  const result = await page.evaluate(
    async ({ src, at }) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext("2d", { willReadFrequently: true });
      if (!ctx) return { error: "no 2d" };
      ctx.drawImage(img, 0, 0);
      const box = document.querySelector(".vz-surface-canvas")?.getBoundingClientRect();
      const scale = box ? img.naturalWidth / box.width : 1;
      const data = ctx.getImageData(0, 0, c.width, c.height).data;
      // Not blank: a real share of the box differs from the stage behind it (a corner pixel).
      const bg = Array.from(data.slice(0, 3));
      let drawn = 0;
      let seen = 0;
      for (let i = 0; i < data.length; i += 4 * 7) {
        seen++;
        const d =
          Math.abs((data[i] ?? 0) - (bg[0] ?? 0)) +
          Math.abs((data[i + 1] ?? 0) - (bg[1] ?? 0)) +
          Math.abs((data[i + 2] ?? 0) - (bg[2] ?? 0));
        if (d > 30) drawn++;
      }
      const px = Array.from(
        ctx.getImageData(Math.round(at.x * scale), Math.round(at.y * scale), 1, 1).data.slice(0, 3),
      );
      const wrap = document.querySelector(".vz-surface");
      const tone = (name: string) => {
        const t = document.createElement("canvas").getContext("2d");
        if (!t || !wrap) return [0, 0, 0];
        t.fillStyle = getComputedStyle(wrap).getPropertyValue(name).trim();
        t.fillRect(0, 0, 1, 1);
        return Array.from(t.getImageData(0, 0, 1, 1).data.slice(0, 3));
      };
      const tones = {
        accent: tone("--tk-accent"),
        muted: tone("--tk-muted"),
        warning: tone("--tk-warning"),
        line: tone("--tk-line"),
      };
      const dist = (a: number[], b: number[]) => Math.hypot(...a.map((v, i) => v - (b[i] ?? 0)));
      const nearest = Object.entries(tones).sort((a, b) => dist(px, a[1]) - dist(px, b[1]))[0]?.[0];
      return { drawn: drawn / seen, nearest, px };
    },
    { src: `data:image/png;base64,${png.toString("base64")}`, at: probe ?? { x: 0, y: 0 } },
  );
  expect(result.error).toBeUndefined();
  expect(result.drawn, "share of the canvas drawn").toBeGreaterThan(0.1);
  expect(result.nearest, `pixel ${String(result.px)}`).toBe("accent");
});

test("on a phone, Big-O shows ten columns at a time, holding the current n", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/complexity/big-o-growth?step=14");
  await expect(page.locator(".vz-surface[data-status=ready]")).toBeVisible({ timeout: 10000 });
  const cols = page.locator('.vz-surface-label[data-kind="header"]');
  await expect(cols.first()).toHaveText("11");
  await expect(page.locator('.vz-surface-label[data-kind="formula"]')).toContainText("n = 14");
  // Every label sits inside the stage.
  const inside = await page.evaluate(() => {
    const box = document.querySelector(".vz-surface")?.getBoundingClientRect();
    return [...document.querySelectorAll(".vz-surface-label")].every((el) => {
      const r = el.getBoundingClientRect();
      return box && r.left >= box.left - 1 && r.right <= box.right + 1;
    });
  });
  expect(inside).toBe(true);
});
