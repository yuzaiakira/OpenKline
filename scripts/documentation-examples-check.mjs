#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { mkdtemp, mkdir, readFile, rm, stat } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const docs = join(root, "examples/documentation");
const evidence = process.env.OPENKLINE_DOCS_EVIDENCE_DIR ?? join(tmpdir(), "openkline-task14-visual");
await mkdir(evidence, { recursive: true });
const generatedModule = await readFile(join(docs, "src/example-code.ts"), "utf8");
const transpiledModule = ts.transpileModule(generatedModule, { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } }).outputText;
const codeGenerator = await import(`data:text/javascript;base64,${Buffer.from(transpiledModule).toString("base64")}`);
const examples = JSON.parse(await readFile(join(docs, "examples.json"), "utf8"));
const selectedIds = process.env.OPENKLINE_DOCS_EXAMPLE_IDS?.split(",").map((value) => value.trim()).filter(Boolean) ?? null;
const examplesToVisit = selectedIds === null ? examples : examples.filter((example) => selectedIds.includes(example.id));
if (selectedIds !== null) assert.equal(examplesToVisit.length, selectedIds.length, "Every requested example ID exists");
const sampleCandles = Array.from({ length: 10 }, (_value, index) => {
  const close = 80 + index * 0.3;
  const open = close - 0.15;
  return { time: Date.UTC(2026, 0, 1) + index * 60_000, open, high: close + 0.4, low: open - 0.3, close, volume: 300 + index * 10 };
});

function parseTemplate(source, framework) {
  if (framework === "vue" || framework === "nuxt") {
    const match = source.match(/<script setup lang="ts">([\s\S]*?)<\/script>/);
    assert.ok(match, `${framework} source has a script setup block`);
    return match[1];
  }
  if (framework === "svelte") {
    const match = source.match(/<script lang="ts">([\s\S]*?)<\/script>/);
    assert.ok(match, "Svelte source has a script block");
    return match[1];
  }
  return source;
}

