import { spawn } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { chromium, firefox } from "@playwright/test";
import { chromiumLaunchOptions } from "./playwright-browser-selection.mjs";

const testPort = Number(process.env.OPENKLINE_TEST_PORT ?? 4173);
const baseUrl = `http://127.0.0.1:${testPort}/examples/renderer-lab/index.html`;
const server = spawn(process.execPath, ["scripts/serve-example.mjs"], { stdio: "ignore" });
let browser;

try {
  await waitForServer(baseUrl);
  const browserName = process.env.OPENKLINE_WEBGL_BROWSER === "firefox" ? "firefox" : "chromium";
  if (browserName === "firefox") browser = await firefox.launch({ headless: true });
  else {
    const chromiumOptions = chromiumLaunchOptions({ managedPath: chromium.executablePath() });
    browser = await chromium.launch({
      headless: true,
      executablePath: chromiumOptions.executablePath ?? undefined,
      args: ["--no-sandbox", "--disable-dev-shm-usage", "--js-flags=--expose-gc", ...(process.env.OPENKLINE_WEBGL_SOFTWARE === "1" ? ["--disable-gpu"] : [])],
    });
  }
  const page = await browser.newPage({ viewport: { width: 1_440, height: 900 }, deviceScaleFactor: 1 });
  await page.goto(baseUrl);
  const benchmarkSizes = (process.env.OPENKLINE_WEBGL_SIZES ?? "10000,100000").split(",").map((size) => Number(size.trim())).filter((size) => Number.isInteger(size) && size > 0);
  const report = await page.evaluate(async ({ browserName, sizes }) => {
    const { createChart } = await import("../../dist/src/index.js");
    const { getInternalRendererControl, withRendererModeOverride } = await import("../../dist/src/renderer/renderer-factory.js");
    const { webGlContextPool } = await import("../../dist/src/renderer/webgl/webgl-context-pool.js");
    globalThis.__openKlineRendererLab?.activeCharts.splice(0).forEach(({ chart }) => chart.destroy());
    document.querySelector("#charts")?.replaceChildren();
    const percentile = (values, ratio) => {
      const sorted = [...values].sort((a, b) => a - b);
      return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * ratio) - 1))] ?? 0;
    };
    const stats = (values) => ({
      p50Ms: Number(percentile(values, 0.5).toFixed(3)),
      p95Ms: Number(percentile(values, 0.95).toFixed(3)),
      samples: values.length,
    });
    const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    const measureFrame = async (action, repetitions = 20) => {
      for (let index = 0; index < 3; index += 1) { action(index); await nextFrame(); }
      const samples = [];
      for (let index = 0; index < repetitions; index += 1) {
        const start = performance.now();
        action(index);
        await nextFrame();
        samples.push(performance.now() - start);
      }
      return stats(samples);
    };
    const measureSynchronousAndFrame = async (action, repetitions = 20) => {
      for (let index = 0; index < 3; index += 1) { action(index); await nextFrame(); }
      const synchronousSamples = [];
      const frameSamples = [];
      for (let index = 0; index < repetitions; index += 1) {
        const start = performance.now();
        action(index);
        synchronousSamples.push(performance.now() - start);
        await nextFrame();
        frameSamples.push(performance.now() - start);
      }
      return { synchronousOperation: stats(synchronousSamples), inputToNextRaf: stats(frameSamples) };
    };
    const measureSynchronousBatch = async (action, repetitions = 10) => {
      for (let index = 0; index < 2; index += 1) { action(index); await nextFrame(); }
      const samples = [];
      for (let index = 0; index < repetitions; index += 1) {
        const start = performance.now();
        action(index);
        samples.push(performance.now() - start);
        await nextFrame();
      }
      return stats(samples);
    };
    const createBars = (count) => Array.from({ length: count }, (_, index) => {
      const close = 100 + Math.sin(index / 23) * 4 + index / count;
      return { time: Date.UTC(2026, 0, 1) + index * 60_000, open: close - 0.5, high: close + 1, low: close - 1, close, volume: 1_000 + index };
    });
    const probeRendererClass = () => {
      const canvas = document.createElement("canvas");
      const gl = canvas.getContext("webgl2");
      if (gl === null) return { available: false, classification: "unavailable" };
      const extension = gl.getExtension("WEBGL_debug_renderer_info");
      const renderer = extension === null ? "" : String(gl.getParameter(extension.UNMASKED_RENDERER_WEBGL));
      const vendor = extension === null ? "driver details unavailable" : String(gl.getParameter(extension.UNMASKED_VENDOR_WEBGL));
      const software = /swiftshader|llvmpipe|softpipe|software/i.test(renderer);
      const vendorClass = /amd|advanced micro devices/i.test(vendor) ? "AMD" : /nvidia/i.test(vendor) ? "NVIDIA" : /intel/i.test(vendor) ? "Intel" : "other/hidden";
      return { available: true, classification: software ? "software WebGL" : "non-software driver reported", vendorClass };
    };
    const backendInfo = probeRendererClass();
    const modeRuns = [];
    for (const mode of ["canvas2d", "webgl2"]) {
      const sizeRuns = [];
      for (const count of sizes) {
        let bars = createBars(count);
        const host = document.createElement("div");
        host.style.cssText = "width: 1200px; height: 620px";
        document.body.append(host);
        globalThis.gc?.();
        await nextFrame();
        globalThis.gc?.();
        const heapBefore = performance.memory?.usedJSHeapSize ?? null;
        const creationStart = performance.now();
        let chart = mode === "canvas2d"
          ? createChart(host, { autoSize: false, width: 1200, height: 620, timeZone: "UTC" })
          : withRendererModeOverride(host, "webgl2", () => createChart(host, { autoSize: false, width: 1200, height: 620, timeZone: "UTC" }));
        chart.setData(bars);
        chart.setVisibleTimeRange({ from: bars[0].time, to: bars.at(-1).time });
        chart.addIndicator("EMA", { period: 34 });
        chart.addIndicator("RSI", { period: 14, pane: "new" });
        const createAndFirstSceneMs = performance.now() - creationStart;
        await nextFrame();
        const middle = bars[Math.floor(bars.length / 2)];
        const last = bars.at(-1);
        let visibleTimes = bars;
        let appendTime = last.time;
        const metrics = {
          createAndFirstSceneMs: Number(createAndFirstSceneMs.toFixed(3)),
          panAndZoomInputToNextRaf: await measureFrame((index) => { chart.pan(index % 2 === 0 ? 1 : -1); chart.zoom(index % 2 === 0 ? 1.01 : 0.99, 0.5); }),
          crosshairInputToNextRaf: await measureFrame((index) => chart.setCrosshairAtTime(visibleTimes[Math.floor(visibleTimes.length * (index + 1) / 22)].time)),
          appendUpdate: await measureSynchronousAndFrame((index) => {
            appendTime += 60_000;
            chart.update({ ...last, time: appendTime, close: last.close + index / 1_000, high: last.high + index / 1_000 });
          }),
          historicalCorrectionUpdate: await measureSynchronousAndFrame((index) => chart.update({ ...middle, close: middle.close + index / 10_000, high: middle.high + index / 10_000 }), 10),
          ...(count === 100_000 ? {
            fiveHistoricalCorrectionsSynchronous: await measureSynchronousBatch((sample) => {
              for (let correction = 0; correction < 5; correction += 1) {
                const source = bars[Math.floor(bars.length / 2) + correction];
                const delta = (sample + correction + 1) / 100_000;
                chart.update({ ...source, close: source.close + delta, high: source.high + delta });
              }
            }),
          } : {}),
        };
        const diagnostics = getInternalRendererControl(host)?.diagnostics ?? null;
        globalThis.gc?.();
        await nextFrame();
        globalThis.gc?.();
        const heapBeforeDestroy = performance.memory?.usedJSHeapSize ?? null;
        const destroyStart = performance.now();
        chart.destroy();
        chart = null;
        visibleTimes = [];
        bars = [];
        host.remove();
        const destroyMs = performance.now() - destroyStart;
        await nextFrame();
        globalThis.gc?.();
        await nextFrame();
        globalThis.gc?.();
        const heapAfterDestroy = performance.memory?.usedJSHeapSize ?? null;
        sizeRuns.push({
          mode,
          candles: count,
          viewport: { width: 1200, height: 620, dpr: devicePixelRatio },
          metrics,
          renderer: diagnostics === null ? { actualBackend: "canvas2d" } : {
            actualBackend: diagnostics.actualBackend,
            fallbackReason: diagnostics.fallbackReason,
            contextStatus: diagnostics.contextStatus,
            drawCalls: diagnostics.webgl?.drawCalls ?? null,
            renderCount: diagnostics.webgl?.renderCount ?? null,
            bufferAllocations: diagnostics.webgl?.bufferAllocations ?? null,
            uploadedBytes: diagnostics.webgl?.uploadedBytes ?? null,
            resourceReleaseCount: diagnostics.webgl?.resourceReleaseCount ?? null,
          },
          memory: { heapBefore, heapBeforeDestroy, heapAfterDestroy },
          destroyMs: Number(destroyMs.toFixed(3)),
        });
      }
      modeRuns.push({ mode, sizes: sizeRuns });
    }

    const drawingHeavyResults = [];
    for (const mode of ["canvas2d", "webgl2"]) {
      const count = 1_000;
      const bars = createBars(count);
      const host = document.createElement("div");
      host.style.cssText = "width: 1200px; height: 620px";
      document.body.append(host);
      const chart = mode === "canvas2d"
        ? createChart(host, { autoSize: false, width: 1200, height: 620 })
        : withRendererModeOverride(host, "webgl2", () => createChart(host, { autoSize: false, width: 1200, height: 620 }));
      chart.setData(bars);
      chart.setVisibleTimeRange({ from: bars[0].time, to: bars.at(-1).time });
      const setupStart = performance.now();
      for (let index = 0; index < 1_000; index += 1) {
        const bar = bars[(index * 97) % bars.length];
        chart.addDrawing("horizontal-line", { id: `bench-line-${mode}-${index}`, points: [{ time: bar.time, price: bar.close }] });
      }
      const setupMs = performance.now() - setupStart;
      const render = await measureFrame((index) => chart.pan(index % 2 === 0 ? 1 : -1), 10);
      const diagnostics = getInternalRendererControl(host)?.diagnostics ?? null;
      chart.destroy();
      host.remove();
      drawingHeavyResults.push({ mode, candles: count, drawings: 1_000, setupMs: Number(setupMs.toFixed(3)), panWithDrawingsInputToNextRaf: render, actualBackend: diagnostics?.actualBackend ?? "canvas2d", drawCalls: diagnostics?.webgl?.drawCalls ?? null });
    }

    const fourChartResults = [];
    for (const mode of ["canvas2d", "webgl2"]) {
      const hosts = [];
      const charts = [];
      const count = 10_000;
      const bars = createBars(count);
      for (let index = 0; index < 4; index += 1) {
        const host = document.createElement("div");
        host.style.cssText = "display:inline-block; width:600px; height:360px";
        document.body.append(host);
        hosts.push(host);
        const chart = mode === "canvas2d"
          ? createChart(host, { autoSize: false, width: 600, height: 360 })
          : withRendererModeOverride(host, "webgl2", () => createChart(host, { autoSize: false, width: 600, height: 360 }));
        chart.setData(bars);
        charts.push(chart);
      }
      const samples = await measureFrame((index) => charts[index % charts.length].pan(index % 2 === 0 ? 1 : -1), 20);
      const controls = hosts.map((host) => getInternalRendererControl(host)?.diagnostics ?? null);
      charts.forEach((chart) => chart.destroy());
      hosts.forEach((host) => host.remove());
      fourChartResults.push({ mode, charts: 4, candlesEach: count, panInputToNextRaf: samples, actualBackends: controls.map((item) => item?.actualBackend ?? "canvas2d"), activeContextsAfterDestroy: webGlContextPool.active });
    }

    const indicatorResults = [];
    const indicatorDefinitions = [
      { id: "SMA", parameters: { period: 20 }, paneIndex: 0 },
      { id: "EMA", parameters: { period: 20 }, paneIndex: 1 },
      { id: "RSI", parameters: { period: 14 }, paneIndex: 2 },
      { id: "MACD", parameters: { fastPeriod: 12, slowPeriod: 26, signalPeriod: 9 }, paneIndex: 3 },
      { id: "BOLLINGER_BANDS", parameters: { period: 20, standardDeviations: 2 }, paneIndex: 0 },
      { id: "ATR", parameters: { period: 14 }, paneIndex: 1 },
      { id: "STOCHASTIC", parameters: { kPeriod: 14, dPeriod: 3 }, paneIndex: 2 },
      { id: "VWAP", parameters: { session: "utc-day" }, paneIndex: 3 },
      { id: "ANCHORED_VWAP", parameters: { anchorTime: 0, priceSource: "typical" }, paneIndex: 0 },
      { id: "ROC", parameters: { period: 12 }, paneIndex: 1 },
      { id: "CCI", parameters: { period: 20, constant: 0.015 }, paneIndex: 2 },
      { id: "WILLIAMS_R", parameters: { period: 14 }, paneIndex: 3 },
      { id: "OBV", parameters: {}, paneIndex: 0 },
      { id: "MFI", parameters: { period: 14 }, paneIndex: 1 },
      { id: "ADX", parameters: { period: 14 }, paneIndex: 2 },
      { id: "DONCHIAN_CHANNELS", parameters: { period: 20 }, paneIndex: 3 },
      { id: "KELTNER_CHANNELS", parameters: { period: 20, multiplier: 2 }, paneIndex: 0 },
    ];
    for (const mode of ["canvas2d", "webgl2"]) {
      for (const count of sizes.filter((size) => size <= 100_000)) {
        let bars = createBars(count);
        const host = document.createElement("div");
        host.style.cssText = "width: 920px; height: 560px";
        document.body.append(host);
        let chart = mode === "canvas2d"
          ? createChart(host, { autoSize: false, width: 920, height: 560, timeZone: "UTC" })
          : withRendererModeOverride(host, "webgl2", () => createChart(host, { autoSize: false, width: 920, height: 560, timeZone: "UTC" }));
        globalThis.gc?.();
        await nextFrame();
        globalThis.gc?.();
        const heapBefore = performance.memory?.usedJSHeapSize ?? null;
        chart.setData(bars);
        chart.setVisibleTimeRange({ from: bars[0].time, to: bars.at(-1).time });
        const paneIds = ["main"];
        const addSamples = [];
        const perIndicator = [];
        let lastAddCompletedAt = performance.now();
        let firstIndicatorFrameNextRafMs = null;
        for (const [index, definition] of indicatorDefinitions.entries()) {
          const parameters = definition.id === "ANCHORED_VWAP"
            ? { ...definition.parameters, anchorTime: bars[0].time }
            : definition.parameters;
          const pane = definition.paneIndex === 0
            ? "main"
            : paneIds[definition.paneIndex] ?? "new";
          const started = performance.now();
          const added = chart.addIndicator(definition.id, { id: `perf-${mode}-${count}-${index}`, pane, parameters });
          if (definition.paneIndex > 0 && paneIds[definition.paneIndex] === undefined) paneIds[definition.paneIndex] = added.paneId;
          const elapsedMs = performance.now() - started;
          addSamples.push(elapsedMs);
          perIndicator.push({ id: definition.id, elapsedMs: Number(elapsedMs.toFixed(3)) });
          lastAddCompletedAt = performance.now();
          if (index === 0) {
            const firstPaintStartedAt = performance.now();
            await nextFrame();
            firstIndicatorFrameNextRafMs = Number((performance.now() - firstPaintStartedAt).toFixed(3));
          }
        }
        const totalAddMs = addSamples.reduce((sum, value) => sum + value, 0);
        const allIndicatorsPaintStartedAt = performance.now();
        await nextFrame();
        const allIndicatorsFrameNextRafMs = performance.now() - allIndicatorsPaintStartedAt;
        const diagnostics = getInternalRendererControl(host)?.diagnostics ?? null;
        globalThis.gc?.();
        await nextFrame();
        globalThis.gc?.();
        indicatorResults.push({
          mode,
          candles: count,
          indicators: indicatorDefinitions.length,
          panes: paneIds.length,
          totalAddMs: Number(totalAddMs.toFixed(3)),
          perAddMs: stats(addSamples),
          perIndicator,
          firstIndicatorFrameNextRafMs,
          allIndicatorsFrameNextRafMs: Number(allIndicatorsFrameNextRafMs.toFixed(3)),
          lastAddToFrameWaitMs: Number(Math.max(0, performance.now() - lastAddCompletedAt).toFixed(3)),
          actualBackend: diagnostics?.actualBackend ?? "canvas2d",
          geometryBuildCount: diagnostics?.webgl?.geometryBuildCount ?? null,
          geometryCacheHits: diagnostics?.webgl?.geometryCacheHits ?? null,
          uploadedBytes: diagnostics?.webgl?.uploadedBytes ?? null,
          bufferAllocations: diagnostics?.webgl?.bufferAllocations ?? null,
          heapBefore,
          heapBeforeDestroy: performance.memory?.usedJSHeapSize ?? null,
        });
        chart.destroy();
        chart = null;
        bars = [];
        host.remove();
        await nextFrame();
        globalThis.gc?.();
        await nextFrame();
        globalThis.gc?.();
        indicatorResults[indicatorResults.length - 1].heapAfterDestroy = performance.memory?.usedJSHeapSize ?? null;
      }
    }
    return {
      browser: navigator.userAgent,
      browserEngine: browserName,
      rendererClass: backendInfo.classification,
      rendererVendorClass: backendInfo.vendorClass ?? "not available",
      webgl2Available: backendInfo.available,
      explicitGarbageCollectionAvailable: typeof globalThis.gc === "function",
      dpr: devicePixelRatio,
      frameMetric: "action-to-next-requestAnimationFrame callback; this is not GPU completion time",
      repetition: { warmup: 3, measuredSamples: 20, correctionSamples: 10 },
      modes: modeRuns,
      fourChartResults,
      drawingHeavyResults,
      indicatorResults,
      leakedPageCanvases: document.querySelectorAll("canvas").length,
    };
  }, { browserName, sizes: benchmarkSizes });
  const output = JSON.stringify(report, null, 2);
  console.log(output);
  if (process.env.OPENKLINE_WEBGL_BENCHMARK_OUTPUT) await writeFile(process.env.OPENKLINE_WEBGL_BENCHMARK_OUTPUT, `${output}\n`);
} finally {
  await browser?.close();
  server.kill("SIGTERM");
}

async function waitForServer(url) {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    try { if ((await fetch(url)).ok) return; } catch { /* Wait for server startup. */ }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Timed out waiting for ${url}`);
}
