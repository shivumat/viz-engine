/* eslint-disable no-console -- a command-line tool: its report is its output */
/**
 * A local labelling page for the Step Tutor eval (docs/evals/step-tutor.md).
 * `pnpm tutor label` serves it on http://localhost:4180; every verdict is written to
 * evals/step-tutor/labels.jsonl straight away, so you can stop and resume at any time.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const EVALS = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "..",
  "evals",
  "step-tutor",
);
const SAMPLE = join(EVALS, "sample.jsonl");
const LABELS = join(EVALS, "labels.jsonl");
const LIVE = "https://visualizer-nine-alpha.vercel.app";
const PORT = 4180;

interface Label {
  contradiction: boolean | null;
  kind: string | null;
  notes: string;
}
interface Row {
  id: string;
  page: string;
  facts: Record<string, unknown>;
  explanation: string | null;
  label: Label;
}

const readRows = (file: string): Row[] =>
  readFileSync(file, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l) as Row);

/** The sample, with any labels already saved merged in by id. */
function load(): Row[] {
  const rows = readRows(SAMPLE);
  if (!existsSync(LABELS)) return rows;
  const saved = new Map(readRows(LABELS).map((r) => [r.id, r.label]));
  return rows.map((r) => ({ ...r, label: saved.get(r.id) ?? r.label }));
}

function save(rows: Row[]) {
  writeFileSync(LABELS, `${rows.map((r) => JSON.stringify(r)).join("\n")}\n`);
}

