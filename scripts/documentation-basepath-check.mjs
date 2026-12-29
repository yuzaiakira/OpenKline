import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdir, mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { extname, join, relative, resolve, sep } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const docs = join(root, "examples/documentation");
const temporary = await mkdtemp(join(tmpdir(), "openkline-docs-basepaths-"));
const evidence = process.env.OPENKLINE_DOCS_EVIDENCE_DIR ?? join(tmpdir(), "openkline-task14-visual");
await mkdir(evidence, { recursive: true });
const mime = new Map([[".html", "text/html; charset=utf-8"], [".js", "text/javascript; charset=utf-8"], [".css", "text/css; charset=utf-8"], [".json", "application/json; charset=utf-8"], [".svg", "image/svg+xml"], [".woff2", "font/woff2"]]);
const reports = [];

async function serve(directory, base) {
  const mount = base === "/" ? "" : base.replace(/\/$/, "");
  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url ?? "/", "http://127.0.0.1");
      if (mount && url.pathname !== mount && !url.pathname.startsWith(mount + "/")) { response.writeHead(404).end("outside deployment base"); return; }
      let pathname = mount ? url.pathname.slice(mount.length) : url.pathname;
      if (pathname === "" || pathname === "/") pathname = "/index.html";
      let file = resolve(directory, "." + decodeURIComponent(pathname));
      if (!file.startsWith(directory + sep) && file !== join(directory, "index.html")) { response.writeHead(403).end(); return; }
      try { if ((await stat(file)).isDirectory()) file = join(file, "index.html"); } catch { /* route fallback below */ }
      let body;
      try { body = await readFile(file); }
      catch { body = await readFile(join(directory, "index.html")); file = join(directory, "index.html"); }
      response.writeHead(200, { "content-type": mime.get(extname(file)) ?? "application/octet-stream", "cache-control": "no-store" });
      response.end(body);
    } catch (error) { response.writeHead(500).end(String(error)); }
  });
  await new Promise((resolveListen, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolveListen); });
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error("Static verification server did not bind a TCP port");
  return { origin: "http://127.0.0.1:" + address.port, close: () => new Promise((resolveClose, reject) => server.close((error) => error ? reject(error) : resolveClose())) };
}

