/**
 * A deterministic grounding check, run on every generated explanation before it ships.
 * It cannot judge meaning, but it catches the cheapest contradictions mechanically: numbers
 * that appear nowhere in the step data, and answers that break the format.
 * The labelled 100-step eval (docs/evals/step-tutor.md) measures the rest.
 */

/** Hard limit on an answer's length; the prompt asks for 45. */
export const MAX_WORDS = 60;

export type IssueKind = "ungrounded-number" | "sentence-count" | "too-long" | "markdown" | "empty";

export interface Issue {
  kind: IssueKind;
  detail: string;
}

const NUMBER = /(?<![\w.])-?\d+(?:\.\d+)?(?![\w])/g;

/** Every number that appears anywhere in the facts, as written. */
export function factNumbers(facts: string): Set<string> {
  const out = new Set<string>();
  // Facts also count digits inside ids ("slot0", "c4-4", "s0"): an answer saying "slot 0" is
  // grounded. Answers are still matched strictly, as standalone numbers.
  for (const m of facts.matchAll(/-?\d+(?:\.\d+)?/g)) {
    out.add(m[0]);
    out.add(String(Number(m[0])));
    if (m[0].startsWith("-")) out.add(m[0].slice(1));
  }
  return out;
}

/** Sentences, splitting on . ! ? followed by a space or the end (so "4.3" stays whole). */
export function sentences(text: string): string[] {
  return text
    .trim()
    .split(/(?<=[.!?])\s+(?=[A-Z0-9("“'])/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function checkExplanation(text: string, facts: string): Issue[] {
  const issues: Issue[] = [];
  const t = text.trim();
  if (!t) return [{ kind: "empty", detail: "no text" }];
  const n = sentences(t).length;
  if (n !== 2) issues.push({ kind: "sentence-count", detail: `${n} sentences` });
  const words = t.split(/\s+/).length;
  // The prompt asks for 45 words; the model lands at 40-55 (median 46 on the first batch).
  // The cap rejects rambling, not answers a few words over the ask.
  if (words > MAX_WORDS) issues.push({ kind: "too-long", detail: `${words} words` });
  if (/[*_`#]|^\s*[-•]\s/m.test(t))
    issues.push({ kind: "markdown", detail: "formatting characters" });
  const known = factNumbers(facts);
  const bad = [...new Set([...t.matchAll(NUMBER)].map((m) => m[0]))].filter(
    (num) => !known.has(num) && !known.has(String(Number(num))),
  );
  for (const num of bad) issues.push({ kind: "ungrounded-number", detail: num });
  return issues;
}
