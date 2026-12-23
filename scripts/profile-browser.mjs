import { spawn } from "node:child_process";
import { chromium } from "@playwright/test";
import { chromiumLaunchOptions } from "./playwright-browser-selection.mjs";

const server = spawn(process.execPath, ["scripts/serve-example.mjs"], { stdio: "ignore" });
let browser;

try {
  await waitForServer("http://127.0.0.1:4173/examples/vanilla/index.html");
  const chromiumOptions = chromiumLaunchOptions({ managedPath: chromium.executablePath() });
  browser = await chromium.launch({
    headless: true,
    ...chromiumOptions,
    args: [...chromiumOptions.args, "--js-flags=--expose-gc"],
  });
  const page = await browser.newPage({ viewport: { width: 1_200, height: 520 } });
  await page.goto("http://127.0.0.1:4173/examples/vanilla/index.html");
  const report = await page.evaluate(async () => {
    const chart = globalThis.__openklineChart;
    const candles = Array.from({ length: 100_000 }, (_, index) => {
      const close = 100 + Math.sin(index / 23) * 4 + index / 100_000;
      return {
        time: Date.UTC(2026, 0, 1) + index * 60_000,
        open: close - 0.5,
        high: close + 1,
        low: close - 1,
        close,
        volume: 1_000 + index,
      };
    });
    chart.setData(candles);
    const newTotals = () => ({ visibleData: 0, renderer: 0, drawings: 0, updateSeries: 0, collectionUpdate: 0, storeUpdate: 0, timeCount: 0, getTimes: 0, invalidate: 0, indicators: 0 });
    const newCounts = () => ({ visibleData: 0, renderer: 0, drawings: 0, updateSeries: 0, collectionUpdate: 0, storeUpdate: 0, timeCount: 0, getTimes: 0, invalidate: 0, indicators: 0 });
    const phases = { append: { totals: newTotals(), counts: newCounts() }, historicalCorrection: { totals: newTotals(), counts: newCounts() } };
    let activePhase = "append";
    const timed = (name, original) => function (...args) {
      const start = performance.now();
      try {
        return original.apply(this, args);
      } finally {
        phases[activePhase].totals[name] += performance.now() - start;
        phases[activePhase].counts[name] += 1;
      }
    };
    const model = chart.model;
    model.getVisibleData = timed("visibleData", model.getVisibleData);
    model.updateSeries = timed("updateSeries", model.updateSeries);
    model.collection.update = timed("collectionUpdate", model.collection.update);
    model.collection.getTimePointCount = timed("timeCount", model.collection.getTimePointCount);
    model.collection.getTimePoints = timed("getTimes", model.collection.getTimePoints);
    model.collection.invalidateTimes = timed("invalidate", model.collection.invalidateTimes);
    for (const series of model.collection.series.values()) {
      series.store.update = timed("storeUpdate", series.store.update);
    }
    chart.renderer.render = timed("renderer", chart.renderer.render);
    chart.drawingEngine.getRenderItems = timed("drawings", chart.drawingEngine.getRenderItems);
    for (const state of chart.indicators.values()) {
      state.instance.update = timed("indicators", state.instance.update);
    }

    let time = candles[candles.length - 1].time;
    for (let index = 0; index < 30; index += 1) {
      time += 60_000;
      chart.update({ ...candles[candles.length - 1], time, close: candles[candles.length - 1].close + index / 1_000 });
    }
    activePhase = "historicalCorrection";
    const historical = candles[candles.length - 1];
    for (let index = 0; index < 5; index += 1) {
      chart.update({ ...historical, close: historical.close + (index + 1) / 10_000 });
    }
    chart.destroy();
    return phases;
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
