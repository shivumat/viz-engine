/**
 * Public API of @shivumat/viz-core. The trace recorder and player are hand-written
 * (see HANDWRITTEN.md). Runtime validation lives in `@shivumat/viz-core/schema`.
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
