#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "@playwright/test";

const root = new URL("..", import.meta.url).pathname;
const projects = [
  { name: "Vanilla", directory: "vanilla", command: "start", url: "http://127.0.0.1:4200" },
  { name: "TypeScript", directory: "typescript", command: "dev", url: "http://127.0.0.1:4201" },
  { name: "React", directory: "react", command: "dev", url: "http://127.0.0.1:4202" },
  { name: "Vue", directory: "vue", command: "dev", url: "http://127.0.0.1:4203" },
  { name: "Nuxt", directory: "nuxt", command: "dev", url: "http://127.0.0.1:4204" },
  { name: "Svelte", directory: "svelte", command: "dev", url: "http://127.0.0.1:4205" },
  { name: "Angular", directory: "angular", command: "start", url: "http://127.0.0.1:4206" },
];

const browser = await chromium.launch({ headless: true });
const results = [];
try {
  for (const project of projects) {
    const cwd = `${root}examples/integrations/${project.directory}`;
    const child = spawn("npm", ["run", project.command], { cwd, detached: true, stdio: ["ignore", "pipe", "pipe"] });
    let serverOutput = "";
    const collect = (chunk) => { serverOutput = `${serverOutput}${chunk.toString()}`.slice(-16_000); };
    child.stdout.on("data", collect);
    child.stderr.on("data", collect);
    try {
      await waitForReady(project.url, child, () => serverOutput);
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
      await page.goto(project.url, { waitUntil: "load" });
      await page.waitForFunction(() => document.querySelectorAll("canvas").length > 0);
      const canvasCount = await page.locator("canvas").count();
      await page.getByRole("button", { name: "Add SMA", exact: true }).click();
      await page.getByRole("button", { name: "Start trend line", exact: true }).click();
      await page.getByRole("button", { name: /theme/i }).click();
      try {
        await page.waitForFunction(() => (document.querySelector('[role="status"]')?.textContent ?? "").toLowerCase().includes("update"), null, { timeout: 10_000 });
      } catch (error) {
        const status = await page.locator('[role="status"]').allTextContents();
        throw new Error(`${project.name}: local update status did not arrive; status=${JSON.stringify(status)}; errors=${JSON.stringify(errors)}`, { cause: error });
      }
      const chartBox = await page.locator("canvas").first().boundingBox();
      assert(chartBox !== null && chartBox.width > 100 && chartBox.height > 100, `${project.name}: chart canvas has no useful size`);
      const initialSize = { width: chartBox.width, height: chartBox.height };
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForFunction(() => {
        const canvas = document.querySelector("canvas");
        return canvas !== null && canvas.getBoundingClientRect().width > 100;
      });
      const mobileWidth = await page.locator("canvas").first().evaluate((canvas) => canvas.getBoundingClientRect().width);
      assert(mobileWidth > 100, `${project.name}: canvas did not resize with the narrow viewport`);
      assert.deepEqual(errors, [], `${project.name}: browser errors`);
      await page.close();
      results.push({ name: project.name, status: "pass", canvasCount, initialSize, mobileWidth, pageErrors: errors.length });
      console.log(`${project.name}: pass`);
    } finally {
      if (child.pid !== undefined) {
        try { process.kill(-child.pid, "SIGTERM"); } catch { child.kill("SIGTERM"); }
        await new Promise((resolve) => {
          if (child.exitCode !== null || child.signalCode !== null) { resolve(); return; }
          const timeout = setTimeout(resolve, 3_000);
          child.once("exit", () => { clearTimeout(timeout); resolve(); });
        });
      }
    }
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify({ frameworkExamples: results }, null, 2));

async function waitForReady(url, child, output) {
  const deadline = Date.now() + 120_000;
  let lastError = "no response yet";
  while (Date.now() < deadline) {
    if (child.exitCode !== null || child.signalCode !== null) throw new Error(`Dev server exited early at ${url}\n${output()}`);
    try {
      const response = await fetch(url);
      if (response.ok) return;
      lastError = `HTTP ${response.status}`;
    } catch (error) { lastError = error instanceof Error ? error.message : String(error); }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Dev server did not become ready at ${url}: ${lastError}\n${output()}`);
}
