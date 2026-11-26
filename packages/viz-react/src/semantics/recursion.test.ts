/**
 * The recursion layout behind the layered view (D47 phase 3a), derived from the step actions.
 * It must be true to the run: depths are real recursion depths, halves exactly cover their
 * parent, and a range shown as sorted is sorted in the array at that step.
 */
import { mergeSort, quickSort } from "@shivumat/viz-algorithms";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { recursionLayouts, type RangeNode } from "./recursion.js";

const run = (input: number[]) => {
  const steps = [...mergeSort.run(input)];
  return {
    steps,
    layouts: recursionLayouts(
      steps.map((s) => s.action),
      input.length,
    ),
  };
};
const inputs = fc.array(fc.integer({ min: 0, max: 30 }), { minLength: 1, maxLength: 12 });
const key = (r: RangeNode) => `${r.lo}-${r.hi}`;

describe("merge sort recursion layout", () => {
  it("has one layout per step, rooted at the whole array", () => {
    fc.assert(
      fc.property(inputs, (input) => {
        const { steps, layouts } = run(input);
        expect(layouts).toHaveLength(steps.length);
        for (const layout of layouts) {
          const root = layout.find((r) => r.depth === 0);
          expect(root).toMatchObject({ lo: 0, hi: input.length - 1, parent: null });
        }
      }),
      { numRuns: 150 },
    );
  });

  it("depths are recursion depths, and every split's halves exactly cover their parent", () => {
    fc.assert(
      fc.property(inputs, (input) => {
        const { layouts } = run(input);
        const maxDepth = Math.ceil(Math.log2(input.length));
        for (const layout of layouts) {
          const byKey = new Map(layout.map((r) => [key(r), r]));
          for (const r of layout) {
            expect(r.depth).toBeLessThanOrEqual(maxDepth);
            if (r.parent === null) continue;
            const p = byKey.get(r.parent);
            expect(p, `parent ${r.parent} of ${key(r)}`).toBeDefined();
            if (!p) continue;
            expect(r.depth).toBe(p.depth + 1);
            expect(r.lo).toBeGreaterThanOrEqual(p.lo);
            expect(r.hi).toBeLessThanOrEqual(p.hi);
          }
          for (const p of layout) {
            const kids = layout.filter((r) => r.parent === key(p)).sort((a, b) => a.lo - b.lo);
            if (kids.length === 0) continue;
            expect(kids).toHaveLength(2);
            expect(kids[0]?.lo).toBe(p.lo);
            expect(kids[1]?.hi).toBe(p.hi);
            expect(kids[1]?.lo).toBe((kids[0]?.hi ?? -2) + 1);
          }
        }
      }),
      { numRuns: 150 },
    );
  });

  it("a range shown as sorted really is sorted in the array at that step", () => {
    fc.assert(
      fc.property(inputs, (input) => {
        const { steps, layouts } = run(input);
        layouts.forEach((layout, k) => {
          const a = steps[k]?.state.array ?? [];
          for (const r of layout.filter((x) => x.status === "sorted")) {
            const slice = a.slice(r.lo, r.hi + 1);
            expect(slice, `step ${k} range ${key(r)}`).toEqual([...slice].sort((x, y) => x - y));
          }
        });
      }),
      { numRuns: 150 },
    );
  });

  it("follows the run: halves feed a merge, the merge fills slot by slot, then the halves are spent", () => {
    const { steps, layouts } = run([5, 2, 7, 1]);
    const at = (k: number, lo: number, hi: number) =>
      layouts[k]?.find((r) => r.lo === lo && r.hi === hi);
    expect(steps[1]?.action?.verb).toBe("split");
    expect(at(1, 0, 3)?.status).toBe("split");
    expect(at(1, 0, 1)?.status).toBe("open");
    expect(at(2, 0, 0)?.status).toBe("sorted"); // a single value is sorted
    expect(at(3, 0, 1)).toMatchObject({ status: "merging", written: 0 });
    expect(at(3, 0, 0)?.status).toBe("feeding");
    expect(at(4, 0, 1)).toMatchObject({ status: "merging", written: 1 });
    expect(at(5, 0, 1)).toMatchObject({ status: "sorted", written: 2 });
    expect(at(5, 0, 0)?.status).toBe("spent");
    expect(at(15, 0, 3)?.status).toBe("sorted");
  });
});

