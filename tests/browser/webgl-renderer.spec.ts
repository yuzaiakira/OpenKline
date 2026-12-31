import { expect, test } from "@playwright/test";

async function webgl2Available(page: import("@playwright/test").Page, needsLossExtension = false): Promise<boolean> {
  return page.evaluate((requiresLossExtension) => {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("webgl2");
    return context !== null && (!requiresLossExtension || context.getExtension("WEBGL_lose_context") !== null);
  }, needsLossExtension);
}

test("WebGL2 batches all built-in series and keeps crosshair rendering on the Canvas2D overlay", async ({ page }) => {
  await page.goto("/examples/vanilla/index.html");
  test.skip(!(await webgl2Available(page)), "This browser environment has no WebGL2 context; the separate Canvas2D fallback test still runs.");
  const result = await page.evaluate(async () => {
    const { createChart } = await import("../../dist/src/index.js");
    const { withRendererModeOverride, getInternalRendererControl } = await import("../../dist/src/renderer/renderer-factory.js");
    const host = document.createElement("div");
    host.style.width = "720px";
    host.style.height = "420px";
    document.body.appendChild(host);
    const chart = withRendererModeOverride(host, "webgl2", () => createChart(host, { autoSize: false, width: 720, height: 420 }));
    const data = Array.from({ length: 240 }, (_, index) => {
      const time = 1_700_000_000_000 + index * 60_000;
      const open = 100 + Math.sin(index / 8) * 8 + index * 0.02;
      const close = open + Math.cos(index / 5) * 3;
      return { time, open, high: Math.max(open, close) + 2, low: Math.min(open, close) - 2, close, volume: 100 + index };
    });
    chart.setData(data);
    chart.addOhlcSeries().setData(data);
    chart.addHollowCandlestickSeries().setData(data);
    chart.addHeikinAshiSeries().setData(data);
    chart.addLineSeries().setData(data.map((bar) => ({ time: bar.time, value: bar.close })));
    chart.addAreaSeries().setData(data.map((bar) => ({ time: bar.time, value: bar.close })));
    chart.addBaselineSeries({ style: { baseline: 102, aboveFillOpacity: 0.2, belowFillOpacity: 0.12 } }).setData(data.map((bar) => ({ time: bar.time, value: bar.close })));
    const volumePane = chart.addPane({ id: "gpu-volume", height: 96 });
    chart.addVolumeSeries({ pane: volumePane.id }).setData(data.map((bar, index) => ({ time: bar.time, value: index % 4 === 0 ? -bar.volume : bar.volume, ...(index % 9 === 0 ? { color: "#7755cc" } : {}) })));
    chart.addHistogramSeries({ pane: volumePane.id }).setData(data.map((bar, index) => ({ time: bar.time, value: index % 4 === 0 ? -bar.volume : bar.volume })));
    chart.addIndicator("EMA", { period: 10, pane: "main" });
    const control = getInternalRendererControl(host)!;
    const beforeUnchangedPaneUpdate = control.diagnostics;
    chart.addLineSeries({ id: "gpu-volume-line", pane: volumePane.id }).setData(data.map((bar, index) => ({ time: bar.time, value: index % 4 === 0 ? -bar.volume : bar.volume })));
    const afterUnchangedPaneUpdate = control.diagnostics;
    chart.addDrawing("trend-line", { points: [{ time: data[20]!.time, price: data[20]!.low }, { time: data[190]!.time, price: data[190]!.high }] });
    const afterDrawing = control.diagnostics;
    const first = control.diagnostics;
    const originalWrapper = host.firstElementChild;
    const countBefore = first.webgl?.renderCount ?? 0;
    chart.setCrosshairAtTime(data[120]!.time);
    const afterCrosshair = control.diagnostics;
    chart.pan(1);
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    const afterPan = control.diagnostics;
    const wrapperChildOrder = Array.from(originalWrapper?.children ?? []).map((element) => element.tagName);
    chart.destroy();
    return {
      initial: first,
      reusedUnchangedPaneGeometry: (afterUnchangedPaneUpdate.webgl?.geometryCacheHits ?? 0) > (beforeUnchangedPaneUpdate.webgl?.geometryCacheHits ?? 0),
      drawingDidNotBuildSeriesGeometry: (afterDrawing.webgl?.geometryBuildCount ?? 0) === (afterUnchangedPaneUpdate.webgl?.geometryBuildCount ?? 0),
      crosshairDidNotRenderSeries: (afterCrosshair.webgl?.renderCount ?? 0) === countBefore,
      paneDrawCalls: first.webgl?.drawCalls,
      panUpdatedGpuScene: (afterPan.webgl?.renderCount ?? 0) > countBefore,
      stableWrapperReturnedByMount: originalWrapper?.getAttribute("role") === "img",
      wrapperChildOrder,
      hostClean: host.childElementCount === 0,
    };
  });

  expect(result.initial.actualBackend).toBe("webgl2-hybrid");
  expect(result.initial.contextStatus).toBe("ready");
  expect(result.initial.supportedSeries).toHaveLength(9);
  expect(result.initial.webgl?.drawCalls).toBeGreaterThanOrEqual(2);
  expect(result.initial.webgl?.bufferAllocations).toBeGreaterThan(0);
  expect(result.reusedUnchangedPaneGeometry).toBe(true);
  expect(result.drawingDidNotBuildSeriesGeometry).toBe(true);
  expect(result.crosshairDidNotRenderSeries).toBe(true);
  expect(result.panUpdatedGpuScene).toBe(true);
  expect(result.stableWrapperReturnedByMount).toBe(true);
  expect(result.wrapperChildOrder).toEqual(["CANVAS", "CANVAS", "CANVAS"]);
  expect(result.hostClean).toBe(true);
});

