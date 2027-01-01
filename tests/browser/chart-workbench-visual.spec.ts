import { expect, test } from "@playwright/test";
import { clickChartPriceAxis, clickPrimaryChartPane, disposeWorkbenchChart } from "./chart-workbench-helpers.js";

const route = "/examples/chart-workbench/index.html";
const primaryGlyphPattern = /[←→↑↓↔↕⌘⚙★☆✕×÷✓]/;

async function assertWorkspace(page: import("@playwright/test").Page, theme: "dark" | "light") {
  await page.goto(route, { waitUntil: "networkidle" });
  await expect(page.locator("html")).toHaveAttribute("data-workbench-ready", "true");
  await page.waitForSelector("#chart-host canvas");
  await page.waitForFunction(() => Boolean((globalThis as { __openklineDemo?: unknown }).__openklineDemo));
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(page.locator("#toolbar-symbol")).toHaveText("AAPL");
  await expect(page.locator("#toolbar-timeframe")).toHaveText("1D");
  await expect(page.locator("#chart-exchange")).toContainText("1D");
  await expect(page.locator("#chart-instrument-mark svg")).toHaveCount(1);
  await expect(page.locator("#chart-session-badge")).toHaveText("EXTENDED");
  await expect(page.locator("#chart-feed-badge")).toHaveText("LOCAL DATA");
  await expect(page.locator("#toolbar-exchange")).toBeHidden();
  await expect(page.locator("#save-button .save-label")).toHaveText("Save");
  await expect(page.locator("#save-menu-button")).toHaveAttribute("aria-haspopup", "menu");
  await expect(page.locator("#status-bars")).toHaveText("160 bars · 1D");
  if (await page.evaluate(() => innerWidth > 500)) {
    await expect(page.locator("#chart-quote-badges")).toBeVisible();
    const localPrice = await page.locator("#chart-last").innerText();
    await expect(page.locator("#chart-sell-price")).toHaveText(localPrice);
    await expect(page.locator("#chart-buy-price")).toHaveText(localPrice);
  } else {
    await expect(page.locator("#chart-quote-badges")).toBeHidden();
  }
  const diagnostics = await page.evaluate(() => {
    const root = document.documentElement;
    return {
      widthOverflow: root.scrollWidth - innerWidth,
      heightOverflow: root.scrollHeight - innerHeight,
      canvasWidth: document.querySelector("#chart-host canvas")?.getBoundingClientRect().width ?? 0,
      icons: document.querySelectorAll(".ui-icon").length,
      unhydrated: document.querySelectorAll("[data-icon]:empty").length,
      primaryText: Array.from(document.querySelectorAll("button,.rail-button,.sidebar-tab")).map((element) => element.textContent ?? "").join(" "),
      watchlistActions: (() => {
        const element = document.querySelector(".watchlist-panel-heading .icon-button");
        if (!element) return null;
        const style = getComputedStyle(element);
        return { display: style.display, height: style.height, borderStyle: style.borderTopStyle, background: style.backgroundColor };
      })(),
      selectedWatchlistRow: (() => {
        const element = document.querySelector(".watchlist-row.selected");
        if (!element) return null;
        const style = getComputedStyle(element);
        return { background: style.backgroundColor, boxShadow: style.boxShadow };
      })(),
      instrumentMarks: document.querySelectorAll(".instrument-badge .instrument-icon").length,
      toolSearch: (() => {
        const element = document.querySelector("#drawing-tool-search");
        if (!element) return null;
        const style = getComputedStyle(element);
        return { width: style.width, opacity: style.opacity, minWidth: style.minWidth };
      })(),
      volumeAxisLabelFormat: (globalThis as { __openklineDemo?: { chart?: { getSeriesInfo?: () => Array<{ id: string; style?: { axisLabelFormat?: string } }> } } }).__openklineDemo?.chart?.getSeriesInfo?.().find((series) => series.id === "workbench-volume")?.style?.axisLabelFormat ?? null,
      pane: (globalThis as { __openklineDemo?: { chart?: { getPrimaryDrawingPaneBounds?: () => unknown } } }).__openklineDemo?.chart?.getPrimaryDrawingPaneBounds?.(),
    };
  });
  expect(diagnostics.widthOverflow).toBeLessThanOrEqual(1);
  expect(diagnostics.heightOverflow).toBeLessThanOrEqual(1);
  expect(diagnostics.icons).toBeGreaterThan(80);
  expect(diagnostics.unhydrated).toBe(0);
  expect(diagnostics.primaryText).not.toMatch(primaryGlyphPattern);
  const expectedWatchlistActionSize = await page.evaluate(() => innerWidth <= 820 ? "44px" : "34px");
  expect(diagnostics.watchlistActions).toMatchObject({ display: "flex", height: expectedWatchlistActionSize, borderStyle: "solid", background: "rgba(0, 0, 0, 0)" });
  expect(diagnostics.selectedWatchlistRow?.background).not.toBe("rgba(0, 0, 0, 0)");
  expect(diagnostics.selectedWatchlistRow?.boxShadow).toContain("inset");
  expect(diagnostics.instrumentMarks).toBeGreaterThanOrEqual(9);
  expect(diagnostics.volumeAxisLabelFormat).toBe("compact");
  expect(diagnostics.toolSearch).toMatchObject({ width: "0px", opacity: "0", minWidth: "0px" });
  await expect(page.locator("#drawing-groups [data-favorite-start-tool]")).toHaveCount(3);
  await expect(page.locator('#drawing-groups [data-favorite-start-tool="trend-line"]')).toHaveAttribute("aria-label", "Trend Line");
  await expect(page.locator(".range-buttons [data-range]")).toHaveText(["1D", "5D", "1M", "3M", "6M", "YTD", "1Y", "5Y", "All"]);
  await expect(page.locator(".watchlist-details-sector")).toContainText("Stock · Sample instrument");
  await expect(page.locator(".watchlist-volume-bars")).toHaveCount(1);
  if (theme === "dark" && await page.evaluate(() => innerWidth >= 821)) {
    await expect(page.locator("#go-latest-button > span:last-child")).toBeHidden();
    await expect(page.locator("#bottom-panel-button > span:last-child")).toBeHidden();
  }
  expect(diagnostics.pane).toMatchObject({ left: 12 });
  expect(Math.round((diagnostics.pane as { right: number }).right)).toBe(Math.round(diagnostics.canvasWidth - 68));
  return diagnostics;
}

