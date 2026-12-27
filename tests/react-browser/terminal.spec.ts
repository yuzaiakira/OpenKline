import { expect, test } from "@playwright/test";
import { placeVisibleChartPoint } from "./studio-test.js";

test.describe("OpenKline terminal", () => {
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
    const ema = page.getByRole("button", { name: /Exponential Moving Average/ });
    await expect(ema).toHaveAttribute("aria-pressed", "false");
    await ema.click();
    await expect(ema).toHaveAttribute("aria-pressed", "true");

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
    if (mobile) await page.getByRole("button", { name: "Indicators" }).tap();
    else {
      await page.getByRole("button", { name: "Indicators" }).click();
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

  test("renders synchronized 2-up and 4-up chart layouts with per-panel controls", async ({ page }) => {
    await page.goto("/terminal");
    await page.getByRole("button", { name: "Chart layout" }).click();
    await page.getByRole("dialog", { name: "Chart layout menu" }).getByRole("button", { name: "2-up synchronized layout" }).click();
    await expect(page.locator("[data-chart-count='2']")).toBeVisible();
    await expect(page.locator("[data-panel-id]")).toHaveCount(2);
    await page.getByLabel("Symbol for chart-2").selectOption("SOL-USD");
    await expect(page.locator("[data-panel-id='chart-2']")).toContainText("SOL-USD");
    await page.getByRole("button", { name: "Chart layout" }).click();
    await page.getByRole("dialog", { name: "Chart layout menu" }).getByRole("button", { name: "4-up synchronized layout" }).click();
    await expect(page.locator("[data-chart-count='4']")).toBeVisible();
    await expect(page.locator("[data-panel-id]")).toHaveCount(4);
    await expect(page.getByText("SYNC ON")).toBeVisible();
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
    await expect(page.getByLabel("Replay progress")).toBeEnabled();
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
    await favorites.getByRole("checkbox", { name: "Ray", exact: true }).uncheck();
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

  test("captures the terminal visual review matrix", async ({ page }, testInfo) => {
    const captures = [
      { name: "terminal-dark-1440x900.png", width: 1440, height: 900, light: false },
      { name: "terminal-dark-1920x1080.png", width: 1920, height: 1080, light: false },
      { name: "terminal-light-1440x900.png", width: 1440, height: 900, light: true },
      { name: "terminal-tablet-1024x768.png", width: 1024, height: 768, light: false },
      { name: "terminal-mobile-390x844.png", width: 390, height: 844, light: false },
      { name: "terminal-mobile-320x844.png", width: 320, height: 844, light: false },
    ];
    for (const capture of captures) {
      await page.setViewportSize({ width: capture.width, height: capture.height });
      await page.goto("/terminal");
      if (capture.light) await page.getByRole("button", { name: "Toggle theme" }).click();
      await expect(page.locator("[data-terminal-chart] canvas")).toBeVisible();
      if (capture.width <= 560) {
        const overflow = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
        expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 8);
      }
      await page.screenshot({ path: testInfo.outputPath(capture.name), fullPage: true, animations: "disabled" });
    }
  });
});