test("WebGL2 submits every Task 15 added display geometry mode", async ({ page }, testInfo) => {
  await page.goto("/examples/vanilla/index.html");
  test.skip(!(await webgl2Available(page)), "This browser environment has no WebGL2 context; the Canvas2D path is verified separately.");
  const result = await page.evaluate(async () => {
    const { createChart } = await import("../../dist/src/index.js");
    const { withRendererModeOverride, getInternalRendererControl } = await import("../../dist/src/renderer/renderer-factory.js");
    const { withExperimentalRenderMode } = await import("../../dist/src/internal/experimental-series-style.js");
    const host = document.createElement("div");
    host.style.width = "720px";
    host.style.height = "420px";
    document.body.appendChild(host);
    const chart = withRendererModeOverride(host, "webgl2", () => createChart(host, { autoSize: false, width: 720, height: 420 }));
    const data = Array.from({ length: 180 }, (_, index) => {
      const time = 1_700_000_000_000 + index * 60_000;
      const open = 100 + Math.sin(index / 8) * 8 + index * 0.02;
      const close = open + Math.cos(index / 5) * 3;
      return { time, open, high: Math.max(open, close) + 2, low: Math.min(open, close) - 2, close, volume: index % 17 === 0 ? 0 : 100 + index };
    });
    chart.setData(data);
    const candleId = chart.getSeriesIds()[0]!;
    const line = chart.addLineSeries({ id: "task15-display-line" });
    line.setData(data.map((bar) => ({ time: bar.time, value: bar.close })));
    const modes = [
      ["step-line", line.id], ["line-markers", line.id], ["high-low", candleId],
      ["high-low-close", candleId], ["price-columns", candleId], ["equivolume", candleId],
    ] as const;
    const control = getInternalRendererControl(host)!;
    const measurements: Array<{ readonly mode: string; readonly builds: number; readonly uploadedBytes: number; readonly drawCalls: number }> = [];
    for (const [mode, seriesId] of modes) {
      chart.setSeriesStyle(seriesId, withExperimentalRenderMode({ visible: true }, mode));
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const state = control.diagnostics.webgl;
      measurements.push({ mode, builds: state?.geometryBuildCount ?? 0, uploadedBytes: state?.uploadedBytes ?? 0, drawCalls: state?.drawCalls ?? 0 });
    }
    (window as any).__task15DisplayChart = chart;
    host.dataset.task15DisplayStyles = "webgl2";
    return measurements;
  });
  expect(result.map((item) => item.mode)).toEqual(["step-line", "line-markers", "high-low", "high-low-close", "price-columns", "equivolume"]);
  for (const item of result) {
    expect(item.builds, item.mode).toBeGreaterThan(0);
    expect(item.uploadedBytes, item.mode).toBeGreaterThan(0);
    expect(item.drawCalls, item.mode).toBeGreaterThan(0);
  }
  await page.screenshot({ path: testInfo.outputPath("task15-display-webgl2-representative.png"), animations: "disabled" });
  await page.evaluate(() => {
    (window as any).__task15DisplayChart?.destroy();
    delete (window as any).__task15DisplayChart;
    document.querySelector("[data-task15-display-styles]")?.remove();
  });
});