test.describe("Chart Workbench design system and layout", () => {
  test.afterEach(async ({ page }) => disposeWorkbenchChart(page));

  test("dedicated icon gallery renders every registry entry in all preview states and themes", async ({ page }, testInfo) => {
    await page.goto("/examples/chart-workbench/icon-gallery.html", { waitUntil: "networkidle" });
    await expect(page.locator("#icon-count")).toContainText("icons");
    await expect(page.locator(".icon-card[data-id]:not([data-id^='ui:'])")).toHaveCount(96);
    expect(await page.locator(".icon-card").count()).toBeGreaterThan(150);
    await expect(page.locator(".icon-card").first().locator(".preview-cell")).toHaveCount(8);
    await expect(page.locator(".icon-card .preview-cell[data-state=active]").first()).toBeVisible();
    await expect(page.locator(".icon-card .preview-cell[data-state=disabled]").first()).toBeVisible();
    const captureGallery = async (theme: "dark" | "light") => {
      if (testInfo.project.name === "mobile-safari") {
        for (const [position, scrollTop] of [["top", 0], ["lower", Number.MAX_SAFE_INTEGER]] as const) {
          await page.evaluate((nextScrollTop) => { document.scrollingElement!.scrollTop = nextScrollTop; }, scrollTop);
          const screenshot = testInfo.outputPath(`icon-gallery-${theme}-${position}.png`);
          await page.screenshot({ path: screenshot, fullPage: false });
          await testInfo.attach(`icon-gallery-${theme}-${position}`, { path: screenshot, contentType: "image/png" });
        }
        await page.evaluate(() => { document.scrollingElement!.scrollTop = 0; });
        return;
      }
      const screenshot = testInfo.outputPath(`complete-icon-gallery-${theme}.png`);
      await page.screenshot({ path: screenshot, fullPage: true });
      await testInfo.attach(`complete-icon-gallery-${theme}`, { path: screenshot, contentType: "image/png" });
    };
    await captureGallery("dark");
    await page.locator("#icon-search").fill("pitchfork");
    await expect(page.locator("#icon-count")).toContainText("icons");
    expect(await page.locator(".icon-card").count()).toBeGreaterThan(0);
    await page.locator("#icon-search").fill("");
    await page.locator("#theme-toggle").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(page.locator(".preview-light").first()).toBeVisible();
    await expect(page.locator(".preview-dark").first()).toBeVisible();
    await captureGallery("light");
  });

  test("dark desktop keeps the chart shell, search, watchlist, and sidebar usable", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === "mobile-chrome", "This case verifies desktop-only Workbench shell geometry; mobile layout has separate responsive and drawing coverage");
    if (testInfo.project.name === "mobile-safari") await page.setViewportSize({ width: 1440, height: 900 });
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on("console", (message) => { if (message.type() === "error") consoleErrors.push(message.text()); });
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await assertWorkspace(page, "dark");
    await expect(page.locator("#chart-ohlc")).toContainText("O ");
    await expect(page.locator("#chart-volume")).toContainText("Vol");
    await expect(page.locator("#dev-diagnostic")).toBeHidden();

    await testInfo.attach("desktop-dark", { body: await page.screenshot(), contentType: "image/png" });
    const toolSearch = page.locator("#drawing-tool-search");
    await toolSearch.focus();
    await expect(page.locator(".rail-tool-search")).toHaveCSS("width", "162px");
    await expect(toolSearch).toHaveCSS("width", "126px");
    await toolSearch.fill("fibonacci");
    await expect(page.locator("#drawing-groups [data-group=fibonacci]")).toBeVisible();
    if (testInfo.project.name === "chromium") {
      await page.screenshot({ path: testInfo.outputPath("drawing-tool-search-fibonacci-desktop.png"), animations: "disabled" });
    }
    await toolSearch.fill("");
    await page.locator("#chart-host canvas").focus();
    await page.locator("[data-watchlist-more]").click();
    await page.locator('[data-watchlist-menu-action="search"]').click();
    await expect(page.locator("[data-watchlist-search]")).toBeVisible();
    await page.locator("[data-watchlist-search]").fill("AAPL");
    await expect(page.locator(".watchlist-row")).toHaveCount(1);
    await page.locator("[data-watchlist-search]").fill("");
    await page.locator("[data-watchlist-more]").click();
    await page.locator('[data-watchlist-menu-action="search"]').click();
    await expect(page.locator(".watchlist-search-toolbar")).toBeHidden();
    await page.locator("[data-watchlist-more]").click();
    await expect(page.locator('[data-floating-menu="watchlist"]')).toBeVisible();
    await page.locator('[data-watchlist-menu-action="sort"]').click();
    await expect(page.locator("#toast-region")).toContainText("Watchlist sorted by symbol");
    await page.locator("[data-details-data]").click();
    await expect(page.locator(".sidebar-tab[data-panel=data]")).toHaveAttribute("aria-selected", "true");
    await page.locator(".sidebar-tab[data-panel=watchlist]").click();
    await page.locator("[data-details-edit]").click();
    await expect(page.locator("#symbol-dialog[open]")).toBeVisible();
    await page.locator("#symbol-dialog .modal-close").click();
    await page.locator("[data-details-more]").click();
    await expect(page.locator('[data-floating-menu="watchlist"]')).toBeVisible();
    await page.keyboard.press("Escape");
    await page.locator("[data-watchlist-expand]").click();
    await expect(page.locator("#right-sidebar")).toHaveCSS("width", "480px");
    await page.locator("[data-watchlist-expand]").click();
    await expect(page.locator("#right-sidebar")).toHaveCSS("width", "348px");
    const toolbarGeometry = await page.evaluate(() => {
      const rect = (selector: string) => document.querySelector(selector)?.getBoundingClientRect();
      const alert = rect("#alert-button");
      const undo = rect("#undo-button");
      const redo = rect("#redo-button");
      return { alertRight: alert?.right ?? 0, undoLeft: undo?.left ?? 0, redoLeft: redo?.left ?? 0 };
    });
    expect(toolbarGeometry.undoLeft).toBeGreaterThanOrEqual(toolbarGeometry.alertRight);
    expect(toolbarGeometry.redoLeft).toBeGreaterThan(toolbarGeometry.undoLeft);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("replay and drawing-menu controls remain accessible", async ({ page }, testInfo) => {
    if (testInfo.project.name === "mobile-safari") await page.setViewportSize({ width: 1440, height: 900 });
    await assertWorkspace(page, "dark");
    await page.locator("#replay-button").click();
    await expect(page.locator('[data-floating-menu="replay"]')).toBeVisible();
    await page.locator('[data-replay-action="pause"]').click();
    await expect(page.locator("#replay-button")).toHaveAttribute("aria-pressed", "true");
    await page.locator("#replay-button").click();
    await page.locator('[data-replay-action="play"]').click();
    await expect(page.locator("#replay-button")).toHaveAttribute("aria-pressed", "false");
    await page.locator("[data-group=trend]").click();
    await expect(page.locator(".drawing-menu")).toBeVisible();
    await expect(page.locator(".drawing-menu [data-start-tool]")).toHaveCount(9);
    await page.keyboard.press("Escape");
    await page.locator("[data-group=position]").click();
    await expect(page.locator(".drawing-menu [data-start-tool]")).toHaveCount(3);
    await expect(page.locator('.drawing-menu [data-start-tool="long-position"]')).toBeVisible();
    await page.keyboard.press("Escape");
    await page.locator("[data-group=trend]").click();
    await expect(page.locator(".drawing-menu")).toBeVisible();
    const favorite = page.locator('.drawing-menu [data-favorite-tool="horizontal-line"]');
    const favoriteState = await favorite.getAttribute("aria-pressed");
    await favorite.click();
    await expect(favorite).toHaveAttribute("aria-pressed", favoriteState === "true" ? "false" : "true");
    await favorite.click();
    await expect(favorite).toHaveAttribute("aria-pressed", favoriteState ?? "false");
    await testInfo.attach("drawing-menu-dark", { body: await page.locator(".drawing-menu").screenshot(), contentType: "image/png" });
  });

  test("symbol and indicator dialogs open from the chart toolbar", async ({ page }) => {
    await assertWorkspace(page, "dark");
    await page.keyboard.press("Escape");
    await page.locator("#symbol-button").click();
    await expect(page.locator("#symbol-dialog[open]")).toBeVisible();
    await expect(page.locator("#symbol-results .symbol-icon .instrument-icon")).toHaveCount(13);
    await page.locator("#symbol-dialog .modal-close").click();
    await page.locator("#indicators-button").click();
    await expect(page.locator("#indicator-dialog[open]")).toBeVisible();
    await page.locator("#indicator-dialog .modal-close").click();
  });

  test("chart settings and workspace dialogs preserve their actions", async ({ page }) => {
    await assertWorkspace(page, "dark");
    await page.locator("#settings-button").click();
    await expect(page.locator("#settings-dialog[open]")).toBeVisible();
    await expect(page.locator('[data-chart-settings-tab="symbol"]')).toHaveAttribute("aria-selected", "true");
    await page.locator('[data-chart-settings-tab="scales"]').click();
    await expect(page.locator("#settings-scale-mode")).toBeVisible();
    await page.locator("#settings-scale-mode").selectOption("logarithmic");
    await page.locator("#settings-scale-invert").check();
    await page.locator("#apply-settings").click();
    await expect(page.locator("#settings-dialog")).toBeHidden();
    await expect(page.locator("#scale-button")).toHaveText("Log");
    await page.locator("#settings-button").click();
    await page.locator('[data-chart-settings-tab="scales"]').click();
    await page.locator("#settings-scale-mode").selectOption("linear");
    await page.locator("#settings-scale-invert").uncheck();
    await page.locator("#apply-settings").click();
    await expect(page.locator("#scale-button")).toHaveText("Regular");
    await page.locator("#save-menu-button").click();
    await expect(page.locator('[data-floating-menu="save"]')).toBeVisible();
    await page.locator('[data-save-action="workspace"]').click();
    await expect(page.locator("#workspace-dialog[open]")).toBeVisible();
    await page.locator("#workspace-dialog .modal-close").click();
  });

  test("drawing tools, properties, and context menus stay attached to the chart", async ({ page }, testInfo) => {
    await assertWorkspace(page, "dark");
    await page.locator("[data-group=trend]").click();
    if (testInfo.project.name === "chromium") {
      await page.screenshot({ path: testInfo.outputPath("drawing-toolbar-trend-category-desktop.png"), animations: "disabled" });
    }
    await page.locator('.drawing-menu [data-start-tool="trend-line"]').click();
    await clickPrimaryChartPane(page, 0.28, 0.34);
    await clickPrimaryChartPane(page, 0.76, 0.66);
    await expect(page.locator("#drawing-floating-toolbar")).toBeVisible();
    if (testInfo.project.name === "chromium") {
      await page.screenshot({ path: testInfo.outputPath("drawing-selected-floating-toolbar-desktop.png"), animations: "disabled" });
    }
    await page.locator("[data-toolbar-settings]").click();
    await expect(page.locator("#drawing-settings-dialog[open]")).toBeVisible();
    if (testInfo.project.name === "chromium") {
      await page.screenshot({ path: testInfo.outputPath("drawing-properties-dialog-desktop.png"), animations: "disabled" });
    }
    await page.locator("#drawing-settings-dialog .modal-close").click();

    await clickPrimaryChartPane(page, 0.55, 0.5, "right");
    await expect(page.locator("#context-menu:not([hidden])")).toBeVisible();
    await expect(page.locator("#drawing-context-actions")).toBeVisible();
    await page.keyboard.press("Escape");
    await clickChartPriceAxis(page, 0.5);
    await expect(page.locator("#price-scale-context-actions")).toBeVisible();
    await page.keyboard.press("Escape");

  });

  test("light desktop preserves the same density and theme-aware controls", async ({ page }, testInfo) => {
    if (testInfo.project.name === "mobile-safari") await page.setViewportSize({ width: 1440, height: 900 });
    await assertWorkspace(page, "dark");
    await page.locator("#theme-button").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    const colors = await page.evaluate(() => ({
      app: getComputedStyle(document.documentElement).getPropertyValue("--ok-color-canvas").trim(),
      surface: getComputedStyle(document.documentElement).getPropertyValue("--ok-color-surface").trim(),
      grid: getComputedStyle(document.documentElement).getPropertyValue("--ok-chart-grid").trim(),
      facts: getComputedStyle(document.documentElement).getPropertyValue("--ok-color-surface-sunken").trim(),
      chart: getComputedStyle(document.querySelector(".chart-stage")!).backgroundColor,
    }));
    expect(colors.app).toBe("#ffffff");
    expect(colors.surface).toBe("#f0f3fa");
    expect(colors.grid).toBe("#e0e3eb");
    expect(colors.facts).toBe("#f0f3fa");
    expect(colors.chart).toBe("rgb(255, 255, 255)");
    await testInfo.attach("desktop-light", { body: await page.screenshot(), contentType: "image/png" });
  });

  test("renders context-sensitive drawing editors and commits specialized values", async ({ page }) => {
    await page.goto(route, { waitUntil: "networkidle" });
    await expect(page.locator("html")).toHaveAttribute("data-workbench-ready", "true");

    await page.locator("[data-group=fibonacci]").click();
    await page.locator('.drawing-menu [data-start-tool="fibonacci-retracement"]').click();
    await clickPrimaryChartPane(page, 0.28, 0.34);
    await clickPrimaryChartPane(page, 0.76, 0.66);
    await page.locator("[data-toolbar-settings]").click();
    await page.locator('[data-drawing-settings-tab="style"]').click();
    await expect(page.locator(".drawing-settings-context")).toContainText("Fibonacci Retracement");
    await expect(page.locator("[data-level-row]")).toHaveCount(7);
    await page.locator("[data-level-value]").first().fill("0.1");
    await page.locator("#apply-drawing-settings").click();
    await expect.poll(() => page.evaluate(() => (window.__openklineDemo.chart.getDrawings().at(-1) as { style?: { levelStyles?: Array<{ value: number }> } })?.style?.levelStyles?.[0]?.value)).toBe(0.1);

    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.locator("html")).toHaveAttribute("data-workbench-ready", "true");
    await page.locator("[data-group=position]").click();
    await page.locator('.drawing-menu [data-start-tool="long-position"]').click();
    await clickPrimaryChartPane(page, 0.36, 0.5);
    await clickPrimaryChartPane(page, 0.36, 0.72);
    await clickPrimaryChartPane(page, 0.76, 0.3);
    await page.locator("[data-toolbar-settings]").click();
    await expect(page.locator('[data-drawing-settings-tab="text"]')).toBeVisible();
    await expect(page.locator('[data-setting-prop="entry"]')).toHaveValue(/\d/);
    const positionLevels = await page.evaluate(() => (window.__openklineDemo.chart.getDrawings().at(-1) as { points: ReadonlyArray<{ price: number }> }).points.map((point) => point.price));
    const nextEntry = ((positionLevels[1] ?? 0) + (positionLevels[2] ?? 0)) / 2;
    await page.locator('[data-setting-prop="entry"]').fill(String(nextEntry));
    await page.locator("#apply-drawing-settings").click();
    await expect.poll(() => page.evaluate(() => (window.__openklineDemo.chart.getDrawings().at(-1) as { points: ReadonlyArray<{ price: number }> })?.points?.[0]?.price)).toBeCloseTo(nextEntry, 5);

    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.locator("html")).toHaveAttribute("data-workbench-ready", "true");
    await page.locator("[data-group=annotations]").click();
    await page.locator('.drawing-menu [data-start-tool="text"]').click();
    await clickPrimaryChartPane(page, 0.48, 0.5);
    await page.locator("[data-toolbar-settings]").click();
    await expect(page.locator('[data-drawing-settings-tab="inputs"]')).toBeHidden();
    await page.locator('[data-drawing-settings-tab="text"]').click();
    await page.locator("[data-setting-text]").fill("Breakout");
    await page.locator("#apply-drawing-settings").click();
    await expect.poll(() => page.evaluate(() => (window.__openklineDemo.chart.getDrawings().at(-1) as { text?: string })?.text)).toBe("Breakout");
  });

  test("development icon gallery covers the live canonical drawing catalog with SVGs", async ({ page }, testInfo) => {
    await page.goto(`${route}?icon-gallery=1`, { waitUntil: "networkidle" });
    await page.waitForSelector("#icon-gallery");
    const coverage = await page.evaluate(() => {
      const tools = Array.from(document.querySelectorAll("[data-gallery-tool]"));
      return {
        tools: tools.length,
        svgs: tools.filter((tool) => tool.querySelector("svg.ui-icon") !== null).length,
        unhydrated: document.querySelectorAll("[data-icon]:empty").length,
        glyphs: tools.map((tool) => tool.textContent ?? "").join(" ").match(/[←→↑↓↔↕⌘⚙★☆✕×÷]/g) ?? [],
      };
    });
    expect(coverage.tools).toBeGreaterThan(80);
    expect(coverage.svgs).toBe(coverage.tools);
    expect(coverage.unhydrated).toBe(0);
    expect(coverage.glyphs).toEqual([]);
    await testInfo.attach("icon-gallery", { body: await page.locator("#icon-gallery").screenshot(), contentType: "image/png" });
  });

  test("tablet and mobile layouts do not overflow and keep the chart/tool rails accessible", async ({ page }, testInfo) => {
    for (const viewport of [{ width: 768, height: 1024 }, { width: 390, height: 844 }, { width: 320, height: 568 }]) {
      await page.setViewportSize(viewport);
      await assertWorkspace(page, "dark");
      await expect(page.locator(".left-rail")).toBeVisible();
      await expect(page.locator("#chart-host canvas")).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
      expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(1);
      if (testInfo.project.name === "mobile-chrome" && viewport.width === 390) {
        const toast = page.locator("#toast-region .toast").first();
        if (await toast.count() > 0) await toast.waitFor({ state: "detached" });
        await page.locator("[data-group=trend]").click();
        await page.locator('.drawing-menu [data-start-tool="trend-line"]').click();
        await clickPrimaryChartPane(page, 0.3, 0.35);
        await clickPrimaryChartPane(page, 0.72, 0.68);
        await expect(page.locator("#drawing-floating-toolbar")).toBeVisible();
        await expect(page.locator("#drawing-floating-toolbar .drawing-toolbar-label")).toContainText("trend line");
        await page.mouse.move(200, 30);
        await page.screenshot({ path: testInfo.outputPath("drawing-workbench-mobile-390x844-dpr.png"), scale: "device", animations: "disabled" });
        const floatingToolbar = page.locator("#drawing-floating-toolbar");
        const toolbarMetrics = await floatingToolbar.evaluate((element) => ({ clientWidth: element.clientWidth, scrollWidth: element.scrollWidth }));
        expect(toolbarMetrics.scrollWidth).toBeGreaterThan(toolbarMetrics.clientWidth);
        await floatingToolbar.evaluate((element) => { element.scrollLeft = element.scrollWidth; });
        await expect(page.locator("#drawing-floating-toolbar [data-toolbar-delete]")).toBeInViewport();
        await page.screenshot({ path: testInfo.outputPath("drawing-workbench-mobile-toolbar-scroll-end.png"), scale: "device", animations: "disabled" });
      }
    }
  });

  test("wide desktop layouts keep the OpenKline shell measurable without overflow", async ({ page }) => {
    for (const viewport of [{ width: 1280, height: 720 }, { width: 1920, height: 1080 }, { width: 2560, height: 1440 }]) {
      await page.setViewportSize(viewport);
      const diagnostics = await assertWorkspace(page, "dark");
      expect(diagnostics.canvasWidth).toBeGreaterThan(700);
      expect(diagnostics.widthOverflow).toBeLessThanOrEqual(1);
      expect(diagnostics.heightOverflow).toBeLessThanOrEqual(1);
      await expect(page.locator(".right-sidebar")).toBeVisible();
    }
  });

  test("drawing activation notices stay clear of chart and navigation controls", async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(route, { waitUntil: "networkidle" });
    await expect(page.locator("html")).toHaveAttribute("data-workbench-ready", "true");
    const workspaceBeforeToast = await page.locator(".workspace").boundingBox();
    await page.locator('#drawing-groups [data-favorite-start-tool="trend-line"]').click();
    const toast = page.locator("#toast-region .toast").first();
    await expect(toast).toContainText(/trend line selected/i);
    const workspaceAfterToast = await page.locator(".workspace").boundingBox();
    expect(workspaceBeforeToast).not.toBeNull();
    expect(workspaceAfterToast).not.toBeNull();
    expect(Math.abs((workspaceAfterToast?.y ?? 0) - (workspaceBeforeToast?.y ?? 0))).toBeLessThanOrEqual(1);
    const waitForChartCanvasResize = async () => {
      await expect.poll(() => page.evaluate(() => {
        const canvas = document.querySelector<HTMLCanvasElement>("#chart-host canvas");
        if (canvas === null) return false;
        const rect = canvas.getBoundingClientRect();
        const ratio = Math.max(1, window.devicePixelRatio || 1);
        return Math.abs(canvas.width - rect.width * ratio) <= ratio && Math.abs(canvas.height - rect.height * ratio) <= ratio;
      }), { message: "chart backing store matches the current CSS layout" }).toBe(true);
    };
    await page.evaluate(() => {
      const style = document.createElement("style");
      style.id = "task-09-3-legacy-toast-capture";
      style.textContent = ".app-shell { grid-template-rows: var(--topbar-height) minmax(0, 1fr) var(--bottom-toolbar-height) auto 0 !important; } .toast-region { position: fixed !important; right: 24px !important; bottom: 48px !important; z-index: 150 !important; display: grid !important; gap: 7px !important; pointer-events: none !important; } .toast { animation: none !important; } @media (max-width: 820px) { .app-shell { grid-template-rows: auto minmax(0, 1fr) 35px auto 22px !important; } }";
      document.head.append(style);
    });
    await waitForChartCanvasResize();
    const legacyGeometry = await page.evaluate(() => {
      const notice = document.querySelector<HTMLElement>("#toast-region .toast");
      const canvas = document.querySelector<HTMLCanvasElement>("#chart-host canvas");
      const sidebar = document.querySelector<HTMLElement>(".right-sidebar");
      const stage = document.querySelector<HTMLElement>(".chart-stage");
      if (notice === null || canvas === null || sidebar === null || stage === null) return null;
      const toastRect = notice.getBoundingClientRect();
      const canvasRect = canvas.getBoundingClientRect();
      const stageRect = stage.getBoundingClientRect();
      const sidebarRect = sidebar.getBoundingClientRect();
      const timeAxis = new DOMRect(canvasRect.left + 12, canvasRect.bottom - 36, Math.max(0, canvasRect.width - 80), 36);
      const intersects = (left: DOMRect, right: DOMRect) => left.right > right.left && left.left < right.right && left.bottom > right.top && left.top < right.bottom;
      return {
        toast: { x: toastRect.x, y: toastRect.y, width: toastRect.width, height: toastRect.height },
        timeAxis: { x: timeAxis.x, y: timeAxis.y, width: timeAxis.width, height: timeAxis.height },
        sidebar: { x: sidebarRect.x, y: sidebarRect.y, width: sidebarRect.width, height: sidebarRect.height },
        stage: { x: stageRect.x, y: stageRect.y, width: stageRect.width, height: stageRect.height },
        timeAxisCollision: intersects(toastRect, timeAxis),
        sidebarCollision: intersects(toastRect, sidebarRect),
        chartCollision: intersects(toastRect, stageRect),
      };
    });
    expect(legacyGeometry).not.toBeNull();
    expect(legacyGeometry?.timeAxisCollision || legacyGeometry?.sidebarCollision || legacyGeometry?.chartCollision)
      .toBe(true);
    await page.screenshot({ path: testInfo.outputPath("workbench-toast-before-fixed-overlay-1440x900.png"), animations: "disabled" });
    await page.setViewportSize({ width: 390, height: 844 });
    await waitForChartCanvasResize();
    const legacyMobileCollision = await page.evaluate(() => {
      const notice = document.querySelector<HTMLElement>("#toast-region .toast");
      const canvas = document.querySelector<HTMLCanvasElement>("#chart-host canvas");
      const sidebar = document.querySelector<HTMLElement>(".right-sidebar");
      if (notice === null || canvas === null || sidebar === null) return false;
      const toastRect = notice.getBoundingClientRect();
      const canvasRect = canvas.getBoundingClientRect();
      const sidebarRect = sidebar.getBoundingClientRect();
      const timeAxis = new DOMRect(canvasRect.left + 12, canvasRect.bottom - 36, Math.max(0, canvasRect.width - 80), 36);
      const intersects = (left: DOMRect, right: DOMRect) => left.right > right.left && left.left < right.right && left.bottom > right.top && left.top < right.bottom;
      return intersects(toastRect, timeAxis) || intersects(toastRect, sidebarRect);
    });
    await page.screenshot({ path: testInfo.outputPath("workbench-toast-before-fixed-overlay-390x844.png"), animations: "disabled" });
    expect(legacyMobileCollision, "the fixed-position baseline overlaps a chart axis or active sidebar panel").toBe(true);
    await page.evaluate(() => document.getElementById("task-09-3-legacy-toast-capture")?.remove());
    const readGeometry = () => page.evaluate(() => {
      const notice = document.querySelector<HTMLElement>("#toast-region .toast");
      const stage = document.querySelector<HTMLElement>(".chart-stage");
      const canvas = document.querySelector<HTMLCanvasElement>("#chart-host canvas");
      const bottomToolbar = document.querySelector<HTMLElement>(".bottom-toolbar");
      const workspace = document.querySelector<HTMLElement>(".workspace");
      const sidebar = document.querySelector<HTMLElement>(".right-sidebar");
      if (notice === null || stage === null || canvas === null || bottomToolbar === null || workspace === null || sidebar === null) return null;
      const toastRect = notice.getBoundingClientRect();
      const stageRect = stage.getBoundingClientRect();
      const canvasRect = canvas.getBoundingClientRect();
      const bottomRect = bottomToolbar.getBoundingClientRect();
      const workspaceRect = workspace.getBoundingClientRect();
      const sidebarRect = sidebar.getBoundingClientRect();
      const intersects = (left: DOMRect, right: DOMRect) => left.right > right.left && left.left < right.right && left.bottom > right.top && left.top < right.bottom;
      const timeAxis = new DOMRect(canvasRect.left + 12, canvasRect.bottom - 36, Math.max(0, canvasRect.width - 80), 36);
      return {
        toast: { x: toastRect.x, y: toastRect.y, width: toastRect.width, height: toastRect.height },
        stage: { x: stageRect.x, y: stageRect.y, width: stageRect.width, height: stageRect.height },
        bottom: { x: bottomRect.x, y: bottomRect.y, width: bottomRect.width, height: bottomRect.height },
        workspace: { x: workspaceRect.x, y: workspaceRect.y, width: workspaceRect.width, height: workspaceRect.height },
        overlapsChart: intersects(toastRect, stageRect),
        overlapsTimeAxis: intersects(toastRect, timeAxis),
        overlapsBottomToolbar: intersects(toastRect, bottomRect),
        overlapsSidebar: intersects(toastRect, sidebarRect),
        beforeWorkspace: toastRect.bottom <= workspaceRect.top,
      };
    });
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(viewport);
      await waitForChartCanvasResize();
      const geometry = await readGeometry();
      await page.screenshot({ path: testInfo.outputPath(`workbench-toast-${viewport.width}x${viewport.height}.png`), animations: "disabled" });
      expect(geometry, JSON.stringify(viewport)).not.toBeNull();
      expect(geometry?.overlapsTimeAxis, JSON.stringify(geometry)).toBe(false);
      expect(geometry?.overlapsChart, JSON.stringify(geometry)).toBe(false);
      expect(geometry?.overlapsBottomToolbar, JSON.stringify(geometry)).toBe(false);
      expect(geometry?.overlapsSidebar, JSON.stringify(geometry)).toBe(false);
      expect(geometry?.beforeWorkspace, JSON.stringify(geometry)).toBe(true);
    }
  });
});
