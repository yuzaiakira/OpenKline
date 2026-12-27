import { chromium, defineConfig, devices } from "@playwright/test";
import { chromiumLaunchOptions, chromiumSelectionMetadata } from "./scripts/playwright-browser-selection.mjs";

const managedChromiumPath = chromium.executablePath();
const chromiumOptions = chromiumLaunchOptions({ managedPath: managedChromiumPath });
const browserSelection = chromiumSelectionMetadata({ managedPath: managedChromiumPath });
const testPort = Number(process.env.OPENKLINE_TEST_PORT ?? 4173) + 2;
const testBaseUrl = `http://127.0.0.1:${testPort}`;

/**
 * Studio cross-browser compatibility lane.
 *
 * Uses the same production Next.js server as playwright.react.config.ts to avoid
 * `next dev` HMR races. Host-native WebKit requires ICU74/flite; when those are
 * missing, mark WebKit projects failed/blocked rather than substituting Chromium.
 *
 * Prefer PLAYWRIGHT_BROWSERS_PATH pointing at a complete Playwright browser cache
 * (for example ~/.cache/ms-playwright) when the sandbox cache is incomplete.
 */
export default defineConfig({
  metadata: { chromiumSelection: browserSelection },
  testDir: "tests/react-browser",
  testIgnore: "**/visual-regression-review.spec.ts",
  outputDir: process.env.PLAYWRIGHT_OUTPUT_DIR ?? "artifacts/playwright-results-react-compat",
  timeout: 45_000,
  expect: { timeout: 12_000 },
  workers: parseWorkerCount(process.env.OPENKLINE_TEST_WORKERS),
  use: {
    baseURL: testBaseUrl,
    headless: true,
  },
  projects: [
    {
      name: "studio-chromium",
      use: {
        browserName: "chromium",
        launchOptions: chromiumOptions,
      },
    },
    {
      name: "studio-firefox",
      use: { browserName: "firefox" },
    },
    {
      name: "studio-webkit",
      use: { browserName: "webkit" },
    },
    {
      name: "studio-mobile-chrome",
      use: {
        ...devices["Pixel 7"],
        browserName: "chromium",
        launchOptions: chromiumOptions,
      },
    },
    {
      name: "studio-mobile-safari",
      use: { ...devices["iPhone 13"], browserName: "webkit" },
    },
  ],
  webServer: {
    command: `npm run build && npm run start -- --port ${testPort}`,
    cwd: "examples/nextjs-app-router",
    url: `${testBaseUrl}/lifecycle-verification`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      ...process.env,
      OPENKLINE_NEXT_DIST: process.env.OPENKLINE_NEXT_DIST ?? ".next-playwright-compat",
    },
  },
});

function parseWorkerCount(value: string | undefined): number {
  if (value === undefined) return 1;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 1;
}
