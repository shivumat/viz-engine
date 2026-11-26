/**
 * Runtime validation for the viz-core contract (`@shivumat/viz-core/schema`).
 * Kept out of the main entry so the engine ships without Zod. Consumers that receive a
 * trace over the wire (embeds, the Step Tutor, the Copilot replay) validate with
 * `parseTrace`; non-TypeScript consumers use `vizJsonSchemas`.
 */
import { z } from "zod";
import type { AlgorithmMeta, Highlight, Json, Predict, Step, StepAction, Trace } from "./types.js";

const kebab = /^[a-z0-9]+(-[a-z0-9]+)*$/;
/** `array[3]`, `grid[2][5]`, `tree.left`, `graph.n7`, `stack` */
const targetPath = /^[a-z][A-Za-z0-9]*(\[\d+\]|\.[A-Za-z0-9_-]+)*$/;

export const JsonSchema: z.ZodType<Json> = z.lazy(() =>
  z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.null(),
    z.array(JsonSchema),
    z.record(z.string(), JsonSchema),
  ]),
);

export const VizStateSchema = z.enum(["active", "compare", "change", "done", "fail", "evidence"]);

export const HighlightSchema = z.object({
  target: z.string().regex(targetPath, "target must address the state, e.g. array[3] or tree.left"),
  state: VizStateSchema,
  label: z.string().min(1).max(12).optional(),
});

export const PredictSchema = z
  .object({
    question: z.string().min(1),
    choices: z.array(z.string().min(1)).min(2).max(4),
    answer: z.number().int().nonnegative(),
    explanation: z.string().min(1).optional(),
  })
  .refine((p) => p.answer < p.choices.length, {
    message: "answer must index into choices",
    path: ["answer"],
  });

export const StepActionSchema = z.object({
  verb: z.string().regex(kebab, "verb must be kebab-case, e.g. compare or sift-up"),
  targets: z.array(
    z.string().regex(targetPath, "target must address the state, e.g. array[3] or tree.left"),
  ),
  detail: z.record(z.string(), JsonSchema).optional(),
});

export const StepSchema = z.object({
  index: z.number().int().nonnegative(),
  line: z.number().int().positive().nullable(),
  narration: z.string().min(1).max(280),
  state: JsonSchema,
  vars: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])),
  highlights: z.array(HighlightSchema),
  counters: z.record(z.string(), z.number().int().nonnegative()),
  predict: PredictSchema.optional(),
  action: StepActionSchema.optional(),
});

export const AlgorithmMetaSchema = z.object({
  id: z.string().regex(kebab),
  topic: z.string().regex(kebab),
  title: z.string().min(1),
  complexity: z.object({ time: z.string().min(1), space: z.string().min(1) }),
  code: z.object({
    language: z.enum(["ts", "python"]),
    lines: z.array(z.string()).min(1),
  }),
});

export const TraceSchema = z
  .object({
    version: z.literal(1),
    algorithm: AlgorithmMetaSchema,
    input: JsonSchema,
    steps: z.array(StepSchema).min(1),
  })
  .superRefine((trace, ctx) => {
    const lines = trace.algorithm.code.lines.length;
    const last: Record<string, number> = {};
    trace.steps.forEach((step, i) => {
      if (step.index !== i) {
        ctx.addIssue({
          code: "custom",
          path: ["steps", i, "index"],
          message: `index must be ${i}`,
        });
      }
      if (step.line !== null && step.line > lines) {
        ctx.addIssue({
          code: "custom",
          path: ["steps", i, "line"],
          message: `line ${step.line} is past the end of the code (${lines} lines)`,
        });
      }
      for (const [name, value] of Object.entries(step.counters)) {
        if (value < (last[name] ?? 0)) {
          ctx.addIssue({
            code: "custom",
            path: ["steps", i, "counters", name],
            message: `counter "${name}" went down from ${last[name]} to ${value}`,
          });
        }
        last[name] = value;
      }
    });
  });

/** Validates an unknown value as a trace, with every issue's path in the message. */
export function parseTrace(value: unknown): Trace {
  const result = TraceSchema.safeParse(value);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`);
    throw new Error(`Invalid trace: ${issues.join("; ")}`);
  }
  return result.data as Trace;
}

/** JSON Schema forms of the contract, for non-TypeScript consumers. */
export const vizJsonSchemas = {
  Step: z.toJSONSchema(StepSchema),
  Trace: z.toJSONSchema(TraceSchema),
} as const;

// Compile-time checks that the schemas and the hand-written types never drift apart.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const typesMatch: [
  Same<z.infer<typeof HighlightSchema>, Highlight>,
  Same<z.infer<typeof PredictSchema>, Predict>,
  Same<z.infer<typeof StepActionSchema>, StepAction>,
  Same<z.infer<typeof StepSchema>, Step>,
  Same<z.infer<typeof AlgorithmMetaSchema>, AlgorithmMeta>,
] = [true, true, true, true, true];
void typesMatch;
