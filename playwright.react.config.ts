import { defineConfig } from "@playwright/test";
import { chromiumLaunchOptions, chromiumSelectionMetadata } from "./scripts/playwright-browser-selection.mjs";

const chromiumOptions = chromiumLaunchOptions();
const testPort = Number(process.env.OPENKLINE_TEST_PORT ?? 4173) + 1;
const testBaseUrl = `http://127.0.0.1:${testPort}`;

/**
 * React/Studio browser verification uses a production Next.js server.
 * Shared `next dev` + multi-worker webpack contention previously caused
 * intermittent Object Tree / navigation detach failures under default parallel
 * execution. Production serves a stable build without HMR races while preserving
 * default Playwright worker parallelism.
 */
export default defineConfig({
  metadata: { chromiumSelection: chromiumSelectionMetadata() },
  testDir: "tests/react-browser",
  // Suite-scoped default avoids cross-suite artifact clobber when env is unset.
  outputDir: process.env.PLAYWRIGHT_OUTPUT_DIR ?? "artifacts/playwright-results-react",
  timeout: 30_000,
  expect: { timeout: 10_000 },
  workers: 4,
  use: {
    baseURL: testBaseUrl,
    headless: true,
  },
  projects: [{
    name: "chromium",
    use: {
      browserName: "chromium",
      launchOptions: chromiumOptions,
    },
  }],
  webServer: {
    command: `npm run build && npm run start -- --port ${testPort}`,
    cwd: "examples/nextjs-app-router",
    url: `${testBaseUrl}/lifecycle-verification`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      ...process.env,
      OPENKLINE_NEXT_DIST: ".next-playwright",
    },
  },
});
