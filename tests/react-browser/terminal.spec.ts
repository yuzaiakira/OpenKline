import { expect, test } from "@playwright/test";
import { placeVisibleChartPoint } from "./studio-test.js";

test.describe("OpenKline terminal", () => {
  test("mobile sidebar sheet supports keyboard tabs and touch swipes", async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/terminal");
    await expect(page.locator("[data-terminal-chart] canvas")).toBeVisible();
    await page.getByRole("button", { name: "Show sidebar" }).click();
    const sidebar = page.getByLabel("Terminal sidebar");
    await expect(sidebar).toBeVisible();
    const sheet = await sidebar.evaluate((element) => {
      const bounds = element.getBoundingClientRect();
      return { position: getComputedStyle(element).position, top: bounds.top, bottom: bounds.bottom, width: bounds.width, viewportHeight: innerHeight };
    });
    expect(sheet.position).toBe("absolute");
    expect(sheet.top).toBeGreaterThan(0);
    expect(sheet.bottom).toBeLessThanOrEqual(sheet.viewportHeight + 1);
    expect(sheet.width).toBeGreaterThan(280);
    await page.screenshot({ path: testInfo.outputPath("task16-terminal-mobile-panels.png"), fullPage: false, animations: "disabled" });

    const watchlistTab = page.getByRole("tab", { name: "Watchlist" });
    await watchlistTab.focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("tab", { name: "Details" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("tabpanel")).toHaveAttribute("aria-labelledby", "terminal-sidebar-tab-details");

    const tabHeader = page.getByRole("tablist", { name: "Terminal panels" });
    await tabHeader.dispatchEvent("pointerdown", { pointerType: "touch", clientX: 310, clientY: 250 });
    await tabHeader.dispatchEvent("pointerup", { pointerType: "touch", clientX: 180, clientY: 258 });
    await expect(page.getByRole("tab", { name: "Alerts" })).toHaveAttribute("aria-selected", "true");
    await page.getByRole("button", { name: "Hide sidebar" }).click();
    await expect(page.getByRole("button", { name: "Show sidebar" })).toBeVisible();
  });

  test("reduced motion disables Terminal sheet animation and control transitions", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/terminal");
    const showSidebar = page.getByRole("button", { name: "Show sidebar" });
    await expect(showSidebar).toBeVisible();
    await showSidebar.click();
    const motion = await page.getByLabel("Terminal sidebar").evaluate((element) => ({
      animationDuration: getComputedStyle(element).animationDuration,
      closeButtonTransition: getComputedStyle(document.querySelector('[aria-label="Hide sidebar"]')!).transitionDuration,
    }));
    expect(motion.animationDuration).toBe("0s");
    expect(motion.closeButtonTransition).toBe("0s");
  });

  test("supports Persian shell direction and trusted plugin ownership on the active chart", async ({ page }, testInfo) => {
    const mobile = test.info().project.name.includes("mobile");
    await page.goto("/terminal");
    await expect(page.locator("[data-terminal-chart] canvas")).toBeVisible();
    if (mobile) await page.getByRole("button", { name: "Show sidebar" }).click();
    await page.getByRole("tab", { name: "Details" }).click();
    await page.getByLabel("Locale").selectOption("fa-IR");
    await expect(page.locator('[data-application="terminal"]')).toHaveAttribute("dir", "rtl");
    await expect(page.locator("[class*='priceChange'] strong")).toHaveText(/[۰-۹]/);
    await expect(page.getByLabel("Chart timezone")).toHaveText("UTC");
    await page.screenshot({ path: testInfo.outputPath("task121-terminal-persian-rtl.png"), animations: "disabled" });
    await expect(page.getByRole("tab", { name: "فهرست پیگیری" })).toBeVisible();
    await page.getByRole("button", { name: "Indicators" }).click();
    await expect(page.getByLabel("جست‌وجوی اندیکاتور")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "Indicators" })).toHaveAttribute("aria-expanded", "false");

    const chartBox = await page.locator("[data-terminal-chart-surface]").boundingBox();
    expect(chartBox).not.toBeNull();
    await expect(page.locator("[data-terminal-chart-surface]")).toHaveCSS("direction", "ltr");
    await page.getByRole("tab", { name: "جزئیات" }).click();
    await page.getByText("افزونه‌ها", { exact: true }).click();
    await page.getByRole("button", { name: "Install", exact: true }).click();
    await expect(page.getByText("Installed", { exact: true })).toBeVisible();
    await expect(page.getByText("example.nextjs.reset", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Run example command" }).click();
    await expect(page.getByText("Example command completed.", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Remove", exact: true }).click();
    await expect(page.getByText("No plugin commands on this chart.")).toBeVisible();
  });

  test("renders a populated OpenKline chart and supports core controls", async ({ page }) => {
    await page.goto("/terminal");
    const mobile = test.info().project.name.includes("mobile");
    await expect(page.getByRole("heading", { name: "BTC-USD · 1H" })).toBeVisible();
    const canvas = page.locator("[data-terminal-chart] canvas");
    await expect(canvas).toBeVisible();
    const connectionSummary = page.getByText("OpenKline canvas · no exchange connection");
    if (mobile) await expect(connectionSummary).toBeHidden();
    else await expect(connectionSummary).toBeVisible();

    await page.getByRole("button", { name: "Open symbol search" }).click();
    await page.getByRole("textbox", { name: "Search symbols" }).fill("ETH");
    await page.getByRole("dialog", { name: "Symbol search" }).getByRole("button", { name: /ETH-USD/ }).click();
    await expect(page.getByRole("heading", { name: "ETH-USD · 1H" })).toBeVisible();

    await page.getByLabel("Terminal timeframe").selectOption("4h");
    await expect(page.getByRole("heading", { name: "ETH-USD · 4H" })).toBeVisible();

    await page.getByRole("button", { name: "Indicators" }).click();
    const indicatorDialog = page.getByRole("dialog", { name: "Indicators menu" });
    await expect(indicatorDialog.getByText("29 built-in definitions")).toBeVisible();
    const search = indicatorDialog.getByRole("textbox", { name: "Search indicators" });
    await search.fill("Exponential Moving Average");
    const emaCatalogRow = indicatorDialog.getByRole("listitem").filter({ hasText: /^Exponential Moving Average/ });
    await expect(emaCatalogRow).toBeVisible();
    await emaCatalogRow.getByRole("button", { name: /^Exponential Moving Average/ }).click();
    const emaParameters = indicatorDialog.locator("section[aria-label='Exponential Moving Average settings']");
    await emaParameters.getByLabel("Exponential Moving Average period").fill("21");
    await emaCatalogRow.getByRole("button", { name: "Add", exact: true }).click();
    await emaCatalogRow.getByRole("button", { name: "Add", exact: true }).click();
    const emaInstances = indicatorDialog.locator("[data-indicator-id='EMA']");
    await expect(emaInstances).toHaveCount(2);
    expect(await emaInstances.nth(0).getAttribute("data-indicator-instance")).not.toBe(await emaInstances.nth(1).getAttribute("data-indicator-instance"));
    await test.step("toggle and remove one EMA instance", async () => {
      await emaInstances.first().locator("summary").click({ timeout: 4_000 });
      await emaInstances.first().getByRole("button", { name: "Hide", exact: true }).click({ timeout: 4_000 });
      await expect(emaInstances.first().getByRole("button", { name: "Show", exact: true })).toBeVisible({ timeout: 4_000 });
      await emaInstances.first().getByRole("button", { name: "Remove", exact: true }).click({ timeout: 4_000 });
    });
    await expect(emaInstances).toHaveCount(1);
    await expect(indicatorDialog.getByText("29 built-in definitions")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(indicatorDialog).toBeHidden();

    const volume = page.getByRole("button", { name: "Toggle volume" });
    await expect(volume).toHaveAttribute("aria-pressed", "true");
    await volume.click();
    await expect(volume).toHaveAttribute("aria-pressed", "false");

    if (mobile) await page.getByRole("button", { name: "Show sidebar" }).click();
    await expect(page.getByRole("button", { name: "Hide sidebar" })).toBeVisible();
    await expect(page.getByRole("tab", { name: "Watchlist" })).toBeVisible();
    await page.getByRole("button", { name: "Hide sidebar" }).click();
    await expect(page.getByRole("button", { name: "Show sidebar" })).toBeVisible();
    if (!mobile) {
      await page.getByRole("button", { name: "Show sidebar" }).click();
      await expect(page.getByRole("tab", { name: "Watchlist" })).toBeVisible();
    }
    const indicatorButton = page.getByRole("button", { name: "Indicators" });
    if (mobile) {
      await indicatorButton.tap();
      await expect(page.getByRole("dialog", { name: "Indicators menu" })).toBeVisible();
      await page.keyboard.press("Escape");
    } else {
      await indicatorButton.click();
      await page.keyboard.press("Escape");
    }
    await expect(page.getByRole("dialog", { name: "Indicators menu" })).toBeHidden();
  });

  test("switches theme, opens the dock, and persists a workspace", async ({ page }) => {
    await page.goto("/terminal");
    await expect(page.locator("main canvas").first()).toBeVisible();
    await page.getByRole("button", { name: "Toggle theme" }).click();
    await expect(page.locator("main[data-theme='light']")).toBeVisible();

    await page.getByRole("tab", { name: "Paper Trading" }).click();
    await expect(page.getByRole("heading", { name: "Paper Trading" })).toBeVisible();
    await page.getByLabel("Paper order quantity").fill("0.1");
    await page.getByRole("button", { name: "Submit simulated buy", exact: true }).click();
    await expect(page.locator("[data-paper-account-state]")).toHaveAttribute("data-paper-submit-outcome", "accepted");
    await page.getByRole("button", { name: "Advance simulated quote" }).click();
    await expect(page.locator("[data-paper-account-state]")).toHaveAttribute("data-paper-order-statuses", "filled");

    await page.getByRole("button", { name: "Save workspace" }).click();
    await expect(page.getByText(/Workspace saved locally/)).toBeVisible();
    await expect(page.evaluate(() => window.localStorage.getItem("openkline-terminal-workspace-v2"))).resolves.toContain("BTC-USD");
    await page.reload();
    await expect(page.locator("main canvas").first()).toBeVisible();
    await page.getByRole("button", { name: "Restore workspace" }).click();
    await expect(page.locator("main[data-theme='light']")).toBeVisible();
  });

  test("supports watchlist edits and drawing lifecycle", async ({ page }) => {
    await page.goto("/terminal");
    const mobile = test.info().project.name.includes("mobile");
    if (mobile) await page.getByRole("button", { name: "Show sidebar" }).click();
    await page.getByRole("button", { name: "Remove AAPL from watchlist" }).click();
    await expect(page.getByRole("button", { name: "Remove AAPL from watchlist" })).toHaveCount(0);
    await page.getByRole("button", { name: "Add watchlist symbol" }).click();
    await page.getByRole("dialog", { name: "Symbol search" }).getByRole("button", { name: /AAPL/ }).click();
    await expect(page.getByRole("button", { name: "Remove AAPL from watchlist" })).toBeVisible();
    if (mobile) await page.getByRole("button", { name: "Hide sidebar" }).click();

    const canvas = page.locator("[data-terminal-chart] canvas");
    await expect(canvas).toBeVisible();
    const trend = page.getByRole("button", { name: "Trend line" });
    if (mobile) await trend.tap();
    else await trend.click();
    await expect(trend).toHaveAttribute("aria-pressed", "true");
    await placeVisibleChartPoint(page, 0.35, 0.3, "[data-terminal-chart] canvas");
    await placeVisibleChartPoint(page, 0.65, 0.48, "[data-terminal-chart] canvas");
    await expect(page.locator("[class*='toolStatus']")).toHaveText("●");
    await page.getByRole("button", { name: "Delete selected drawing" }).click();
    await expect(page.locator("[class*='toolStatus']")).toHaveText("·");
  });

  test("keeps the active chart Object Tree synchronized with drawing and indicator actions", async ({ page }) => {
    await page.goto("/terminal");
    const mobile = test.info().project.name.includes("mobile");
    if (mobile) {
      await page.getByRole("button", { name: "Show sidebar" }).click();
      await expect(page.getByRole("tab", { name: /^Objects/ })).toBeVisible();
      await page.getByRole("button", { name: "Hide sidebar" }).click();
    }
    await page.getByRole("button", { name: "Trend line" }).click();
    await placeVisibleChartPoint(page, 0.32, 0.3, "[data-terminal-chart] canvas");
    await placeVisibleChartPoint(page, 0.66, 0.52, "[data-terminal-chart] canvas");
    if (mobile) await page.getByRole("button", { name: "Show sidebar" }).click();
    await page.getByRole("tab", { name: /^Objects/ }).click();
    const list = page.getByRole("region", { name: "Terminal object list" }).locator("[data-object-virtual-list]");
    const drawing = list.locator("[data-object-virtual-row='drawing']").first();
    await expect(drawing).toBeVisible();
    const drawingId = await drawing.getAttribute("data-object-id");
    expect(drawingId).not.toBeNull();
    if (drawingId === null) throw new Error("The new drawing was not represented by its stable identity");
    await drawing.getByRole("button", { name: `Hide ${drawingId}` }).click();
    await expect(drawing).toHaveAttribute("data-drawing-visible", "false");
    await drawing.getByRole("button", { name: `Lock ${drawingId}` }).click();
    await expect(drawing).toHaveAttribute("data-drawing-locked", "true");
    await drawing.getByRole("button", { name: `Unlock ${drawingId}` }).click();
    await expect(drawing).toHaveAttribute("data-drawing-locked", "false");

    const sma = list.locator("[data-object-virtual-row='indicator']").filter({ hasText: "Simple Moving Average" }).first();
    await expect(sma).toBeVisible();
    await sma.getByRole("button", { name: /Hide Simple Moving Average/ }).click();
    await expect(sma).toHaveAttribute("data-object-visible", "false");
    await sma.getByRole("button", { name: /Remove indicator Simple Moving Average/ }).click();
    await expect(list.locator("[data-object-virtual-row='indicator']").filter({ hasText: "Simple Moving Average" })).toHaveCount(0);
    await drawing.getByRole("button", { name: `Remove drawing ${drawingId}` }).click();
    await expect(list.locator(`[data-object-id='${drawingId}']`)).toHaveCount(0);
  });

  test("keeps the 10,000-symbol synthetic watchlist virtualized and keyboard accessible", async ({ page }) => {
    await page.goto("/terminal?stressSymbols=10000");
    if (test.info().project.name.includes("mobile")) await page.getByRole("button", { name: "Show sidebar" }).click();
    const list = page.locator("[data-terminal-stress-watchlist]");
    await expect(list).toHaveAttribute("data-stress-count", "10000");
    await expect.poll(() => list.locator("[data-stress-index]").count()).toBeLessThanOrEqual(30);

    const search = page.getByRole("textbox", { name: "Search watchlist" });
    await search.fill("SYN09999");
    const target = list.getByRole("button", { name: /SYN09999/ });
    await expect(target).toBeVisible();
    await target.click();
    await expect(page.getByText("Benchmark symbol SYN09999 selected", { exact: true })).toBeAttached();

    await search.fill("");
    const first = list.locator('[data-stress-index="0"]');
    await first.focus();
    await page.keyboard.press("ArrowDown");
    await expect(list.locator('[data-stress-index="1"]')).toBeFocused();
  });

  test("crosshair updates refresh only the readouts, not the Terminal shell", async ({ page }) => {
    await page.goto("/terminal?renderMetrics=1");
    const shell = page.locator("main[data-theme][data-layout]");
    const canvas = page.locator("[data-terminal-chart] canvas");
    await expect(canvas).toBeVisible();
    await expect(shell).toHaveAttribute("data-terminal-shell-render-count", /\d+/);
    await expect(shell).toHaveAttribute("data-chart-ready", "true");
    await page.waitForFunction(async () => {
      const root = document.querySelector("main[data-terminal-shell-render-count]");
      if (root === null) return false;
      const first = root.getAttribute("data-terminal-shell-render-count");
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const second = root.getAttribute("data-terminal-shell-render-count");
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      return first !== null && first === second && second === root.getAttribute("data-terminal-shell-render-count");
    });
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    if (box === null) throw new Error("Terminal chart canvas has no layout bounds");
    const renderCount = await shell.getAttribute("data-terminal-shell-render-count");
    const readout = page.locator("[class*='chartFooter'] > span:first-child");
    const moveCrosshair = async (x: number, y: number): Promise<void> => {
      if (test.info().project.name === "studio-mobile-chrome") {
        await page.evaluate(({ clientX, clientY }) => {
          const target = document.querySelector("[data-terminal-chart] canvas");
          if (target === null) throw new Error("Terminal chart canvas is missing");
          target.dispatchEvent(new PointerEvent("pointermove", {
            bubbles: true,
            cancelable: true,
            pointerId: 1,
            pointerType: "touch",
            isPrimary: true,
            clientX,
            clientY,
            buttons: 0,
          }));
        }, { clientX: x, clientY: y });
      } else if (test.info().project.name === "studio-mobile-safari") {
        await page.evaluate(({ clientX, clientY }) => {
          const target = document.querySelector("[data-terminal-chart] canvas");
          if (target === null) throw new Error("Terminal chart canvas is missing");
          target.dispatchEvent(new PointerEvent("pointermove", {
            bubbles: true,
            cancelable: true,
            pointerId: 1,
            pointerType: "touch",
            isPrimary: true,
            clientX,
            clientY,
            buttons: 0,
          }));
        }, { clientX: x, clientY: y });
      } else await page.mouse.move(x, y);
    };
    await moveCrosshair(box.x + box.width * 0.5, box.y + box.height * 0.18);
    await expect(readout).not.toHaveText("Live sample");
    await moveCrosshair(box.x + box.width * 0.7, box.y + box.height * 0.24);
    await expect.poll(() => readout.textContent()).not.toBe("Live sample");
    await expect(shell).toHaveAttribute("data-terminal-shell-render-count", renderCount ?? "");
  });

  test("renders synchronized 2-up and 4-up chart layouts with per-panel controls", async ({ page }) => {
    await page.goto("/terminal");
    await page.getByRole("button", { name: "Chart layout" }).click();
    await page.getByRole("dialog", { name: "Chart layout menu" }).getByRole("button", { name: "2-up synchronized layout" }).click();
    await expect(page.locator("[data-chart-count='2']")).toBeVisible();
    await expect(page.locator("[data-panel-id]")).toHaveCount(2);
    await page.getByLabel("Symbol for chart-2").selectOption("SOL-USD");
    await expect(page.locator("[data-panel-id='chart-2']")).toContainText("SOL-USD");
    await page.getByRole("button", { name: "Activate chart-2" }).click();
    await expect(page.getByRole("button", { name: "Activate chart-2" })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Indicators" }).click();
    const indicators = page.getByRole("dialog", { name: "Indicators menu" });
    await indicators.getByRole("textbox", { name: "Search indicators" }).fill("Weighted Moving Average");
    const wma = indicators.getByRole("listitem").filter({ hasText: /^Weighted Moving Average/ });
    await wma.getByRole("button", { name: "Add", exact: true }).click();
    await expect(indicators.locator("[data-indicator-id='WMA']")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(indicators).toBeHidden();
    await page.getByRole("button", { name: "Chart layout" }).click();
    await page.getByRole("dialog", { name: "Chart layout menu" }).getByRole("button", { name: "4-up synchronized layout" }).click();
    await expect(page.locator("[data-chart-count='4']")).toBeVisible();
    await expect(page.locator("[data-panel-id]")).toHaveCount(4);
    await expect(page.locator("[class*='multiChartSyncBadge']")).toHaveCount(4);
  });

  test("runs KlineScript in a Worker, produces a real backtest, and controls replay", async ({ page }) => {
    await page.goto("/terminal");
    await page.getByRole("tab", { name: "KlineScript" }).click();
    await page.getByRole("button", { name: "Run in Worker" }).click();
    await expect(page.locator("[data-applied-script-count]")).toHaveAttribute("data-applied-script-count", "1", { timeout: 15_000 });

    await page.getByRole("tab", { name: "Strategy Tester" }).click();
    const tester = page.locator("section[aria-label^='Strategy Tester']");
    await tester.getByRole("button", { name: "Run Backtest" }).click();
    await expect(tester.getByText("completed", { exact: true })).toBeVisible({ timeout: 15_000 });
    await expect(tester.getByText("Net profit", { exact: true })).toBeVisible();

    await page.getByRole("tab", { name: "Market Replay" }).click();
    await page.getByRole("button", { name: "Start replay" }).click();
    await expect(page.getByRole("button", { name: "Exit replay" })).toBeVisible();
    await expect(page.locator("[data-terminal-replay-time]")).toHaveAttribute("datetime", /Z$/);
    await expect(page.getByLabel("Replay progress")).toBeEnabled();
    const replaySpeed = page.getByLabel("Replay speed");
    await replaySpeed.selectOption("0.25");
    await expect(replaySpeed).toHaveValue("0.25");
    await replaySpeed.selectOption("10");
    await expect(replaySpeed).toHaveValue("10");
    await page.getByRole("button", { name: "Pause" }).click();
    await expect(page.getByText(/State: paused|State: completed/)).toBeVisible();
    await page.getByRole("button", { name: "Exit replay" }).click();
  });

  test("supports command navigation, toolbar personalization, drawing favorites, and local workspaces", async ({ page }) => {
    await page.goto("/terminal");
    await expect(page.locator("[data-terminal-chart] canvas").first()).toBeVisible();
    await page.keyboard.press("Control+K");
    const palette = page.getByRole("dialog", { name: "Command palette" });
    await expect(palette).toBeVisible();
    await palette.getByRole("textbox", { name: "Search commands" }).fill("Open ETH");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: "ETH-USD · 1H" })).toBeVisible();

    await page.getByRole("button", { name: "Customize toolbar" }).click();
    const customizer = page.getByRole("dialog", { name: "Customize toolbar" });
    await expect(customizer).toBeVisible();
    await customizer.getByRole("button", { name: "Shown", exact: true }).nth(1).click();
    await customizer.getByRole("button", { name: "Save toolbar preset" }).click();
    const toolbarPresetDialog = page.getByRole("dialog", { name: "Save toolbar preset" });
    await toolbarPresetDialog.getByLabel("Preset name").fill("Scalper toolbar");
    await toolbarPresetDialog.getByRole("button", { name: "Save" }).click();
    await expect(customizer.getByRole("button", { name: "Apply toolbar preset Scalper toolbar" })).toBeVisible();
    await page.getByRole("button", { name: "Customize toolbar" }).click();
    await expect(page.getByRole("button", { name: "Toggle volume" })).toHaveCount(0);

    await page.getByRole("button", { name: "Customize drawing favorites" }).click();
    const favorites = page.getByRole("dialog", { name: "Favorite drawing tools" });
    const rayFavorite = favorites.getByRole("checkbox", { name: "Ray", exact: true });
    const viewport = page.viewportSize();
    if (viewport !== null && viewport.width <= 768) {
      const bounds = await rayFavorite.boundingBox();
      expect(bounds).not.toBeNull();
      expect(bounds!.x).toBeGreaterThanOrEqual(0);
      expect(bounds!.y).toBeGreaterThanOrEqual(0);
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(viewport.width);
      expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(viewport.height);
    }
    await rayFavorite.uncheck();
    await favorites.getByRole("checkbox", { name: "Rectangle", exact: true }).check();
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Drawing properties" }).click();
    await expect(page.getByRole("dialog", { name: "Drawing properties" })).toBeVisible();

    const workspaceDialog = page.getByRole("dialog", { name: "Workspace manager" });
    await page.getByRole("button", { name: "Open workspaces" }).click();
    await workspaceDialog.getByRole("button", { name: /Create workspace/ }).click();
    const createDialog = page.getByRole("dialog", { name: "Create workspace" });
    await expect(createDialog).toBeVisible();
    await expect(createDialog.getByLabel("Workspace name")).toBeFocused();
    await createDialog.getByLabel("Workspace name").fill("");
    await createDialog.getByRole("button", { name: "Save" }).click();
    await expect(createDialog.getByRole("alert")).toHaveText("Workspace name is required.");
    await page.keyboard.press("Escape");
    await expect(createDialog).toBeHidden();
    await expect(workspaceDialog.getByRole("button", { name: /Create workspace/ })).toBeFocused();
    await workspaceDialog.getByRole("button", { name: /Create workspace/ }).click();
    await createDialog.getByLabel("Workspace name").fill("Scalper desk");
    await createDialog.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Scalper desk")).toBeVisible();
    await page.getByRole("button", { name: "Open workspaces" }).click();
    await workspaceDialog.getByRole("button", { name: /Rename Scalper desk/ }).click();
    const renameDialog = page.getByRole("dialog", { name: "Rename workspace" });
    await renameDialog.getByLabel("Workspace name").fill("Scalper desk renamed");
    await renameDialog.getByRole("button", { name: "Save" }).click();
    await expect(workspaceDialog.getByRole("button").filter({ hasText: "Scalper desk renamed" }).first()).toBeVisible();
    await workspaceDialog.getByRole("button", { name: /Delete Scalper desk renamed/ }).click();
    const deleteDialog = page.getByRole("dialog", { name: /Delete workspace/ });
    await expect(deleteDialog).toBeVisible();
    await deleteDialog.getByRole("button", { name: "Cancel" }).click();
    await expect(workspaceDialog.getByRole("button").filter({ hasText: "Scalper desk renamed" }).first()).toBeVisible();
    await page.getByRole("button", { name: "Open workspaces" }).click();
    const mobile = test.info().project.name.includes("mobile");
    if (mobile) await page.getByRole("button", { name: "Show sidebar" }).click();
    else await page.getByRole("button", { name: "Resize watchlist sidebar" }).dblclick();
    await page.getByRole("tab", { name: "Analytics" }).click();
    await page.getByRole("button", { name: "Resize bottom dock" }).dblclick();
  });

  test("captures the terminal visual review matrix", async ({ page, browser }, testInfo) => {
    const captures = [
      { name: "terminal-dark-1440x900.png", width: 1440, height: 900, light: false },
      { name: "terminal-dark-1920x1080.png", width: 1920, height: 1080, light: false },
      { name: "terminal-light-1440x900.png", width: 1440, height: 900, light: true },
      { name: "terminal-mobile-320x568.png", width: 320, height: 568, light: false },
      { name: "terminal-mobile-360x800.png", width: 360, height: 800, light: false },
      { name: "terminal-mobile-390x844.png", width: 390, height: 844, light: false },
      { name: "terminal-mobile-430x932.png", width: 430, height: 932, light: false },
      { name: "terminal-tablet-768x1024.png", width: 768, height: 1024, light: false },
      { name: "terminal-tablet-1024x768.png", width: 1024, height: 768, light: false },
      { name: "terminal-desktop-1280x720.png", width: 1280, height: 720, light: false },
    ];
    for (const capture of captures) {
      await page.setViewportSize({ width: capture.width, height: capture.height });
      await page.goto("/terminal");
      if (capture.light) await page.getByRole("button", { name: "Toggle theme" }).click();
      await expect(page.locator("[data-terminal-chart] canvas")).toBeVisible();
      if (capture.width <= 560) {
        const overflow = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
        expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 8);
        const quoteLayout = await page.locator("[class*='priceChange']").evaluate((element) => {
          const bounds = element.getBoundingClientRect();
          const style = getComputedStyle(element);
          const sizes = Array.from(document.querySelectorAll<HTMLElement>("main, [class*='workspace'], [class*='chartWorkspace'], [class*='chartHeader']")).map((item) => ({ className: item.className, left: item.getBoundingClientRect().left, right: item.getBoundingClientRect().right, width: item.getBoundingClientRect().width }));
          return { right: bounds.right, viewportWidth: document.documentElement.clientWidth, scrollWidth: element.scrollWidth, clientWidth: element.clientWidth, position: style.position, flexBasis: style.flexBasis, marginRight: style.marginRight, text: element.textContent, sizes };
        });
        expect(quoteLayout.right, JSON.stringify(quoteLayout)).toBeLessThanOrEqual(quoteLayout.viewportWidth + 1);
        expect(quoteLayout.scrollWidth).toBeLessThanOrEqual(quoteLayout.clientWidth + 1);
        const ohlc = await page.locator("[class*='ohlcLegend']").evaluate((element) => {
          const bounds = element.getBoundingClientRect();
          const children = Array.from(element.children).map((child) => child.getBoundingClientRect());
          return { scrollWidth: element.scrollWidth, clientWidth: element.clientWidth, right: bounds.right, childrenRight: Math.max(...children.map((child) => child.right)), viewportWidth: document.documentElement.clientWidth, fontSize: Number.parseFloat(getComputedStyle(element).fontSize) };
        });
        expect(ohlc.scrollWidth, JSON.stringify(ohlc)).toBeLessThanOrEqual(ohlc.clientWidth + 1);
        expect(ohlc.childrenRight, JSON.stringify(ohlc)).toBeLessThanOrEqual(ohlc.right + 1);
        if (capture.width <= 360) expect(ohlc.fontSize, JSON.stringify(ohlc)).toBeGreaterThanOrEqual(9);
      }
      await page.screenshot({ path: testInfo.outputPath(capture.name), fullPage: true, animations: "disabled" });
    }

    if (testInfo.project.name.includes("chromium")) {
      const highDpiContext = await browser.newContext({
        baseURL: new URL(page.url()).origin,
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
      });
      try {
        const highDpiPage = await highDpiContext.newPage();
        await highDpiPage.goto("/terminal");
        await expect(highDpiPage.locator("[data-terminal-chart] canvas")).toBeVisible();
        await highDpiPage.getByRole("button", { name: "Show sidebar" }).click();
        const canvas = highDpiPage.locator("[data-terminal-chart] canvas").first();
        const ratio = await canvas.evaluate((element) => (element as HTMLCanvasElement).width / element.getBoundingClientRect().width);
        expect(ratio).toBeGreaterThanOrEqual(1.9);
        expect(ratio).toBeLessThanOrEqual(2.1);
        await highDpiPage.screenshot({ path: testInfo.outputPath("terminal-mobile-dpr2-390x844.png"), fullPage: false, animations: "disabled" });
      } finally {
        await highDpiContext.close();
      }
    }
  });

  test("captures indicator settings, multiple overlays, research panes, and synchronized layout", async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/terminal");
    await expect(page.locator("[data-terminal-chart] canvas")).toBeVisible();
    await page.getByRole("button", { name: "Indicators" }).click();
    const dialog = page.getByRole("dialog", { name: "Indicators menu" });
    const search = dialog.getByRole("textbox", { name: "Search indicators" });
    await search.fill("Weighted Moving Average");
    const wma = dialog.getByRole("listitem").filter({ hasText: /^Weighted Moving Average/ });
    await wma.getByRole("button", { name: /^Weighted Moving Average/ }).click();
    await expect(dialog.getByLabel("Weighted Moving Average period")).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("terminal-indicator-settings.png"), animations: "disabled" });
    const wmaPeriod = dialog.getByLabel("Weighted Moving Average period");
    await dialog.getByRole("button", { name: "Save preset" }).click();
    await wmaPeriod.fill("31");
    await dialog.getByRole("button", { name: "Apply preset" }).click();
    await expect(wmaPeriod).toHaveValue("20");

    await search.fill("Exponential Moving Average");
    const ema = dialog.getByRole("listitem").filter({ hasText: /^Exponential Moving Average/ });
    await ema.getByRole("button", { name: /^Exponential Moving Average/ }).click();
    const period = dialog.locator("section[aria-label='Exponential Moving Average settings']").getByLabel("Exponential Moving Average period");
    await period.fill("9");
    await ema.getByRole("button", { name: "Add", exact: true }).click();
    await period.fill("21");
    await ema.getByRole("button", { name: "Add", exact: true }).click();
    await search.fill("Relative Strength Index");
    const rsi = dialog.getByRole("listitem").filter({ hasText: /^Relative Strength Index/ });
    await rsi.getByRole("button", { name: "Add", exact: true }).click();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await page.screenshot({ path: testInfo.outputPath("terminal-multiple-indicators-and-panes.png"), animations: "disabled" });

    await page.getByRole("button", { name: "Chart layout" }).click();
    await page.getByRole("dialog", { name: "Chart layout menu" }).getByRole("button", { name: "4-up synchronized layout" }).click();
    await expect(page.locator("[data-chart-count='4']")).toBeVisible();
    await expect(page.locator("[data-panel-id]")).toHaveCount(4);
    await expect(page.locator("[data-panel-id] canvas")).toHaveCount(4);
    await expect.poll(() => page.locator("[data-panel-id]").evaluateAll((panels) => panels.length === 4 && panels.every((panel) => {
      const canvas = panel.querySelector("canvas");
      return panel.getBoundingClientRect().height > 180 && canvas !== null && canvas.getBoundingClientRect().height > 100;
    }))).toBe(true);
    await page.screenshot({ path: testInfo.outputPath("terminal-four-chart-layout.png"), animations: "disabled" });
  });

  test("captures command, workspace, object, settings, and research panel states", async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.addInitScript(() => {
      window.localStorage.removeItem("openkline-terminal-preferences-v1");
      window.localStorage.removeItem("openkline-terminal-workspace-v2");
    });
    await page.goto("/terminal");
    await expect(page.locator("[data-terminal-chart] canvas")).toBeVisible();

    await page.getByRole("button", { name: "Open command palette" }).click();
    const palette = page.getByRole("dialog", { name: "Command palette" });
    await expect(palette).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("terminal-command-palette.png"), animations: "disabled" });
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: "Open workspaces" }).click();
    const workspaces = page.getByRole("dialog", { name: "Workspace manager" });
    await expect(workspaces).toBeVisible();
    await expect(workspaces.getByText("Local-first · 1 saved")).toBeVisible();
    await expect(workspaces.getByRole("button").filter({ hasText: "Default workspace" }).first()).toBeVisible();
    await expect(page.evaluate(() => window.localStorage.getItem("openkline-terminal-preferences-v1"))).resolves.toContain("workspace-default");
    await page.screenshot({ path: testInfo.outputPath("terminal-workspace-manager.png"), animations: "disabled" });
    await page.getByRole("button", { name: "Open workspaces" }).click();

    await page.getByRole("tab", { name: /Objects/ }).click();
    await expect(page.getByRole("heading", { name: "Chart objects" })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("terminal-object-tree.png"), animations: "disabled" });

    await page.getByRole("button", { name: "Chart settings" }).click();
    await expect(page.getByRole("tab", { name: "Details" })).toHaveAttribute("aria-selected", "true");
    await page.screenshot({ path: testInfo.outputPath("terminal-chart-settings.png"), animations: "disabled" });

    await page.getByRole("tab", { name: "Market Replay" }).click();
    await expect(page.getByRole("heading", { name: "Market Replay" })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("terminal-research-replay.png"), animations: "disabled" });

    await page.getByRole("tab", { name: "Paper Trading" }).click();
    await expect(page.getByRole("heading", { name: "Paper Trading" })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("terminal-research-paper-trading.png"), animations: "disabled" });
  });

  test("runs independent synthetic chart presentations in a mixed multi-chart workspace", async ({ page }) => {
    await page.goto("/terminal");
    await expect(page.locator("[data-terminal-chart] canvas").first()).toBeVisible();
    await page.getByRole("button", { name: "Chart layout" }).click();
    await page.getByRole("dialog", { name: "Chart layout menu" }).getByRole("button", { name: "2-up synchronized layout" }).click();
    await expect(page.locator("[data-panel-id]")).toHaveCount(2);

    const renkoPanel = page.locator('[data-panel-id="chart-1"]');
    const kagiPanel = page.locator('[data-panel-id="chart-2"]');
    const renkoSelector = renkoPanel.locator('[aria-label="Chart style for chart-1"]');
    const kagiSelector = kagiPanel.locator('[aria-label="Chart style for chart-2"]');
    await renkoSelector.getByRole("button").click();
    await renkoSelector.evaluate((host) => host.shadowRoot?.querySelector<HTMLButtonElement>('[data-style-id="renko"]')?.click());
    await expect(page.getByRole("status")).toContainText("chart-1 · renko view enabled");
    await expect(renkoPanel).toHaveAttribute("data-chart-style", "renko");
    await expect(renkoSelector.locator("button.trigger")).toContainText("Renko");
    await page.keyboard.press("Escape");
    await kagiSelector.getByRole("button").click();
    await kagiSelector.evaluate((host) => host.shadowRoot?.querySelector<HTMLButtonElement>('[data-style-id="kagi"]')?.click());
    await expect(kagiPanel).toHaveAttribute("data-chart-style", "kagi");
    await expect(kagiSelector.locator("button.trigger")).toContainText("Kagi");
    await page.keyboard.press("Escape");

    await expect(renkoPanel.locator("canvas[data-openkline-synthetic='true']")).toBeVisible();
    await expect(kagiPanel.locator("canvas[data-openkline-synthetic='true']")).toBeVisible();
    await expect(renkoSelector.getByRole("button")).toContainText("Renko");
    await expect(kagiSelector.getByRole("button")).toContainText("Kagi");

    const renkoCanvas = renkoPanel.locator("canvas[data-openkline-synthetic='true']");
    const kagiCanvas = kagiPanel.locator("canvas[data-openkline-synthetic='true']");
    const renkoBounds = await renkoCanvas.boundingBox();
    expect(renkoBounds).not.toBeNull();
    if (renkoBounds !== null) await page.mouse.move(renkoBounds.x + renkoBounds.width * 0.62, renkoBounds.y + renkoBounds.height * 0.4);
    await expect.poll(async () => Number(await renkoCanvas.getAttribute("data-crosshair-time"))).toBeGreaterThan(0);
    await expect.poll(async () => await kagiCanvas.getAttribute("data-chart-crosshair-time")).toBe(await renkoCanvas.getAttribute("data-crosshair-time"));
    const fullSourceCount = Number(await renkoCanvas.getAttribute("data-source-count"));
    expect(fullSourceCount).toBeGreaterThan(0);
    await renkoPanel.getByRole("button", { name: /Activate chart-1/ }).click();
    await page.getByRole("button", { name: "Toggle market replay" }).click();
    await expect.poll(async () => Number(await renkoCanvas.getAttribute("data-source-count"))).toBeLessThan(fullSourceCount);
    const replayPrefixCount = Number(await renkoCanvas.getAttribute("data-source-count"));
    await page.getByRole("button", { name: "Step forward", exact: true }).click();
    await expect.poll(async () => Number(await renkoCanvas.getAttribute("data-source-count"))).toBe(replayPrefixCount + 1);
    await page.getByRole("button", { name: "Exit replay", exact: true }).click();
    await expect.poll(async () => Number(await renkoCanvas.getAttribute("data-source-count"))).toBe(fullSourceCount);

    await renkoSelector.getByRole("button").click();
    await renkoSelector.evaluate((host) => host.shadowRoot?.querySelector<HTMLButtonElement>('[data-style-id="candlestick"]')?.click());
    await page.keyboard.press("Escape");
    await expect(renkoPanel.locator("canvas[data-openkline-synthetic='true']")).toHaveCount(0);
    await expect(renkoPanel.locator("canvas").first()).toBeVisible();
    await expect(kagiPanel.locator("canvas[data-openkline-synthetic='true']")).toBeVisible();
  });

  test("preserves malformed saved preferences instead of replacing them with defaults", async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem("openkline-terminal-preferences-v1", "not-json"));
    await page.goto("/terminal");
    await expect(page.locator("[data-terminal-chart] canvas")).toBeVisible();
    await expect(page.getByRole("status")).toContainText("Saved preferences were ignored");
    await page.getByRole("button", { name: "Open workspaces" }).click();
    await expect(page.getByRole("dialog", { name: "Workspace manager" }).getByText("Local-first · 0 saved")).toBeVisible();
    await expect(page.evaluate(() => window.localStorage.getItem("openkline-terminal-preferences-v1"))).resolves.toBe("not-json");
  });
});
