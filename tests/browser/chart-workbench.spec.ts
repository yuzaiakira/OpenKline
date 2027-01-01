import { expect, test } from "@playwright/test";
import { clickPrimaryChartPane, disposeWorkbenchChart, selectWorkbenchChartStyle } from "./chart-workbench-helpers.js";

declare global {
  interface Window {
    __openklineDemo: {
      readonly chart: {
        addDrawing(type: string, options: { points: readonly { time: number; price: number }[] }): { getSnapshot(): { points: readonly { time: number; price: number }[] } };
        getDrawings(): readonly { points: readonly { time: number; price: number }[] }[];
        getSeriesInfo(): readonly { id: string; paneId: string; style: { visible?: boolean } }[];
        getPrimaryDrawingPaneBounds(): { left: number; right: number; top: number; bottom: number; chartHeight: number };
        getPriceScaleOptions(): { autoScale?: boolean; axisTickCount?: number; range?: { min: number; max: number } };
        getPriceScaleState(): { activeMode: string };
        getVisibleRange(): { from: number; to: number };
        resetPriceScale(): void;
        setOptions(options: { direction?: "ltr" | "rtl" }): void;
        serializeWorkspace(): { indicators: Array<{ id: string; indicatorId: string; paneId: string; parameters: Record<string, unknown>; outputStyles: Record<string, { color?: string; visible?: boolean }> }> };
        restoreWorkspace(document: unknown): unknown;
      };
      readonly state: { readonly gridOpacity: number; readonly chartType: string; readonly uiDirection: "ltr" | "rtl"; readonly chartDirection: "ltr" | "rtl" };
      readonly candles: readonly { time: number; close: number }[];
    };
    readonly __openklineChartWorkbenchChart: any;
  }
}

const route = "/examples/chart-workbench/index.html";

