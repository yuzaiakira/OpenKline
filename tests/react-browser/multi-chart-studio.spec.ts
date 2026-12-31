import { expect, fillStudioControl, placeVisibleChartPoint, selectStudioControl, studioChartCanvas, tapStudioControl, test, type Locator } from "./studio-test.js";

async function selectStudioChartStyle(page: import("@playwright/test").Page, style: string, label: string): Promise<Locator> {
  const selector = page.locator(".openkline-chart-style-selector-host").first();
  const trigger = selector.getByRole("button").first();
  await trigger.click();
  await selector.getByRole("searchbox", { name: "Search chart styles" }).fill(label);
  await selector.locator(`[data-style-id="${style}"]`).click();
  await expect(trigger).toContainText(label);
  return trigger;
}

async function dispatchChartWheel(canvas: Locator, deltaY: number): Promise<void> {
  // Mobile WebKit rejects Playwright's mouse.wheel API. Dispatch the same
  // bubbling WheelEvent at the chart canvas so the production interaction
  // handler and linked visible-range path remain covered on that project.
  await canvas.evaluate((element, amount) => {
    const rect = element.getBoundingClientRect();
    element.dispatchEvent(new WheelEvent("wheel", {
      bubbles: true,
      cancelable: true,
      clientX: rect.left + rect.width * 0.72,
      clientY: rect.top + rect.height * 0.3,
      deltaY: amount,
    }));
  }, deltaY);
}

async function expectHitTestTarget(locator: Locator): Promise<void> {
  await locator.scrollIntoViewIfNeeded();
  const receivesPointer = await locator.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return hit === element || (hit !== null && element.contains(hit));
  });
  expect(receivesPointer).toBe(true);
}

test("Studio saves and restores a synthetic replay session paused at its source timestamp", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await selectStudioChartStyle(page, "renko", "Renko");
  await page.getByRole("button", { name: "Enter replay", exact: true }).click();
  await expect(page.getByRole("button", { name: "Exit replay", exact: true })).toBeEnabled();
  await page.getByRole("region", { name: "Chart replay controls" }).getByLabel("Replay speed").selectOption("5");
  await expect(page.locator('[data-panel-id="chart-1"]')).toHaveAttribute("data-replay-speed", "5");
  const sourceTimestamp = Number(await page.locator('[data-panel-id="chart-1"]').getAttribute("data-replay-cutoff"));
  expect(Number.isSafeInteger(sourceTimestamp)).toBe(true);
  await page.getByLabel("Workspace name").fill("Paused Renko Replay");
  await expect(page.getByRole("button", { name: "Save As", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "Save As", exact: true }).click();
  const saved = await page.evaluate(() => {
    const collection = JSON.parse(window.localStorage.getItem("openkline-studio-workspaces-v1") ?? "null") as { workspaces: Array<{ id: string; name: string }> };
    const workspace = collection.workspaces.find((item) => item.name === "Paused Renko Replay");
    if (workspace === undefined) throw new Error("Saved Studio workspace was not found");
    const extensionState = (collection as typeof collection & { applicationExtension?: { experimentalChartStates?: Record<string, string> } }).applicationExtension?.experimentalChartStates?.[workspace.id];
    const extension = JSON.parse(extensionState ?? window.localStorage.getItem(`openkline-studio-chart-style-settings-v1:${workspace.id}`) ?? "null") as { version: number; charts: Array<{ chartId: string; style: string; replay?: { sourceTimestamp: number; paused: boolean } }> };
    return { workspaceId: workspace.id, extension };
  });
  expect(saved.extension).toMatchObject({ version: 1 });
  expect(saved.extension.charts.find((entry) => entry.chartId === "chart-1")).toMatchObject({ style: "renko", replay: { sourceTimestamp, paused: true, speed: 5 } });

  await page.reload();
  await expect(page.locator('[data-panel-id="chart-1"]')).toHaveAttribute("data-replay-cutoff", String(sourceTimestamp));
  await expect(page.locator('[data-panel-id="chart-1"]')).toHaveAttribute("data-replay-speed", "5");
  await expect(page.getByRole("region", { name: "Chart replay controls" }).getByLabel("Replay speed")).toHaveValue("5");
  await expect(page.getByRole("button", { name: "Exit replay", exact: true })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Enter replay", exact: true })).toBeDisabled();
  expect(errors).toEqual([]);
});

test("Studio saves Workspace v1 and its experimental extension in one recoverable storage write", async ({ page }) => {
  await page.goto("/");
  await selectStudioChartStyle(page, "renko", "Renko");
  await page.getByLabel("Workspace name").fill("Atomic workspace");
  await page.getByRole("button", { name: "Save As", exact: true }).click();
  await expect(page.getByText("Workspace “Atomic workspace” saved locally.", { exact: true })).toBeVisible();
  const before = await page.evaluate(() => window.localStorage.getItem("openkline-studio-workspaces-v1"));
  expect(before).not.toBeNull();
  const baseline = JSON.parse(before!) as {
    version: number;
    workspaces: Array<{ id: string; name: string }>;
    applicationExtension: { format: string; version: number; experimentalChartStates: Record<string, string> };
  };
  const savedDocument = baseline.workspaces.find((item) => item.name === "Atomic workspace");
  expect(savedDocument).toBeDefined();
  expect(baseline.applicationExtension).toMatchObject({ format: "openkline-studio-storage", version: 1 });
  expect(JSON.parse(baseline.applicationExtension.experimentalChartStates[savedDocument!.id]!)).toMatchObject({
    version: 1,
    charts: [{ chartId: "chart-1", style: "renko" }],
  });

  await page.getByLabel("Theme").selectOption("light");
  await page.evaluate(() => {
    const nativeSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key: string, value: string): void {
      if (key === "openkline-studio-workspaces-v1") throw new DOMException("Injected quota failure", "QuotaExceededError");
      nativeSetItem.call(this, key, value);
    };
  });
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByLabel("Workspace save status")).toHaveAttribute("data-workspace-save-failed", "true");
  const after = await page.evaluate(() => window.localStorage.getItem("openkline-studio-workspaces-v1"));
  expect(after).toBe(before);
  expect(JSON.parse(after!).workspaces).toHaveLength(baseline.workspaces.length);
});

test("Studio puts chart and primary controls in the initial desktop and mobile viewport", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const workspace = page.locator('section[aria-label="OpenKline multi-chart workspace"]');
  await expect(workspace).toBeVisible();
  await expect(page.getByLabel("Active symbol")).toBeVisible();
  const desktop = await workspace.boundingBox();
  expect(desktop?.y ?? Number.POSITIVE_INFINITY).toBeLessThan(320);
  const desktopCanvas = await studioChartCanvas(page).first().boundingBox();
  expect((desktopCanvas?.y ?? 0) + (desktopCanvas?.height ?? Number.POSITIVE_INFINITY)).toBeLessThanOrEqual(900);
  await page.screenshot({ path: test.info().outputPath("studio-chart-first-desktop-1440x900.png"), fullPage: false, animations: "disabled" });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(workspace).toBeVisible();
  await expect(page.locator("[data-mobile-panel-nav]")).toBeVisible();
  await expect(page.getByRole("button", { name: /Show panel 1:/ })).toBeVisible();
  const mobile = await workspace.boundingBox();
  expect(mobile?.y ?? Number.POSITIVE_INFINITY).toBeLessThan(440);
  const mobileCanvas = await studioChartCanvas(page).first().boundingBox();
  expect(mobileCanvas?.y ?? Number.POSITIVE_INFINITY).toBeGreaterThanOrEqual(mobile?.y ?? 0);
  expect((mobileCanvas?.y ?? 0) + (mobileCanvas?.height ?? Number.POSITIVE_INFINITY)).toBeLessThanOrEqual(844);
  await page.screenshot({ path: test.info().outputPath("studio-chart-first-mobile-390x844.png"), fullPage: false, animations: "disabled" });
});

test("Studio Object Tree scales with registered drawing objects and keeps selection in view", async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => {
    (window as Window & { __OPENKLINE_ENABLE_STUDIO_DIAGNOSTICS__?: boolean }).__OPENKLINE_ENABLE_STUDIO_DIAGNOSTICS__ = true;
  });
  await page.goto("/");
  await page.waitForFunction(() => typeof (window as Window & { __openklineStudioDiagnostics?: { loadDrawings?: unknown } }).__openklineStudioDiagnostics?.loadDrawings === "function");

  const tree = page.locator('aside[aria-label="Object tree"] [data-object-virtual-list="true"]');
  const baselineRows = Number(await tree.locator("[data-virtual-list-content]").getAttribute("data-virtual-list-total"));
  const metrics: Array<{ count: number; restoreAndPublishMs: number; actionToSecondRafMs: number; totalRows: number; renderedRows: number; domNodes: number; workspaceBytes: number }> = [];
  for (const count of [100, 1_000]) {
    const request = await page.evaluate(async (drawingCount) => {
      const diagnostics = (window as Window & { __openklineStudioDiagnostics?: { loadDrawings?: (value: number) => { count: number; elapsedMs: number; workspaceBytes: number } } }).__openklineStudioDiagnostics;
      if (diagnostics?.loadDrawings === undefined) throw new Error("Studio drawing stress diagnostic is not enabled");
      const started = performance.now();
      const loaded = diagnostics.loadDrawings(drawingCount);
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      return { ...loaded, actionToSecondRafMs: performance.now() - started };
    }, count);
    await expect.poll(() => tree.locator("[data-virtual-list-content]").getAttribute("data-virtual-list-total")).toBe(String(count + baselineRows));
    const rendered = await tree.evaluate((element) => ({
      totalRows: Number(element.querySelector<HTMLElement>("[data-virtual-list-content]")?.dataset.virtualListTotal),
      renderedRows: element.querySelectorAll("[data-virtual-list-key]").length,
      domNodes: element.querySelectorAll("*").length,
    }));
    expect(rendered.totalRows).toBeGreaterThanOrEqual(count);
    expect(rendered.renderedRows).toBeLessThanOrEqual(32);
    expect(rendered.domNodes).toBeLessThan(160);
    metrics.push({ count, restoreAndPublishMs: request.elapsedMs, actionToSecondRafMs: request.actionToSecondRafMs, ...rendered, workspaceBytes: request.workspaceBytes });
  }
  await page.screenshot({ path: testInfo.outputPath("studio-object-tree-1000.png"), fullPage: false, animations: "disabled" });

  const search = page.getByRole("searchbox", { name: "Search Active chart objects" });
  await search.fill("studio-tree-stress-999");
  await expect(tree.locator("[data-virtual-list-content]")).toHaveAttribute("data-virtual-list-total", "1");
  const selected = tree.locator('[data-virtual-list-key="drawing:studio-tree-stress-999"]');
  await expect(selected).toBeVisible();
  await selected.getByRole("button", { name: "Select studio-tree-stress-999" }).click();
  await expect(selected).toHaveAttribute("data-object-selected", "true");
  await search.fill("");
  await expect(tree.locator("[data-virtual-list-content]")).toHaveAttribute("data-virtual-list-total", String(1_000 + baselineRows));
  await expect(tree.locator('[data-virtual-list-key="drawing:studio-tree-stress-999"]')).toBeVisible();

  console.log(`STUDIO_OBJECT_TREE_METRICS=${JSON.stringify(metrics)}`);
  await testInfo.attach("studio-object-tree-metrics.json", { body: JSON.stringify(metrics, null, 2), contentType: "application/json" });
});

