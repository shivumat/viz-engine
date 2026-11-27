/**
 * Backtracking stacks are true to the run (D47 phase 3c). The frames are the recursion path to the
 * step's call, each ancestor busy with the branch that was taken; for N-Queens, every frame below
 * the top holds the queen the board shows in its row.
 */
import type { SceneState, StepYield } from "@shivumat/viz-core";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { fibMemo, fibRecursion, nQueens, permutations, subsets } from "./index.js";

interface Frame {
  key: string;
  name: string;
  doing: string;
}
const stackOf = (s: StepYield<SceneState>) => (s.action?.detail?.stack ?? []) as unknown as Frame[];

describe("backtracking stack actions", () => {
  it("subsets and permutations: the stack is the path to the call, top frame = the call", () => {
    const nums = fc.uniqueArray(fc.integer({ min: 1, max: 9 }), { minLength: 1, maxLength: 4 });
    fc.assert(
      fc.property(nums, (xs) => {
        for (const algo of [subsets, permutations]) {
          const steps = [...algo.run(xs)];
          for (const step of steps) {
            const stack = stackOf(step);
            expect(step.action?.detail?.depth).toBe(stack.length);
            if (step.action?.verb === "finish") {
              expect(stack).toEqual([]);
              continue;
            }
            const path = step.highlights
              .filter((h) => h.state === "evidence")
              .map((h) => h.target.replace(/^node\./, ""));
            expect(stack.map((f) => f.key)).toEqual([
              ...path,
              step.action?.targets[0]?.replace(/^node\./, ""),
            ]);
            // Each ancestor's branch matches the edge the path took.
            stack.slice(0, -1).forEach((f, d) => {
              const child = stack[d + 1]?.key ?? "";
              const edge = step.state.edges.find((e) => e.to === child);
              if (algo === subsets)
                expect(f.doing.startsWith(edge?.label === "skip" ? "skip" : "take")).toBe(true);
              else expect(f.doing).toBe(`try ${edge?.label?.slice(1)}`);
            });
          }
        }
      }),
      { numRuns: 60 },
    );
  });

  it("N-Queens: one frame per row reached, and frames below the top hold the board's queens", () => {
    for (let n = 1; n <= 6; n++) {
      for (const step of nQueens.run(n)) {
        const stack = stackOf(step);
        const verb = step.action?.verb;
        if (!verb || verb === "finish") continue;
        const row = Number(step.vars.row);
        expect(stack.map((f) => f.name)).toEqual(
          Array.from({ length: row }, (_, r) => `place(${r + 1})`),
        );
        stack.slice(0, -1).forEach((f, r) => {
          const col = Number(/queen at col (\d+)/.exec(f.doing)?.[1]);
          expect(step.state.nodes.find((x) => x.id === `q${r}-${col - 1}`)?.label).toBe("Q");
        });
        const top = stack.at(-1)?.doing ?? "";
        expect(top).toContain(`col ${String(step.vars.col)}`);
      }
    }
  });

  it("N-Queens: an undo removes the failed call's frame; a frame keeps its key while it runs", () => {
    for (const n of [4, 6]) {
      const steps = [...nQueens.run(n)];
      const row = new Map<string, number>();
      let undos = 0;
      steps.forEach((step, k) => {
        const stack = stackOf(step);
        stack.forEach((f, r) => {
          expect(row.get(f.key) ?? r).toBe(r);
          row.set(f.key, r);
        });
        if (step.action?.verb !== "undo") return;
        undos++;
        const before = stackOf(steps[k - 1] as StepYield<SceneState>);
        // The deeper call that ran out of squares has returned: its frame is gone.
        expect(before.length).toBeGreaterThan(stack.length);
        const failed = before[stack.length];
        expect(stack.some((f) => f.key === failed?.key)).toBe(false);
        expect(stack.map((f) => f.key)).toEqual(before.slice(0, stack.length).map((f) => f.key));
      });
      expect(undos).toBeGreaterThan(0); // 4 and 6 both backtrack (5 does not)
    }
  });

  it("Fibonacci (plain and memo): frames are the call path, each named for its argument", () => {
    for (const algo of [fibRecursion, fibMemo]) {
      for (let n = 0; n <= 8; n++) {
        for (const step of algo.run(n)) {
          const stack = stackOf(step);
          if (step.action?.verb === "finish") {
            expect(stack).toEqual([]);
            continue;
          }
          const path = step.highlights
            .filter((h) => h.state === "evidence")
            .map((h) => h.target.replace(/^node\./, ""));
          const top = step.action?.targets[0]?.replace(/^node\./, "");
          expect(stack.map((f) => f.key)).toEqual([...path, top]);
          stack.forEach((f, d) => {
            const node = step.state.nodes.find((x) => x.id === f.key);
            expect(node?.label?.startsWith(f.name.replace("fib", "f"))).toBe(true);
            const child = stack[d + 1];
            if (child) expect(f.doing).toBe(`waiting for ${child.name}`);
          });
        }
      }
    }
  });
});
