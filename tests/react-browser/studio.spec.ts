import { dispatchTouchFallbackPoint, expect, placeVisibleChartPoint, studioChartCanvas, STUDIO_CHART_CANVAS_SELECTOR, tapStudioControl, test } from "./studio-test.js";
import { getDesignTokens } from "../../src/design-system/tokens.js";

async function selectStudioStyle(page: import("@playwright/test").Page, style: string, label: string): Promise<void> {
  const host = page.locator(".openkline-chart-style-selector-host");
  await tapStudioControl(page, host.getByRole("button").first());
  await host.getByRole("searchbox", { name: "Search chart styles" }).fill(label);
  await host.locator(`[data-style-id="${style}"]`).click();
  await expect(host.getByRole("button").first()).toContainText(label);
  await expect(page.locator('[data-openkline-synthetic]')).toHaveCount(style === "renko" || style === "kagi" || style === "line-break" || style === "point-and-figure" || style === "range-bars" || style === "equivolume" ? 1 : 0);
}

test("Studio preserves chart type, price scale, indicator, and drawing state through a workspace reload", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.evaluate(() => window.localStorage.clear());
  await page.goto("/", { waitUntil: "load" });
  await expect(page.getByRole("heading", { name: "Objects" })).toBeVisible();
  await expect(studioChartCanvas(page)).toHaveCount(1);
  await expect(page.getByText("Series (10)", { exact: true })).toBeVisible();
  await expect(page.getByText("Indicators (2)", { exact: true })).toBeVisible();

  await selectStudioStyle(page, "ohlc", "OHLC");
  await selectStudioStyle(page, "heikin-ashi", "Heikin-Ashi");
  await page.getByLabel("Price scale").selectOption("logarithmic");
  await expect(page.getByText(/Log price scale applied/)).toBeVisible();

  await page.getByLabel("Indicator", { exact: true }).selectOption("EMA");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Indicators (3)", { exact: true })).toBeVisible();

  // Keep pointer coordinates in the chart viewport after the sidebar select
  // has scrolled the compact Studio layout.
  await page.evaluate(() => window.scrollTo(0, 0));
  await tapStudioControl(page, page.getByRole("button", { name: "Trend", exact: true }));
  await placeVisibleChartPoint(page, 0.35, 0.24);
  await placeVisibleChartPoint(page, 0.65, 0.32);
  await expect(page.getByText("Drawings (1)", { exact: true })).toBeVisible();
  const objectTree = page.getByRole("complementary", { name: "Object tree" });
  await expect(objectTree).toHaveAttribute("data-object-tree-ready", "true");
  const drawingRow = objectTree.locator('[data-drawing-id="drawing-1"]');
  await expect(drawingRow).toHaveAttribute("data-drawing-visible", "true");
  await tapStudioControl(page, objectTree.getByRole("button", { name: "Lock drawing-1", exact: true }));
  await expect(drawingRow).toHaveAttribute("data-drawing-locked", "true");
  await expect(objectTree.getByRole("button", { name: "Unlock drawing-1", exact: true })).toBeVisible();
  await tapStudioControl(page, objectTree.getByRole("button", { name: "Hide drawing-1", exact: true }));
  await expect(drawingRow).toHaveAttribute("data-drawing-visible", "false");
  await expect(objectTree.getByRole("button", { name: "Show drawing-1", exact: true })).toBeVisible();
  await tapStudioControl(page, objectTree.getByRole("button", { name: "Show drawing-1", exact: true }));
  await expect(drawingRow).toHaveAttribute("data-drawing-visible", "true");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const anchorsBeforeLinear = await page.evaluate(() => {
    const workspace = JSON.parse(window.localStorage.getItem("openkline-studio-workspace-v1") ?? "null") as {
      drawings: { drawings: Array<{ points: Array<{ time: number; price: number }> }> };
    };
    return workspace.drawings.drawings[0]?.points;
  });
  expect(anchorsBeforeLinear).toHaveLength(2);
  await page.getByLabel("Price scale").selectOption("linear");
  await page.getByLabel("Theme").selectOption("light");
  await expect(page.getByText(/Light theme applied/)).toBeVisible();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const saved = await page.evaluate(() => JSON.parse(window.localStorage.getItem("openkline-studio-workspace-v1") ?? "null") as {
    chart: { priceScale?: { mode?: string }; theme: { background: string } };
    series: Array<{ id: string; style: { visible?: boolean } }>;
    indicators: Array<{ indicatorId: string }>;
    drawings: { drawings: Array<{ points: Array<{ time: number; price: number }> }> };
  });
  expect(saved.chart.priceScale?.mode).toBe("linear");
  expect(saved.chart.theme.background).toBe(getDesignTokens("light").chart.background);
  expect(saved.indicators.some((indicator) => indicator.indicatorId === "EMA")).toBe(true);
  const anchors = saved.drawings.drawings[0]?.points;
  expect(anchors).toHaveLength(2);
  expect(anchors).toEqual(anchorsBeforeLinear);
  const stylePreference = await page.evaluate(() => {
    const stored = JSON.parse(window.localStorage.getItem("openkline-studio-workspaces-v1") ?? "null") as { applicationExtension?: { experimentalChartStates?: Record<string, string> } };
    const raw = stored.applicationExtension?.experimentalChartStates?.["studio-default"] ?? window.localStorage.getItem("openkline-studio-chart-style-settings-v1:studio-default");
    return JSON.parse(raw ?? "null") as { version: number; workspaceId: string; charts: Array<{ chartId: string; style: string }> };
  });
  expect(stylePreference.version).toBe(1);
  expect(stylePreference.workspaceId).toMatch(/^studio-[a-f0-9]{8}$/);
  expect(stylePreference.charts.find((entry) => entry.chartId === "chart-1")?.style).toBe("heikin-ashi");

  // Prefer a fresh navigation over page.reload(): under default multi-worker
  // contention the shared Next.js webpack-dev server can detach the page mid-reload.
  await page.goto("/", { waitUntil: "load" });
  await expect(studioChartCanvas(page)).toHaveCount(1);
  await page.getByRole("button", { name: "Load", exact: true }).first().click();
  await expect(page.locator(".openkline-chart-style-selector-host").getByRole("button").first()).toContainText("Heikin-Ashi");
  await expect(page.getByLabel("Price scale")).toHaveValue("linear");
  await expect(page.getByLabel("Theme")).toHaveValue("light");
  await expect(page.getByText("Drawings (1)", { exact: true })).toBeVisible();
  await expect(page.getByText("Indicators (3)", { exact: true })).toBeVisible();
  const restored = await page.evaluate(() => JSON.parse(window.localStorage.getItem("openkline-studio-workspace-v1") ?? "null") as { drawings: { drawings: Array<{ points: Array<{ time: number; price: number }> }> } });
  expect(restored.drawings.drawings[0]?.points).toEqual(anchors);

  await page.setViewportSize({ width: 800, height: 700 });
  await expect(studioChartCanvas(page)).toBeVisible();
  await page.getByRole("button", { name: "Fit", exact: true }).click();
  await expect(page.getByLabel("Price scale")).toHaveValue("linear");
  expect(errors).toEqual([]);
});

