import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { spawn } from "node:child_process";
import { availableParallelism, cpus } from "node:os";
import { chromium } from "@playwright/test";
import { chromiumLaunchOptions } from "./playwright-browser-selection.mjs";

const profile = process.env.OPENKLINE_HIGH_SCALE_PROFILE ?? "full";
const outputPath = process.env.OPENKLINE_HIGH_SCALE_OUTPUT ?? "artifacts/performance-high-scale/high-scale-stress.json";
const smoke = profile === "smoke";
const chartSizes = smoke ? [10_000, 100_000] : [10_000, 100_000, 250_000, 500_000, 1_000_000];
const multiCases = smoke
  ? [{ name: "single-100k", counts: [100_000] }, { name: "dual-100k", counts: [100_000, 100_000] }]
  : [
      { name: "single-100k", counts: [100_000] },
      { name: "dual-100k", counts: [100_000, 100_000] },
      { name: "quad-100k", counts: [100_000, 100_000, 100_000, 100_000] },
      { name: "dual-500k", counts: [500_000, 500_000] },
      { name: "quad-250k", counts: [250_000, 250_000, 250_000, 250_000] },
    ];
const watchlistSizes = smoke ? [500, 2_000] : [500, 1_000, 2_000];
const moduleUrl = "/dist/src/index.js";
const baseUrl = "http://127.0.0.1:4173/examples/vanilla/index.html";
const server = spawn(process.execPath, ["scripts/serve-example.mjs"], { stdio: "ignore" });
let browser;

try {
  await waitForServer(baseUrl);
  const chromiumOptions = chromiumLaunchOptions({ managedPath: chromium.executablePath() });
  browser = await chromium.launch({
    headless: true,
    executablePath: chromiumOptions.executablePath ?? undefined,
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", "--js-flags=--expose-gc"],
  });

  const metadata = {
    profile,
    generatedAt: new Date().toISOString(),
    node: process.version,
    platform: process.platform,
    arch: process.arch,
    cpuCount: availableParallelism?.() ?? cpus().length,
    viewport: { width: 1_440, height: 900 },
    browser: null,
  };
  const chartReports = [];
  for (const count of chartSizes) {
    const report = await runChartScenario(count);
    chartReports.push(report);
    console.log(JSON.stringify({ highScaleProgress: report }));
  }

  const multiReports = [];
  for (const scenario of multiCases) {
    const report = await runMultiScenario(scenario);
    multiReports.push(report);
    console.log(JSON.stringify({ multiChartProgress: report }));
  }

  const watchlistReports = [];
  for (const size of watchlistSizes) {
    const report = await runWatchlistScenario(size);
    watchlistReports.push(report);
    console.log(JSON.stringify({ watchlistProgress: report }));
  }

  const result = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    profile,
    metadata,
    chartReports,
    multiReports,
    watchlistReports,
  };
  metadata.browser = chartReports.find((report) => report.status === "ok")?.browser ?? null;
  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, `${JSON.stringify(result, null, 2)}\n`);
  console.log(JSON.stringify(result, null, 2));
} finally {
  await browser?.close();
  server.kill("SIGTERM");
}

