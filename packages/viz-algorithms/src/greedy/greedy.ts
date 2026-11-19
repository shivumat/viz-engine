import type { Algorithm, Highlight, SceneNode, SceneState, StepYield } from "@shivumat/viz-core";
import { caption, hl } from "../structures/common.js";

type Yield = StepYield<SceneState>;

const jumpCode = [
  "function canJump(nums: number[]) {",
  "  let reach = 0;",
  "  for (let i = 0; i < nums.length; i++) {",
  "    if (i > reach) return false;",
  "    reach = Math.max(reach, i + nums[i]);",
  "  }",
  "  return true;",
  "}",
];

/** Jump game: walk left to right keeping the farthest index reachable so far. */
export const jumpGame: Algorithm<number[], SceneState> = {
  meta: {
    id: "jump-game",
    topic: "greedy",
    title: "Jump game (farthest reach)",
    complexity: { time: "O(n)", space: "O(1)" },
    code: { language: "ts", lines: jumpCode },
  },
  *run(nums): Generator<Yield, void, undefined> {
    const n = nums.length;
    let reach = 0;
    let checks = 0;
    const scene = (): SceneState => ({
      nodes: [
        ...nums.map((_, i) => caption(`i${i}`, String(i), i, -0.7)),
        ...nums.map((v, i): SceneNode => ({ id: `j${i}`, label: String(v), x: i, y: 0 })),
      ],
      edges: [],
      alt: `Jump lengths ${nums.join(", ")}; farthest reachable index so far ${reach}.`,
    });
    const reachable = (): Highlight[] =>
      nums.flatMap((_, k) => (k <= Math.min(reach, n - 1) ? [hl(`j${k}`, "evidence")] : []));
    yield {
      line: 2,
      narration: `Each number is the longest jump from that square. Can we get from square 0 to square ${n - 1}?`,
      state: scene(),
      vars: { i: null, reach },
      highlights: [hl("j0", "active", "start")],
      counters: { checks },
    };
    for (let i = 0; i < n; i++) {
      checks++;
      if (i > reach) {
        yield {
          line: 4,
          narration: `Square ${i} is past the farthest reach (${reach}): we are stuck.`,
          state: scene(),
          vars: { i, reach, answer: "no" },
          highlights: [...reachable(), hl(`j${i}`, "fail", "stuck")],
          counters: { checks },
        };
        return;
      }
      const before = reach;
      reach = Math.max(reach, i + (nums[i] ?? 0));
      const far = Math.min(reach, n - 1);
      yield {
        line: 5,
        narration:
          reach > before
            ? `From square ${i}, jumping up to ${nums[i]} reaches square ${i + (nums[i] ?? 0)}: the farthest reach grows to ${reach}.`
            : `From square ${i} we reach at most ${i + (nums[i] ?? 0)}; the farthest stays ${reach}.`,
        state: scene(),
        vars: { i, reach },
        highlights: [
          ...reachable(),
          hl(`j${i}`, "active", "i"),
          ...(far !== i ? [hl(`j${far}`, reach > before ? "change" : "compare", "reach")] : []),
        ],
        counters: { checks },
      };
      if (reach >= n - 1) break;
    }
    yield {
      line: 7,
      narration: `The reach covers the last square (${n - 1}): yes, we can get there.`,
      state: scene(),
      vars: { reach, answer: "yes" },
      highlights: [...reachable(), hl(`j${n - 1}`, "done", "end")],
      counters: { checks },
    };
  },
};

// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
export type IntervalInput = {
  intervals: [number, number][];
};

/** Timeline helpers shared by the interval algorithms. 1 time unit = SCALE layout units. */
const SCALE = 0.5;
const ROW = 0.95;
const bar = (id: string, [s, e]: [number, number], row: number, label?: string): SceneNode => ({
  id,
  label: label ?? `${s}–${e}`,
  x: ((s + e) / 2) * SCALE,
  y: row * ROW,
  w: (e - s) * SCALE,
});
const axis = (intervals: readonly [number, number][], row: number): SceneNode[] => {
  const lo = Math.min(...intervals.map((i) => i[0]));
  const hi = Math.max(...intervals.map((i) => i[1]));
  const step = hi - lo > 12 ? 4 : 2;
  const ticks: SceneNode[] = [];
  for (let t = Math.floor(lo / step) * step; t <= hi; t += step) {
    ticks.push(caption(`t${t}`, String(t), t * SCALE, row * ROW));
  }
  return ticks;
};
const fmt = (iv: readonly [number, number]) => `${iv[0]}–${iv[1]}`;