describe("quicksort recursion layout", () => {
  const runQ = (input: number[]) => {
    const steps = [...quickSort.run(input)];
    return {
      steps,
      layouts: recursionLayouts(
        steps.map((s) => s.action),
        input.length,
      ),
    };
  };

  it("depths are recursion depths; a split's sides plus its pivot exactly cover it", () => {
    fc.assert(
      fc.property(inputs, (input) => {
        const { layouts } = runQ(input);
        for (const layout of layouts) {
          const byKey = new Map(layout.map((r) => [key(r), r]));
          for (const r of layout) {
            if (r.parent === null) continue;
            const p = byKey.get(r.parent);
            expect(p).toBeDefined();
            if (!p) continue;
            expect(r.depth).toBe(p.depth + 1);
            expect(p.pivot).toBeDefined();
            expect(r.hi < (p.pivot ?? -1) || r.lo > (p.pivot ?? Infinity)).toBe(true);
          }
          for (const p of layout.filter(
            (r) => r.pivot !== undefined && r.status !== "partitioning",
          )) {
            const covered = new Set([p.pivot]);
            for (const c of layout.filter((r) => r.parent === key(p)))
              for (let i = c.lo; i <= c.hi; i++) covered.add(i);
            // Every slot of the range is the pivot or in a side (sides appear when the pivot lands).
            for (let i = p.lo; i <= p.hi; i++)
              expect(covered.has(i), `slot ${i} of ${key(p)}`).toBe(true);
          }
        }
      }),
      { numRuns: 150 },
    );
  });

  it("a range shown as sorted holds its final values, and a placed pivot is final", () => {
    fc.assert(
      fc.property(inputs, (input) => {
        const { steps, layouts } = runQ(input);
        const final = [...input].sort((x, y) => x - y);
        layouts.forEach((layout, k) => {
          const a = steps[k]?.state.array ?? [];
          for (const r of layout) {
            if (r.status === "sorted")
              expect(a.slice(r.lo, r.hi + 1), `step ${k} ${key(r)}`).toEqual(
                final.slice(r.lo, r.hi + 1),
              );
            if (r.pivot !== undefined && r.status !== "partitioning")
              expect(a[r.pivot]).toBe(final[r.pivot]);
          }
        });
        expect(layouts.at(-1)?.[0]?.status).toBe("sorted");
      }),
      { numRuns: 150 },
    );
  });

  it("follows the run: partition, the pivot lands, the sides descend, then the range is sorted", () => {
    const { layouts } = runQ([3, 6, 1, 5, 2, 4]);
    const at = (k: number, lo: number, hi: number) =>
      layouts[k]?.find((r) => r.lo === lo && r.hi === hi);
    expect(at(1, 0, 5)).toMatchObject({ status: "partitioning", pivot: 5 });
    expect(at(7, 0, 5)).toMatchObject({ status: "split", pivot: 3 });
    expect(at(7, 0, 2)).toMatchObject({ status: "open", depth: 1 });
    expect(at(7, 4, 5)).toMatchObject({ status: "open", depth: 1 });
    expect(at(11, 0, 2)).toMatchObject({ status: "split", pivot: 1 });
    expect(at(11, 0, 0)?.status).toBe("open"); // a one-value side waits for its own step
    expect(at(12, 0, 0)?.status).toBe("sorted");
    expect(at(13, 0, 2)?.status).toBe("sorted"); // both sides and the pivot are final
    expect(at(17, 0, 5)?.status).toBe("sorted");
  });
});