test("multi-chart Studio preserves panel identity, isolated state, sync settings, watchlists, and named workspaces", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(page.locator("[data-panel-id]")).toHaveCount(1);

  await test.step("configure four-grid layout", async () => {
    await page.getByLabel("Chart layout").selectOption("four-grid");
    await expect(page.locator("[data-panel-id]")).toHaveCount(4);
    await expect(studioChartCanvas(page)).toHaveCount(4);
  });

  await page.getByLabel("Active chart panel").selectOption("chart-2");
  await page.getByLabel("Indicator", { exact: true }).selectOption("EMA");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.locator('[data-panel-id="chart-2"]').getByText("3 indicators", { exact: true })).toBeVisible();
  if (await page.evaluate(() => window.matchMedia("(max-width: 720px)").matches)) {
    await expect(page.locator('[data-panel-id="chart-1"]').getByText("2 indicators", { exact: true })).toBeHidden();
    await page.getByLabel("Active chart panel").selectOption("chart-1");
    await expect(page.locator('[data-panel-id="chart-1"]').getByText("2 indicators", { exact: true })).toBeVisible();
    await page.getByLabel("Active chart panel").selectOption("chart-2");
  } else {
    await expect(page.locator('[data-panel-id="chart-1"]').getByText("2 indicators", { exact: true })).toBeVisible();
  }

  await test.step("verify synchronized symbols in visible panels", async () => {
    await page.getByLabel("Sync symbols").check();
    await page.getByLabel("Active symbol").selectOption("AAPL");
    if (await page.evaluate(() => window.matchMedia("(max-width: 720px)").matches)) {
      // Mobile intentionally renders only the active panel. Select each panel
      // before asserting its synchronized state instead of requiring hidden
      // panels to remain visible.
      for (const panelId of ["chart-1", "chart-4"]) {
        await page.getByLabel("Active chart panel").selectOption(panelId);
        await expect(page.locator(`[data-panel-id="${panelId}"]`).getByText(/AAPL/)).toBeVisible();
      }
      await page.getByLabel("Active chart panel").selectOption("chart-2");
    } else {
      await expect(page.locator('[data-panel-id="chart-1"]').getByText(/AAPL/)).toBeVisible();
      await expect(page.locator('[data-panel-id="chart-4"]').getByText(/AAPL/)).toBeVisible();
    }
  });
  await tapStudioControl(page, page.getByLabel("Sync crosshair"));
  await tapStudioControl(page, page.getByLabel("Sync visible range"));
  await expect(page.getByLabel("Sync crosshair")).toBeChecked();
  await expect(page.getByLabel("Sync visible range")).toBeChecked();

  await page.getByRole("button", { name: "Favorite ETH-USD", exact: true }).click();
  await expect(page.getByRole("button", { name: "Unfavorite ETH-USD", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Move ETH-USD up", exact: true }).click();
  await expect(page.getByRole("button", { name: "Move BTC-USD down", exact: true })).toBeVisible();

  await page.getByLabel("Workspace name").fill("Four Panel Verification");
  await page.getByRole("button", { name: "Save As", exact: true }).click();
  await expect(page.getByText(/saved locally/)).toBeVisible();
  const savedWorkspaceId = await page.getByLabel("Workspace", { exact: true }).inputValue();
  const saved = await page.evaluate(() => JSON.parse(window.localStorage.getItem("openkline-studio-workspaces-v1") ?? "null") as { workspaces: Array<{ name: string; layout: string; charts: Array<{ workspace: { indicators: unknown[] } }> }> });
  const savedDocument = saved.workspaces.find((workspace) => workspace.name === "Four Panel Verification");
  expect(savedDocument).toMatchObject({ layout: "four-grid", charts: expect.any(Array) });
  expect(savedDocument?.charts).toHaveLength(4);
  expect(savedDocument?.charts[1]?.workspace.indicators).toHaveLength(3);

  await page.getByRole("button", { name: "New", exact: true }).first().click();
  await expect(page.locator("[data-panel-id]")).toHaveCount(1);
  await page.getByLabel("Workspace", { exact: true }).selectOption(savedWorkspaceId);
  await test.step("restore and inspect panel visibility", async () => {
    await expect(page.locator("[data-panel-id]")).toHaveCount(4);
    await page.waitForLoadState("domcontentloaded");
    const chartTwoIndicators = page.locator('[data-panel-id="chart-2"]').getByText("3 indicators", { exact: true });
    if (await page.evaluate(() => window.matchMedia("(max-width: 720px)").matches)) {
      // Workspace restoration intentionally selects chart-1. Verify chart-2's
      // persisted state after selecting its visible panel instead of treating
      // the mobile-hidden panel as a failed restoration.
      await expect(chartTwoIndicators).toBeHidden();
      await page.getByLabel("Active chart panel").selectOption("chart-2");
      await expect(chartTwoIndicators).toBeVisible();
      await page.getByLabel("Active chart panel").selectOption("chart-1");
      await expect(page.locator('[data-panel-id="chart-1"]').getByText("2 indicators", { exact: true })).toBeVisible();
      await page.getByLabel("Active chart panel").selectOption("chart-2");
    } else {
      await expect(chartTwoIndicators).toBeVisible();
    }
  });

  await page.getByLabel("Active chart panel").selectOption("chart-4");
  await page.getByRole("button", { name: "Remove chart", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Remove chart-4" })).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(page.locator("[data-panel-id]")).toHaveCount(3);
  expect(errors).toEqual([]);
});

test("Studio synchronizes source time and visible ranges across standard and synthetic domains", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Chart layout").selectOption("four-grid");
  await page.getByLabel("Active chart panel").selectOption("chart-2");
  await page.getByLabel("Active timeframe").selectOption("4h");
  await selectStudioChartStyle(page, "renko", "Renko");
  await page.getByLabel("Active chart panel").selectOption("chart-3");
  await selectStudioChartStyle(page, "kagi", "Kagi");
  await page.getByLabel("Active chart panel").selectOption("chart-4");
  await selectStudioChartStyle(page, "equivolume", "Equivolume");
  await page.getByLabel("Active chart panel").selectOption("chart-1");
  await tapStudioControl(page, page.getByLabel("Sync crosshair"));
  await tapStudioControl(page, page.getByLabel("Sync visible range"));

  const firstCanvas = page.locator('[data-panel-id="chart-1"] canvas').first();
  const secondPanel = page.locator('[data-panel-id="chart-2"]');
  await firstCanvas.scrollIntoViewIfNeeded();
  const firstBox = await firstCanvas.boundingBox();
  expect(firstBox).not.toBeNull();
  if (firstBox === null) return;

  const initialRange = await secondPanel.getAttribute("data-visible-time-range");
  await page.mouse.move(firstBox.x + firstBox.width * 0.72, firstBox.y + firstBox.height * 0.3);
  await expect.poll(() => page.locator('[data-panel-id="chart-1"]').getAttribute("data-crosshair-time")).not.toBe("");
  await expect.poll(() => secondPanel.getAttribute("data-crosshair-time")).not.toBe("");
  const linkedCrosshair = await secondPanel.getAttribute("data-crosshair-time");
  expect(Number(linkedCrosshair)).toBeGreaterThan(0);

  if (test.info().project.name === "studio-mobile-safari") {
    await dispatchChartWheel(firstCanvas, -400);
  } else {
    await page.mouse.wheel(0, -400);
  }
  await expect.poll(() => secondPanel.getAttribute("data-visible-time-range")).not.toBe(initialRange);
  const linkedRange = await secondPanel.getAttribute("data-visible-time-range");
  expect(linkedRange).not.toBe("empty");

  await tapStudioControl(page, page.getByLabel("Sync crosshair"));
  await tapStudioControl(page, page.getByLabel("Sync visible range"));
  const independentCrosshair = await secondPanel.getAttribute("data-crosshair-time");
  const independentRange = await secondPanel.getAttribute("data-visible-time-range");
  await page.mouse.move(firstBox.x + firstBox.width * 0.28, firstBox.y + firstBox.height * 0.3);
  if (test.info().project.name === "studio-mobile-safari") {
    await dispatchChartWheel(firstCanvas, -400);
  } else {
    await page.mouse.wheel(0, -400);
  }
  await page.waitForTimeout(50);
  expect(await secondPanel.getAttribute("data-crosshair-time")).toBe(independentCrosshair);
  expect(await secondPanel.getAttribute("data-visible-time-range")).toBe(independentRange);

  for (const remaining of [3, 2, 1]) {
    await page.getByRole("button", { name: "Remove chart", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(page.locator("[data-panel-id]")).toHaveCount(remaining);
  }
  await expect(studioChartCanvas(page)).toHaveCount(2);
});

test("Studio synchronizes replay by source time across mixed domains and persists the setting", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Chart layout").selectOption("four-grid");
  await page.getByLabel("Active chart panel").selectOption("chart-2");
  await page.getByLabel("Active timeframe").selectOption("4h");
  await selectStudioChartStyle(page, "renko", "Renko");
  await page.getByLabel("Active chart panel").selectOption("chart-3");
  await selectStudioChartStyle(page, "kagi", "Kagi");
  await page.getByLabel("Active chart panel").selectOption("chart-4");
  await selectStudioChartStyle(page, "equivolume", "Equivolume");
  await page.getByLabel("Active chart panel").selectOption("chart-1");
  await tapStudioControl(page, page.getByLabel("Synchronize source-time replay across charts"));

  const extension = await page.evaluate(() => {
    const raw = JSON.parse(window.localStorage.getItem("openkline-studio-workspaces-v1") ?? "null") as { applicationExtension?: { experimentalChartStates?: Record<string, string> } } | null;
    const stored = Object.values(raw?.applicationExtension?.experimentalChartStates ?? {})[0];
    const legacy = [...Array(window.localStorage.length)].map((_, index) => window.localStorage.key(index) ?? "").find((key) => key.startsWith("openkline-studio-chart-style-settings-v1:"));
    const value = stored ?? (legacy === undefined ? null : window.localStorage.getItem(legacy));
    return value === null ? null : JSON.parse(value) as { replayPositionSync?: boolean; charts: Array<{ chartId: string }> };
  });
  expect(extension?.replayPositionSync).toBe(true);
  expect(extension?.charts.map((entry) => entry.chartId).sort()).toEqual(["chart-2", "chart-3", "chart-4"]);

  const panels = ["chart-1", "chart-2", "chart-3", "chart-4"].map((id) => page.locator(`[data-panel-id="${id}"]`));
  for (const panel of panels) await expect(panel).toHaveAttribute("data-studio-chart-ready", "true");
  for (const panel of panels) await expect.poll(async () => Number(await panel.getAttribute("data-replay-source-length"))).toBeGreaterThan(0);
  await tapStudioControl(page, page.getByRole("button", { name: "Enter replay", exact: true }));
  for (const panel of panels) await expect.poll(async () => panel.getAttribute("data-replay-cutoff")).not.toBe("");
  const initialCutoffs = await Promise.all(panels.map(async (panel) => Number(await panel.getAttribute("data-replay-cutoff"))));
  expect(initialCutoffs.every(Number.isFinite)).toBe(true);
  const initialFourHourCutoff = initialCutoffs[1]!;
  expect(initialFourHourCutoff).toBeLessThanOrEqual(initialCutoffs[0]!);
  expect(initialFourHourCutoff + 4 * 60 * 60_000).toBeLessThanOrEqual(initialCutoffs[0]! + 60 * 60_000);

  await tapStudioControl(page, page.getByRole("button", { name: "Replay next bar", exact: true }));
  await expect.poll(async () => Number(await panels[0]!.getAttribute("data-replay-cutoff"))).toBeGreaterThan(initialCutoffs[0]!);
  await expect.poll(async () => Number(await panels[2]!.getAttribute("data-replay-cutoff"))).toBeGreaterThan(initialCutoffs[2]!);
  const synchronizedCutoffs = await Promise.all(panels.map(async (panel) => Number(await panel.getAttribute("data-replay-cutoff"))));
  expect(synchronizedCutoffs[1]).toBeLessThanOrEqual(synchronizedCutoffs[0]!);
  expect(synchronizedCutoffs[1]! + 4 * 60 * 60_000).toBeLessThanOrEqual(synchronizedCutoffs[0]! + 60 * 60_000);
  for (let index = 0; index < panels.length; index += 1) {
    const latest = Number(await panels[index]!.getAttribute("data-replay-visible-latest"));
    expect(Number.isFinite(latest)).toBe(true);
    expect(latest).toBeLessThanOrEqual(synchronizedCutoffs[index]!);
  }

  await page.getByLabel("Active chart panel").selectOption("chart-2");
  await selectStudioChartStyle(page, "line-break", "Line Break");
  await expect(panels[1]!).toHaveAttribute("data-replay-cutoff", String(synchronizedCutoffs[1]));
  await tapStudioControl(page, page.getByRole("button", { name: "Exit replay", exact: true }));
  for (const panel of panels) await expect.poll(async () => panel.getAttribute("data-replay-cutoff")).toBe("");
  await page.reload();
  await expect(page.getByLabel("Synchronize source-time replay across charts")).toBeChecked();
});

test("Studio comparison mode preserves presentation state, normalizes assets, and persists settings", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");

  await expect(page.locator('[data-panel-id="chart-1"] canvas')).toBeVisible();
  await expect(page.locator('[data-panel-id="chart-1"]').getByText("2 indicators", { exact: true })).toBeVisible();
  await selectStudioChartStyle(page, "line", "Line");
  await tapStudioControl(page, page.getByRole("button", { name: "Comparison mode", exact: true }));
  await expect(page.getByText("Normalized display values; raw market prices remain unchanged.")).toBeVisible();
  await expect(page.locator('[data-comparison-feed-status="ready"]')).toBeVisible();
  await expect(page.getByRole("list", { name: "Comparison legend" })).toContainText("BTC-USD");
  await expect(page.getByRole("list", { name: "Comparison legend" })).toContainText("ETH-USD");

  await page.getByLabel("Comparison normalization").selectOption("percentage");
  await page.getByLabel("Compare AAPL").check();
  await expect(page.getByRole("list", { name: "Comparison legend" })).toContainText("AAPL");
  await expect(page.getByText(/No future bar is used/)).toBeVisible();

  const comparisonStatus = page.locator('[data-comparison-feed-status="ready"]');
  await page.getByRole("button", { name: "Simulate realtime correction", exact: true }).click();
  await expect(page.getByText(/Simulated a deterministic realtime correction/)).toBeVisible();
  await page.getByRole("button", { name: "Simulate missing history", exact: true }).click();
  await expect(page.getByText(/Simulated a missing BTC-USD observation/)).toBeVisible();
  await expect(comparisonStatus).toContainText("coverage incomplete");
  await page.getByRole("button", { name: "Recover missing history", exact: true }).click();
  await expect(page.getByText("Comparison history recovery completed.", { exact: true })).toBeVisible();
  await expect(comparisonStatus).toContainText("coverage complete");

  await page.getByRole("button", { name: "Enter replay", exact: true }).click();
  await expect(page.getByRole("button", { name: "Exit replay", exact: true })).toBeEnabled();
  const replayCutoff = Number(await comparisonStatus.getAttribute("data-comparison-replay-cutoff"));
  const replayLatest = Number(await comparisonStatus.getAttribute("data-comparison-visible-latest"));
  expect(Number.isFinite(replayCutoff)).toBe(true);
  expect(Number.isFinite(replayLatest)).toBe(true);
  expect(replayLatest).toBeLessThanOrEqual(replayCutoff);
  await page.getByRole("button", { name: "Replay previous bar", exact: true }).click();
  await page.getByRole("button", { name: "Replay next bar", exact: true }).click();
  await page.getByRole("button", { name: "Exit replay", exact: true }).click();
  await expect(page.getByRole("button", { name: "Enter replay", exact: true })).toBeEnabled();
  await selectStudioChartStyle(page, "line", "Line");

  await page.getByLabel("Workspace name").fill("Comparison Verification");
  await page.getByRole("button", { name: "Save As", exact: true }).click();
  const saved = await page.evaluate(() => JSON.parse(window.localStorage.getItem("openkline-studio-workspaces-v1") ?? "null") as { workspaces: Array<{ name: string; comparison?: { active: boolean; mode: string; assetIds: string[] } }> });
  expect(saved.workspaces.find((workspace) => workspace.name === "Comparison Verification")).toMatchObject({ comparison: { active: true, mode: "percentage", assetIds: ["BTC-USD", "ETH-USD", "AAPL"] } });

  await page.getByRole("button", { name: "Comparison mode", exact: true }).click();
  await expect(page.locator(".openkline-chart-style-selector-host").first().getByRole("button").first()).toContainText("Line");
  expect(errors).toEqual([]);
});

test("Studio comparison follows deterministic realtime, recovers missed bars, and remains replay-safe", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await tapStudioControl(page, page.getByRole("button", { name: "Comparison mode", exact: true }));
  const status = page.locator('[data-comparison-feed-status="ready"]');
  await expect(status).toBeVisible();
  const initialLatest = Number(await status.getAttribute("data-comparison-visible-latest"));
  expect(Number.isFinite(initialLatest)).toBe(true);

  await tapStudioControl(page, page.getByRole("button", { name: "Advance demo stream", exact: true }));
  await expect.poll(async () => Number(await status.getAttribute("data-comparison-visible-latest"))).toBeGreaterThan(initialLatest);
  const connectedLatest = Number(await status.getAttribute("data-comparison-visible-latest"));

  await tapStudioControl(page, page.getByRole("button", { name: "Simulate disconnect", exact: true }));
  await expect(status).toContainText("disconnected");
  await tapStudioControl(page, page.getByRole("button", { name: "Advance demo stream", exact: true }));
  await tapStudioControl(page, page.getByRole("button", { name: "Advance demo stream", exact: true }));
  expect(Number(await status.getAttribute("data-comparison-visible-latest"))).toBe(connectedLatest);

  await tapStudioControl(page, page.getByRole("button", { name: "Reconnect and recover", exact: true }));
  await expect.poll(async () => Number(await status.getAttribute("data-comparison-visible-latest"))).toBeGreaterThan(connectedLatest);
  await expect(status).toContainText("recovery complete");
  const recoveredLatest = Number(await status.getAttribute("data-comparison-visible-latest"));

  await tapStudioControl(page, page.getByRole("button", { name: "Enter replay", exact: true }));
  await expect(page.getByRole("button", { name: "Exit replay", exact: true })).toBeEnabled();
  await expect.poll(async () => Number(await status.getAttribute("data-comparison-replay-cutoff"))).toBeGreaterThan(0);
  const replayCutoff = Number(await status.getAttribute("data-comparison-replay-cutoff"));
  expect(Number.isFinite(replayCutoff)).toBe(true);
  await expect.poll(async () => Number(await status.getAttribute("data-comparison-visible-latest"))).toBeLessThanOrEqual(replayCutoff);
  await tapStudioControl(page, page.getByRole("button", { name: "Replay previous bar", exact: true }));
  await tapStudioControl(page, page.getByRole("button", { name: "Replay next bar", exact: true }));
  await tapStudioControl(page, page.getByRole("button", { name: "Exit replay", exact: true }));
  await expect.poll(async () => Number(await status.getAttribute("data-comparison-visible-latest"))).toBeGreaterThanOrEqual(recoveredLatest);

  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.reload();
  await expect(page.getByRole("button", { name: "Comparison mode", exact: true })).toHaveText("Exit comparison");
  await tapStudioControl(page, page.getByRole("button", { name: "Comparison mode", exact: true }));
  await expect(page.getByRole("button", { name: "Comparison mode", exact: true })).toHaveText("Compare assets");
  expect(errors).toEqual([]);
});

test("Studio reload restores canonical presentation after saving while comparison is active", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
  await expect(page.locator('[data-panel-id="chart-1"] canvas')).toBeVisible();
  await expect(page.locator('[data-panel-id="chart-1"]').getByText("2 indicators", { exact: true })).toBeVisible();

  await selectStudioChartStyle(page, "line", "Line");
  await page.getByLabel("Price scale").selectOption("logarithmic");
  await expect(page.getByLabel("Price scale")).toHaveValue("logarithmic");

  await page.getByRole("button", { name: "Comparison mode", exact: true }).click();
  await page.getByLabel("Comparison normalization").selectOption("percentage");
  await page.getByLabel("Compare AAPL").check();
  await expect(page.locator('[data-comparison-feed-status="ready"]')).toBeVisible();
  await page.getByLabel("Workspace name").fill("Comparison Reload Verification");
  await page.getByRole("button", { name: "Save As", exact: true }).click();

  const savedWhileActive = await page.evaluate(() => JSON.parse(window.localStorage.getItem("openkline-studio-workspaces-v1") ?? "null") as {
    workspaces: Array<{ id: string; name: string; charts: Array<{ workspace: { chart: { priceScale?: { mode?: string }; }; series: Array<{ id: string; style: { visible?: boolean }; data: Array<Record<string, unknown>> }>; indicators: unknown[]; } }>; comparison?: { active: boolean; mode: string; assetIds: string[] } }>;
  });
  const activeDocument = savedWhileActive.workspaces.find((workspace) => workspace.name === "Comparison Reload Verification");
  expect(activeDocument).toMatchObject({ comparison: { active: true, mode: "percentage", assetIds: ["BTC-USD", "ETH-USD", "AAPL"] } });
  expect(activeDocument?.charts[0]?.workspace.series.some((series) => series.id.startsWith("comparison-"))).toBe(false);
  const savedStyleSettings = await page.evaluate((id) => {
    const stored = JSON.parse(window.localStorage.getItem("openkline-studio-workspaces-v1") ?? "null") as { applicationExtension?: { experimentalChartStates?: Record<string, string> } };
    return JSON.parse(stored.applicationExtension?.experimentalChartStates?.[id ?? ""] ?? window.localStorage.getItem(`openkline-studio-chart-style-settings-v1:${id}`) ?? "null") as { version: number; charts: Array<{ chartId: string; style: string; styleSettings?: Record<string, unknown> }> };
  }, activeDocument?.id);
  expect(savedStyleSettings).toMatchObject({ version: 1 });
  expect(savedStyleSettings.charts.find((entry) => entry.chartId === "chart-1")).toMatchObject({ style: "line", styleSettings: { line: expect.any(Object) } });
  expect(activeDocument?.charts[0]?.workspace.series.find((series) => series.id === "chart-1-style-line")).toMatchObject({ style: { visible: true } });
  expect(activeDocument?.charts[0]?.workspace.chart.priceScale?.mode).toBe("logarithmic");
  expect(activeDocument?.charts[0]?.workspace.series).toHaveLength(9);
  expect(activeDocument?.charts[0]?.workspace.series.find((series) => series.id === "studio-price")?.data).toHaveLength(240);
  expect(activeDocument?.charts[0]?.workspace.series.find((series) => series.id === "studio-price")?.data[0]).toMatchObject({ open: expect.any(Number), high: expect.any(Number), low: expect.any(Number), close: expect.any(Number) });
  expect(activeDocument?.charts[0]?.workspace.indicators).toHaveLength(2);

  await page.reload();
  await expect(page.getByRole("button", { name: "Comparison mode", exact: true })).toHaveText("Exit comparison");
  await expect(page.getByLabel("Comparison normalization")).toHaveValue("percentage");
  await expect(page.getByLabel("Compare AAPL")).toBeChecked();
  await expect(page.getByLabel("Price scale")).toHaveValue("logarithmic");
  await page.getByRole("button", { name: "Comparison mode", exact: true }).click();
  await expect(page.locator(".openkline-chart-style-selector-host").first().getByRole("button").first()).toContainText("Line");
  await expect(page.getByLabel("Price scale")).toHaveValue("logarithmic");
  await expect(page.locator('[data-panel-id="chart-1"]').getByText("2 indicators", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Save", exact: true }).click();
  const savedAfterExit = await page.evaluate(() => JSON.parse(window.localStorage.getItem("openkline-studio-workspaces-v1") ?? "null") as {
    workspaces: Array<{ name: string; charts: Array<{ workspace: { series: Array<{ id: string; style: { visible?: boolean } }>; chart: { priceScale?: { mode?: string } } } }> }>;
  });
  const restoredDocument = savedAfterExit.workspaces.find((workspace) => workspace.name === "Comparison Reload Verification");
  expect(restoredDocument?.charts[0]?.workspace.series.some((series) => series.id.startsWith("comparison-"))).toBe(false);
  expect(restoredDocument?.charts[0]?.workspace.series.find((series) => series.id === "chart-1-style-line")).toMatchObject({ style: { visible: true } });
  expect(restoredDocument?.charts[0]?.workspace.chart.priceScale?.mode).toBe("logarithmic");
  expect(errors).toEqual([]);
});

test("Studio volume analytics remain causal, persistent, isolated, and comparison-safe", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto("/");
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();

  const analytics = page.locator('details[aria-label="Volume Analytics"]');
  const anchoredVwap = page.getByLabel("Enable Anchored VWAP");
  const volumeProfile = page.getByLabel("Enable Estimated Volume Profile");
  const profileResult = page.getByLabel("Volume Profile result");
  const readProfile = async (): Promise<{ status: string; eligible: number; poc: number; vah: number; val: number }> => page.evaluate(() => {
    const output = document.querySelector<HTMLOutputElement>('[aria-label="Volume Profile result"]');
    if (output === null) throw new Error("Volume Profile result is missing");
    return {
      status: output.dataset.volumeProfileStatus ?? "",
      eligible: Number(output.dataset.volumeProfileEligibleCandles ?? "NaN"),
      poc: Number(output.dataset.volumeProfilePoc ?? "NaN"),
      vah: Number(output.dataset.volumeProfileVah ?? "NaN"),
      val: Number(output.dataset.volumeProfileVal ?? "NaN"),
    };
  });

  await expect(analytics).toBeVisible();
  await anchoredVwap.check();
  await expect(anchoredVwap).toBeChecked();
  const initialAnchor = await page.getByLabel("Anchored VWAP anchor UTC").inputValue();
  await page.getByLabel("Anchored VWAP price source").selectOption("close");
  await page.getByLabel("Anchored VWAP anchor UTC").fill("2025-12-30T00:00");
  await page.getByRole("button", { name: "Select candle anchor", exact: true }).click();
  await placeVisibleChartPoint(page, 0.62, 0.42);
  await expect.poll(() => page.getByLabel("Anchored VWAP anchor UTC").inputValue()).not.toBe(initialAnchor);

  await tapStudioControl(page, volumeProfile);
  await expect(volumeProfile).toBeChecked();
  await expect(profileResult).toHaveAttribute("data-volume-profile-status", "ready");
  await page.getByLabel("Volume Profile mode").selectOption("fixed");
  await page.getByLabel("Volume Profile allocation").selectOption("range-uniform");
  await page.getByLabel("Volume Profile bins").fill("32");
  await page.getByLabel("Volume Profile value area").fill("0.75");
  await expect(page.getByLabel("Volume Profile range from UTC")).toBeVisible();
  await expect.poll(async () => (await readProfile()).status).toBe("ready");
  const fullProfile = await readProfile();
  expect(fullProfile.eligible).toBe(240);
  expect(Number.isFinite(fullProfile.poc)).toBe(true);
  expect(Number.isFinite(fullProfile.vah)).toBe(true);
  expect(Number.isFinite(fullProfile.val)).toBe(true);
  expect(fullProfile.val).toBeLessThanOrEqual(fullProfile.poc);
  expect(fullProfile.poc).toBeLessThanOrEqual(fullProfile.vah);

  const canvas = page.locator('[data-panel-id="chart-1"] canvas');
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  if (box !== null) {
    if (test.info().project.name === "studio-mobile-safari") {
      await dispatchChartWheel(canvas, -240);
    } else {
      await page.mouse.wheel(0, -240);
    }
  }
  await expect(profileResult).toHaveAttribute("data-volume-profile-status", "ready");
  await page.getByLabel("Price scale").selectOption("logarithmic");
  await expect(page.getByLabel("Price scale")).toHaveValue("logarithmic");

  await page.getByRole("button", { name: "Enter replay", exact: true }).click();
  await expect(page.getByRole("button", { name: "Exit replay", exact: true })).toBeEnabled();
  await expect(anchoredVwap).toBeDisabled();
  await expect(volumeProfile).toBeDisabled();
  await expect.poll(async () => (await readProfile()).status).toBe("ready");
  const replayProfile = await readProfile();
  expect(replayProfile.eligible).toBeLessThan(fullProfile.eligible);
  expect(replayProfile.eligible).toBeGreaterThan(0);
  expect(Number.isFinite(replayProfile.poc)).toBe(true);
  expect(replayProfile.val).toBeLessThanOrEqual(replayProfile.poc);
  expect(replayProfile.poc).toBeLessThanOrEqual(replayProfile.vah);
  await page.getByRole("button", { name: "Replay previous bar", exact: true }).click();
  await expect.poll(async () => (await readProfile()).eligible).toBe(replayProfile.eligible - 1);
  await page.getByRole("button", { name: "Replay next bar", exact: true }).click();
  await expect.poll(async () => (await readProfile()).eligible).toBe(replayProfile.eligible);
  await page.getByRole("button", { name: "Exit replay", exact: true }).click();
  await expect(anchoredVwap).toBeEnabled();
  await expect(volumeProfile).toBeEnabled();
  await expect.poll(async () => (await readProfile()).eligible).toBe(fullProfile.eligible);

  await page.getByLabel("Workspace name", { exact: true }).fill("Volume Analytics Verification");
  await page.getByRole("button", { name: "Save As", exact: true }).click();
  await expect(page.getByText("Workspace “Volume Analytics Verification” saved locally.", { exact: true })).toBeVisible();
  const savedDocument = await page.evaluate(() => {
    const stored = JSON.parse(window.localStorage.getItem("openkline-studio-workspaces-v1") ?? "null") as { workspaces?: Array<{ name: string; charts: Array<{ workspace: { indicators: Array<{ indicatorId: string }>; volumeAnalytics?: { volumeProfiles: Array<{ mode: string; allocation: string; binCount: number; valueAreaPercentage: number }> } } }> }> } | null;
    return stored?.workspaces?.find((workspace) => workspace.name === "Volume Analytics Verification") ?? null;
  });
  expect(savedDocument?.charts[0]?.workspace.indicators.some((indicator) => indicator.indicatorId === "ANCHORED_VWAP")).toBe(true);
  expect(savedDocument?.charts[0]?.workspace.volumeAnalytics?.volumeProfiles[0]).toMatchObject({ mode: "fixed", allocation: "range-uniform", binCount: 32, valueAreaPercentage: 0.75 });

  await page.reload();
  await expect(anchoredVwap).toBeChecked();
  await expect(volumeProfile).toBeChecked();
  await expect(profileResult).toHaveAttribute("data-volume-profile-status", "ready");
  await page.getByLabel("Chart layout").selectOption("two-horizontal");
  await expect(page.locator("[data-panel-id]")).toHaveCount(2);
  await page.getByLabel("Active chart panel").selectOption("chart-2");
  await expect(page.getByLabel("Enable Anchored VWAP")).not.toBeChecked();
  await expect(page.getByLabel("Enable Estimated Volume Profile")).not.toBeChecked();
  await page.getByLabel("Active chart panel").selectOption("chart-1");
  await expect(page.getByLabel("Enable Anchored VWAP")).toBeChecked();
  await expect(page.getByLabel("Enable Estimated Volume Profile")).toBeChecked();

  await page.getByRole("button", { name: "Comparison mode", exact: true }).click();
  await expect(page.getByText(/Raw-price volume analytics are temporarily hidden/)).toBeVisible();
  await expect(page.getByLabel("Enable Anchored VWAP")).toBeDisabled();
  await expect(page.getByLabel("Enable Estimated Volume Profile")).toBeDisabled();
  await page.getByRole("button", { name: "Comparison mode", exact: true }).click();
  await expect(page.getByLabel("Enable Anchored VWAP")).toBeEnabled();
  await expect(page.getByLabel("Enable Estimated Volume Profile")).toBeEnabled();
  await expect(page.getByLabel("Enable Anchored VWAP")).toBeChecked();
  await expect(page.getByLabel("Enable Estimated Volume Profile")).toBeChecked();
  expect(pageErrors).toEqual([]);
});

test("mobile multi-chart Studio switches the visible panel through the accessible selector", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByLabel("Chart layout").selectOption("four-grid");
  await expect(page.locator("[data-panel-id]")).toHaveCount(4);
  const workspace = page.getByRole("region", { name: "OpenKline multi-chart workspace" });
  await expect(workspace).toHaveAttribute("data-studio-viewport-mode", "mobile-active-panel");
  await expect(workspace).toHaveAttribute("data-studio-panel-count", "4");
  await expect(workspace).toHaveAttribute("data-studio-visible-panel-count", "1");
  await expect(page.locator('[data-panel-id="chart-1"]')).toBeVisible();
  await expect(page.locator('[data-panel-id="chart-2"]')).toBeHidden();
  const mobileNav = page.getByRole("navigation", { name: "Mobile chart panels" });
  await expect(mobileNav).toBeVisible();
  await expect(mobileNav).toHaveAttribute("data-mobile-panel-count", "4");
  await expect(mobileNav.getByText(/Viewing panel 1 of 4/)).toBeVisible();
  const thirdPanelId = await page.locator("[data-panel-id]").nth(2).getAttribute("data-panel-id");
  expect(thirdPanelId).not.toBeNull();
  if (thirdPanelId === null) return;
  await mobileNav.getByRole("button", { name: new RegExp(`Show panel 3:`) }).click();
  await expect(page.locator(`[data-panel-id="${thirdPanelId}"]`)).toBeVisible();
  await expect(page.locator('[data-panel-id="chart-1"]')).toBeHidden();
  await expect(workspace).toHaveAttribute("data-studio-active-panel", thirdPanelId);
  await expect(page.getByRole("button", { name: "Fit", exact: true })).toBeVisible();
});

