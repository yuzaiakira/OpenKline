import { expect, test } from "@playwright/test";

const chartState = (id: string) => `[data-openkline-chart-state-id="${id}"]`;
const timeframeIntervals: Readonly<Record<string, number>> = {
  "1m": 60_000,
  "5m": 300_000,
  "15m": 900_000,
  "1h": 3_600_000,
  "4h": 14_400_000,
};
const symbolPriceBounds: Readonly<Record<string, readonly [number, number]>> = {
  "NXT-USD": [100, 1_000],
  "BTC-USD": [10_000, 100_000],
  "ETH-USD": [1_000, 10_000],
};

async function expectChartData(
  page: import("@playwright/test").Page,
  id: string,
  symbol: string,
  timeframe: string,
) {
  const state = page.locator(chartState(id));
  await expect(state).toHaveAttribute("data-symbol", symbol);
  await expect(state).toHaveAttribute("data-timeframe", timeframe);
  await expect(state).toHaveAttribute("data-identity-status", "confirmed");
  await expect(state).toHaveAttribute("data-has-data", "true");
  await expect(state).toHaveAttribute("data-bar-count", "48");
  await expect(state).toHaveAttribute("data-bar-interval-ms", String(timeframeIntervals[timeframe]));
  const firstClose = Number(await state.getAttribute("data-first-close"));
  const bounds = symbolPriceBounds[symbol]!;
  expect(firstClose).toBeGreaterThanOrEqual(bounds[0]);
  expect(firstClose).toBeLessThan(bounds[1]);
}

