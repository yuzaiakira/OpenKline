#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { chromium } from "@playwright/test";

const root = new URL("..", import.meta.url).pathname;
const port = Number(process.env.OPENKLINE_DOCS_PERF_PORT ?? 4211);
const origin = `http://127.0.0.1:${port}`;
const evidence = process.env.OPENKLINE_DOCS_PERF_EVIDENCE_DIR ?? join(tmpdir(), "openkline-task14-performance");
await mkdir(evidence, { recursive: true });
const server = spawn("npm", ["--prefix", "examples/documentation", "run", "dev", "--", "--port", String(port), "--strictPort", "--bypass-lock", "--force"], { cwd: root, detached: true, stdio: ["ignore", "pipe", "pipe"] });
let serverOutput = "";
const collect = (chunk) => { serverOutput = `${serverOutput}${chunk.toString()}`.slice(-20_000); };
server.stdout.on("data", collect);
server.stderr.on("data", collect);
let browser;
let browserSession;
try {
  await waitForServer(origin, server, () => serverOutput);
  browser = await chromium.launch({ headless: true });
  browserSession = await browser.newBrowserCDPSession();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  await page.addInitScript(() => {
    globalThis.__openKlineLongTasks = [];
    if (typeof PerformanceObserver !== "undefined") {
      try { new PerformanceObserver((list) => globalThis.__openKlineLongTasks.push(...list.getEntries().map((entry) => entry.duration))).observe({ type: "longtask", buffered: true }); } catch { /* Long Tasks are not available in every engine. */ }
    }
  });
  await page.goto(`${origin}/playground/`, { waitUntil: "load" });
  await page.locator(".play-chart-host canvas").waitFor({ state: "visible" });
  await page.locator(".setting-section-tabs button").filter({ hasText: /^Data$/ }).click();
  const countSelect = page.getByLabel("Candle count");
  const dataSummary = page.locator(".data-summary b");
  const datasetMeasurements = [];
  const browserProcessInfo = await browserSession.send("SystemInfo.getProcessInfo");

  async function setCount(count, stress = false) {
    if (stress) page.once("dialog", (dialog) => { void dialog.accept(); });
    const longTaskStart = await page.evaluate(() => globalThis.__openKlineLongTasks?.length ?? 0);
    const started = await page.evaluate(() => performance.now());
    const processSamples = [];
    const sampleProcessMemory = async () => { processSamples.push(await readProcessMemory(browserProcessInfo.processInfo)); };
    const memoryTimer = count === 1_000_000 ? setInterval(() => { void sampleProcessMemory(); }, 50) : null;
    await countSelect.selectOption(String(count));
    await page.waitForFunction((expected) => document.querySelector(".data-summary b")?.textContent?.replaceAll(",", "") === String(expected) && (expected !== 1_000_000 || document.querySelector(".large-data-progress")?.getAttribute("data-large-data-state") === "ready"), count);
    await page.locator(".play-chart-host canvas").screenshot();
    if (memoryTimer !== null) clearInterval(memoryTimer);
    if (count === 1_000_000) await sampleProcessMemory();
    const runtimeSession = count === 1_000_000 ? await page.context().newCDPSession(page) : null;
    const cdpHeap = runtimeSession === null ? null : await runtimeSession.send("Runtime.getHeapUsage");
    await runtimeSession?.detach();
    const browserProcessMemory = processSamples.length === 0 ? null : {
      sampleCount: processSamples.length,
      sampledPeakProcessRssBytes: Math.max(...processSamples.map((sample) => sample.currentRssBytes)),
      summedPerProcessHighWaterRssBytes: processSamples.at(-1)?.highWaterRssBytes ?? 0,
      finalCurrentProcessRssBytes: processSamples.at(-1)?.currentRssBytes ?? 0,
    };
    const ended = await page.evaluate(() => {
      const entries = performance.getEntriesByType("measure").filter((entry) => entry.name.startsWith("openkline.largeData."));
      const chunks = entries.filter((entry) => entry.name === "openkline.largeData.mappingChunk").map((entry) => entry.duration).sort((a, b) => a - b);
      const percentile = (values, fraction) => values[Math.max(0, Math.ceil(values.length * fraction) - 1)] ?? 0;
      return { at: performance.now(), memory: performance.memory?.usedJSHeapSize ?? null, longTasks: globalThis.__openKlineLongTasks ?? [], stages: entries.filter((entry) => entry.name !== "openkline.largeData.mappingChunk").map((entry) => ({ name: entry.name, durationMs: Number(entry.duration.toFixed(2)) })), mappingChunks: { count: chunks.length, p50Ms: Number(percentile(chunks, 0.5).toFixed(2)), p95Ms: Number(percentile(chunks, 0.95).toFixed(2)), maxMs: Number((chunks.at(-1) ?? 0).toFixed(2)) } };
    });
    const measurement = { candles: count, actionToScreenshotMs: Number((ended.at - started).toFixed(2)), jsHeapUsedBytes: ended.memory, cdpHeap: count === 1_000_000 ? cdpHeap : undefined, browserProcessMemory, newLongTasksMs: ended.longTasks.slice(longTaskStart), largeDataStages: count === 1_000_000 ? ended.stages : undefined, mappingChunks: count === 1_000_000 ? ended.mappingChunks : undefined };
    await writeFile(join(evidence, "performance-partial.json"), `${JSON.stringify({ datasets: [...datasetMeasurements, measurement] }, null, 2)}\n`);
    return measurement;
  }

  for (const count of [1_000, 10_000, 100_000]) datasetMeasurements.push(await setCount(count));
  page.once("dialog", (dialog) => { void dialog.accept(); });
  await countSelect.selectOption("1000000");
  await page.waitForFunction(() => ["generating", "mapping"].includes(document.querySelector(".large-data-progress")?.getAttribute("data-large-data-state") ?? ""));
  await page.getByRole("button", { name: "Cancel preparation" }).click();
  await page.waitForFunction(() => document.querySelector(".large-data-progress")?.getAttribute("data-large-data-state") === "cancelled");
  assert.equal((await dataSummary.innerText()).replaceAll(",", ""), "100000", "cancellation should retain the previous chart data");
  await page.getByRole("button", { name: "Retry preparation" }).click();
  await page.waitForFunction(() => ["generating", "mapping"].includes(document.querySelector(".large-data-progress")?.getAttribute("data-large-data-state") ?? ""));
  await countSelect.selectOption("1000");
  await page.waitForFunction(() => document.querySelector(".data-summary b")?.textContent?.replaceAll(",", "") === "1000" && document.querySelector(".large-data-progress") === null);
  const largeDataCancellation = { cancelledWhilePreparing: true, retrySupersededByNewerDataset: true, previousChartRetainedOnCancel: true };
  const stressMeasurement = await setCount(1_000_000, true);
  datasetMeasurements.push(stressMeasurement);
  await writeFile(join(evidence, "playground-million-candles.png"), await page.screenshot({ fullPage: false }));

  const updateMeasurements = [];
  for (let index = 0; index < 50; index += 1) {
    const count = index % 2 === 0 ? 1_000 : 10_000;
    updateMeasurements.push(await setCount(count));
  }
  const updateLatencies = updateMeasurements.map((item) => item.actionToScreenshotMs).sort((a, b) => a - b);
  const percentile = (values, fraction) => values[Math.max(0, Math.ceil(values.length * fraction) - 1)] ?? 0;

  await setCount(1_000);
  await page.locator(".setting-section-tabs button").filter({ hasText: /^Indicators/ }).click();
  const indicatorTimes = [];
  for (let index = 0; index < 20; index += 1) {
    const started = await page.evaluate(() => performance.now());
    await page.locator(".indicator-catalog-item").first().click();
    await page.getByRole("dialog").waitFor();
    await page.getByRole("button", { name: "Apply settings", exact: true }).click();
    await page.locator(".indicator-instance").first().waitFor();
    await page.locator(".indicator-instance").first().getByRole("button", { name: "Remove indicator" }).click();
    await page.waitForFunction(() => document.querySelectorAll(".indicator-instance").length === 0);
    await page.locator(".play-chart-host canvas").screenshot();
    indicatorTimes.push(await page.evaluate((begin) => performance.now() - begin, started));
  }

  const themeTimes = [];
  for (let index = 0; index < 30; index += 1) {
    const started = await page.evaluate(() => performance.now());
    await page.getByRole("button", { name: /Switch to (light|dark) theme/ }).click();
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    themeTimes.push(await page.evaluate((begin) => performance.now() - begin, started));
  }

  const lifecycle = [];
  await page.locator(".setting-section-tabs button").filter({ hasText: /^Data$/ }).click();
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await page.waitForFunction(() => document.querySelector(".data-summary b")?.textContent?.replaceAll(",", "") === "150");
  for (let index = 0; index < 30; index += 1) {
    await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Examples", exact: true }).click();
    await page.getByRole("heading", { name: "Example Gallery", exact: true }).waitFor();
    assert.equal(await page.locator("canvas").count(), 0, `Example index retained a canvas at cycle ${index + 1}`);
    await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Playground", exact: true }).click();
    await page.locator(".play-chart-host canvas").waitFor({ state: "visible" });
    lifecycle.push(await page.locator("canvas").count());
  }
  await page.evaluate(() => { window.history.pushState(null, "", "/api-reference/"); window.dispatchEvent(new PopStateEvent("popstate")); });
  await page.waitForFunction(() => window.location.pathname === "/api-reference/");
  await page.context().newCDPSession(page).then(async (session) => { await session.send("HeapProfiler.enable"); await session.send("HeapProfiler.collectGarbage"); await session.detach(); });
  const finalHeap = await page.evaluate(() => performance.memory?.usedJSHeapSize ?? null);
  assert.deepEqual(errors, [], "Documentation performance workflow emitted browser errors");
  assert.equal(await page.locator("canvas").count(), 0, "Chart canvases should be disposed after leaving Playground");

  const report = {
    status: "pass",
    note: "Action-to-screenshot includes synchronous work, scheduling, and screenshot completion; it is not GPU completion time. Browser process RSS uses sampled /proc process data; summed per-process high-water RSS is an aggregate, not a simultaneous peak.",
    datasets: datasetMeasurements,
    largeDataCancellation,
    repeatedDatasetSwitches: { count: updateMeasurements.length, actionToScreenshotMs: { p50: percentile(updateLatencies, 0.5), p95: percentile(updateLatencies, 0.95), max: updateLatencies.at(-1) } },
    indicatorAddRemoveCycles: { count: indicatorTimes.length, actionToScreenshotMs: { p50: percentile(indicatorTimes.slice().sort((a, b) => a - b), 0.5), p95: percentile(indicatorTimes.slice().sort((a, b) => a - b), 0.95) } },
    themeSwitches: { count: themeTimes.length, twoAnimationFrameMs: { p50: percentile(themeTimes.slice().sort((a, b) => a - b), 0.5), p95: percentile(themeTimes.slice().sort((a, b) => a - b), 0.95) } },
    playgroundOpenCloseCycles: lifecycle.length,
    peakChartsDuringPlaygroundCycles: Math.max(...lifecycle),
    canvasCountAfterDisposal: 0,
    finalHeapUsedBytes: finalHeap,
    browserErrors: errors.length,
    evidence: join(evidence, "playground-million-candles.png"),
  };
  await writeFile(join(evidence, "performance.json"), `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report, null, 2));
} finally {
  try { await browserSession?.detach(); } catch { /* The browser may already have closed after a failed workflow. */ }
  await browser?.close();
  try { process.kill(-server.pid, "SIGTERM"); } catch { server.kill("SIGTERM"); }
}

async function waitForServer(url, child, output) {
  let latest = "no response yet";
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null || child.signalCode !== null) throw new Error(`Docs server exited before readiness: ${output()}`);
    try { const response = await fetch(url); if (response.ok) return; latest = `HTTP ${response.status}`; }
    catch (error) { latest = error instanceof Error ? error.message : String(error); }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Docs server was not ready at ${url}: ${latest}\n${output()}`);
}

async function readProcessMemory(processes) {
  const values = await Promise.all(processes.map(async (processInfo) => {
    try {
      const status = await readFile(`/proc/${processInfo.id}/status`, "utf8");
      const current = status.match(/^VmRSS:\s+(\d+) kB$/m);
      const highWater = status.match(/^VmHWM:\s+(\d+) kB$/m);
      return { currentRssBytes: Number(current?.[1] ?? 0) * 1024, highWaterRssBytes: Number(highWater?.[1] ?? 0) * 1024 };
    } catch { return { currentRssBytes: 0, highWaterRssBytes: 0 }; }
  }));
  return { currentRssBytes: values.reduce((total, item) => total + item.currentRssBytes, 0), highWaterRssBytes: values.reduce((total, item) => total + item.highWaterRssBytes, 0) };
}
