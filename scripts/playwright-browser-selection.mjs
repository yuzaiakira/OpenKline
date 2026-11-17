import { existsSync } from "node:fs";

export const DEFAULT_SYSTEM_CHROMIUM_PATH = "/usr/bin/chromium";
export const CHROMIUM_LAUNCH_ARGS = ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"];

/**
 * Resolve Chromium without making a Playwright-managed installation depend on
 * a host-specific path. An explicit environment override remains authoritative;
 * the system binary is used only when it exists, otherwise Playwright's normal
 * browserName resolution is retained by omitting executablePath.
 */
export function resolveChromiumExecutable({
  envValue = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  systemPath = DEFAULT_SYSTEM_CHROMIUM_PATH,
  managedPath,
} = {}) {
  const explicitPath = typeof envValue === "string" && envValue.trim() !== "" ? envValue.trim() : null;
  if (explicitPath !== null) {
    return {
      source: "explicit-local-override",
      executablePath: explicitPath,
      available: existsSync(explicitPath),
    };
  }
  if (existsSync(systemPath)) {
    return {
      source: "system-installed",
      executablePath: systemPath,
      available: true,
    };
  }
  return {
    source: "playwright-managed",
    executablePath: managedPath ?? null,
    available: managedPath === undefined ? null : existsSync(managedPath),
  };
}

export function chromiumLaunchOptions(options = {}) {
  const selection = resolveChromiumExecutable(options);
  if (selection.source === "explicit-local-override" && !selection.available) {
    throw new Error(`PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH does not exist: ${selection.executablePath}`);
  }
  return {
    ...(selection.executablePath === null ? {} : { executablePath: selection.executablePath }),
    args: [...CHROMIUM_LAUNCH_ARGS],
  };
}

export function chromiumSelectionMetadata(options = {}) {
  const selection = resolveChromiumExecutable(options);
  return {
    source: selection.source,
    executablePath: selection.executablePath,
    available: selection.available,
  };
}
