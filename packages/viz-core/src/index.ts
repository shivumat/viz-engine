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
  StepAction,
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
export {
  createPlayer,
  MAX_SPEED,
  MIN_SPEED,
  type Clock,
  type Player,
  type PlayerMode,
  type PlayerOptions,
  type PlayerState,
} from "./player/player.js";
export {
  arrayFrame,
  ease,
  type ArrayFrame,
  type FrameItem,
  type FrameOptions,
} from "./player/tween.js";
export {
  sceneFrame,
  type FrameEdge,
  type FrameNode,
  type SceneEdge,
  type SceneFrame,
  type SceneNode,
  type SceneState,
} from "./player/scene.js";
export { seriesAt, type ChartSeries, type ChartState } from "./player/chart.js";
