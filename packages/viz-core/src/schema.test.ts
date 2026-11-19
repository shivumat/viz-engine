import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseTrace, TraceSchema, vizJsonSchemas } from "./schema.js";
import type { Json, Trace } from "./types.js";

const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(new URL(`../fixtures/${name}.json`, import.meta.url), "utf8"));

const fixtures = ["bubble-sort.small", "binary-search.predict"] as const;

/** A valid trace to break in one place per test. */
const clone = (): Trace => structuredClone(fixture("bubble-sort.small")) as Trace;

describe("golden fixtures", () => {
  it.each(fixtures)("%s validates against the trace schema", (name) => {
    expect(() => parseTrace(fixture(name))).not.toThrow();
  });

  it("bubble sort ends sorted, matching a reference sort", () => {
    const trace = parseTrace(fixture("bubble-sort.small"));
    const last = trace.steps.at(-1)?.state as { array: number[] };
    expect(last.array).toEqual([...(trace.input as number[])].sort((a, b) => a - b));
  });

  it("binary search ends on the index of the target", () => {
    const trace = parseTrace(fixture("binary-search.predict"));
    const input = trace.input as { array: number[]; target: number };
    const last = trace.steps.at(-1);
    expect(last?.vars["mid"]).toBe(input.array.indexOf(input.target));
    expect(trace.steps.filter((s) => s.predict).length).toBe(2);
  });

  it("every highlight targets an element that exists in the step's state", () => {
    for (const name of fixtures) {
      for (const step of parseTrace(fixture(name)).steps) {
        const array = (step.state as { array: Json[] }).array;
        for (const h of step.highlights) {
          const index = Number(/^array\[(\d+)\]$/.exec(h.target)?.[1]);
          expect(index, `${name} step ${step.index} ${h.target}`).toBeLessThan(array.length);
        }
      }
    }
  });
});

describe("trace invariants", () => {
  it("rejects gaps in step indices", () => {
    const t = clone();
    t.steps.splice(1, 1);
    expect(() => parseTrace(t)).toThrow(/steps\.1\.index: index must be 1/);
  });

  it("rejects a code line past the end of the code", () => {
    const t = clone();
    const step = t.steps[2];
    if (step) step.line = 99;
    expect(() => parseTrace(t)).toThrow(/past the end of the code/);
  });

  it("rejects a counter that goes down", () => {
    const t = clone();
    const step = t.steps[3];
    if (step) step.counters["swaps"] = 0;
    expect(() => parseTrace(t)).toThrow(/counter "swaps" went down/);
  });

  it("rejects a predict answer outside its choices, and bad highlight targets", () => {
    const t = clone();
    const step = t.steps[1];
    if (step?.predict) step.predict.answer = 5;
    if (step?.highlights[0]) step.highlights[0].target = "array 0";
    const result = TraceSchema.safeParse(t);
    const messages = result.success ? [] : result.error.issues.map((i) => i.message);
    expect(messages).toEqual(
      expect.arrayContaining([
        "answer must index into choices",
        expect.stringContaining("target must address the state"),
      ]),
    );
  });
});

describe("JSON Schema export", () => {
  it("publishes Step and Trace for non-TypeScript consumers", () => {
    expect(vizJsonSchemas.Trace).toHaveProperty("type", "object");
    expect(JSON.stringify(vizJsonSchemas.Step)).toContain("narration");
  });
});
