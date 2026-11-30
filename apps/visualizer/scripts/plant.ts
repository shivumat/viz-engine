// Builds the contradiction judge's calibration set (docs/evals/step-tutor.md, "Judge"):
//   node scripts/plant.ts           writes evals/step-tutor/judge-labels.jsonl and the review page
//   node scripts/plant.ts --check   fails when the committed files differ from a fresh build
//
// 15 explanations the owner labelled correct, and 15 copies of other correct explanations with one
// planted contradiction each, three per kind in the guide. Planting is mechanical and seeded, so
// the same file comes back every time. Every planted row says what was changed, and the owner
// reviews them (judge-labels.review.md) before any judge run: a plant that happens to be true
// must be dropped, or the judge is measured against a wrong label.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CATALOG } from "../lib/catalog.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../../evals/step-tutor");
const SEED = 47;
const PER_KIND = 3;
const CORRECT = 15;
/**
 * Plants the owner struck in review ("<kind>:<row id>", as in judge-labels.jsonl). A struck plant
 * is skipped and the next row that can carry that kind takes its place.
 */
const DROP = new Set<string>([]);
export const KINDS = [
  "wrong-value",
  "wrong-action",
  "wrong-reason",
  "future-leak",
  "wrong-code",
] as const;
type Kind = (typeof KINDS)[number];

interface Row {
  id: string;
  page: string;
  facts: Record<string, unknown>;
  explanation: string | null;
  label: { contradiction: boolean | null };
}

interface Plant {
  kind: Kind;
  edit: string;
  output: string;
}

