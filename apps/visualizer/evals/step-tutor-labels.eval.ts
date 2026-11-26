// The Step Tutor's published explanations against the owner's hand labels, as an eval-kit run:
//   pnpm -C apps/visualizer eval:tutor     (no model calls; writes evals/step-tutor/baselines/)
//
// Each example is one of the 100 sampled steps (evals/step-tutor/labels.jsonl, labelling guide
// in docs/evals/step-tutor.md). The output is the explanation the site serves for that step. The
// "owner-label" scorer passes it unless the owner marked a contradiction; a step with no published
// explanation (withheld by the grounding check) is undecided, reported separately, not a pass.
// The LLM contradiction judge will be a second scorer, calibrated against these labels.
import { readFileSync } from "node:fs";
import { defineEval, fromExamples, type Scorer } from "@shivumat/eval-kit";

interface Label {
  contradiction: boolean | null;
  kind?: string | null;
  notes?: string;
}

interface Row {
  id: string;
  page: string;
  facts: Record<string, unknown>;
  explanation: string | null;
  label: Label;
}

const rows: Row[] = readFileSync(
  new URL("../../../evals/step-tutor/labels.jsonl", import.meta.url),
  "utf8",
)
  .trim()
  .split("\n")
  .map((line) => JSON.parse(line) as Row);

const byId = new Map(rows.map((r) => [r.id, r]));

const ownerLabel: Scorer<Record<string, unknown>, string | null, Label> = {
  name: "owner-label",
  score({ expected }) {
    if (!expected || expected.contradiction === null) {
      return { name: "owner-label", score: 0, pass: false, error: "no published explanation" };
    }
    if (expected.contradiction) {
      const reason = [expected.kind, expected.notes].filter(Boolean).join(": ");
      return {
        name: "owner-label",
        score: 0,
        pass: false,
        reason: reason || "contradiction",
      };
    }
    return { name: "owner-label", score: 1, pass: true };
  },
};

export default defineEval<Record<string, unknown>, string | null, Label>({
  name: "step-tutor-labels",
  data: fromExamples(
    "step-tutor-sample",
    rows.map((r) => ({ id: r.id, input: r.facts, expected: r.label })),
  ),
  target: (_facts, { example }) => byId.get(example.id)?.explanation ?? null,
  scorers: [ownerLabel],
  // The launch bar (D9): under 3% contradictions.
  threshold: 0.97,
});