async function runChartScenario(count) {
  let page;
  try {
    page = await browser.newPage({ viewport: { width: 1_440, height: 900 } });
    page.setDefaultTimeout(120_000);
    await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
    const report = await page.evaluate(async ({ count, moduleUrl }) => {
      const module = await import(moduleUrl);
      const root = document.createElement("div");
      root.style.cssText = "width: 920px; height: 560px";
      document.body.append(root);
      const chart = module.createChart(root, { width: 920, height: 560 });
      const series = chart.addCandlestickSeries({ id: "high-scale-price" });
      const startTime = Date.UTC(2026, 0, 1);
      const dataStarted = performance.now();
      const data = Array.from({ length: count }, (_, index) => {
        const close = 100 + Math.sin(index / 23) * 4 + index / Math.max(1, count);
        return {
          time: startTime + index * 60_000,
          open: close - 0.5,
          high: close + 1,
          low: close - 1,
          close,
          volume: 1_000 + (index % 10_000),
        };
      });
      const dataPrepMs = performance.now() - dataStarted;
      const longTasks = [];
      const observer = typeof PerformanceObserver === "undefined" ? null : new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) longTasks.push(entry.duration);
      });
      observer?.observe({ type: "longtask", buffered: true });
      const loadStarted = performance.now();
      series.setData(data);
      const loadMs = performance.now() - loadStarted;
      const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
      const percentile = (values, ratio) => {
        const sorted = [...values].sort((left, right) => left - right);
        if (sorted.length === 0) return 0;
        return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * ratio) - 1))] ?? 0;
      };
      const statistics = (values) => ({
        count: values.length,
        p50Ms: Number(percentile(values, 0.5).toFixed(3)),
        p95Ms: Number(percentile(values, 0.95).toFixed(3)),
        minMs: Number((values.length === 0 ? 0 : Math.min(...values)).toFixed(3)),
        maxMs: Number(Math.max(...values, 0).toFixed(3)),
      });
      const measureVisual = async (action, samples = 8) => {
        for (let index = 0; index < 2; index += 1) {
          action(index, true);
          await nextFrame();
        }
        const values = [];
        for (let index = 0; index < samples; index += 1) {
          const started = performance.now();
          action(index, false);
          await nextFrame();
          values.push(performance.now() - started);
        }
        return statistics(values);
      };
      const times = data.map((item) => item.time);
      const visual = {};
      visual.fitContent = await measureVisual(() => chart.fitContent(), 3);
      const visibleCount = Math.min(5_000, count);
      chart.setVisibleTimeRange({ from: times[Math.max(0, count - visibleCount)] ?? startTime, to: times.at(-1) ?? startTime });
      await nextFrame();
      visual.visibleRange = await measureVisual((index) => {
        const offset = Math.min(Math.max(1, count - visibleCount - 1), index * Math.max(1, Math.floor(count / 10)));
        chart.setVisibleTimeRange({ from: times[offset] ?? startTime, to: times[Math.min(count - 1, offset + visibleCount)] ?? times.at(-1) ?? startTime });
      });
      visual.pan = await measureVisual(() => chart.pan(1));
      visual.zoom = await measureVisual((index) => chart.zoom(index % 2 === 0 ? 1.015 : 0.985, 0.5));
      visual.realtimeUpdate = await measureVisual((index) => {
        const previous = data.at(-1);
        if (previous !== undefined) chart.update({ ...previous, time: previous.time + (index + 1) * 60_000, close: previous.close + index / 100 });
      });
      const crosshairValues = [];
      for (let index = 0; index < Math.min(40, count); index += 1) {
        const started = performance.now();
        chart.setCrosshairAtTime(times[Math.floor((index + 1) * count / (Math.min(40, count) + 1))] ?? times[0] ?? null);
        crosshairValues.push(performance.now() - started);
      }
      const frameIntervals = [];
      let previousFrame = performance.now();
      for (let index = 0; index < 20; index += 1) {
        await nextFrame();
        const now = performance.now();
        frameIntervals.push(now - previousFrame);
        previousFrame = now;
      }
      const temporaryMounts = [];
      for (let round = 0; round < 5; round += 1) {
        const started = performance.now();
        const temporaryRoot = document.createElement("div");
        temporaryRoot.style.cssText = "width: 320px; height: 240px";
        document.body.append(temporaryRoot);
        const temporaryChart = module.createChart(temporaryRoot, { width: 320, height: 240 });
        const temporarySeries = temporaryChart.addCandlestickSeries({ id: `temporary-${round}` });
        temporarySeries.setData(data.slice(Math.max(0, count - Math.min(1_000, count))));
        temporaryChart.destroy();
        temporaryRoot.remove();
        temporaryMounts.push(performance.now() - started);
      }
      const heapBeforeDestroy = performance.memory?.usedJSHeapSize ?? null;
      const displayedLength = chart.getDisplayedData().length;
      const sourceLength = chart.getData().length;
      const ownedCanvasesBeforeDestroy = root.querySelectorAll("canvas").length;
      observer?.disconnect();
      chart.destroy();
      const ownedCanvasesAfterDestroy = root.querySelectorAll("canvas").length;
      root.remove();
      globalThis.gc?.();
      return {
        status: "ok",
        browser: navigator.userAgent,
        count,
        dataPrepMs: Number(dataPrepMs.toFixed(3)),
        loadMs: Number(loadMs.toFixed(3)),
        visual,
        crosshair: statistics(crosshairValues),
        frameIntervals: statistics(frameIntervals),
        eventLoopMaxDelayMs: Number(Math.max(...frameIntervals.map((interval) => Math.max(0, interval - 16.667)), 0).toFixed(3)),
        mount: statistics(temporaryMounts),
        sourceLength,
        displayedLength,
        ownedCanvasesBeforeDestroy,
        ownedCanvasesAfterDestroy,
        heapBeforeDestroy,
        heapAfterDestroy: performance.memory?.usedJSHeapSize ?? null,
        longTaskCount: longTasks.length,
        longTaskMaxMs: Number(Math.max(...longTasks, 0).toFixed(3)),
        totalBlockingTimeMs: Number(longTasks.reduce((total, duration) => total + Math.max(0, duration - 50), 0).toFixed(3)),
      };
    }, { count, moduleUrl });
    return report;
  } catch (error) {
    return { status: "error", count, error: formatError(error) };
  } finally {
    await page?.close().catch(() => undefined);
  }
}