const schedCode = [
  "function maxMeetings(intervals: [number, number][]) {",
  "  intervals.sort((a, b) => a[1] - b[1]);  // earliest finish first",
  "  let freeAt = -Infinity, count = 0;",
  "  for (const [s, e] of intervals) {",
  "    if (s >= freeAt) { count++; freeAt = e; }",
  "  }",
  "  return count;",
  "}",
];

/** Activity selection: sort by finish time, then take every interval that starts after the last one ends. */
export const intervalScheduling: Algorithm<IntervalInput, SceneState> = {
  meta: {
    id: "interval-scheduling",
    topic: "greedy",
    title: "Interval scheduling (earliest finish first)",
    complexity: { time: "O(n log n) for the sort", space: "O(1) extra" },
    code: { language: "ts", lines: schedCode },
  },
  *run({ intervals }): Generator<Yield, void, undefined> {
    const n = intervals.length;
    const order = intervals.map((_, i) => i);
    let rowOf = order.slice();
    const chosen: number[] = [];
    let freeAt = -Infinity;
    let checks = 0;
    const scene = (marker: boolean): SceneState => ({
      nodes: [
        ...intervals.map((iv, i) => bar(`v${i}`, iv, rowOf[i] ?? i)),
        ...axis(intervals, n + 0.1),
        ...(marker && freeAt > -Infinity
          ? [caption("free", `free at ${freeAt}`, freeAt * SCALE, -0.8)]
          : []),
      ],
      edges: [],
      alt: `Intervals ${intervals.map(fmt).join(", ")}. Chosen so far: ${chosen.map((i) => fmt(intervals[i] ?? [0, 0])).join(", ") || "none"}.`,
    });
    const picked = (): Highlight[] => chosen.map((i) => hl(`v${i}`, "done"));
    yield {
      line: 1,
      narration: `Pick as many non-overlapping intervals as possible from ${intervals.map(fmt).join(", ")}.`,
      state: scene(false),
      vars: { count: 0 },
      highlights: [],
      counters: { checks },
    };
    const sorted = order
      .slice()
      .sort((a, b) => (intervals[a]?.[1] ?? 0) - (intervals[b]?.[1] ?? 0) || a - b);
    rowOf = order.map((i) => sorted.indexOf(i));
    yield {
      line: 2,
      narration: "Sort by finish time. Finishing early leaves the most room for the rest.",
      state: scene(false),
      vars: { count: 0 },
      highlights: [],
      counters: { checks },
    };
    for (const i of sorted) {
      const iv = intervals[i] ?? [0, 0];
      checks++;
      const fits = iv[0] >= freeAt;
      const was = freeAt;
      if (fits) {
        chosen.push(i);
        freeAt = iv[1];
      }
      yield {
        line: 5,
        narration: fits
          ? `${fmt(iv)} starts ${was === -Infinity ? "with nothing booked" : `at ${iv[0]}, after the last pick ends (${was})`}: take it.`
          : `${fmt(iv)} starts at ${iv[0]}, before ${was}: it overlaps, skip it.`,
        state: scene(true),
        vars: { count: chosen.length, freeAt: freeAt === -Infinity ? null : freeAt },
        highlights: [...picked(), hl(`v${i}`, fits ? "change" : "fail", fits ? "take" : "skip")],
        counters: { checks },
      };
    }
    yield {
      line: 7,
      narration: `${chosen.length} intervals fit: ${chosen.map((i) => fmt(intervals[i] ?? [0, 0])).join(", ")}.`,
      state: scene(false),
      vars: { answer: chosen.length },
      highlights: picked(),
      counters: { checks },
    };
  },
};

const mergeCode = [
  "function merge(intervals: [number, number][]) {",
  "  intervals.sort((a, b) => a[0] - b[0]);",
  "  const out: [number, number][] = [];",
  "  for (const [s, e] of intervals) {",
  "    const last = out.at(-1);",
  "    if (last && s <= last[1]) last[1] = Math.max(last[1], e);",
  "    else out.push([s, e]);",
  "  }",
  "  return out;",
  "}",
];