test("synthetic presentation adopts updated indicator outputs without a result snapshot copy", async ({ page }) => {
  await page.goto("/examples/vanilla/index.html");
  const result = await page.evaluate(async () => {
    const { createChart } = await import("../../dist/src/index.js");
    const { ExperimentalChartPresentation } = await import("../../dist/src/experimental/chart-presentation.js");
    const host = document.createElement("div");
    host.style.width = "720px";
    host.style.height = "420px";
    document.body.appendChild(host);
    const chart = createChart(host, { autoSize: false, width: 720, height: 420 });
    const data = Array.from({ length: 60 }, (_, index) => {
      const time = 1_700_000_000_000 + index * 60_000;
      const close = 80 + Math.sin(index / 4) * 5 + index * 0.1;
      const open = close - Math.cos(index / 3) * 0.7;
      return { time, open, high: Math.max(open, close) + 1, low: Math.min(open, close) - 1, close, volume: 100 + index * 5 };
    });
    chart.setData(data);
    const indicator = chart.addIndicator("RSI", { id: "presentation-rsi", pane: "new", parameters: { period: 5 } });
    const presentation = new ExperimentalChartPresentation(chart, host, data, {
      style: "renko",
      financialSettings: { kind: "renko", brickSize: 0.5, reversalBricks: 2, showDeveloping: true },
    });
    const before = indicator.getResult();
    const latest = data.at(-1)!;
    const close = latest.close + 0.65;
    const next = { ...latest, close, high: Math.max(latest.high, close), low: Math.min(latest.low, close) };
    chart.update(next);
    presentation.adoptUpdate(next);
    const after = indicator.getResult();
    chart.setCrosshairAtTime(next.time);
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    const canvas = host.querySelector<HTMLCanvasElement>("canvas[data-openkline-synthetic='true']")!;
    const tooltip = host.querySelector<HTMLElement>(".openkline-synthetic-tooltip")!;
    const resultValue = after.outputs[0]!.points.at(-1)!.value;
    const valueText = resultValue === null ? null : resultValue.toLocaleString("en-US", { maximumFractionDigits: 6 });
    const snapshot = {
      backend: presentation.getRendererBackend(),
      outputCount: canvas.dataset.indicatorOutputCount,
      projectedPoints: canvas.dataset.indicatorProjectedPointCount,
      crosshairTime: canvas.dataset.crosshairTime,
      tooltip: tooltip.textContent,
      valueText,
      lastInputClose: chart.getData().at(-1)?.close,
      resultChanged: JSON.stringify(before.outputs) !== JSON.stringify(after.outputs),
    };
    presentation.dispose();
    chart.destroy();
    host.remove();
    return snapshot;
  });
  expect(result.backend).toBe("canvas2d");
  expect(result.outputCount).toBe("1");
  expect(Number(result.projectedPoints)).toBeGreaterThan(0);
  expect(result.crosshairTime).not.toBeUndefined();
  expect(result.tooltip).toContain("Indicators");
  expect(result.tooltip).toContain("RSI");
  expect(result.valueText).not.toBeNull();
  expect(result.tooltip).toContain(result.valueText!);
  expect(result.lastInputClose).toBeGreaterThan(0);
  expect(result.resultChanged).toBe(true);
});

test("WebGL2 initialization failure falls back on the same accessible interaction host", async ({ page }) => {
  await page.goto("/examples/vanilla/index.html");
  const result = await page.evaluate(async () => {
    const { createChart } = await import("../../dist/src/index.js");
    const { withRendererModeOverride, getInternalRendererControl } = await import("../../dist/src/renderer/renderer-factory.js");
    const host = document.createElement("div");
    host.style.width = "480px";
    host.style.height = "280px";
    document.body.appendChild(host);
    const prototype = HTMLCanvasElement.prototype;
    const originalGetContext = prototype.getContext;
    prototype.getContext = function(this: HTMLCanvasElement, type: string, ...args: unknown[]): RenderingContext | null {
      if (type === "webgl2") return null;
      return Reflect.apply(originalGetContext, this, [type, ...args]) as RenderingContext | null;
    } as unknown as typeof originalGetContext;
    let chart: ReturnType<typeof createChart>;
    try {
      chart = withRendererModeOverride(host, "webgl2", () => createChart(host, { autoSize: false, width: 480, height: 280, interaction: { crosshair: true } }));
    } finally {
      prototype.getContext = originalGetContext;
    }
    const bars = Array.from({ length: 8 }, (_, index) => ({ time: 1_700_000_000_000 + index * 60_000, open: 100, high: 110 + index, low: 98, close: 102 + index }));
    chart.setData(bars);
    let crosshairEvents = 0;
    chart.subscribe("crosshairMove", () => { crosshairEvents += 1; });
    const stableHost = host.firstElementChild as HTMLElement;
    const activeBefore = getInternalRendererControl(host)!.diagnostics;
    const rect = stableHost.getBoundingClientRect();
    stableHost.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, clientX: rect.left + rect.width * 0.7, clientY: rect.top + rect.height * 0.4 }));
    const activeAfter = getInternalRendererControl(host)!.diagnostics;
    const sameSurface = stableHost === host.firstElementChild;
    const canvasCount = host.querySelectorAll("canvas").length;
    chart.destroy();
    return {
      before: activeBefore,
      after: activeAfter,
      crosshairEvents,
      sameSurface,
      canvasCount,
      hostCleanAfterDestroy: host.childElementCount === 0,
    };
  });
  expect(result.before.actualBackend).toBe("canvas2d-fallback");
  expect(result.before.fallbackReason).toMatch(/WebGL2 initialization failed/);
  expect(result.before.hybridLayers).toEqual(["canvas2d-full-scene"]);
  expect(result.sameSurface).toBe(true);
  expect(result.crosshairEvents).toBeGreaterThan(0);
  expect(result.after.sceneRevision).toBeGreaterThanOrEqual(result.before.sceneRevision);
  expect(result.canvasCount).toBe(1);
  expect(result.hostCleanAfterDestroy).toBe(true);
});