test("Studio indicator picker follows the metadata-driven built-in catalog", async ({ page }) => {
  await page.goto("/");
  const indicator = page.getByLabel("Indicator", { exact: true });
  await expect(indicator.locator("option")).toHaveCount(29);
  await indicator.selectOption("SUPERTREND");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Indicators (3)", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /Select applied SUPERTREND/ })).toBeVisible();
});

test("Studio renders and interacts with synthetic financial styles through the shared selector", async ({ page }, testInfo) => {
  const errors: string[] = [];
  await page.addInitScript(() => {
    const target = window as Window & { __syntheticIndicatorStrokes?: number };
    target.__syntheticIndicatorStrokes = 0;
    const context = CanvasRenderingContext2D.prototype;
    const stroke = context.stroke;
    context.stroke = function (path?: Path2D): void {
      if (this.canvas.matches("canvas[data-openkline-synthetic]") && this.strokeStyle === "#4d9cfa") {
        target.__syntheticIndicatorStrokes = (target.__syntheticIndicatorStrokes ?? 0) + 1;
      }
      Reflect.apply(stroke, this, path === undefined ? [] : [path]);
    };
  });
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.evaluate(() => window.localStorage.clear());
  await page.goto("/", { waitUntil: "load" });
  await page.screenshot({ path: testInfo.outputPath("task15-2-studio-standard-before.png"), animations: "disabled" });
  await selectStudioStyle(page, "renko", "Renko");
  const canvas = page.locator("[data-openkline-synthetic]");
  await expect(canvas).toBeVisible();
  await expect(canvas).toHaveAttribute("aria-label", /Canvas2D renderer/);
  await canvas.scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath("task15-2-studio-renko-after.png"), animations: "disabled" });
  await expect.poll(() => page.evaluate(() => (window as Window & { __syntheticIndicatorStrokes?: number }).__syntheticIndicatorStrokes ?? 0)).toBeGreaterThan(0);
  const bounds = await canvas.boundingBox();
  expect(bounds).not.toBeNull();
  if (bounds === null) return;
  await page.mouse.move(bounds.x + bounds.width * 0.64, bounds.y + bounds.height * 0.48);
  await expect(page.locator(".openkline-synthetic-tooltip")).toBeVisible();
  await expect.poll(async () => Number(await page.locator('[data-panel-id="chart-1"]').getAttribute("data-crosshair-time"))).toBeGreaterThan(0);

  await tapStudioControl(page, page.getByRole("button", { name: "Trend", exact: true }));
  await canvas.scrollIntoViewIfNeeded();
  const drawingBounds = await canvas.boundingBox();
  expect(drawingBounds).not.toBeNull();
  if (drawingBounds === null) return;
  const placeDrawingAnchor = async (x: number, y: number): Promise<void> => {
    const point = { x: drawingBounds.x + drawingBounds.width * x, y: drawingBounds.y + drawingBounds.height * y };
    if (testInfo.project.name.includes("mobile")) await page.touchscreen.tap(point.x, point.y);
    else await page.mouse.click(point.x, point.y);
  };
  await placeDrawingAnchor(0.35, 0.28);
  await placeDrawingAnchor(0.72, 0.62);
  await expect(page.getByText("Drawings (1)", { exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("task15-2-studio-renko-interactive.png"), animations: "disabled" });

  await page.getByRole("button", { name: "Enter replay", exact: true }).click();
  await expect(page.getByText("Replay: ready", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Replay next bar", exact: true }).click();
  await expect(page.getByText("Replay: paused", { exact: true })).toBeVisible();
  const replayBounds = await page.locator('[data-panel-id="chart-1"]').evaluate((element) => ({ cutoff: Number(element.getAttribute("data-replay-cutoff")), latest: Number(element.getAttribute("data-replay-visible-latest")) }));
  expect(replayBounds.cutoff).toBeGreaterThan(0);
  expect(replayBounds.latest).toBeLessThanOrEqual(replayBounds.cutoff);
  await selectStudioStyle(page, "kagi", "Kagi");
  await expect(canvas).toBeVisible();
  await page.getByRole("button", { name: "Exit replay", exact: true }).click();

  await expect(page.locator(".openkline-chart-style-selector-host").getByRole("button").first()).toContainText("Kagi");
  await expect(canvas).toBeVisible();
  await selectStudioStyle(page, "candlestick", "Candlestick");
  await expect(page.locator("[data-openkline-synthetic]")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("Studio provides Persian shell direction while keeping chart time direction intact and manages trusted plugins", async ({ page }, testInfo) => {
  await page.goto("/");
  await expect(studioChartCanvas(page)).toHaveCount(1);
  const locale = page.locator('[data-application="studio"] select[aria-label="Locale"]');
  await expect(locale).toHaveValue("en-US");
  await locale.selectOption("fa-IR");
  await expect(page.locator('[data-application="studio"]')).toHaveAttribute("dir", "rtl", { timeout: 5_000 });
  await page.screenshot({ path: testInfo.outputPath("task121-studio-persian-rtl.png"), animations: "disabled" });
  await expect(page.getByRole("button", { name: "برازش", exact: true })).toBeVisible();
  await expect(page.getByLabel("جست‌وجوی اندیکاتور")).toBeVisible();
  await expect(page.getByLabel("جایگاه")).toBeVisible();
  await expect(page.locator("[data-studio-chart-surface]")).toHaveCSS("direction", "ltr");
  const pluginManager = page.locator('[data-plugin-management="true"]');
  await expect(pluginManager.locator("summary")).toHaveText("افزونه‌ها");
  await pluginManager.locator("summary").click();
  await page.getByRole("button", { name: "Install", exact: true }).click();
  await expect(page.getByText("Installed", { exact: true })).toBeVisible();
  await expect(page.getByText("example.nextjs.reset", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByText("No plugin commands on this chart.")).toBeVisible();
});

test("Studio remains operable at a touch-sized viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute("content", /width=device-width/);
  await expect(studioChartCanvas(page)).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Fit", exact: true })).toBeVisible();
  await selectStudioStyle(page, "area", "Area");
  await selectStudioStyle(page, "ohlc", "OHLC");
  await page.getByLabel("Price scale").selectOption("percentage");
  await expect(page.getByLabel("Price scale")).toHaveValue("percentage");
  await tapStudioControl(page, page.getByRole("button", { name: "Enter replay", exact: true }));
  await expect(page.getByText("Replay: ready", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Replay next bar", exact: true }).click();
  await expect(page.getByText("Replay: paused", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Exit replay", exact: true }).click();
  await expect(page.getByText("Replay: idle", { exact: true })).toBeVisible();
});

test("Studio accepts drawing anchors from touch events without pointer compatibility events", async ({ page }, testInfo) => {
  const startupDiagnostics: string[] = [];
  page.on("pageerror", (error) => startupDiagnostics.push(`pageerror: ${error.message}`));
  page.on("console", (message) => { if (message.type() === "error") startupDiagnostics.push(`console: ${message.text()}`); });
  page.on("requestfailed", (request) => startupDiagnostics.push(`requestfailed: ${request.method()} ${request.url()} ${request.failure()?.errorText ?? "unknown"}`));
  page.on("response", (response) => { if (response.status() >= 400) startupDiagnostics.push(`response ${response.status()}: ${response.url()}`); });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  try {
    await expect(studioChartCanvas(page)).toHaveCount(1);
  } catch (error) {
    await testInfo.attach("studio-chart-startup-diagnostics.json", { body: JSON.stringify(startupDiagnostics, null, 2), contentType: "application/json" });
    throw new Error(`Studio chart did not mount: ${JSON.stringify(startupDiagnostics)}`, { cause: error });
  }
  await expect.poll(() => page.evaluate((selector) => document.querySelector<HTMLCanvasElement>(selector)?.height ?? 0, STUDIO_CHART_CANVAS_SELECTOR)).toBeGreaterThan(200);
  await tapStudioControl(page, page.getByRole("button", { name: "Trend", exact: true }));
  await expect(page.getByText(/Trend is active on chart-1/)).toBeVisible();
  const canvas = studioChartCanvas(page);
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  if (box === null) return;
  await dispatchTouchFallbackPoint(page, box.x + box.width * 0.35, box.y + box.height * 0.08, 1);
  await dispatchTouchFallbackPoint(page, box.x + box.width * 0.65, box.y + box.height * 0.12, 2);
  await expect(page.getByText("Drawings (1)", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const drawingPoints = await page.evaluate(() => {
    const workspace = JSON.parse(window.localStorage.getItem("openkline-studio-workspace-v1") ?? "null") as { drawings?: { drawings?: Array<{ points?: unknown[] }> } };
    return workspace.drawings?.drawings?.[0]?.points?.length ?? 0;
  });
  expect(drawingPoints).toBe(2);
});

test("Studio exposes deterministic replay playback controls and restores the workspace", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(studioChartCanvas(page)).toHaveCount(1);
  const canvas = studioChartCanvas(page);
  await page.getByLabel("Indicator", { exact: true }).selectOption("EMA");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Indicators (3)", { exact: true })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await tapStudioControl(page, page.getByRole("button", { name: "Trend", exact: true }));
  await test.step("place replay drawing anchors with the active input modality", async () => {
    await placeVisibleChartPoint(page, 0.35, 0.24);
    await placeVisibleChartPoint(page, 0.65, 0.32);
  });
  await expect(page.getByText("Drawings (1)", { exact: true })).toBeVisible();
  await tapStudioControl(page, page.getByRole("button", { name: "Enter replay", exact: true }));
  await expect(page.getByText("Replay: ready", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Replay position")).toBeEnabled();
  await expect(page.getByText(/85 \/ 240/)).toBeVisible();
  await page.getByRole("button", { name: "Beginning", exact: true }).click();
  await expect(page.getByText(/1 \/ 240/)).toBeVisible();
  await page.getByRole("button", { name: "Latest", exact: true }).click();
  await expect(page.getByText(/240 \/ 240/)).toBeVisible();
  await page.getByLabel("Replay position").fill("84");
  await expect(page.getByText(/85 \/ 240/)).toBeVisible();

  await page.getByRole("button", { name: "Replay next bar", exact: true }).click();
  await expect(page.getByText(/86 \/ 240/)).toBeVisible();
  await canvas.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByText(/85 \/ 240/)).toBeVisible();
  await selectStudioStyle(page, "area", "Area");
  await expect(page.locator(".openkline-chart-style-selector-host").getByRole("button").first()).toContainText("Area");
  await page.getByLabel("Price scale").selectOption("percentage");
  const chartReplayControls = page.getByRole("region", { name: "Chart replay controls" });
  await chartReplayControls.getByLabel("Replay speed").selectOption("5");
  await expect(chartReplayControls.getByLabel("Replay speed")).toHaveValue("5");
  const chartSettings = page.getByRole("complementary", { name: "Active chart settings" });
  await chartSettings.getByRole("button", { name: "Play", exact: true }).click();
  await expect(page.getByText("Replay: playing", { exact: true })).toBeVisible();
  await chartSettings.getByRole("button", { name: "Pause", exact: true }).click();
  await expect(page.getByText("Replay: paused", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Exit replay", exact: true }).click();
  await expect(page.getByText("Replay: idle", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Enter replay", exact: true })).toBeEnabled();
  await expect(page.locator(".openkline-chart-style-selector-host").getByRole("button").first()).toContainText("Area");
  await expect(page.getByLabel("Price scale")).toHaveValue("linear");
  await expect(page.getByText("Series (12)", { exact: true })).toBeVisible();
  await expect(page.getByText("Indicators (3)", { exact: true })).toBeVisible();
  await expect(page.getByText("Drawings (1)", { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test("Studio creates, pauses, persists, and removes a local alert", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(page.getByText("Alerts (0)", { exact: true })).toBeVisible();
  await page.getByLabel("Alert name").fill("Studio close alert");
  await page.getByLabel("Alert threshold").fill("65000");
  await page.getByLabel("Alert frequency").selectOption("once");
  await page.getByRole("button", { name: "Create alert", exact: true }).click();
  await expect(page.getByText("Alerts (1)", { exact: true })).toBeVisible();
  await expect(page.getByText("Studio close alert", { exact: false })).toBeVisible();
  await page.getByRole("complementary", { name: "Active chart settings" }).getByRole("button", { name: "Pause", exact: true }).click();
  await expect(page.getByRole("button", { name: "Enable", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const saved = await page.evaluate(() => JSON.parse(window.localStorage.getItem("openkline-studio-workspace-v1") ?? "null") as { alerts?: { alerts: Array<{ name: string }> } });
  expect(saved.alerts?.alerts).toEqual([{ id: expect.any(String), name: "Studio close alert", condition: { type: "price-cross-above", field: "close", value: 65000 }, frequency: "once", enabled: false }]);
  await page.getByRole("button", { name: "Remove Studio close alert", exact: true }).click();
  await expect(page.getByText("Alerts (0)", { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test("Studio preserves alert and paper quantities through unrelated React rerenders", async ({ page }) => {
  await page.goto("/");
  const alertName = page.getByLabel("Alert name");
  const quantity = page.getByLabel("Paper order quantity");
  await alertName.fill("Lifecycle alert");
  await page.getByLabel("Alert threshold").fill("65000");
  await expect(alertName).toHaveValue("Lifecycle alert");
  await quantity.fill("0.1");
  await page.getByLabel("Paper order side").selectOption("sell");
  await page.getByLabel("Paper order side").selectOption("buy");
  await expect(quantity).toHaveValue("0.1");
  await page.getByRole("button", { name: "Create alert", exact: true }).click();
  await expect(page.getByText("Lifecycle alert", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Submit simulated buy", exact: true }).click();
  await expect(page.getByText("pending", { exact: true })).toBeVisible();
  await expect(page.locator('[aria-label^="Paper trading for "]')).toHaveAttribute("data-paper-submit-quantity", "0.1");
  await expect(page.locator("details").filter({ hasText: /^Alerts \(1\)/ }).first()).toHaveAttribute("data-alert-last-created-name", "Lifecycle alert");
});

test("Studio provides KlineScript templates, diagnostics, autocomplete, local save, and Worker runtime status", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await tapStudioControl(page, page.getByRole("button", { name: "KlineScript", exact: true }));
  await expect(page.getByRole("region", { name: "KlineScript editor" })).toBeVisible();
  const source = page.getByLabel("KlineScript source");
  await expect(source).toHaveValue(/Studio EMA/);
  await page.getByLabel("KlineScript template").selectOption({ label: "Pointwise close" });
  await expect(source).toHaveValue(/Pointwise close/);
  await source.fill('indicator("Broken")\nplot(eval(close))');
  await expect(page.getByText("KS3063", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Run in Worker", exact: true })).toBeDisabled();
  await source.fill('indicator("Worker Studio")\nplot(close)');
  await source.press("Control+Space");
  await expect(page.getByRole("listbox", { name: "KlineScript completions" })).toBeVisible();
  await page.getByRole("button", { name: "Save local", exact: true }).click();
  await expect(page.getByText("My KlineScript", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Run in Worker", exact: true }).click();
  await expect(page.getByText(/Runtime: ready/)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Indicators (3)", { exact: true })).toBeVisible();
  await expect(page.getByText(/Added Worker-backed KlineScript/)).toBeVisible();
  await page.getByRole("button", { name: "Delete My KlineScript", exact: true }).click();
  await expect(page.getByText("My KlineScript", { exact: true })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("Studio contextual drawing properties edit color, width, visibility, and lock", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.evaluate(() => window.localStorage.clear());
  await page.reload({ waitUntil: "load" });
  await expect(studioChartCanvas(page)).toHaveCount(1);
  await page.evaluate(() => window.scrollTo(0, 0));
  await tapStudioControl(page, page.getByRole("button", { name: "Trend", exact: true }));
  await placeVisibleChartPoint(page, 0.35, 0.24);
  await placeVisibleChartPoint(page, 0.65, 0.32);
  await expect(page.getByText("Drawings (1)", { exact: true })).toBeVisible();

  const objectTree = page.getByRole("complementary", { name: "Object tree" });
  const properties = objectTree.getByRole("region", { name: "Drawing properties" });
  await expect(properties).toHaveAttribute("data-drawing-properties-ready", "true");
  await expect(properties).toHaveAttribute("data-selected-drawing-id", "drawing-1");
  const drawingRow = objectTree.locator('[data-drawing-id="drawing-1"]');
  await expect(drawingRow).toHaveAttribute("data-drawing-selected", "true");

  await properties.getByLabel("Drawing color").fill("#ef4444");
  await expect(page.getByText(/Updated drawing-1 on chart-1/)).toBeVisible();
  await properties.getByLabel("Drawing line width").fill("5");
  await tapStudioControl(page, properties.getByLabel("Drawing locked"));
  await expect(drawingRow).toHaveAttribute("data-drawing-locked", "true");
  await tapStudioControl(page, properties.getByLabel("Drawing visible"));
  await expect(drawingRow).toHaveAttribute("data-drawing-visible", "false");

  await page.getByRole("button", { name: "Save", exact: true }).click();
  const saved = await page.evaluate(() => {
    const workspace = JSON.parse(window.localStorage.getItem("openkline-studio-workspace-v1") ?? "null") as {
      drawings: { drawings: Array<{ style: { color?: string; lineWidth?: number; visible?: boolean; locked?: boolean } }> };
    };
    return workspace.drawings.drawings[0]?.style;
  });
  expect(saved?.color).toBe("#ef4444");
  expect(saved?.lineWidth).toBe(5);
  expect(saved?.locked).toBe(true);
  expect(saved?.visible).toBe(false);

  await properties.getByRole("button", { name: "Clear selection for drawing-1", exact: true }).click();
  await expect(properties).toHaveAttribute("data-drawing-properties-ready", "false");
  await expect(drawingRow).toHaveAttribute("data-drawing-selected", "false");
  await objectTree.getByRole("button", { name: "Select drawing-1", exact: true }).click();
  await expect(properties).toHaveAttribute("data-drawing-properties-ready", "true");
  await expect(properties.getByLabel("Drawing color")).toHaveValue("#ef4444");
  await expect(properties.getByLabel("Drawing line width")).toHaveValue("5");
  expect(errors).toEqual([]);
});
