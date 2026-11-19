import type { Algorithm, SceneEdge, SceneNode, SceneState, StepYield } from "@shivumat/viz-core";
import { caption, hl } from "./common.js";
import type { OpsInput } from "./linear.js";

type Yield = StepYield<SceneState>;

// eslint-disable-next-line @typescript-eslint/consistent-type-definitions
export type HashInput = { keys: number[]; size: number };

const mod = (k: number, m: number) => ((k % m) + m) % m;

const chainCode = [
  "class ChainedMap {",
  "  buckets: number[][] = Array.from({ length: m }, () => []);",
  "  insert(key: number) {",
  "    const b = this.buckets[key % m];",
  "    if (!b.includes(key)) b.push(key);",
  "  }",
  "}",
];

/** Hash table with separate chaining: each bucket holds a linked chain of the keys that land there. */
export const hashChaining: Algorithm<HashInput, SceneState> = {
  meta: {
    id: "hash-chaining",
    topic: "hashing",
    title: "Hash table: separate chaining",
    complexity: { time: "O(1) average, O(n) if every key collides", space: "O(n + m)" },
    code: { language: "ts", lines: chainCode },
  },
  *run({ keys, size }): Generator<Yield, void, undefined> {
    const m = Math.max(1, size);
    const buckets: { id: string; key: number }[][] = Array.from({ length: m }, () => []);
    let probes = 0;
    let made = 0;
    const scene = (): SceneState => {
      const nodes: SceneNode[] = [caption("b", "bucket", 0, -0.9)];
      const edges: SceneEdge[] = [];
      buckets.forEach((chain, b) => {
        nodes.push({ id: `bucket${b}`, label: String(b), x: 0, y: b * 0.85, shape: "circle" });
        chain.forEach((item, k) => {
          nodes.push({ id: item.id, label: String(item.key), x: 1.4 + k * 1.2, y: b * 0.85 });
          edges.push({
            id: `link.${item.id}`,
            from: k === 0 ? `bucket${b}` : (chain[k - 1]?.id ?? ""),
            to: item.id,
          });
        });
      });
      return {
        nodes,
        edges,
        alt:
          buckets
            .map((c, b) => `bucket ${b}: ${c.map((x) => x.key).join(", ") || "empty"}`)
            .join("; ") + ".",
      };
    };
    yield {
      line: 2,
      narration: `A table of ${m} buckets. Each key goes in bucket key mod ${m}.`,
      state: scene(),
      vars: { m },
      highlights: [],
      counters: { probes },
    };
    for (const key of keys) {
      const b = mod(key, m);
      const chain = buckets[b] ?? [];
      yield {
        line: 4,
        narration: `${key} mod ${m} = ${b}: bucket ${b}${chain.length ? `, which already holds ${chain.map((x) => x.key).join(", ")} (a collision)` : ""}.`,
        state: scene(),
        vars: { key, bucket: b },
        highlights: [hl(`bucket${b}`, "active", "h(k)")],
        counters: { probes },
      };
      let dup = false;
      for (const item of chain) {
        probes++;
        if (item.key === key) dup = true;
        yield {
          line: 5,
          narration:
            item.key === key
              ? `${key} is already here: nothing to add.`
              : `${item.key} is not ${key}: keep walking the chain.`,
          state: scene(),
          vars: { key, bucket: b },
          highlights: [
            hl(`bucket${b}`, "active"),
            hl(item.id, item.key === key ? "done" : "compare"),
          ],
          counters: { probes },
        };
        if (dup) break;
      }
      if (!dup) {
        const item = { id: `k${made++}`, key };
        chain.push(item);
        yield {
          line: 5,
          narration: `Append ${key} to the end of bucket ${b}'s chain.`,
          state: scene(),
          vars: { key, bucket: b, length: chain.length },
          highlights: [hl(item.id, "change", "new")],
          counters: { probes },
        };
      }
    }
    const longest = Math.max(...buckets.map((c) => c.length));
    yield {
      line: 7,
      narration: `All keys stored. Load factor ${(keys.length / m).toFixed(2)}; the longest chain has ${longest}.`,
      state: scene(),
      vars: { m, keys: keys.length },
      highlights: [],
      counters: { probes },
    };
  },
};

