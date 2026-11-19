import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const core = (file: string) => fileURLToPath(new URL(`../viz-core/src/${file}`, import.meta.url));

// Workspace siblings resolve to source: CI runs tests before build (see knowledge/cross-repo-dev.md).
export default defineConfig({
  resolve: {
    alias: [
      { find: /^@shivumat\/viz-core\/schema$/, replacement: core("schema.ts") },
      { find: /^@shivumat\/viz-core$/, replacement: core("index.ts") },
    ],
  },
  test: { include: ["src/**/*.test.{ts,tsx}"] },
});
