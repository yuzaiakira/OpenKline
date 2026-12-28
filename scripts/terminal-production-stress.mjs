import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { spawn } from "node:child_process";
import { chromium } from "@playwright/test";
import { chromiumLaunchOptions } from "./playwright-browser-selection.mjs";

const outputPath = process.env.OPENKLINE_TERMINAL_STRESS_OUTPUT ?? "artifacts/performance-high-scale/terminal-production-stress.json";
const sizes = [500, 1_000, 2_000, 10_000];
const baseUrl = "http://127.0.0.1:4175";
const server = spawn("npm", ["--prefix", "examples/nextjs-app-router", "run", "start", "--", "--port", "4175"], { stdio: "ignore", detached: process.platform !== "win32" });
let browser;

try {
  await waitForServer(`${baseUrl}/terminal`);
  const selection = chromiumLaunchOptions({ managedPath: chromium.executablePath() });
  browser = await chromium.launch({
    headless: true,
    executablePath: selection.executablePath ?? undefined,
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
  });
  const reports = [];
  for (const size of sizes) {
    const report = await runCatalogScenario(size, false);
    reports.push(report);
    console.log(JSON.stringify({ terminalStressProgress: report }));
  }
  const mobile = await runCatalogScenario(2_000, true);
  reports.push(mobile);
  console.log(JSON.stringify({ terminalStressProgress: mobile }));
  const result = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    route: "/terminal?stressSymbols=500|1000|2000|10000",
    browser: reports.find((report) => report.status === "ok")?.browser ?? null,
    reports,
  };
  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, `${JSON.stringify(result, null, 2)}\n`);
  console.log(JSON.stringify(result, null, 2));
} finally {
  await browser?.close();
  if (server.pid !== undefined) {
    if (process.platform === "win32") {
      server.kill("SIGTERM");
    } else {
      try {
        process.kill(-server.pid, "SIGTERM");
      } catch {
        server.kill("SIGTERM");
      }
    }
  }
}

async function runCatalogScenario(size, mobile) {
  let page;
  try {
    page = await browser.newPage({ viewport: mobile ? { width: 390, height: 844 } : { width: 1_440, height: 900 } });
    page.setDefaultTimeout(60_000);
    const started = performance.now();
    await page.goto(`${baseUrl}/terminal?stressSymbols=${size}`, { waitUntil: "domcontentloaded" });
    if (mobile) {
      await page.locator('main[data-chart-ready="true"]').waitFor();
      const reveal = page.getByRole("button", { name: "Show sidebar" });
      await reveal.waitFor({ state: "visible" });
      await reveal.click();
    }
    await page.locator("[data-terminal-stress-watchlist]").waitFor();
    const initialRenderMs = performance.now() - started;
    const search = page.getByLabel("Search watchlist");
    const firstRow = page.locator("[data-terminal-stress-watchlist] [data-stress-index]").first();
    const beforeSearch = performance.now();
    await search.fill(`SYN${String(Math.floor(size / 2)).padStart(5, "0")}`);
    await page.waitForFunction(() => document.querySelectorAll("[data-terminal-stress-watchlist] [data-stress-index]").length > 0);
    const searchMs = performance.now() - beforeSearch;
    await search.fill("");
    await firstRow.focus();
    const keyboardStarted = performance.now();
    for (let index = 0; index < 20; index += 1) await page.keyboard.press("ArrowDown");
    const keyboardMs = performance.now() - keyboardStarted;
    const scrollStarted = performance.now();
    await page.locator("[data-terminal-stress-watchlist]").evaluate((element) => {
      element.scrollTop = element.scrollHeight;
      element.dispatchEvent(new Event("scroll", { bubbles: true }));
    });
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => resolve())));
    const scrollMs = performance.now() - scrollStarted;
    const selectedRow = page.locator("[data-terminal-stress-watchlist] [data-stress-index]").last();
    const selectionStarted = performance.now();
    await selectedRow.click();
    const selectionMs = performance.now() - selectionStarted;
    const quoteStarted = performance.now();
    const beforeQuoteTick = await page.locator("[data-terminal-stress-watchlist]").getAttribute("data-stress-quote-tick");
    await page.waitForFunction((before) => document.querySelector("[data-terminal-stress-watchlist]")?.getAttribute("data-stress-quote-tick") !== before, beforeQuoteTick, { timeout: 3_500 });
    const afterQuoteTick = await page.locator("[data-terminal-stress-watchlist]").getAttribute("data-stress-quote-tick");
    const quoteUpdateMs = performance.now() - quoteStarted;
    const workspaceStarted = performance.now();
    await page.getByRole("button", { name: "Save workspace" }).click();
    await page.getByText(/Workspace saved locally/).waitFor();
    const persisted = await page.evaluate(() => Object.keys(localStorage).some((key) => key.includes("openkline")));
    await page.getByRole("button", { name: "Restore workspace" }).click();
    await page.getByText(/Workspace restored/).waitFor();
    const workspaceMs = performance.now() - workspaceStarted;
    const rowCount = await page.locator("[data-terminal-stress-watchlist] [data-stress-index]").count();
    const overflow = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, viewport: window.innerWidth }));
    return {
      status: "ok",
      browser: await page.evaluate(() => navigator.userAgent),
      size,
      mobile,
      initialRenderMs: round(initialRenderMs),
      searchMs: round(searchMs),
      keyboardMs: round(keyboardMs),
      scrollMs: round(scrollMs),
      selectionMs: round(selectionMs),
      quoteChanged: beforeQuoteTick !== afterQuoteTick,
      quoteUpdateMs: round(quoteUpdateMs),
      workspaceMs: round(workspaceMs),
      workspacePersisted: persisted,
      virtualizedDomRows: rowCount,
      catalogRows: await page.locator("[data-terminal-stress-watchlist]").getAttribute("data-stress-count"),
      horizontalOverflowPx: Math.max(0, overflow.width - overflow.viewport),
    };
  } catch (error) {
    return { status: "error", size, mobile, error: formatError(error) };
  } finally {
    await page?.close().catch(() => undefined);
  }
}

async function waitForServer(url) {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // Next is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function round(value) {
  return Number(value.toFixed(3));
}

function formatError(error) {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}