const probeCode = [
  "class ProbingMap {",
  "  slots: (number | null)[] = Array(m).fill(null);",
  "  insert(key: number) {",
  "    let i = key % m;",
  "    while (this.slots[i] !== null && this.slots[i] !== key) i = (i + 1) % m;",
  "    this.slots[i] = key;",
  "  }",
  "}",
];

/** Open addressing with linear probing: on a collision, try the next slot, wrapping around. */
export const hashProbing: Algorithm<HashInput, SceneState> = {
  meta: {
    id: "hash-linear-probing",
    topic: "hashing",
    title: "Hash table: linear probing",
    complexity: { time: "O(1) average while the table is under about 70% full", space: "O(m)" },
    code: { language: "ts", lines: probeCode },
  },
  *run({ keys, size }): Generator<Yield, void, undefined> {
    const m = Math.max(1, size);
    const slots: ({ id: string; key: number } | null)[] = Array.from({ length: m }, () => null);
    let probes = 0;
    let made = 0;
    const scene = (): SceneState => {
      const nodes: SceneNode[] = [caption("slot", "slot", -1.2, 1.1)];
      slots.forEach((item, i) => {
        nodes.push({ id: `slot${i}`, label: String(i), x: i, y: 1.1, shape: "circle" });
        if (item) nodes.push({ id: item.id, label: String(item.key), x: i, y: 0 });
      });
      return {
        nodes,
        edges: [],
        alt: `Slots: ${slots.map((s, i) => `${i}: ${s ? s.key : "empty"}`).join(", ")}.`,
      };
    };
    yield {
      line: 2,
      narration: `${m} empty slots. Each key starts at slot key mod ${m}.`,
      state: scene(),
      vars: { m },
      highlights: [],
      counters: { probes },
    };
    for (const key of keys) {
      if (slots.every((s) => s !== null && s.key !== key)) {
        yield {
          line: 5,
          narration: `The table is full: ${key} cannot be stored. Real tables resize long before this.`,
          state: scene(),
          vars: { key },
          highlights: [],
          counters: { probes },
        };
        continue;
      }
      let i = mod(key, m);
      yield {
        line: 4,
        narration: `${key} mod ${m} = ${i}: try slot ${i}.`,
        state: scene(),
        vars: { key, slot: i },
        highlights: [hl(`slot${i}`, "active", "try")],
        counters: { probes },
      };
      for (;;) {
        probes++;
        const here = slots[i];
        if (!here || here.key === key) break;
        const next = (i + 1) % m;
        yield {
          line: 5,
          narration: `Slot ${i} holds ${here.key}: collision, try slot ${next}${next === 0 ? " (wrapping around)" : ""}.`,
          state: scene(),
          vars: { key, slot: i },
          highlights: [
            hl(`slot${i}`, "compare"),
            hl(here.id, "compare"),
            hl(`slot${next}`, "active", "try"),
          ],
          counters: { probes },
        };
        i = next;
      }
      if (!slots[i]) {
        const item = { id: `k${made++}`, key };
        slots[i] = item;
        yield {
          line: 6,
          narration: `Slot ${i} is free: store ${key} there.`,
          state: scene(),
          vars: { key, slot: i },
          highlights: [hl(item.id, "change", "new")],
          counters: { probes },
        };
      } else {
        yield {
          line: 5,
          narration: `${key} is already in slot ${i}.`,
          state: scene(),
          vars: { key, slot: i },
          highlights: [hl(slots[i]?.id ?? "", "done")],
          counters: { probes },
        };
      }
    }
    const used = slots.filter(Boolean).length;
    yield {
      line: 7,
      narration: `Done: ${used} of ${m} slots used (load factor ${(used / m).toFixed(2)}) after ${probes} probes.`,
      state: scene(),
      vars: { m, used },
      highlights: [],
      counters: { probes },
    };
  },
};

const ringCode = [
  "class RingBuffer {",
  "  buf = Array(capacity); head = 0; size = 0;",
  "  push(x) { if (this.size === capacity) return false; this.buf[(this.head + this.size++) % capacity] = x; }",
  "  shift() { const x = this.buf[this.head]; this.head = (this.head + 1) % capacity; this.size--; return x; }",
  "}",
];

