import { existsSync } from "node:fs";

export const DEFAULT_SYSTEM_CHROMIUM_PATH = "/usr/bin/chromium";
export const CHROMIUM_LAUNCH_ARGS = ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"];

/**
 * Resolve Chromium without silently substituting an unrelated system build for
 * the Playwright revision selected by the installed test package. An explicit
 * override remains authoritative; when a managed path is supplied it is strict
 * and must exist. The host binary is only used when no managed path is supplied.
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
  if (typeof managedPath === "string" && managedPath.trim() !== "") {
    const executablePath = managedPath.trim();
    return {
      source: "playwright-managed",
      executablePath,
      available: existsSync(executablePath),
    };
  }
  if (existsSync(systemPath)) {
    return {
      source: "system-installed",
      executablePath: systemPath,
      available: true,
    };
  }
  return { source: "playwright-managed", executablePath: null, available: null };
}

export function chromiumLaunchOptions(options = {}) {
  const selection = resolveChromiumExecutable(options);
  if (selection.source === "explicit-local-override" && !selection.available) {
    throw new Error(`PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH does not exist: ${selection.executablePath}`);
  }
  if (selection.source === "playwright-managed" && selection.executablePath !== null && !selection.available) {
    throw new Error(`Playwright-managed Chromium is missing at ${selection.executablePath}; run 'npx playwright install chromium' for this Playwright version.`);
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