test("partial WebGL2 resource initialization releases a created buffer before Canvas2D fallback", async ({ page }) => {
  await page.goto("/examples/vanilla/index.html");
  test.skip(!(await webgl2Available(page)), "Partial WebGL2 allocation requires an available WebGL2 context.");
  const result = await page.evaluate(async () => {
    const { createChart } = await import("../../dist/src/index.js");
    const { withRendererModeOverride, getInternalRendererControl } = await import("../../dist/src/renderer/renderer-factory.js");
    const prototype = WebGL2RenderingContext.prototype;
    const createVertexArray = prototype.createVertexArray;
    const createBuffer = prototype.createBuffer;
    const deleteBuffer = prototype.deleteBuffer;
    let allocatedBuffer: WebGLBuffer | null = null;
    let deletedPartialBuffer = false;
    prototype.createBuffer = function() {
      allocatedBuffer = createBuffer.call(this);
      return allocatedBuffer;
    };
    prototype.createVertexArray = function() { return null as unknown as WebGLVertexArrayObject; };
    prototype.deleteBuffer = function(buffer) {
      if (buffer === allocatedBuffer) deletedPartialBuffer = true;
      return deleteBuffer.call(this, buffer);
    };
    const host = document.createElement("div");
    host.style.cssText = "width: 320px; height: 220px";
    document.body.append(host);
    let chart: ReturnType<typeof createChart> | null = null;
    try {
      chart = withRendererModeOverride(host, "webgl2", () => createChart(host, { autoSize: false, width: 320, height: 220 }));
      const diagnostics = getInternalRendererControl(host)?.diagnostics;
      return { backend: diagnostics?.actualBackend, reason: diagnostics?.fallbackReason, deletedPartialBuffer, hostAttached: host.firstElementChild !== null };
    } finally {
      prototype.createVertexArray = createVertexArray;
      prototype.createBuffer = createBuffer;
      prototype.deleteBuffer = deleteBuffer;
      chart?.destroy();
      host.remove();
    }
  });
  expect(result.backend).toBe("canvas2d-fallback");
  expect(result.reason).toContain("Unable to allocate WebGL2 vertex resources");
  expect(result.deletedPartialBuffer).toBe(true);
  expect(result.hostAttached).toBe(true);
});

test("actual WebGL_lose_context loss and restoration renders the latest scene and keeps input attached", async ({ page }) => {
  await page.goto("/examples/vanilla/index.html");
  test.skip(!(await webgl2Available(page, true)), "Context-loss restoration requires WebGL2 and WEBGL_lose_context support.");
  const result = await page.evaluate(async () => {
    const { createChart } = await import("../../dist/src/index.js");
    const { withRendererModeOverride, getInternalRendererControl } = await import("../../dist/src/renderer/renderer-factory.js");
    const host = document.createElement("div");
    host.style.width = "560px";
    host.style.height = "320px";
    document.body.appendChild(host);
    const chart = withRendererModeOverride(host, "webgl2", () => createChart(host, { autoSize: false, width: 560, height: 320, interaction: { crosshair: true } }));
    const data = Array.from({ length: 64 }, (_, index) => ({ time: 1_700_000_000_000 + index * 60_000, open: 100 + index, high: 104 + index, low: 98 + index, close: 102 + index }));
    chart.setData(data);
    chart.addIndicator("SMA", { period: 5 });
    chart.addDrawing("horizontal-line", { points: [{ time: data[10]!.time, price: data[10]!.close }] });
    const control = getInternalRendererControl(host)!;
    const stableHost = host.firstElementChild as HTMLElement;
    const initiatedLoss = control.loseContext();
    const lostWaitStart = performance.now();
    while (control.diagnostics.contextStatus !== "lost" && performance.now() - lostWaitStart < 3_000) await new Promise<void>((resolve) => setTimeout(resolve, 10));
    const lostStatus = control.diagnostics.contextStatus;
    chart.pan(2);
    chart.setCrosshairAtTime(data[40]!.time);
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    const lostRevision = control.diagnostics.sceneRevision;
    const initiatedRestore = control.restoreContext();
    const restoreWaitStart = performance.now();
    while (control.diagnostics.contextStatus !== "ready" && control.diagnostics.actualBackend !== "canvas2d-fallback" && performance.now() - restoreWaitStart < 5_000) await new Promise<void>((resolve) => setTimeout(resolve, 10));
    const after = control.diagnostics;
    let crosshairEvents = 0;
    chart.subscribe("crosshairMove", () => { crosshairEvents += 1; });
    const rect = stableHost.getBoundingClientRect();
    stableHost.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, clientX: rect.left + rect.width * 0.6, clientY: rect.top + rect.height * 0.4 }));
    const stableHostPreserved = stableHost.isConnected && stableHost.getAttribute("role") === "img";
    chart.destroy();
    return { initiatedLoss, lostStatus, lostRevision, initiatedRestore, after, crosshairEvents, stableHostPreserved };
  });
  expect(result.initiatedLoss).toBe(true);
  expect(result.lostStatus).toBe("lost");
  expect(result.initiatedRestore).toBe(true);
  expect(result.after.actualBackend).toBe("webgl2-hybrid");
  expect(result.after.contextStatus).toBe("ready");
  expect(result.after.webgl?.resourceSetCount).toBeGreaterThanOrEqual(2);
  expect(result.after.sceneRevision).toBeGreaterThanOrEqual(result.lostRevision);
  expect(result.crosshairEvents).toBeGreaterThan(0);
  expect(result.stableHostPreserved).toBe(true);
});

