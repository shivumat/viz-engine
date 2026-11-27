import type { Algorithm, Predict, StepYield } from "@shivumat/viz-core";
import { list, mark, range, type ArrayState } from "./shared.js";
import { act, compared } from "./actions.js";

const code = [
  "function insertionSort(a: number[]) {",
  "  for (let i = 1; i < a.length; i++) {",
  "    const key = a[i];",
  "    let j = i - 1;",
  "    while (j >= 0 && a[j] > key) {",
  "      a[j + 1] = a[j];",
  "      j--;",
  "    }",
  "    a[j + 1] = key;",
  "  }",
  "  return a;",
  "}",
];

export const insertionSort: Algorithm<number[], ArrayState> = {
  meta: {
    id: "insertion-sort",
    topic: "sorting",
    title: "Insertion sort",
    complexity: { time: "O(n²)", space: "O(1)" },
    code: { language: "ts", lines: code },
  },
  *run(input): Generator<StepYield<ArrayState>, void, undefined> {
    const a = [...input];
    const n = a.length;
    let comparisons = 0;
    let writes = 0;
    const counters = () => ({ comparisons, writes });

    yield {
      line: 1,
      narration: `Start with the array ${list(a)}.`,
      state: { array: [...a] },
      vars: {},
      highlights: [],
      counters: counters(),
      action: act("start", []),
    };

    for (let i = 1; i < n; i++) {
      const key = a[i] ?? 0;
      yield {
        line: 3,
        narration: `Take ${key} as the key and insert it into the sorted part on its left.`,
        state: { array: [...a] },
        vars: { i, key },
        highlights: mark([i], "active", "key"),
        counters: counters(),
        action: act("pick", [i], { value: key }),
      };
      let j = i - 1;
      let pending: Predict | undefined;
      while (j >= 0) {
        const value = a[j] ?? 0;
        comparisons++;
        yield {
          line: 5,
          narration: `Compare ${value} with the key ${key}.`,
          state: { array: [...a] },
          vars: { i, key, j },
          highlights: mark([j], "compare", "j"),
          counters: counters(),
          action: compared([j], value, key),
        };
        const ask = {
          question: `${value} was compared with the key ${key}. What happens next?`,
          choices: [`Shift ${value} one place right`, `Insert ${key} at index ${j + 1}`],
          answer: value > key ? 0 : 1,
          explanation:
            value > key
              ? `${value} > ${key}, so ${value} moves right to make room and the scan goes on.`
              : `${value} ≤ ${key}, so the key belongs just after it, at index ${j + 1}.`,
        };
        if (value <= key) {
          pending = ask;
          break;
        }
        a[j + 1] = value;
        writes++;
        yield {
          line: 6,
          narration: `${value} is greater than ${key}, so shift it one place right.`,
          state: { array: [...a] },
          vars: { i, key, j },
          highlights: mark([j + 1], "change"),
          counters: counters(),
          action: act("shift", [j, j + 1], { value }),
          predict: ask,
        };
        j--;
      }
      a[j + 1] = key;
      writes++;
      yield {
        line: 9,
        narration: `Insert ${key} at index ${j + 1}.`,
        state: { array: [...a] },
        vars: { i, key, j },
        highlights: mark([j + 1], "change"),
        counters: counters(),
        action: act("place", [j + 1], { value: key }),
        predict: pending,
      };
    }

    yield {
      line: 11,
      narration: `The array is sorted: ${list(a)}.`,
      state: { array: [...a] },
      vars: {},
      highlights: mark(range(0, n - 1), "done"),
      counters: counters(),
      action: act("finish", []),
    };
  },
};
