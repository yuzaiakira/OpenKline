import { defineConfig } from "@playwright/test";
import { chromiumLaunchOptions, chromiumSelectionMetadata } from "./scripts/playwright-browser-selection.mjs";

const chromiumOptions = chromiumLaunchOptions();
const testPort = Number(process.env.OPENKLINE_TEST_PORT ?? 4173) + 2;
const testBaseUrl = `http://127.0.0.1:${testPort}`;

export default defineConfig({
  metadata: { chromiumSelection: chromiumSelectionMetadata() },
  testDir: "tests/react-browser",
  testMatch: /(portfolio-backtesting|widget-integration)\.spec\.ts/,
  outputDir: process.env.PLAYWRIGHT_OUTPUT_DIR ?? "artifacts/playwright-results-react-production",
  timeout: 30_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: testBaseUrl,
    headless: true,
  },
  projects: [{
    name: "chromium-production",
    use: {
      browserName: "chromium",
      launchOptions: chromiumOptions,
    },
  }],
  webServer: {
    command: `npm run start -- --port ${testPort}`,
    cwd: "examples/nextjs-app-router",
    url: `${testBaseUrl}/lifecycle-verification`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