test("Next.js Widget datafeed loading is isolated, recoverable, and Strict Mode safe", async ({ page }, testInfo) => {
  const pageErrors: string[] = [];
  await page.setViewportSize({ width: 1440, height: 900 });
  const capture = (name: string) => page.screenshot({ path: testInfo.outputPath(name), fullPage: false });
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto("/widget-integration");

  await expect(page.getByRole("heading", { name: "Internal Widget — Next.js client integration" })).toBeVisible();
  await expect(page.locator("[data-openkline-widget-ready]")).toHaveText("ready", { timeout: 20_000 });
  await expectChartData(page, "chart-1", "NXT-USD", "1m");
  await expectChartData(page, "chart-2", "ETH-USD", "5m");
  await expect(page.locator("[data-openkline-widget-state]")).toHaveAttribute("data-openkline-widget-state", "ready");
  await expect(page.locator("[data-openkline-error]")).toBeHidden();
  await expect(page.locator("[data-openkline-widget-host] canvas").first()).toBeVisible();
  await capture("successful-initial-both-charts-1440x900.png");

  const widget = page.locator("[data-openkline-widget-host] [data-openkline-widget]");
  await expect(widget).toHaveCount(1);
  await expect(widget.locator("[data-openkline-chart-slot]")).toHaveCount(2);
  const initialDiagnostics = page.locator("[data-openkline-widget-diagnostics]");
  const initialCanvasCount = await initialDiagnostics.getAttribute("data-canvas-count");
  await expect(initialDiagnostics).toHaveAttribute("data-chart-count", "2");
  await expect(initialDiagnostics).toHaveAttribute("data-pending-data-request", "false");

  // Pointer selection changes only the active chart; the toolbar then targets it.
  await page.locator('[data-openkline-chart-slot="chart-2"]').click({ position: { x: 8, y: 8 } });
  await expect(page.locator(chartState("chart-2"))).toHaveAttribute("data-active", "true");
  const symbolInput = page.getByRole("textbox", { name: "Symbol" });
  await symbolInput.fill("BTC-USD");
  await page.getByRole("button", { name: "Load", exact: true }).click();
  await expectChartData(page, "chart-2", "BTC-USD", "5m");
  await expectChartData(page, "chart-1", "NXT-USD", "1m");
  await expect(page.locator("[data-openkline-error]")).toBeHidden();
  await capture("successful-symbol-change-1440x900.png");

  // Repeated Load and Enter both issue real datafeed requests for the active chart.
  await page.getByRole("button", { name: "Load", exact: true }).click();
  await expectChartData(page, "chart-2", "BTC-USD", "5m");
  await symbolInput.fill("ETH-USD");
  await symbolInput.press("Enter");
  await expectChartData(page, "chart-2", "ETH-USD", "5m");
  await expectChartData(page, "chart-1", "NXT-USD", "1m");

  // The slow request is superseded; its late result cannot replace the latest symbol.
  await page.locator('[data-openkline-chart-slot="chart-1"]').click({ position: { x: 8, y: 8 } });
  await expect(page.locator(chartState("chart-1"))).toHaveAttribute("data-active", "true");
  const timeframeSelect = page.getByRole("combobox", { name: "Timeframe" });
  await timeframeSelect.selectOption("15m");
  await expectChartData(page, "chart-1", "NXT-USD", "15m");
  await timeframeSelect.selectOption("1h");
  await timeframeSelect.selectOption("4h");
  await expectChartData(page, "chart-1", "NXT-USD", "4h");
  await symbolInput.fill("SLOW-USD");
  await page.getByRole("button", { name: "Load", exact: true }).click();
  await expect(widget).toHaveAttribute("data-status", "loading");
  await expect(page.locator(chartState("chart-1"))).toHaveAttribute("data-identity-status", "loading");
  await symbolInput.fill("BTC-USD");
  await symbolInput.press("Enter");
  await expectChartData(page, "chart-1", "BTC-USD", "4h");
  await page.waitForTimeout(220);
  await expectChartData(page, "chart-1", "BTC-USD", "4h");

  // A failed resolution keeps the existing bars and reports the requested identity.
  await symbolInput.fill("UNKNOWN-USD");
  await page.getByRole("button", { name: "Load", exact: true }).click();
  await expect(page.locator("[data-openkline-widget-state]")).toHaveAttribute("data-openkline-widget-state", "error");
  const chart1 = page.locator(chartState("chart-1"));
  await expect(chart1).toHaveAttribute("data-symbol", "BTC-USD");
  await expect(chart1).toHaveAttribute("data-requested-symbol", "UNKNOWN-USD");
  await expect(chart1).toHaveAttribute("data-identity-status", "failed");
  await expect(chart1).toHaveAttribute("data-has-data", "true");
  await expect(chart1).toHaveAttribute("data-bar-count", "48");
  await expect(page.locator("[data-openkline-error]")).toContainText("Unknown local demo symbol");
  await capture("visible-load-error-retains-valid-bars-1440x900.png");

  // getBars failures remain visible too, and a later successful load clears them.
  await symbolInput.fill("FEED-ERROR-USD");
  await page.getByRole("button", { name: "Load", exact: true }).click();
  await expect(page.locator("[data-openkline-error]")).toContainText("Simulated local datafeed failure");
  await expect(chart1).toHaveAttribute("data-symbol", "BTC-USD");
  await expect(chart1).toHaveAttribute("data-bar-count", "48");
  await symbolInput.fill("BTC-USD");
  await page.getByRole("button", { name: "Load", exact: true }).click();
  await expect(page.locator("[data-openkline-error]")).toBeHidden();
  await expect(page.locator("[data-openkline-widget-state]")).toHaveAttribute("data-openkline-widget-state", "ready");
  await expectChartData(page, "chart-1", "BTC-USD", "4h");
  await capture("error-recovery-1440x900.png");

  // Empty is distinct from failure and recovery restores data.
  await symbolInput.fill("EMPTY-USD");
  await page.getByRole("button", { name: "Load", exact: true }).click();
  await expect(page.locator("[data-openkline-widget-state]")).toHaveAttribute("data-openkline-widget-state", "empty");
  await expect(chart1).toHaveAttribute("data-symbol", "EMPTY-USD");
  await expect(chart1).toHaveAttribute("data-identity-status", "confirmed");
  await expect(chart1).toHaveAttribute("data-has-data", "false");
  await expect(chart1).toHaveAttribute("data-bar-count", "0");
  await expect(chart1).toHaveAttribute("data-bar-interval-ms", "");
  await expect(chart1).toHaveAttribute("data-first-close", "");
  await expect(widget.locator('[data-openkline-chart-slot="chart-1"] [data-openkline-empty]')).toBeVisible();
  await symbolInput.fill("BTC-USD");
  await page.getByRole("button", { name: "Load", exact: true }).click();
  await expectChartData(page, "chart-1", "BTC-USD", "4h");
  await expect(page.locator("[data-openkline-widget-state]")).toHaveAttribute("data-openkline-widget-state", "ready");

  // Remount/unmount under Strict Mode must leave exactly one live Widget and no leaked canvas.
  await page.getByRole("button", { name: "Remount", exact: true }).click();
  await expect(page.locator("[data-openkline-widget-ready]")).toHaveText("ready", { timeout: 20_000 });
  await expectChartData(page, "chart-1", "NXT-USD", "1m");
  await expectChartData(page, "chart-2", "ETH-USD", "5m");
  await expect(page.locator("[data-openkline-widget-host] [data-openkline-widget]")).toHaveCount(1);
  await expect(page.locator("[data-openkline-widget-host] [data-openkline-chart-slot]")).toHaveCount(2);
  await expect(page.locator("[data-openkline-widget-diagnostics]")).toHaveAttribute("data-canvas-count", initialCanvasCount!);
  await capture("strict-mode-remount-1440x900.png");

  // Destroy while a request is pending; abort and React cleanup must suppress late state updates.
  await page.locator('[data-openkline-chart-slot="chart-1"]').click({ position: { x: 8, y: 8 } });
  await symbolInput.fill("SLOW-USD");
  await page.getByRole("button", { name: "Load", exact: true }).click();
  await expect(widget).toHaveAttribute("data-status", "loading");
  await page.getByRole("button", { name: "Unmount", exact: true }).click();
  await expect(page.locator("[data-openkline-widget-unmounted]")).toBeVisible();
  await expect(page.locator("[data-openkline-widget-host]")).toHaveCount(0);
  await expect(page.locator("[data-openkline-widget]")).toHaveCount(0);
  await page.waitForTimeout(220);
  await expect(page.locator("[data-openkline-widget]")).toHaveCount(0);

  await page.getByRole("button", { name: "Mount", exact: true }).click();
  await expect(page.locator("[data-openkline-widget-ready]")).toHaveText("ready", { timeout: 20_000 });
  await expect(page.locator("[data-openkline-widget-host] [data-openkline-widget]")).toHaveCount(1);
  await expectChartData(page, "chart-1", "NXT-USD", "1m");
  await expectChartData(page, "chart-2", "ETH-USD", "5m");
  expect(pageErrors).toEqual([]);
});
