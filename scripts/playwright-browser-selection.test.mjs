import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  chromiumLaunchOptions,
  resolveChromiumExecutable,
} from "./playwright-browser-selection.mjs";

test("uses an explicit executable override when it exists", () => {
  const directory = mkdtempSync(join(tmpdir(), "openkline-browser-selection-"));
  const executable = join(directory, "chromium");
  try {
    writeFileSync(executable, "binary placeholder");
    const selection = resolveChromiumExecutable({ envValue: executable, systemPath: join(directory, "missing") });
    assert.deepEqual(selection, { source: "explicit-local-override", executablePath: executable, available: true });
    assert.equal(chromiumLaunchOptions({ envValue: executable, systemPath: join(directory, "missing") }).executablePath, executable);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("a supplied Playwright-managed executable takes precedence over a system Chromium", () => {
  const directory = mkdtempSync(join(tmpdir(), "openkline-managed-browser-selection-"));
  const system = join(directory, "system-chromium");
  const managed = join(directory, "managed-chromium");
  try {
    writeFileSync(system, "system binary placeholder");
    writeFileSync(managed, "managed binary placeholder");
    const selection = resolveChromiumExecutable({ systemPath: system, managedPath: managed });
    assert.deepEqual(selection, { source: "playwright-managed", executablePath: managed, available: true });
    assert.equal(chromiumLaunchOptions({ systemPath: system, managedPath: managed }).executablePath, managed);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("strict managed selection does not fall back to an unrelated system Chromium", () => {
  const directory = mkdtempSync(join(tmpdir(), "openkline-managed-browser-selection-"));
  const system = join(directory, "system-chromium");
  const managed = join(directory, "missing-managed-chromium");
  try {
    writeFileSync(system, "system binary placeholder");
    assert.deepEqual(resolveChromiumExecutable({ systemPath: system, managedPath: managed }), {
      source: "playwright-managed",
      executablePath: managed,
      available: false,
    });
    assert.throws(() => chromiumLaunchOptions({ systemPath: system, managedPath: managed }), /Playwright-managed Chromium is missing/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("uses the system browser only when no managed path is supplied", () => {
  const directory = mkdtempSync(join(tmpdir(), "openkline-system-browser-selection-"));
  const system = join(directory, "system-chromium");
  try {
    writeFileSync(system, "system binary placeholder");
    assert.deepEqual(resolveChromiumExecutable({ systemPath: system }), { source: "system-installed", executablePath: system, available: true });
    assert.equal(chromiumLaunchOptions({ systemPath: system }).executablePath, system);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("leaves Playwright browserName resolution unchanged when neither path is supplied", () => {
  const selection = resolveChromiumExecutable({ systemPath: "/tmp/openkline-system-chromium-does-not-exist" });
  assert.deepEqual(selection, { source: "playwright-managed", executablePath: null, available: null });
  assert.deepEqual(chromiumLaunchOptions({ systemPath: "/tmp/openkline-system-chromium-does-not-exist" }), { args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"] });
});

test("fails clearly when an explicit executable override is missing", () => {
  assert.throws(
    () => chromiumLaunchOptions({ envValue: "/tmp/openkline-explicit-chromium-does-not-exist", systemPath: "/tmp/openkline-system-chromium-does-not-exist" }),
    /PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH does not exist/,
  );
});