/** Merge overlapping intervals: sort by start, then stretch the last merged block or start a new one. */
export const mergeIntervals: Algorithm<IntervalInput, SceneState> = {
  meta: {
    id: "merge-intervals",
    topic: "intervals",
    title: "Merge intervals",
    complexity: { time: "O(n log n)", space: "O(n)" },
    code: { language: "ts", lines: mergeCode },
  },
  *run({ intervals }): Generator<Yield, void, undefined> {
    const n = intervals.length;
    let rowOf = intervals.map((_, i) => i);
    const out: [number, number][] = [];
    let checks = 0;
    const mergedRow = n + 0.4;
    const scene = (): SceneState => ({
      nodes: [
        ...intervals.map((iv, i) => bar(`v${i}`, iv, rowOf[i] ?? i)),
        caption("merged", "merged", -1.4, mergedRow * ROW),
        ...out.map((iv, k) => bar(`m${k}`, iv, mergedRow)),
        ...axis(intervals, mergedRow + 1),
      ],
      edges: [],
      alt: `Intervals ${intervals.map(fmt).join(", ")}. Merged so far: ${out.map(fmt).join(", ") || "none"}.`,
    });
    yield {
      line: 1,
      narration: `Merge every overlap in ${intervals.map(fmt).join(", ")}.`,
      state: scene(),
      vars: { merged: 0 },
      highlights: [],
      counters: { checks },
    };
    const sorted = intervals
      .map((_, i) => i)
      .sort((a, b) => (intervals[a]?.[0] ?? 0) - (intervals[b]?.[0] ?? 0) || a - b);
    rowOf = intervals.map((_, i) => sorted.indexOf(i));
    yield {
      line: 2,
      narration:
        "Sort by start time, so anything that overlaps the current block comes right after it.",
      state: scene(),
      vars: { merged: 0 },
      highlights: [],
      counters: { checks },
    };
    for (const i of sorted) {
      const [s, e] = intervals[i] ?? [0, 0];
      const last = out.at(-1);
      checks++;
      if (last && s <= last[1]) {
        const grew = e > last[1];
        const before = fmt(last);
        last[1] = Math.max(last[1], e);
        yield {
          line: 6,
          narration: grew
            ? `${fmt([s, e])} starts at ${s}, inside ${before}: stretch the block to ${fmt(last)}.`
            : `${fmt([s, e])} lies inside ${before}: nothing to add.`,
          state: scene(),
          vars: { merged: out.length },
          highlights: [
            hl(`v${i}`, "compare"),
            hl(`m${out.length - 1}`, grew ? "change" : "evidence"),
          ],
          counters: { checks },
        };
      } else {
        out.push([s, e]);
        yield {
          line: 7,
          narration: last
            ? `${fmt([s, e])} starts after ${last[1]}: a gap, so start a new block.`
            : `${fmt([s, e])} opens the first block.`,
          state: scene(),
          vars: { merged: out.length },
          highlights: [hl(`v${i}`, "compare"), hl(`m${out.length - 1}`, "change", "new")],
          counters: { checks },
        };
      }
    }
    yield {
      line: 9,
      narration: `${n} intervals become ${out.length}: ${out.map(fmt).join(", ")}.`,
      state: scene(),
      vars: { answer: out.map(fmt).join(", ") },
      highlights: out.map((_, k) => hl(`m${k}`, "done")),
      counters: { checks },
    };
  },
};

const roomsCode = [
  "function minRooms(meetings: [number, number][]) {",
  "  meetings.sort((a, b) => a[0] - b[0]);",
  "  const ends = new MinHeap<number>();  // when each room frees up",
  "  for (const [s, e] of meetings) {",
  "    if (ends.size && ends.peek() <= s) ends.pop();  // reuse that room",
  "    ends.push(e);",
  "  }",
  "  return ends.size;",
  "}",
];