test("failed shader recreation after actual context loss falls back without replacing the interaction host", async ({ page }) => {
  await page.goto("/examples/vanilla/index.html");
  test.skip(!(await webgl2Available(page, true)), "Shader recreation after context loss requires WebGL2 and WEBGL_lose_context support.");
  const result = await page.evaluate(async () => {
    const { createChart } = await import("../../dist/src/index.js");
    const { withRendererModeOverride, getInternalRendererControl } = await import("../../dist/src/renderer/renderer-factory.js");
    const host = document.createElement("div");
    host.style.width = "480px";
    host.style.height = "280px";
    document.body.appendChild(host);
    const chart = withRendererModeOverride(host, "webgl2", () => createChart(host, { autoSize: false, width: 480, height: 280, interaction: { crosshair: true } }));
    chart.setData([{ time: 1_700_000_000_000, open: 100, high: 104, low: 98, close: 102 }]);
    const control = getInternalRendererControl(host)!;
    const stableHost = host.firstElementChild as HTMLElement;
    const webglCanvas = host.querySelectorAll("canvas")[1]!;
    const gl = webglCanvas.getContext("webgl2")!;
    gl.shaderSource = () => undefined;
    control.loseContext();
    const lostStart = performance.now();
    while (control.diagnostics.contextStatus !== "lost" && performance.now() - lostStart < 3_000) await new Promise<void>((resolve) => setTimeout(resolve, 10));
    const restoreRequested = control.restoreContext();
    const fallbackStart = performance.now();
    while (control.diagnostics.actualBackend !== "canvas2d-fallback" && performance.now() - fallbackStart < 3_000) await new Promise<void>((resolve) => setTimeout(resolve, 10));
    const diagnostics = control.diagnostics;
    let crosshairEvents = 0;
    chart.subscribe("crosshairMove", () => { crosshairEvents += 1; });
    const rect = stableHost.getBoundingClientRect();
    stableHost.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, clientX: rect.left + rect.width * 0.6, clientY: rect.top + rect.height * 0.4 }));
    const stableHostPreserved = stableHost === host.firstElementChild;
    chart.destroy();
    return { restoreRequested, diagnostics, crosshairEvents, stableHostPreserved };
  });
  expect(result.restoreRequested).toBe(true);
  expect(result.diagnostics.actualBackend).toBe("canvas2d-fallback");
  expect(result.diagnostics.fallbackReason).toMatch(/resource restoration failed/);
  expect(result.crosshairEvents).toBeGreaterThan(0);
  expect(result.stableHostPreserved).toBe(true);
});

