import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { isHistoricalCommitAvailable, readHistoricalSource } from "./api-compatibility-baseline.mjs";

test("API diagnostics recognize an unavailable historical baseline without throwing", () => {
  const missingCommit = "0".repeat(40);
  assert.equal(isHistoricalCommitAvailable(missingCommit), false);
  assert.equal(readHistoricalSource(missingCommit, "src/index.ts"), null);
});

test("API diagnostics can read a source file from the current commit", () => {
  const currentCommit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  assert.equal(isHistoricalCommitAvailable(currentCommit), true);
  assert.match(readHistoricalSource(currentCommit, "src/index.ts"), /export \{ Chart, createChart \}/);
});
