import { mkdir, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { chromium } from "@playwright/test";
import { chromiumLaunchOptions } from "./playwright-browser-selection.mjs";

const outputPath = "artifacts/performance-high-scale/chart-workbench-drawing-benchmark.json";
const server = spawn(process.execPath, ["scripts/serve-example.mjs"], { stdio: "ignore" });
const testPort = Number(process.env.OPENKLINE_TEST_PORT ?? 4173);
const baseUrl = `http://127.0.0.1:${testPort}`;
let browser;

try {
  await waitForServer(`${baseUrl}/examples/vanilla/index.html`);
  const chromiumOptions = chromiumLaunchOptions({ managedPath: chromium.executablePath() });
  browser = await chromium.launch({
    headless: true,
    executablePath: chromiumOptions.executablePath ?? "/usr/bin/chromium",
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", "--js-flags=--expose-gc"],
  });
  const page = await browser.newPage({ viewport: { width: 1_440, height: 900 } });
  page.setDefaultTimeout(120_000);
  await page.goto(`${baseUrl}/examples/vanilla/index.html`, { waitUntil: "domcontentloaded" });
  const report = await page.evaluate(async () => {
    const baselineCanvasCount = document.querySelectorAll("canvas").length;
    globalThis.__openklineChart?.destroy?.();
    const module = await import("/dist/src/index.js");
    const counts = [10, 100, 1_000];
    const candles = Array.from({ length: 1_000 }, (_, index) => {
      const close = 100 + Math.sin(index / 23) * 4 + index / 1_000;
      return { time: Date.UTC(2026, 0, 1) + index * 60_000, open: close - 0.5, high: close + 1, low: close - 1, close, volume: 1_000 + index };
    });
    const results = [];
    const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    for (const count of counts) {
      const host = document.createElement("div");
      host.style.cssText = "width: 920px; height: 560px; position: absolute; left: -10000px; top: 0";
      document.body.append(host);
      const chart = module.createChart(host, { width: 920, height: 560 });
      const series = chart.addCandlestickSeries({ id: `drawing-benchmark-${count}` });
      series.setData(candles);
      await nextFrame();
      const addSamples = [];
      const started = performance.now();
      for (let index = 0; index < count; index += 1) {
        const first = candles[(index * 7) % (candles.length - 40)];
        const second = candles[(index * 7 + 40) % candles.length];
        const sampleStart = performance.now();
        chart.addDrawing("trend-line", {
          points: [
            { time: first.time, price: first.close },
            { time: second.time, price: second.close + 1 },
          ],
        });
        addSamples.push(performance.now() - sampleStart);
      }
      const addTotalMs = performance.now() - started;
      await nextFrame();
      const frameSamples = [];
      for (let index = 0; index < 8; index += 1) {
        const frameStart = performance.now();
        chart.pan(index % 2 === 0 ? 1 : -1);
        await nextFrame();
        frameSamples.push(performance.now() - frameStart);
      }
      const sorted = [...addSamples].sort((a, b) => a - b);
      const percentile = (ratio) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * ratio) - 1))] ?? 0;
      const frameSorted = [...frameSamples].sort((a, b) => a - b);
      const framePercentile = (ratio) => frameSorted[Math.min(frameSorted.length - 1, Math.max(0, Math.ceil(frameSorted.length * ratio) - 1))] ?? 0;
      results.push({
        drawings: count,
        addTotalMs: Number(addTotalMs.toFixed(3)),
        addP50Ms: Number(percentile(0.5).toFixed(3)),
        addP95Ms: Number(percentile(0.95).toFixed(3)),
        panFrameP50Ms: Number(framePercentile(0.5).toFixed(3)),
        panFrameP95Ms: Number(framePercentile(0.95).toFixed(3)),
        drawingCount: chart.getDrawings().length,
      });
      chart.destroy();
      host.remove();
      globalThis.gc?.();
    }
    return { browser: navigator.userAgent, baselineCanvasCount, results, remainingCanvasCount: document.querySelectorAll("canvas").length };
  });
  await mkdir("artifacts/performance-high-scale", { recursive: true });
  await writeFile(outputPath, `${JSON.stringify({ generatedAt: new Date().toISOString(), ...report }, null, 2)}\n`);
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser?.close();
  server.kill("SIGTERM");
}

async function waitForServer(url) {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      // The server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Timed out waiting for ${url}`);
}
