import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const src = (pkg: string, file: string) =>
  fileURLToPath(new URL(`../${pkg}/src/${file}`, import.meta.url));

// Demo only. Workspace siblings resolve to source, so the demo needs no build first.
export default defineConfig({
  root: "demo",
  plugins: [react()],
  resolve: {
    alias: [
      { find: /^@shivumat\/viz-core$/, replacement: src("viz-core", "index.ts") },
      { find: /^@shivumat\/viz-algorithms$/, replacement: src("viz-algorithms", "index.ts") },
    ],
  },
  build: { outDir: "../demo-dist", emptyOutDir: true },
  preview: { port: 4174, strictPort: true },
});
