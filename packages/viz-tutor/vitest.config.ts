import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const src = (pkg: string, file: string) =>
  fileURLToPath(new URL(`../${pkg}/src/${file}`, import.meta.url));

// Tests run before any build, so workspace packages resolve to their TypeScript source.
export default defineConfig({
  resolve: {
    alias: [
      { find: /^@shivumat\/viz-core\/schema$/, replacement: src("viz-core", "schema.ts") },
      { find: /^@shivumat\/viz-core$/, replacement: src("viz-core", "index.ts") },
      { find: /^@shivumat\/viz-algorithms$/, replacement: src("viz-algorithms", "index.ts") },
    ],
  },
});