test.describe("independently designed OpenKline example", () => {
  test.afterEach(async ({ page }) => disposeWorkbenchChart(page));

  test("loads the real chart and switches symbol, timeframe, type, and indicator", async ({ page }) => {
    await page.goto(route, { waitUntil: "networkidle" });
    await expect(page.locator("#chart-host canvas")).toHaveCount(1);
    await expect.poll(() => page.evaluate(() => window.__openklineDemo.chart.getPriceScaleOptions().axisTickCount)).toBe(8);

    await page.locator("#symbol-button").click();
    await page.locator("#symbol-search").fill("ETH");
    await page.locator('[data-dialog-symbol="ETHUSDT"]').click();
    await expect(page.locator("#chart-symbol")).toHaveText("ETHUSDT");

    await page.locator("#timeframe-button").click();
    await page.locator('[data-menu-timeframe="1h"]').click();
    await expect(page.locator("#toolbar-timeframe")).toHaveText("1h");

    await selectWorkbenchChartStyle(page, "line");
    await page.locator("#indicators-button").click();
    await page.locator('[data-add-indicator="SMA"]').click();
    await expect(page.locator("#indicator-dialog")).toBeVisible();
    await page.locator("#indicator-dialog .modal-close").click();
    await expect.poll(() => page.evaluate(() => ({
      chartType: window.__openklineDemo.state.chartType,
      lineVisible: window.__openklineDemo.chart.getSeriesInfo().find((series) => series.id === "workbench-line")?.style.visible,
      candlesVisible: window.__openklineDemo.chart.getSeriesInfo().find((series) => series.id === "workbench-price")?.style.visible,
    }))).toEqual({ chartType: "line", lineVisible: true, candlesVisible: false });
  });

  test("crosshair indicator readouts reuse cached workspace metadata", async ({ page }) => {
    await page.goto(route, { waitUntil: "networkidle" });
    await page.waitForFunction(() => Boolean(window.__openklineChartWorkbenchChart));
    const result = await page.evaluate(() => {
      const chart = window.__openklineChartWorkbenchChart;
      const original = chart.serializeWorkspace.bind(chart);
      let serializationCalls = 0;
      chart.serializeWorkspace = (...args: unknown[]) => {
        serializationCalls += 1;
        return original(...args);
      };
      const times = window.__openklineDemo.candles.slice(-8).map((candle) => candle.time);
      for (const time of times) chart.setCrosshairAtTime(time);
      return { serializationCalls, readout: document.querySelector("#crosshair-readout")?.textContent ?? "" };
    });
    expect(result.serializationCalls).toBe(0);
    expect(result.readout).not.toBe("");
  });

  test("renders the engine-backed experimental Step Line and High-Low styles without changing raw data", async ({ page }) => {
    await page.goto(route, { waitUntil: "networkidle" });
    const rawBefore = await page.evaluate(() => window.__openklineChartWorkbenchChart.getData());
    await selectWorkbenchChartStyle(page, "step-line");
    await expect.poll(() => page.evaluate(() => ({
      chartType: window.__openklineDemo.state.chartType,
      visible: window.__openklineChartWorkbenchChart.getSeriesInfo().find((series: any) => series.id === "workbench-line")?.style.visible,
    }))).toEqual({ chartType: "step-line", visible: true });
    const stepStyle = await page.evaluate(() => window.__openklineChartWorkbenchChart.getSeriesInfo().find((series: any) => series.id === "workbench-line")?.style);
    expect(stepStyle).not.toHaveProperty("__openklineExperimentalMode");
    await page.screenshot({ path: test.info().outputPath("task15-step-line.png"), animations: "disabled" });
    await selectWorkbenchChartStyle(page, "high-low");
    await expect.poll(() => page.evaluate(() => ({
      chartType: window.__openklineDemo.state.chartType,
      visible: window.__openklineChartWorkbenchChart.getSeriesInfo().find((series: any) => series.id === "workbench-price")?.style.visible,
    }))).toEqual({ chartType: "high-low", visible: true });
    const rawAfter = await page.evaluate(() => window.__openklineChartWorkbenchChart.getData());
    expect(rawAfter).toEqual(rawBefore);
    await expect(page.locator("#chart-host canvas")).toHaveCount(1);
    await page.screenshot({ path: test.info().outputPath("task15-high-low.png"), animations: "disabled" });
  });

  test("workbench replay controls reveal source prefixes in synthetic charts and return to live data", async ({ page }) => {
    await page.goto(route, { waitUntil: "networkidle" });
    const total = await page.evaluate(() => (window.__openklineDemo as any).candles.length);
    await page.locator("#replay-button").click();
    await page.locator('[data-replay-action="start"]').click();
    await expect.poll(() => page.evaluate(() => (window.__openklineDemo as any).replayStatus.currentIndex)).toBeGreaterThan(0);
    const initial = await page.evaluate(() => ({
      cursor: (window.__openklineDemo as any).replayStatus.currentIndex,
      visibleSource: (window.__openklineDemo as any).chart.getData().length,
      statusLabel: document.querySelector("#status-bars")?.textContent,
    }));
    expect(initial.visibleSource).toBe(initial.cursor + 1);
    expect(initial.visibleSource).toBeLessThan(total);
    expect(initial.statusLabel).toContain(`${initial.visibleSource} / ${total}`);

    await selectWorkbenchChartStyle(page, "renko", "Renko");
    const syntheticPrefix = await page.evaluate(() => Number((window.__openklineDemo as any).syntheticChart.canvas.dataset.sourceCount));
    expect(syntheticPrefix).toBe(initial.visibleSource);
    await page.locator("#replay-button").click();
    await page.locator('[data-replay-action="step-forward"]').click();
    await expect.poll(() => page.evaluate(() => (window.__openklineDemo as any).replayStatus.currentIndex)).toBe(initial.cursor + 1);
    await expect.poll(() => page.evaluate(() => Number((window.__openklineDemo as any).syntheticChart.canvas.dataset.sourceCount))).toBe(initial.visibleSource + 1);

    await page.locator("#replay-button").click();
    await page.locator('[data-replay-action="exit"]').click();
    await expect.poll(() => page.evaluate(() => (window.__openklineDemo as any).chart.getData().length)).toBe(total);
    await expect.poll(() => page.evaluate(() => Number((window.__openklineDemo as any).syntheticChart.canvas.dataset.sourceCount))).toBe(total);
  });

  test("all eleven Task 15 styles update the actual chart and preserve source candles", async ({ page }) => {
    test.setTimeout(90_000);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
    await page.goto(route, { waitUntil: "networkidle" });
    const sourceBefore = await page.evaluate(() => window.__openklineChartWorkbenchChart.getData());
    const baseCanvasCount = await page.locator("#chart-host canvas").count();
    expect(baseCanvasCount).toBeGreaterThan(0);
    const styles = [
      ["step-line", "Step Line", false],
      ["line-markers", "Line with Markers", false],
      ["high-low", "High-Low", false],
      ["high-low-close", "High-Low-Close", false],
      ["price-columns", "Price Columns", false],
      ["equivolume", "Equivolume", true],
      ["renko", "Renko", true],
      ["kagi", "Kagi", true],
      ["line-break", "Line Break", true],
      ["point-and-figure", "Point and Figure", true],
      ["range-bars", "Range Bars", true],
    ] as const;

    for (const [style, label, usesSyntheticSurface] of styles) {
      await selectWorkbenchChartStyle(page, style, label);
      expect(errors, `${label} browser errors`).toEqual([]);
      const selectorState = await page.evaluate(() => {
        const selector = (window.__openklineDemo as any).chartStyleSelector;
        return { value: selector?.value, chartType: window.__openklineDemo.state.chartType, opened: selector?.opened, expanded: selector?.trigger?.getAttribute("aria-expanded"), panelHidden: selector?.panel?.hidden, details: selector?.details?.textContent?.trim() };
      });
      expect(selectorState, `${label} selector state after choosing a style`).toMatchObject({ value: style, chartType: style, opened: false, expanded: "false", panelHidden: true });
      expect(selectorState.details, JSON.stringify(selectorState)).toContain(`${label} settings`);
      await expect.poll(() => page.evaluate(() => window.__openklineDemo.state.chartType)).toBe(style);
      if (usesSyntheticSurface) {
        await expect(page.locator("#chart-host canvas")).toHaveCount(baseCanvasCount + 1);
        const canvas = page.locator("#chart-host canvas[data-openkline-synthetic='true']");
        await expect(canvas).toBeVisible();
        const result = await page.evaluate(() => {
          const demo = window.__openklineDemo as any;
          const display = demo.syntheticChart;
          return {
            backend: display.backend,
            sourceCount: Number(display.canvas.dataset.sourceCount),
            elementCount: display.domain?.length ?? 0,
            sourceMapValid: display.domain?.elements.every((element: any) => element.sourceStartIndex >= 0 && element.sourceEndIndex < display.source.length && element.sourceStartTime <= element.sourceEndTime) ?? false,
          };
        });
        expect(result).toEqual({ backend: "canvas2d", sourceCount: sourceBefore.length, elementCount: expect.any(Number), sourceMapValid: true });
        expect(result.elementCount).toBeGreaterThan(0);
        const bounds = await canvas.boundingBox();
        expect(bounds).not.toBeNull();
        await page.mouse.move(bounds!.x + bounds!.width * 0.64, bounds!.y + bounds!.height * 0.4);
        await expect(page.locator("#chart-host .openkline-synthetic-tooltip")).toBeVisible();
        await expect(page.locator("#chart-host .openkline-synthetic-tooltip")).toContainText(`· ${style}`);
        await expect.poll(() => canvas.getAttribute("data-crosshair-time")).not.toBeNull();
      } else {
        await expect(page.locator("#chart-host canvas")).toHaveCount(baseCanvasCount);
        await expect(page.locator("#chart-host canvas[data-openkline-synthetic='true']")).toHaveCount(0);
        await clickPrimaryChartPane(page, 0.6, 0.4);
        await expect(page.locator("#crosshair-readout")).not.toBeEmpty();
      }
      expect(await page.evaluate(() => window.__openklineChartWorkbenchChart.getData())).toEqual(sourceBefore);
      await page.evaluate(() => document.querySelector("#toast-region")?.replaceChildren());
      await page.screenshot({ path: test.info().outputPath(`task15-style-${style}.png`), animations: "disabled" });
    }
  });

  test("native WebGL2 submits financial geometry for all six synthetic and variable-width styles", async ({ page }, testInfo) => {
    test.setTimeout(90_000);
    const available = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("webgl2");
      context?.getExtension("WEBGL_lose_context")?.loseContext();
      return context !== null;
    });
    test.skip(!available, "This browser has no WebGL2 context; the Canvas2D contract remains independently tested.");
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`${route}?financialRenderer=webgl2`, { waitUntil: "networkidle" });
    await page.locator("#replay-button").click();
    const styles = [
      ["equivolume", "Equivolume"],
      ["renko", "Renko"],
      ["kagi", "Kagi"],
      ["line-break", "Line Break"],
      ["point-and-figure", "Point and Figure"],
      ["range-bars", "Range Bars"],
    ] as const;
    for (const [style, label] of styles) {
      await selectWorkbenchChartStyle(page, style, label);
      await expect.poll(() => page.evaluate(() => (window.__openklineDemo as any).syntheticChart.backend)).toBe("webgl2");
      const diagnostics = await page.evaluate(() => ({
        backend: (window.__openklineDemo as any).syntheticChart.backend,
        renderer: document.querySelector<HTMLCanvasElement>("#chart-host canvas[data-openkline-renderer='webgl2-series']")?.dataset.openklineRenderer,
        gpu: (window.__openklineDemo as any).syntheticChart.getRendererDiagnostics(),
      }));
      expect(diagnostics.backend, label).toBe("webgl2");
      expect(diagnostics.renderer, label).toBe("webgl2-series");
      expect(diagnostics.gpu.contextStatus, label).toBe("ready");
      expect(diagnostics.gpu.drawCalls, label).toBeGreaterThan(0);
      expect(diagnostics.gpu.uploadedBytes, label).toBeGreaterThan(0);
      const beforeCrosshairBytes = await page.evaluate(async () => {
        await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
        return (window.__openklineDemo as any).syntheticChart.getRendererDiagnostics().uploadedBytes;
      });
      const canvas = page.locator("#chart-host canvas[data-openkline-synthetic='true']");
      const bounds = await canvas.boundingBox();
      expect(bounds).not.toBeNull();
      await page.mouse.move(bounds!.x + bounds!.width * 0.62, bounds!.y + bounds!.height * 0.4);
      await expect.poll(() => canvas.getAttribute("data-crosshair-time")).not.toBeNull();
      await expect(page.locator("#chart-host .openkline-synthetic-tooltip")).toBeVisible();
      await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      expect(await page.evaluate(() => (window.__openklineDemo as any).syntheticChart.getRendererDiagnostics().uploadedBytes), `${label} crosshair update`).toBe(beforeCrosshairBytes);
      expect(errors, `${label} browser errors`).toEqual([]);
      await page.evaluate(() => document.querySelector("#toast-region")?.replaceChildren());
      await page.screenshot({ path: testInfo.outputPath(`task15-3-webgl-${style}.png`), animations: "disabled" });
    }

    await selectWorkbenchChartStyle(page, "renko", "Renko");
    const restored = await page.evaluate(async () => {
      const rendererCanvas = document.querySelector<HTMLCanvasElement>("#chart-host canvas[data-openkline-renderer='webgl2-series']");
      const gl = rendererCanvas?.getContext("webgl2");
      const extension = gl?.getExtension("WEBGL_lose_context");
      if (extension === undefined || extension === null) return false;
      extension.loseContext();
      const chart = (window.__openklineDemo as any).syntheticChart;
      const lost = await new Promise<boolean>((resolve) => {
        const deadline = performance.now() + 1500;
        const check = () => {
          if (chart.backend === "canvas2d-fallback") resolve(true);
          else if (performance.now() > deadline) resolve(false);
          else requestAnimationFrame(check);
        };
        check();
      });
      extension.restoreContext();
      const recovered = await new Promise<boolean>((resolve) => {
        const deadline = performance.now() + 2500;
        const check = () => {
          if (chart.backend === "webgl2" && chart.getRendererDiagnostics()?.drawCalls > 0) resolve(true);
          else if (performance.now() > deadline) resolve(false);
          else requestAnimationFrame(check);
        };
        check();
      });
      return lost && recovered;
    });
    expect(restored).toBe(true);
    expect(errors).toEqual([]);
  });

  test("synthetic drawing handles edit canonical source anchors and restore across standard domains", async ({ page }) => {
    await page.goto(route, { waitUntil: "networkidle" });
    await page.locator("#replay-button").click();
    await selectWorkbenchChartStyle(page, "renko", "Renko");
    await page.waitForFunction(() => {
      const display = (window.__openklineDemo as any).syntheticChart;
      if (display?.domain === null || display?.domain === undefined) return false;
      const plot = display.plotBounds();
      const view = display.getViewState();
      const visible = display.domain.visibleDisplayRange(view.left, view.left + plot.width / view.pixelsPerUnit);
      if (visible === null) return false;
      let minimum = Number.POSITIVE_INFINITY;
      let maximum = Number.NEGATIVE_INFINITY;
      for (let index = visible.from; index <= visible.to; index += 1) {
        const value = display.domain.elements[index]?.value;
        if (value?.kind !== "bar") continue;
        minimum = Math.min(minimum, value.low);
        maximum = Math.max(maximum, value.high);
      }
      return Number.isFinite(minimum) && display.priceMin <= minimum && display.priceMax >= maximum;
    });
    const fixture = await page.evaluate(() => {
      const chart = (window.__openklineDemo as any).chart;
      const display = (window.__openklineDemo as any).syntheticChart;
      const visible = display.getViewState().visibleRange;
      const range = visible ?? { from: 0, to: Math.min(20, display.domain.length - 1) };
      const firstDisplay = Math.min(range.to, range.from + Math.max(2, Math.floor((range.to - range.from) * 0.2)));
      const secondDisplay = Math.min(range.to, firstDisplay + Math.max(2, Math.floor((range.to - range.from) * 0.25)));
      const firstElement = display.domain.elements[firstDisplay];
      const secondElement = display.domain.elements[secondDisplay];
      const first = { time: firstElement.sourceEndTime, price: display.priceMin + (display.priceMax - display.priceMin) * 0.42 };
      const second = { time: secondElement.sourceEndTime, price: display.priceMin + (display.priceMax - display.priceMin) * 0.61 };
      const drawing = chart.addDrawing("trend-line", { points: [first, second], style: { color: "#f2bd52", lineWidth: 2 } });
      const view = display.getViewState();
      const plot = display.plotBounds();
      const sourceIndex = display.source.findIndex((candle: any) => candle.time === first.time);
      const mapped = display.domain.sourceToDisplayRange(sourceIndex);
      const x = display.domain.displayToScreen(mapped.to, { left: view.left, pixelsPerUnit: view.pixelsPerUnit, screenLeft: plot.left });
      const y = plot.bottom - (first.price - display.priceMin) / (display.priceMax - display.priceMin) * plot.height;
      const pointerDisplayIndex = display.domain.screenToDisplay(x, { left: view.left, pixelsPerUnit: view.pixelsPerUnit, screenLeft: plot.left });
      return { id: drawing.id, before: drawing.getSnapshot(), x, y, sourceIndex, hit: display.hitDrawing(x, y), pointerMapping: pointerDisplayIndex === null ? null : display.domain.displayToSource(pointerDisplayIndex) };
    });
    expect(fixture.hit).toEqual({ id: fixture.id, pointIndex: 0 });
    expect(fixture.pointerMapping?.sourceEndIndex).toBe(fixture.sourceIndex);
    await expect.poll(() => page.locator("#chart-host canvas[data-openkline-synthetic='true']").getAttribute("data-projected-drawing-count")).toBe("1");
    const canvas = page.locator("#chart-host canvas[data-openkline-synthetic='true']");
    const canvasBounds = await canvas.boundingBox();
    expect(canvasBounds).not.toBeNull();
    await page.mouse.move(canvasBounds!.x + fixture.x, canvasBounds!.y + fixture.y);
    await page.mouse.down();
    await page.mouse.move(canvasBounds!.x + fixture.x + 28, canvasBounds!.y + fixture.y - 20, { steps: 4 });
    await page.mouse.up();
    const afterEdit = await page.evaluate((id) => (window.__openklineDemo as any).chart.getDrawings().find((drawing: any) => drawing.id === id), fixture.id);
    expect(afterEdit.points[0], JSON.stringify({ fixture, afterEdit })).not.toEqual(fixture.before.points[0]);
    expect(afterEdit.points[1]).toEqual(fixture.before.points[1]);
    expect(afterEdit.style.color).toBe("#f2bd52");
    await selectWorkbenchChartStyle(page, "candlestick");
    const standardDrawing = await page.evaluate(() => {
      const demo = window.__openklineDemo as any;
      return { style: demo.state.chartType, drawings: demo.chart.getDrawings(), documentDrawings: demo.chart.serializeWorkspace().drawings, chartSame: demo.chart === window.__openklineChartWorkbenchChart };
    });
    expect(standardDrawing.drawings.find((drawing: any) => drawing.id === fixture.id), JSON.stringify(standardDrawing)).toEqual(afterEdit);
    await selectWorkbenchChartStyle(page, "renko", "Renko");
    await expect.poll(() => page.locator("#chart-host canvas[data-openkline-synthetic='true']").getAttribute("data-projected-drawing-count")).toBe("1");
    const restored = await page.evaluate((id) => {
      const demo = window.__openklineDemo as any;
      const canvas = document.querySelector<HTMLCanvasElement>("#chart-host canvas[data-openkline-synthetic='true']");
      return { drawing: demo.chart.getDrawings().find((item: any) => item.id === id), projectionCount: canvas?.dataset.projectedDrawingCount, unrepresented: canvas?.dataset.unrepresentedDrawingCount, style: demo.state.chartType, synthetic: demo.syntheticChart !== null };
    }, fixture.id);
    expect(restored, JSON.stringify(restored)).toEqual({ drawing: afterEdit, projectionCount: "1", unrepresented: "0", style: "renko", synthetic: true });
  });

  test("synthetic overlays preserve source indicator outputs and render lines, bands, and histograms", async ({ page }) => {
    await page.goto(route, { waitUntil: "networkidle" });
    const expected = await page.evaluate(() => {
      const chart = (window.__openklineDemo as any).chart;
      const bands = chart.addIndicator("BOLLINGER_BANDS", { id: "task153-bands", pane: "main", parameters: { period: 5, standardDeviations: 2 } });
      const macd = chart.addIndicator("MACD", { id: "task153-macd", pane: "new", parameters: { fastPeriod: 2, slowPeriod: 4, signalPeriod: 2 } });
      (window as any).__task153Indicators = { bands, macd };
      return { bands: bands.getResult(), macd: macd.getResult(), source: chart.getData() };
    });
    await selectWorkbenchChartStyle(page, "renko", "Renko");
    const visible = await page.evaluate(() => {
      const canvas = document.querySelector<HTMLCanvasElement>("#chart-host canvas[data-openkline-synthetic='true']");
      const demo = window.__openklineDemo as any;
      const APIs = demo.chart.serializeWorkspace().indicators.map((item: any) => item.id);
      const display = demo.syntheticChart;
      const visibleRange = display.getViewState().visibleRange ?? { from: 0, to: Math.min(20, display.domain.length - 1) };
      const displayIndex = Math.min(visibleRange.to, visibleRange.from + Math.max(12, Math.floor((visibleRange.to - visibleRange.from) * 0.4)));
      const element = display.domain.elements[displayIndex];
      const plot = display.plotBounds();
      const view = display.getViewState();
      const x = display.domain.displayToScreen(displayIndex, { left: view.left, pixelsPerUnit: view.pixelsPerUnit, screenLeft: plot.left });
      const y = plot.top + plot.height * 0.45;
      const rectangle = canvas?.getBoundingClientRect();
      return {
        outputs: canvas?.dataset.indicatorOutputCount,
        projectedPoints: canvas?.dataset.indicatorProjectedPointCount,
        projectionBuilds: canvas?.dataset.indicatorProjectionBuildCount,
        rangeCalculations: canvas?.dataset.indicatorRangeCalculationCount,
        displayIndex,
        sourceTime: element?.sourceEndTime,
        point: rectangle === undefined ? null : { x: rectangle.x + (x ?? 0), y: rectangle.y + y },
        resultIds: APIs,
      };
    });
    expect(visible.resultIds).toEqual(["task153-bands", "task153-macd"]);
    await expect.poll(() => page.locator("#chart-host canvas[data-openkline-synthetic='true']").getAttribute("data-indicator-output-count")).toBe("6");
    await expect.poll(() => page.locator("#chart-host canvas[data-openkline-synthetic='true']").getAttribute("data-indicator-projected-point-count")).not.toBe("0");
    expect(visible.point).not.toBeNull();
    await page.mouse.move(visible.point!.x, visible.point!.y);
    await expect(page.locator("#chart-host .openkline-synthetic-tooltip")).toContainText("Indicators");
    const afterCrosshair = await page.locator("#chart-host canvas[data-openkline-synthetic='true']").evaluate((element) => ({
      projectionBuilds: element.dataset.indicatorProjectionBuildCount,
      rangeCalculations: element.dataset.indicatorRangeCalculationCount,
    }));
    expect(afterCrosshair.projectionBuilds).toBe(visible.projectionBuilds);
    expect(afterCrosshair.rangeCalculations).toBe(visible.rangeCalculations);
    await selectWorkbenchChartStyle(page, "kagi", "Kagi");
    await selectWorkbenchChartStyle(page, "renko", "Renko");
    const afterStyleSwitches = await page.evaluate(() => {
      const chart = (window.__openklineDemo as any).chart;
      return {
        source: chart.getData(),
        indicators: chart.serializeWorkspace().indicators.map((item: any) => ({ id: item.id, indicatorId: item.indicatorId, paneId: item.paneId })),
        visibleOutputs: document.querySelector<HTMLCanvasElement>("#chart-host canvas[data-openkline-synthetic='true']")?.dataset.indicatorOutputCount,
        bands: (window as any).__task153Indicators.bands.getResult(),
        macd: (window as any).__task153Indicators.macd.getResult(),
      };
    });
    expect(afterStyleSwitches.source).toEqual(expected.source);
    expect(afterStyleSwitches.indicators).toEqual([
      { id: "task153-bands", indicatorId: "BOLLINGER_BANDS", paneId: "main" },
      { id: "task153-macd", indicatorId: "MACD", paneId: expect.any(String) },
    ]);
    expect(afterStyleSwitches.visibleOutputs).toBe("6");
    expect(afterStyleSwitches.bands).toEqual(expected.bands);
    expect(afterStyleSwitches.macd).toEqual(expected.macd);
  });

  test("all 29 built-in indicators project their unchanged source results through all seven financial domains", async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto("/examples/vanilla/index.html");
    const matrix = await page.evaluate(async () => {
      const { createDefaultIndicatorRegistry, builtInIndicatorDefinitions } = await import("../../dist/src/indicators/index.js");
      const { FinancialTransformationEngine } = await import("../../dist/src/experimental/financial-transformations.js");
      const { createTimeAlignedFinancialResult, equivolumeWidths } = await import("../../dist/src/experimental/financial-display-domain.js");
      const { SyntheticFinancialChart } = await import("../../dist/src/experimental/synthetic-financial-chart.js");
      const source = Array.from({ length: 240 }, (_, index) => {
        const time = Date.UTC(2026, 0, 1) + index * 60_000;
        const close = 92 + index * 0.045 + Math.sin(index / 4) * 2.4 + Math.cos(index / 17) * 1.1;
        const open = close - Math.sin(index / 2.3) * 0.8;
        return { time, open, high: Math.max(open, close) + 0.7, low: Math.min(open, close) - 0.65, close, volume: 300 + index * 5 };
      });
      const registry = createDefaultIndicatorRegistry();
      const instances = builtInIndicatorDefinitions.map((definition) => {
        const parameters = Object.fromEntries(definition.metadata.parameters.map((parameter) => [
          parameter.name,
          parameter.defaultValue ?? (parameter.name === "anchorTime" ? source[0]!.time : parameter.values?.[0] ?? 2),
        ]));
        const instance = registry.create(definition.metadata.id, parameters);
        instance.setInput(source);
        return { definition, instance, result: instance.getResultReference?.() ?? instance.getResult() };
      });
      const expectedResults = instances.map(({ instance }) => JSON.stringify(instance.getResult()));
      const outputLines = instances.flatMap(({ definition, result }) => result.outputs.map((output, index) => ({
        id: `${definition.metadata.id}:${output.id}`,
        indicatorId: definition.metadata.id,
        paneId: definition.metadata.overlay ? "main" : `all-built-in-${definition.metadata.category ?? "oscillator"}`,
        title: output.title,
        color: `hsl(${(index * 71 + definition.metadata.id.length * 19) % 360} 65% 52%)`,
        kind: output.kind,
        ...(output.bandRole === undefined ? {} : { bandRole: output.bandRole }),
        overlay: definition.metadata.overlay ?? false,
        visibleUntilTime: source.at(-1)!.time,
        points: output.points,
      })));
      const host = document.createElement("div");
      host.style.cssText = "position:relative;width:920px;height:560px";
      document.body.append(host);
      const surface: any = new SyntheticFinancialChart(host);
      const results = [] as Array<{ domain: string; definitions: number; outputs: number; projectedPoints: number; resultCount: number }>;
      const outputChecks = [] as Array<{ domain: string; id: string; kind: string; paneId: string; expectedPoints: number; renderedPoints: number; missingPoints: number; overlay: boolean }>;
      const sourceIndexByTime = new Map(source.map((candle, index) => [candle.time, index]));
      surface.setData(createTimeAlignedFinancialResult(source), source);
      surface.adoptIndicatorReferences(outputLines);
      const record = (domain: string) => {
        const canvas = host.querySelector<HTMLCanvasElement>("canvas[data-openkline-synthetic='true']")!;
        results.push({ domain, definitions: instances.length, outputs: outputLines.length, projectedPoints: Number(canvas.dataset.indicatorProjectedPointCount), resultCount: Number(canvas.dataset.indicatorOutputCount) });
      };
      const verifyIndividualOutputs = async (domain: string) => {
        for (const output of outputLines) {
          surface.adoptIndicatorReferences([output]);
          await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
          const view = surface.getViewState().visibleRange as { from: number; to: number } | null;
          const element = host.querySelector<HTMLCanvasElement>("canvas[data-openkline-synthetic='true']")!;
          const renderedFrom = view === null ? 0 : Math.max(0, view.from - 1);
          const renderedTo = view === null ? -1 : Math.min(surface.domain.length - 1, view.to + 1);
          const expectedPoints = output.points.reduce((count: number, point: { time: number; value: number | null }) => {
            if (point.value === null || !Number.isFinite(point.value) || view === null) return count;
            const sourceIndex = sourceIndexByTime.get(point.time);
            if (sourceIndex === undefined) return count;
            const mapped = surface.domain.sourceToDisplayRange(sourceIndex);
            return mapped !== null && mapped.to >= renderedFrom && mapped.to <= renderedTo ? count + 1 : count;
          }, 0);
          const renderedPoints = Number(element.dataset.indicatorProjectedPointCount);
          const installed = surface.indicators[0] as typeof output | undefined;
          if (element.dataset.indicatorOutputCount !== "1" || renderedPoints !== expectedPoints || installed?.kind !== output.kind || installed?.paneId !== output.paneId) {
            throw new Error(`${domain}/${output.id} output contract failed: ${renderedPoints} rendered, ${expectedPoints} expected, ${String(installed?.kind)} kind, ${String(installed?.paneId)} pane`);
          }
          outputChecks.push({
            domain,
            id: output.id,
            kind: output.kind,
            paneId: output.paneId,
            expectedPoints,
            renderedPoints,
            missingPoints: output.points.filter((point: { value: number | null }) => point.value === null).length,
            overlay: output.overlay,
          });
        }
      };
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      record("standard");
      await verifyIndividualOutputs("standard");
      const standardCanvas = host.querySelector<HTMLCanvasElement>("canvas[data-openkline-synthetic='true']")!;
      const cachedProjectionBuilds = standardCanvas.dataset.indicatorProjectionBuildCount;
      const cachedRangeCalculations = standardCanvas.dataset.indicatorRangeCalculationCount;
      surface.setCrosshairSourceTime(source[120]!.time, source[120]!.close);
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const crosshairCacheStable = standardCanvas.dataset.indicatorProjectionBuildCount === cachedProjectionBuilds
        && standardCanvas.dataset.indicatorRangeCalculationCount === cachedRangeCalculations;
      surface.setData(createTimeAlignedFinancialResult(source), source, equivolumeWidths(createTimeAlignedFinancialResult(source), source));
      surface.adoptIndicatorReferences(outputLines);
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      record("equivolume");
      await verifyIndividualOutputs("equivolume");
      const settings = [
        { kind: "renko", brickSize: 1, reversalBricks: 2, showDeveloping: true },
        { kind: "kagi", reversal: 1.2, reversalMode: "absolute", source: "high-low" },
        { kind: "line-break", lineCount: 3 },
        { kind: "point-and-figure", boxSize: 0.5, reversalBoxes: 3, source: "high-low" },
        { kind: "range-bars", range: 1.5, showDeveloping: true },
      ] as const;
      for (const setting of settings) {
        const engine = new FinancialTransformationEngine(setting);
        surface.setData(engine.setData(source), source);
        surface.adoptIndicatorReferences(outputLines);
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        record(setting.kind);
        await verifyIndividualOutputs(setting.kind);
        engine.dispose();
      }
      const unchanged = instances.every(({ instance }, index) => JSON.stringify(instance.getResult()) === expectedResults[index]);
      surface.destroy();
      for (const { instance } of instances) instance.dispose();
      host.remove();
      return { results, outputChecks, unchanged, crosshairCacheStable, canonicalCount: builtInIndicatorDefinitions.length };
    });
    expect(matrix.canonicalCount).toBe(29);
    expect(matrix.unchanged).toBe(true);
    expect(matrix.crosshairCacheStable).toBe(true);
    expect(matrix.results).toHaveLength(7);
    expect(matrix.outputChecks.length).toBeGreaterThanOrEqual(203);
    expect(new Set(matrix.outputChecks.map((item) => `${item.domain}:${item.id}`)).size).toBe(matrix.outputChecks.length);
    expect(matrix.outputChecks.some((item) => item.missingPoints > 0)).toBe(true);
    for (const row of matrix.results) {
      expect(row.definitions, row.domain).toBe(29);
      expect(row.outputs, row.domain).toBeGreaterThanOrEqual(29);
      expect(row.resultCount, row.domain).toBe(row.outputs);
      expect(row.projectedPoints, row.domain).toBeGreaterThan(0);
    }
    for (const output of matrix.outputChecks) {
      expect(output.kind, `${output.domain}/${output.id}`).toMatch(/^(line|histogram|band)$/);
      expect(output.paneId, `${output.domain}/${output.id}`).not.toBe("");
      expect(output.renderedPoints, `${output.domain}/${output.id}`).toBe(output.expectedPoints);
    }
  });

  test("sparse synthetic content centers during fit and source-time viewport mapping", async ({ page }) => {
    await page.goto("/examples/vanilla/index.html");
    const positions = await page.evaluate(async () => {
      const { createTimeAlignedFinancialResult } = await import("../../dist/src/experimental/financial-display-domain.js");
      const { SyntheticFinancialChart } = await import("../../dist/src/experimental/synthetic-financial-chart.js");
      const time = Date.UTC(2026, 0, 1);
      const source = [{ time, open: 100, high: 102, low: 98, close: 101, volume: 100 }];
      const host = document.createElement("div");
      host.style.cssText = "position:relative;width:640px;height:360px";
      document.body.append(host);
      const surface: any = new SyntheticFinancialChart(host);
      surface.setData(createTimeAlignedFinancialResult(source), source);
      const measure = () => {
        const plot = surface.plotBounds();
        const view = surface.getViewState();
        return { x: surface.domain.displayToScreen(0, { left: view.left, pixelsPerUnit: view.pixelsPerUnit, screenLeft: plot.left }), center: plot.left + plot.width / 2 };
      };
      const fit = measure();
      surface.setSourceVisibleTimeRange({ from: time, to: time });
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const sourceRange = measure();
      const count = surface.domain.length;
      const axisLabels = {
        count: Number(surface.canvas.dataset.axisTimeLabelCount),
        times: surface.canvas.dataset.axisTimeLabelTimes?.split(",").filter(Boolean) ?? [],
        positions: surface.canvas.dataset.axisTimeLabelPositions?.split(",").filter(Boolean).map(Number) ?? [],
      };
      surface.destroy();
      host.remove();
      return { fit, sourceRange, count, axisLabels };
    });
    expect(positions.count).toBe(1);
    expect(Math.abs(positions.fit.x - positions.fit.center)).toBeLessThan(2);
    expect(Math.abs(positions.sourceRange.x - positions.sourceRange.center)).toBeLessThan(2);
    expect(positions.axisLabels.count).toBe(1);
    expect(positions.axisLabels.times).toHaveLength(1);
    expect(new Set(positions.axisLabels.times).size).toBe(positions.axisLabels.count);
    expect(positions.axisLabels.positions).toHaveLength(1);
  });

  test("experimental style switching owns only the active projection and disposes it", async ({ page }) => {
    await page.goto(route, { waitUntil: "networkidle" });
    const result = await page.evaluate(async () => {
      const chart = window.__openklineDemo.chart as any;
      const source = chart.getData();
      const baselineSeriesCount = chart.getSeriesIds().length;
      const styleModuleUrl = new URL("/dist/src/experimental/chart-styles.js", window.location.origin).href;
      const { createExperimentalChartStyleController } = await import(styleModuleUrl);
      const controller = createExperimentalChartStyleController(chart, source, { idPrefix: "browser-style-lifecycle" });
      controller.setStyle("line");
      const afterLine = chart.getSeriesIds().length;
      controller.setStyle("area");
      const afterArea = chart.getSeriesIds().length;
      controller.setStyle("high-low");
      const afterCandleMode = chart.getSeriesIds().length;
      controller.dispose();
      return { baselineSeriesCount, afterLine, afterArea, afterCandleMode, afterDispose: chart.getSeriesIds().length, sourceUnchanged: JSON.stringify(chart.getData()) === JSON.stringify(source) };
    });
    expect(result.afterLine).toBe(result.baselineSeriesCount + 1);
    expect(result.afterArea).toBe(result.baselineSeriesCount + 1);
    expect(result.afterCandleMode).toBe(result.baselineSeriesCount);
    expect(result.afterDispose).toBe(result.baselineSeriesCount);
    expect(result.sourceUnchanged).toBe(true);
  });

  test("Renko is interactive in the Workbench with source readouts, settings, drawings, and fallback reporting", async ({ page }, testInfo) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
    await page.goto(route, { waitUntil: "networkidle" });
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.workbenchReady ?? "missing"), { message: errors.join("\n") }).toBe("true");
    const sourceBefore = await page.evaluate(() => window.__openklineChartWorkbenchChart.getData());
    await selectWorkbenchChartStyle(page, "renko", "Renko");
    await expect.poll(() => page.evaluate(() => window.__openklineDemo.state.chartType)).toBe("renko");
    await expect(page.locator("#chart-host [data-openkline-synthetic]")).toBeVisible();
    await expect.poll(() => page.evaluate(() => (window.__openklineDemo as any).syntheticChart.backend)).toBe("canvas2d");
    expect(await page.evaluate(() => window.__openklineChartWorkbenchChart.getData())).toEqual(sourceBefore);

    await page.locator("[data-group=trend]").click();
    await page.locator('.drawing-menu [data-start-tool="trend-line"]').click();
    await clickPrimaryChartPane(page, 0.3, 0.35);
    await clickPrimaryChartPane(page, 0.75, 0.65);
    await expect.poll(() => page.evaluate(() => window.__openklineChartWorkbenchChart.getDrawings().length)).toBe(1);

    const canvas = page.locator("#chart-host [data-openkline-synthetic]");
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.move(box!.x + box!.width * 0.55, box!.y + box!.height * 0.42);
    await expect(page.locator("#chart-host .openkline-synthetic-tooltip")).toBeVisible();
    await expect(page.locator("#crosshair-readout")).toContainText("renko");
    const beforeZoom = await page.evaluate(() => (window.__openklineDemo as any).syntheticChart.getViewState());
    if (testInfo.project.name === "mobile-safari") {
      await canvas.focus();
      await page.keyboard.press("=");
    } else await page.mouse.wheel(0, -180);
    await expect.poll(() => page.evaluate(() => (window.__openklineDemo as any).syntheticChart.getViewState().pixelsPerUnit)).toBeGreaterThan(beforeZoom.pixelsPerUnit);

    await page.locator("#settings-button").click();
    await expect(page.locator('[data-financial-setting="renko.brickSize"]')).toBeVisible();
    await page.locator('[data-financial-setting="renko.sizeMode"]').selectOption("fixed");
    await page.locator('[data-financial-setting="renko.brickSize"]').fill("2");
    await page.locator("#apply-settings").click();
    const savedSettings = await page.evaluate(() => ({ value: (window.__openklineDemo as any).state.experimentalFinancialSettings.renko.brickSize, engine: (window.__openklineDemo as any).financialEngine.settings.brickSize, chartType: (window.__openklineDemo as any).state.chartType }));
    expect(savedSettings).toEqual({ value: 2, engine: 2, chartType: "renko" });
    const liveUpdate = await page.evaluate(() => {
      const demo = window.__openklineDemo as any;
      const engine = demo.financialEngine;
      const display = demo.syntheticChart;
      const source = demo.candles as Array<{ time: number; open: number; high: number; low: number; close: number; volume?: number }>;
      const last = source.at(-1)!;
      const next = { time: last.time + 86_400_000, open: last.close, close: last.close + 2, high: Math.max(last.high, last.close + 2), low: last.low, volume: last.volume };
      const appendDelta = engine.appendIncremental(next);
      display.applyDelta(appendDelta, { kind: "append", candle: next });
      const revised = { ...next, close: next.close - 1, high: Math.max(next.high, next.close - 1) };
      const replacementDelta = engine.replaceLatestIncremental(revised);
      display.applyDelta(replacementDelta, { kind: "replace-latest", candle: revised });
      const result = engine.getResult();
      return { sourceCount: result.sourceCount, displayCount: display.domain.elements.length, valuesMatch: JSON.stringify(display.domain.elements.map((item: any) => item.value)) === JSON.stringify(result.elements) };
    });
    expect(liveUpdate).toMatchObject({ sourceCount: sourceBefore.length + 1, displayCount: expect.any(Number), valuesMatch: true });
    await page.screenshot({ path: testInfo.outputPath("task15-renko-workbench.png"), animations: "disabled" });
    expect(errors).toEqual([]);
  });

  for (const dpr of [1, 1.25, 1.5, 2, 3]) test(`keeps candle backing-store geometry stable at DPR ${dpr}`, async ({ browser }) => {
    const port = process.env.OPENKLINE_TEST_PORT ?? "4173";
    const context = await browser.newContext({ baseURL: `http://127.0.0.1:${port}`, viewport: { width: 1440, height: 900 }, deviceScaleFactor: dpr });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(route, { waitUntil: "networkidle" });
    await expect(page.locator("#chart-host canvas")).toHaveCount(1);
    const dimensions = await page.locator("#chart-host canvas").evaluate((canvas: HTMLCanvasElement) => ({
      cssWidth: canvas.getBoundingClientRect().width,
      cssHeight: canvas.getBoundingClientRect().height,
      width: canvas.width,
      height: canvas.height,
    }));
    expect(dimensions.width).toBe(Math.round(dimensions.cssWidth * dpr));
    expect(dimensions.height).toBe(Math.round(dimensions.cssHeight * dpr));
    await selectWorkbenchChartStyle(page, "step-line");
    await expect.poll(() => page.evaluate(() => window.__openklineDemo.state.chartType)).toBe("step-line");
    await page.screenshot({ path: test.info().outputPath(`task15-step-line-dpr-${String(dpr).replace(".", "-")}.png`), animations: "disabled" });
    expect(errors).toEqual([]);
    await context.close();
  });

  test("mirrors the Workbench shell independently from chart time direction", async ({ page }) => {
    await page.goto(route, { waitUntil: "networkidle" });
    await page.locator("#settings-button").click();
    await page.locator('[data-chart-settings-tab="appearance"]').click();
    await page.locator("#settings-ui-direction").selectOption("rtl");
    await page.locator("#settings-chart-direction").selectOption("ltr");
    await page.locator("#apply-settings").click();
    const mobile = await page.evaluate(() => window.matchMedia("(max-width: 820px)").matches);
    if (mobile) {
      await page.locator("#sidebar-toggle-button").click();
      await expect(page.locator(".right-sidebar")).toHaveClass(/mobile-open/);
    }

    await expect(page.locator("#app-shell")).toHaveAttribute("dir", "rtl");
    await expect(page.locator("#chart-host")).toHaveCSS("direction", "ltr");
    expect(await page.evaluate(() => window.__openklineDemo.state)).toMatchObject({ uiDirection: "rtl", chartDirection: "ltr" });
    const rail = await page.locator(".left-rail").boundingBox();
    const sidebar = await page.locator(".right-sidebar").boundingBox();
    expect(rail).not.toBeNull();
    expect(sidebar).not.toBeNull();
    expect(rail!.x).toBeGreaterThan(sidebar!.x);
    await page.screenshot({ path: test.info().outputPath("task121-workbench-rtl-shell.png"), animations: "disabled" });
  });

  test("configures an independent indicator and manages its visibility from Object Tree", async ({ page }) => {
    await page.goto(route, { waitUntil: "networkidle" });
    expect(await page.evaluate(() => window.__openklineDemo.chart.getSeriesInfo().find((series) => series.id === "workbench-volume")?.paneId)).toBe("volume");
    await page.locator("#indicators-button").click();
    await page.locator("#indicator-search").fill("Hull Moving Average");
    await page.locator('[data-configure-indicator="HMA"]').click();
    await page.getByLabel("Hull Moving Average Period").fill("9");
    await page.getByLabel("Hull Moving Average placement").selectOption("new");
    await page.getByLabel("Hull Moving Average output color").fill("#f97316");
    await page.screenshot({ path: test.info().outputPath(`task10-indicator-settings-${test.info().project.name}.png`), fullPage: false, animations: "disabled" });
    await page.getByRole("button", { name: "Add configured" }).click();
    await expect.poll(() => page.evaluate(() => window.__openklineDemo.chart.serializeWorkspace().indicators.filter((item: any) => item.indicatorId === "HMA").length)).toBe(1);
    const config = await page.evaluate(() => window.__openklineDemo.chart.serializeWorkspace().indicators.find((item: any) => item.indicatorId === "HMA"));
    expect(config).toBeDefined();
    if (config === undefined) throw new Error("HMA workspace entry was not serialized");
    expect(config.parameters.period).toBe(9);
    expect(config.paneId).not.toBe("main");
    expect(config.outputStyles.value?.color).toBe("#f97316");
    await expect(page.locator("#chart-indicator-legend")).toContainText("Hull Moving Average");

    await page.locator("#indicator-dialog .modal-close").click();
    await page.locator("#indicators-button").click();
    for (const [id, name] of [
      ["WMA", "Weighted Moving Average"],
      ["EMA", "Exponential Moving Average"],
      ["SUPERTREND", "Supertrend"],
      ["MACD", "Moving Average Convergence Divergence"],
      ["BOLLINGER_BANDS", "Bollinger Bands"],
      ["STOCH_RSI", "Stochastic RSI"],
      ["CMF", "Chaikin Money Flow"],
    ] as const) {
      await page.locator("#indicator-search").fill(name);
      await page.locator(`[data-add-indicator="${id}"]`).click();
    }
    await page.locator("#indicator-dialog .modal-close").click();
    await expect(page.locator("#chart-indicator-legend")).toContainText("Supertrend");
    await expect(page.locator("#chart-indicator-legend")).toContainText("Histogram");
    await expect(page.locator("#toast-region .toast")).toHaveCount(0, { timeout: 5_000 });
    if (test.info().project.name.startsWith("mobile-")) {
      await page.locator("#sidebar-toggle-button").click();
    }
    await page.locator('[data-panel="objects"]').click();
    const object = page.locator("[data-indicator-object-id]").filter({ hasText: "HMA" });
    await expect(object).toHaveCount(1);
    await page.screenshot({ path: test.info().outputPath(`task10-indicators-object-tree-dark-${test.info().project.name}.png`), fullPage: false, animations: "disabled" });
    await page.locator("#theme-button").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await page.screenshot({ path: test.info().outputPath(`task10-indicators-object-tree-light-${test.info().project.name}.png`), fullPage: false, animations: "disabled" });
    await page.evaluate(() => { document.documentElement.dir = "rtl"; window.__openklineDemo.chart.setOptions({ direction: "rtl" }); });
    await page.screenshot({ path: test.info().outputPath(`task10-indicators-rtl-${test.info().project.name}.png`), fullPage: false, animations: "disabled" });
    await object.getByRole("button", { name: "Hide" }).click();
    await expect.poll(() => page.evaluate(() => window.__openklineDemo.chart.serializeWorkspace().indicators.find((item: any) => item.indicatorId === "HMA")?.outputStyles.value?.visible)).toBe(false);
    await object.getByRole("button", { name: "Show" }).click();
    await expect.poll(() => page.evaluate(() => window.__openklineDemo.chart.serializeWorkspace().indicators.find((item: any) => item.indicatorId === "HMA")?.outputStyles.value?.visible)).toBe(true);
    const restored = await page.evaluate(() => {
      const chart = window.__openklineDemo.chart;
      const workspace = chart.serializeWorkspace();
      chart.restoreWorkspace(workspace);
      return chart.serializeWorkspace().indicators.find((item: any) => item.indicatorId === "HMA");
    });
    expect(restored).toBeDefined();
    if (restored === undefined) throw new Error("HMA workspace entry was not restored");
    expect(restored.parameters.period).toBe(9);
    expect(restored.paneId).not.toBe("main");
    expect(restored.outputStyles.value?.color).toBe("#f97316");
    await expect(object).toHaveCount(1);
    await object.getByRole("button", { name: /Remove/ }).click();
    await expect.poll(() => page.evaluate(() => window.__openklineDemo.chart.serializeWorkspace().indicators.some((item: any) => item.indicatorId === "HMA"))).toBe(false);
    await page.locator("#settings-button").click();
    await expect(page.locator("#chart-style-selector-host").getByRole("button").first()).toContainText("Candlestick");
    await page.screenshot({ path: test.info().outputPath(`task15-chart-style-settings-${test.info().project.name}.png`), fullPage: false, animations: "disabled" });
  });

  test("floating menus stay inside the viewport on narrow mobile layouts", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto(route, { waitUntil: "networkidle" });
    const trigger = page.locator("#timeframe-button");
    await expect(trigger).toBeVisible();
    await trigger.click();
    const menu = page.locator('[data-floating-menu="timeframe"]');
    await expect(menu).toBeVisible();
    const bounds = await menu.boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.y).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(320);
    expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(568);
  });

  test("creates coordinate-anchored drawings and manages them in the object tree", async ({ page }) => {
    await page.goto(route, { waitUntil: "networkidle" });
    await page.locator("[data-group=trend]").click();
    await page.locator('.drawing-menu [data-start-tool="trend-line"]').click();
    await clickPrimaryChartPane(page, 0.28, 0.34);
    await clickPrimaryChartPane(page, 0.76, 0.66);
    if (await page.evaluate(() => innerWidth <= 820)) await page.locator("#sidebar-toggle-button").click();
    await page.locator('[data-panel="objects"]').click();
    await expect(page.locator(".object-item")).toHaveCount(1);
    await page.locator("[data-hide-all]").click();
    await expect(page.locator(".object-item.is-hidden")).toHaveCount(1);
    await page.locator('[data-remove-drawing]').click();
    await expect(page.locator(".object-item")).toHaveCount(0);
  });

  test("shared object list bounds DOM work for 100, 1,000, and 5,000 objects", async ({ page }, testInfo) => {
    await page.goto(route, { waitUntil: "networkidle" });
    const measurements = await page.evaluate(async () => {
      const virtualListUrl: string = "/dist/src/design-system/virtual-list.js";
      const { VirtualList } = await import(virtualListUrl);
      const host = document.createElement("div");
      host.style.cssText = "height:320px;width:520px;overflow:auto;position:relative";
      document.body.append(host);
      const list = new VirtualList(host, {
        keyOf: (item: { id: string; label: string }) => item.id,
        rowHeight: 32,
        overscan: 4,
        createRow: (doc: Document) => {
          const row = doc.createElement("div");
          const button = doc.createElement("button");
          button.dataset.virtualListFocus = "";
          row.append(button);
          return row;
        },
        updateRow: (row: HTMLElement, item: { id: string; label: string }) => {
          const button = row.querySelector("button");
          if (button !== null) button.textContent = item.label;
        },
      });
      const results: Array<Record<string, number>> = [];
      for (const count of [100, 1_000, 5_000]) {
        const items = Array.from({ length: count }, (_, index) => ({ id: `object-${index}`, label: `Drawing ${index}` }));
        let start = performance.now();
        list.update(items);
        const initialMs = performance.now() - start;
        const initialRows = list.renderedCount;
        start = performance.now();
        host.scrollTop = Math.max(0, host.scrollHeight - host.clientHeight);
        host.dispatchEvent(new Event("scroll"));
        const scrollMs = performance.now() - start;
        const scrollRows = list.renderedCount;
        host.querySelector<HTMLElement>("[data-virtual-list-key] button")?.focus();
        start = performance.now();
        const filtered = items.filter((_, index) => index % 100 === 0);
        list.update(filtered);
        const filterMs = performance.now() - start;
        const filterFocusRetained = document.activeElement?.closest<HTMLElement>("[data-virtual-list-key]")?.dataset.virtualListKey === filtered[0]?.id;
        start = performance.now();
        list.update(items, `object-${count - 1}`);
        const selectionMs = performance.now() - start;
        const selectedVisible = host.scrollTop > 0 && list.renderedCount <= 32;
        start = performance.now();
        list.update(items.map((item, index) => index === count - 1 ? { ...item, label: `${item.label} changed` } : item), `object-${count - 1}`);
        const mutationMs = performance.now() - start;
        results.push({ count, initialMs, scrollMs, filterMs, selectionMs, mutationMs, initialRows, scrollRows, finalRows: list.renderedCount, domNodes: host.querySelectorAll("*").length, selectedVisible: Number(selectedVisible), filterFocusRetained: Number(filterFocusRetained) });
      }
      list.dispose();
      host.remove();
      return results;
    });
    for (const result of measurements) {
      expect(result.initialRows).toBeLessThanOrEqual(32);
      expect(result.scrollRows).toBeLessThanOrEqual(32);
      expect(result.finalRows).toBeLessThanOrEqual(32);
      expect(result.domNodes).toBeLessThanOrEqual(65);
      expect(result.selectedVisible).toBe(1);
      expect(result.filterFocusRetained).toBe(1);
    }
    console.log(`OBJECT_TREE_VIRTUAL_LIST_METRICS=${JSON.stringify(measurements)}`);
    await testInfo.attach("object-tree-virtual-list-measurements.json", { body: JSON.stringify(measurements, null, 2), contentType: "application/json" });
  });

  test("Workbench Object Tree scales using real drawings through 5,000 objects", async ({ page }, testInfo) => {
    test.setTimeout(90_000);
    const startupDiagnostics: string[] = [];
    page.on("pageerror", (error) => startupDiagnostics.push(`pageerror: ${error.message}`));
    page.on("console", (message) => { if (message.type() === "error") startupDiagnostics.push(`console: ${message.text()}`); });
    page.on("requestfailed", (request) => startupDiagnostics.push(`requestfailed: ${request.method()} ${request.url()} ${request.failure()?.errorText ?? "unknown"}`));
    page.on("response", (response) => { if (response.status() >= 400) startupDiagnostics.push(`response ${response.status()}: ${response.url()}`); });
    await page.goto(route, { waitUntil: "networkidle" });
    try {
      await page.waitForFunction(() => Boolean((window as Window & { __openklineChartWorkbenchChart?: unknown }).__openklineChartWorkbenchChart), undefined, { timeout: 15_000 });
    } catch (error) {
      await testInfo.attach("workbench-chart-startup-diagnostics.json", { body: JSON.stringify(startupDiagnostics, null, 2), contentType: "application/json" });
      throw new Error(`Workbench chart readiness failed: ${JSON.stringify(startupDiagnostics)}`, { cause: error });
    }
    const measurements: Array<{ count: number; restoreMs: number; openOrRefreshMs: number; totalRows: number; renderedRows: number; domNodes: number }> = [];
    for (const count of [100, 1_000, 5_000]) {
      const measurement = await page.evaluate((drawingCount) => {
        const chart = (window as Window & { __openklineChartWorkbenchChart: any }).__openklineChartWorkbenchChart;
        const drawings = Array.from({ length: drawingCount }, (_, index) => ({
          id: `workbench-stress-${index}`,
          type: "horizontal-line",
          points: [{ time: Date.UTC(2026, 0, 1) + index * 60_000, price: 90 + index / 10 }],
          style: { color: "#4c9ffe", visible: drawingCount < 5_000 || index < 32, locked: false },
          zIndex: index,
        }));
        let started = performance.now();
        chart.restoreDrawings({ version: 1, drawings });
        const restoreMs = performance.now() - started;
        const trigger = document.querySelector<HTMLButtonElement>('[data-panel="objects"]');
        if (trigger === null) throw new Error("Workbench Object Tree tab is missing");
        started = performance.now();
        trigger.click();
        const openOrRefreshMs = performance.now() - started;
        const list = document.querySelector<HTMLElement>("[data-object-list]");
        if (list === null) throw new Error("Workbench Object Tree list failed to mount");
        return {
          count: drawingCount,
          restoreMs,
          openOrRefreshMs,
          totalRows: Number(list.querySelector<HTMLElement>("[data-virtual-list-content]")?.dataset.virtualListTotal),
          renderedRows: list.querySelectorAll(".object-item, .object-group-row").length,
          domNodes: list.querySelectorAll("*").length,
        };
      }, count);
      expect(measurement.totalRows).toBeGreaterThanOrEqual(count);
      expect(measurement.renderedRows).toBeLessThanOrEqual(32);
      expect(measurement.domNodes).toBeLessThan(600);
      measurements.push(measurement);
    }

    const setup = await page.evaluate(() => {
      const chart = (window as Window & { __openklineChartWorkbenchChart: any }).__openklineChartWorkbenchChart;
      const root = chart.createDrawingGroup("Stress root");
      const nested = chart.createDrawingGroup("Stress nested", root.id);
      chart.assignDrawingGroup("workbench-stress-4999", nested.id);
      chart.selectDrawing("workbench-stress-4999");
      return { root: root.id, nested: nested.id, serializedBytes: JSON.stringify(chart.serializeWorkspace()).length };
    });
    const selectedRow = page.locator('[data-drawing-id="workbench-stress-4999"]');
    await expect(selectedRow).toBeVisible();
    await expect(page.locator(`[data-object-group-id="${setup.root}"]`)).toBeVisible();
    await expect(page.locator(`[data-object-group-id="${setup.nested}"]`)).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("workbench-object-tree-5000.png"), fullPage: false, animations: "disabled" });
    const search = page.getByLabel("Search objects");
    await search.fill("workbench-stress-4998");
    await expect(page.locator("[data-object-list] [data-virtual-list-content]")).toHaveAttribute("data-virtual-list-total", "1");
    const hiddenTarget = page.locator('[data-drawing-id="workbench-stress-4998"]');
    await hiddenTarget.locator(`[data-toggle-drawing="workbench-stress-4998"]`).click();
    await expect(hiddenTarget).not.toHaveClass(/is-hidden/);
    await hiddenTarget.locator(`[data-toggle-drawing="workbench-stress-4998"]`).click();
    await expect(hiddenTarget).toHaveClass(/is-hidden/);
    await hiddenTarget.locator(`[data-lock-drawing="workbench-stress-4998"]`).click();
    expect(await page.evaluate(() => (window as Window & { __openklineChartWorkbenchChart: any }).__openklineChartWorkbenchChart.getDrawings().find((item: any) => item.id === "workbench-stress-4998")?.style.locked)).toBe(true);
    await search.fill("");
    await expect(page.locator("[data-object-list] [data-virtual-list-content]")).toHaveAttribute("data-virtual-list-total", "5002");

    const chart = page.locator("#chart-host canvas").first();
    const canvasBounds = await chart.boundingBox();
    if (canvasBounds === null) throw new Error("Workbench chart was not laid out");
    await page.evaluate(() => {
      (window as Window & { __openklineChartWorkbenchChart: any }).__openklineChartWorkbenchChart.selectDrawing(null);
      return new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    });
    const list = page.locator("[data-object-list]");
    await list.evaluate((element) => {
      let mutations = 0;
      const observer = new MutationObserver((records) => { mutations += records.length; });
      observer.observe(element, { subtree: true, childList: true, attributes: true, characterData: true });
      (window as Window & { __workbenchObjectTreeObserverStop?: () => void }).__workbenchObjectTreeObserverStop = () => {
        observer.disconnect();
        (window as Window & { __workbenchObjectTreeMutations?: number }).__workbenchObjectTreeMutations = mutations;
      };
    });
    await page.mouse.move(canvasBounds.x + canvasBounds.width * 0.3, canvasBounds.y + canvasBounds.height * 0.3);
    await page.mouse.move(canvasBounds.x + canvasBounds.width * 0.6, canvasBounds.y + canvasBounds.height * 0.6);
    await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    const pointerMutations = await page.evaluate(() => {
      (window as Window & { __workbenchObjectTreeObserverStop?: () => void }).__workbenchObjectTreeObserverStop?.();
      return (window as Window & { __workbenchObjectTreeMutations?: number }).__workbenchObjectTreeMutations ?? -1;
    });
    expect(pointerMutations).toBe(0);

    const serialized = await page.evaluate(() => {
      const chart = (window as Window & { __openklineChartWorkbenchChart: any }).__openklineChartWorkbenchChart;
      const document = chart.serializeWorkspace();
      chart.restoreWorkspace(document);
      return { count: chart.getDrawings().length, groups: chart.getDrawingGroups().length };
    });
    expect(serialized).toMatchObject({ count: 5_000, groups: 2 });
    console.log(`WORKBENCH_OBJECT_TREE_METRICS=${JSON.stringify({ measurements, setup, pointerMutations, serialized })}`);
    await testInfo.attach("workbench-object-tree-application-metrics.json", { body: JSON.stringify({ measurements, setup, pointerMutations, serialized }, null, 2), contentType: "application/json" });
  });

  test("persists theme and chart workspace state", async ({ page }) => {
    await page.goto(route, { waitUntil: "networkidle" });
    await page.locator("#theme-button").click();
    await page.locator("#save-button").click();
    await expect(page.locator("#toast-region")).toContainText("Workspace saved locally");
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.locator("html")).toHaveAttribute("data-workbench-ready", "true");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  });

  test("applies the chart grid opacity setting through the real chart theme", async ({ page }) => {
    await page.goto(route, { waitUntil: "networkidle" });
    await page.locator("#settings-button").click();
    await page.locator('[data-chart-settings-tab="appearance"]').click();
    await page.locator("#grid-opacity").fill("28");
    await page.locator("#apply-settings").click();
    await expect.poll(() => page.evaluate(() => window.__openklineDemo.state.gridOpacity)).toBe(28);
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.locator("html")).toHaveAttribute("data-workbench-ready", "true");
    await expect.poll(() => page.evaluate(() => window.__openklineDemo.state.gridOpacity)).toBe(28);
  });

  test("keeps comparison, templates, and eraser controls connected to chart state", async ({ page }, testInfo) => {
    test.skip(test.info().project.name === "mobile-chrome", "Comparison and workspace-template controls are desktop-only in this Workbench layout");
    if (testInfo.project.name === "mobile-safari") await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(route, { waitUntil: "networkidle" });

    await page.locator("#compare-button").click();
    await page.locator('[data-dialog-symbol="ETHUSDT"]').click();
    await expect(page.locator("#chart-comparison")).toBeVisible();
    await expect(page.locator("#chart-comparison-symbol")).toHaveText("ETHUSDT");
    await page.locator("#clear-comparison").click();
    await expect(page.locator("#chart-comparison")).toBeHidden();

    await page.locator("#templates-button").click();
    await page.locator('[data-template="trend-momentum"]').click();
    await page.locator("#indicators-button").click();
    await expect(page.locator("#indicator-results .indicator-row").filter({ hasText: "Active" })).toHaveCount(2);
    await page.locator("#indicator-dialog .modal-close").click();

    await page.locator("[data-group=trend]").click();
    await page.locator('.drawing-menu [data-start-tool="trend-line"]').click();
    await clickPrimaryChartPane(page, 0.28, 0.34);
    await clickPrimaryChartPane(page, 0.76, 0.66);
    await page.locator("[data-tool=eraser]").click();
    await clickPrimaryChartPane(page, 0.52, 0.5);
    await page.locator('[data-panel="objects"]').click();
    await expect(page.locator(".object-item")).toHaveCount(0);
  });

  test("keeps the compact workspace entry point connected to the workspace menu", async ({ page }) => {
    await page.goto(route, { waitUntil: "networkidle" });
    await expect(page.locator("html")).toHaveAttribute("data-workbench-ready", "true");
    await page.locator("#workspace-menu-button").click();
    await expect(page.locator('[data-floating-menu="more"]')).toContainText("Workspace library");
    await page.keyboard.press("Escape");
    await expect(page.locator('[data-floating-menu="more"]')).toHaveCount(0);
  });

  test("keeps the workspace usable on mobile without horizontal overflow", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(route, { waitUntil: "networkidle" });
    await expect(page.locator("#right-sidebar")).not.toHaveClass(/mobile-open/);
    await page.locator("#sidebar-toggle-button").click();
    await expect(page.locator("#right-sidebar")).toHaveClass(/mobile-open/);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    await page.locator("#sidebar-collapse").click();
    await expect(page.locator("#right-sidebar")).not.toHaveClass(/mobile-open/);
  });

  test("resizes and persists the desktop right sidebar", async ({ page }, testInfo) => {
    test.skip(test.info().project.name === "mobile-chrome", "Sidebar resizing is a desktop interaction; mobile sidebar access is covered separately");
    if (testInfo.project.name === "mobile-safari") await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(route, { waitUntil: "networkidle" });
    const sidebar = page.locator("#right-sidebar");
    const handle = page.locator("#sidebar-resizer");
    await expect(handle).toBeVisible();
    const initialWidth = await sidebar.evaluate((element) => element.getBoundingClientRect().width);
    await handle.focus();
    await page.keyboard.press("ArrowLeft");
    const expandedWidth = await sidebar.evaluate((element) => element.getBoundingClientRect().width);
    expect(expandedWidth).toBeGreaterThan(initialWidth);
    await expect(handle).toHaveAttribute("aria-valuenow", String(Math.round(expandedWidth)));
    await page.waitForTimeout(650);
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.locator("html")).toHaveAttribute("data-workbench-ready", "true");
    const restoredWidth = await sidebar.evaluate((element) => element.getBoundingClientRect().width);
    expect(Math.abs(restoredWidth - expandedWidth)).toBeLessThanOrEqual(1);
    const handleBox = await handle.boundingBox();
    expect(handleBox).not.toBeNull();
    await page.mouse.move((handleBox?.x ?? 0) + 4, (handleBox?.y ?? 0) + 160);
    await page.mouse.down();
    await page.mouse.move((handleBox?.x ?? 0) - 48, (handleBox?.y ?? 0) + 160, { steps: 4 });
    await page.mouse.up();
    const draggedWidth = await sidebar.evaluate((element) => element.getBoundingClientRect().width);
    expect(draggedWidth).toBeGreaterThan(restoredWidth);
    await handle.focus();
    await page.keyboard.press("Home");
    await expect(handle).toHaveAttribute("aria-valuenow", "286");
    await page.keyboard.press("End");
    await expect(handle).toHaveAttribute("aria-valuenow", "480");
    await page.keyboard.press("Enter");
    const resetWidth = await sidebar.evaluate((element) => element.getBoundingClientRect().width);
    expect(Math.abs(resetWidth - 348)).toBeLessThanOrEqual(1);
  });

  test("moves the price viewport vertically without mutating candles or drawing anchors", async ({ page }) => {
    await page.goto(route, { waitUntil: "networkidle" });
    const before = await page.evaluate(() => {
      const demo = window.__openklineDemo;
      const drawing = demo.chart.addDrawing("trend-line", {
        points: [
          { time: demo.candles[20]!.time, price: demo.candles[20]!.close },
          { time: demo.candles[60]!.time, price: demo.candles[60]!.close },
        ],
      });
      const canvas = document.querySelector<HTMLCanvasElement>("#chart-host canvas")!.getBoundingClientRect();
      return {
        canvas: { left: canvas.left, top: canvas.top },
        pane: demo.chart.getPrimaryDrawingPaneBounds(),
        close: demo.candles.at(-1)!.close,
        points: drawing.getSnapshot().points,
        autoScale: demo.chart.getPriceScaleOptions().autoScale,
      };
    });
    const x = before.canvas.left + (before.pane.left + before.pane.right) / 2;
    const y = before.canvas.top + (before.pane.top + before.pane.bottom) / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + 70, { steps: 4 });
    await page.mouse.up();
    const after = await page.evaluate(() => {
      const demo = window.__openklineDemo;
      return {
        close: demo.candles.at(-1)!.close,
        points: demo.chart.getDrawings()[0]!.points,
        autoScale: demo.chart.getPriceScaleOptions().autoScale,
        range: demo.chart.getPriceScaleOptions().range,
      };
    });
    expect(after.close).toBe(before.close);
    expect(after.points).toEqual(before.points);
    expect(after.autoScale).toBe(false);
    expect(after.range).toBeDefined();
    await page.evaluate(() => window.__openklineDemo.chart.resetPriceScale());
    await expect.poll(() => page.evaluate(() => window.__openklineDemo.chart.getPriceScaleOptions().autoScale)).toBe(true);
  });

  test("resizes the price and time axes independently", async ({ page }) => {
    await page.goto(route, { waitUntil: "networkidle" });
    const geometry = await page.evaluate(() => {
      const canvas = document.querySelector<HTMLCanvasElement>("#chart-host canvas")!.getBoundingClientRect();
      const pane = window.__openklineDemo.chart.getPrimaryDrawingPaneBounds();
      return { canvas: { left: canvas.left, top: canvas.top }, pane };
    });
    const priceX = geometry.canvas.left + geometry.pane.left / 2;
    const priceY = geometry.canvas.top + (geometry.pane.top + geometry.pane.bottom) / 2;
    const initialPrice = await page.evaluate(() => window.__openklineDemo.chart.getPriceScaleOptions());
    await page.mouse.move(priceX, priceY);
    await page.mouse.down();
    await page.mouse.move(priceX, priceY - 60, { steps: 4 });
    await page.mouse.up();
    const scaledPrice = await page.evaluate(() => window.__openklineDemo.chart.getPriceScaleOptions());
    expect(scaledPrice.autoScale).toBe(false);
    expect(scaledPrice.range).not.toEqual(initialPrice.range);

    await page.evaluate(() => window.__openklineDemo.chart.resetPriceScale());
    const initialTime = await page.evaluate(() => window.__openklineDemo.chart.getVisibleRange());
    const timeX = geometry.canvas.left + (geometry.pane.left + geometry.pane.right) / 2;
    const timeY = geometry.canvas.top + geometry.pane.chartHeight - 12;
    await page.mouse.move(timeX, timeY);
    await page.mouse.down();
    await page.mouse.move(timeX + 100, timeY, { steps: 4 });
    await page.mouse.up();
    const scaledTime = await page.evaluate(() => window.__openklineDemo.chart.getVisibleRange());
    expect(scaledTime.to - scaledTime.from).not.toBe(initialTime.to - initialTime.from);
  });

  test("switches real price-scale modes and exposes the price-axis menu", async ({ page }) => {
    await page.goto(route, { waitUntil: "networkidle" });
    const initialClose = await page.evaluate(() => window.__openklineDemo.candles.at(-1)!.close);
    for (const [button, mode] of [["Log", "logarithmic"], ["Percent", "percentage"], ["Indexed 100", "indexed"], ["Regular", "linear"]] as const) {
      await page.locator("#scale-button").click();
      await expect(page.locator("#scale-button")).toHaveText(button);
      await expect.poll(() => page.evaluate(() => window.__openklineDemo.chart.getPriceScaleState().activeMode)).toBe(mode);
    }
    expect(await page.evaluate(() => window.__openklineDemo.candles.at(-1)!.close)).toBe(initialClose);

    const geometry = await page.evaluate(() => {
      const canvas = document.querySelector<HTMLCanvasElement>("#chart-host canvas")!.getBoundingClientRect();
      const pane = window.__openklineDemo.chart.getPrimaryDrawingPaneBounds();
      return { x: canvas.left + pane.left / 2, y: canvas.top + (pane.top + pane.bottom) / 2 };
    });
    await page.mouse.click(geometry.x, geometry.y, { button: "right" });
    await expect.poll(() => page.locator("#price-scale-context-actions").evaluate((element) => !(element as HTMLElement).hidden)).toBe(true);
    await page.locator('[data-scale-mode="logarithmic"]').click();
    await expect.poll(() => page.evaluate(() => window.__openklineDemo.chart.getPriceScaleState().activeMode)).toBe("logarithmic");
  });

  test("connects Auto, Fit, and Reset controls to the real viewport engine", async ({ page }, testInfo) => {
    test.skip(test.info().project.name === "mobile-chrome", "Desktop header viewport controls are collapsed in the mobile layout");
    if (testInfo.project.name === "mobile-safari") await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(route, { waitUntil: "networkidle" });
    await page.waitForFunction(() => Boolean((globalThis as { __openklineChartWorkbenchChart?: unknown }).__openklineChartWorkbenchChart));
    const initial = await page.evaluate(() => {
      const chart = (globalThis as unknown as {
        __openklineChartWorkbenchChart: {
          getData(): unknown[];
          getViewportState(): { visibleCount: number; priceScale: { autoScale: boolean } };
        };
      }).__openklineChartWorkbenchChart;
      return { length: chart.getData().length, viewport: chart.getViewportState() };
    });
    await page.evaluate(() => (globalThis as unknown as { __openklineChartWorkbenchChart: { setVerticalZoom(scale: number): void } }).__openklineChartWorkbenchChart.setVerticalZoom(0.5));
    await page.locator("#auto-scale-button").click();
    const auto = await page.evaluate(() => (globalThis as unknown as { __openklineChartWorkbenchChart: { getViewportState(): { priceScale: { autoScale: boolean } } } }).__openklineChartWorkbenchChart.getViewportState());
    expect(auto.priceScale.autoScale).toBe(true);

    await page.locator("#fit-button").click();
    const fit = await page.evaluate(() => {
      const chart = (globalThis as unknown as { __openklineChartWorkbenchChart: { getVisibleRange(): { from: number; to: number }; getViewportState(): { priceScale: { autoScale: boolean } } } }).__openklineChartWorkbenchChart;
      return { range: chart.getVisibleRange(), auto: chart.getViewportState().priceScale.autoScale };
    });
    expect(fit.range).toEqual({ from: 0, to: initial.length });
    expect(fit.auto).toBe(true);

    await page.locator("#reset-view-button").click();
    const reset = await page.evaluate(() => (globalThis as unknown as { __openklineChartWorkbenchChart: { getViewportState(): { visibleCount: number; priceScale: { autoScale: boolean } } } }).__openklineChartWorkbenchChart.getViewportState());
    expect(reset.visibleCount).toBeLessThanOrEqual(initial.viewport.visibleCount);
    expect(reset.priceScale.autoScale).toBe(true);
  });

  test("exposes the professional drawing toolbar, settings tabs, and multi-select object actions", async ({ page }, testInfo) => {
    await page.goto(route, { waitUntil: "networkidle" });
    await page.locator("[data-group=trend]").click();
    await page.locator('.drawing-menu [data-start-tool="trend-line"]').click();
    await clickPrimaryChartPane(page, 0.28, 0.34);
    await clickPrimaryChartPane(page, 0.76, 0.66);
    await expect(page.locator("#drawing-floating-toolbar")).toBeVisible();
    await page.locator("[data-toolbar-settings]").click();
    await expect(page.locator("#drawing-settings-dialog")).toBeVisible();
    await page.locator('[data-drawing-settings-tab="style"]').click();
    await expect(page.locator("[data-setting-line-style]")).toBeVisible();
    await page.locator('[data-drawing-settings-tab="inputs"]').click();
    await page.locator("[data-setting-name]").fill("Primary trend");
    await page.locator("#apply-drawing-settings").click();
    if (await page.evaluate(() => innerWidth <= 820)) await page.locator("#sidebar-toggle-button").click();
    await page.locator('[data-panel="objects"]').click();
    await expect(page.locator(".object-item")).toContainText("Primary trend");
    await page.locator("[data-multi-select]").check();
    await expect(page.locator(".panel-heading")).toContainText("1 selected");
    if (testInfo.project.name === "chromium") {
      await page.screenshot({ path: testInfo.outputPath("drawing-object-tree-selected-desktop.png"), animations: "disabled" });
    }
  });

  test("renders the complete Core drawing catalog through unclipped delegated menus", async ({ page }, testInfo) => {
    await page.goto(route, { waitUntil: "networkidle" });
    await page.waitForFunction(() => Boolean(window.__openklineChartWorkbenchChart));
    const catalog: Array<{ type: string }> = await page.evaluate(() => window.__openklineChartWorkbenchChart.getDrawingTools().filter((tool: { aliasOf?: string }) => tool.aliasOf === undefined).map((tool: { type: string }) => ({ type: tool.type })));
    expect(catalog.length).toBe(96);
    const groupByTool = new Map<string, string>();
    const groups = await page.locator("#drawing-groups [data-group]").evaluateAll((buttons) => buttons.map((button) => (button as HTMLElement).dataset.group ?? ""));
    for (const category of groups) {
      const group = page.locator("[data-group=\"" + category + "\"]");
      await group.click();
      const menu = page.locator("#drawing-menu-root .drawing-menu");
      await expect(menu).toBeVisible();
      expect(await menu.evaluate((element) => element.parentElement?.id)).toBe("drawing-menu-root");
      const menuTypes = await menu.locator("[data-start-tool]").evaluateAll((buttons) => buttons.map((button) => (button as HTMLElement).dataset.startTool));
      for (const type of menuTypes) if (type !== undefined) groupByTool.set(type, category);
      const box = await menu.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.y).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(await page.evaluate(() => window.innerWidth));
      if (testInfo.project.name === "chromium") {
        await page.screenshot({ path: testInfo.outputPath(`drawing-category-${category}-desktop.png`), animations: "disabled" });
      }
      await page.keyboard.press("Escape");
    }
    expect(new Set(groupByTool.keys())).toEqual(new Set(catalog.map((tool) => tool.type)));
    await expect(page.locator("[data-dev-registered-count]")).toHaveText("99");
    await expect(page.locator("[data-dev-ui-count]")).toHaveText("96");
    await expect(page.locator("[data-dev-missing-ui]")).toHaveText("none");
    await expect(page.locator("[data-dev-missing-core]")).toHaveText("none");
  });

  test("does not duplicate delegated tool activation after repeated menu opens", async ({ page }) => {
    await page.goto(route, { waitUntil: "networkidle" });
    await page.evaluate(() => {
      const chart = window.__openklineChartWorkbenchChart;
      let activations = 0;
      chart.subscribe("toolActivation", (event: { active: boolean; type: string }) => {
        if (event.active && event.type === "trend-line") activations += 1;
      });
      (window as unknown as { __drawingActivationCount: () => number }).__drawingActivationCount = () => activations;
    });
    for (let index = 0; index < 5; index += 1) {
      await page.locator("[data-group=trend]").click();
      await page.keyboard.press("Escape");
    }
    await page.locator("[data-group=trend]").click();
    await page.locator('.drawing-menu [data-start-tool="trend-line"]').click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { __drawingActivationCount: () => number }).__drawingActivationCount())).toBe(1);
    await expect.poll(() => page.evaluate(() => window.__openklineChartWorkbenchChart.getActiveDrawingTool())).toBe("trend-line");
    await page.keyboard.press("Escape");
  });

  test("arbitrates crosshair, drawing anchors, keep-drawing, and magnet modes", async ({ page }) => {
    await page.goto(route, { waitUntil: "networkidle" });
    await page.evaluate(() => {
      const chart = window.__openklineChartWorkbenchChart;
      chart.setDrawingCursorMode("crosshair");
      chart.startDrawing("trend-line");
    });
    await clickPrimaryChartPane(page, 0.22, 0.3);
    const firstAnchorState = await page.evaluate(() => ({ active: window.__openklineChartWorkbenchChart.getActiveDrawingTool(), count: window.__openklineChartWorkbenchChart.getDrawings().length }));
    await clickPrimaryChartPane(page, 0.78, 0.7);
    const completedState = await page.evaluate(() => ({ active: window.__openklineChartWorkbenchChart.getActiveDrawingTool(), count: window.__openklineChartWorkbenchChart.getDrawings().length, mode: window.__openklineChartWorkbenchChart.getDrawingCursorMode() }));
    expect(firstAnchorState).toMatchObject({ active: "trend-line", count: 0 });
    expect(completedState).toMatchObject({ active: null, count: 1, mode: "cursor" });
    await expect.poll(() => page.evaluate(() => window.__openklineChartWorkbenchChart.getDrawings().length)).toBe(1);

    await page.locator("#keep-drawing-button").click();
    await expect.poll(() => page.evaluate(() => window.__openklineChartWorkbenchChart.getDrawingWorkspaceState().keepDrawing)).toBe(true);
    await page.locator("#magnet-button").click();
    await expect.poll(() => page.evaluate(() => window.__openklineChartWorkbenchChart.getDrawingWorkspaceState().snapMode)).toBe("weak");
    await page.locator("#magnet-button").click();
    await expect.poll(() => page.evaluate(() => window.__openklineChartWorkbenchChart.getDrawingWorkspaceState().snapMode)).toBe("strong");
    await page.locator("#repeat-drawing-button").click();
    await expect.poll(() => page.evaluate(() => window.__openklineChartWorkbenchChart.getActiveDrawingTool())).toBe("trend-line");
    await page.keyboard.press("Escape");
  });

  test("creates every canonical drawing through its rendered toolbar workflow", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile-safari", "The 96-tool exhaustive pointer matrix is covered in desktop engines; mobile engines use representative touch workflows");
    test.setTimeout(120_000);
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    const requestFailures: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("console", (message) => { if (message.type() === "error") consoleErrors.push(message.text()); });
    page.on("requestfailed", (request) => requestFailures.push(`${request.method()} ${request.url()}: ${request.failure()?.errorText ?? "unknown"}`));
    await page.goto(route, { waitUntil: "networkidle" });
    try {
      await page.waitForFunction(() => Boolean((globalThis as { __openklineChartWorkbenchChart?: unknown }).__openklineChartWorkbenchChart), undefined, { timeout: 15_000 });
    } catch (error) {
      const state = await page.evaluate(() => ({
        readyState: document.readyState,
        modules: Array.from(document.querySelectorAll<HTMLScriptElement>("script[type=module]"), (script) => ({ src: script.src, ready: script.dataset.ready ?? null })),
        hostChildren: document.querySelector("#chart-host")?.childElementCount ?? -1,
        canvasCount: document.querySelectorAll("#chart-host canvas").length,
      }));
      console.log(`WORKBENCH_DRAWING_CATALOG_MOUNT_FAILURE=${JSON.stringify({ state, pageErrors, consoleErrors, requestFailures })}`);
      throw error;
    }
    const tools: Array<{ type: string; minPoints: number; maxPoints: number; anchorCreation?: string }> = await page.evaluate(() => window.__openklineChartWorkbenchChart.getDrawingTools()
      .filter((tool: { aliasOf?: string }) => tool.aliasOf === undefined)
      .map((tool: { type: string; minPoints: number; maxPoints: number; anchorCreation?: string }) => ({ type: tool.type, minPoints: tool.minPoints, maxPoints: tool.maxPoints, anchorCreation: tool.anchorCreation })));
    expect(tools).toHaveLength(96);
    await page.evaluate(() => {
      const chart = window.__openklineChartWorkbenchChart;
      chart.setDrawingSnapMode("none");
      chart.setDrawingKeepActive(false);
    });
    const canvas = page.locator("#chart-host canvas");
    const groupByTool = new Map<string, string>();
    const groups = await page.locator("#drawing-groups [data-group]").evaluateAll((buttons) => buttons.map((button) => (button as HTMLElement).dataset.group ?? ""));
    for (const category of groups) {
      await page.locator(`[data-group="${category}"]`).click();
      const types = await page.locator(".drawing-menu [data-start-tool]").evaluateAll((buttons) => buttons.map((button) => (button as HTMLElement).dataset.startTool));
      for (const type of types) if (type !== undefined) groupByTool.set(type, category);
      await page.keyboard.press("Escape");
    }
    expect(new Set(groupByTool.keys())).toEqual(new Set(tools.map((tool) => tool.type)));
    const positions = await page.evaluate(() => {
      const canvas = document.querySelector<HTMLCanvasElement>("#chart-host canvas")!.getBoundingClientRect();
      const pane = window.__openklineChartWorkbenchChart.getPrimaryDrawingPaneBounds();
      const x = [0.12, 0.24, 0.36, 0.48, 0.60, 0.72, 0.82, 0.90].map((ratio) => canvas.left + pane.left + (pane.right - pane.left) * ratio);
      const y = [0.20, 0.32, 0.44, 0.56, 0.68, 0.78, 0.30, 0.62].map((ratio) => canvas.top + pane.top + (pane.bottom - pane.top) * ratio);
      return x.map((value, index) => ({ x: value, y: y[index]! }));
    });

    for (const tool of tools) {
      await test.step(tool.type, async () => {
        const category = groupByTool.get(tool.type);
        expect(category, `missing rendered drawing group for ${tool.type}`).toBeDefined();
        await page.locator(`[data-group="${category}"]`).click();
        await page.locator(`.drawing-menu [data-start-tool="${tool.type}"]`).click();
        await expect.poll(() => page.evaluate(() => window.__openklineChartWorkbenchChart.getActiveDrawingTool())).toBe(tool.type);
        if (tool.anchorCreation === "freehand") {
          await page.mouse.move(positions[0]!.x, positions[0]!.y);
          await page.mouse.down();
          for (const position of positions.slice(1, 3)) await page.mouse.move(position!.x, position!.y, { steps: 2 });
          await page.mouse.up();
        } else {
          const anchorPositions = tool.type === "long-position"
            ? [positions[3]!, positions[4]!, positions[1]!]
            : tool.type === "short-position"
              ? [positions[2]!, positions[1]!, positions[4]!]
              : tool.type === "risk-reward"
                ? [positions[3]!, positions[4]!, positions[1]!]
              : positions.slice(0, tool.minPoints);
          for (const position of anchorPositions) await page.mouse.click(position!.x, position!.y);
          if (tool.maxPoints > tool.minPoints) {
            await canvas.focus();
            await page.keyboard.press("Enter");
          }
        }
        await expect.poll(() => page.evaluate(() => window.__openklineChartWorkbenchChart.getDrawings().length)).toBe(1);
        await page.locator("[data-toolbar-settings]").click();
        await page.locator('[data-drawing-settings-tab="style"]').click();
        await page.locator("[data-setting-color]").fill("#ff00aa");
        await page.locator("#apply-drawing-settings").click();
        const result = await page.evaluate(() => {
          const chart = window.__openklineChartWorkbenchChart;
          const drawing = chart.getDrawings()[0];
          if (drawing === undefined) return null;
          const renderItem = chart.getDrawingRenderItems().find((item: { snapshot: { id: string } }) => item.snapshot.id === drawing.id);
          return {
            id: drawing.id,
            type: drawing.type,
            pointCount: drawing.points.length,
            selected: chart.getSelectedDrawingId() === drawing.id,
            geometryCount: renderItem?.geometries.length ?? 0,
            color: drawing.style.color,
          };
        });
        expect(result?.type).toBe(tool.type);
        expect(result?.pointCount).toBeGreaterThanOrEqual(tool.minPoints);
        expect(result?.selected).toBe(true);
        expect(result?.geometryCount).toBeGreaterThan(0);
        expect(result?.color).toBe("#ff00aa");
        await page.evaluate((id) => window.__openklineChartWorkbenchChart.removeDrawing(id), result!.id);
        await expect.poll(() => page.evaluate(() => window.__openklineChartWorkbenchChart.getDrawings().length)).toBe(0);
      });
    }
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("mobile touch creates a drawing through the scrollable tool rail", async ({ page }, testInfo) => {
    test.skip(!testInfo.project.name.startsWith("mobile-"), "This case verifies touch interaction in mobile browser emulation");
    await page.goto(route, { waitUntil: "networkidle" });
    await expect(page.locator("#chart-host canvas")).toHaveCount(1);
    const trend = page.locator('[data-group="trend"]');
    const railLayout = await page.evaluate(() => {
      const rail = document.querySelector<HTMLElement>(".left-rail")!;
      const groups = document.querySelector<HTMLElement>("#drawing-groups")!;
      const footer = document.querySelector<HTMLElement>(".rail-footer")!;
      return {
        groupsCanScroll: groups.scrollHeight > groups.clientHeight && groups.clientHeight > 0,
        groupsDoNotOverlapFooter: groups.getBoundingClientRect().bottom <= footer.getBoundingClientRect().top + 1,
        footerFitsRail: footer.getBoundingClientRect().bottom <= rail.getBoundingClientRect().bottom + 1,
      };
    });
    expect(railLayout).toEqual({ groupsCanScroll: true, groupsDoNotOverlapFooter: true, footerFitsRail: true });
    await trend.scrollIntoViewIfNeeded();
    await trend.tap();
    const tool = page.locator('.drawing-menu [data-start-tool="trend-line"]');
    await expect(tool).toBeVisible();
    await tool.tap();
    const positions = await page.evaluate(() => {
      const canvas = document.querySelector<HTMLCanvasElement>("#chart-host canvas");
      const pane = window.__openklineChartWorkbenchChart.getPrimaryDrawingPaneBounds();
      if (canvas === null || pane === null) throw new Error("Chart drawing pane is unavailable");
      const rect = canvas.getBoundingClientRect();
      return [0.32, 0.68].map((ratio) => ({
        x: rect.left + pane.left + (pane.right - pane.left) * ratio,
        y: rect.top + pane.top + (pane.bottom - pane.top) * 0.5,
      }));
    });
    await page.touchscreen.tap(positions[0]!.x, positions[0]!.y);
    await page.touchscreen.tap(positions[1]!.x, positions[1]!.y);
    await expect.poll(() => page.evaluate(() => window.__openklineChartWorkbenchChart.getDrawings().length)).toBe(1);
    const type = await page.evaluate(() => window.__openklineChartWorkbenchChart.getDrawings()[0]?.type);
    expect(type).toBe("trend-line");
  });

  test("keeps settings drafts across tabs and applies coordinate/style edits as one commit", async ({ page }) => {
    await page.goto(route, { waitUntil: "networkidle" });
    await page.locator("[data-group=trend]").click();
    await page.locator('.drawing-menu [data-start-tool="trend-line"]').click();
    await clickPrimaryChartPane(page, 0.28, 0.34);
    await clickPrimaryChartPane(page, 0.76, 0.66);
    await page.locator("[data-toolbar-settings]").click();
    await page.locator('[data-drawing-settings-tab="coordinates"]').click();
    await page.locator('[data-setting-point-time="0"]').fill("123");
    await page.locator('[data-setting-point-price="0"]').fill("456.5");
    await page.locator('[data-drawing-settings-tab="style"]').click();
    await page.locator("[data-setting-color]").fill("#ff00aa");
    await page.locator('[data-drawing-settings-tab="coordinates"]').click();
    await expect(page.locator('[data-setting-point-time="0"]')).toHaveValue("123");
    await expect(page.locator('[data-setting-point-price="0"]')).toHaveValue("456.5");
    await page.locator('[data-drawing-settings-tab="inputs"]').click();
    await page.locator("[data-setting-name]").fill("Edited trend");
    await page.locator("#apply-drawing-settings").click();
    const snapshot = await page.evaluate(() => window.__openklineChartWorkbenchChart.getDrawings()[0]);
    expect(snapshot.name).toBe("Edited trend");
    expect(snapshot.points[0]).toEqual({ time: 123, price: 456.5 });
    expect(snapshot.style.color).toBe("#ff00aa");
  });

  test("cancels drawing drafts and restores committed objects after reload", async ({ page }) => {
    await page.goto(route, { waitUntil: "networkidle" });
    await page.locator("[data-group=trend]").click();
    await page.locator('.drawing-menu [data-start-tool="trend-line"]').click();
    await clickPrimaryChartPane(page, 0.28, 0.34);
    await clickPrimaryChartPane(page, 0.76, 0.66);
    await page.locator("[data-toolbar-settings]").click();
    await page.locator("[data-setting-name]").fill("Discarded draft");
    await page.keyboard.press("Escape");
    await expect(page.locator("#drawing-settings-dialog")).toBeHidden();
    let snapshot = await page.evaluate(() => window.__openklineChartWorkbenchChart.getDrawings()[0]);
    expect(snapshot.name).toBeUndefined();

    await page.locator("[data-toolbar-settings]").click();
    await page.locator("[data-setting-name]").fill("Persisted trend");
    await page.locator("#apply-drawing-settings").click();
    await page.locator("#save-button").click();
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.locator("html")).toHaveAttribute("data-workbench-ready", "true");
    if (await page.evaluate(() => innerWidth <= 820)) await page.locator("#sidebar-toggle-button").click();
    await page.locator('[data-panel="objects"]').click();
    await expect(page.locator(".object-item")).toContainText("Persisted trend");
    snapshot = await page.evaluate(() => window.__openklineChartWorkbenchChart.getDrawings()[0]);
    expect(snapshot.name).toBe("Persisted trend");
  });

  test("exposes build provenance in the development server and diagnostic panel", async ({ page, request }) => {
    await page.goto(route, { waitUntil: "networkidle" });
    const response = await request.get("/__openkline/diagnostics");
    expect(response.ok()).toBe(true);
    const diagnostics = await response.json();
    expect(diagnostics.gitSha).toMatch(/^[0-9a-f]{40}$/);
    expect(diagnostics.coreBuildIdentifier).toContain("openkline-core@");
    expect(response.headers()["cache-control"]).toContain("no-store");
    await expect(page.locator("[data-dev-core-build]")).not.toHaveText("loading…");
  });
});