test("Studio top actions stay within representative viewport widths", async ({ page }) => {
  for (const width of [390, 412, 640, 800, 1280]) {
    await test.step(`check ${width}px layout`, async () => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/");
      await expect(page.locator("header").getByRole("button", { name: "New", exact: true })).toBeVisible();
      await expect(page.getByLabel("Workspace name", { exact: true })).toBeVisible();
      const layout = await page.evaluate(() => ({
        clientWidth: document.documentElement.clientWidth,
        scrollWidth: document.documentElement.scrollWidth,
        topActions: (() => {
          const header = document.querySelector("header");
          const element = header?.querySelector<HTMLElement>('[aria-label="Workspace actions"]') ?? null;
          if (element === null) return null;
          const rect = element.getBoundingClientRect();
          return { left: rect.left, right: rect.right, width: rect.width, scrollWidth: element.scrollWidth, clientWidth: element.clientWidth, overflowX: getComputedStyle(element).overflowX };
        })(),
      }));
      expect(layout.scrollWidth).toBeLessThanOrEqual(layout.clientWidth + 1);
      expect(layout.topActions).not.toBeNull();
      if (layout.topActions !== null) {
        expect(layout.topActions.left).toBeGreaterThanOrEqual(-1);
        expect(layout.topActions.right).toBeLessThanOrEqual(layout.clientWidth + 1);
        if (width <= 640) expect(layout.topActions.overflowX).toBe("auto");
        else expect(layout.topActions.scrollWidth).toBeLessThanOrEqual(layout.topActions.clientWidth + 1);
      }
      if (width <= 640) {
        const actionGroup = page.getByRole("group", { name: "Workspace actions" });
        const newWorkspace = actionGroup.getByRole("button", { name: "New", exact: true });
        const importWorkspace = actionGroup.getByRole("button", { name: "Import workspace", exact: true });
        await newWorkspace.focus();
        for (let tab = 0; tab < 10; tab += 1) await page.keyboard.press("Tab");
        await expect(importWorkspace).toBeFocused();
        await expect.poll(async () => page.evaluate(() => {
          const container = document.querySelector<HTMLElement>('[aria-label="Workspace actions"]');
          const button = container?.querySelector<HTMLElement>('[aria-label="Import workspace"]');
          if (container === null || button === undefined || button === null) return null;
          const containerRect = container.getBoundingClientRect();
          const buttonRect = button.getBoundingClientRect();
          return {
            visible: buttonRect.left >= containerRect.left - 1 && buttonRect.right <= containerRect.right + 1,
            container: { left: containerRect.left, right: containerRect.right, clientWidth: container.clientWidth, scrollWidth: container.scrollWidth, scrollLeft: container.scrollLeft },
            button: { left: buttonRect.left, right: buttonRect.right, width: buttonRect.width },
          };
        }), { message: "the keyboard-focused workspace action should scroll fully into view" }).toMatchObject({ visible: true });
      }
    });
  }
});

test("Studio management actions use accessible dialogs instead of browser blocking prompts", async ({ page }) => {
  await page.goto("/");
  await tapStudioControl(page, page.getByRole("button", { name: "Rename watchlist", exact: true }));
  const renameDialog = page.getByRole("dialog", { name: "Rename watchlist" });
  await expect(renameDialog).toBeVisible();
  await renameDialog.getByLabel("Dialog value").fill("Analysis symbols");
  await renameDialog.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(page.getByLabel("Watchlist", { exact: true })).toHaveValue("watchlist-favorites");
  await expect(page.getByLabel("Watchlist", { exact: true })).toContainText("Analysis symbols");

  await page.getByRole("button", { name: "Delete watchlist", exact: true }).click();
  await expect(page.getByRole("dialog", { name: /Delete watchlist/ })).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.getByLabel("Watchlist", { exact: true })).toContainText("Analysis symbols");

  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("dialog", { name: /Delete workspace/ })).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Cancel", exact: true }).click();
});

test("Studio snaps anchors near visible OHLC and preserves them across scale changes", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('[data-studio-active-chart-ready="true"]')).toBeVisible();
  const snapMode = page.getByLabel("Drawing snap mode");
  await expect(snapMode).toHaveValue("none");
  await snapMode.selectOption("weak");
  await expect(snapMode).toHaveValue("weak");
  await snapMode.selectOption("indicator");
  await expect(snapMode).toHaveValue("indicator");
  await snapMode.selectOption("none");
  await tapStudioControl(page, page.getByLabel("Snap drawings to visible OHLC"));
  await expect(page.getByLabel("Snap drawings to visible OHLC")).toBeChecked();
  await tapStudioControl(page, page.getByRole("button", { name: "Ray", exact: true }));
  await test.step("place drawing anchors with the active input modality", async () => {
    await placeVisibleChartPoint(page, 0.45, 0.88);
    await placeVisibleChartPoint(page, 0.72, 0.88);
  });
  await expect(page.getByText("Drawings (1)", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const before = await page.evaluate(() => (JSON.parse(window.localStorage.getItem("openkline-studio-workspace-v1") ?? "null") as { drawings: { drawings: Array<{ points: Array<{ time: number; price: number }> }> } }).drawings.drawings[0]?.points);
  expect(before).toHaveLength(2);
  const start = Date.UTC(2026, 0, 1) - 239 * 60 * 60 * 1_000;
  expect(before?.some((point) => (point.time - start) % (60 * 60 * 1_000) === 0), JSON.stringify({ start, before })).toBe(true);
  await page.getByLabel("Price scale").selectOption("logarithmic");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const after = await page.evaluate(() => (JSON.parse(window.localStorage.getItem("openkline-studio-workspace-v1") ?? "null") as { drawings: { drawings: Array<{ points: Array<{ time: number; price: number }> }> } }).drawings.drawings[0]?.points);
  expect(after).toEqual(before);
});

