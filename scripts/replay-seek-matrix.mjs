import { spawn } from "node:child_process";
import { chromium } from "@playwright/test";
import { chromiumLaunchOptions } from "./playwright-browser-selection.mjs";

const port = Number(process.env.OPENKLINE_REPLAY_PORT ?? 4178);
const baseURL = `http://127.0.0.1:${port}`;
const sizes = (process.env.OPENKLINE_REPLAY_SEEK_SIZES ?? "10000,100000")
  .split(",").map((value) => Number(value.trim())).filter((value) => Number.isSafeInteger(value) && value > 0);
const measuredTargets = Number(process.env.OPENKLINE_REPLAY_SEEK_SAMPLES ?? 30);
if (measuredTargets < 30) throw new RangeError("Replay seek benchmark requires at least 30 measured targets");

const server = spawn(process.execPath, ["scripts/serve-example.mjs"], {
  stdio: "ignore",
  env: { ...process.env, OPENKLINE_TEST_PORT: String(port) },
});
let browser;

try {
  await waitForServer(`${baseURL}/examples/vanilla/index.html`);
  const chromiumOptions = chromiumLaunchOptions({ managedPath: chromium.executablePath() });
  browser = await chromium.launch({ headless: true, ...chromiumOptions });
  const page = await browser.newPage({ viewport: { width: 1_200, height: 520 }, deviceScaleFactor: 1 });
  await page.goto(`${baseURL}/examples/vanilla/index.html`);
  const report = await page.evaluate(async ({ sizes, measuredTargets }) => {
    const { createChart } = await import("/dist/src/index.js");
    const percentile = (values, ratio) => {
      const sorted = [...values].sort((a, b) => a - b);
      return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(ratio * sorted.length) - 1))] ?? 0;
    };
    const results = [];
    for (const size of sizes) {
      const source = Array.from({ length: size }, (_, index) => {
        const close = 100 + Math.sin(index / 23) * 4 + index / size;
        return { time: Date.UTC(2026, 0, 1) + index * 60_000, open: close - 0.5, high: close + 1, low: close - 1, close, volume: 1_000 + index };
      });
      const host = document.createElement("div");
      host.style.cssText = "width: 1200px; height: 520px";
      document.body.append(host);
      const chart = createChart(host, { theme: "dark", width: 1_200, height: 520, timeZone: "UTC" });
      chart.addCandlestickSeries({ id: "price" }).setData(source);
      chart.addIndicator("EMA", { id: "ema", parameters: { period: 14 }, pane: "main" });
      chart.addIndicator("RSI", { id: "rsi", parameters: { period: 14 }, pane: "new" });
      chart.addIndicator("BOLLINGER_BANDS", { id: "bands", parameters: { period: 20, standardDeviations: 2 }, pane: "main" });
      const start = Math.floor(size * 0.4);
      const replay = chart.createReplay({ source, startAt: source[start].time, speed: 100 });
      replay.start();
      let state = 0x51f15e;
      const next = () => { state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0; return state / 0x1_0000_0000; };
      const target = () => Math.min(size - 1, Math.floor(next() * size));
      const samples = [];
      const sampleKinds = { shortForward: [], shortBackward: [], longForward: [], longBackward: [], random: [], repeated: [] };
      const seek = (index, bucket) => {
        const before = performance.now();
        replay.seekToBar(index);
        const duration = performance.now() - before;
        if (chart.getData().at(-1)?.time !== source[index]?.time) throw new Error(`Replay seek to ${index} did not expose the requested source prefix`);
        bucket.push(duration);
        return duration;
      };
      // Warmup includes both directions and random reconstruction.
      for (const index of [Math.floor(size * 0.42), Math.floor(size * 0.35), Math.floor(size * 0.8), start]) replay.seekToBar(index);
      let cursor = start;
      for (let index = 0; index < 6; index += 1) { cursor = Math.min(size - 1, cursor + 2); samples.push(seek(cursor, sampleKinds.shortForward)); }
      for (let index = 0; index < 6; index += 1) { cursor = Math.max(0, cursor - 2); samples.push(seek(cursor, sampleKinds.shortBackward)); }
      cursor = Math.floor(size * 0.88);
      samples.push(seek(cursor, sampleKinds.longForward));
      cursor = Math.floor(size * 0.12);
      samples.push(seek(cursor, sampleKinds.longBackward));
      for (let index = 0; index < measuredTargets - 20; index += 1) samples.push(seek(target(), sampleKinds.random));
      const repeated = target();
      replay.seekToBar(repeated); // Establish the target outside the repeated-request measurements.
      for (let index = 0; index < 6; index += 1) samples.push(seek(repeated, sampleKinds.repeated));
      const visibleSourceCandles = chart.getData().length;
      const latestVisibleTime = chart.getData().at(-1)?.time ?? null;
      replay.exit(); replay.dispose(); chart.destroy(); host.remove();
      results.push({
        sourceCandles: size,
        visibleSourceCandlesAtFinalTarget: visibleSourceCandles,
        measuredTargets: samples.length,
        allSeekP50Ms: Number(percentile(samples, 0.5).toFixed(3)),
        allSeekP95Ms: Number(percentile(samples, 0.95).toFixed(3)),
        byKind: Object.fromEntries(Object.entries(sampleKinds).map(([kind, values]) => [kind, { count: values.length, p50Ms: Number(percentile(values, 0.5).toFixed(3)), p95Ms: Number(percentile(values, 0.95).toFixed(3)), maxMs: Number(Math.max(...values, 0).toFixed(3)) }])),
        latestVisibleTime,
      });
    }
    return { browser: navigator.userAgent, viewport: { width: innerWidth, height: innerHeight, dpr: devicePixelRatio }, indicators: ["EMA(14)", "RSI(14)", "BOLLINGER_BANDS(20,2)"], warmupSeeks: 4, results };
  }, { sizes, measuredTargets });
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser?.close();
  server.kill("SIGTERM");
}

async function waitForServer(url) {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    try { if ((await fetch(url)).ok) return; } catch { /* server is still starting */ }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Timed out waiting for ${url}`);
}
