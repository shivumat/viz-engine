/**
 * Public API of @shivumat/viz-core. The trace recorder and player are owner-reviewed
 * zones (see HANDWRITTEN.md and docs/notes/). Runtime validation lives in `@shivumat/viz-core/schema`.
 */
export const VERSION = "0.0.0";

export type {
  Algorithm,
  AlgorithmMeta,
  Highlight,
  Json,
  Predict,
  Step,
  StepYield,
  Trace,
  VarValue,
  VizState,
} from "./types.js";

export {
  recordTrace,
  TraceTooLongError,
  type RecordedTrace,
  type RecordOptions,
} from "./trace/recorder.js";
