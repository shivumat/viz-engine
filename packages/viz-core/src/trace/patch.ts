/**
 * Structural diff and patch for JSON values. A patch records only what changed; applying
 * it copies only the containers on the changed path, so unchanged subtrees are shared
 * between consecutive states (structural sharing). Values are treated as immutable.
 */
import type { Json } from "../types.js";

export type Patch =
  | { readonly kind: "same" }
  | { readonly kind: "replace"; readonly value: Json }
  | {
      readonly kind: "array";
      readonly length: number;
      readonly set: readonly (readonly [number, Patch])[];
    }
  | {
      readonly kind: "object";
      readonly set: readonly (readonly [string, Patch])[];
      readonly del: readonly string[];
    };

export const SAME: Patch = { kind: "same" };

const isObject = (v: Json): v is Record<string, Json> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

// Own properties only: `key in obj` also sees inherited names such as "valueOf" and
// "__proto__", which made such keys undeletable (found by the property test).
const has = (o: object, key: string) => Object.hasOwn(o, key);

/** Sets a key as an own data property, so "__proto__" never changes the prototype. */
function put(o: Record<string, Json>, key: string, value: Json): void {
  Object.defineProperty(o, key, { value, enumerable: true, writable: true, configurable: true });
}

/** The smallest patch that turns `a` into `b`. */
export function diff(a: Json, b: Json): Patch {
  if (a === b) return SAME;
  if (Array.isArray(a) && Array.isArray(b)) {
    const set: [number, Patch][] = [];
    for (let i = 0; i < b.length; i++) {
      const p =
        i < a.length
          ? diff(a[i] as Json, b[i] as Json)
          : { kind: "replace" as const, value: b[i] as Json };
      if (p.kind !== "same") set.push([i, p]);
    }
    if (set.length === 0 && a.length === b.length) return SAME;
    return { kind: "array", length: b.length, set };
  }
  if (isObject(a) && isObject(b)) {
    const set: [string, Patch][] = [];
    for (const key of Object.keys(b)) {
      const p = has(a, key)
        ? diff(a[key] as Json, b[key] as Json)
        : { kind: "replace" as const, value: b[key] as Json };
      if (p.kind !== "same") set.push([key, p]);
    }
    const del = Object.keys(a).filter((key) => !has(b, key));
    if (set.length === 0 && del.length === 0) return SAME;
    return { kind: "object", set, del };
  }
  // Different types, or different primitives.
  return { kind: "replace", value: b };
}

/** Applies a patch, copying only what changes; everything else is shared with `base`. */
export function apply(base: Json, patch: Patch): Json {
  switch (patch.kind) {
    case "same":
      return base;
    case "replace":
      return patch.value;
    case "array": {
      const source = Array.isArray(base) ? base : [];
      const out = source.slice(0, patch.length);
      for (const [i, p] of patch.set) out[i] = apply((source[i] ?? null) as Json, p);
      return out;
    }
    case "object": {
      const source = isObject(base) ? base : {};
      const out: Record<string, Json> = {};
      const removed = new Set(patch.del);
      for (const key of Object.keys(source)) {
        if (!removed.has(key)) put(out, key, source[key] as Json);
      }
      for (const [key, p] of patch.set) {
        put(out, key, apply((has(source, key) ? source[key] : null) as Json, p));
      }
      return out;
    }
  }
}
