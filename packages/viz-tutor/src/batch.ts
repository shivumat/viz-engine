/**
 * Batches for precomputing explanations (decision D15: the public Tutor is static JSON). Batch
 * requests cost half the normal price and most finish within an hour.
 *
 * Calls go through `@shivumat/llm-client` (pinned), its batch primitives and its typed errors, the
 * same client every project uses. The settings match the run that produced the published
 * explanations and the Tutor eval: Sonnet 5.5, low effort, 4,000 output tokens at most, no prompt
 * cache breakpoint and no server-side refusal fallback (a refusal stays a refusal, never another
 * model's answer).
 */
import {
  AnthropicProvider,
  createLlmClient,
  type CompletionRequest,
  type CompletionResult,
  type LlmClient,
} from "@shivumat/llm-client";
import { SYSTEM_PROMPT } from "./prompt.js";

/** Sonnet 5.5: the plan's choice for this job (cost); low effort, since each answer is short. */
export const TUTOR_MODEL = "claude-sonnet-5-5";
export const TUTOR_TASK = "viz-tutor.explain";

/** A client whose provider reads ANTHROPIC_API_KEY from the environment (never from a file). */
export const createClient = (): LlmClient =>
  createLlmClient({
    provider: new AnthropicProvider({ cacheSystemPrompt: false, refusalFallback: false }),
    defaultModel: TUTOR_MODEL,
  });

/** Batch prices per million tokens for TUTOR_MODEL: half of $2 input / $10 output. */
export const BATCH_PRICE = { inputPerMTok: 1, outputPerMTok: 5 } as const;

export interface TutorRequest {
  custom_id: string;
  user: string;
}

/** The llm-client request for one step's explanation. */
export function tutorRequest(user: string): CompletionRequest {
  return {
    task: TUTOR_TASK,
    model: TUTOR_MODEL,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: user },
    ],
    maxOutputTokens: 4000,
    effort: "low",
  };
}

/** Rough cost before sending: ~4 characters a token; thinking at low effort plus ~80 words out. */
export function estimateCost(requests: readonly TutorRequest[]): {
  inputTokens: number;
  outputTokens: number;
  usd: number;
} {
  const inputTokens = Math.round(
    requests.reduce((s, r) => s + r.user.length + SYSTEM_PROMPT.length, 0) / 4,
  );
  const outputTokens = requests.length * 400;
  const usd =
    (inputTokens * BATCH_PRICE.inputPerMTok + outputTokens * BATCH_PRICE.outputPerMTok) / 1e6;
  return { inputTokens, outputTokens, usd };
}

export async function submitBatch(
  client: LlmClient,
  requests: readonly TutorRequest[],
): Promise<{ id: string }> {
  return client.submitBatch(
    requests.map((r) => ({ customId: r.custom_id, request: tutorRequest(r.user) })),
  );
}

export interface BatchOutcome {
  custom_id: string;
  text: string | null;
  error?: string;
  inputTokens: number;
  outputTokens: number;
}

/** The explanation in a result, or null for a refusal or an empty answer. */
function textOf(result: CompletionResult): { text: string | null; error?: string } {
  if (result.stopReason === "refusal") return { text: null, error: "refusal" };
  const text = typeof result.output === "string" ? result.output.trim() : "";
  return { text: text || null };
}

/** Status of a batch, and its results once it has ended. */
export async function collectBatch(
  client: LlmClient,
  id: string,
): Promise<{ status: string; counts: Record<string, number>; outcomes?: BatchOutcome[] }> {
  const batch = await client.pollBatch(id);
  const counts: Record<string, number> = { ...batch.counts };
  if (batch.state !== "ended") return { status: batch.state, counts };
  const outcomes: BatchOutcome[] = [];
  for await (const r of client.batchResults(id, { task: TUTOR_TASK })) {
    if (r.type === "succeeded") {
      outcomes.push({
        custom_id: r.customId,
        ...textOf(r.result),
        inputTokens: r.result.usage.inputTokens,
        outputTokens: r.result.usage.outputTokens,
      });
    } else {
      outcomes.push({
        custom_id: r.customId,
        text: null,
        error: r.type,
        inputTokens: 0,
        outputTokens: 0,
      });
    }
  }
  return { status: "ended", counts, outcomes };
}

/** One explanation, asked directly (full price, seconds): for filling the few steps a batch missed. */
export async function explainOne(
  client: LlmClient,
  user: string,
): Promise<{ text: string | null; inputTokens: number; outputTokens: number }> {
  const result = await client.complete(tutorRequest(user));
  return {
    text: textOf(result).text,
    inputTokens: result.usage.inputTokens,
    outputTokens: result.usage.outputTokens,
  };
}

/** Normal (non-batch) prices per million tokens for TUTOR_MODEL. */
export const DIRECT_PRICE = { inputPerMTok: 2, outputPerMTok: 10 } as const;
