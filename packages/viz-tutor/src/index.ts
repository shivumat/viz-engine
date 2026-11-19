/** Public API of @shivumat/viz-tutor. The Anthropic client lives in "./batch", not here. */
export {
  customId,
  parseCustomId,
  stepFacts,
  SYSTEM_PROMPT,
  traceFingerprint,
  userPrompt,
  type TutorFile,
} from "./prompt.js";
export {
  checkExplanation,
  factNumbers,
  MAX_WORDS,
  sentences,
  type Issue,
  type IssueKind,
} from "./check.js";
