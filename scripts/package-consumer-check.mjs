#!/usr/bin/env node
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createReadStream, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const repositoryRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
const temporaryRoot = await mkdtemp(join(tmpdir(), "openkline-package-consumer-"));
const packedDirectory = join(temporaryRoot, "packed");
await mkdir(packedDirectory, { recursive: true });
const artifacts = {};

function run(command, args, cwd, options = {}) {
  const result = spawnSync(command, args, { cwd, encoding: "utf8", maxBuffer: 8 * 1024 * 1024, ...options });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")} failed in ${cwd}\n${result.stdout ?? ""}\n${result.stderr ?? ""}`);
  }
  return result.stdout ?? "";
}

function pack(label, cwd) {
  const metadata = JSON.parse(run("npm", ["pack", "--pack-destination", packedDirectory, "--json"], cwd))[0];
  const path = join(packedDirectory, metadata.filename);
  const sha256 = createHash("sha256").update(readFileSync(path)).digest("hex");
  artifacts[label] = { path, size: metadata.size, unpackedSize: metadata.unpackedSize, sha256 };
}

async function installProject(name, packages) {
  const cwd = join(temporaryRoot, name);
  await mkdir(cwd, { recursive: true });
  await writeFile(join(cwd, "package.json"), `${JSON.stringify({ name, private: true, type: "module" }, null, 2)}\n`);
  run("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", "--save-exact", ...packages], cwd);
  return cwd;
}

const coreTarballSpec = `openkline@file:${join(packedDirectory, "openkline-0.1.0.tgz")}`;

