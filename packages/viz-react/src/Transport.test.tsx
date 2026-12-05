/**
 * Transport: at either end, the step buttons that can't act are aria-disabled, never disabled.
 * A disabled button loses focus, so pressing Previous to reach step 1 dropped keyboard focus to
 * the page (found in the NVDA + Firefox pass, Dec 2026).
 */
import type { Player, PlayerState } from "@shivumat/viz-core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Transport } from "./instruments.js";

const player = {} as Player;
const state = (index: number): PlayerState => ({
  mode: "paused",
  index,
  progress: 0,
  speed: 1,
  length: 10,
});

function button(html: string, name: string): string {
  const match = html.match(new RegExp(`<button[^>]*aria-label="${name}"[^>]*>`));
  if (!match) throw new Error(`no button named ${name}`);
  return match[0];
}

describe("Transport", () => {
  it("marks First and Previous aria-disabled at the first step, and keeps them focusable", () => {
    const html = renderToStaticMarkup(<Transport state={state(0)} player={player} />);
    for (const name of ["First step", "Previous step"]) {
      expect(button(html, name)).toContain('aria-disabled="true"');
      expect(button(html, name)).not.toMatch(/\sdisabled(=|\s|>)/);
    }
    expect(button(html, "Next step")).not.toContain("aria-disabled");
  });

  it("marks Next and Last aria-disabled at the last step", () => {
    const html = renderToStaticMarkup(<Transport state={state(9)} player={player} />);
    for (const name of ["Next step", "Last step"]) {
      expect(button(html, name)).toContain('aria-disabled="true"');
      expect(button(html, name)).not.toMatch(/\sdisabled(=|\s|>)/);
    }
    expect(button(html, "Previous step")).not.toContain("aria-disabled");
  });
});