test("per-page WebGL context budget falls back only the excess chart and releases slots on destruction", async ({ page }) => {
  await page.goto("/examples/vanilla/index.html");
  test.skip(!(await webgl2Available(page, true)), "WebGL context-budget recovery requires WebGL2 and WEBGL_lose_context support.");
  const result = await page.evaluate(async () => {
    const { createChart } = await import("../../dist/src/index.js");
    const { withRendererModeOverride, getInternalRendererControl } = await import("../../dist/src/renderer/renderer-factory.js");
    const { webGlContextPool } = await import("../../dist/src/renderer/webgl/webgl-context-pool.js");
    const hosts: HTMLElement[] = [];
    const charts: Array<ReturnType<typeof createChart>> = [];
    const modes: string[] = [];
    for (let index = 0; index < 5; index += 1) {
      const host = document.createElement("div");
      host.style.width = "260px";
      host.style.height = "180px";
      document.body.appendChild(host);
      hosts.push(host);
      charts.push(withRendererModeOverride(host, "auto", () => createChart(host, { autoSize: false, width: 260, height: 180 })));
      charts[index]!.setData([{ time: 1_700_000_000_000, open: 100 + index, high: 104 + index, low: 98 + index, close: 102 + index }]);
      modes.push(getInternalRendererControl(host)!.diagnostics.actualBackend);
    }
    const firstControl = getInternalRendererControl(hosts[0]!)!;
    const secondControl = getInternalRendererControl(hosts[1]!)!;
    const lostContextRequested = firstControl.loseContext();
    const lossStart = performance.now();
    while (firstControl.diagnostics.contextStatus !== "lost" && performance.now() - lossStart < 3_000) await new Promise<void>((resolve) => setTimeout(resolve, 10));
    const secondCountBeforeLossFrame = secondControl.diagnostics.webgl?.renderCount ?? 0;
    charts[1]!.pan(1);
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    const independentChartRendered = secondControl.diagnostics.contextStatus === "ready" && (secondControl.diagnostics.webgl?.renderCount ?? 0) > secondCountBeforeLossFrame;
    const lossRestored = firstControl.restoreContext();
    const restoreStart = performance.now();
    while (firstControl.diagnostics.contextStatus !== "ready" && performance.now() - restoreStart < 3_000) await new Promise<void>((resolve) => setTimeout(resolve, 10));
    const healthyBefore = getInternalRendererControl(hosts[0]!)!.diagnostics.webgl?.renderCount ?? 0;
    charts[4]!.pan(1);
    charts[0]!.pan(1);
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    const healthyAfter = getInternalRendererControl(hosts[0]!)!.diagnostics.webgl?.renderCount ?? 0;
    charts[0]!.destroy();
    const replacementHost = document.createElement("div");
    replacementHost.style.width = "260px";
    replacementHost.style.height = "180px";
    document.body.appendChild(replacementHost);
    const replacement = withRendererModeOverride(replacementHost, "webgl2", () => createChart(replacementHost, { autoSize: false, width: 260, height: 180 }));
    replacement.setData([{ time: 1_700_000_000_000, open: 100, high: 104, low: 98, close: 102 }]);
    const replacementMode = getInternalRendererControl(replacementHost)!.diagnostics.actualBackend;
    for (const chart of charts.slice(1)) chart.destroy();
    replacement.destroy();
    const activeAfterDestroy = webGlContextPool.active;
    return { modes, healthyBefore, healthyAfter, replacementMode, activeAfterDestroy, lostContextRequested, independentChartRendered, lossRestored, allHostsClean: [...hosts, replacementHost].every((host) => host.childElementCount === 0) };
  });
  expect(result.modes.slice(0, 4)).toEqual(["webgl2-hybrid", "webgl2-hybrid", "webgl2-hybrid", "webgl2-hybrid"]);
  expect(result.modes[4]).toBe("canvas2d-fallback");
  expect(result.healthyAfter).toBeGreaterThan(result.healthyBefore);
  expect(result.lostContextRequested).toBe(true);
  expect(result.independentChartRendered).toBe(true);
  expect(result.lossRestored).toBe(true);
  expect(result.replacementMode).toBe("webgl2-hybrid");
  expect(result.activeAfterDestroy).toBe(0);
  expect(result.allHostsClean).toBe(true);
});

test("permanent WebGL failure falls back with the current theme", async ({ page }) => {
  await page.goto("/examples/vanilla/index.html");
  test.skip(!(await webgl2Available(page)), "Injected GPU failure requires an available WebGL2 context; no-context fallback has separate coverage.");
  const result = await page.evaluate(async () => {
    const { createChart } = await import("../../dist/src/index.js");
    const { withRendererModeOverride, getInternalRendererControl } = await import("../../dist/src/renderer/renderer-factory.js");
    const host = document.createElement("div");
    host.style.cssText = "width: 480px; height: 280px";
    document.body.append(host);
    const chart = withRendererModeOverride(host, "webgl2", () => createChart(host, { autoSize: false, width: 480, height: 280 }));
    chart.setData(Array.from({ length: 8 }, (_, index) => ({ time: 1_700_000_000_000 + index * 60_000, open: 100, high: 104 + index, low: 98, close: 102 + index })));
    chart.setOptions({ theme: { background: "#123456" } });
    const gpuCanvas = host.querySelectorAll("canvas")[1]!;
    const gl = gpuCanvas.getContext("webgl2")!;
    gl.bufferSubData = () => { throw new Error("forced permanent GPU rendering failure"); };
    chart.pan(1);
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    const diagnostics = getInternalRendererControl(host)!.diagnostics;
    const fallbackCanvas = host.querySelector("canvas")!;
    const pixel = fallbackCanvas.getContext("2d")!.getImageData(2, 2, 1, 1).data;
    chart.destroy();
    return { diagnostics, background: [pixel[0], pixel[1], pixel[2]] };
  });
  expect(result.diagnostics.actualBackend).toBe("canvas2d-fallback");
  expect(result.background).toEqual([18, 52, 86]);
});

