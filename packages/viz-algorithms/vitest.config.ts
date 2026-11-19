import { defineConfig } from "vitest/config";

// Resolve workspace packages to their TypeScript source, so tests run before any build.
export default defineConfig({ resolve: { conditions: ["@shivumat/source"] } });
