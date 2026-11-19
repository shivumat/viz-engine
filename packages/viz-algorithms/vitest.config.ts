import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const core = (file: string) => fileURLToPath(new URL(`../viz-core/src/${file}`, import.meta.url));

// Tests run before any build (CI order: lint, typecheck, test, build), so workspace
// packages resolve to their TypeScript source. An alias works where custom export
// conditions don't: Vitest hands workspace packages to Node's loader, which ignores them.
export default defineConfig({
  resolve: {
    alias: [
      { find: /^@shivumat\/viz-core\/schema$/, replacement: core("schema.ts") },
      { find: /^@shivumat\/viz-core$/, replacement: core("index.ts") },
    ],
  },
});
