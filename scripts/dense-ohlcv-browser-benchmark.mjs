#!/usr/bin/env node
/**
 * Phase 14.6 dense OHLCV Canvas2D benchmark. Command counts are collected from
 * the real browser context to distinguish display-only LOD from exact source
 * storage. Heikin-Ashi and volume/histogram remain exact by design.
 */
import { spawn } from "node:child_process";
import { chromium } from "@playwright/test";
import { chromiumLaunchOptions } from "./playwright-browser-selection.mjs";

const server = spawn(process.execPath, ["scripts/serve-example.mjs"], { stdio: "ignore" });
let browser;

try {
  await waitForServer("http://127.0.0.1:4173/examples/vanilla/index.html");
  const chromiumOptions = chromiumLaunchOptions({ managedPath: chromium.executablePath() });
  const executablePath = chromiumOptions.executablePath ?? undefined;
  browser = await chromium.launch({ headless: true, executablePath, args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"] });
  const page = await browser.newPage({ viewport: { width: 920, height: 560 } });
  await page.goto("http://127.0.0.1:4173/examples/vanilla/index.html");
  const report = await page.evaluate(async () => {
    const module = await import("/dist/src/index.js");
    const sizes = [1_000, 10_000, 100_000];
    const intervalMs = 60_000;
    const start = Date.UTC(2026, 0, 1);
    const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    const afterTwoFrames = async () => { await nextFrame(); await nextFrame(); };
    const createCandles = (count) => Array.from({ length: count }, (_, index) => {
      const close = 100 + Math.sin(index / 23) * 4 + index / count;
      return { time: start + index * intervalMs, open: close - 0.5, high: close + 1, low: close - 1, close, volume: 1_000 + (index % 10_000) };
    });
    const createVolume = (candles) => candles.map((candle, index) => ({ time: candle.time, value: candle.volume ?? index + 1, color: index % 2 === 0 ? "#22c55e" : "#ef4444" }));
    const cases = [
      { id: "candlestick", add: (chart) => chart.addCandlestickSeries({ id: "bench-candlestick" }), data: (candles) => candles },
      { id: "ohlc", add: (chart) => chart.addOhlcSeries({ id: "bench-ohlc" }), data: (candles) => candles },
      { id: "hollow-candlestick", add: (chart) => chart.addHollowCandlestickSeries({ id: "bench-hollow" }), data: (candles) => candles },
      { id: "heikin-ashi", add: (chart) => chart.addHeikinAshiSeries({ id: "bench-heikin" }), data: (candles) => candles },
      { id: "volume", add: (chart) => chart.addVolumeSeries({ id: "bench-volume" }), data: (candles) => createVolume(candles) },
      { id: "histogram", add: (chart) => chart.addHistogramSeries({ id: "bench-histogram" }), data: (candles) => createVolume(candles) },
    ];
    const contextPrototype = CanvasRenderingContext2D.prototype;
    const originalFillRect = contextPrototype.fillRect;
    const originalStroke = contextPrototype.stroke;
    let fillRectCalls = 0;
    let strokeCalls = 0;
    contextPrototype.fillRect = function(...args) {
      fillRectCalls += 1;
      return originalFillRect.apply(this, args);
    };
    contextPrototype.stroke = function(...args) {
      strokeCalls += 1;
      return originalStroke.apply(this, args);
    };
    const results = [];
    const percentile = (values, ratio) => {
      const sorted = [...values].sort((left, right) => left - right);
      return Number((sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * ratio) - 1))] ?? 0).toFixed(3));
    };
    const stats = (values) => ({
      count: values.length,
      p50Ms: percentile(values, 0.5),
      p95Ms: percentile(values, 0.95),
      maxMs: Number(Math.max(...values, 0).toFixed(3)),
    });
    const measureVisual = async (action, samples = 8) => {
      for (let index = 0; index < 2; index += 1) {
        action(index, true);
        await afterTwoFrames();
      }
      const synchronous = [];
      const nextRaf = [];
      const secondRaf = [];
      for (let index = 0; index < samples; index += 1) {
        const started = performance.now();
        action(index, false);
        synchronous.push(performance.now() - started);
        await nextFrame();
        nextRaf.push(performance.now() - started);
        await nextFrame();
        secondRaf.push(performance.now() - started);
      }
      return {
        synchronousOperation: stats(synchronous),
        inputToNextRaf: stats(nextRaf),
        inputToSecondRaf: stats(secondRaf),
      };
    };
    const measureFit = async (chart, candles, samples = 8) => {
      const recentFrom = candles[Math.max(0, candles.length - 2_000)]?.time;
      const recentTo = candles.at(-1)?.time;
      const fitOnce = async () => {
        if (recentFrom !== undefined && recentTo !== undefined) chart.setVisibleTimeRange({ from: recentFrom, to: recentTo });
        await afterTwoFrames();
        const started = performance.now();
        chart.fitContent();
        const synchronousMs = performance.now() - started;
        await nextFrame();
        const nextRafMs = performance.now() - started;
        await nextFrame();
        return { synchronousMs, nextRafMs, secondRafMs: performance.now() - started };
      };
      for (let index = 0; index < 2; index += 1) await fitOnce();
      const samplesOut = [];
      for (let index = 0; index < samples; index += 1) samplesOut.push(await fitOnce());
      return {
        synchronousOperation: stats(samplesOut.map((item) => item.synchronousMs)),
        inputToNextRaf: stats(samplesOut.map((item) => item.nextRafMs)),
        inputToSecondRaf: stats(samplesOut.map((item) => item.secondRafMs)),
      };
    };
    for (const size of sizes) {
      const candles = createCandles(size);
      for (const benchmarkCase of cases) {
        const root = document.createElement("div");
        root.style.cssText = "width: 920px; height: 560px; position: absolute; left: -10000px; top: 0";
        document.body.append(root);
        const chart = module.createChart(root, { width: 920, height: 560, autoSize: false, timeZone: "UTC", pricePrecision: 2 });
        const series = benchmarkCase.add(chart);
        series.setData(benchmarkCase.data(candles));
        chart.fitContent();
        await nextFrame();
        fillRectCalls = 0;
        strokeCalls = 0;
        const fit = await measureFit(chart, candles);
        const fitCounts = { fillRect: fillRectCalls, stroke: strokeCalls };
        fillRectCalls = 0;
        strokeCalls = 0;
        const navigation = await measureVisual(() => { chart.pan(1); chart.zoom(0.99, 0.5); });
        const navigationCounts = { fillRect: fillRectCalls, stroke: strokeCalls };
        const sourceLength = benchmarkCase.id === "volume" || benchmarkCase.id === "histogram"
          ? chart.getSeriesInfo().find((item) => item.id === `bench-${benchmarkCase.id}`)?.dataLength ?? size
          : chart.getData().length;
        let heikinAshiMutations;
        if (benchmarkCase.id === "heikin-ashi") {
          const appendSamples = [];
          const latestReplacementSamples = [];
          const historicalCorrectionSamples = [];
          let latest = candles.at(-1);
          if (latest !== undefined) {
            for (let index = 0; index < 5; index += 1) {
              const next = { ...latest, time: latest.time + intervalMs, close: latest.close + 0.02 };
              const started = performance.now();
              series.update(next);
              appendSamples.push(performance.now() - started);
              latest = next;
            }
            for (let index = 0; index < 5; index += 1) {
              const replacement = { ...latest, close: latest.close + (index + 1) / 100 };
              const started = performance.now();
              series.update(replacement);
              latestReplacementSamples.push(performance.now() - started);
              latest = replacement;
            }
            for (const correctionIndex of [...new Set([0, Math.floor(size / 2), size - 1])]) {
              const original = candles[correctionIndex];
              if (original === undefined) continue;
              const correction = { ...original, close: original.close + 0.03 };
              const started = performance.now();
              series.update(correction);
              historicalCorrectionSamples.push(performance.now() - started);
            }
          }
          const stats = (samples) => ({
            samples: samples.length,
            p50Ms: percentile(samples, 0.5),
            p95Ms: percentile(samples, 0.95),
            maxMs: Number(Math.max(...samples, 0).toFixed(3)),
          });
          heikinAshiMutations = {
            method: "synchronous primary-series update call, including exact chart model update and synchronous scene flush; no next-rAF or GPU completion claim",
            append: stats(appendSamples),
            latestReplacement: stats(latestReplacementSamples),
            historicalCorrection: stats(historicalCorrectionSamples),
          };
        }
        const canvasBeforeDestroy = root.querySelectorAll("canvas").length;
        chart.destroy();
        const canvasAfterDestroy = root.querySelectorAll("canvas").length;
        root.remove();
        results.push({ size, series: benchmarkCase.id, sourceLength, fit, navigation, fitCounts, navigationCounts, ...(heikinAshiMutations === undefined ? {} : { heikinAshiMutations }), canvasBeforeDestroy, canvasAfterDestroy });
      }
    }
    contextPrototype.fillRect = originalFillRect;
    contextPrototype.stroke = originalStroke;
    return {
      browser: navigator.userAgent,
      viewport: { width: 920, height: 560 },
      results,
      notes: [
        "Candlestick, OHLC, and hollow-candlestick dense display commands use first-open/last-close/high-low per pixel column.",
        "Heikin-Ashi is intentionally exact because its open depends on the prior derived bar.",
        "Volume and histogram points retain their own point semantics and are intentionally not passed through candle aggregation.",
        "Command counts include grid/background drawing; they are comparative observations, not universal FPS thresholds.",
      ],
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