async function runMultiScenario(scenario) {
  let page;
  try {
    page = await browser.newPage({ viewport: { width: 1_440, height: 900 } });
    page.setDefaultTimeout(180_000);
    await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
    return await page.evaluate(async ({ scenario, moduleUrl }) => {
      const module = await import(moduleUrl);
      const roots = scenario.counts.map(() => {
        const root = document.createElement("div");
        root.style.cssText = "display:inline-block; width: 680px; height: 420px";
        document.body.append(root);
        return root;
      });
      const charts = roots.map((root) => module.createChart(root, { width: 680, height: 420 }));
      const dataStarted = performance.now();
      const data = scenario.counts.map((count, chartIndex) => Array.from({ length: count }, (_, index) => {
        const close = 100 + chartIndex * 5 + Math.sin(index / 23) * 4 + index / Math.max(1, count);
        return { time: Date.UTC(2026, 0, 1) + index * 60_000, open: close - 0.5, high: close + 1, low: close - 1, close, volume: 1_000 + (index % 10_000) };
      }));
      const dataPrepMs = performance.now() - dataStarted;
      const loadStarted = performance.now();
      charts.forEach((chart, index) => chart.addCandlestickSeries({ id: `price-${index}` }).setData(data[index] ?? []));
      const loadMs = performance.now() - loadStarted;
      const synchronizer = new module.ChartSynchronizationController({ crosshair: true, visibleRange: true });
      charts.forEach((chart, index) => synchronizer.addChart(`chart-${index}`, chart));
      const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
      const percentile = (values, ratio) => {
        const sorted = [...values].sort((left, right) => left - right);
        return sorted.length === 0 ? 0 : sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * ratio) - 1))] ?? 0;
      };
      const statistics = (values) => ({ count: values.length, p50Ms: Number(percentile(values, 0.5).toFixed(3)), p95Ms: Number(percentile(values, 0.95).toFixed(3)), minMs: Number((values.length === 0 ? 0 : Math.min(...values)).toFixed(3)), maxMs: Number(Math.max(...values, 0).toFixed(3)) });
      const measure = async (action, samples = 6) => {
        for (let index = 0; index < 2; index += 1) { action(index); await nextFrame(); }
        const values = [];
        for (let index = 0; index < samples; index += 1) { const started = performance.now(); action(index); await nextFrame(); values.push(performance.now() - started); }
        return statistics(values);
      };
      const first = charts[0];
      const firstData = data[0] ?? [];
      const visual = {};
      visual.fitContent = await measure(() => charts.forEach((chart) => chart.fitContent()), 3);
      const visibleCount = Math.min(2_000, firstData.length);
      first?.setVisibleTimeRange({ from: firstData[Math.max(0, firstData.length - visibleCount)]?.time ?? 0, to: firstData.at(-1)?.time ?? 0 });
      visual.pan = await measure(() => first?.pan(1), 6);
      visual.zoom = await measure((index) => first?.zoom(index % 2 === 0 ? 1.015 : 0.985, 0.5), 6);
      const heapBeforeDestroy = performance.memory?.usedJSHeapSize ?? null;
      const lengths = charts.map((chart) => ({ source: chart.getData().length, displayed: chart.getDisplayedData().length }));
      synchronizer.destroy();
      charts.forEach((chart) => chart.destroy());
      const ownedCanvasesAfterDestroy = roots.reduce((total, root) => total + root.querySelectorAll("canvas").length, 0);
      roots.forEach((root) => root.remove());
      globalThis.gc?.();
      return {
        status: "ok",
        browser: navigator.userAgent,
        name: scenario.name,
        counts: scenario.counts,
        totalCandles: scenario.counts.reduce((total, count) => total + count, 0),
        dataPrepMs: Number(dataPrepMs.toFixed(3)),
        loadMs: Number(loadMs.toFixed(3)),
        visual,
        lengths,
        heapBeforeDestroy,
        heapAfterDestroy: performance.memory?.usedJSHeapSize ?? null,
        ownedCanvasesAfterDestroy,
      };
    }, { scenario, moduleUrl });
  } catch (error) {
    return { status: "error", name: scenario.name, counts: scenario.counts, error: formatError(error) };
  } finally {
    await page?.close().catch(() => undefined);
  }
}

