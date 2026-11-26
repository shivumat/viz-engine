/**
 * Share links with their own preview image (docs/notes/share-previews.md).
 *
 * A share link is `/s/<topic>/<algo>?values=…&target=…&step=N`. Its HTML carries Open Graph tags
 * for that exact step and sends people on to the static algorithm page with the same query.
 * The image is `/og/<topic>/<algo>?…`, drawn on demand and cached by the CDN forever (the same
 * query always draws the same picture). Everything here validates the query first: anything too
 * big or invalid falls back to the algorithm's static preview.
 */
import type { Step } from "@shivumat/viz-core";
import { findDef, parseInput, type AlgorithmDef, type StageState, type UserInput } from "./catalog";

/** The plan's limits: the whole query at most 2 KB, the step at most 2,000. */
export const SHARE_LIMITS = { maxQueryBytes: 2048, maxStep: 2000 } as const;

/** The query keys a share link may carry, in the order they are written back. */
const KEYS = ["values", "ops", "target", "step"] as const;

export type ShareResult =
  | {
      ok: true;
      def: AlgorithmDef;
      input: UserInput;
      /** 1-based, as in the URL. */
      step: number;
      steps: number;
      current: Step<StageState>;
      /** The query rebuilt from the parsed values only: safe to put back into a URL or HTML. */
      query: string;
    }
  | { ok: false; reason: string; def: AlgorithmDef | undefined };

export function parseShare(topic: string, algo: string, search: string): ShareResult {
  const def = findDef(topic, algo);
  if (!def) return { ok: false, reason: "unknown algorithm", def };
  const raw = search.startsWith("?") ? search.slice(1) : search;
  if (new TextEncoder().encode(raw).length > SHARE_LIMITS.maxQueryBytes) {
    return { ok: false, reason: "query over 2 KB", def };
  }
  const params = new URLSearchParams(raw);

  const stepText = params.get("step");
  const step = stepText === null ? 1 : Number(stepText);
  if (!Number.isInteger(step) || step < 1 || step > SHARE_LIMITS.maxStep) {
    return { ok: false, reason: "step must be a whole number from 1 to 2,000", def };
  }

  let input = def.defaults;
  const text = params.get("values") ?? params.get("ops");
  if (text !== null) {
    const parsed = parseInput(def.kind, text, params.get("target") ?? "");
    if (!parsed.ok) return { ok: false, reason: parsed.error, def };
    input = parsed.input;
  }

  const trace = def.record(input);
  const current = trace.steps[step - 1];
  if (!current) return { ok: false, reason: "step past the end of the run", def };

  const clean = new URLSearchParams();
  for (const key of KEYS) {
    const value = key === "step" ? (step > 1 ? String(step) : null) : params.get(key);
    if (value !== null && (key === "step" || text !== null)) clean.set(key, value);
  }
  return {
    ok: true,
    def,
    input,
    step,
    steps: trace.steps.length,
    current,
    query: clean.toString(),
  };
}

/** The share link for a page URL (what "Copy link to this step" copies). */
export function shareUrl(pageUrl: URL): string {
  const url = new URL(pageUrl);
  url.pathname = `/s${url.pathname}`;
  for (const key of [...url.searchParams.keys()]) {
    if (!(KEYS as readonly string[]).includes(key)) url.searchParams.delete(key);
  }
  return url.toString();
}

/** Escapes text for an HTML attribute or text node. */
export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
