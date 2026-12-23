import { expect, tapStudioControl, test } from "./studio-test.js";

test("Studio runs a deterministic multi-instrument portfolio backtest and persists its bounded configuration", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    const target = window.Worker;
    const state = window as unknown as { __openklinePortfolioWorkerUrls?: string[] };
    state.__openklinePortfolioWorkerUrls = [];
    Object.defineProperty(window, "Worker", {
      configurable: true,
      writable: true,
      value: new Proxy(target, {
        construct(constructor, args) {
          state.__openklinePortfolioWorkerUrls?.push(String(args[0]));
          return Reflect.construct(constructor, args);
        },
      }),
    });
  });
  await page.goto("/");

  const panel = page.getByRole("region", { name: "Portfolio Backtesting" });
  await expect(panel).toBeVisible();
  await expect(panel.locator('input[aria-label="Portfolio instrument BTC-USD"]')).toBeChecked();
  await expect(panel.locator('input[aria-label="Portfolio instrument ETH-USD"]')).toBeChecked();
  await tapStudioControl(page, panel.locator('input[aria-label="Portfolio instrument AAPL"]'));
  await tapStudioControl(page, panel.locator('input[aria-label="Portfolio instrument AAPL"]'));
  await panel.getByLabel("Portfolio strategy BTC-USD").selectOption("EMA_TREND");
  await panel.getByLabel("Portfolio initial capital").fill("120000");
  await panel.getByLabel("Portfolio max gross exposure").fill("5000");
  await panel.getByLabel("Portfolio max active positions").fill("1");
  await panel.getByRole("button", { name: "Run portfolio backtest", exact: true }).click();

  await expect(panel).toHaveAttribute("data-portfolio-status", "completed", { timeout: 15_000 });
  await expect(panel).toHaveAttribute("data-portfolio-execution", "worker");
  expect(await page.evaluate(() => (window as unknown as { __openklinePortfolioWorkerUrls?: string[] }).__openklinePortfolioWorkerUrls?.length ?? 0)).toBeGreaterThan(0);
  await expect(panel.locator("[data-portfolio-metrics]")).toBeVisible();
  await expect(panel.getByText(/Final account:/)).toBeVisible();
  expect(await panel.getAttribute("data-portfolio-accepted-orders")).toBe("11");
  expect(await panel.getAttribute("data-portfolio-rejected-orders")).toBe("21");
  expect(await panel.getAttribute("data-portfolio-final-equity")).toBe("120632.79353620987");
  await expect(panel.locator('[data-portfolio-equity-curve]')).toBeVisible();
  await panel.getByRole("tab", { name: /Orders/ }).click();
  await expect(panel.getByText("Deterministic order ledger")).toBeVisible();
  await panel.getByRole("button", { name: "Export JSON", exact: true }).click();
  const asOfInput = panel.getByLabel("Portfolio as-of timestamp");
  await asOfInput.fill((await asOfInput.getAttribute("min")) ?? "0");
  await panel.getByRole("button", { name: "View causal as-of", exact: true }).click();
  await expect(panel).toHaveAttribute("data-portfolio-result-view", "as-of");
  await expect(panel.getByText("Portfolio report timeline is independent from chart replay.")).toBeVisible();
  await panel.getByRole("button", { name: "View full run", exact: true }).click();
  await expect(panel).toHaveAttribute("data-portfolio-result-view", "full");

  await page.getByRole("button", { name: "Enter replay", exact: true }).click();
  await expect(page.getByText("Replay: ready", { exact: true })).toBeVisible();
  const activeChart = page.locator('[data-panel-id="chart-1"]');
  await expect.poll(() => activeChart.getAttribute("data-replay-cutoff")).not.toBe("");
  const replayCutoff = Number(await activeChart.getAttribute("data-replay-cutoff"));
  const replayVisibleLatest = Number(await activeChart.getAttribute("data-replay-visible-latest"));
  expect(Number.isFinite(replayCutoff)).toBe(true);
  expect(Number.isFinite(replayVisibleLatest)).toBe(true);
  expect(replayVisibleLatest).toBeLessThanOrEqual(replayCutoff);
  await page.getByRole("button", { name: "Replay next bar", exact: true }).click();
  await expect(page.getByText("Replay: paused", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Exit replay", exact: true }).click();
  await expect(page.getByText("Replay: idle", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect.poll(() => page.evaluate(() => {
    const raw = window.localStorage.getItem("openkline-studio-workspaces-v1");
    if (raw === null) return null;
    const stored = JSON.parse(raw) as { workspaces?: Array<{ portfolioBacktest?: { initialCapital?: number } }> };
    return stored.workspaces?.[0]?.portfolioBacktest?.initialCapital ?? null;
  })).toBe(120000);

  // Use a new document in the same browser context to verify persisted storage
  // without reusing the long-running backtest document for a reload.
  await page.close();
  const restoredPage = await page.context().newPage();
  restoredPage.on("pageerror", (error) => errors.push(error.message));
  await restoredPage.goto("/");
  const restoredPanel = restoredPage.getByRole("region", { name: "Portfolio Backtesting" });
  await expect(restoredPanel.getByLabel("Portfolio initial capital")).toHaveValue("120000");
  expect(errors).toEqual([]);
});