async function runWatchlistScenario(size) {
  let page;
  try {
    page = await browser.newPage({ viewport: { width: 1_440, height: 900 } });
    page.setDefaultTimeout(60_000);
    await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
    return await page.evaluate(async ({ size }) => {
      const percentile = (values, ratio) => {
        const sorted = [...values].sort((left, right) => left - right);
        return sorted.length === 0 ? 0 : sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * ratio) - 1))] ?? 0;
      };
      const statistics = (values) => ({ count: values.length, p50Ms: Number(percentile(values, 0.5).toFixed(3)), p95Ms: Number(percentile(values, 0.95).toFixed(3)), minMs: Number((values.length === 0 ? 0 : Math.min(...values)).toFixed(3)), maxMs: Number(Math.max(...values, 0).toFixed(3)) });
      const root = document.createElement("div");
      root.style.cssText = "width: 316px; height: 640px; overflow: auto";
      document.body.append(root);
      const records = Array.from({ length: size }, (_, index) => ({ symbol: `SYN${String(index).padStart(5, "0")}`, name: `Synthetic instrument ${index}`, price: 100 + (index % 500) / 10, percent: ((index % 37) - 18) / 10 }));
      const mountStarted = performance.now();
      const fragment = document.createDocumentFragment();
      for (const record of records) {
        const row = document.createElement("button");
        row.type = "button";
        row.dataset.symbol = record.symbol;
        row.textContent = `${record.symbol} ${record.name} ${record.price.toFixed(2)} ${record.percent.toFixed(2)}%`;
        fragment.append(row);
      }
      root.append(fragment);
      const mountMs = performance.now() - mountStarted;
      const rows = [...root.querySelectorAll("button")];
      const filterSamples = [];
      const sortSamples = [];
      const quoteSamples = [];
      const keyboardSamples = [];
      for (let round = 0; round < 12; round += 1) {
        const started = performance.now();
        const query = `SYN${String((round * 113) % size).padStart(5, "0")}`;
        for (const row of rows) row.hidden = !row.dataset.symbol?.includes(query);
        filterSamples.push(performance.now() - started);
        const sortStarted = performance.now();
        const sorted = [...rows].sort((left, right) => (left.dataset.symbol ?? "").localeCompare(right.dataset.symbol ?? ""));
        for (const row of sorted) root.append(row);
        sortSamples.push(performance.now() - sortStarted);
        const quoteStarted = performance.now();
        for (let index = 0; index < Math.min(100, rows.length); index += 1) rows[(round * 97 + index) % rows.length].textContent = `${records[(round * 97 + index) % records.length]?.symbol ?? "SYN"} updated ${round}`;
        quoteSamples.push(performance.now() - quoteStarted);
        const keyboardStarted = performance.now();
        rows[(round * 17) % rows.length]?.focus();
        keyboardSamples.push(performance.now() - keyboardStarted);
      }
      root.scrollTop = root.scrollHeight;
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const domRowsBeforeCleanup = root.querySelectorAll("button").length;
      root.replaceChildren();
      const domRowsAfterCleanup = root.querySelectorAll("button").length;
      root.remove();
      return {
        status: "ok",
        browser: navigator.userAgent,
        size,
        mountMs: Number(mountMs.toFixed(3)),
        filter: statistics(filterSamples),
        sort: statistics(sortSamples),
        quoteUpdate: statistics(quoteSamples),
        keyboardFocus: statistics(keyboardSamples),
        domRowsBeforeCleanup,
        domRowsAfterCleanup,
      };
    }, { size });
  } catch (error) {
    return { status: "error", size, error: formatError(error) };
  } finally {
    await page?.close().catch(() => undefined);
  }
}

async function waitForServer(url) {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // The example server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function formatError(error) {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}
