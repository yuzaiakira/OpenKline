import { defineConfig, devices } from "@playwright/test";
import { chromiumLaunchOptions, chromiumSelectionMetadata } from "./scripts/playwright-browser-selection.mjs";

const chromiumOptions = chromiumLaunchOptions();
const testPort = Number(process.env.OPENKLINE_TEST_PORT ?? 4173);
const testBaseUrl = `http://127.0.0.1:${testPort}`;

export default defineConfig({
  metadata: { chromiumSelection: chromiumSelectionMetadata() },
  testDir: "tests/browser",
  // Prefer artifacts/ (gitignored) so a root-owned ./test-results cannot block local runs.
  outputDir: process.env.PLAYWRIGHT_OUTPUT_DIR ?? "artifacts/playwright-results-browser",
  timeout: 15_000,
  expect: { timeout: 5_000 },
  // The Task 03.1 Chromium suite had module-load/startup failures at the
  // 12-worker default and passed at four workers. Keep full coverage while
  // avoiding concurrent browser/server startup pressure on local runners.
  workers: 4,
  use: {
    baseURL: testBaseUrl,
    headless: true,
  },
  projects: [
    {
      name: "chromium",
      use: {
        browserName: "chromium",
        launchOptions: chromiumOptions,
      },
    },
    { name: "firefox", use: { browserName: "firefox" } },
    { name: "webkit", use: { browserName: "webkit" } },
    {
      name: "mobile-chrome",
      use: {
        ...devices["Pixel 7"],
        browserName: "chromium",
        launchOptions: chromiumOptions,
      },
    },
    { name: "mobile-safari", use: { ...devices["iPhone 13"], browserName: "webkit" } },
  ],
  webServer: {
    command: "node scripts/serve-example.mjs",
    url: `${testBaseUrl}/examples/vanilla/index.html`,
    // Never silently attach browser evidence to an older server process. The
    // server performs its own build-manifest check and reports EADDRINUSE
    // clearly when a user-owned process is still holding the port.
    reuseExistingServer: false,
    timeout: 10_000,
  },
});