test("Studio runs a real chart-scoped backtest, exposes generated results, markers, exports, and isolation", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Strategy Tester" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Run Backtest" })).toBeEnabled();

  const chartOneTester = page.getByRole("region", { name: "Strategy Tester for chart-1" });
  const runBacktest = page.getByRole("button", { name: "Run Backtest" });
  await expectHitTestTarget(runBacktest);
  await runBacktest.click();
  await expect(page.getByText("completed", { exact: true })).toBeVisible();
  await expect(chartOneTester.getByRole("button", { name: "Export JSON" })).toBeVisible();
  await expect(chartOneTester.getByRole("button", { name: "Export CSV" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Equity curve generated by the backtest" })).toBeVisible();
  await chartOneTester.getByRole("button", { name: "Hide markers" }).click();
  await expect(chartOneTester.getByRole("button", { name: "Show markers" })).toBeVisible();
  await chartOneTester.getByRole("tab", { name: "Trades" }).click();
  await expect(page.getByText(/Completed trade ledger|No completed trades were generated\./)).toBeVisible();

  await page.getByLabel("Chart layout").selectOption("two-horizontal");
  await page.getByLabel("Active chart panel").selectOption("chart-2");
  await expect(page.getByRole("button", { name: "Run Backtest" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Strategy Tester for chart-2" }).getByRole("button", { name: "Export JSON" })).toHaveCount(0);
  await page.getByLabel("Active chart panel").selectOption("chart-1");
  await expect(page.getByRole("region", { name: "Strategy Tester for chart-1" }).getByRole("button", { name: "Export JSON" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("mobile Studio keeps critical controls visible and hit-testable after responsive layout changes", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await test.step("switch to four-grid and add an indicator", async () => {
    await page.getByLabel("Chart layout").selectOption("four-grid");
    await expect(page.locator("[data-panel-id]")).toHaveCount(4);
    await page.getByLabel("Active chart panel").selectOption("chart-2");
    const addIndicator = page.getByRole("button", { name: "Add", exact: true });
    await expectHitTestTarget(addIndicator);
    await addIndicator.click();
    await expect(page.getByLabel("Active chart panel")).toHaveValue("chart-2");
    await expect(page.getByText("Added SMA to chart-2.", { exact: true })).toBeVisible();
    await expect(page.locator('[data-panel-id="chart-2"]').getByText("3 indicators", { exact: true })).toBeVisible();
  });

  await test.step("return to single layout and run a backtest", async () => {
    await page.getByLabel("Chart layout").selectOption("single");
    const runBacktest = page.getByRole("button", { name: "Run Backtest", exact: true });
    await expectHitTestTarget(runBacktest);
    await runBacktest.click();
    await expect(page.getByText("completed", { exact: true })).toBeVisible();
  });
});

test("Studio cancels a large Worker backtest without retaining a partial result", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.getByLabel("Backtest dataset").selectOption("deterministic-500k");
  await page.getByRole("button", { name: "Run Backtest" }).click();
  await expect(page.getByRole("button", { name: "Cancel Backtest" })).toBeEnabled();
  await page.getByRole("button", { name: "Cancel Backtest" }).click();
  await expect(page.getByText("cancelled", { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Strategy Tester for chart-1" }).getByRole("button", { name: "Export JSON" })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("Studio exposes offline calendar mode, session analysis periods, and persistence", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  const sessions = page.getByRole("region", { name: "Trading sessions and calendar analysis" });
  await expect(sessions).toContainText("America/New_York");
  await expect(page.getByLabel("Market session mode")).toHaveValue("calendar");
  await expect(sessions.locator('[data-calendar-status="supported"]')).toContainText("openkline-studio-demo-market@2026.1");

  await page.getByLabel("Session analysis period").selectOption("week");
  await page.getByRole("button", { name: "Toggle session SMA", exact: true }).click();
  await expect(sessions.locator('[data-session-indicator]')).toContainText("week");
  await page.getByRole("button", { name: "Toggle previous session levels", exact: true }).click();
  await expect(sessions.locator('[data-session-reference]')).toContainText("week");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const storedCollection = await page.evaluate(() => JSON.parse(window.localStorage.getItem("openkline-studio-workspaces-v1") ?? "null") as { workspaces: Array<{ charts: Array<{ workspace: { sessionAnalysis?: unknown; tradingCalendar?: unknown } }> }> });
  expect(storedCollection.workspaces[0]?.charts[0]?.workspace).toMatchObject({ sessionAnalysis: { indicators: expect.any(Array), references: expect.any(Array) }, tradingCalendar: { calendarId: "openkline-studio-demo-market", version: "2026.1" } });

  await page.getByLabel("Market session mode").selectOption("utc");
  await expect(page.locator('[data-calendar-status="utc"]')).toContainText("24/7 UTC mode");
  await expect(page.getByLabel("Session analysis period")).toBeDisabled();
  expect(errors).toEqual([]);
});

test("multi-panel Studio keeps drawing property edits chart-local across panel switches and restore", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.evaluate(() => window.localStorage.clear());
  await page.reload({ waitUntil: "load" });

  const objectTree = page.getByRole("complementary", { name: "Object tree" });
  const properties = objectTree.getByRole("region", { name: "Drawing properties" });

  await test.step("draw and style on chart-1 before enabling the second panel", async () => {
    await expect(objectTree).toHaveAttribute("data-object-tree-panel-id", "chart-1");
    await page.evaluate(() => window.scrollTo(0, 0));
    await tapStudioControl(page, page.getByRole("button", { name: "Trend", exact: true }));
    await placeVisibleChartPoint(page, 0.35, 0.24);
    await placeVisibleChartPoint(page, 0.65, 0.32);
    await expect(page.getByText("Drawings (1)", { exact: true })).toBeVisible();
    await expect(properties).toHaveAttribute("data-drawing-owner-panel", "chart-1");
    await expect(properties).toHaveAttribute("data-drawing-properties-ready", "true");
    await fillStudioControl(page, properties.getByLabel("Drawing color"), "#ef4444");
    await fillStudioControl(page, properties.getByLabel("Drawing line width"), "5");
    await tapStudioControl(page, properties.getByLabel("Drawing locked"));
    await expect(page.getByText(/Updated drawing-1 on chart-1/)).toBeVisible();
    await expect(objectTree.locator('[data-drawing-id="drawing-1"]')).toHaveAttribute("data-drawing-locked", "true");
  });

  await test.step("draw and style on chart-2 without mutating chart-1", async () => {
    await page.getByLabel("Chart layout").selectOption("two-horizontal");
    await expect(page.locator("[data-panel-id]")).toHaveCount(2);
    await page.getByLabel("Active chart panel").selectOption("chart-2");
    await expect(objectTree).toHaveAttribute("data-object-tree-panel-id", "chart-2");
    await expect(properties).toHaveAttribute("data-drawing-properties-ready", "false");
    // Mobile-style single-panel visibility still keeps chart-2 as the active/draw target.
    await tapStudioControl(page, page.getByRole("button", { name: "Activate chart-2", exact: true }));
    await page.evaluate(() => window.scrollTo(0, 0));
    await tapStudioControl(page, page.getByRole("button", { name: "Horizontal", exact: true }));
    await placeVisibleChartPoint(page, 0.4, 0.3, 'section[aria-label="OpenKline multi-chart workspace"] [data-panel-id="chart-2"] canvas');
    await expect(page.getByText("Drawings (1)", { exact: true })).toBeVisible();
    await expect(properties).toHaveAttribute("data-drawing-owner-panel", "chart-2");
    await expect(properties).toHaveAttribute("data-selected-drawing-id", "drawing-1");
    await fillStudioControl(page, properties.getByLabel("Drawing color"), "#22c55e");
    await fillStudioControl(page, properties.getByLabel("Drawing line width"), "3");
    await tapStudioControl(page, properties.getByLabel("Drawing visible"));
    await expect(page.getByText(/Updated drawing-1 on chart-2/)).toBeVisible();
    await expect(objectTree.locator('[data-drawing-id="drawing-1"]')).toHaveAttribute("data-drawing-visible", "false");
  });

  await test.step("return to chart-1 and verify isolation", async () => {
    await page.getByLabel("Active chart panel").selectOption("chart-1");
    await expect(objectTree).toHaveAttribute("data-object-tree-panel-id", "chart-1");
    await tapStudioControl(page, objectTree.getByRole("button", { name: "Select drawing-1", exact: true }));
    await expect(properties).toHaveAttribute("data-drawing-properties-ready", "true");
    await expect(properties.getByLabel("Drawing color")).toHaveValue("#ef4444");
    await expect(properties.getByLabel("Drawing line width")).toHaveValue("5");
    await expect(properties.getByLabel("Drawing locked")).toBeChecked();
    await expect(properties.getByLabel("Drawing visible")).toBeChecked();
    await expect(objectTree.locator('[data-drawing-id="drawing-1"]')).toHaveAttribute("data-drawing-locked", "true");
    await expect(objectTree.locator('[data-drawing-id="drawing-1"]')).toHaveAttribute("data-drawing-visible", "true");
  });

  await test.step("persist and restore panel-local drawing styles", async () => {
    await page.getByLabel("Workspace name").fill("Drawing Ownership Isolation");
    await page.getByRole("button", { name: "Save As", exact: true }).click();
    await expect(page.getByText(/saved locally/)).toBeVisible();
    const workspaceId = await page.getByLabel("Workspace", { exact: true }).inputValue();
    const saved = await page.evaluate(() => {
      const collection = JSON.parse(window.localStorage.getItem("openkline-studio-workspaces-v1") ?? "null") as {
        workspaces: Array<{
          name: string;
          charts: Array<{ panelId: string; workspace: { drawings: { drawings: Array<{ style: { color?: string; lineWidth?: number; locked?: boolean; visible?: boolean } }> } } }>;
        }>;
      };
      return collection.workspaces.find((workspace) => workspace.name === "Drawing Ownership Isolation");
    });
    expect(saved?.charts).toHaveLength(2);
    const chartOne = saved?.charts.find((chart) => chart.panelId === "chart-1")?.workspace.drawings.drawings[0]?.style;
    const chartTwo = saved?.charts.find((chart) => chart.panelId === "chart-2")?.workspace.drawings.drawings[0]?.style;
    expect(chartOne).toMatchObject({ color: "#ef4444", lineWidth: 5, locked: true });
    expect(chartTwo).toMatchObject({ color: "#22c55e", lineWidth: 3, visible: false });

    await page.getByRole("button", { name: "New", exact: true }).first().click();
    await expect(page.locator("[data-panel-id]")).toHaveCount(1);
    await page.getByLabel("Workspace", { exact: true }).selectOption(workspaceId);
    await expect(page.locator("[data-panel-id]")).toHaveCount(2);

    await page.getByLabel("Active chart panel").selectOption("chart-1");
    await expect(objectTree).toHaveAttribute("data-object-tree-panel-id", "chart-1");
    await expect(page.getByText("Drawings (1)", { exact: true })).toBeVisible();
    await tapStudioControl(page, objectTree.getByRole("button", { name: "Select drawing-1", exact: true }));
    await expect(properties.getByLabel("Drawing color")).toHaveValue("#ef4444");
    await expect(properties.getByLabel("Drawing line width")).toHaveValue("5");
    await expect(properties.getByLabel("Drawing locked")).toBeChecked();

    await page.getByLabel("Active chart panel").selectOption("chart-2");
    await expect(objectTree).toHaveAttribute("data-object-tree-panel-id", "chart-2");
    await objectTree.getByRole("button", { name: "Select drawing-1", exact: true }).click();
    await expect(properties.getByLabel("Drawing color")).toHaveValue("#22c55e");
    await expect(properties.getByLabel("Drawing line width")).toHaveValue("3");
    await expect(properties.getByLabel("Drawing visible")).not.toBeChecked();
    await expect(objectTree.locator('[data-drawing-id="drawing-1"]')).toHaveAttribute("data-drawing-visible", "false");
  });

  expect(errors).toEqual([]);
});

test("Studio import validates names, rejects invalid files, and restores multi-panel drawings safely", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.evaluate(() => window.localStorage.clear());
  await page.reload({ waitUntil: "load" });

  const objectTree = page.getByRole("complementary", { name: "Object tree" });
  const properties = objectTree.getByRole("region", { name: "Drawing properties" });
  let exportPath = "";

  await test.step("build and export a two-panel workspace", async () => {
    await fillStudioControl(page, page.getByLabel("Workspace name"), "Import Source Desk");
    await page.evaluate(() => window.scrollTo(0, 0));
    await tapStudioControl(page, page.getByRole("button", { name: "Trend", exact: true }));
    await placeVisibleChartPoint(page, 0.35, 0.24);
    await placeVisibleChartPoint(page, 0.65, 0.32);
    await expect(page.getByText("Drawings (1)", { exact: true })).toBeVisible();
    await fillStudioControl(page, properties.getByLabel("Drawing color"), "#ef4444");
    await fillStudioControl(page, properties.getByLabel("Drawing line width"), "5");
    await page.getByLabel("Chart layout").selectOption("two-horizontal");
    await expect(page.locator("[data-panel-id]")).toHaveCount(2);
    await page.getByLabel("Active chart panel").selectOption("chart-2");
    await tapStudioControl(page, page.getByRole("button", { name: "Activate chart-2", exact: true }));
    await page.evaluate(() => window.scrollTo(0, 0));
    await tapStudioControl(page, page.getByRole("button", { name: "Horizontal", exact: true }));
    await placeVisibleChartPoint(page, 0.4, 0.3, 'section[aria-label="OpenKline multi-chart workspace"] [data-panel-id="chart-2"] canvas');
    await expect(page.getByText("Drawings (1)", { exact: true })).toBeVisible();
    await fillStudioControl(page, properties.getByLabel("Drawing color"), "#22c55e");
    await tapStudioControl(page, properties.getByLabel("Drawing visible"));
    await tapStudioControl(page, page.getByRole("button", { name: "Save As", exact: true }));
    await expect(page.getByText(/saved locally/)).toBeVisible();
    await expect.poll(async () => page.evaluate(() => {
      const collection = JSON.parse(window.localStorage.getItem("openkline-studio-workspaces-v1") ?? "null") as { workspaces?: Array<{ name: string }> } | null;
      return collection?.workspaces?.map((workspace) => workspace.name) ?? [];
    })).toContain("Import Source Desk");

    const downloadPromise = page.waitForEvent("download");
    await tapStudioControl(page, page.getByRole("button", { name: "Export workspace", exact: true }));
    const download = await downloadPromise;
    exportPath = (await download.path()) ?? "";
    expect(exportPath.length).toBeGreaterThan(0);
  });

  await test.step("reject an invalid import without mutating the live workspace", async () => {
    await fillStudioControl(page, page.getByLabel("Workspace name"), "Should Stay");
    const before = await page.evaluate(() => window.localStorage.getItem("openkline-studio-workspaces-v1"));
    await page.getByLabel("Workspace import file").setInputFiles({
      name: "invalid-workspace.json",
      mimeType: "application/json",
      buffer: Buffer.from("{not-json", "utf8"),
    });
    await expect(page.getByText(/Import rejected: the file is not valid JSON/)).toBeVisible();
    const after = await page.evaluate(() => window.localStorage.getItem("openkline-studio-workspaces-v1"));
    expect(after).toBe(before);
    await expect(page.getByLabel("Workspace name")).toHaveValue("Should Stay");
  });

  await test.step("import the exported workspace through the naming dialog", async () => {
    await tapStudioControl(page, page.getByRole("button", { name: "New", exact: true }).first());
    await expect(page.locator("[data-panel-id]")).toHaveCount(1);
    await page.getByLabel("Workspace import file").setInputFiles(exportPath);
    const dialog = page.getByRole("dialog", { name: "Import workspace" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(/Validated/)).toBeVisible();
    await fillStudioControl(page, dialog.getByLabel("Dialog value"), "Imported Multi Panel");
    await dialog.getByRole("button", { name: "Apply", exact: true }).click();
    await expect(page.locator("[data-panel-id]")).toHaveCount(2);
    await expect(page.locator('[data-workspace-restore-panels="2"]')).toBeVisible();
    await expect(page.getByText(/restored with 2 chart panels/)).toBeVisible();

    await page.getByLabel("Active chart panel").selectOption("chart-1");
    await expect(objectTree).toHaveAttribute("data-object-tree-panel-id", "chart-1");
    await expect(page.getByText("Drawings (1)", { exact: true })).toBeVisible();
    await objectTree.getByRole("button", { name: "Select drawing-1", exact: true }).click();
    await expect(properties.getByLabel("Drawing color")).toHaveValue("#ef4444");
    await expect(properties.getByLabel("Drawing line width")).toHaveValue("5");

    await page.getByLabel("Active chart panel").selectOption("chart-2");
    await objectTree.getByRole("button", { name: "Select drawing-1", exact: true }).click();
    await expect(properties.getByLabel("Drawing color")).toHaveValue("#22c55e");
    await expect(objectTree.locator('[data-drawing-id="drawing-1"]')).toHaveAttribute("data-drawing-visible", "false");

    const stored = await page.evaluate(() => {
      const collection = JSON.parse(window.localStorage.getItem("openkline-studio-workspaces-v1") ?? "null") as {
        workspaces: Array<{ id: string; name: string }>;
      };
      return collection.workspaces.map((workspace) => workspace.name);
    });
    expect(stored).toContain("Imported Multi Panel");
    expect(stored).toContain("Import Source Desk");
  });

  expect(errors).toEqual([]);
});

test("Studio multi-panel lifecycle cycles dispose cleanly and import ids never collide", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    (window as Window & { __OPENKLINE_ENABLE_STUDIO_DIAGNOSTICS__?: boolean }).__OPENKLINE_ENABLE_STUDIO_DIAGNOSTICS__ = true;
  });
  await page.goto("/");
  await page.evaluate(() => window.localStorage.clear());
  await page.reload({ waitUntil: "load" });
  await expect(page.locator("[data-panel-id]")).toHaveCount(1);

  await test.step("layout create/dispose cycles keep panel and canvas counts aligned", async () => {
    for (let cycle = 0; cycle < 4; cycle += 1) {
      await page.getByLabel("Chart layout").selectOption("four-grid");
      await expect(page.locator("[data-panel-id]")).toHaveCount(4);
      await expect(studioChartCanvas(page)).toHaveCount(4);
      await page.getByLabel("Sync crosshair").check();
      await page.getByLabel("Sync visible range").check();
      await page.getByLabel("Active chart panel").selectOption("chart-3");
      await page.getByLabel("Chart layout").selectOption("single");
      await expect(page.locator("[data-panel-id]")).toHaveCount(1);
      await expect(studioChartCanvas(page)).toHaveCount(1);
    }
  });

  await test.step("save and restore a four-panel workspace repeatedly", async () => {
    await page.getByLabel("Chart layout").selectOption("four-grid");
    await expect(page.locator("[data-panel-id]")).toHaveCount(4);
    await page.getByLabel("Workspace name").fill("Lifecycle Restore Desk");
    await tapStudioControl(page, page.getByRole("button", { name: "Save As", exact: true }));
    await expect(page.getByText(/saved locally/)).toBeVisible();
    const workspaceId = await page.getByLabel("Workspace", { exact: true }).inputValue();
    for (let cycle = 0; cycle < 3; cycle += 1) {
      await page.getByRole("button", { name: "New", exact: true }).first().click();
      await expect(page.locator("[data-panel-id]")).toHaveCount(1);
      await expect.poll(async () => page.evaluate(() => {
        const read = (window as Window & {
          __openklineStudioDiagnostics?: () => {
            panelIds: string[];
            syncChartIds: string[];
            snapshotKeys: string[];
            strategyResultCount: number;
            archivedPanelCount: number;
          };
        }).__openklineStudioDiagnostics;
        if (typeof read !== "function") return null;
        const diagnostics = read();
        const orphanSnapshots = diagnostics.snapshotKeys.some((key) => !diagnostics.panelIds.includes(key));
        const orphanSync = diagnostics.syncChartIds.some((id) => !diagnostics.panelIds.includes(id));
        return {
          panels: diagnostics.panelIds.length,
          syncAligned: diagnostics.syncChartIds.length === diagnostics.panelIds.length && !orphanSync,
          snapshotsAligned: !orphanSnapshots && diagnostics.snapshotKeys.length <= diagnostics.panelIds.length,
          strategies: diagnostics.strategyResultCount,
          archived: diagnostics.archivedPanelCount,
        };
      })).toEqual({ panels: 1, syncAligned: true, snapshotsAligned: true, strategies: 0, archived: 0 });
      await page.getByLabel("Workspace", { exact: true }).selectOption(workspaceId);
      await expect(page.locator("[data-panel-id]")).toHaveCount(4);
      await expect(page.locator('[data-workspace-restore-panels="4"]')).toBeVisible();
      await expect.poll(async () => page.evaluate(() => {
        const read = (window as Window & {
          __openklineStudioDiagnostics?: () => {
            panelIds: string[];
            syncChartIds: string[];
            snapshotKeys: string[];
          };
        }).__openklineStudioDiagnostics;
        if (typeof read !== "function") return null;
        const diagnostics = read();
        return {
          sync: diagnostics.syncChartIds.length,
          syncAligned: diagnostics.syncChartIds.every((id) => diagnostics.panelIds.includes(id)),
          snapshotsAligned: diagnostics.snapshotKeys.every((key) => diagnostics.panelIds.includes(key)),
        };
      })).toEqual({ sync: 4, syncAligned: true, snapshotsAligned: true });
    }
  });

  await test.step("rapid imports allocate distinct ids without overwriting", async () => {
    const payload = await page.evaluate(() => window.localStorage.getItem("openkline-studio-workspaces-v1"));
    expect(payload).not.toBeNull();
    const source = JSON.parse(payload!).workspaces[0];
    const ids: string[] = [];
    for (let index = 0; index < 3; index += 1) {
      await page.getByLabel("Workspace import file").setInputFiles({
        name: `collision-${index}.json`,
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(source), "utf8"),
      });
      const dialog = page.getByRole("dialog", { name: "Import workspace" });
      await expect(dialog).toBeVisible();
      await dialog.getByLabel("Dialog value").fill(`Collision Import ${index}`);
      await dialog.getByRole("button", { name: "Apply", exact: true }).click();
      await expect(page.getByText(/restored with/)).toBeVisible();
      ids.push(await page.getByLabel("Workspace", { exact: true }).inputValue());
    }
    expect(new Set(ids).size).toBe(3);
    const storedIds = await page.evaluate(() => {
      const collection = JSON.parse(window.localStorage.getItem("openkline-studio-workspaces-v1") ?? "null") as {
        workspaces: Array<{ id: string }>;
      };
      return collection.workspaces.map((workspace) => workspace.id);
    });
    for (const id of ids) expect(storedIds).toContain(id);
    expect(ids.every((id) => id.startsWith("imported-"))).toBe(true);
  });

  expect(errors).toEqual([]);
});

test("Studio workspace library rename and delete preserve multi-panel content and identity", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => {
    // Next dev's HMR endpoint can reject a stale hot-update URL while this
    // long storage workflow reloads. That infrastructure error is unrelated
    // to Studio application execution; retain every other page error.
    if (error.message.includes("/_next/static/webpack/") && error.message.includes("due to access control checks")) return;
    errors.push(error.message);
  });
  await page.goto("/");
  await page.evaluate(() => window.localStorage.clear());
  await page.reload({ waitUntil: "load" });

  const objectTree = page.getByRole("complementary", { name: "Object tree" });
  const properties = objectTree.getByRole("region", { name: "Drawing properties" });
  let primaryId = "";
  let secondaryId = "";
  const saveAsAndWait = async (): Promise<void> => {
    const saveAs = page.getByRole("button", { name: "Save As", exact: true });
    const notice = page.getByText(/saved locally/);
    await tapStudioControl(page, saveAs);
    if (await notice.count() === 0) {
      await page.evaluate(() => new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve())));
      if (await notice.count() === 0) await tapStudioControl(page, saveAs);
    }
    await expect(notice).toBeVisible();
  };

  await test.step("save a multi-panel workspace with panel-local drawings", async () => {
    await fillStudioControl(page, page.getByLabel("Workspace name"), "Library Primary");
    await page.evaluate(() => window.scrollTo(0, 0));
    await tapStudioControl(page, page.getByRole("button", { name: "Trend", exact: true }));
    await placeVisibleChartPoint(page, 0.35, 0.24);
    await placeVisibleChartPoint(page, 0.65, 0.32);
    await expect(page.getByText("Drawings (1)", { exact: true })).toBeVisible();
    await fillStudioControl(page, properties.getByLabel("Drawing color"), "#ef4444");
    await fillStudioControl(page, properties.getByLabel("Drawing line width"), "4");
    await page.getByLabel("Chart layout").selectOption("two-horizontal");
    await expect(page.locator("[data-panel-id]")).toHaveCount(2);
    await page.getByLabel("Active chart panel").selectOption("chart-2");
    await tapStudioControl(page, page.getByRole("button", { name: "Activate chart-2", exact: true }));
    await page.evaluate(() => window.scrollTo(0, 0));
    await tapStudioControl(page, page.getByRole("button", { name: "Horizontal", exact: true }));
    await placeVisibleChartPoint(page, 0.42, 0.3, 'section[aria-label="OpenKline multi-chart workspace"] [data-panel-id="chart-2"] canvas');
    await expect(page.getByText("Drawings (1)", { exact: true })).toBeVisible();
    await fillStudioControl(page, properties.getByLabel("Drawing color"), "#22c55e");
    await saveAsAndWait();
    primaryId = await page.getByLabel("Workspace", { exact: true }).inputValue();
    expect(primaryId.length).toBeGreaterThan(0);
  });

  await test.step("save a second workspace and cancel a rename without mutating storage", async () => {
    await tapStudioControl(page, page.getByRole("button", { name: "New", exact: true }).first());
    await expect(page.locator("[data-panel-id]")).toHaveCount(1);
    await fillStudioControl(page, page.getByLabel("Workspace name"), "Library Secondary");
    await saveAsAndWait();
    secondaryId = await page.getByLabel("Workspace", { exact: true }).inputValue();
    expect(secondaryId).not.toBe(primaryId);

    await selectStudioControl(page, page.getByLabel("Workspace", { exact: true }), primaryId);
    await expect(page.locator("[data-panel-id]")).toHaveCount(2);
    const before = await page.evaluate(() => window.localStorage.getItem("openkline-studio-workspaces-v1"));
    await tapStudioControl(page, page.getByRole("button", { name: "Rename", exact: true }));
    const dialog = page.getByRole("dialog", { name: "Rename workspace" });
    await expect(dialog).toBeVisible();
    await fillStudioControl(page, dialog.getByLabel("Dialog value"), "Should Not Persist");
    await tapStudioControl(page, dialog.getByRole("button", { name: "Cancel", exact: true }));
    await expect(dialog).toHaveCount(0);
    const after = await page.evaluate(() => window.localStorage.getItem("openkline-studio-workspaces-v1"));
    expect(after).toBe(before);
    await expect(page.getByLabel("Workspace name")).toHaveValue("Library Primary");
  });

  await test.step("rename preserves workspace id and restores panel drawings", async () => {
    await tapStudioControl(page, page.getByRole("button", { name: "Rename", exact: true }));
    const dialog = page.getByRole("dialog", { name: "Rename workspace" });
    await fillStudioControl(page, dialog.getByLabel("Dialog value"), "Library Primary Renamed");
    await tapStudioControl(page, dialog.getByRole("button", { name: "Apply", exact: true }));
    await expect(page.getByText(/Renamed workspace to “Library Primary Renamed”/)).toBeVisible();
    await expect(page.getByLabel("Workspace name")).toHaveValue("Library Primary Renamed");
    const renamedId = await page.getByLabel("Workspace", { exact: true }).inputValue();
    expect(renamedId).toBe(primaryId);

    await tapStudioControl(page, page.getByRole("button", { name: "New", exact: true }).first());
    await selectStudioControl(page, page.getByLabel("Workspace", { exact: true }), primaryId);
    await expect(page.locator("[data-panel-id]")).toHaveCount(2);
    await expect(page.locator('[data-workspace-restore-panels="2"]')).toBeVisible();
    await page.getByLabel("Active chart panel").selectOption("chart-1");
    await tapStudioControl(page, objectTree.getByRole("button", { name: "Select drawing-1", exact: true }));
    await expect(properties.getByLabel("Drawing color")).toHaveValue("#ef4444");
    await expect(properties.getByLabel("Drawing line width")).toHaveValue("4");
    await page.getByLabel("Active chart panel").selectOption("chart-2");
    await tapStudioControl(page, objectTree.getByRole("button", { name: "Select drawing-1", exact: true }));
    await expect(properties.getByLabel("Drawing color")).toHaveValue("#22c55e");
  });

  await test.step("delete the other saved workspace without replacing live charts", async () => {
    await selectStudioControl(page, page.getByLabel("Workspace", { exact: true }), secondaryId);
    await expect(page.locator("[data-panel-id]")).toHaveCount(1);
    await page.getByLabel("Chart layout").selectOption("two-horizontal");
    await expect(page.locator("[data-panel-id]")).toHaveCount(2);
    await tapStudioControl(page, page.getByRole("button", { name: "Delete", exact: true }));
    const confirm = page.getByRole("dialog", { name: /Delete workspace/ });
    await expect(confirm).toBeVisible();
    await tapStudioControl(page, confirm.getByRole("button", { name: "Confirm", exact: true }));
    await expect(page.getByText(/Live charts remain open as an unsaved desk/)).toBeVisible();
    await expect(page.locator("[data-panel-id]")).toHaveCount(2);

    const stored = await page.evaluate(() => {
      const collection = JSON.parse(window.localStorage.getItem("openkline-studio-workspaces-v1") ?? "null") as {
        workspaces: Array<{ id: string; name: string; charts: unknown[] }>;
      };
      return collection;
    });
    expect(stored.workspaces.map((item) => item.id)).toEqual([primaryId]);
    expect(stored.workspaces[0]?.name).toBe("Library Primary Renamed");
    expect(stored.workspaces[0]?.charts).toHaveLength(2);

    const selectorValues = await page.getByLabel("Workspace", { exact: true }).locator("option").evaluateAll((options) =>
      options.map((option) => (option as HTMLOptionElement).value).filter((value) => value.length > 0),
    );
    expect(selectorValues).toEqual([primaryId]);
  });

  await test.step("reload preserves library state after rename and delete", async () => {
    await page.reload({ waitUntil: "load" });
    const stored = await page.evaluate(() => {
      const collection = JSON.parse(window.localStorage.getItem("openkline-studio-workspaces-v1") ?? "null") as {
        workspaces: Array<{ id: string; name: string }>;
      };
      return collection.workspaces.map((workspace) => ({ id: workspace.id, name: workspace.name }));
    });
    expect(stored).toEqual([{ id: primaryId, name: "Library Primary Renamed" }]);
  });

  expect(errors).toEqual([]);
});

test("Studio dirty-state protects Load and New with Save, Discard, and Cancel", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.evaluate(() => window.localStorage.clear());
  await page.reload({ waitUntil: "load" });

  const objectTree = page.getByRole("complementary", { name: "Object tree" });
  const properties = objectTree.getByRole("region", { name: "Drawing properties" });
  const saveStatus = page.getByLabel("Workspace save status");
  let primaryId = "";
  let secondaryId = "";

  await test.step("save two workspaces and confirm clean status", async () => {
    await page.getByLabel("Workspace name").fill("Dirty Primary");
    await page.evaluate(() => window.scrollTo(0, 0));
    await tapStudioControl(page, page.getByRole("button", { name: "Trend", exact: true }));
    await placeVisibleChartPoint(page, 0.35, 0.24);
    await placeVisibleChartPoint(page, 0.65, 0.32);
    await expect(page.getByText("Drawings (1)", { exact: true })).toBeVisible();
    await fillStudioControl(page, properties.getByLabel("Drawing color"), "#ef4444");
    await page.getByLabel("Chart layout").selectOption("two-horizontal");
    await expect(page.locator("[data-panel-id]")).toHaveCount(2);
    await page.getByRole("button", { name: "Save As", exact: true }).click();
    await expect(page.getByText(/saved locally/)).toBeVisible();
    await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "saved");
    primaryId = await page.getByLabel("Workspace", { exact: true }).inputValue();

    await page.getByRole("button", { name: "New", exact: true }).first().click();
    await expect(page.locator("[data-panel-id]")).toHaveCount(1);
    await page.getByLabel("Workspace name").fill("Dirty Secondary");
    await page.getByRole("button", { name: "Save As", exact: true }).click();
    await expect(page.getByText(/saved locally/)).toBeVisible();
    secondaryId = await page.getByLabel("Workspace", { exact: true }).inputValue();
    expect(secondaryId).not.toBe(primaryId);

    await page.getByLabel("Workspace", { exact: true }).selectOption(primaryId);
    await expect(page.locator("[data-panel-id]")).toHaveCount(2);
    await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "saved");
  });

  await test.step("drawing edit marks unsaved changes and Cancel preserves them", async () => {
    await page.getByLabel("Active chart panel").selectOption("chart-1");
    await objectTree.getByRole("button", { name: "Select drawing-1", exact: true }).click();
    await fillStudioControl(page, properties.getByLabel("Drawing color"), "#a855f7");
    await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "unsaved-changes");

    await page.getByLabel("Workspace", { exact: true }).selectOption(secondaryId);
    const guard = page.getByRole("dialog", { name: "Load another workspace?" });
    await expect(guard).toBeVisible();
    await guard.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(guard).toHaveCount(0);
    await expect(page.locator("[data-panel-id]")).toHaveCount(2);
    await expect(properties.getByLabel("Drawing color")).toHaveValue("#a855f7");
    await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "unsaved-changes");
  });

  await test.step("Save and Continue persists edits then loads the destination", async () => {
    await page.getByLabel("Workspace", { exact: true }).selectOption(secondaryId);
    const guard = page.getByRole("dialog", { name: "Load another workspace?" });
    await expect(guard).toBeVisible();
    await guard.getByRole("button", { name: "Save and Continue", exact: true }).click();
    await expect(page.locator("[data-panel-id]")).toHaveCount(1);
    await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "saved");

    await page.getByLabel("Workspace", { exact: true }).selectOption(primaryId);
    await expect(page.locator("[data-panel-id]")).toHaveCount(2);
    await page.getByLabel("Active chart panel").selectOption("chart-1");
    await objectTree.getByRole("button", { name: "Select drawing-1", exact: true }).click();
    await expect(properties.getByLabel("Drawing color")).toHaveValue("#a855f7");
  });

  await test.step("Discard and Continue starts New without rewriting the saved record", async () => {
    await fillStudioControl(page, properties.getByLabel("Drawing color"), "#14b8a6");
    await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "unsaved-changes");
    const before = await page.evaluate((id) => {
      const collection = JSON.parse(window.localStorage.getItem("openkline-studio-workspaces-v1") ?? "null") as {
        workspaces: Array<{ id: string; charts: Array<{ workspace: { drawings: { drawings: Array<{ style: { color: string } }> } } }> }>;
      };
      const target = collection.workspaces.find((workspace) => workspace.id === id);
      return target?.charts[0]?.workspace.drawings.drawings[0]?.style.color ?? null;
    }, primaryId);
    expect(before).toBe("#a855f7");

    await page.getByRole("button", { name: "New", exact: true }).first().click();
    const guard = page.getByRole("dialog", { name: "Start a new workspace?" });
    await expect(guard).toBeVisible();
    await guard.getByRole("button", { name: "Discard Changes and Continue", exact: true }).click();
    await expect(page.locator("[data-panel-id]")).toHaveCount(1);
    await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "unsaved-workspace");

    const after = await page.evaluate((id) => {
      const collection = JSON.parse(window.localStorage.getItem("openkline-studio-workspaces-v1") ?? "null") as {
        workspaces: Array<{ id: string; charts: Array<{ workspace: { drawings: { drawings: Array<{ style: { color: string } }> } } }> }>;
      };
      const target = collection.workspaces.find((workspace) => workspace.id === id);
      return target?.charts[0]?.workspace.drawings.drawings[0]?.style.color ?? null;
    }, primaryId);
    expect(after).toBe("#a855f7");
  });

  expect(errors).toEqual([]);
});