test("context recovery uses the latest crosshair and performs one complete WebGL render", async ({ page }) => {
  await page.goto("/examples/vanilla/index.html");
  test.skip(!(await webgl2Available(page, true)), "Context recovery requires WebGL2 and WEBGL_lose_context support.");
  const result = await page.evaluate(async () => {
    const { createChart } = await import("../../dist/src/index.js");
    const { withRendererModeOverride, getInternalRendererControl } = await import("../../dist/src/renderer/renderer-factory.js");
    const host = document.createElement("div");
    host.style.cssText = "width: 560px; height: 320px";
    document.body.append(host);
    const chart = withRendererModeOverride(host, "webgl2", () => createChart(host, { autoSize: false, width: 560, height: 320 }));
    const data = Array.from({ length: 8 }, (_, index) => ({ time: 1_700_000_000_000 + index * 60_000, open: 100, high: 104 + index, low: 98, close: 102 + index }));
    chart.setData(data);
    chart.setOptions({ theme: { crosshair: "#ff00ff" } });
    const control = getInternalRendererControl(host)!;
    const foreground = host.querySelectorAll("canvas")[2]!;
    const crosshairColumn = (): number => {
      const context = foreground.getContext("2d")!;
      const pixels = context.getImageData(0, 0, foreground.width, foreground.height).data;
      const counts = new Uint32Array(foreground.width);
      for (let y = 0; y < foreground.height; y += 1) {
        for (let x = 0; x < foreground.width; x += 1) {
          const offset = (y * foreground.width + x) * 4;
          if ((pixels[offset] ?? 0) === 255 && (pixels[offset + 1] ?? 0) === 0 && (pixels[offset + 2] ?? 0) === 255 && (pixels[offset + 3] ?? 0) > 0) counts[x] = (counts[x] ?? 0) + 1;
        }
      }
      let bestX = -1;
      let bestCount = 0;
      counts.forEach((count, x) => { if (count > bestCount) { bestX = x; bestCount = count; } });
      return bestCount > 4 ? bestX : -1;
    };
    chart.setCrosshairAtTime(data[1]!.time);
    const lost = control.loseContext();
    const lostAt = performance.now();
    while (control.diagnostics.contextStatus !== "lost" && performance.now() - lostAt < 3_000) await new Promise<void>((resolve) => setTimeout(resolve, 10));
    const updatedData = data.map((candle, index) => ({ ...candle, close: candle.close + index + 10, high: candle.high + index + 10 }));
    chart.setData(updatedData);
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    chart.setCrosshairAtTime(data[6]!.time);
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    chart.addDrawing("horizontal-line", { id: "recovery-latest-drawing", points: [{ time: data[5]!.time, price: updatedData[5]!.close }] });
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    const expectedCrosshairX = crosshairColumn();
    const renderCountBeforeRestore = control.diagnostics.webgl?.renderCount ?? 0;
    const latestSceneRevision = control.diagnostics.sceneRevision;
    const restoreRequested = control.restoreContext();
    const restoredAt = performance.now();
    while (control.diagnostics.contextStatus !== "ready" && control.diagnostics.actualBackend !== "canvas2d-fallback" && performance.now() - restoredAt < 5_000) await new Promise<void>((resolve) => setTimeout(resolve, 10));
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    const recoveredCrosshairX = crosshairColumn();
    const restoredDiagnostics = control.diagnostics.webgl;
    const renderCountAfterRestore = restoredDiagnostics?.renderCount ?? 0;
    chart.destroy();
    return { lost, restoreRequested, expectedCrosshairX, recoveredCrosshairX, latestSceneRevision, restoredSceneRevision: control.diagnostics.sceneRevision, renderDelta: renderCountAfterRestore - renderCountBeforeRestore, drawCallsAfterRestore: restoredDiagnostics?.drawCalls ?? 0, backend: control.diagnostics.actualBackend };
  });
  expect(result.lost).toBe(true);
  expect(result.restoreRequested).toBe(true);
  expect(result.backend).toBe("webgl2-hybrid");
  expect(result.expectedCrosshairX).toBeGreaterThanOrEqual(0);
  expect(result.renderDelta).toBe(1);
  expect(result.drawCallsAfterRestore).toBeGreaterThan(0);
  expect(result.recoveredCrosshairX).toBe(result.expectedCrosshairX);
  expect(result.restoredSceneRevision).toBe(result.latestSceneRevision);
});

