#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";

const root = new URL("..", import.meta.url).pathname;
const projects = [
  { name: "Vanilla", directory: "vanilla", command: "start", url: "http://127.0.0.1:4200" },
  { name: "TypeScript", directory: "typescript", command: "dev", url: "http://127.0.0.1:4201", vite: true },
  { name: "React", directory: "react", command: "dev", url: "http://127.0.0.1:4202", vite: true },
  { name: "Vue", directory: "vue", command: "dev", url: "http://127.0.0.1:4203", vite: true },
  { name: "Nuxt", directory: "nuxt", command: "dev", url: "http://127.0.0.1:4204", isolatedBuild: true },
  { name: "Svelte", directory: "svelte", command: "dev", url: "http://127.0.0.1:4205", vite: true },
  { name: "Angular", directory: "angular", command: "start", url: "http://127.0.0.1:4206", isolatedWorkspace: true },
];
const selectedName = process.env.OPENKLINE_FRAMEWORK_EXAMPLE?.toLowerCase();
const selectedProjects = selectedName === undefined ? projects : projects.filter((project) => project.name.toLowerCase() === selectedName || project.directory === selectedName);
if (selectedProjects.length === 0) throw new Error(`Unknown framework example: ${selectedName}`);

const browser = await chromium.launch({ headless: true });
const isolatedCache = await mkdtemp(join(tmpdir(), "openkline-framework-vite-"));
const results = [];
try {
  for (const project of selectedProjects) {
    const sourceDirectory = join(root, "examples/integrations", project.directory);
    let cwd = sourceDirectory;
    let args = ["run", project.command];
    if (project.vite) {
      const configPath = join(isolatedCache, `${project.directory}.config.mjs`);
      const sourceConfig = join(cwd, "vite.config.ts");
      const sourceImport = existsSync(sourceConfig) ? `import config from ${JSON.stringify(pathToFileURL(sourceConfig).href)};\n` : "const config = {};\n";
      const isolatedConfig = `${sourceImport}export default { ...config, cacheDir: ${JSON.stringify(join(isolatedCache, project.directory))} };\n`;
      await writeFile(configPath, isolatedConfig, "utf8");
      args = [...args, "--", "--config", configPath];
    }
    const env = { ...process.env };
    if (project.isolatedBuild) {
      env.OPENKLINE_FRAMEWORK_BUILD_DIR = join(isolatedCache, `${project.directory}-build`);
      env.OPENKLINE_FRAMEWORK_VITE_CACHE_DIR = join(isolatedCache, `${project.directory}-vite-cache`);
    }
    let executable = "npm";
    if (project.isolatedWorkspace) {
      cwd = join(isolatedCache, `${project.directory}-workspace`);
      await mkdir(cwd, { recursive: true });
      await cp(join(sourceDirectory, "src"), join(cwd, "src"), { recursive: true });
      for (const entry of ["tsconfig.json", "tsconfig.app.json"]) await writeFile(join(cwd, entry), await readFile(join(sourceDirectory, entry)));
      await symlink(join(sourceDirectory, "node_modules"), join(cwd, "node_modules"));
      const workspace = JSON.parse(await readFile(join(sourceDirectory, "angular.json"), "utf8"));
      workspace.cli = { ...workspace.cli, cache: { ...workspace.cli?.cache, path: join(isolatedCache, `${project.directory}-cache`) } };
      await writeFile(join(cwd, "angular.json"), `${JSON.stringify(workspace, null, 2)}\n`, "utf8");
      executable = process.execPath;
      args = [join(sourceDirectory, "node_modules/@angular/cli/bin/ng.js"), "serve", "--host", "127.0.0.1", "--port", "4206", "--configuration", "development"];
    }
    const child = spawn(executable, args, { cwd, env, detached: true, stdio: ["ignore", "pipe", "pipe"] });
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
      try {
        await page.waitForFunction(() => document.querySelectorAll("canvas").length > 0);
      } catch (error) {
        const body = await page.locator("body").innerText().catch(() => "<body unavailable>");
        throw new Error(`${project.name}: chart did not mount; page=${JSON.stringify(body.slice(0, 1_000))}; errors=${JSON.stringify(errors)}; server=${serverOutput}`, { cause: error });
      }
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
  await rm(isolatedCache, { recursive: true, force: true });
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
