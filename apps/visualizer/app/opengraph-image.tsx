import { CATALOG } from "../lib/catalog";
import { ogImage, OG_SIZE } from "../lib/og";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "DSA Visualizer: watch an algorithm think";

export default async function Image() {
  return ogImage({
    context: "DSA Visualizer",
    title: "Watch an algorithm think",
    summary: `${CATALOG.length} algorithms and data structures, one step at a time, with the code line, variables and cost of every step.`,
    meta: "step back · compare · tutor",
    bars: [38, 12, 71, 25, 90, 7, 56, 43, 19, 64, 30, 82],
  });
}