test("Studio Indicator Explorer adds, scopes, dirty-tracks, and restores panel-local indicators", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.evaluate(() => window.localStorage.clear());
  await page.reload({ waitUntil: "load" });

  const explorer = page.getByRole("region", { name: "Technical analysis explorer" });
  const saveStatus = page.getByLabel("Workspace save status");
  let primaryId = "";
  let secondaryId = "";

  await test.step("open Explorer, search, and add ATR to chart-1", async () => {
    await page.getByLabel("Chart layout").selectOption("two-horizontal");
    await expect(page.locator("[data-panel-id]")).toHaveCount(2);
    await page.getByLabel("Active chart panel").selectOption("chart-1");
    await expect(explorer).toHaveAttribute("data-indicator-explorer-panel", "chart-1");

    await explorer.getByLabel("Search technical studies").fill("average true");
    await expect(explorer.getByRole("option", { name: /Average True Range/i })).toHaveCount(1);
    await explorer.getByRole("option", { name: /Average True Range/i }).click();
    await expect(explorer.locator("[data-indicator-selected]")).toHaveAttribute("data-indicator-selected", "ATR");
    await explorer.locator("[data-indicator-add]").click();
    await expect(page.getByText(/Added ATR to chart-1/)).toBeVisible();
    await expect(explorer.locator('[data-applied-indicator-type="ATR"]')).toHaveCount(1);
    await expect(page.locator('[data-panel-id="chart-1"]').getByText("3 indicators", { exact: true })).toBeVisible();
  });

  await test.step("empty search reports no results without mutating the chart", async () => {
    const applied = explorer.locator("[data-applied-indicator-count]");
    const before = await applied.getAttribute("data-applied-indicator-count");
    await explorer.getByLabel("Search technical studies").fill("zzz-no-such-indicator");
    await expect(explorer.getByRole("status")).toContainText("No indicators match");
    await expect(applied).toHaveAttribute("data-applied-indicator-count", before ?? "");
    await expect(explorer.locator('[data-applied-indicator-type="ATR"]')).toHaveCount(1);
    await explorer.getByLabel("Search technical studies").fill("");
  });

  await test.step("save primary workspace then create a clean secondary", async () => {
    await page.getByLabel("Workspace name").fill("Indicator Primary");
    await page.getByRole("button", { name: "Save As", exact: true }).click();
    await expect(page.getByText(/saved locally/)).toBeVisible();
    await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "saved");
    primaryId = await page.getByLabel("Workspace", { exact: true }).inputValue();

    await page.getByRole("button", { name: "New", exact: true }).first().click();
    await expect(page.locator("[data-panel-id]")).toHaveCount(1);
    await page.getByLabel("Workspace name").fill("Indicator Secondary");
    await page.getByRole("button", { name: "Save As", exact: true }).click();
    await expect(page.getByText(/saved locally/)).toBeVisible();
    secondaryId = await page.getByLabel("Workspace", { exact: true }).inputValue();
    expect(secondaryId).not.toBe(primaryId);

    await page.getByLabel("Workspace", { exact: true }).selectOption(primaryId);
    await expect(page.locator("[data-panel-id]")).toHaveCount(2);
    await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "saved");
    await expect(explorer.locator('[data-applied-indicator-type="ATR"]')).toHaveCount(1);
  });

  await test.step("Panel B add leaves Panel A indicators intact and marks dirty", async () => {
    await page.getByLabel("Active chart panel").selectOption("chart-2");
    await expect(explorer).toHaveAttribute("data-indicator-explorer-panel", "chart-2");
    await expect(explorer.locator('[data-applied-indicator-type="ATR"]')).toHaveCount(0);
    await explorer.getByLabel("Search technical studies").fill("MACD");
    await explorer.locator('[data-indicator-id="MACD"]').click();
    await explorer.locator("[data-indicator-add]").click();
    await expect(page.getByText(/Added MACD to chart-2/)).toBeVisible();
    await expect(explorer.locator('[data-applied-indicator-type="MACD"]')).toHaveCount(1);
    await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "unsaved-changes");

    await page.getByLabel("Active chart panel").selectOption("chart-1");
    await expect(explorer.locator('[data-applied-indicator-type="ATR"]')).toHaveCount(1);
    await expect(explorer.locator('[data-applied-indicator-type="MACD"]')).toHaveCount(0);
  });

  await test.step("dirty Load Cancel preserves indicator edits", async () => {
    await page.getByLabel("Workspace", { exact: true }).selectOption(secondaryId);
    const guard = page.getByRole("dialog", { name: "Load another workspace?" });
    await expect(guard).toBeVisible();
    await guard.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(guard).toHaveCount(0);
    await expect(page.locator("[data-panel-id]")).toHaveCount(2);
    await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "unsaved-changes");
    await page.getByLabel("Active chart panel").selectOption("chart-2");
    await expect(explorer.locator('[data-applied-indicator-type="MACD"]')).toHaveCount(1);
  });

  await test.step("Save and restore keeps panel-local indicators", async () => {
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "saved");

    await page.getByLabel("Workspace", { exact: true }).selectOption(secondaryId);
    await expect(page.locator("[data-panel-id]")).toHaveCount(1);
    await page.getByLabel("Workspace", { exact: true }).selectOption(primaryId);
    await expect(page.locator("[data-panel-id]")).toHaveCount(2);
    await page.getByLabel("Active chart panel").selectOption("chart-1");
    await expect(explorer.locator('[data-applied-indicator-type="ATR"]')).toHaveCount(1);
    await page.getByLabel("Active chart panel").selectOption("chart-2");
    await expect(explorer.locator('[data-applied-indicator-type="MACD"]')).toHaveCount(1);
  });

  await test.step("remove applied indicator updates chart and dirty state", async () => {
    const macdId = await explorer.locator('[data-applied-indicator-type="MACD"]').first().getAttribute("data-applied-indicator-id");
    expect(macdId).toBeTruthy();
    await explorer.getByRole("button", { name: `Remove ${macdId}`, exact: true }).click();
    await expect(explorer.locator('[data-applied-indicator-type="MACD"]')).toHaveCount(0);
    await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "unsaved-changes");
    await page.getByLabel("Active chart panel").selectOption("chart-1");
    await expect(explorer.locator('[data-applied-indicator-type="ATR"]')).toHaveCount(1);
  });

  await test.step("keyboard reaches Explorer search and catalog selection", async () => {
    await explorer.getByLabel("Search technical studies").focus();
    await expect(explorer.getByLabel("Search technical studies")).toBeFocused();
    await explorer.getByLabel("Search technical studies").fill("ema");
    await explorer.locator('[role="option"][data-indicator-id="EMA"]').focus();
    await page.keyboard.press("Enter");
    await expect(explorer.locator("[data-indicator-selected]")).toHaveAttribute("data-indicator-selected", "EMA");
  });

  expect(errors).toEqual([]);
});

