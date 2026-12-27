import { chromium, defineConfig } from "@playwright/test";
import { chromiumLaunchOptions, chromiumSelectionMetadata } from "./scripts/playwright-browser-selection.mjs";

const managedChromiumPath = chromium.executablePath();
const chromiumOptions = chromiumLaunchOptions({ managedPath: managedChromiumPath });
const browserSelection = chromiumSelectionMetadata({ managedPath: managedChromiumPath });
const testPort = Number(process.env.OPENKLINE_TEST_PORT ?? 4173) + 1;
const testBaseUrl = `http://127.0.0.1:${testPort}`;

/**
 * React/Studio browser verification uses a production Next.js server.
 * Shared `next dev` + multi-worker webpack contention previously caused
 * intermittent Object Tree / navigation detach failures under default parallel
 * execution. Production serves a stable build without HMR races. Four-worker
 * runs still produced intermittent localhost `ERR_NETWORK_CHANGED` and Worker
 * lifecycle failures, so use a serial default and allow measured CI overrides.
 */
export default defineConfig({
  metadata: { chromiumSelection: browserSelection },
  testDir: "tests/react-browser",
  // Suite-scoped default avoids cross-suite artifact clobber when env is unset.
  outputDir: process.env.PLAYWRIGHT_OUTPUT_DIR ?? "artifacts/playwright-results-react",
  timeout: 30_000,
  expect: { timeout: 10_000 },
  workers: parseWorkerCount(process.env.OPENKLINE_TEST_WORKERS),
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
      OPENKLINE_NEXT_DIST: process.env.OPENKLINE_NEXT_DIST ?? ".next-playwright",
    },
  },
});

function parseWorkerCount(value: string | undefined): number {
  if (value === undefined) return 1;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 1;
}
