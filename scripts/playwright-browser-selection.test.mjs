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

test("falls back to the Playwright-managed browser when the system path is absent", () => {
  const selection = resolveChromiumExecutable({ systemPath: "/tmp/openkline-system-chromium-does-not-exist", managedPath: "/ms-playwright/chromium/chrome" });
  assert.deepEqual(selection, {
    source: "playwright-managed",
    executablePath: "/ms-playwright/chromium/chrome",
    available: false,
  });
  assert.equal(chromiumLaunchOptions({ systemPath: "/tmp/openkline-system-chromium-does-not-exist" }).executablePath, undefined);
});

test("fails clearly when an explicit executable override is missing", () => {
  assert.throws(
    () => chromiumLaunchOptions({ envValue: "/tmp/openkline-explicit-chromium-does-not-exist", systemPath: "/tmp/openkline-system-chromium-does-not-exist" }),
    /PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH does not exist/,
  );
});
