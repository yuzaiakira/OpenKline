import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { spawnSyncToFiles } from "./spawn-to-files.mjs";

test("local browser diagnostic process capture preserves large reports and child failures", (t) => {
  const directory = mkdtempSync(join(tmpdir(), "openkline-diagnostic-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const stdoutPath = join(directory, "playwright-results.json");
  const stderrPath = join(directory, "playwright-stderr.log");
  const stdout = JSON.stringify({ tests: Array.from({ length: 60_000 }, (_, index) => ({ index, title: `result-${index}` })) });
  const stderr = `browser failure detail ${"x".repeat(2_000_000)}`;
  const childCode = [
    "const report = { tests: Array.from({ length: 60000 }, (_, index) => ({ index, title: `result-${index}` })) };",
    "process.stdout.write(JSON.stringify(report));",
    'process.stderr.write("browser failure detail " + "x".repeat(2000000));',
    "process.exitCode = 7;",
  ].join(" ");

  const result = spawnSyncToFiles(process.execPath, ["-e", childCode], {
    cwd: process.cwd(),
    env: process.env,
    stdoutPath,
    stderrPath,
  });

  assert.equal(result.error, null);
  assert.equal(result.status, 7);
  assert.equal(result.signal, null);
  assert.equal(readFileSync(stdoutPath, "utf8"), stdout);
  assert.equal(readFileSync(stderrPath, "utf8"), stderr);
});

test("local browser diagnostic process capture preserves spawn errors", (t) => {
  const directory = mkdtempSync(join(tmpdir(), "openkline-diagnostic-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));

  const result = spawnSyncToFiles(join(directory, "missing-playwright"), [], {
    cwd: process.cwd(),
    env: process.env,
    stdoutPath: join(directory, "playwright-results.json"),
    stderrPath: join(directory, "playwright-stderr.log"),
  });

  assert.ok(result.error instanceof Error);
  assert.equal(result.status, null);
  assert.equal(result.signal, null);
});
