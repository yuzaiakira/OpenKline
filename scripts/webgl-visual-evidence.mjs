import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { spawn } from "node:child_process";
import { chromium } from "@playwright/test";
import { chromiumLaunchOptions } from "./playwright-browser-selection.mjs";

const outputDirectory = resolve(process.env.OPENKLINE_VISUAL_OUTPUT_DIR ?? "/tmp/openkline-task05/visuals");
const testPort = Number(process.env.OPENKLINE_TEST_PORT ?? 4173);
const baseUrl = `http://127.0.0.1:${testPort}/examples/renderer-lab/index.html`;
const server = spawn(process.execPath, ["scripts/serve-example.mjs"], { stdio: "ignore" });
let browser;
const manifest = { browser: null, captureMethod: "Playwright screenshots of paired deterministic Renderer Lab chart hosts", scenarios: [] };
const reusableContexts = new Map();

try {
  await mkdir(outputDirectory, { recursive: true });
  await waitForServer(baseUrl);
  const options = chromiumLaunchOptions({ managedPath: chromium.executablePath() });
  browser = await chromium.launch({ headless: true, executablePath: options.executablePath ?? undefined, args: ["--no-sandbox", "--disable-dev-shm-usage"] });

  async function capturePair({ name, viewport, dpr, mode = "compare", series = "candlestick", theme = "dark", count = 1_000, direction = "ltr", axis = "left", crosshair = false }) {
    const key = `${viewport.width}x${viewport.height}@${dpr}`;
    let active = reusableContexts.get(key);
    if (active === undefined) {
      const context = await browser.newContext({ viewport, deviceScaleFactor: dpr });
      const page = await context.newPage();
      await page.goto(baseUrl);
      active = { context, page };
      reusableContexts.set(key, active);
      await page.locator("#mode").selectOption(mode);
      await page.locator("#series").selectOption(series);
      await page.locator("#count").selectOption(String(count));
      await page.locator("#theme").selectOption(theme);
      await page.locator("#direction").selectOption(direction);
      await page.locator("#axis").selectOption(axis);
      await page.locator("#indicators").setChecked(true);
      await page.locator("#drawings").setChecked(true);
      await page.getByRole("button", { name: "Render", exact: true }).click();
    } else {
      const page = active.page;
      await page.locator("#mode").selectOption(mode);
      await page.locator("#series").selectOption(series);
      await page.locator("#count").selectOption(String(count));
      await page.locator("#theme").selectOption(theme);
      await page.locator("#direction").selectOption(direction);
      await page.locator("#axis").selectOption(axis);
      await page.evaluate((configuration) => globalThis.__openKlineRendererLab.configure(configuration), {
        kind: series,
        count,
        theme,
        direction,
        axisPosition: axis,
      });
    }
    const { page } = active;
    if (crosshair) await page.evaluate(() => globalThis.__openKlineRendererLab.activeCharts.forEach(({ chart }) => chart.setCrosshairAtTime(chart.getVisibleTimeRange().to)));
    await page.evaluate(() => new Promise((resolveFrame) => requestAnimationFrame(() => requestAnimationFrame(resolveFrame))));
    const records = [];
    const hosts = page.locator(".chart-host");
    for (let index = 0; index < await hosts.count(); index += 1) {
      const filename = `${name}-${index === 0 ? "canvas2d" : "webgl2"}.png`;
      const filepath = resolve(outputDirectory, filename);
      await hosts.nth(index).screenshot({ path: filepath });
      records.push({ backend: index === 0 ? "canvas2d" : mode === "compare" ? "webgl2" : mode, filepath });
    }
    manifest.scenarios.push({ name, viewport, dpr, series, theme, bars: count, direction, axis, crosshair, captures: records });
  }

  manifest.browser = await browser.version();
  for (const theme of ["dark", "light"]) {
    for (const series of ["candlestick", "ohlc", "hollow-candlestick", "heikin-ashi", "line", "area", "baseline", "volume", "histogram"]) {
      await capturePair({ name: `desktop-dpr1-${theme}-${series}`, viewport: { width: 1440, height: 900 }, dpr: 1, series, theme });
    }
  }
  await capturePair({ name: "desktop-dpr2-rtl-right-dense-candle", viewport: { width: 1440, height: 900 }, dpr: 2, series: "candlestick", theme: "light", count: 100_000, direction: "rtl", axis: "right", crosshair: true });
  await capturePair({ name: "narrow-dpr1-rtl-volume-multipane", viewport: { width: 390, height: 844 }, dpr: 1, series: "volume", theme: "dark", count: 1_000, direction: "rtl", axis: "left", crosshair: true });

  const restoredPage = reusableContexts.get("1440x900@1").page;
  await restoredPage.getByRole("button", { name: "Render", exact: true }).click();
  const renderCountBeforeRestore = await restoredPage.evaluate(() => {
    const records = JSON.parse(document.querySelector("#details")?.textContent ?? "{}").renderers ?? [];
    return records.find((item) => item.actualBackend === "webgl2-hybrid")?.webgl?.renderCount ?? 0;
  });
  await restoredPage.getByRole("button", { name: "Lose and restore GPU context" }).click();
  await restoredPage.waitForFunction((previousRenderCount) => {
    const records = JSON.parse(document.querySelector("#details")?.textContent ?? "{}").renderers ?? [];
    const renderer = records.find((item) => item.actualBackend === "webgl2-hybrid");
    return renderer?.webgl?.resourceSetCount >= 2 && renderer.webgl.renderCount > previousRenderCount && renderer.webgl.drawCalls > 0;
  }, renderCountBeforeRestore);
  await restoredPage.evaluate(() => new Promise((resolveFrame) => requestAnimationFrame(() => requestAnimationFrame(resolveFrame))));
  const restoredDiagnostics = await restoredPage.evaluate(() => JSON.parse(document.querySelector("#details")?.textContent ?? "{}").renderers ?? []);
  console.log(JSON.stringify({ contextRestorationDiagnostics: { renderCountBeforeRestore, renderers: restoredDiagnostics } }));
  for (let index = 0; index < 2; index += 1) {
    const filepath = resolve(outputDirectory, `desktop-dpr1-context-restored-${index === 0 ? "canvas2d" : "webgl2"}.png`);
    await restoredPage.locator(".chart-host").nth(index).screenshot({ path: filepath });
    if (index === 0) manifest.scenarios.push({ name: "desktop-dpr1-context-restored", viewport: { width: 1440, height: 900 }, dpr: 1, series: "candlestick", theme: "dark", bars: 1_000, captures: [] });
    manifest.scenarios.at(-1).captures.push({ backend: index === 0 ? "canvas2d" : "webgl2-after-context-restore", filepath });
  }
  const fallbackPage = restoredPage;
  await fallbackPage.locator("#mode").selectOption("webgl2");
  await fallbackPage.locator("#chart-count").selectOption("1");
  await fallbackPage.locator("#count").selectOption("1000");
  await fallbackPage.evaluate(() => {
    const prototype = HTMLCanvasElement.prototype;
    const original = prototype.getContext;
    prototype.getContext = function(type, ...args) {
      if (type === "webgl2") return null;
      return Reflect.apply(original, this, [type, ...args]);
    };
    try { globalThis.__openKlineRendererLab.render(); }
    finally { prototype.getContext = original; }
  });
  await fallbackPage.waitForFunction(() => document.querySelector("#details")?.textContent?.includes("canvas2d-fallback"));
  const fallbackFile = resolve(outputDirectory, "desktop-dpr1-webgl-unavailable-canvas-fallback.png");
  await fallbackPage.locator(".chart-host").first().screenshot({ path: fallbackFile });
  manifest.scenarios.push({ name: "desktop-dpr1-webgl-unavailable-canvas-fallback", viewport: { width: 1440, height: 900 }, dpr: 1, series: "candlestick", theme: "dark", bars: 1_000, captures: [{ backend: "canvas2d-fallback", filepath: fallbackFile }] });
  for (const { context } of reusableContexts.values()) await context.close();

  const manifestPath = resolve(outputDirectory, "manifest.json");
  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(JSON.stringify({ manifestPath, scenarioCount: manifest.scenarios.length, captureCount: manifest.scenarios.reduce((total, scenario) => total + scenario.captures.length, 0) }, null, 2));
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