for (const example of examples) {
  const code = codeGenerator.generateExampleCode(example, JSON.stringify(sampleCandles, null, 2));
  assert.ok(code.includes("createChart") || code.includes("createOpenKlineWidget"), `${example.id} source constructs the represented chart`);
  assert.equal(/from\s+["'][^"']*(?:\/src\/|\.\.[/\\])/.test(code), false, `${example.id} source does not use a repository-private import`);
  assert.equal(code.includes("deterministicCandles"), false, `${example.id} source does not leave a fixture placeholder`);
  assert.ok(/destroy\(\)|ngOnDestroy/.test(code), `${example.id} source includes disposal`);
  const framework = example.framework;
  const parsed = parseTemplate(code, framework);
  const transpile = ts.transpileModule(parsed, { reportDiagnostics: true, compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } });
  const syntaxErrors = (transpile.diagnostics ?? []).filter((item) => item.category === ts.DiagnosticCategory.Error);
  assert.deepEqual(syntaxErrors.map((item) => ts.flattenDiagnosticMessageText(item.messageText, " ")), [], `${example.id} generated ${framework ?? "JavaScript"} source parses`);
  if (example.indicators?.length) for (const indicator of example.indicators) assert.ok(code.includes(indicator), `${example.id} source includes ${indicator}`);
}

const build = spawnSync("npm", ["--prefix", "examples/documentation", "run", "build"], { cwd: root, encoding: "utf8", maxBuffer: 8 * 1024 * 1024 });
if (build.status !== 0) throw new Error(`Documentation build failed\n${build.stdout}\n${build.stderr}`);

const output = join(docs, "dist");
const mime = new Map([[".html", "text/html; charset=utf-8"], [".js", "text/javascript; charset=utf-8"], [".css", "text/css; charset=utf-8"], [".json", "application/json; charset=utf-8"], [".svg", "image/svg+xml"]]);
const server = createServer(async (request, response) => {
  const pathname = new URL(request.url ?? "/", "http://127.0.0.1").pathname;
  const decoded = decodeURIComponent(pathname);
  let file = resolve(output, `.${decoded}`);
  if (!file.startsWith(output + sep) && file !== join(output, "index.html")) { response.writeHead(403).end(); return; }
  try { if ((await stat(file)).isDirectory()) file = join(file, "index.html"); } catch { file = join(output, "index.html"); }
  try { const body = await readFile(file); response.writeHead(200, { "content-type": mime.get(extname(file)) ?? "application/octet-stream", "cache-control": "no-store" }); response.end(body); }
  catch { response.writeHead(404).end("missing documentation asset"); }
});
await new Promise((resolveListen, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolveListen); });
const address = server.address();
if (address === null || typeof address === "string") throw new Error("Documentation verification server did not start");
const origin = `http://127.0.0.1:${address.port}`;
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
const errors = [];
await page.addInitScript(() => {
  const NativeWorker = globalThis.Worker;
  globalThis.__openKlineWorkerErrors = [];
  globalThis.__openKlineWorkerRecords = [];
  globalThis.Worker = class extends NativeWorker {
    constructor(...args) {
      super(...args);
      const record = { url: String(args[0]), messages: 0, messageTypes: [], postedMessages: [], errors: [], terminated: false };
      globalThis.__openKlineWorkerRecords.push(record);
      this.addEventListener("message", (event) => { record.messages += 1; record.messageTypes.push({ type: event.data?.type, generation: event.data?.generation, requestId: event.data?.requestId, error: event.data?.error }); });
      this.addEventListener("error", (event) => { const detail = { message: event.message, filename: event.filename, line: event.lineno, column: event.colno }; record.errors.push(detail); globalThis.__openKlineWorkerErrors.push(detail); });
      const postMessage = this.postMessage.bind(this);
      this.postMessage = (data, transfer) => { record.postedMessages.push({ type: data?.type, protocol: data?.protocol, requestId: data?.requestId, generation: data?.generation, optionGeneration: data?.options?.generation, hasTasks: Array.isArray(data?.options?.tasks) }); return postMessage(data, transfer); };
      const terminate = this.terminate.bind(this);
      this.terminate = () => { record.terminated = true; return terminate(); };
    }
  };
});
page.on("pageerror", (error) => errors.push(`page: ${error.message}`));
page.on("console", (message) => { if (message.type() === "error") errors.push(`console: ${message.text()}`); });
page.on("requestfailed", (request) => errors.push(`request: ${request.url()} ${request.failure()?.errorText}`));