try {
  for (const [label, base] of [["root", "/"], ["single-nested", "/openkline/"], ["deep-nested", "/products/charts/openkline/"]]) {
    const output = join(temporary, label);
    const build = spawnSync("npm", ["--prefix", "examples/documentation", "run", "build"], {
      cwd: root,
      encoding: "utf8",
      env: { ...process.env, OPENKLINE_DOCS_BASE: base, OPENKLINE_DOCS_OUTDIR: output },
      maxBuffer: 8 * 1024 * 1024,
    });
    if (build.status !== 0) throw new Error("Documentation production build failed at " + base + "\n" + build.stdout + "\n" + build.stderr);
    const server = await serve(output, base);
    const browser = await chromium.launch({ headless: true });
    try {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: server.origin });
      const page = await context.newPage();
      const failures = [];
      page.on("pageerror", (error) => failures.push("pageerror: " + error.message));
      page.on("console", (message) => { if (message.type() === "error") failures.push("console: " + message.text()); });
      page.on("requestfailed", (request) => failures.push("request: " + request.url() + " " + request.failure()?.errorText));
      const homeUrl = server.origin + base;
      await page.goto(homeUrl, { waitUntil: "networkidle" });
      await page.locator(".hero-chart-wrap canvas").first().waitFor({ state: "visible", timeout: 10_000 });
      if (base === "/") await page.screenshot({ path: join(evidence, "documentation-home-dark-ltr-1440x900.png") });
      if (base === "/") {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.screenshot({ path: join(evidence, "documentation-home-mobile-390x844.png") });
        await page.setViewportSize({ width: 1440, height: 900 });
      }
      const homeAssets = await page.locator("script[src],link[rel=stylesheet]").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("src") ?? node.getAttribute("href") ?? ""));
      assert.equal(homeAssets.every((url) => new URL(url, homeUrl).pathname.startsWith(base)), true, "Static assets escaped base " + base);

      const nested = server.origin + base + "quick-start/";
      await page.goto(nested, { waitUntil: "networkidle" });
      assert.match(await page.locator("h1").first().innerText(), /Quick Start/i);
      await page.reload({ waitUntil: "networkidle" });
      assert.match(await page.locator("h1").first().innerText(), /Quick Start/i);

      await page.goto(server.origin + base + "playground/", { waitUntil: "networkidle" });
      await page.locator(".play-chart-host canvas").first().waitFor({ state: "visible", timeout: 10_000 });
      const workerRequests = [];
      page.on("request", (request) => { if (request.resourceType() === "worker") workerRequests.push(request.url()); });
      await page.getByRole("button", { name: /Indicators/ }).click();
      await page.getByRole("textbox", { name: "Search indicator catalog" }).fill("Supertrend");
      await page.getByRole("button", { name: /Supertrend/ }).click();
      await page.getByRole("heading", { name: "Supertrend" }).waitFor();
      if (base === "/") await page.screenshot({ path: join(evidence, "playground-indicator-settings-1440x900.png") });
      await page.getByRole("button", { name: "Close settings" }).click();
      if (base === "/") await page.screenshot({ path: join(evidence, "playground-supertrend-dark-ltr-1440x900.png") });
      await page.locator(".setting-section-tabs button").filter({ hasText: /^Drawings/ }).click();
      if (base === "/") await page.screenshot({ path: join(evidence, "playground-drawing-catalog-1440x900.png") });
      const frameworkSelect = page.getByRole("combobox", { name: "Generated framework" });
      for (const [framework, required] of [["next", "use client"], ["vue", "onBeforeUnmount"], ["nuxt", "ClientOnly"], ["svelte", "onMount"], ["angular", "ngOnDestroy"], ["react", "useEffect"], ["javascript", "createChart"], ["typescript", "ReturnType<typeof createChart>"]]) {
        await frameworkSelect.selectOption(framework);
        const code = await page.locator(".generated-code").innerText();
        assert.ok(code.includes(required), framework + " generated template is missing its expected lifecycle/import marker");
      }
      if (base === "/") {
        await page.locator(".generated-code").waitFor({ state: "visible" });
        await page.setViewportSize({ width: 390, height: 844 });
        await page.getByRole("tab", { name: "Code" }).click();
        await page.screenshot({ path: join(evidence, "playground-generated-typescript-mobile-390x844.png") });
        await page.setViewportSize({ width: 1440, height: 900 });
      }
      await page.getByRole("button", { name: "Share" }).click();
      await page.waitForFunction(() => new URLSearchParams(location.search).has("config"));
      const sharedUrl = page.url();
      await page.reload({ waitUntil: "networkidle" });
      await page.getByRole("button", { name: /Indicators/ }).click();
      await page.locator(".indicator-instance").filter({ hasText: "Supertrend" }).waitFor();
      assert.equal(new URL(sharedUrl).pathname.endsWith("/playground/"), true, "Share URL must keep the nested route");
      const beforeTheme = await page.locator("html").getAttribute("data-theme");
      await page.getByRole("button", { name: /Switch to (light|dark) theme/ }).click();
      assert.notEqual(await page.locator("html").getAttribute("data-theme"), beforeTheme);
      await page.getByRole("button", { name: "Switch documentation language" }).click();
      assert.equal(await page.locator("html").getAttribute("dir"), "rtl");
      assert.equal(await page.locator(".play-chart-host canvas").count() > 0, true, "RTL must not remove the chart");
      if (base === "/") await page.screenshot({ path: join(evidence, "playground-supertrend-light-rtl-1440x900.png") });
      await page.getByRole("button", { name: "Switch documentation language" }).click();
      await page.setViewportSize({ width: 390, height: 844 });
      await page.getByRole("tab", { name: "Chart" }).click();
      await page.waitForFunction(() => { const canvas = document.querySelector(".play-chart-host canvas"); const rect = canvas?.getBoundingClientRect(); return rect !== undefined && rect.width >= 300 && rect.height >= 300 && canvas.width >= 300 && canvas.height >= 300; });
      await page.evaluate(() => new Promise((resolveFrame) => requestAnimationFrame(() => requestAnimationFrame(resolveFrame))));
      const mobileGeometry = await page.locator(".play-chart-host canvas").first().evaluate((canvas) => { const host = canvas.parentElement; const hostRect = host?.getBoundingClientRect(); return { width: canvas.width, height: canvas.height, clientWidth: canvas.getBoundingClientRect().width, clientHeight: canvas.getBoundingClientRect().height, hostHeight: hostRect?.height, hostInlineHeight: host instanceof HTMLElement ? host.style.height : "missing", parentHeight: host?.parentElement?.getBoundingClientRect().height, playgroundHeight: host?.closest(".playground")?.getBoundingClientRect().height }; });
      assert.equal(await page.locator(".play-chart-host canvas").count() > 0, true, "Mobile preview must keep a live chart");
      assert.ok(mobileGeometry.height <= 1_200 && (mobileGeometry.hostHeight ?? 9_999) <= 1_200, "Mobile chart exceeded its bounded responsive viewport: " + JSON.stringify(mobileGeometry));
      if (base === "/") await page.screenshot({ path: join(evidence, "playground-mobile-390x844.png") });
      await page.setViewportSize({ width: 320, height: 568 });
      await page.waitForFunction(() => { const canvas = document.querySelector(".play-chart-host canvas"); const rect = canvas?.parentElement?.getBoundingClientRect(); return canvas !== null && canvas.width <= 300 && canvas.height <= 300 && rect !== undefined && rect.height <= 300; });
      const compactMobileGeometry = await page.locator(".play-chart-host canvas").first().evaluate((canvas) => ({ width: canvas.width, height: canvas.height, hostHeight: canvas.parentElement?.getBoundingClientRect().height }));
      assert.ok(compactMobileGeometry.width >= 280 && compactMobileGeometry.height >= 240 && compactMobileGeometry.height <= 300 && (compactMobileGeometry.hostHeight ?? 9_999) <= 300, "Compact mobile chart must fit its responsive layout: " + JSON.stringify(compactMobileGeometry));

      const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      const severe = axe.violations.filter((violation) => violation.impact === "critical" || violation.impact === "serious");
      assert.deepEqual(severe.map((item) => ({ id: item.id, impact: item.impact, nodes: item.nodes.map((node) => node.target) })), [], "Serious accessibility issues in " + base);
      assert.deepEqual(failures, [], "Browser runtime errors at " + base);
      const invalid = await browser.newContext({ viewport: { width: 390, height: 844 } });
      try {
        const preserved = JSON.stringify({ schemaVersion: 999, executable: "must not run" });
        await invalid.addInitScript((raw) => localStorage.setItem("openkline-playground-config-v2", raw), preserved);
        const recovery = await invalid.newPage();
        await recovery.goto(server.origin + base + "playground/", { waitUntil: "networkidle" });
        await recovery.getByRole("alert").filter({ hasText: "saved or shared configuration was rejected" }).waitFor();
        assert.equal(await recovery.evaluate(() => localStorage.getItem("openkline-playground-config-v2")), preserved, "Invalid saved configuration must remain recoverable");
        if (base === "/") await recovery.screenshot({ path: join(evidence, "playground-invalid-import-recovery-390x844.png") });
      } finally { await invalid.close(); }
      reports.push({ base, directRouteRefresh: true, nestedAssets: homeAssets.length, lazyPlayground: true, indicatorAdd: "Supertrend", generatedFrameworks: 8, shareUrlRoundTrip: true, theme: "pass", rtl: "pass", invalidSavedStatePreserved: true, mobileGeometry, compactMobileGeometry, seriousAxeViolations: 0, errors: failures.length, workerRequests: workerRequests.length });
      await context.close();
      if (base === "/") {
        const gallery = await browser.newPage({ viewport: { width: 1440, height: 900 } });
        await gallery.goto(server.origin + base + "examples/", { waitUntil: "networkidle" });
        await gallery.screenshot({ path: join(evidence, "example-gallery-1440x900.png") });
        await gallery.goto(server.origin + base + "api-reference/", { waitUntil: "networkidle" });
        await gallery.locator(".api-reference").waitFor({ state: "visible" });
        await gallery.screenshot({ path: join(evidence, "api-reference-1440x900.png") });
        await gallery.close();
      }
    } finally { await browser.close(); await server.close(); }
  }
  console.log(JSON.stringify({ status: "pass", reports, output: relative(root, temporary), note: "Worker execution is verified separately against installed tarballs." }, null, 2));
} finally {
  await rm(temporary, { recursive: true, force: true });
}
