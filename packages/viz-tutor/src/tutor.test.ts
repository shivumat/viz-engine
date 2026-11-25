import { bfs, bigOGrowth, bubbleSort, minHeap } from "@shivumat/viz-algorithms";
import { recordTrace, type Trace } from "@shivumat/viz-core";
import { describe, expect, it } from "vitest";
import { FakeProvider } from "@shivumat/llm-client/testing";
import { createLlmClient } from "@shivumat/llm-client";
import {
  collectBatch,
  estimateCost,
  explainOne,
  submitBatch,
  TUTOR_MODEL,
  tutorRequest,
} from "./batch.js";
import { checkExplanation, factNumbers, sentences } from "./check.js";
import { customId, parseCustomId, stepFacts, traceFingerprint, userPrompt } from "./prompt.js";

const bubble = recordTrace(bubbleSort, [5, 1, 4, 2]).toTrace() as Trace;
const graph = recordTrace(bfs, { edges: ["A-B", "A-C", "B-D"], start: "A" }).toTrace() as Trace;
const chart = recordTrace(bigOGrowth, 8).toTrace() as Trace;
const heap = recordTrace(minHeap, { ops: ["5", "3", "pop"] }).toTrace() as Trace;

describe("grounding facts", () => {
  it("carry the code line, narration, variables and on-screen state of the step", () => {
    const f = stepFacts(bubble, 3);
    const step = bubble.steps[3];
    expect(f["what_happens"]).toBe(step?.narration);
    expect((f["code_line"] as { number: number }).number).toBe(step?.line);
    expect((f["code_line"] as { text: string }).text).toBe(
      bubble.algorithm.code.lines[(step?.line ?? 1) - 1],
    );
    expect(f["step"]).toBe(`4 of ${bubble.steps.length}`);
    expect((f["on_screen"] as { kind: string }).kind).toBe("array");
  });

  it("summarise scenes and charts, not dump them", () => {
    expect((stepFacts(graph, 2)["on_screen"] as { kind: string }).kind).toBe("structure");
    const c = stepFacts(chart, 7)["on_screen"] as {
      kind: string;
      values_at_n: Record<string, number>;
    };
    expect(c.kind).toBe("chart");
    expect(c.values_at_n["O(n²)"]).toBe(64);
  });

  it("is plain JSON for every step of several algorithms", () => {
    for (const t of [bubble, graph, chart, heap]) {
      t.steps.forEach((_, i) => expect(() => JSON.parse(userPrompt(t, i))).not.toThrow());
    }
  });

  it("fingerprints change with the trace", () => {
    const other = recordTrace(bubbleSort, [5, 1, 4, 3]).toTrace() as Trace;
    expect(traceFingerprint(bubble)).toBe(traceFingerprint(bubble));
    expect(traceFingerprint(bubble)).not.toBe(traceFingerprint(other));
  });

  it("custom ids round-trip and stay within the batch id rules", () => {
    const id = customId("dynamic-programming", "longest-common-subsequence", 123);
    expect(id).toMatch(/^[a-zA-Z0-9_-]{1,64}$/);
    expect(parseCustomId(id)).toEqual({
      topic: "dynamic-programming",
      algorithm: "longest-common-subsequence",
      index: 123,
    });
  });
});

describe("grounding check", () => {
  const facts = userPrompt(bubble, 3);

  it("passes a two-sentence answer that only uses numbers from the step", () => {
    const step = bubble.steps[3];
    const nums = [...(step?.narration.matchAll(/\d+/g) ?? [])].map((m) => m[0]);
    const text = `The step compares ${nums.join(" and ")} on line ${step?.line}. Bubble sort swaps neighbours that are out of order so the largest value sinks to the end.`;
    expect(checkExplanation(text, facts)).toEqual([]);
  });

  it("flags numbers that are not in the step data", () => {
    const issues = checkExplanation("It compares 5 and 917. That keeps order.", facts);
    expect(issues).toContainEqual({ kind: "ungrounded-number", detail: "917" });
  });

  it("flags the wrong number of sentences, length and markdown", () => {
    expect(checkExplanation("One sentence only.", facts).map((i) => i.kind)).toContain(
      "sentence-count",
    );
    expect(checkExplanation(`${"word ".repeat(70)}. Two.`, facts).map((i) => i.kind)).toContain(
      "too-long",
    );
    expect(checkExplanation("It is **bold**. Really.", facts).map((i) => i.kind)).toContain(
      "markdown",
    );
    expect(checkExplanation("  ", facts)).toEqual([{ kind: "empty", detail: "no text" }]);
  });

  it("keeps decimals whole when splitting sentences", () => {
    expect(sentences("log n is 4.3 here. Then it grows.")).toHaveLength(2);
    expect(factNumbers('{"x": 4.3, "y": -2}')).toEqual(new Set(["4.3", "-2", "2"]));
    expect(factNumbers('{"target": "node.slot0"}').has("0")).toBe(true);
  });
});

describe("batch requests", () => {
  it("use the tutor model at low effort with the shared system prompt", () => {
    const r = tutorRequest("{}");
    expect(r.model).toBe(TUTOR_MODEL);
    expect(r.effort).toBe("low");
    expect(r.maxOutputTokens).toBe(4000);
    expect(r.messages.map((m) => m.role)).toEqual(["system", "user"]);
    expect(r.messages[1]).toEqual({ role: "user", content: "{}" });
  });

  it("go through llm-client's batch primitives and come back as outcomes", async () => {
    const provider = new FakeProvider([], {
      outcomes: {
        sorting__bubble__0: {
          kind: "ok",
          output: "  Swap 5 and 1.  ",
          inputTokens: 900,
          outputTokens: 60,
        },
        sorting__bubble__1: { kind: "expired" },
      },
      pollsUntilEnded: 1,
    });
    const llm = createLlmClient({ provider, defaultModel: TUTOR_MODEL });
    const requests = [0, 1].map((i) => ({ custom_id: `sorting__bubble__${i}`, user: "{}" }));
    const { id } = await submitBatch(llm, requests);
    expect(provider.batches[0]?.items[0]?.request).toMatchObject({
      effort: "low",
      task: "viz-tutor.explain",
    });
    expect((await collectBatch(llm, id)).status).toBe("in_progress");
    const ended = await collectBatch(llm, id);
    expect(ended.outcomes).toEqual(
      expect.arrayContaining([
        {
          custom_id: "sorting__bubble__0",
          text: "Swap 5 and 1.",
          inputTokens: 900,
          outputTokens: 60,
        },
        {
          custom_id: "sorting__bubble__1",
          text: null,
          error: "expired",
          inputTokens: 0,
          outputTokens: 0,
        },
      ]),
    );
  });

  it("fill one step directly, and treat a refusal as no explanation", async () => {
    const llm = createLlmClient({
      provider: new FakeProvider([
        { kind: "ok", output: "One sentence. Two sentences.", inputTokens: 10, outputTokens: 5 },
      ]),
      defaultModel: TUTOR_MODEL,
    });
    expect(await explainOne(llm, "{}")).toEqual({
      text: "One sentence. Two sentences.",
      inputTokens: 10,
      outputTokens: 5,
    });
  });

  it("estimate cost from prompt size", () => {
    const est = estimateCost([{ custom_id: "x", user: "a".repeat(4000) }]);
    expect(est.inputTokens).toBeGreaterThan(1000);
    expect(est.usd).toBeGreaterThan(0);
  });
});
