/**
 * The README's example, kept runnable: if this test fails, the README is wrong.
 * (The README imports from "@shivumat/viz-core"; tests run on source, before the build.)
 */
import { expect, it } from "vitest";
import { recordTrace, type Algorithm } from "./index.js";

it("README example: record a generator, then read any step", () => {
  // An algorithm is a generator: each yield is one step the player can show.
  const linearSearch: Algorithm<{ list: number[]; target: number }, { list: number[] }> = {
    meta: {
      id: "linear-search",
      topic: "searching",
      title: "Linear search",
      complexity: { time: "O(n)", space: "O(1)" },
      code: {
        language: "ts",
        lines: ["for (const [i, x] of a.entries())", "  if (x === target) return i;"],
      },
    },
    *run({ list, target }) {
      for (const [i, x] of list.entries()) {
        yield {
          line: 2,
          narration: `Is ${x} the target ${target}? ${x === target ? "Yes." : "No."}`,
          state: { list },
          vars: { i },
          highlights: [],
          counters: { reads: i + 1 },
        };
        if (x === target) return;
      }
    },
  };

  const trace = recordTrace(linearSearch, { list: [4, 8, 15, 16, 23], target: 15 });
  expect(trace.length).toBe(3);
  expect(trace.getStep(2).narration).toBe("Is 15 the target 15? Yes.");
  expect(trace.getStep(0).vars).toEqual({ i: 0 });
});