test("destroying a chart while its WebGL context is lost cancels recovery and releases the context slot", async ({ page }) => {
  await page.goto("/examples/vanilla/index.html");
  test.skip(!(await webgl2Available(page, true)), "Context teardown during loss requires WebGL2 and WEBGL_lose_context support.");
  const result = await page.evaluate(async () => {
    const { createChart } = await import("../../dist/src/index.js");
    const { withRendererModeOverride, getInternalRendererControl } = await import("../../dist/src/renderer/renderer-factory.js");
    const { webGlContextPool } = await import("../../dist/src/renderer/webgl/webgl-context-pool.js");
    const host = document.createElement("div");
    host.style.cssText = "width: 420px; height: 240px";
    document.body.append(host);
    const chart = withRendererModeOverride(host, "webgl2", () => createChart(host, { autoSize: false, width: 420, height: 240 }));
    chart.setData([{ time: 1_700_000_000_000, open: 100, high: 104, low: 98, close: 102 }]);
    const control = getInternalRendererControl(host)!;
    const lost = control.loseContext();
    const started = performance.now();
    while (control.diagnostics.contextStatus !== "lost" && performance.now() - started < 3_000) await new Promise<void>((resolve) => setTimeout(resolve, 10));
    const wasLost = control.diagnostics.contextStatus === "lost";
    chart.destroy();
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    return { lost, wasLost, hostClean: host.childElementCount === 0, canvasCount: host.querySelectorAll("canvas").length, activeContexts: webGlContextPool.active };
  });
  expect(result.lost).toBe(true);
  expect(result.wasLost).toBe(true);
  expect(result.hostClean).toBe(true);
  expect(result.canvasCount).toBe(0);
  expect(result.activeContexts).toBe(0);
});

test("drawing-only edits render the foreground without rebuilding or uploading series geometry", async ({ page }) => {
  await page.goto("/examples/vanilla/index.html");
  test.skip(!(await webgl2Available(page)), "Drawing-only GPU invalidation requires an available WebGL2 context.");
  const result = await page.evaluate(async () => {
    const { createChart } = await import("../../dist/src/index.js");
    const { withRendererModeOverride, getInternalRendererControl } = await import("../../dist/src/renderer/renderer-factory.js");
    const host = document.createElement("div");
    host.style.cssText = "width: 560px; height: 320px";
    document.body.append(host);
    const chart = withRendererModeOverride(host, "webgl2", () => createChart(host, { autoSize: false, width: 560, height: 320 }));
    chart.setData(Array.from({ length: 1_000 }, (_, index) => ({ time: 1_700_000_000_000 + index * 60_000, open: 100 + index / 1_000, high: 102 + index / 1_000, low: 98 + index / 1_000, close: 101 + index / 1_000 })));
    chart.setVisibleTimeRange({ from: 1_700_000_000_000, to: 1_700_059_940_000 });
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    const control = getInternalRendererControl(host)!;
    const before = control.diagnostics.webgl!;
    chart.addDrawing("horizontal-line", { id: "drawing-only-invalidation", points: [{ time: 1_700_030_000_000, price: 100 }] });
    const after = control.diagnostics.webgl!;
    chart.destroy();
    return { before, after };
  });
  expect(result.after.renderCount).toBe(result.before.renderCount);
  expect(result.after.geometryBuildCount).toBe(result.before.geometryBuildCount);
  expect(result.after.uploadedBytes).toBe(result.before.uploadedBytes);
});

test("WebGL2 resize applies DPR and direct renderer disposal releases owned resources", async ({ page }) => {
  await page.goto("/examples/vanilla/index.html");
  test.skip(!(await webgl2Available(page)), "Direct WebGL2 resource ownership requires an available WebGL2 context.");
  const result = await page.evaluate(async () => {
    const { WebGl2Renderer } = await import("../../dist/src/renderer/webgl/webgl2-renderer.js");
    const { webGlContextPool } = await import("../../dist/src/renderer/webgl/webgl-context-pool.js");
    const host = document.createElement("div");
    document.body.append(host);
    const renderer = new WebGl2Renderer();
    renderer.mount(host, {
      size: { width: 320, height: 200, devicePixelRatio: 2 },
      theme: { background: "#ffffff", text: "#222222", grid: "#dddddd", border: "#bbbbbb", upCandle: "#00aa66", downCandle: "#dd3344", crosshair: "#666666", volumeUp: "#00aa66", volumeDown: "#dd3344" },
      role: "img",
      accessibilityLabel: "GPU resource test",
    });
    const dimensions = { width: (host.querySelector("canvas") as HTMLCanvasElement).width, height: (host.querySelector("canvas") as HTMLCanvasElement).height };
    const before = renderer.getDiagnostics();
    renderer.dispose();
    const after = renderer.getDiagnostics();
    return { dimensions, before, after, canvasCount: host.querySelectorAll("canvas").length, activeContexts: webGlContextPool.active };
  });
  expect(result.dimensions).toEqual({ width: 640, height: 400 });
  expect(result.before.contextStatus).toBe("ready");
  expect(result.before.resourceSetCount).toBe(1);
  expect(result.before.activeContexts).toBe(1);
  expect(result.after.contextStatus).toBe("disposed");
  expect(result.after.resourceReleaseCount).toBe(1);
  expect(result.canvasCount).toBe(0);
  expect(result.activeContexts).toBe(0);
});
