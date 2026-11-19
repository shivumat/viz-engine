/**
 * Message Batches for precomputing explanations (decision D15: the public Tutor is static
 * JSON). Batch requests cost half the normal price and most finish within an hour.
 */
import Anthropic from "@anthropic-ai/sdk";
import { SYSTEM_PROMPT } from "./prompt.js";

/** Sonnet 5.5: the plan's choice for this job (cost); low effort, since each answer is short. */
export const TUTOR_MODEL = "claude-sonnet-5-5";

/** A client reading ANTHROPIC_API_KEY from the environment (never from a file in the repo). */
export const createClient = () => new Anthropic();
/** Batch prices per million tokens for TUTOR_MODEL: half of $2 input / $10 output. */
export const BATCH_PRICE = { inputPerMTok: 1, outputPerMTok: 5 } as const;

export interface TutorRequest {
  custom_id: string;
  user: string;
}

export function batchParams(r: TutorRequest) {
  return {
    custom_id: r.custom_id,
    params: {
      model: TUTOR_MODEL,
      max_tokens: 4000,
      output_config: { effort: "low" as const },
      system: SYSTEM_PROMPT,
      messages: [{ role: "user" as const, content: r.user }],
    },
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

export async function submitBatch(client: Anthropic, requests: readonly TutorRequest[]) {
  return client.messages.batches.create({ requests: requests.map(batchParams) });
}

export interface BatchOutcome {
  custom_id: string;
  text: string | null;
  error?: string;
  inputTokens: number;
  outputTokens: number;
}

/** Status of a batch, and its results once it has ended. */
export async function collectBatch(
  client: Anthropic,
  id: string,
): Promise<{ status: string; counts: Record<string, number>; outcomes?: BatchOutcome[] }> {
  const batch = await client.messages.batches.retrieve(id);
  const counts = { ...batch.request_counts } as unknown as Record<string, number>;
  if (batch.processing_status !== "ended") return { status: batch.processing_status, counts };
  const outcomes: BatchOutcome[] = [];
  for await (const r of await client.messages.batches.results(id)) {
    if (r.result.type === "succeeded") {
      const m = r.result.message;
      const text = m.content
        .flatMap((b) => (b.type === "text" ? [b.text] : []))
        .join(" ")
        .trim();
      outcomes.push({
        custom_id: r.custom_id,
        text: m.stop_reason === "refusal" ? null : text || null,
        ...(m.stop_reason === "refusal" ? { error: "refusal" } : {}),
        inputTokens: m.usage.input_tokens,
        outputTokens: m.usage.output_tokens,
      });
    } else {
      outcomes.push({
        custom_id: r.custom_id,
        text: null,
        error: r.result.type,
        inputTokens: 0,
        outputTokens: 0,
      });
    }
  }
  return { status: "ended", counts, outcomes };
}

/** One explanation, asked directly (full price, seconds): for filling the few steps a batch missed. */
export async function explainOne(
  client: Anthropic,
  user: string,
): Promise<{ text: string | null; inputTokens: number; outputTokens: number }> {
  const { params } = batchParams({ custom_id: "single", user });
  const m = await client.messages.create(params);
  const text = m.content
    .flatMap((b) => (b.type === "text" ? [b.text] : []))
    .join(" ")
    .trim();
  return {
    text: m.stop_reason === "refusal" ? null : text || null,
    inputTokens: m.usage.input_tokens,
    outputTokens: m.usage.output_tokens,
  };
}

/** Normal (non-batch) prices per million tokens for TUTOR_MODEL. */
export const DIRECT_PRICE = { inputPerMTok: 2, outputPerMTok: 10 } as const;