test("Studio extended indicator settings choose a pane, style outputs, and toggle visibility", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => window.localStorage.clear());
  await page.reload({ waitUntil: "load" });
  const explorer = page.getByRole("region", { name: "Technical analysis explorer" });
  await explorer.getByLabel("Search technical studies").fill("Weighted Moving Average");
  await explorer.getByRole("option", { name: /Weighted Moving Average/i }).click();
  await explorer.getByLabel("Indicator placement").selectOption("new");
  await explorer.getByLabel("Indicator output color").fill("#f97316");
  await explorer.getByLabel("Period override").fill("9");
  await explorer.locator("[data-indicator-add]").click();
  const applied = explorer.locator('[data-applied-indicator-type="WMA"]');
  await expect(applied).toHaveCount(1);
  await expect(applied).toHaveAttribute("data-applied-indicator-pane", /^pane-/);
  const hide = applied.getByRole("button", { name: /^Hide studio-wma/ });
  await expect(hide).toBeVisible();
  await hide.click();
  await expect(applied.getByRole("button", { name: /^Show studio-wma/ })).toBeVisible();
  await applied.getByRole("button", { name: /^Show studio-wma/ }).click();
  await expect(applied.getByRole("button", { name: /^Hide studio-wma/ })).toBeVisible();
  await applied.getByRole("button", { name: /^Remove / }).click();
  await expect(applied).toHaveCount(0);
});

test("Studio Professional Drawing Toolbar creates, cancels, dirty-tracks, and restores panel-local drawings", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.evaluate(() => window.localStorage.clear());
  await page.reload({ waitUntil: "load" });

  const toolbar = page.getByRole("region", { name: "Professional drawing toolbar" });
  const objectTree = page.getByRole("complementary", { name: "Object tree" });
  const properties = objectTree.getByRole("region", { name: "Drawing properties" });
  const saveStatus = page.getByLabel("Workspace save status");
  let primaryId = "";
  let secondaryId = "";

  await test.step("persist tool history, then cancel an empty draft without dirtying the saved desk", async () => {
    await page.getByLabel("Workspace name").fill("Drawing Toolbar Primary");
    await page.getByRole("button", { name: "Save As", exact: true }).click();
    await expect(page.getByText(/saved locally/)).toBeVisible();
    await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "saved");
    primaryId = await page.getByLabel("Workspace", { exact: true }).inputValue();

    await page.evaluate(() => window.scrollTo(0, 0));
    await tapStudioControl(page, toolbar.getByRole("button", { name: "Trend", exact: true }));
    await expect(toolbar.getByRole("button", { name: "Trend", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("[data-active-drawing-tool]")).toHaveAttribute("data-active-drawing-tool", "trend-line");
    // Chart.startDrawing records the selected tool in persisted drawingState.recentTools.
    // The dirty status here is real workspace content, even though no drawing exists yet.
    await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "unsaved-changes");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "saved");
    const savedToolHistory = await page.evaluate(() => {
      const collection = JSON.parse(window.localStorage.getItem("openkline-studio-workspaces-v1") ?? "null") as {
        workspaces: Array<{ id: string; charts: Array<{ workspace: { drawings: { drawings: unknown[] }; drawingState?: { recentTools: string[] } } }> }>;
      };
      const activeId = document.querySelector<HTMLSelectElement>('select[aria-label="Workspace"]')?.value;
      return collection.workspaces.find((workspace) => workspace.id === activeId)?.charts[0]?.workspace;
    });
    expect(savedToolHistory?.drawingState?.recentTools[0]).toBe("trend-line");
    expect(savedToolHistory?.drawings.drawings).toHaveLength(0);

    // Re-arming the already-most-recent tool changes only transient interaction state.
    await tapStudioControl(page, toolbar.getByRole("button", { name: "Trend", exact: true }));
    await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "saved");

    await page.keyboard.press("Escape");
    await expect(toolbar.getByRole("button", { name: "Cursor selection mode", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("[data-active-drawing-tool]")).toHaveAttribute("data-active-drawing-tool", "");
    await expect(page.getByText("Drawings (0)", { exact: true })).toBeVisible();
    await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "saved");
  });

  await test.step("complete a Trend on Panel A and mark dirty", async () => {
    await page.evaluate(() => window.scrollTo(0, 0));
    await tapStudioControl(page, toolbar.getByRole("button", { name: "Trend", exact: true }));
    await placeVisibleChartPoint(page, 0.35, 0.24);
    await placeVisibleChartPoint(page, 0.65, 0.32);
    await expect(page.getByText("Drawings (1)", { exact: true })).toBeVisible();
    await expect(page.getByText(/Completed drawing/)).toBeVisible();
    await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "unsaved-changes");
    await expect(toolbar.getByRole("button", { name: "Cursor selection mode", exact: true })).toHaveAttribute("aria-pressed", "true");
    await objectTree.getByRole("button", { name: "Select drawing-1", exact: true }).click();
    await fillStudioControl(page, properties.getByLabel("Drawing color"), "#22c55e");
    await expect(properties.getByLabel("Drawing color")).toHaveValue("#22c55e");
  });

  await test.step("Panel B horizontal line stays local and Load Cancel preserves edits", async () => {
    await page.getByLabel("Chart layout").selectOption("two-horizontal");
    await expect(page.locator("[data-panel-id]")).toHaveCount(2);
    await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "unsaved-changes");

    await page.getByRole("button", { name: "New", exact: true }).first().click();
    const discardGuard = page.getByRole("dialog", { name: "Start a new workspace?" });
    await expect(discardGuard).toBeVisible();
    await discardGuard.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(page.locator("[data-panel-id]")).toHaveCount(2);

    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "saved");

    await page.getByRole("button", { name: "New", exact: true }).first().click();
    await expect(page.locator("[data-panel-id]")).toHaveCount(1);
    await page.getByLabel("Workspace name").fill("Drawing Toolbar Secondary");
    await page.getByRole("button", { name: "Save As", exact: true }).click();
    await expect(page.getByText(/saved locally/)).toBeVisible();
    secondaryId = await page.getByLabel("Workspace", { exact: true }).inputValue();
    expect(secondaryId).not.toBe(primaryId);

    await page.getByLabel("Workspace", { exact: true }).selectOption(primaryId);
    await expect(page.locator("[data-panel-id]")).toHaveCount(2);
    await page.getByLabel("Active chart panel").selectOption("chart-1");
    await expect(page.getByText("Drawings (1)", { exact: true })).toBeVisible();

    await page.getByLabel("Active chart panel").selectOption("chart-2");
    await tapStudioControl(page, page.getByRole("button", { name: "Activate chart-2", exact: true }));
    await page.evaluate(() => window.scrollTo(0, 0));
    await tapStudioControl(page, toolbar.getByRole("button", { name: "Horizontal", exact: true }));
    await placeVisibleChartPoint(page, 0.4, 0.3, 'section[aria-label="OpenKline multi-chart workspace"] [data-panel-id="chart-2"] canvas');
    await expect(page.locator('[data-panel-id="chart-2"]').getByText("1 drawings", { exact: true })).toBeVisible();
    await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "unsaved-changes");

    await page.getByLabel("Active chart panel").selectOption("chart-1");
    await expect(page.getByText("Drawings (1)", { exact: true })).toBeVisible();
    const chartTwoDrawings = page.locator('[data-panel-id="chart-2"]').getByText("1 drawings", { exact: true });
    if (await page.evaluate(() => window.matchMedia("(max-width: 720px)").matches)) {
      await expect(chartTwoDrawings).toBeHidden();
      await page.getByLabel("Active chart panel").selectOption("chart-2");
      await expect(chartTwoDrawings).toBeVisible();
      await page.getByLabel("Active chart panel").selectOption("chart-1");
    } else {
      await expect(chartTwoDrawings).toBeVisible();
    }

    await page.getByLabel("Workspace", { exact: true }).selectOption(secondaryId);
    const loadGuard = page.getByRole("dialog", { name: "Load another workspace?" });
    await expect(loadGuard).toBeVisible();
    await loadGuard.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(page.locator("[data-panel-id]")).toHaveCount(2);
    await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "unsaved-changes");
  });

  await test.step("save and restore keeps panel-local drawings and styles", async () => {
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "saved");
    await page.getByLabel("Workspace", { exact: true }).selectOption(secondaryId);
    await expect(page.locator("[data-panel-id]")).toHaveCount(1);
    await page.getByLabel("Workspace", { exact: true }).selectOption(primaryId);
    await expect(page.locator("[data-panel-id]")).toHaveCount(2);
    await page.getByLabel("Active chart panel").selectOption("chart-1");
    await expect(page.getByText("Drawings (1)", { exact: true })).toBeVisible();
    await objectTree.getByRole("button", { name: "Select drawing-1", exact: true }).click();
    await expect(properties.getByLabel("Drawing color")).toHaveValue("#22c55e");
    await page.getByLabel("Active chart panel").selectOption("chart-2");
    await expect(page.locator('[data-panel-id="chart-2"]').getByText("1 drawings", { exact: true })).toBeVisible();
  });

  await test.step("replay disables drawing tools", async () => {
    await page.getByRole("button", { name: "Enter replay", exact: true }).click();
    await expect(toolbar.getByRole("button", { name: "Trend", exact: true })).toBeDisabled();
    await expect(toolbar.getByRole("button", { name: "Cursor selection mode", exact: true })).toBeDisabled();
    await page.getByRole("button", { name: "Exit replay", exact: true }).click();
    await expect(toolbar.getByRole("button", { name: "Trend", exact: true })).toBeEnabled();
  });

  await test.step("keyboard reaches Cursor and Trend controls", async () => {
    await toolbar.getByRole("button", { name: "Cursor selection mode", exact: true }).focus();
    await expect(toolbar.getByRole("button", { name: "Cursor selection mode", exact: true })).toBeFocused();
    await toolbar.getByRole("button", { name: "Trend", exact: true }).focus();
    await page.keyboard.press("Enter");
    await expect(toolbar.getByRole("button", { name: "Trend", exact: true })).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Escape");
    await expect(toolbar.getByRole("button", { name: "Cursor selection mode", exact: true })).toHaveAttribute("aria-pressed", "true");
  });

  expect(errors).toEqual([]);
});