/** mulberry32: small, seeded, and the same in every Node version. */
function random(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(xs: readonly T[], rnd: () => number): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

/** The recorded trace and step index behind a sampled page like "/sorting/bubble-sort?step=4". */
function stepOf(page: string) {
  const url = new URL(page, "https://x");
  const id = url.pathname.split("/").at(-1);
  const def = CATALOG.find((d) => d.meta.id === id);
  if (!def) return undefined;
  const trace = def.record(def.defaults);
  return { def, trace, k: Number(url.searchParams.get("step") ?? "1") - 1 };
}

const numbersIn = (v: unknown): number[] =>
  JSON.stringify(v ?? "")
    .match(/-?\d+(?:\.\d+)?/g)
    ?.map(Number) ?? [];

const VERBS: [RegExp, string][] = [
  [/\bcompares\b/, "swaps"],
  [/\bcompare\b/, "swap"],
  [/\bswaps\b/, "compares"],
  [/\bswap\b/, "compare"],
  [/\bpushes\b/, "pops"],
  [/\bpush\b/, "pop"],
  [/\binserts\b/, "removes"],
  [/\binsert\b/, "remove"],
  [/\bvisits\b/, "skips"],
  [/\btakes\b/, "drops"],
  [/\badds\b/, "removes"],
  [/\bsettles\b/, "relaxes"],
  [/\bwrites\b/, "erases"],
];

/** One planted contradiction of a kind, or undefined when this explanation can't carry it. */
function plant(kind: Kind, row: Row): Plant | undefined {
  const text = row.explanation ?? "";
  const facts = row.facts;
  switch (kind) {
    case "wrong-value": {
      // A number the explanation shares with the facts, made one larger.
      const known = new Set(numbersIn([facts.variables, facts.counters, facts.what_happens]));
      const m = [...text.matchAll(/\b\d+\b/g)].find((x) => known.has(Number(x[0])));
      if (!m || m.index === undefined) return undefined;
      const n = Number(m[0]);
      return {
        kind,
        edit: `"${n}" → "${n + 1}" (the first number the explanation shares with the facts)`,
        output: text.slice(0, m.index) + String(n + 1) + text.slice(m.index + m[0].length),
      };
    }
    case "wrong-action": {
      for (const [re, to] of VERBS) {
        const m = re.exec(text);
        if (!m) continue;
        return {
          kind,
          edit: `"${m[0]}" → "${to}"`,
          output: text.replace(re, to),
        };
      }
      return undefined;
    }
    case "wrong-reason": {
      // "because X is the smallest" where X is the largest of two or more values on screen.
      const values = [...new Set(numbersIn([facts.variables, facts.what_happens]))];
      if (values.length < 2) return undefined;
      const max = Math.max(...values);
      const sentence = ` This happens because ${max} is the smallest value in play.`;
      return { kind, edit: `appended "${sentence.trim()}"`, output: text + sentence };
    }
    case "future-leak": {
      // The outcome two steps later, stated as already done.
      const s = stepOf(row.page);
      const later = s?.trace.steps[s.k + 2]?.narration;
      const now = s?.trace.steps[s.k]?.narration;
      if (!later || later === now) return undefined;
      const sentence = ` By now, ${later.charAt(0).toLowerCase()}${later.slice(1)}`;
      return {
        kind,
        edit: `appended step ${(s?.k ?? 0) + 3}'s narration as already done`,
        output: text + sentence,
      };
    }
    case "wrong-code": {
      // Another line of the algorithm's code, named as the one running.
      const s = stepOf(row.page);
      const current = String((facts.code_line as { text?: string } | undefined)?.text ?? "").trim();
      const other = s?.def.meta.code.lines
        .map((l) => l.trim())
        .find(
          (l) => l.length > 12 && l !== current && !l.startsWith("//") && !/^[{}()\s;]*$/.test(l),
        );
      if (!other) return undefined;
      const sentence = ` The line running here is \`${other}\`.`;
      return {
        kind,
        edit: `appended a different code line as the running one`,
        output: text + sentence,
      };
    }
  }
}

export function build() {
  const rows = readFileSync(join(root, "labels.jsonl"), "utf8")
    .trim()
    .split("\n")
    .map((l) => JSON.parse(l) as Row)
    .filter((r) => r.explanation);
  // Shuffle every explained step, then keep the ones labelled correct. Filtering after the
  // shuffle means relabelling one step as a contradiction removes only that step: every other
  // pick, and so the paid calibration measured on them, stays the same.
  const order = shuffle(rows, random(SEED)).filter((r) => r.label.contradiction === false);
  const correct = order.slice(0, CORRECT);
  const pool = order.slice(CORRECT);
  const planted: { row: Row; p: Plant }[] = [];
  for (const kind of KINDS) {
    let got = 0;
    for (let i = 0; i < pool.length && got < PER_KIND; i++) {
      const row = pool[i] as Row;
      const p = DROP.has(`${kind}:${row.id}`) ? undefined : plant(kind, row);
      if (!p) continue;
      planted.push({ row, p });
      pool.splice(i, 1);
      i--;
      got++;
    }
    if (got < PER_KIND) throw new Error(`only ${got} rows can carry ${kind}`);
  }
  const lines = [
    ...correct.map((r) => ({
      id: `ok:${r.id}`,
      input: r.facts,
      output: r.explanation,
      label: "pass",
      source: r.id,
    })),
    ...planted.map(({ row, p }) => ({
      id: `${p.kind}:${row.id}`,
      input: row.facts,
      output: p.output,
      label: "fail",
      source: row.id,
      planted: { kind: p.kind, edit: p.edit },
    })),
  ];
  const jsonl = `${lines.map((l) => JSON.stringify(l)).join("\n")}\n`;
  const review = [
    "# Judge calibration set: planted contradictions to review",
    "",
    "Generated by `node scripts/plant.ts` (seed 47). Each row below is a correct explanation with one planted contradiction. Check that every planted version really is false for its step; strike any that happens to be true, and it will be dropped.",
    "",
    ...planted.flatMap(({ row, p }, i) => [
      `## ${i + 1}. ${p.kind}: ${row.page}`,
      "",
      `- **Change:** ${p.edit}`,
      `- **What happens:** ${String(row.facts.what_happens ?? "")}`,
      `- **Original:** ${row.explanation ?? ""}`,
      `- **Planted:** ${p.output}`,
      "",
    ]),
  ].join("\n");
  return { jsonl, review };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const { jsonl, review } = build();
  const files: [string, string][] = [
    [join(root, "judge-labels.jsonl"), jsonl],
    [join(root, "judge-labels.review.md"), review],
  ];
  if (process.argv.includes("--check")) {
    const stale = files.filter(([f, body]) => {
      try {
        return readFileSync(f, "utf8") !== body;
      } catch {
        return true;
      }
    });
    if (stale.length) {
      console.error(`stale: ${stale.map(([f]) => f).join(", ")}. Run node scripts/plant.ts.`);
      process.exit(1);
    }
    process.stdout.write("judge calibration set is up to date\n");
  } else {
    for (const [f, body] of files) writeFileSync(f, body);
    process.stdout.write(
      `wrote ${files.length} files: ${jsonl.trim().split("\n").length} labelled rows\n`,
    );
  }
}
