/**
 * Line-chart state for growth curves (Big-O). Each series holds one value per n = 1..values.length;
 * a step says how far along n the chart is drawn, and the view tweens n between steps so the
 * curves grow as you scrub. Plain JSON, like every step state.
 */

// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
export type ChartSeries = { id: string; label: string; values: number[] };

// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
export type ChartState = {
  chart: {
    /** How far along the x axis the curves are drawn (1-based). */
    n: number;
    /** Top of the y axis; larger values leave the chart. */
    yMax: number;
    xLabel: string;
    yLabel: string;
    series: ChartSeries[];
  };
  alt?: string;
};

/** Value of a series at a fractional n, interpolating between whole values. */
export function seriesAt(values: readonly number[], n: number): number {
  const i = Math.max(1, Math.min(values.length, n));
  const lo = Math.floor(i);
  const a = values[lo - 1] ?? 0;
  const b = values[Math.min(values.length, lo + 1) - 1] ?? a;
  return a + (b - a) * (i - lo);
}
