import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const iterationName = process.env.OPENKLINE_VISUAL_ITERATION ?? "iter-01";
const outputRoot = path.join(root, "artifacts", "visual-audit", "iterations", iterationName);
const url = `http://127.0.0.1:${process.env.OPENKLINE_TEST_PORT ?? 4173}/examples/chart-workbench/index.html`;
const executablePath = process.env.OPENKLINE_CHROMIUM ?? "/usr/bin/chromium";

await mkdir(outputRoot, { recursive: true });

const browser = await chromium.launch({
  executablePath,
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});

const manifest = {
  generatedAt: new Date().toISOString(),
  captureContext: { url, browser: executablePath, viewport: "per-capture", theme: "local-workbench" },
  captures: [],
};

async function screenshot(page, name, selector = null) {
  const target = selector === null ? page : page.locator(selector).first();
  if (selector !== null && (await target.count()) === 0) {
    return { name, status: "missing", selector };
  }
  if (selector !== null && !(await target.isVisible().catch(() => false))) {
    return { name, status: "hidden", selector };
  }
  const file = path.join(outputRoot, `${name}.png`);
  await target.screenshot({ path: file, animations: "disabled" });
  return { name, status: "captured", selector, file: path.relative(root, file) };
}

async function captureWorkspace(theme, width, height, deviceScaleFactor = 1) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor });
  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  page.on("console", (message) => { if (message.type() === "error") consoleErrors.push(message.text()); });
  page.on("pageerror", (error) => pageErrors.push(String(error)));
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#chart-host canvas");
  await page.waitForFunction(() => Boolean(globalThis.__openklineDemo));
  if (theme === "light" && await page.locator("html").getAttribute("data-theme") !== "light") {
    await page.locator("#theme-button").click();
  }
  await page.waitForTimeout(150);
  const prefix = `${theme}-${width}x${height}${deviceScaleFactor === 1 ? "" : `-dpr${deviceScaleFactor}`}`;
  const captures = [];
  captures.push(await screenshot(page, `openkline-${prefix}`));
  if (width >= 1000) {
    for (const [name, selector] of [
      ["top-toolbar", ".topbar"],
      ["left-toolbar", ".left-rail"],
      ["right-sidebar", ".right-sidebar"],
      ["bottom-toolbar", ".bottom-toolbar"],
    ]) captures.push(await screenshot(page, `${name}-${prefix}`, selector));

    await page.locator("[data-group=trend]").click();
    await page.waitForSelector(".drawing-menu", { state: "visible" });
    captures.push(await screenshot(page, `drawing-menu-${prefix}`, ".drawing-menu"));
    await page.keyboard.press("Escape");

    await page.locator("#symbol-button").click();
    await page.waitForSelector("#symbol-dialog[open]");
    captures.push(await screenshot(page, `symbol-dialog-${prefix}`, "#symbol-dialog"));
    await page.locator("#symbol-dialog .modal-close").click();

    await page.locator("#indicators-button").click();
    await page.waitForSelector("#indicator-dialog[open]");
    captures.push(await screenshot(page, `indicator-dialog-${prefix}`, "#indicator-dialog"));
    await page.locator("#indicator-dialog .modal-close").click();

    await page.locator("#settings-button").click();
    await page.waitForSelector("#settings-dialog[open]");
    captures.push(await screenshot(page, `chart-settings-${prefix}`, "#settings-dialog"));
    for (const tab of ["status", "scales", "appearance"]) {
      await page.locator(`[data-chart-settings-tab="${tab}"]`).click();
      captures.push(await screenshot(page, `chart-settings-${tab}-${prefix}`, "#settings-dialog"));
    }
    await page.locator("#settings-dialog .modal-close").click();

    await page.locator("[data-group=trend]").click();
      await page.locator('.drawing-menu [data-start-tool="trend-line"]').click();
    const canvas = page.locator("#chart-host canvas");
    const box = await canvas.boundingBox();
    if (box !== null) {
      await canvas.click({ position: { x: Math.max(100, Math.min(box.width - 220, box.width * 0.28)), y: Math.max(100, box.height * 0.3) } });
      await canvas.click({ position: { x: Math.max(220, Math.min(box.width - 140, box.width * 0.58)), y: Math.max(160, box.height * 0.58) } });
      await page.waitForTimeout(100);
      captures.push(await screenshot(page, `floating-toolbar-${prefix}`, "#drawing-floating-toolbar"));
      await page.locator("[data-toolbar-settings]").click();
      await page.waitForSelector("#drawing-settings-dialog[open]");
      captures.push(await screenshot(page, `drawing-settings-${prefix}`, "#drawing-settings-dialog"));
      await page.locator("#drawing-settings-dialog .modal-close").click();
    }

    for (const drawingSettings of [
      { name: "fibonacci", group: "fibonacci", tool: "fibonacci-retracement", tab: "style", points: [[430, 250], [760, 390]] },
      { name: "position", group: "position", tool: "long-position", tab: "inputs", points: [[480, 380], [480, 480], [760, 260]] },
      { name: "text", group: "annotations", tool: "text", tab: "text", points: [[520, 320]] },
    ]) {
      await page.evaluate(() => localStorage.clear());
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForSelector("#chart-host canvas");
      await page.waitForFunction(() => Boolean(globalThis.__openklineDemo));
      if (theme === "light" && await page.locator("html").getAttribute("data-theme") !== "light") await page.locator("#theme-button").click();
      await page.locator(`[data-group="${drawingSettings.group}"]`).click();
      await page.locator(`.drawing-menu [data-start-tool="${drawingSettings.tool}"]`).click();
      const specializedCanvas = page.locator("#chart-host canvas");
      for (const [x, y] of drawingSettings.points) await specializedCanvas.click({ position: { x, y } });
      await page.locator("[data-toolbar-settings]").click();
      await page.waitForSelector("#drawing-settings-dialog[open]");
      await page.locator(`[data-drawing-settings-tab="${drawingSettings.tab}"]`).click();
      captures.push(await screenshot(page, `drawing-settings-${drawingSettings.name}-${prefix}`, "#drawing-settings-dialog"));
      await page.locator("#drawing-settings-dialog .modal-close").click();
    }

    await canvas.click({ position: { x: Math.max(180, (box?.width ?? 700) * 0.5), y: Math.max(180, (box?.height ?? 500) * 0.5) }, button: "right" });
    await page.waitForSelector("#context-menu:not([hidden])");
    captures.push(await screenshot(page, `chart-context-menu-${prefix}`, "#context-menu"));
    await page.keyboard.press("Escape");

    await page.locator('[data-panel="objects"]').click();
    captures.push(await screenshot(page, `object-tree-${prefix}`, ".right-sidebar"));
  }
  if (width <= 500) {
    await page.locator("#sidebar-toggle-button").click();
    await page.waitForSelector("#right-sidebar.mobile-open");
    captures.push(await screenshot(page, `mobile-watchlist-sheet-${prefix}`, ".right-sidebar"));
    const watchlistHead = await page.locator(".watchlist-head").boundingBox();
    if (watchlistHead !== null) {
      await page.evaluate(({ x, y }) => {
        const target = document.querySelector(".watchlist-head");
        if (target === null) return;
        target.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch", clientX: x + 120, clientY: y + 8 }));
        target.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerType: "touch", clientX: x + 36, clientY: y + 8 }));
      }, watchlistHead);
      await page.waitForFunction(() => document.querySelector('.sidebar-tab[data-panel="details"]')?.getAttribute("aria-selected") === "true");
      captures.push(await screenshot(page, `mobile-details-sheet-${prefix}`, ".right-sidebar"));
    }
  }
  const diagnostics = await page.evaluate(() => {
    const box = (selector) => {
      const element = document.querySelector(selector);
      if (element === null) return null;
      const rect = element.getBoundingClientRect();
      return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
    };
    const canvas = document.querySelector("#chart-host canvas");
    const rect = canvas?.getBoundingClientRect();
    const pane = globalThis.__openklineDemo?.chart?.getPrimaryDrawingPaneBounds?.();
    const root = document.documentElement;
    return {
      viewport: { width: innerWidth, height: innerHeight, devicePixelRatio },
      scroll: { width: root.scrollWidth, height: root.scrollHeight },
      overflow: { width: root.scrollWidth - innerWidth, height: root.scrollHeight - innerHeight },
      canvas: rect === undefined ? null : { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
      pane,
      shell: {
        topbar: box(".topbar"),
        workspace: box(".workspace"),
        leftRail: box(".left-rail"),
        chartStage: box(".chart-stage"),
        rightSidebar: box(".right-sidebar"),
        rightRail: box(".sidebar-tabs"),
        sidebarContent: box(".sidebar-content"),
        bottomToolbar: box(".bottom-toolbar"),
      },
      tokens: Object.fromEntries(["--color-app-bg", "--color-surface", "--color-surface-raised", "--color-border", "--color-text-primary", "--color-text-secondary", "--color-accent", "--color-positive", "--color-negative"].map((name) => [name, getComputedStyle(document.documentElement).getPropertyValue(name).trim()])),
      priceScale: globalThis.__openklineDemo?.chart?.getPriceScaleOptions?.() ?? null,
      icons: document.querySelectorAll(".ui-icon").length,
      unhydratedIcons: document.querySelectorAll("[data-icon]:empty").length,
      primaryGlyphs: [...document.querySelectorAll("button,.rail-button,.sidebar-tab")].map((element) => element.textContent ?? "").join(" ").match(/[←→↑↓↔↕⌘⚙★☆✕×÷]/g) ?? [],
      theme: document.documentElement.dataset.theme,
      build: document.querySelector("[data-dev-core-build]")?.textContent?.trim() ?? null,
    };
  });
  manifest.captures.push({ theme, width, height, captures, diagnostics, consoleErrors, pageErrors });
  await context.close();
}

async function captureIconGallery() {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  page.on("console", (message) => { if (message.type() === "error") consoleErrors.push(message.text()); });
  page.on("pageerror", (error) => pageErrors.push(String(error)));
  await page.goto(`${url}?icon-gallery=1`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#icon-gallery");
  const gallery = await screenshot(page, "icon-gallery-dark-1440x900", "#icon-gallery");
  const coverage = await page.evaluate(() => {
    const tools = Array.from(document.querySelectorAll("[data-gallery-tool]"));
    return {
      tools: tools.length,
      svgs: tools.filter((tool) => tool.querySelector("svg.ui-icon") !== null).length,
      unhydrated: document.querySelectorAll("[data-icon]:empty").length,
    };
  });
  manifest.iconGallery = { capture: gallery, coverage, consoleErrors, pageErrors };
  await context.close();
}

await captureWorkspace("dark", 1440, 900);
await captureWorkspace("light", 1440, 900);
await captureWorkspace("light", 768, 1024);
await captureWorkspace("light", 390, 844);
await captureWorkspace("dark", 390, 844, 2);
await captureIconGallery();
await writeFile(path.join(outputRoot, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
await browser.close();
console.log(JSON.stringify(manifest, null, 2));
