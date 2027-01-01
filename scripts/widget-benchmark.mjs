import { spawn } from "node:child_process";
import { chromium } from "@playwright/test";
import { chromiumLaunchOptions } from "./playwright-browser-selection.mjs";

const server = spawn(process.execPath, ["scripts/serve-example.mjs"], { stdio: "ignore" });
const testPort = Number(process.env.OPENKLINE_TEST_PORT ?? 4173);
const baseUrl = `http://127.0.0.1:${testPort}`;
let browser;

try {
  await waitForServer(`${baseUrl}/examples/vanilla/index.html`);
  const chromiumOptions = chromiumLaunchOptions({ managedPath: chromium.executablePath() });
  const executablePath = chromiumOptions.executablePath ?? undefined;
  browser = await chromium.launch({
    headless: true,
    executablePath,
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", "--js-flags=--expose-gc"],
  });
  const page = await browser.newPage({ viewport: { width: 1_200, height: 700 } });
  await page.goto(`${baseUrl}/examples/vanilla/index.html`);
  const report = await page.evaluate(async () => {
    const { createOpenKlineWidget } = await import("/dist/src/widget/index.js");
    const sizes = [1_000, 10_000, 100_000];
    const percentile = (values, ratio) => {
      const sorted = [...values].sort((left, right) => left - right);
      if (sorted.length === 0) return 0;
      return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * ratio) - 1))] ?? 0;
    };
    const statistics = (values) => ({
      medianMs: Number(percentile(values, 0.5).toFixed(3)),
      p95Ms: Number(percentile(values, 0.95).toFixed(3)),
    });
    const nextVisualFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    const measureVisual = async (action, count = 20) => {
      for (let index = 0; index < 3; index += 1) {
        action(index);
        await nextVisualFrame();
      }
      const samples = [];
      for (let index = 0; index < count; index += 1) {
        const started = performance.now();
        action(index);
        await nextVisualFrame();
        samples.push(performance.now() - started);
      }
      return { ...statistics(samples), fpsMedian: Number((1_000 / Math.max(0.001, percentile(samples, 0.5))).toFixed(2)) };
    };
    const makeCandles = (size, offset = 0) => Array.from({ length: size }, (_, index) => {
      const close = 100 + offset + Math.sin(index / 23) * 4 + index / size;
      return {
        time: Date.UTC(2026, 0, 1) + index * 60_000,
        open: close - 0.5,
        high: close + 1,
        low: close - 1,
        close,
        volume: 1_000 + index,
      };
    });
    const results = [];
    const styleCountBefore = document.querySelectorAll("style[data-openkline-widget-style]").length;
    const canvasCountBefore = document.querySelectorAll("canvas").length;
    for (const size of sizes) {
      const host = document.createElement("div");
      host.style.cssText = "width: 1000px; height: 560px";
      document.body.append(host);
      const candles = makeCandles(size);
      const createStart = performance.now();
      const widget = createOpenKlineWidget({
        container: host,
        data: candles,
        dataIdentity: { symbol: `BENCH-${size}`, timeframe: "1m" },
        chartOptions: { autoSize: true },
      });
      const createMs = performance.now() - createStart;
      const chart = widget.getChart();
      const replacement = makeCandles(size, 10);
      const replaceStart = performance.now();
      widget.setData(replacement, { symbol: `REPLACED-${size}`, timeframe: "1m" });
      const replaceMs = performance.now() - replaceStart;
      const visible = await measureVisual(() => chart.pan(1));
      const zoom = await measureVisual((index) => chart.zoom(index % 2 === 0 ? 1.01 : 0.99, 0.5));
      const feed = {
        async resolveSymbol(symbol) { return { symbol, timezone: "UTC", pricePrecision: 2 }; },
        async getBars() { return replacement; },
        subscribeBars() { return () => undefined; },
      };
      const transitionStart = performance.now();
      await widget.setDatafeed(feed, { symbol: `FEED-${size}`, timeframe: "5m", from: 0, to: Number.MAX_SAFE_INTEGER });
      await widget.setSymbol(`FEED-NEXT-${size}`);
      await widget.setTimeframe("15m");
      const transitionMs = performance.now() - transitionStart;
      const beforeDestroy = widget.getDiagnostics();
      const memoryBeforeDestroy = performance.memory?.usedJSHeapSize ?? null;
      const destroyStart = performance.now();
      widget.destroy();
      const destroyMs = performance.now() - destroyStart;
      const afterDestroy = widget.getDiagnostics();
      results.push({
        candles: size,
        createMs: Number(createMs.toFixed(3)),
        replaceMs: Number(replaceMs.toFixed(3)),
        pan: visible,
        zoom,
        datafeedTransitionMs: Number(transitionMs.toFixed(3)),
        destroyMs: Number(destroyMs.toFixed(3)),
        memoryBeforeDestroy,
        beforeDestroy,
        afterDestroy,
        remainingWidgetCanvases: host.querySelectorAll("canvas").length,
        remainingDocumentCanvases: document.querySelectorAll("canvas").length,
        styleCountAfterDestroy: document.querySelectorAll("style[data-openkline-widget-style]").length,
      });
      host.remove();
    }
    const uiHost = document.createElement("div");
    uiHost.style.cssText = "width: 1000px; height: 560px";
    document.body.append(uiHost);
    const uiWidget = createOpenKlineWidget({
      container: uiHost,
      data: makeCandles(1_000),
      dataIdentity: { symbol: "UI-BENCH", timeframe: "1m" },
      chartOptions: { autoSize: true },
    });
    const measurePanel = async (key) => {
      const trigger = uiHost.querySelector(`[data-openkline-panel-trigger="${key}"]`);
      const panel = uiHost.querySelector(`[data-openkline-panel="${key}"]`);
      if (!(trigger instanceof HTMLElement) || !(panel instanceof HTMLElement)) throw new Error(`Missing widget panel ${key}`);
      const openStart = performance.now();
      trigger.click();
      await nextVisualFrame();
      const openMs = performance.now() - openStart;
      const close = panel.querySelector("[data-openkline-panel-close]");
      if (!(close instanceof HTMLElement)) throw new Error(`Missing close control ${key}`);
      const closeStart = performance.now();
      close.click();
      await nextVisualFrame();
      return { openMs: Number(openMs.toFixed(3)), closeMs: Number((performance.now() - closeStart).toFixed(3)) };
    };
    const uiPanels = {};
    for (const key of [
      "indicator-explorer",
      "drawing-toolbar",
      "object-tree",
      "drawing-properties",
      "chart-settings",
      "synchronization",
      "watchlist",
      "comparison",
      "replay",
    ]) {
      uiPanels[key] = await measurePanel(key);
    }
    const indicatorPanel = uiHost.querySelector('[data-openkline-panel="indicator-explorer"]');
    if (!(indicatorPanel instanceof HTMLElement)) throw new Error("Missing indicator explorer benchmark panel");
    const indicatorTrigger = uiHost.querySelector('[data-openkline-panel-trigger="indicator-explorer"]');
    if (!(indicatorTrigger instanceof HTMLElement)) throw new Error("Missing indicator explorer trigger");
    indicatorTrigger.click();
    await nextVisualFrame();
    const sma = indicatorPanel.querySelector('[data-openkline-indicator-action="select"][data-openkline-indicator-id="SMA"]');
    if (!(sma instanceof HTMLElement)) throw new Error("Missing indicator benchmark controls");
    sma.click();
    await nextVisualFrame();
    const add = indicatorPanel.querySelector('[data-openkline-indicator-action="add"]');
    if (!(add instanceof HTMLElement)) throw new Error("Missing indicator add benchmark control");
    const indicatorAddStart = performance.now();
    add.click();
    await nextVisualFrame();
    const indicatorAddMs = performance.now() - indicatorAddStart;
    const update = indicatorPanel.querySelector('[data-openkline-indicator-action="update"]');
    const period = indicatorPanel.querySelector('[data-openkline-indicator-parameter="period"]');
    if (!(update instanceof HTMLElement) || !(period instanceof HTMLInputElement)) throw new Error("Missing indicator update benchmark controls");
    period.value = "16";
    const indicatorUpdateStart = performance.now();
    update.click();
    await nextVisualFrame();
    const indicatorUpdateMs = performance.now() - indicatorUpdateStart;
    const remove = indicatorPanel.querySelector('[data-openkline-indicator-action="remove"]');
    if (!(remove instanceof HTMLElement)) throw new Error("Missing indicator remove benchmark control");
    const indicatorRemoveStart = performance.now();
    remove.click();
    await nextVisualFrame();
    const indicatorRemoveMs = performance.now() - indicatorRemoveStart;
    indicatorPanel.querySelector("[data-openkline-panel-close]")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));

    const drawingTrigger = uiHost.querySelector('[data-openkline-panel-trigger="drawing-toolbar"]');
    const drawingPanel = uiHost.querySelector('[data-openkline-panel="drawing-toolbar"]');
    if (!(drawingTrigger instanceof HTMLElement) || !(drawingPanel instanceof HTMLElement)) throw new Error("Missing drawing benchmark controls");
    drawingTrigger.click();
    await nextVisualFrame();
    const drawingTool = drawingPanel.querySelector('[data-openkline-drawing-tool="trend-line"]');
    const cancel = drawingPanel.querySelector('[data-openkline-drawing-action="cancel"]');
    if (!(drawingTool instanceof HTMLElement) || !(cancel instanceof HTMLElement)) throw new Error("Missing drawing action benchmark controls");
    const drawingStart = performance.now();
    drawingTool.click();
    await nextVisualFrame();
    const drawingStartMs = performance.now() - drawingStart;
    const drawingCancelStart = performance.now();
    cancel.click();
    await nextVisualFrame();
    const drawingCancelMs = performance.now() - drawingCancelStart;
    drawingPanel.querySelector("[data-openkline-panel-close]")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));

    const settingsTrigger = uiHost.querySelector('[data-openkline-panel-trigger="chart-settings"]');
    const settingsPanel = uiHost.querySelector('[data-openkline-panel="chart-settings"]');
    if (!(settingsTrigger instanceof HTMLElement) || !(settingsPanel instanceof HTMLElement)) throw new Error("Missing settings benchmark controls");
    settingsTrigger.click();
    await nextVisualFrame();
    const scale = settingsPanel.querySelector('[data-openkline-setting="priceScaleMode"]');
    const apply = settingsPanel.querySelector('[data-openkline-settings-action="apply"]');
    if (!(scale instanceof HTMLSelectElement) || !(apply instanceof HTMLElement)) throw new Error("Missing settings apply benchmark controls");
    scale.value = "percentage";
    const settingsApplyStart = performance.now();
    apply.click();
    await nextVisualFrame();
    const settingsApplyMs = performance.now() - settingsApplyStart;
    settingsPanel.querySelector("[data-openkline-panel-close]")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    const uiBeforeDestroy = uiWidget.getDiagnostics();
    uiWidget.destroy();
    const uiAfterDestroy = uiWidget.getDiagnostics();
    uiHost.remove();

    const multiHost = document.createElement("div");
    multiHost.style.cssText = "width: 1000px; height: 640px";
    document.body.append(multiHost);
    const multiCandles = makeCandles(1_000);
    const multiCreateStart = performance.now();
    const multiWidget = createOpenKlineWidget({
      container: multiHost,
      data: multiCandles,
      dataIdentity: { symbol: "MULTI", timeframe: "1m" },
      chartOptions: { autoSize: true },
      synchronization: { enabled: false, crosshair: false, visibleRange: false },
    });
    const multiCreateMs = performance.now() - multiCreateStart;
    const layoutSamples = [];
    for (const layout of ["two-horizontal", "two-vertical", "four-grid", "single", "four-grid", "two-horizontal"]) {
      const started = performance.now();
      multiWidget.setLayout(layout);
      await nextVisualFrame();
      layoutSamples.push(performance.now() - started);
    }
    multiWidget.setLayout("two-horizontal");
    multiWidget.setSynchronization({ enabled: true, crosshair: true, visibleRange: true });
    const syncPan = await measureVisual(() => multiWidget.getChart().pan(1), 12);
    multiWidget.setSynchronization({ enabled: false, crosshair: false, visibleRange: false });
    const watchlistStart = performance.now();
    multiWidget.setWatchlist({
      version: 1,
      selectedWatchlistId: "wl-1",
      lists: [{ id: "wl-1", name: "Bench", symbols: [{ id: "AAA", displaySymbol: "AAA", name: "AAA", favorite: false }] }],
    });
    const watchlistMs = performance.now() - watchlistStart;
    const comparisonStart = performance.now();
    multiWidget.addComparisonAsset("CMP", multiCandles, { label: "CMP" });
    multiWidget.setComparisonBaseline(multiCandles[0].time, { maxAgeMs: 0 });
    await nextVisualFrame();
    multiWidget.clearComparison();
    const comparisonMs = performance.now() - comparisonStart;
    const replayStart = performance.now();
    const replay = multiWidget.enterReplay({ speed: 4 });
    replay.stepForward();
    await nextVisualFrame();
    multiWidget.exitReplay();
    const replayMs = performance.now() - replayStart;
    const multiBeforeDestroy = multiWidget.getDiagnostics();
    const multiDestroyStart = performance.now();
    multiWidget.destroy();
    const multiDestroyMs = performance.now() - multiDestroyStart;
    const multiAfterDestroy = multiWidget.getDiagnostics();
    multiHost.remove();

    const mountSamples = [];
    for (let round = 0; round < 10; round += 1) {
      const host = document.createElement("div");
      host.style.cssText = "width: 360px; height: 300px";
      document.body.append(host);
      const started = performance.now();
      const widget = createOpenKlineWidget({ container: host, data: makeCandles(1_000), dataIdentity: { symbol: `MOUNT-${round}`, timeframe: "1m" } });
      widget.destroy();
      host.remove();
      mountSamples.push(performance.now() - started);
    }
    globalThis.gc?.();
    return {
      browser: navigator.userAgent,
      styleCountBefore,
      styleCountAfter: document.querySelectorAll("style[data-openkline-widget-style]").length,
      canvasCountBefore,
      repeatedMountUnmount: { rounds: mountSamples.length, ...statistics(mountSamples) },
      multiChart: {
        candleCount: 1_000,
        createMs: Number(multiCreateMs.toFixed(3)),
        layoutSwitch: { samples: layoutSamples.length, ...statistics(layoutSamples) },
        syncPan,
        watchlistMs: Number(watchlistMs.toFixed(3)),
        comparisonMs: Number(comparisonMs.toFixed(3)),
        replayMs: Number(replayMs.toFixed(3)),
        destroyMs: Number(multiDestroyMs.toFixed(3)),
        beforeDestroy: multiBeforeDestroy,
        afterDestroy: multiAfterDestroy,
      },
      ui: {
        candleCount: 1_000,
        panels: uiPanels,
        indicator: {
          addMs: Number(indicatorAddMs.toFixed(3)),
          updateMs: Number(indicatorUpdateMs.toFixed(3)),
          removeMs: Number(indicatorRemoveMs.toFixed(3)),
        },
        drawing: {
          startMs: Number(drawingStartMs.toFixed(3)),
          cancelMs: Number(drawingCancelMs.toFixed(3)),
        },
        settingsApplyMs: Number(settingsApplyMs.toFixed(3)),
        beforeDestroy: uiBeforeDestroy,
        afterDestroy: uiAfterDestroy,
      },
      results,
    };
  });
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser?.close();
  server.kill("SIGTERM");
}

async function waitForServer(url) {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // The server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Timed out waiting for ${url}`);
}
