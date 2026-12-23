import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { spawn } from "node:child_process";
import { chromium } from "@playwright/test";
import { chromiumLaunchOptions } from "./playwright-browser-selection.mjs";

const outputPath = process.env.OPENKLINE_HIGH_SCALE_PROFILE_OUTPUT ?? "artifacts/performance-high-scale/high-scale-cpu-profile.json";
const baseUrl = "http://127.0.0.1:4173/examples/vanilla/index.html";
const server = spawn(process.execPath, ["scripts/serve-example.mjs"], { stdio: "ignore" });
let browser;

try {
  await waitForServer(baseUrl);
  const selection = chromiumLaunchOptions({ managedPath: chromium.executablePath() });
  browser = await chromium.launch({
    headless: true,
    executablePath: selection.executablePath ?? undefined,
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", "--js-flags=--expose-gc"],
  });
  const page = await browser.newPage({ viewport: { width: 1_440, height: 900 } });
  page.setDefaultTimeout(120_000);
  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  await page.evaluate(async () => {
    const module = await import("/dist/src/index.js");
    const root = document.createElement("div");
    root.style.cssText = "width: 920px; height: 560px";
    document.body.append(root);
    const chart = module.createChart(root, { width: 920, height: 560 });
    const series = chart.addCandlestickSeries({ id: "profile-price" });
    const start = Date.UTC(2026, 0, 1);
    const data = Array.from({ length: 1_000_000 }, (_, index) => {
      const close = 100 + Math.sin(index / 23) * 4 + index / 1_000_000;
      return { time: start + index * 60_000, open: close - 0.5, high: close + 1, low: close - 1, close, volume: 1_000 + (index % 10_000) };
    });
    globalThis.__openklineProfileState = { chart, series, data, root };
  });
  const session = await page.context().newCDPSession(page);
  await session.send("Profiler.enable");
  const profiles = {};
  for (const phase of ["setData", "fitContent"]) {
    await session.send("Profiler.start");
    const timing = await page.evaluate(async (currentPhase) => {
      const state = globalThis.__openklineProfileState;
      const started = performance.now();
      if (currentPhase === "setData") state.series.setData(state.data);
      else {
        state.chart.fitContent();
        await new Promise((resolve) => requestAnimationFrame(resolve));
      }
      return performance.now() - started;
    }, phase);
    const stopped = await session.send("Profiler.stop");
    profiles[phase] = { durationMs: Number(timing.toFixed(3)), topFunctions: summarize(stopped.profile), profile: stopped.profile };
  }
  await page.evaluate(() => {
    const previous = globalThis.__openklineProfileState;
    previous.chart.destroy();
    previous.root.remove();
    globalThis.__openklineProfileState = null;
    globalThis.gc?.();
  });
  await page.evaluate(async () => {
    const module = await import("/dist/src/index.js");
    const root = document.createElement("div");
    root.style.cssText = "width: 1200px; height: 620px";
    document.body.append(root);
    const chart = module.createChart(root, { width: 1200, height: 620, timeZone: "UTC" });
    const data = Array.from({ length: 100_000 }, (_, index) => {
      const close = 100 + Math.sin(index / 23) * 4 + index / 100_000;
      return { time: Date.UTC(2026, 0, 1) + index * 60_000, open: close - 0.5, high: close + 1, low: close - 1, close, volume: 1_000 + index % 10_000 };
    });
    chart.setData(data);
    chart.fitContent();
    chart.addIndicator("EMA", { period: 34 });
    chart.addIndicator("RSI", { period: 14, pane: "new" });
    globalThis.__openKlineCorrectionProfileState = { chart, root, data };
  });
  await session.send("Profiler.start");
  const correctionTiming = await page.evaluate(() => {
    const state = globalThis.__openKlineCorrectionProfileState;
    const started = performance.now();
    for (let correction = 0; correction < 5; correction += 1) {
      const index = 50_000 + correction;
      const source = state.data[index];
      const delta = (correction + 1) / 100_000;
      state.chart.update({ ...source, close: source.close + delta, high: source.high + delta });
    }
    return performance.now() - started;
  });
  const correctionStopped = await session.send("Profiler.stop");
  profiles.fiveHistoricalCorrections = {
    candles: 100_000,
    indicatorIds: ["EMA", "RSI"],
    correctionTimingMs: Number(correctionTiming.toFixed(3)),
    topFunctions: summarize(correctionStopped.profile),
    profile: correctionStopped.profile,
  };
  await page.evaluate(() => {
    const state = globalThis.__openKlineCorrectionProfileState;
    state.chart.destroy();
    state.root.remove();
    globalThis.__openKlineCorrectionProfileState = null;
    globalThis.gc?.();
  });
  const result = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    count: 1_000_000,
    browser: await page.evaluate(() => navigator.userAgent),
    profiles,
  };
  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, `${JSON.stringify(result, null, 2)}\n`);
  console.log(JSON.stringify({ outputPath, summary: Object.fromEntries(Object.entries(profiles).map(([key, value]) => [key, { durationMs: value.durationMs ?? value.correctionTimingMs, topFunctions: value.topFunctions.slice(0, 12) }])) }, null, 2));
  await page.close();
} finally {
  await browser?.close();
  server.kill("SIGTERM");
}

function summarize(profile) {
  const nodes = new Map((profile.nodes ?? []).map((node) => [node.id, node]));
  const totals = new Map();
  for (let index = 0; index < (profile.samples ?? []).length; index += 1) {
    const node = nodes.get(profile.samples[index]);
    if (node === undefined) continue;
    const key = `${node.callFrame.functionName || "(anonymous)"} · ${node.callFrame.url || "native"}`;
    totals.set(key, (totals.get(key) ?? 0) + (profile.timeDeltas?.[index] ?? 0));
  }
  return [...totals.entries()]
    .sort((left, right) => right[1] - left[1])
    .slice(0, 40)
    .map(([functionName, microseconds]) => ({ functionName, selfMs: Number((microseconds / 1_000).toFixed(3)) }));
}

async function waitForServer(url) {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // Server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Timed out waiting for ${url}`);
}
