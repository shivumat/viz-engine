/**
 * The bench: the instrument surface the algorithm runs on (D39). It is dark in both site
 * themes, so the token variables are redefined on `.vz-bench` from the tokens' dark
 * palette, generated from the token module so the bench can never drift from the tokens.
 */
import { colors, viz } from "@shivumat/tokens";

const kebab = (key: string) => key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

export const benchCss = `.vz-bench{color-scheme:dark;${Object.entries(colors.dark)
  .map(([key, value]) => `--tk-${kebab(key)}:${value};`)
  .join("")}${Object.entries(viz)
  .map(([state, encoding]) => `--tk-viz-${state}:${encoding.color.dark};`)
  .join("")}}`;