const PAGE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Label the Step Tutor</title>
<style>
:root{color-scheme:light dark;--bg:#faf9f6;--fg:#1c1b18;--muted:#5d5a52;--line:#d9d5cc;--card:#fff;--bad:#a3261b;--good:#1d6b3a;--accent:#1450a3}
@media (prefers-color-scheme:dark){:root{--bg:#141310;--fg:#ecebe6;--muted:#a9a69c;--line:#3a3833;--card:#1d1c18;--bad:#f08a7e;--good:#7fd19b;--accent:#8db4ff}}
body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.5 system-ui,sans-serif}
main{max-width:60rem;margin:0 auto;padding:16px}
header{display:flex;justify-content:space-between;align-items:baseline;gap:12px;flex-wrap:wrap}
h1{font-size:1.25rem;margin:0}
.progress{color:var(--muted);font-variant-numeric:tabular-nums}
.card{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:16px;margin-top:16px}
.explain{font-size:1.2rem;line-height:1.5}
.meta{color:var(--muted);font-size:.9rem}
a{color:var(--accent)}
pre{white-space:pre-wrap;word-break:break-word;font:13px/1.45 ui-monospace,monospace;margin:0;max-height:22rem;overflow:auto}
.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:12px}
button,select,input{font:inherit;min-height:44px;padding:0 14px;border-radius:8px;border:1px solid var(--line);background:var(--card);color:var(--fg)}
button{cursor:pointer;font-weight:600}
button.ok{border-color:var(--good)} button.bad{border-color:var(--bad)}
button[aria-pressed=true].ok{background:var(--good);color:var(--card)}
button[aria-pressed=true].bad{background:var(--bad);color:var(--card)}
input{flex:1;min-width:12rem}
.status{font-weight:600}
kbd{border:1px solid var(--line);border-radius:4px;padding:0 4px;font-size:.85em}
</style></head><body><main>
<header><h1>Label the Step Tutor</h1><span class="progress" id="progress"></span></header>
<p class="meta">Is any claim in the explanation false for this step? Check it against the facts below and, if unsure, the live step. Keys: <kbd>Y</kbd> correct, <kbd>N</kbd> contradiction, <kbd>←</kbd> <kbd>→</kbd> move.</p>
<div class="card">
  <p class="meta" id="where"></p>
  <p class="explain" id="explain"></p>
  <div class="row">
    <button class="ok" id="ok" aria-pressed="false">Correct (Y)</button>
    <button class="bad" id="bad" aria-pressed="false">Contradiction (N)</button>
    <select id="kind" aria-label="Kind of contradiction">
      <option value="">kind…</option><option>wrong-value</option><option>wrong-action</option>
      <option>wrong-reason</option><option>future-leak</option><option>wrong-code</option>
    </select>
    <input id="notes" placeholder="Notes (what is wrong)" aria-label="Notes">
  </div>
  <div class="row"><button id="prev">← Previous</button><button id="next">Next →</button><button id="todo">Next unlabelled</button><span class="status" id="status" role="status"></span></div>
</div>
<div class="card"><p class="meta">Facts the model saw</p><pre id="facts"></pre></div>
</main>
<script>
let rows = [], i = 0;
const $ = (id) => document.getElementById(id);
async function load() { rows = await (await fetch("/rows")).json(); i = Math.max(0, rows.findIndex((r) => r.label.contradiction === null && r.explanation)); show(); }
function done() { return rows.filter((r) => r.label.contradiction !== null).length; }
function show() {
  const r = rows[i];
  $("progress").textContent = (i + 1) + " of " + rows.length + " · " + done() + " labelled";
  $("where").innerHTML = "";
  const a = document.createElement("a"); a.href = "${LIVE}" + r.page; a.target = "_blank"; a.rel = "noopener"; a.textContent = r.id.split("__").join(" / ") + " (open this step)";
  $("where").append(a);
  $("explain").textContent = r.explanation ?? "(no explanation: skip this one)";
  $("facts").textContent = JSON.stringify(r.facts, null, 2);
  $("ok").setAttribute("aria-pressed", String(r.label.contradiction === false));
  $("bad").setAttribute("aria-pressed", String(r.label.contradiction === true));
  $("kind").value = r.label.kind ?? ""; $("notes").value = r.label.notes ?? "";
  $("status").textContent = "";
}
async function put(label) {
  rows[i].label = { ...rows[i].label, ...label };
  const res = await fetch("/label", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: rows[i].id, label: rows[i].label }) });
  $("status").textContent = res.ok ? "Saved" : "Not saved: is the script still running?";
  $("progress").textContent = (i + 1) + " of " + rows.length + " · " + done() + " labelled";
  $("ok").setAttribute("aria-pressed", String(rows[i].label.contradiction === false));
  $("bad").setAttribute("aria-pressed", String(rows[i].label.contradiction === true));
}
function move(d) { i = Math.min(rows.length - 1, Math.max(0, i + d)); show(); }
$("ok").onclick = async () => { await put({ contradiction: false, kind: null }); move(1); };
$("bad").onclick = () => { put({ contradiction: true }); $("kind").focus(); };
$("kind").onchange = () => put({ kind: $("kind").value || null });
$("notes").onchange = () => put({ notes: $("notes").value });
$("prev").onclick = () => move(-1); $("next").onclick = () => move(1);
$("todo").onclick = () => { const k = rows.findIndex((r, n) => n > i && r.label.contradiction === null && r.explanation); if (k >= 0) { i = k; show(); } };
document.addEventListener("keydown", (e) => {
  if (e.target.closest("input, select")) return;
  if (e.key === "y" || e.key === "Y") $("ok").click();
  else if (e.key === "n" || e.key === "N") $("bad").click();
  else if (e.key === "ArrowRight") move(1);
  else if (e.key === "ArrowLeft") move(-1);
});
load();
</script></body></html>`;

export function serveLabeller() {
  if (!existsSync(SAMPLE)) throw new Error("No sample yet: run `pnpm tutor sample` first.");
  let rows = load();
  save(rows);
  createServer((req, res) => {
    if (req.method === "GET" && req.url === "/") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(PAGE);
    } else if (req.method === "GET" && req.url === "/rows") {
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(rows));
    } else if (req.method === "POST" && req.url === "/label") {
      let body = "";
      req.on("data", (c: Buffer) => (body += c.toString()));
      req.on("end", () => {
        const { id, label } = JSON.parse(body) as { id: string; label: Label };
        rows = rows.map((r) => (r.id === id ? { ...r, label } : r));
        save(rows);
        res.writeHead(204).end();
      });
    } else {
      res.writeHead(404).end();
    }
  }).listen(PORT, "127.0.0.1", () => {
    console.log(
      `Labelling page: http://localhost:${PORT}  (labels save to evals/step-tutor/labels.jsonl; Ctrl+C to stop)`,
    );
  });
}