/** Meeting rooms: in start order, reuse the room that frees up first, or open a new one. */
export const meetingRooms: Algorithm<IntervalInput, SceneState> = {
  meta: {
    id: "meeting-rooms",
    topic: "intervals",
    title: "Meeting rooms (fewest rooms)",
    complexity: { time: "O(n log n)", space: "O(n)" },
    code: { language: "ts", lines: roomsCode },
  },
  *run({ intervals }): Generator<Yield, void, undefined> {
    const n = intervals.length;
    let rowOf = intervals.map((_, i) => i);
    const roomOf = new Map<number, number>();
    const roomEnd: { end: number; last: number }[] = [];
    let checks = 0;
    // Rooms needed, worked out first so the lanes sit at the top from the start and the
    // waiting meetings below them rise into place.
    const total = (() => {
      const ends: number[] = [];
      for (const [s, e] of [...intervals].sort((a, b) => a[0] - b[0])) {
        const k = ends.indexOf(Math.min(...ends));
        if (ends.length && (ends[k] ?? Infinity) <= s) ends[k] = e;
        else ends.push(e);
      }
      return ends.length;
    })();
    const lane = (r: number) => r;
    const waitRow = (k: number) => total + 1.2 + k;
    const scene = (): SceneState => ({
      nodes: [
        ...intervals.map((iv, i) =>
          bar(`v${i}`, iv, roomOf.has(i) ? lane(roomOf.get(i) ?? 0) : waitRow(rowOf[i] ?? i)),
        ),
        ...roomEnd.map((_, r) => caption(`r${r}`, `room ${r + 1}`, -1.6, lane(r) * ROW)),
        ...axis(intervals, total + 0.1),
        ...(roomOf.size < n ? [caption("wait", "waiting", -1.6, waitRow(0) * ROW)] : []),
      ],
      edges: [],
      alt: `Meetings ${intervals.map(fmt).join(", ")}. ${roomEnd.length} room${roomEnd.length === 1 ? "" : "s"} in use: ${roomEnd
        .map((r, k) => `room ${k + 1} free at ${r.end}`)
        .join(", ")}.`,
    });
    yield {
      line: 1,
      narration: `How many rooms do ${intervals.map(fmt).join(", ")} need?`,
      state: scene(),
      vars: { rooms: 0 },
      highlights: [],
      counters: { checks, rooms: 0 },
    };
    const sorted = intervals
      .map((_, i) => i)
      .sort((a, b) => (intervals[a]?.[0] ?? 0) - (intervals[b]?.[0] ?? 0) || a - b);
    rowOf = intervals.map((_, i) => sorted.indexOf(i));
    yield {
      line: 2,
      narration: "Sort by start time and seat the meetings one by one.",
      state: scene(),
      vars: { rooms: 0 },
      highlights: [],
      counters: { checks, rooms: 0 },
    };
    for (const i of sorted) {
      const [s, e] = intervals[i] ?? [0, 0];
      checks++;
      // The room that frees up first (a min-heap's top).
      let free = -1;
      roomEnd.forEach((r, k) => {
        if (free < 0 || r.end < (roomEnd[free]?.end ?? Infinity)) free = k;
      });
      const reuse = free >= 0 && (roomEnd[free]?.end ?? Infinity) <= s;
      const firstEnd = free >= 0 ? roomEnd[free]?.end : undefined;
      const lastIn = free >= 0 ? roomEnd[free]?.last : undefined;
      const room = reuse ? free : roomEnd.length;
      if (reuse) roomEnd[room] = { end: e, last: i };
      else roomEnd.push({ end: e, last: i });
      roomOf.set(i, room);
      yield {
        line: reuse ? 5 : 6,
        narration: reuse
          ? `${fmt([s, e])} starts at ${s}; room ${room + 1} is free from ${firstEnd}. Reuse it.`
          : firstEnd === undefined
            ? `${fmt([s, e])} goes in room 1.`
            : `${fmt([s, e])} starts at ${s}, but the earliest room frees up at ${firstEnd}. Open room ${room + 1}.`,
        state: scene(),
        vars: { rooms: roomEnd.length },
        highlights: [
          ...(lastIn !== undefined ? [hl(`v${lastIn}`, "compare", "earliest end")] : []),
          hl(`v${i}`, reuse ? "change" : "active", reuse ? "reuse" : "new room"),
        ],
        counters: { checks, rooms: roomEnd.length },
      };
    }
    yield {
      line: 8,
      narration: `${roomEnd.length} room${roomEnd.length === 1 ? "" : "s"} needed: that is the most meetings running at once.`,
      state: scene(),
      vars: { answer: roomEnd.length },
      highlights: intervals.map((_, i) => hl(`v${i}`, "done")),
      counters: { checks, rooms: roomEnd.length },
    };
  },
};