const CAPACITY = 6;

/** A fixed-size circular buffer: head and tail chase each other round a ring; nothing ever moves. */
export const ringBuffer: Algorithm<OpsInput, SceneState> = {
  meta: {
    id: "circular-buffer",
    topic: "stacks-and-queues",
    title: "Circular buffer (ring queue)",
    complexity: { time: "O(1) per operation", space: "O(capacity)" },
    code: { language: "ts", lines: ringCode },
  },
  *run({ ops }): Generator<Yield, void, undefined> {
    const buf: ({ id: string; value: string } | null)[] = Array.from(
      { length: CAPACITY },
      () => null,
    );
    let head = 0;
    let size = 0;
    let made = 0;
    let operations = 0;
    const at = (i: number) => {
      const angle = -Math.PI / 2 + (2 * Math.PI * i) / CAPACITY;
      return { x: 2 + 1.6 * Math.cos(angle), y: 1.8 + 1.6 * Math.sin(angle) };
    };
    const scene = (): SceneState => {
      const nodes: SceneNode[] = [];
      buf.forEach((item, i) => {
        const p = at(i);
        nodes.push({
          id: `slot${i}`,
          label: item ? item.value : "·",
          x: p.x,
          y: p.y,
          shape: "circle",
        });
      });
      return {
        nodes,
        edges: [],
        alt: `Ring of ${CAPACITY}; ${size} values from head: ${Array.from({ length: size }, (_, k) => buf[(head + k) % CAPACITY]?.value).join(", ") || "none"}.`,
      };
    };
    const ends = () => {
      if (size === 0) return [hl(`slot${head}`, "evidence", "head=tail")];
      const tail = (head + size - 1) % CAPACITY;
      return tail === head
        ? [hl(`slot${head}`, "active", "head/tail")]
        : [hl(`slot${head}`, "active", "head"), hl(`slot${tail}`, "active", "tail")];
    };
    yield {
      line: 2,
      narration: `An empty ring of ${CAPACITY} slots.`,
      state: scene(),
      vars: { head, size },
      highlights: ends(),
      counters: { operations },
    };
    for (const op of ops) {
      operations++;
      if (/^-?\d+$/.test(op)) {
        if (size === CAPACITY) {
          yield {
            line: 3,
            narration: `Full: no room for ${op}. A ring never grows; the caller must wait or drop it.`,
            state: scene(),
            vars: { head, size },
            highlights: ends(),
            counters: { operations },
          };
          continue;
        }
        const slot = (head + size) % CAPACITY;
        buf[slot] = { id: `v${made++}`, value: op };
        size++;
        yield {
          line: 3,
          narration: `Write ${op} into slot ${slot}${slot < head ? ", wrapping past the end" : ""}.`,
          state: scene(),
          vars: { head, size, slot },
          highlights: [
            ...ends().filter((h) => h.target !== `node.slot${slot}`),
            hl(`slot${slot}`, "change", "tail"),
          ],
          counters: { operations },
        };
      } else if (op === "dequeue") {
        if (size === 0) {
          yield {
            line: 4,
            narration: "Empty: nothing to remove.",
            state: scene(),
            vars: { head, size },
            highlights: ends(),
            counters: { operations },
          };
          continue;
        }
        const out = buf[head];
        yield {
          line: 4,
          narration: `Read ${out?.value} at the head, slot ${head}.`,
          state: scene(),
          vars: { head, size },
          highlights: [hl(`slot${head}`, "fail", "head")],
          counters: { operations },
        };
        buf[head] = null;
        head = (head + 1) % CAPACITY;
        size--;
        yield {
          line: 4,
          narration: `The head moves on to slot ${head}. Nothing else moves.`,
          state: scene(),
          vars: { head, size },
          highlights: ends(),
          counters: { operations },
        };
      } else {
        yield {
          line: 4,
          narration: size ? `Peek: ${buf[head]?.value} is at the head.` : "Peek on an empty ring.",
          state: scene(),
          vars: { head, size },
          highlights: ends(),
          counters: { operations },
        };
      }
    }
  },
};
