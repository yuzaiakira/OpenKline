#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { chromium } from "@playwright/test";

const root = new URL("..", import.meta.url).pathname;
const port = Number(process.env.OPENKLINE_DOCS_PERF_PORT ?? 4211);
const origin = `http://127.0.0.1:${port}`;
const evidence = process.env.OPENKLINE_DOCS_PERF_EVIDENCE_DIR ?? join(tmpdir(), "openkline-task14-performance");
await mkdir(evidence, { recursive: true });
const server = spawn("npm", ["--prefix", "examples/documentation", "run", "dev", "--", "--port", String(port), "--strictPort"], { cwd: root, detached: true, stdio: ["ignore", "pipe", "pipe"] });
let serverOutput = "";
const collect = (chunk) => { serverOutput = `${serverOutput}${chunk.toString()}`.slice(-20_000); };
server.stdout.on("data", collect);
server.stderr.on("data", collect);
let browser;
try {
  await waitForServer(origin, server, () => serverOutput);
  browser = await chromium.launch({ headless: true });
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

  async function setCount(count, stress = false) {
    if (stress) page.once("dialog", (dialog) => { void dialog.accept(); });
    const longTaskStart = await page.evaluate(() => globalThis.__openKlineLongTasks?.length ?? 0);
    const started = await page.evaluate(() => performance.now());
    await countSelect.selectOption(String(count));
    await page.waitForFunction((expected) => document.querySelector(".data-summary b")?.textContent?.replaceAll(",", "") === String(expected), count);
    await page.locator(".play-chart-host canvas").screenshot();
    const ended = await page.evaluate(() => ({ at: performance.now(), memory: performance.memory?.usedJSHeapSize ?? null, longTasks: globalThis.__openKlineLongTasks ?? [] }));
    const measurement = { candles: count, actionToScreenshotMs: Number((ended.at - started).toFixed(2)), jsHeapUsedBytes: ended.memory, newLongTasksMs: ended.longTasks.slice(longTaskStart) };
    await writeFile(join(evidence, "performance-partial.json"), `${JSON.stringify({ datasets: [...datasetMeasurements, measurement] }, null, 2)}\n`);
    return measurement;
  }

  for (const count of [1_000, 10_000, 100_000]) datasetMeasurements.push(await setCount(count));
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
    note: "Action-to-screenshot includes synchronous work, scheduling, and screenshot completion; it is not GPU completion time. Browser JS heap is Chromium performance.memory only, not process RSS or external memory.",
    datasets: datasetMeasurements,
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