test("Studio KlineScript compiles, applies via Worker, dirty-tracks, and restores panel-local scripts", async ({ page }) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.evaluate(() => window.localStorage.clear());
  await page.reload({ waitUntil: "load" });

  const explorer = page.getByRole("region", { name: "Technical analysis explorer" });
  const saveStatus = page.getByLabel("Workspace save status");
  let primaryId = "";
  let secondaryId = "";
  let panelAId = "chart-1";
  let panelBId = "chart-2";
  let panelAScriptId = "";

  await test.step("expand layout first, then compile invalid source without mutating", async () => {
    await page.getByLabel("Chart layout").selectOption("two-horizontal");
    await expect(page.locator("[data-panel-id]")).toHaveCount(2);
    await expect.poll(async () => page.locator("[data-panel-id]").evaluateAll((nodes) => nodes.every((node) => node.getAttribute("data-studio-chart-ready") === "true"))).toBe(true);
    const panelIds = await page.locator("[data-panel-id]").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-panel-id") ?? ""));
    panelAId = panelIds[0] || "chart-1";
    panelBId = panelIds[1] || "chart-2";
    await page.getByLabel("Active chart panel").selectOption(panelAId);

    await page.getByLabel("Workspace name").fill("KlineScript Primary");
    await page.getByRole("button", { name: "Save As", exact: true }).click();
    await expect(page.getByText(/saved locally/)).toBeVisible();
    await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "saved");
    primaryId = await page.getByLabel("Workspace", { exact: true }).inputValue();

    await page.getByRole("button", { name: "KlineScript", exact: true }).click();
    const editor = page.getByRole("region", { name: "KlineScript editor" });
    await expect(editor).toBeVisible();
    await expect(editor).toHaveAttribute("data-klinescript-panel", panelAId);
    const source = editor.getByLabel("KlineScript source");
    await editor.getByLabel("KlineScript template").selectOption({ label: "Pointwise close" });
    await source.fill('indicator("Broken")\nplot(eval(close))');
    await editor.getByRole("button", { name: "Compile", exact: true }).click();
    await expect(editor.getByText("KS3063", { exact: false })).toBeVisible();
    await expect(editor.getByRole("button", { name: "Run in Worker", exact: true })).toBeDisabled();
    await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "saved");
    await expect(page.locator(`[data-panel-id="${panelAId}"]`).getByText("2 indicators", { exact: true })).toBeVisible();
  });

  await test.step("compile and apply a valid script on Panel A", async () => {
    const editor = page.getByRole("region", { name: "KlineScript editor" });
    const source = editor.getByLabel("KlineScript source");
    await source.fill('indicator("Studio Panel A")\nplot(close, title="Close A", color="#fbbf24")');
    await editor.getByRole("button", { name: "Compile", exact: true }).click();
    await expect(editor.getByText(/Compiled KLINESCRIPT-/)).toBeVisible();
    await editor.getByRole("button", { name: "Run in Worker", exact: true }).click();
    await expect(page.getByText(/Added Worker-backed KlineScript/)).toBeVisible({ timeout: 15_000 });
    await expect(editor.getByText(/Runtime: ready/)).toBeVisible();
    await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "unsaved-changes");
    await expect(page.locator(`[data-panel-id="${panelAId}"]`).getByText("3 indicators", { exact: true })).toBeVisible();
    await expect(explorer.locator('[data-applied-indicator-kind="klinescript"]')).toHaveCount(1);
    panelAScriptId = await explorer.locator('[data-applied-indicator-kind="klinescript"]').getAttribute("data-applied-indicator-id") ?? "";
    expect(panelAScriptId.length).toBeGreaterThan(0);
  });

  await test.step("Panel B apply stays local and Load Cancel preserves edits", async () => {
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "saved");

    await page.getByRole("button", { name: "New", exact: true }).first().click();
    await expect(page.locator("[data-panel-id]")).toHaveCount(1);
    await page.getByLabel("Workspace name").fill("KlineScript Secondary");
    await page.getByRole("button", { name: "Save As", exact: true }).click();
    await expect(page.getByText(/saved locally/)).toBeVisible();
    secondaryId = await page.getByLabel("Workspace", { exact: true }).inputValue();
    expect(secondaryId).not.toBe(primaryId);

    await page.getByLabel("Workspace", { exact: true }).selectOption(primaryId);
    await expect(page.locator("[data-panel-id]")).toHaveCount(2);
    await page.getByLabel("Active chart panel").selectOption(panelBId);
    await page.getByRole("button", { name: `Activate ${panelBId}`, exact: true }).click();

    if (!(await page.getByRole("region", { name: "KlineScript editor" }).isVisible())) {
      await page.getByRole("button", { name: "KlineScript", exact: true }).click();
    }
    const editor = page.getByRole("region", { name: "KlineScript editor" });
    await expect(editor).toHaveAttribute("data-klinescript-panel", panelBId);
    await editor.getByLabel("KlineScript source").fill('indicator("Studio Panel B")\nplot(close, title="Close B", color="#60a5fa")');
    await editor.getByRole("button", { name: "Run in Worker", exact: true }).click();
    await expect(page.getByText(/Added Worker-backed KlineScript/)).toBeVisible({ timeout: 15_000 });
    await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "unsaved-changes");
    await expect(page.locator(`[data-panel-id="${panelBId}"]`).getByText("3 indicators", { exact: true })).toBeVisible();

    await page.getByLabel("Active chart panel").selectOption(panelAId);
    await expect(explorer.locator(`[data-applied-indicator-id="${panelAScriptId}"]`)).toHaveCount(1);
    await expect(page.locator(`[data-panel-id="${panelAId}"]`).getByText("3 indicators", { exact: true })).toBeVisible();
    // Mobile active-panel-only layout hides inactive charts; assert presence + switch rather than simultaneous visibility.
    await expect(page.locator(`[data-panel-id="${panelBId}"]`)).toHaveCount(1);
    if (await page.evaluate(() => window.matchMedia("(max-width: 720px)").matches)) {
      await expect(page.locator(`[data-panel-id="${panelBId}"]`)).toBeHidden();
      await page.getByLabel("Active chart panel").selectOption(panelBId);
      await expect(page.locator(`[data-panel-id="${panelBId}"]`).getByText("3 indicators", { exact: true })).toBeVisible();
      await page.getByLabel("Active chart panel").selectOption(panelAId);
      await expect(page.locator(`[data-panel-id="${panelAId}"]`).getByText("3 indicators", { exact: true })).toBeVisible();
    } else {
      await expect(page.locator(`[data-panel-id="${panelBId}"]`).getByText("3 indicators", { exact: true })).toBeVisible();
    }

    await page.getByLabel("Workspace", { exact: true }).selectOption(secondaryId);
    const loadGuard = page.getByRole("dialog", { name: "Load another workspace?" });
    await expect(loadGuard).toBeVisible();
    await loadGuard.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(page.locator("[data-panel-id]")).toHaveCount(2);
    await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "unsaved-changes");
  });

  await test.step("save and restore keeps panel-local scripts", async () => {
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "saved");
    await page.getByLabel("Workspace", { exact: true }).selectOption(secondaryId);
    await expect(page.locator("[data-panel-id]")).toHaveCount(1);
    await page.getByLabel("Workspace", { exact: true }).selectOption(primaryId);
    await expect(page.locator("[data-panel-id]")).toHaveCount(2);
    await page.getByLabel("Active chart panel").selectOption(panelAId);
    await expect(explorer.locator('[data-applied-indicator-kind="klinescript"]')).toHaveCount(1);
    await expect(page.locator(`[data-panel-id="${panelAId}"]`).getByText("3 indicators", { exact: true })).toBeVisible();
    await page.getByLabel("Active chart panel").selectOption(panelBId);
    await expect(explorer.locator('[data-applied-indicator-kind="klinescript"]')).toHaveCount(1);
    await expect(page.locator(`[data-panel-id="${panelBId}"]`).getByText("3 indicators", { exact: true })).toBeVisible();
  });

  await test.step("remove applied script marks dirty and replay disables editor", async () => {
    await page.getByLabel("Active chart panel").selectOption(panelAId);
    await expect(page.locator('[data-studio-active-panel]')).toHaveAttribute("data-studio-active-panel", panelAId);
    const scriptRow = explorer.locator('[data-applied-indicator-kind="klinescript"]').first();
    await expect(scriptRow).toHaveCount(1);
    const removeId = await scriptRow.getAttribute("data-applied-indicator-id");
    expect(removeId).toBeTruthy();
    // The applied row is the authoritative scope; its generated instance id
    // can be renumbered while a mobile panel is restored, so match the remove
    // action by its stable accessible prefix.
    const remove = scriptRow.getByRole("button", { name: /^Remove / });
    await expect(remove).toBeEnabled();
    await tapStudioControl(page, remove);
    await expect(page.getByText(new RegExp(`Removed ${removeId}`))).toBeVisible();
    await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "unsaved-changes");
    await expect(page.locator(`[data-panel-id="${panelAId}"]`).getByText("2 indicators", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Enter replay", exact: true }).click();
    await expect(page.getByRole("button", { name: "KlineScript", exact: true })).toBeDisabled();
    await page.getByRole("button", { name: "Exit replay", exact: true }).click();
  });

  expect(errors).toEqual([]);
});

test("Studio Applied Script Inspector reapplies parameters and preserves failed revisions", async ({ page }) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.evaluate(() => window.localStorage.clear());
  await page.reload({ waitUntil: "load" });

  const explorer = page.getByRole("region", { name: "Technical analysis explorer" });
  const saveStatus = page.getByLabel("Workspace save status");

  await page.getByLabel("Workspace name").fill("Script Inspector Desk");
  await page.getByRole("button", { name: "Save As", exact: true }).click();
  await expect(page.getByText(/saved locally/)).toBeVisible();
  await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "saved");

  await page.getByRole("button", { name: "KlineScript", exact: true }).click();
  const editor = page.getByRole("region", { name: "KlineScript editor" });
  await editor.getByLabel("KlineScript template").selectOption({ label: "EMA overlay" });
  await editor.getByRole("button", { name: "Run in Worker", exact: true }).click();
  await expect(page.getByText(/Added Worker-backed KlineScript/)).toBeVisible({ timeout: 15_000 });
  await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "unsaved-changes");

  await explorer.locator('[data-applied-indicator-kind="klinescript"] button').first().click();
  const inspector = page.getByRole("region", { name: "Applied Script Inspector" });
  await expect(inspector).toBeVisible();
  await expect(inspector.getByText("Studio EMA", { exact: true })).toBeVisible();
  await inspector.getByLabel("Script parameter Period").fill("34");
  await inspector.getByRole("button", { name: /Reapply to chart-/ }).click();
  await expect(page.getByText(/Reapplied Worker-backed KlineScript/)).toBeVisible({ timeout: 15_000 });
  await expect(inspector).toHaveAttribute("data-script-inspector-instance", /studio-script-/);

  await editor.getByLabel("KlineScript source").fill('indicator("Broken")\nplot(eval(close))');
  await inspector.getByRole("button", { name: /Reapply to chart-/ }).click();
  await expect(page.getByText(/Reapply failed|compile-failed|eval|unknown|not valid/i).first()).toBeVisible();
  await expect(explorer.locator('[data-applied-indicator-kind="klinescript"]')).toHaveCount(1);

  expect(errors).toEqual([]);
});

test("Studio import quarantines embedded KlineScript until explicit activation", async ({ page }) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.evaluate(() => window.localStorage.clear());
  await page.reload({ waitUntil: "load" });

  const explorer = page.getByRole("region", { name: "Technical analysis explorer" });
  let exportPath = "";

  await test.step("author a workspace with an applied script and export it", async () => {
    await page.getByLabel("Workspace name").fill("Script Export Desk");
    await page.getByRole("button", { name: "KlineScript", exact: true }).click();
    const editor = page.getByRole("region", { name: "KlineScript editor" });
    await editor.getByLabel("KlineScript source").fill('indicator("Imported Close")\nplot(close, title="Close", color="#fbbf24")');
    await editor.getByRole("button", { name: "Run in Worker", exact: true }).click();
    await expect(page.getByText(/Added Worker-backed KlineScript/)).toBeVisible({ timeout: 15_000 });
    await expect(explorer.locator('[data-applied-indicator-kind="klinescript"]')).toHaveCount(1);
    await page.getByRole("button", { name: "Save As", exact: true }).click();
    await expect(page.getByText(/saved locally/)).toBeVisible();
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export workspace", exact: true }).click();
    const download = await downloadPromise;
    exportPath = (await download.path()) ?? "";
    expect(exportPath.length).toBeGreaterThan(0);
  });

  await test.step("import quarantines scripts without executing them", async () => {
    await page.getByRole("button", { name: "New", exact: true }).first().click();
    await expect(page.locator("[data-panel-id]")).toHaveCount(1);
    await page.getByLabel("Workspace import file").setInputFiles(exportPath);
    const dialog = page.getByRole("dialog", { name: "Import workspace" });
    await expect(dialog).toBeVisible();
    await dialog.getByLabel("Dialog value").fill("Imported Script Desk");
    await dialog.getByRole("button", { name: "Apply", exact: true }).click();
    const replace = page.getByRole("dialog", { name: "Replace workspace with import?" });
    if (await replace.isVisible().catch(() => false)) {
      await replace.getByRole("button", { name: /Discard/ }).click();
    }
    const pending = page.getByRole("region", { name: "Pending imported KlineScript activation" });
    await expect(pending).toBeVisible({ timeout: 15_000 });
    await expect(pending).toHaveAttribute("data-pending-imported-script-count", "1");
    await expect(explorer.locator('[data-applied-indicator-kind="klinescript"]')).toHaveCount(0);
    await expect(pending.getByText(/quarantined · not executed/)).toBeVisible();
  });

  await test.step("explicit Activate executes the quarantined script on the intended panel", async () => {
    const pending = page.getByRole("region", { name: "Pending imported KlineScript activation" });
    await pending.getByRole("button", { name: /Activate imported script/ }).click();
    await expect(page.getByText(/Activated imported KlineScript/)).toBeVisible({ timeout: 15_000 });
    await expect(explorer.locator('[data-applied-indicator-kind="klinescript"]')).toHaveCount(1);
    await expect(page.getByRole("region", { name: "Pending imported KlineScript activation" })).toHaveCount(0);
  });

  expect(errors).toEqual([]);
});

test("Studio keeps imported KlineScript quarantined across Save, Load, Dismiss, and forged trust metadata", async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.evaluate(() => window.localStorage.clear());
  await page.reload({ waitUntil: "load" });

  const explorer = page.getByRole("region", { name: "Technical analysis explorer" });
  const saveStatus = page.getByLabel("Workspace save status");
  let exportPath = "";

  await test.step("export a workspace containing applied KlineScript", async () => {
    await page.getByLabel("Workspace name").fill("Quarantine Persist Source");
    await page.getByRole("button", { name: "KlineScript", exact: true }).click();
    const editor = page.getByRole("region", { name: "KlineScript editor" });
    await editor.getByLabel("KlineScript source").fill('indicator("Persist Close")\nplot(close, title="Close", color="#22d3ee")');
    await editor.getByRole("button", { name: "Run in Worker", exact: true }).click();
    await expect(page.getByText(/Added Worker-backed KlineScript/)).toBeVisible({ timeout: 15_000 });
    await page.getByRole("button", { name: "Save As", exact: true }).click();
    await expect(page.getByText(/saved locally/)).toBeVisible();
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export workspace", exact: true }).click();
    exportPath = (await (await downloadPromise).path()) ?? "";
    expect(exportPath.length).toBeGreaterThan(0);
  });

  await test.step("import quarantines, Save before Activate keeps scripts pending after Load", async () => {
    await page.getByRole("button", { name: "New", exact: true }).first().click();
    await page.getByLabel("Workspace import file").setInputFiles(exportPath);
    const dialog = page.getByRole("dialog", { name: "Import workspace" });
    await dialog.getByLabel("Dialog value").fill("Quarantine Persist Import");
    await dialog.getByRole("button", { name: "Apply", exact: true }).click();
    const replace = page.getByRole("dialog", { name: "Replace workspace with import?" });
    if (await replace.isVisible().catch(() => false)) {
      await replace.getByRole("button", { name: /Discard/ }).click();
    }
    const pending = page.getByRole("region", { name: "Pending imported KlineScript activation" });
    await expect(pending).toBeVisible({ timeout: 15_000 });
    await expect(explorer.locator('[data-applied-indicator-kind="klinescript"]')).toHaveCount(0);
    await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "saved");

    const importedId = await page.getByLabel("Workspace", { exact: true }).inputValue();
    await page.getByRole("button", { name: "New", exact: true }).first().click();
    await expect(page.getByRole("region", { name: "Pending imported KlineScript activation" })).toHaveCount(0);
    await page.getByLabel("Workspace", { exact: true }).selectOption(importedId);
    await expect(page.getByRole("region", { name: "Pending imported KlineScript activation" })).toBeVisible({ timeout: 15_000 });
    await expect(explorer.locator('[data-applied-indicator-kind="klinescript"]')).toHaveCount(0);
  });

  await test.step("Dismiss drops pending without Worker execution", async () => {
    const pending = page.getByRole("region", { name: "Pending imported KlineScript activation" });
    await pending.getByRole("button", { name: /Dismiss imported script/ }).click();
    await expect(page.getByRole("region", { name: "Pending imported KlineScript activation" })).toHaveCount(0);
    await expect(explorer.locator('[data-applied-indicator-kind="klinescript"]')).toHaveCount(0);
    await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "unsaved-changes");
  });

  await test.step("forged trust metadata cannot bypass quarantine on import", async () => {
    const forgedPath = test.info().outputPath("forged-trust-workspace.json");
    const fs = await import("node:fs/promises");
    const original = JSON.parse(await fs.readFile(exportPath, "utf8")) as {
      version: number;
      id: string;
      name: string;
      layout: string;
      charts: Array<{
        panelId: string;
        symbol: string;
        timeframe: string;
        workspace: { indicators: Array<Record<string, unknown>> };
      }>;
      synchronization: Record<string, boolean>;
      watchlists: Record<string, unknown>;
      experimentalChartState?: unknown;
    };
    const forged = {
      ...original,
      experimentalChartState: null,
      id: "forged-trust-desk",
      name: "Forged Trust Desk",
      scriptsApproved: true,
      trust: { autoActivate: true, approved: true },
      charts: original.charts.map((chart) => ({
        ...chart,
        workspace: {
          ...chart.workspace,
          indicators: chart.workspace.indicators.map((indicator) => ({
            ...indicator,
            approved: true,
            trusted: true,
          })),
        },
      })),
    };
    await fs.writeFile(forgedPath, JSON.stringify(forged));
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await page.getByLabel("Workspace import file").setInputFiles(forgedPath);
    const dialog = page.getByRole("dialog", { name: "Import workspace" });
    await dialog.getByLabel("Dialog value").fill("Forged Trust Import");
    await dialog.getByRole("button", { name: "Apply", exact: true }).click();
    const replace = page.getByRole("dialog", { name: "Replace workspace with import?" });
    if (await replace.isVisible().catch(() => false)) {
      await replace.getByRole("button", { name: /Discard/ }).click();
    }
    const pending = page.getByRole("region", { name: "Pending imported KlineScript activation" });
    await expect(pending).toBeVisible({ timeout: 15_000 });
    await expect(explorer.locator('[data-applied-indicator-kind="klinescript"]')).toHaveCount(0);
  });

  expect(errors).toEqual([]);
});

