/**
 * Text alternatives. Every visual primitive renders one of these for screen readers, so
 * the picture and the sentence are generated from the same step and cannot disagree.
 */
import type { Highlight, Step, VarValue, VizState } from "@shivumat/viz-core";

/** When a cell carries several highlights, the most informative state draws its outline. */
export const STATE_PRIORITY: readonly VizState[] = [
  "fail",
  "change",
  "compare",
  "active",
  "evidence",
  "done",
];

const VERB: Record<VizState, string> = {
  compare: "Comparing",
  change: "Changed",
  active: "Active",
  done: "Final",
  fail: "Failing",
  evidence: "Linked to evidence",
};

export interface CellHighlight {
  index: number;
  state: VizState | undefined;
  labels: string[];
}

const ARRAY_TARGET = /^array\[(\d+)\]$/;

/** Groups a step's `array[i]` highlights by cell: the winning state and every label. */
export function cellHighlights(highlights: readonly Highlight[], length: number): CellHighlight[] {
  const cells: CellHighlight[] = Array.from({ length }, (_, index) => ({
    index,
    state: undefined,
    labels: [],
  }));
  for (const h of highlights) {
    const match = ARRAY_TARGET.exec(h.target);
    const cell = match ? cells[Number(match[1])] : undefined;
    if (!cell) continue;
    if (h.label) cell.labels.push(h.label);
    if (
      cell.state === undefined ||
      STATE_PRIORITY.indexOf(h.state) < STATE_PRIORITY.indexOf(cell.state)
    ) {
      cell.state = h.state;
    }
  }
  return cells;
}

function joinWords(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

const ref = (index: number, values: readonly number[]) => `index ${index} (${values[index]})`;

/** "Array of 3 values: 3, 1, 2. Comparing index 0 (3) and index 1 (1). Pointer j at index 0." */
export function describeArray(values: readonly number[], highlights: readonly Highlight[]): string {
  if (values.length === 0) return "Empty array.";
  const shown =
    values.length > 20
      ? `${values.slice(0, 20).join(", ")}, and ${values.length - 20} more`
      : values.join(", ");
  const parts = [
    `Array of ${values.length} ${values.length === 1 ? "value" : "values"}: ${shown}.`,
  ];
  const cells = cellHighlights(highlights, values.length);
  for (const state of STATE_PRIORITY) {
    const indices = cells.filter((c) => c.state === state).map((c) => c.index);
    if (indices.length === 0) continue;
    parts.push(
      state === "done" && indices.length > 3
        ? `Final: indices ${joinWords(indices.map(String))}.`
        : `${VERB[state]} ${joinWords(indices.map((i) => ref(i, values)))}.`,
    );
  }
  const pointers = cells.flatMap((c) => c.labels.map((label) => `${label} at index ${c.index}`));
  if (pointers.length > 0) {
    parts.push(`${pointers.length === 1 ? "Pointer" : "Pointers"} ${joinWords(pointers)}.`);
  }
  return parts.join(" ");
}

export function formatValue(value: VarValue | undefined): string {
  if (value === null || value === undefined) return "—";
  return String(value);
}

/** Variables whose value differs from the previous step (or that are new). */
export function changedVars(step: Pick<Step, "vars">, previous?: Pick<Step, "vars">): Set<string> {
  const changed = new Set<string>();
  if (!previous) return changed;
  for (const [name, value] of Object.entries(step.vars)) {
    if (!(name in previous.vars) || previous.vars[name] !== value) changed.add(name);
  }
  return changed;
}
