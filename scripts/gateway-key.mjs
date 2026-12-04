/* eslint-disable no-console -- a setup script: its output is the point */
/**
 * Sets up (or rotates) the key the Visualizer's CI judge eval uses to call llm-gateway (D51):
 *
 *   node scripts/gateway-key.mjs
 *
 * 1. Makes a gateway key the way llm-gateway's `keygen` does (32 random bytes, `lgw_` prefix).
 * 2. Stores it as the LLM_GATEWAY_KEY Actions secret of this repo with `gh secret set`, through
 *    stdin, so it never appears on screen, in the shell history or on disk.
 * 3. Writes its SHA-256 into evals/gateway/projects.yaml, replacing the previous key.
 *
 * Commit projects.yaml afterwards. Needs the GitHub CLI, logged in with access to this repo.
 */
import { spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const REPO = "shivumat/viz-engine";
const file = new URL("../evals/gateway/projects.yaml", import.meta.url);

const key = `lgw_${randomBytes(32).toString("base64url")}`;
const sha256 = createHash("sha256").update(key).digest("hex");
const label = new Date().toISOString().slice(0, 10);

const set = spawnSync("gh", ["secret", "set", "LLM_GATEWAY_KEY", "--repo", REPO], {
  input: key,
  stdio: ["pipe", "inherit", "inherit"],
  shell: process.platform === "win32",
});
if (set.status !== 0) {
  console.error("gh secret set failed; projects.yaml is unchanged.");
  process.exit(1);
}

const yaml = readFileSync(file, "utf8");
const next = yaml.replace(
  /(- sha256: )"?[0-9a-f]{64}"?(\r?\n\s+label: )"[^"]*"/,
  `$1"${sha256}"$2"${label}"`,
);
if (next === yaml) {
  console.error("Could not find the key line in evals/gateway/projects.yaml.");
  console.error(`The secret is set; add this hash by hand: ${sha256}`);
  process.exit(1);
}
writeFileSync(file, next);
console.log(`LLM_GATEWAY_KEY is set on ${REPO}, and its hash is in evals/gateway/projects.yaml.`);
console.log("Commit projects.yaml so the gateway in CI accepts the new key.");