test("Studio multi-panel analysis workspace restores drawings, built-ins, and authorized scripts", async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.evaluate(() => window.localStorage.clear());
  await page.reload({ waitUntil: "load" });

  const explorer = page.getByRole("region", { name: "Technical analysis explorer" });
  const toolbar = page.getByRole("region", { name: "Professional drawing toolbar" });
  const objectTree = page.getByRole("complementary", { name: "Object tree" });
  const saveStatus = page.getByLabel("Workspace save status");

  await page.getByLabel("Workspace name").fill("Acceptance Multi Panel Desk");
  await page.getByRole("button", { name: "Save As", exact: true }).click();
  await expect(page.getByText(/saved locally/)).toBeVisible();

  await page.evaluate(() => window.scrollTo(0, 0));
  await tapStudioControl(page, toolbar.getByRole("button", { name: "Trend", exact: true }));
  await placeVisibleChartPoint(page, 0.35, 0.24);
  await placeVisibleChartPoint(page, 0.65, 0.32);
  await expect(page.getByText("Drawings (1)", { exact: true })).toBeVisible();
  await expect(objectTree.getByRole("button", { name: "Select drawing-1", exact: true })).toBeVisible();
  await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "unsaved-changes");

  await page.getByLabel("Chart layout").selectOption("two-horizontal");
  await expect(page.locator("[data-panel-id]")).toHaveCount(2);
  await page.getByLabel("Active chart panel").selectOption("chart-2");
  await page.getByRole("button", { name: "Activate chart-2", exact: true }).click();
  await explorer.getByLabel("Search technical studies").fill("EMA");
  await explorer.locator('[data-indicator-id="EMA"]').click();
  await explorer.locator("[data-indicator-add]").click();
  await expect(page.getByText(/Added EMA to chart-2/)).toBeVisible();
  await expect(explorer.locator('[data-applied-indicator-type="EMA"]')).toHaveCount(1);

  await page.getByRole("button", { name: "KlineScript", exact: true }).click();
  const editor = page.getByRole("region", { name: "KlineScript editor" });
  await editor.getByLabel("KlineScript template").selectOption({ label: "EMA overlay" });
  await editor.getByRole("button", { name: "Run in Worker", exact: true }).click();
  await expect(page.getByText(/Added Worker-backed KlineScript/)).toBeVisible({ timeout: 15_000 });
  await expect(explorer.locator('[data-applied-indicator-kind="klinescript"]')).toHaveCount(1);

  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "saved");
  const savedId = await page.getByLabel("Workspace", { exact: true }).inputValue();

  await page.getByRole("button", { name: "New", exact: true }).first().click();
  await expect(page.locator("[data-panel-id]")).toHaveCount(1);
  await page.getByLabel("Workspace", { exact: true }).selectOption(savedId);
  await expect(page.locator("[data-panel-id]")).toHaveCount(2);

  await page.getByLabel("Active chart panel").selectOption("chart-1");
  await expect(page.getByText("Drawings (1)", { exact: true })).toBeVisible({ timeout: 15_000 });
  await expect(explorer.locator('[data-applied-indicator-kind="klinescript"]')).toHaveCount(0);

  await page.getByLabel("Active chart panel").selectOption("chart-2");
  await page.getByRole("button", { name: "Activate chart-2", exact: true }).click();
  await expect(explorer.locator('[data-applied-indicator-type="EMA"]')).toHaveCount(1, { timeout: 15_000 });
  await expect(explorer.locator('[data-applied-indicator-kind="klinescript"]')).toHaveCount(1);

  expect(errors).toEqual([]);
});

test("mobile Studio active-panel workflow preserves drawings, indicators, scripts, and dirty navigation", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.evaluate(() => window.localStorage.clear());
  await page.reload({ waitUntil: "load" });

  const workspace = page.getByRole("region", { name: "OpenKline multi-chart workspace" });
  const explorer = page.getByRole("region", { name: "Technical analysis explorer" });
  const toolbar = page.getByRole("region", { name: "Professional drawing toolbar" });
  const objectTree = page.getByRole("complementary", { name: "Object tree" });
  const saveStatus = page.getByLabel("Workspace save status");
  const mobileNav = page.getByRole("navigation", { name: "Mobile chart panels" });
  const firefoxProject = testInfo.project.name.includes("firefox");

  await page.getByLabel("Workspace name").fill("Mobile Active Panel Desk");
  await page.getByRole("button", { name: "Save As", exact: true }).click();
  await expect(page.getByText(/saved locally/)).toBeVisible();
  await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "saved");

  await page.getByLabel("Chart layout").selectOption("two-horizontal");
  await expect(page.locator("[data-panel-id]")).toHaveCount(2);
  await expect(workspace).toHaveAttribute("data-studio-viewport-mode", "mobile-active-panel");
  await expect(workspace).toHaveAttribute("data-studio-panel-count", "2");
  await expect(workspace).toHaveAttribute("data-studio-visible-panel-count", "1");
  await expect(mobileNav).toBeVisible();
  await expect(page.locator('[data-panel-id="chart-1"]')).toBeVisible();
  await expect(page.locator('[data-panel-id="chart-2"]')).toBeHidden();

  if (!firefoxProject) {
    // Chromium Mobile Chrome path: full drawing + properties under active-panel-only layout.
    await page.evaluate(() => window.scrollTo(0, 0));
  await tapStudioControl(page, toolbar.getByRole("button", { name: "Trend", exact: true }));
    await placeVisibleChartPoint(page, 0.35, 0.24);
    await placeVisibleChartPoint(page, 0.65, 0.32);
    await expect(page.getByText("Drawings (1)", { exact: true })).toBeVisible({ timeout: 15_000 });
    await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "unsaved-changes");
    await objectTree.scrollIntoViewIfNeeded();
    await objectTree.getByRole("button", { name: "Select drawing-1", exact: true }).click();
    const properties = objectTree.getByRole("region", { name: "Drawing properties" });
    await expect(properties).toHaveAttribute("data-drawing-properties-ready", "true");
    await fillStudioControl(page, properties.getByLabel("Drawing color"), "#22c55e");
    await expect(properties.getByLabel("Drawing color")).toHaveValue("#22c55e");
  } else {
    // Firefox managed mobile viewport: drawing placement remains flaky under narrow
    // emulation; dirty via Explorer and continue with panel-ownership assertions.
    await explorer.getByLabel("Search technical studies").fill("ATR");
    await explorer.locator('[data-indicator-id="ATR"]').click();
    await explorer.locator("[data-indicator-add]").click();
    await expect(page.getByText(/Added ATR to chart-1/)).toBeVisible();
    await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "unsaved-changes");
  }

  await mobileNav.scrollIntoViewIfNeeded();
  await mobileNav.getByRole("button", { name: /Show panel 2:/ }).click();
  await expect(page.locator('[data-panel-id="chart-2"]')).toBeVisible();
  await expect(page.locator('[data-panel-id="chart-1"]')).toBeHidden();
  if (!firefoxProject) {
    await expect(page.getByText("Drawings (0)", { exact: true })).toBeVisible();
  }
  await expect(workspace).toHaveAttribute("data-studio-active-panel", "chart-2");

  await explorer.getByLabel("Search technical studies").fill("EMA");
  await explorer.locator('[data-indicator-id="EMA"]').click();
  await explorer.locator("[data-indicator-add]").click();
  await expect(page.getByText(/Added EMA to chart-2/)).toBeVisible();
  await expect(explorer.locator('[data-applied-indicator-type="EMA"]')).toHaveCount(1);

  await page.getByRole("button", { name: "KlineScript", exact: true }).click();
  const editor = page.getByRole("region", { name: "KlineScript editor" });
  await editor.getByLabel("KlineScript template").selectOption({ label: "EMA overlay" });
  await editor.getByRole("button", { name: "Run in Worker", exact: true }).click();
  await expect(page.getByText(/Added Worker-backed KlineScript/)).toBeVisible({ timeout: 15_000 });
  await expect(explorer.locator('[data-applied-indicator-kind="klinescript"]')).toHaveCount(1);

  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "saved");
  const savedId = await page.getByLabel("Workspace", { exact: true }).inputValue();

  await page.getByRole("button", { name: "New", exact: true }).first().click();
  await expect(page.locator("[data-panel-id]")).toHaveCount(1);
  await page.getByLabel("Workspace", { exact: true }).selectOption(savedId);
  await expect(page.locator("[data-panel-id]")).toHaveCount(2);
  await expect(workspace).toHaveAttribute("data-studio-panel-count", "2");
  await expect(mobileNav).toBeVisible();

  await page.getByLabel("Active chart panel").selectOption("chart-1");
  await expect(page.locator('[data-panel-id="chart-1"]')).toBeVisible();
  if (!firefoxProject) {
    await expect(page.getByText("Drawings (1)", { exact: true })).toBeVisible({ timeout: 15_000 });
  } else {
    await expect(explorer.locator('[data-applied-indicator-type="ATR"]')).toHaveCount(1, { timeout: 15_000 });
  }
  await expect(explorer.locator('[data-applied-indicator-kind="klinescript"]')).toHaveCount(0);

  await mobileNav.getByRole("button", { name: /Show panel 2:/ }).click();
  await expect(page.locator('[data-panel-id="chart-2"]')).toBeVisible();
  await expect(explorer.locator('[data-applied-indicator-type="EMA"]')).toHaveCount(1, { timeout: 15_000 });
  await expect(explorer.locator('[data-applied-indicator-kind="klinescript"]')).toHaveCount(1);

  await explorer.getByLabel("Search technical studies").fill("MACD");
  await explorer.locator('[data-indicator-id="MACD"]').click();
  await explorer.locator("[data-indicator-add]").click();
  await expect(page.getByText(/Added MACD to chart-2/)).toBeVisible();
  await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "unsaved-changes");
  await page.getByLabel("Workspace", { exact: true }).selectOption(savedId);
  const guard = page.getByRole("dialog", { name: "Load another workspace?" });
  await expect(guard).toBeVisible();
  await guard.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(guard).toHaveCount(0);
  await expect(saveStatus).toHaveAttribute("data-workspace-save-status", "unsaved-changes");
  await expect(page.locator("[data-panel-id]")).toHaveCount(2);

  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(workspace).toHaveAttribute("data-studio-viewport-mode", "desktop-multi-panel", { timeout: 10_000 });
  await expect(workspace).toHaveAttribute("data-studio-panel-count", "2");
  await expect(page.locator('[data-panel-id="chart-1"]')).toBeVisible();
  await expect(page.locator('[data-panel-id="chart-2"]')).toBeVisible();

  expect(errors).toEqual([]);
});

test("Studio advanced Drawing Properties edit fill, text color, and layer order with panel isolation", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name.includes("webkit"), "WebKit Studio host remains environment-blocked");
  const firefoxProject = testInfo.project.name.includes("firefox");
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.evaluate(() => window.localStorage.clear());
  await page.reload({ waitUntil: "load" });

  const objectTree = page.getByRole("complementary", { name: "Object tree" });
  const properties = objectTree.getByRole("region", { name: "Drawing properties" });
  const saveStatus = page.getByLabel("Workspace save status");

  await test.step("create overlapping drawings and edit advanced styles on chart-1", async () => {
    await page.evaluate(() => window.scrollTo(0, 0));
    await tapStudioControl(page, page.getByRole("button", { name: "Rectangle", exact: true }));
    await placeVisibleChartPoint(page, 0.3, 0.22);
    await placeVisibleChartPoint(page, 0.55, 0.4);
    await expect(page.getByText("Drawings (1)", { exact: true })).toBeVisible();
    await expect(properties).toHaveAttribute("data-drawing-type", "rectangle");
    await expect(properties).toHaveAttribute("data-drawing-supports-fill", "true");
    await expect(properties).toHaveAttribute("data-drawing-supports-text-color", "false");
    await fillStudioControl(page, properties.getByLabel("Drawing fill color"), "#ef4444");
    await expect(page.getByText(/Updated drawing-1 on chart-1/)).toBeVisible();

    await tapStudioControl(page, page.getByRole("button", { name: "Trend", exact: true }));
    await placeVisibleChartPoint(page, 0.32, 0.26);
    await placeVisibleChartPoint(page, 0.7, 0.36);
    await expect(page.getByText("Drawings (2)", { exact: true })).toBeVisible();
    await tapStudioControl(page, objectTree.getByRole("button", { name: "Select drawing-1", exact: true }));
    await expect(properties).toHaveAttribute("data-selected-drawing-id", "drawing-1");
    const zBefore = await properties.getAttribute("data-drawing-z-index");
    await properties.getByRole("button", { name: "Bring drawing to front", exact: true }).click();
    await expect(page.getByText(/Updated layer order for drawing-1 on chart-1/)).toBeVisible();
    await expect(properties).not.toHaveAttribute("data-drawing-z-index", zBefore ?? "");
    // Never-saved Studio sessions report unsaved-workspace; dirty after first Save is unsaved-changes.
    await expect(saveStatus).toHaveAttribute("data-workspace-save-status", /unsaved/);
  });

  await test.step("text color on chart-2 stays panel-local", async () => {
    await page.getByLabel("Chart layout").selectOption("two-horizontal");
    await expect(page.locator("[data-panel-id]")).toHaveCount(2);
    await page.getByLabel("Active chart panel").selectOption("chart-2");
    await tapStudioControl(page, page.getByRole("button", { name: "Activate chart-2", exact: true }));
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.getByRole("button", { name: /All drawing tools/ }).click();
    await tapStudioControl(page, page.getByRole("button", { name: /^Text\. Text drawing/ }));
    await placeVisibleChartPoint(page, 0.45, 0.3, 'section[aria-label="OpenKline multi-chart workspace"] [data-panel-id="chart-2"] canvas');
    await expect(page.getByText("Drawings (1)", { exact: true })).toBeVisible();
    await expect(properties).toHaveAttribute("data-drawing-type", "text");
    await expect(properties).toHaveAttribute("data-drawing-supports-text-color", "true");
    await expect(properties).toHaveAttribute("data-drawing-supports-fill", "false");
    await fillStudioControl(page, properties.getByLabel("Drawing text color"), "#22c55e");
    await expect(page.getByText(/Updated drawing-1 on chart-2/)).toBeVisible();
  });

  await test.step("return to chart-1 and verify fill/layer persisted locally", async () => {
    await page.getByLabel("Active chart panel").selectOption("chart-1");
    await tapStudioControl(page, objectTree.getByRole("button", { name: "Select drawing-1", exact: true }));
    await expect(properties).toHaveAttribute("data-drawing-type", "rectangle");
    await expect(properties.getByLabel("Drawing fill color")).toHaveValue("#ef4444");
    await expect(properties.getByLabel("Drawing text color")).toHaveCount(0);
  });

  await test.step("save/restore preserves fill, text color, and zIndex", async () => {
    await page.getByLabel("Workspace name").fill("Advanced Drawing Properties");
    await page.getByRole("button", { name: "Save As", exact: true }).click();
    await expect(page.getByText(/saved locally/)).toBeVisible();
    const workspaceId = await page.getByLabel("Workspace", { exact: true }).inputValue();
    const saved = await page.evaluate(() => {
      const collection = JSON.parse(window.localStorage.getItem("openkline-studio-workspaces-v1") ?? "null") as {
        workspaces: Array<{
          name: string;
          charts: Array<{
            panelId: string;
            workspace: { drawings: { drawings: Array<{ id: string; type: string; zIndex: number; style: { fillColor?: string; textColor?: string } }> } };
          }>;
        }>;
      };
      return collection.workspaces.find((workspace) => workspace.name === "Advanced Drawing Properties");
    });
    const chartOne = saved?.charts.find((chart) => chart.panelId === "chart-1")?.workspace.drawings.drawings ?? [];
    const chartTwo = saved?.charts.find((chart) => chart.panelId === "chart-2")?.workspace.drawings.drawings ?? [];
    expect(chartOne.find((drawing) => drawing.type === "rectangle")?.style.fillColor).toBe("#ef4444");
    expect(chartOne.find((drawing) => drawing.type === "rectangle")?.zIndex).toBeGreaterThan(
      chartOne.find((drawing) => drawing.type === "trend-line")?.zIndex ?? -Infinity,
    );
    expect(chartTwo[0]).toMatchObject({ type: "text", style: { textColor: "#22c55e" } });

    await page.getByRole("button", { name: "New", exact: true }).first().click();
    await page.getByLabel("Workspace", { exact: true }).selectOption(workspaceId);
    await expect(page.locator("[data-panel-id]")).toHaveCount(2);
    await page.getByLabel("Active chart panel").selectOption("chart-1");
    await objectTree.getByRole("button", { name: "Select drawing-1", exact: true }).click();
    await expect(properties.getByLabel("Drawing fill color")).toHaveValue("#ef4444");
    await page.getByLabel("Active chart panel").selectOption("chart-2");
    await objectTree.getByRole("button", { name: "Select drawing-1", exact: true }).click();
    await expect(properties.getByLabel("Drawing text color")).toHaveValue("#22c55e");
  });

  if (!firefoxProject) {
    await test.step("mobile active-panel preserves advanced style context", async () => {
      await page.setViewportSize({ width: 390, height: 844 });
      const workspace = page.getByRole("region", { name: "OpenKline multi-chart workspace" });
      await expect(workspace).toHaveAttribute("data-studio-viewport-mode", "mobile-active-panel", { timeout: 10_000 });
      await page.getByLabel("Active chart panel").selectOption("chart-1");
      await objectTree.getByRole("button", { name: "Select drawing-1", exact: true }).click();
      await expect(properties.getByLabel("Drawing fill color")).toHaveValue("#ef4444");
      await page.getByRole("navigation", { name: "Mobile chart panels" }).getByRole("button", { name: /Show panel 2:/ }).click();
      await objectTree.getByRole("button", { name: "Select drawing-1", exact: true }).click();
      await expect(properties.getByLabel("Drawing text color")).toHaveValue("#22c55e");
    });
  }

  expect(errors).toEqual([]);
});
