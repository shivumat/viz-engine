/**
 * The bench: the instrument surface the algorithm runs on (D39), in the lab mood (D40).
 * It is dark in both site themes, so the token variables are redefined on `.vz-bench` from
 * lab's dark palette, generated from the token module so the bench can never drift from it.
 *
 * Specificity: `:root:not(#_) .vz-bench` outranks every mood and theme block in the token
 * CSS (which would otherwise give the bench lab's *light* palette in a light site). The
 * contrast dial is applied with the same weight, from lab's dark palette.
 */
import { moods, moreContrast, type MoodPalette } from "@shivumat/tokens";

const kebab = (key: string) => key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

const vars = (p: MoodPalette) =>
  Object.entries(p)
    .flatMap(([key, value]) =>
      key === "viz"
        ? Object.entries(value as Record<string, string>).map(([s, v]) => `--tk-viz-${s}:${v};`)
        : [`--tk-${kebab(key)}:${String(value)};`],
    )
    .join("");

const lab = moods.lab;
const dark = lab.palette.dark;
const shadow = `--tk-shadow-sm:${lab.shadow.dark.sm};--tk-shadow-md:${lab.shadow.dark.md};`;
const more = `${vars(moreContrast(dark))}--tk-focus-width:3px;--tk-viz-boost:1px;`;

export const benchCss = [
  `:root:not(#_) .vz-bench{color-scheme:dark;${vars(dark)}${shadow}}`,
  `:root:not(#_)[data-contrast="more"] .vz-bench{${more}}`,
  `@media (prefers-contrast: more){:root:not(#_):not([data-contrast="standard"]) .vz-bench{${more}}}`,
].join("");
