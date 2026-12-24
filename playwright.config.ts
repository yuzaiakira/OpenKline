import { chromium, defineConfig, devices } from "@playwright/test";
import { chromiumLaunchOptions, chromiumSelectionMetadata } from "./scripts/playwright-browser-selection.mjs";

const managedChromiumPath = chromium.executablePath();
const chromiumOptions = chromiumLaunchOptions({ managedPath: managedChromiumPath });
const browserSelection = chromiumSelectionMetadata({ managedPath: managedChromiumPath });
const testPort = Number(process.env.OPENKLINE_TEST_PORT ?? 4173);
const testBaseUrl = `http://127.0.0.1:${testPort}`;

export default defineConfig({
  metadata: { chromiumSelection: browserSelection },
  testDir: "tests/browser",
  // Prefer artifacts/ (gitignored) so a root-owned ./test-results cannot block local runs.
  outputDir: process.env.PLAYWRIGHT_OUTPUT_DIR ?? "artifacts/playwright-results-browser",
  timeout: 15_000,
  expect: { timeout: 5_000 },
  // Four workers still produces local server/browser contention on this
  // repository's example mount tests (`ERR_NETWORK_CHANGED`, missing canvas
  // mounts and pointer setup failures); the same full suite has passed serially.
  // Keep the deterministic local default at one worker; CI can opt into a
  // measured higher setting with OPENKLINE_TEST_WORKERS.
  workers: parseWorkerCount(process.env.OPENKLINE_TEST_WORKERS),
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

function parseWorkerCount(value: string | undefined): number {
  if (value === undefined) return 1;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 1;
}
