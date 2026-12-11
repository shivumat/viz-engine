/**
 * Public API of @shivumat/viz-react. Import "@shivumat/viz-react/styles.css" after the
 * @shivumat/tokens CSS (tokens.css and viz.css). The player is hand-written in viz-core.
 *
 * @packageDocumentation
 */
export { ArrayView, type ArrayTransition, type ArrayViewProps } from "./ArrayView.js";
export { BarsView, type BarsViewProps } from "./BarsView.js";
export { ChartView, type ChartViewProps } from "./ChartView.js";
export { LanesView, type LanesViewProps } from "./LanesView.js";
export {
  SceneView,
  type SceneTransition,
  type SceneTwins,
  type SceneViewProps,
} from "./SceneView.js";
export {
  CostMeter,
  stepKind,
  TraceStrip,
  Transport,
  type CostBound,
  type CostMeterProps,
  type StepKind,
  type TraceStripProps,
  type TransportProps,
} from "./instruments.js";
export {
  PlayerControls,
  usePlayer,
  usePlayerKeys,
  usePrefersReducedMotion,
  type Marker,
  type PlayerControlsProps,
} from "./player.js";
export {
  CodePanel,
  CostPanel,
  Narration,
  VariablesPanel,
  type CodePanelProps,
  type CostPanelProps,
  type VariablesPanelProps,
} from "./panels.js";
export {
  cellHighlights,
  changedVars,
  describeArray,
  formatValue,
  STATE_PRIORITY,
} from "./describe.js";
export { LayersView, type LayersViewProps, type MergeLanes } from "./LayersView.js";
export { recursionLayouts, type RangeNode, type RangeStatus } from "./semantics/recursion.js";
export {
  formulaOf,
  growthSurface,
  isTableRun,
  pageSurface,
  surfaceMax,
  valueSurface,
  type Beam,
  type Column,
  type GrowthInput,
  type ColumnTone,
  type Header,
  type Surface,
  type SurfaceInput,
} from "./semantics/surface.js";
export { StackView, type StackViewProps } from "./StackView.js";
export {
  framesOf,
  isStackRun,
  stackCards,
  type StackCard,
  type StackFrame,
} from "./semantics/stack.js";