try {
  pack("core", repositoryRoot);
  pack("react", join(repositoryRoot, "packages/react"));
  pack("widget", join(repositoryRoot, "packages/widget"));
  const reactVersion = JSON.parse(await readFile(join(repositoryRoot, "node_modules/react/package.json"), "utf8")).version;
  const reactDomVersion = JSON.parse(await readFile(join(repositoryRoot, "node_modules/react-dom/package.json"), "utf8")).version;
  const reactTypesVersion = JSON.parse(await readFile(join(repositoryRoot, "node_modules/@types/react/package.json"), "utf8")).version;
  const reactPeers = [`react@${reactVersion}`, `react-dom@${reactDomVersion}`, `@types/react@${reactTypesVersion}`];
  const cases = [
    ["core-only", [coreTarballSpec]],
    ["core-react", [coreTarballSpec, `@openkline/react@file:${artifacts.react.path}`, ...reactPeers]],
    ["core-react-browser", [coreTarballSpec, `@openkline/react@file:${artifacts.react.path}`, ...reactPeers, "vite@8.4.6", "@vitejs/plugin-react@6.4.0"]],
    ["core-react-next", [coreTarballSpec, `@openkline/react@file:${artifacts.react.path}`, ...reactPeers, "next@16.4.6"]],
    ["core-react18", [coreTarballSpec, `@openkline/react@file:${artifacts.react.path}`, "react@18.3.1", "react-dom@18.3.1", "@types/react@18.3.33"]],
    ["core-widget", [coreTarballSpec, `@openkline/widget@file:${artifacts.widget.path}`]],
    ["core-react-widget", [coreTarballSpec, `@openkline/react@file:${artifacts.react.path}`, `@openkline/widget@file:${artifacts.widget.path}`, ...reactPeers]],
  ];
  const consumers = {};

  for (const [name, packages] of cases) {
    const cwd = await installProject(name, packages);
    const imports = [
      'import * as core from "openkline";',
      ...(name.includes("react") ? ['import * as reactAdapter from "@openkline/react";', 'import React from "react";', 'import { renderToString } from "react-dom/server";'] : []),
      ...(name.includes("widget") ? ['import * as widget from "@openkline/widget";'] : []),
      ...(name === "core-only" ? ['let privateWidgetPathHidden = false; try { import.meta.resolve("openkline/experimental/widget/controller"); } catch (error) { privateWidgetPathHidden = error instanceof Error && "code" in error && error.code === "ERR_PACKAGE_PATH_NOT_EXPORTED"; } if (!privateWidgetPathHidden) throw new Error("Widget internals must not be package-exported");'] : []),
      'if (typeof core.createChart !== "function") throw new Error("Core createChart export missing");',
      ...(name.includes("react") ? ['if (typeof reactAdapter.FinancialChart !== "object" && typeof reactAdapter.FinancialChart !== "function") throw new Error("React FinancialChart export missing");', 'if (!renderToString(React.createElement(reactAdapter.FinancialChart)).includes("<div")) throw new Error("SSR render did not produce the React chart host");'] : []),
      ...(name.includes("widget") ? ['if (typeof widget.createOpenKlineWidget !== "function") throw new Error("Widget factory export missing");', 'if (typeof widget.WIDGET_CSS !== "string") throw new Error("Widget CSS token missing");'] : []),
      'console.log(JSON.stringify({core:import.meta.resolve("openkline"), react:' + (name.includes("react") ? 'import.meta.resolve("@openkline/react")' : 'null') + ', widget:' + (name.includes("widget") ? 'import.meta.resolve("@openkline/widget")' : 'null') + '}));',
    ].join("\n");
    run(process.execPath, ["--input-type=module", "-e", imports], cwd);

    const source = [
      'import { createChart, KlineScriptWorkerRuntime, type Candle } from "openkline";',
      ...(name.includes("widget") ? ['import { createOpenKlineWidget, type WidgetOptions } from "@openkline/widget";'] : []),
      '// @ts-expect-error private Widget modules are intentionally not package exports',
      'import type { WidgetOptions as PrivateWidgetOptions } from "openkline/experimental/widget/controller";',
      ...(name.includes("react") ? ['import { FinancialChart, type FinancialChartHandle } from "@openkline/react";', 'import type { Ref } from "react";'] : []),
      'const candle: Candle = { time: 1_767_225_600_000, open: 10, high: 12, low: 9, close: 11, volume: 5 };',
      'void createChart; void KlineScriptWorkerRuntime; void candle;',
      ...(name.includes("widget") ? ['declare const options: WidgetOptions;', 'declare const widgetHandle: ReturnType<typeof createOpenKlineWidget>;', 'void options; void widgetHandle;'] : []),
      ...(name.includes("react") ? ['declare const chartRef: Ref<FinancialChartHandle>;', 'void FinancialChart; void chartRef;'] : []),
      ...(name.includes("widget") ? ['// @ts-expect-error invalid candidate layout must be rejected', 'const invalidLayout: WidgetOptions["layout"] = "nine-chart";', 'void invalidLayout;'] : []),
    ].join("\n");
    await writeFile(join(cwd, "consumer.mts"), `${source}\n`);
    const compiler = join(repositoryRoot, "node_modules/typescript/bin/tsc");
    run(process.execPath, [compiler, "--noEmit", "--strict", "--skipLibCheck", "false", "--target", "ES2022", "--lib", "ES2022,DOM", "--module", "NodeNext", "--moduleResolution", "NodeNext", "consumer.mts"], cwd);
    run(process.execPath, [compiler, "--noEmit", "--strict", "--skipLibCheck", "false", "--target", "ES2022", "--lib", "ES2022,DOM", "--module", "ESNext", "--moduleResolution", "Bundler", "consumer.mts"], cwd);
    const tree = JSON.parse(run("npm", ["ls", "openkline", "--all", "--json"], cwd));
    assert.equal(tree.dependencies?.openkline?.version, "0.1.0", `${name} resolves the wrong Core package version`);
    consumers[name] = { installedCoreVersion: tree.dependencies.openkline.version, checkedTypeScriptModes: ["NodeNext", "Bundler"] };
  }

  const fullConsumer = join(temporaryRoot, "core-react-widget");
  await writeFile(join(fullConsumer, "index.html"), `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/node_modules/@openkline/widget/dist/style.css"><button id="host" class="ok-button">Host button</button><div id="chart"></div><div id="widget-a"></div><div id="widget-b"></div><script type="importmap">{"imports":{"openkline":"/node_modules/openkline/dist/src/index.js","openkline/experimental/widget":"/node_modules/openkline/dist/src/widget/package-bridge.js","@openkline/widget":"/node_modules/@openkline/widget/dist/index.js"}}</script><script type="module">
import { createChart, KlineScriptWorkerRuntime } from "openkline";
import { createOpenKlineWidget } from "@openkline/widget";
const candles = Array.from({length: 12}, (_, i) => ({time: Date.UTC(2026,0,1) + i*60000, open: 20+i, high: 22+i, low: 19+i, close: 21+i, volume: 100+i}));
try {
  const chart = createChart(document.querySelector("#chart"), {autoSize: true});
  chart.setData(candles); const chartIndicator = chart.addIndicator("SMA", {id:"consumer-sma", parameters:{period:5}});
  const widgetA = createOpenKlineWidget({container:document.querySelector("#widget-a"), data:candles, chartOptions:{theme:"dark"}});
  const widgetB = createOpenKlineWidget({container:document.querySelector("#widget-b"), data:candles, chartOptions:{theme:"light",direction:"rtl"}});
  const widgetIndicator = widgetA.addIndicator("SMA", {id:"consumer-widget-sma", parameters:{period:5}});
  globalThis.__packageWidgetA = widgetA; globalThis.__packageWidgetB = widgetB; globalThis.__packageChart = chart;
  const worker = new KlineScriptWorkerRuntime();
  const scriptResult = await worker.execute('indicator("Package Worker")\\nplot(close, title="Close")', candles).promise;
  worker.dispose();
  const widgetButton = document.querySelector("#widget-a button");
  globalThis.__packageResult = {canvasCount:document.querySelectorAll("canvas").length, charts:widgetA.getCharts().size+widgetB.getCharts().size, chartIndicator:chartIndicator.id, widgetIndicator, workerPoints:scriptResult.outputs[0]?.points.length ?? 0, hostMinHeight:getComputedStyle(document.querySelector("#host")).minHeight, widgetMinHeight:widgetButton ? getComputedStyle(widgetButton).minHeight : "missing"};
} catch (error) { globalThis.__packageError=error instanceof Error ? error.stack : String(error); }
</script>`);

  const missingPaths = [];
  const server = createServer((request, response) => {
    const pathname = new URL(request.url ?? "/", "http://localhost").pathname;
    const relativePath = pathname === "/" ? "index.html" : decodeURIComponent(pathname.slice(1));
    const resolved = resolve(fullConsumer, relativePath);
    if (resolved !== fullConsumer && !resolved.startsWith(`${fullConsumer}${sep}`)) {
      response.writeHead(403).end();
      return;
    }
    try {
      const info = statSync(resolved);
      if (!info.isFile()) { missingPaths.push(pathname); response.writeHead(404).end(); return; }
      const type = extname(resolved) === ".js" ? "text/javascript" : extname(resolved) === ".css" ? "text/css" : extname(resolved) === ".json" ? "application/json" : extname(resolved) === ".map" ? "application/json" : "text/html";
      response.writeHead(200, { "content-type": `${type}; charset=utf-8`, "access-control-allow-origin": "*" });
      createReadStream(resolved).pipe(response);
    } catch { missingPaths.push(pathname); response.writeHead(404).end(); }
  });
  await new Promise((resolveListen, rejectListen) => { server.once("error", rejectListen); server.listen(0, "127.0.0.1", resolveListen); });
  const address = server.address();
  assert(address && typeof address === "object");
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    const pageErrors = [];
    const consoleErrors = [];
    const failedRequests = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("console", (message) => { if (message.type() === "error") consoleErrors.push(message.text()); });
    page.on("requestfailed", (request) => failedRequests.push({ url: request.url(), error: request.failure()?.errorText ?? "unknown" }));
    await page.goto(`http://127.0.0.1:${address.port}/`, { waitUntil: "load" });
    try {
      await page.waitForFunction(() => globalThis.__packageResult !== undefined || globalThis.__packageError !== undefined);
    } catch (error) {
      console.error(JSON.stringify({ packageConsumerBrowserFailure: true, pageErrors, consoleErrors, failedRequests, missingPaths, state: await page.evaluate(() => ({ result: globalThis.__packageResult, error: globalThis.__packageError })) }));
      throw error;
    }
    const result = await page.evaluate(() => ({ value: globalThis.__packageResult, error: globalThis.__packageError }));
    assert.equal(result.error, undefined, result.error ?? "consumer browser code failed");
    assert.equal(result.value.canvasCount, 3);
    assert.equal(result.value.charts, 2);
    assert.equal(result.value.workerPoints, 12);
    assert.equal(result.value.hostMinHeight, "0px", "Widget stylesheet must not style the host application's .ok-button");
    assert.equal(result.value.widgetMinHeight, "36px");
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileWidgetMinHeight = await page.locator("#widget-a button").first().evaluate((element) => getComputedStyle(element).minHeight);
    assert.equal(mobileWidgetMinHeight, "44px", "Widget controls must retain a touch-sized target in a narrow host viewport");
    await page.evaluate(() => { globalThis.__packageWidgetA.destroy(); globalThis.__packageWidgetB.destroy(); globalThis.__packageChart.destroy(); });
    await page.waitForFunction(() => document.querySelectorAll("canvas").length === 0);
    assert.deepEqual(pageErrors, []);
    consumers.browser = { ...result.value, mobileWidgetMinHeight, destroyedCanvasCount: await page.locator("canvas").count() };
  } finally {
    await browser.close();
    await new Promise((resolveClose) => server.close(resolveClose));
  }

  const reactConsumer = join(temporaryRoot, "core-react-browser");
  await mkdir(join(reactConsumer, "src"), { recursive: true });
  await writeFile(join(reactConsumer, "index.html"), `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><script type="module" src="/src/main.jsx"></script>`);
  await writeFile(join(reactConsumer, "vite.config.mjs"), `import { defineConfig } from "vite"; import react from "@vitejs/plugin-react"; export default defineConfig({ plugins: [react()] });`);
  await writeFile(join(reactConsumer, "src/main.jsx"), `import React, { useEffect, useRef, useState } from "react"; import { createRoot } from "react-dom/client"; import { FinancialChart } from "@openkline/react"; import { KlineScriptWorkerRuntime } from "openkline"; const candles = Array.from({length:12},(_,i)=>({time:Date.UTC(2026,0,1)+i*60000,open:20+i,high:22+i,low:19+i,close:21+i,volume:100+i})); function App(){ const ref=useRef(null); const [theme,setTheme]=useState("dark"); const [status,setStatus]=useState("Mounting packaged React chart"); useEffect(()=>{const worker=new KlineScriptWorkerRuntime(); const run=worker.execute('indicator("React Package Worker")\\nplot(close, title="Close")',candles); run.promise.then((result)=>setStatus('Worker '+result.outputs[0].points.length+' points')).catch((error)=>setStatus('Worker error: '+error.message)); return ()=>worker.dispose();},[]); return <main><button onClick={()=>ref.current?.getChart()?.addIndicator("SMA",{id:"react-package-extra",parameters:{period:5}})}>Add SMA</button><button onClick={()=>setTheme((value)=>value==="dark"?"light":"dark")}>Switch theme</button><FinancialChart ref={ref} candles={candles} indicators={[{id:"react-package-sma",indicatorId:"SMA",options:{parameters:{period:5}}}]} theme={theme} autoSize style={{height:320,width:"100%"}} onChartReady={()=>setStatus("Chart mounted")}/><p role="status">{status}</p></main>} globalThis.__reactRoot=createRoot(document.querySelector("#root")); globalThis.__reactRoot.render(<App/>);`);
  run(process.execPath, ["node_modules/vite/bin/vite.js", "build", "--outDir", "web-dist"], reactConsumer);
  const reactStaticRoot = join(reactConsumer, "web-dist");
  const reactServer = createServer((request, response) => {
    const pathname = new URL(request.url ?? "/", "http://localhost").pathname;
    const relativePath = pathname === "/" ? "index.html" : decodeURIComponent(pathname.slice(1));
    const resolved = resolve(reactStaticRoot, relativePath);
    if (resolved !== reactStaticRoot && !resolved.startsWith(`${reactStaticRoot}${sep}`)) { response.writeHead(403).end(); return; }
    try {
      const info = statSync(resolved);
      if (!info.isFile()) { response.writeHead(404).end(); return; }
      const type = extname(resolved) === ".js" ? "text/javascript" : extname(resolved) === ".css" ? "text/css" : "text/html";
      response.writeHead(200, { "content-type": `${type}; charset=utf-8` });
      createReadStream(resolved).pipe(response);
    } catch { response.writeHead(404).end(); }
  });
  await new Promise((resolveListen, rejectListen) => { reactServer.once("error", rejectListen); reactServer.listen(0, "127.0.0.1", resolveListen); });
  const reactAddress = reactServer.address();
  assert(reactAddress && typeof reactAddress === "object");
  const reactBrowser = await chromium.launch({ headless: true });
  try {
    const page = await reactBrowser.newPage();
    const reactErrors = [];
    page.on("pageerror", (error) => reactErrors.push(error.message));
    page.on("console", (message) => { if (message.type() === "error") reactErrors.push(message.text()); });
    await page.goto(`http://127.0.0.1:${reactAddress.port}/`, { waitUntil: "load" });
    await page.waitForFunction(() => document.querySelectorAll("canvas").length > 0);
    await page.getByRole("button", { name: "Add SMA" }).click();
    await page.getByRole("button", { name: "Switch theme" }).click();
    await page.getByRole("status").filter({ hasText: "Worker 12 points" }).waitFor();
    const renderedReact = await page.evaluate(() => ({ canvasCount: document.querySelectorAll("canvas").length, status: document.querySelector('[role="status"]')?.textContent }));
    assert.equal(renderedReact.canvasCount, 1);
    await page.evaluate(() => globalThis.__reactRoot.unmount());
    await page.waitForFunction(() => document.querySelectorAll("canvas").length === 0);
    assert.deepEqual(reactErrors, []);
    consumers.reactBrowser = { ...renderedReact, disposedCanvasCount: await page.locator("canvas").count(), errors: reactErrors.length };
  } finally {
    await reactBrowser.close();
    await new Promise((resolveClose) => reactServer.close(resolveClose));
  }

  const nextConsumer = join(temporaryRoot, "core-react-next");
  await mkdir(join(nextConsumer, "app"), { recursive: true });
  await writeFile(join(nextConsumer, "next.config.mjs"), `export default { poweredByHeader: false };`);
  await writeFile(join(nextConsumer, "app/layout.tsx"), `import type { ReactNode } from "react"; export default function Layout({children}:{children:ReactNode}){return <html lang="en"><body>{children}</body></html>}`);
  await writeFile(join(nextConsumer, "app/page.tsx"), `import Chart from "./chart"; export default function Page(){return <main><h1>Packaged Next integration</h1><Chart/></main>}`);
  await writeFile(join(nextConsumer, "app/chart.tsx"), `"use client"; import { useEffect, useState } from "react"; import { FinancialChart } from "@openkline/react"; import type { Candle } from "openkline"; const initial:Candle[]=Array.from({length:16},(_,i)=>({time:Date.UTC(2026,0,1)+i*60000,open:30+i,high:32+i,low:29+i,close:31+i,volume:50+i})); export default function Chart(){const [shown,setShown]=useState(true);const [candles,setCandles]=useState(initial);const [status,setStatus]=useState("Waiting for chart hydration");useEffect(()=>{const timer=window.setInterval(()=>{setCandles((current)=>{const last=current.at(-1);if(last===undefined)return current;const close=last.close+.1;setStatus("Local update received");return [...current.slice(0,-1),{...last,open:last.close,close,high:Math.max(last.high,close)}]})},1000);return()=>clearInterval(timer)},[]);return <><button onClick={()=>setShown((value)=>!value)}>Toggle chart</button>{shown?<FinancialChart candles={candles} indicators={[{id:"next-sma",indicatorId:"SMA",options:{parameters:{period:5}}}]} autoSize style={{height:320,width:"100%"}} onChartReady={()=>setStatus("Hydrated packaged chart")}/>:null}<p role="status">{status}</p></>}`);
  run(process.execPath, ["node_modules/next/dist/bin/next", "build", "--webpack"], nextConsumer, { env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" } });
  const nextServer = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", "4371"], { cwd: nextConsumer, detached: true, stdio: ["ignore", "pipe", "pipe"] });
  let nextOutput = "";
  const collectNext = (chunk) => { nextOutput = `${nextOutput}${chunk.toString()}`.slice(-16_000); };
  nextServer.stdout.on("data", collectNext);
  nextServer.stderr.on("data", collectNext);
  const nextUrl = "http://127.0.0.1:4371";
  try {
    let ready = false;
    let lastNextError = "no response yet";
    const deadline = Date.now() + 90_000;
    while (Date.now() < deadline) {
      if (nextServer.exitCode !== null || nextServer.signalCode !== null) throw new Error(`Packaged Next server exited early\n${nextOutput}`);
      try { const response = await fetch(nextUrl); if (response.ok) { ready = true; break; } lastNextError = `HTTP ${response.status}`; }
      catch (error) { lastNextError = error instanceof Error ? error.message : String(error); }
      await new Promise((resolveWait) => setTimeout(resolveWait, 200));
    }
    assert(ready, `Packaged Next server did not become ready: ${lastNextError}\n${nextOutput}`);
    const nextBrowser = await chromium.launch({ headless: true });
    try {
      const page = await nextBrowser.newPage();
      const nextErrors = [];
      page.on("pageerror", (error) => nextErrors.push(error.message));
      page.on("console", (message) => { if (message.type() === "error") nextErrors.push(message.text()); });
      await page.goto(nextUrl, { waitUntil: "load" });
      assert.match(await page.locator("body").innerText(), /Packaged Next integration/);
      await page.waitForFunction(() => document.querySelectorAll("canvas").length > 0);
      await page.getByRole("status").filter({ hasText: "Hydrated packaged chart" }).waitFor();
      await page.getByRole("button", { name: "Toggle chart" }).click();
      await page.waitForFunction(() => document.querySelectorAll("canvas").length === 0);
      assert.deepEqual(nextErrors, []);
      consumers.nextBrowser = { ssrHeading: true, hydratedCanvas: true, disposedCanvasCount: 0, errors: nextErrors.length };
    } finally { await nextBrowser.close(); }
  } finally {
    try { process.kill(-nextServer.pid, "SIGTERM"); } catch { nextServer.kill("SIGTERM"); }
    await new Promise((resolveExit) => { if (nextServer.exitCode !== null || nextServer.signalCode !== null) { resolveExit(); return; } const timer = setTimeout(resolveExit, 3_000); nextServer.once("exit", () => { clearTimeout(timer); resolveExit(); }); });
  }

  const packageSummary = Object.fromEntries(Object.entries(artifacts).map(([name, artifact]) => [name, {
    filename: basename(artifact.path),
    size: artifact.size,
    unpackedSize: artifact.unpackedSize,
    sha256: artifact.sha256,
  }]));
  console.log(JSON.stringify({ consumersRemovedAfterRun: true, packages: packageSummary, consumers }, null, 2));
} finally {
  await rm(temporaryRoot, { recursive: true, force: true });
}