try {
  const routeResults = [];
  let firstRoute = true;
  async function openClientRoute(path) {
    if (firstRoute) { await page.goto(`${origin}${path}`, { waitUntil: "networkidle" }); firstRoute = false; }
    else {
      await page.evaluate((nextPath) => { window.history.pushState(null, "", nextPath); window.dispatchEvent(new PopStateEvent("popstate")); }, path);
      await page.waitForFunction((nextPath) => window.location.pathname === nextPath && document.querySelector(".example-detail h1") !== null, path);
    }
  }
  for (const example of examplesToVisit) {
    process.stdout.write(`Checking example ${example.id}\n`);
    const path = `/examples/${example.slug}/`;
    await openClientRoute(path);
    await page.waitForFunction((title) => document.querySelector(".example-detail h1")?.textContent?.trim() === title, example.title);
    const usesSyntheticCanvas = ["renko", "kagi", "line-break", "point-and-figure", "range-bars", "equivolume"].includes(example.style);
    const previewCanvas = usesSyntheticCanvas
      ? page.locator(".example-preview canvas[data-openkline-synthetic]")
      : page.locator(".example-preview canvas").first();
    try { await previewCanvas.waitFor({ state: "visible", timeout: 10_000 }); }
    catch (error) { console.error(JSON.stringify({ failedExample: example.id, title: await page.locator(".example-detail h1").allInnerTexts(), canvasCount: await page.locator(".example-preview canvas").count(), syntheticCanvasCount: await page.locator(".example-preview canvas[data-openkline-synthetic]").count(), errors, host: await page.locator(".example-preview .chart-host").first().evaluate((element) => ({ box: element.getBoundingClientRect().toJSON() })).catch(() => null) })); throw error; }
    assert.match(await page.locator(".example-detail h1").innerText(), new RegExp(example.title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.ok(await previewCanvas.count() >= 1, `${example.id} mounted a live preview`);
    if (example.id === "replay") await page.screenshot({ path: join(evidence, "example-replay-desktop.png") });
    if (example.group === "Experimental chart styles") await page.screenshot({ path: join(evidence, `example-${example.id}-desktop.png`), animations: "disabled" });
    routeResults.push(example.id);
  }

  const workerResults = [];
  if (selectedIds === null) {
  await openClientRoute("/examples/13-drawing-tools/");
  await page.getByRole("button", { name: "Select trend line" }).click();
  await page.locator(".example-action-status").filter({ hasText: "place its anchors" }).waitFor();
  await openClientRoute("/examples/14-drawing-persistence/");
  await page.getByRole("button", { name: "Save drawing document" }).click();
  await page.locator(".example-action-status").filter({ hasText: "saved locally" }).waitFor();
  await page.getByRole("button", { name: "Restore saved drawings" }).click();
  await page.locator(".example-action-status").filter({ hasText: "restored" }).waitFor();
  await openClientRoute("/examples/17-live-data-simulation/");
  await page.getByRole("button", { name: "Append simulated bar" }).click();
  await page.locator(".example-action-status").filter({ hasText: "chronological bar appended" }).waitFor();
  await openClientRoute("/examples/18-historical-data-loading/");
  await page.getByRole("button", { name: "Load earlier history" }).click();
  await page.locator(".example-action-status").filter({ hasText: "Earlier deterministic history loaded" }).waitFor();
  await openClientRoute("/examples/22-replay/");
  await page.getByRole("button", { name: "Step replay" }).click();
  try { await page.locator(".example-action-status").filter({ hasText: "Replay stepped" }).waitFor(); }
  catch (error) { console.error(JSON.stringify({ failedAction: "replay-step", status: await page.locator(".example-action-status").allInnerTexts(), errors })); throw error; }
  await page.getByRole("button", { name: "Exit replay" }).click();
  await page.locator(".example-action-status").filter({ hasText: "Replay exited" }).waitFor();
  await openClientRoute("/examples/23-plugin-lifecycle/");
  await page.getByRole("button", { name: "Install example plugin" }).click();
  await page.locator(".example-action-status").filter({ hasText: "plugin installed" }).waitFor();
  await page.getByRole("button", { name: "Remove example plugin" }).click();
  await page.locator(".example-action-status").filter({ hasText: "registrations disposed" }).waitFor();

  for (const [slug, text] of [["24-klinescript", "exact close values"], ["25-backtesting", "final equity"], ["26-portfolio-backtesting", "Portfolio run completed"], ["27-screening", "matched"]]) {
    await openClientRoute(`/examples/${slug}/`);
    await page.getByRole("button", { name: "Run local Worker example" }).click();
    try { await page.locator(".example-action-status").filter({ hasText: text }).waitFor({ timeout: 15_000 }); }
    catch (error) { console.error(JSON.stringify({ failedWorkerExample: slug, status: await page.locator(".example-action-status").allInnerTexts(), workerErrors: await page.evaluate(() => globalThis.__openKlineWorkerErrors), workerRecords: await page.evaluate(() => globalThis.__openKlineWorkerRecords), errors })); throw error; }
    workerResults.push(slug);
  }
  } else {
    const workerExamples = new Map([["klinescript", ["24-klinescript", "exact close values"]], ["backtesting", ["25-backtesting", "final equity"]], ["portfolio", ["26-portfolio-backtesting", "Portfolio run completed"]], ["screening", ["27-screening", "matched"]]]);
    for (const example of examplesToVisit) {
      const workerExample = workerExamples.get(example.id);
      assert.ok(workerExample !== undefined, `${example.id} is a supported focused Worker example`);
      const [slug, statusText] = workerExample;
      await openClientRoute(`/examples/${slug}/`);
      await page.getByRole("button", { name: "Run local Worker example" }).click();
      try { await page.locator(".example-action-status").filter({ hasText: statusText }).waitFor({ timeout: 15_000 }); }
      catch (error) { console.error(JSON.stringify({ failedWorkerExample: slug, status: await page.locator(".example-action-status").allInnerTexts(), workerErrors: await page.evaluate(() => globalThis.__openKlineWorkerErrors), workerRecords: await page.evaluate(() => globalThis.__openKlineWorkerRecords), errors })); throw error; }
      workerResults.push(slug);
    }
    console.log(JSON.stringify({ status: "workers-pass", workerExamples: workerResults, workerRecords: await page.evaluate(() => globalThis.__openKlineWorkerRecords), browserErrors: errors.length }, null, 2));
  }

  if (selectedIds === null) {
  await page.evaluate((nextPath) => { window.history.pushState(null, "", nextPath); window.dispatchEvent(new PopStateEvent("popstate")); }, "/playground/");
  await page.waitForFunction(() => window.location.pathname === "/playground/" && document.querySelector(".play-chart-host") !== null);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("tab", { name: "Chart" }).click();
  const viewports = [[320,568],[375,667],[390,844],[430,932],[768,1024],[1024,768],[1280,720],[1440,900],[1920,1080],[2560,1440]];
  const viewportResults = [];
  for (const [width, height] of viewports) {
    await page.setViewportSize({ width, height });
    await page.waitForFunction(() => { const host = document.querySelector(".play-chart-host"); const canvas = host?.querySelector("canvas"); return host !== null && canvas !== null && host.getBoundingClientRect().width > 0 && host.getBoundingClientRect().height > 0 && Math.abs(canvas.getBoundingClientRect().height - host.getBoundingClientRect().height) < 2; });
    const geometry = await page.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth, host: document.querySelector(".play-chart-host")?.getBoundingClientRect().toJSON(), overflowing: [...document.querySelectorAll("body *")].map((element) => ({ element, rect: element.getBoundingClientRect() })).filter(({ element, rect }) => rect.width > 0 && (rect.right > window.innerWidth + 1 || rect.left < -1)).slice(0, 12).map(({ element, rect }) => ({ tag: element.tagName.toLowerCase(), className: typeof element.className === "string" ? element.className : "", text: element.textContent?.trim().slice(0, 40), left: rect.left, right: rect.right, width: rect.width })) }));
    assert.ok(geometry.document <= width + 1, `No horizontal overflow at ${width}x${height}: ${JSON.stringify(geometry)}`);
    viewportResults.push(`${width}x${height}`);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const severe = axe.violations.filter((item) => item.impact === "critical" || item.impact === "serious");
  if (severe.length > 0) console.error(JSON.stringify(severe.map((item) => ({ id: item.id, impact: item.impact, description: item.description, nodes: item.nodes.map((node) => ({ target: node.target, summary: node.failureSummary, html: node.html })) }))));
  assert.deepEqual(severe.map((item) => item.id), []);
  await page.keyboard.press("Control+k");
  await page.getByRole("dialog", { name: "Search documentation" }).waitFor();
  await page.keyboard.press("Escape");
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ status: "pass", generatedExamples: examples.length, syntaxCheckedFrameworkTemplates: ["JavaScript", "React", "Next.js", "Vue", "Nuxt", "Svelte", "Angular"], interactiveExamples: ["drawing", "drawing-persistence", "append", "history", "replay", "plugin"], workerExamples: workerResults, viewportMatrix: viewportResults, severeAxeViolations: 0, browserErrors: errors.length, evidence }, null, 2));
  }
} finally {
  await browser.close();
  await new Promise((resolveClose) => server.close(resolveClose));
}
