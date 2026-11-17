import { expect, test } from "@playwright/test";

test.describe("OpenKline terminal", () => {
  test("renders a populated OpenKline chart and supports core controls", async ({ page }) => {
    await page.goto("/terminal");
    await expect(page.getByRole("heading", { name: "BTC-USD · 1H" })).toBeVisible();
    const canvas = page.locator("[data-terminal-chart] canvas");
    await expect(canvas).toBeVisible();
    await expect(page.getByText("OpenKline canvas · no exchange connection")).toBeVisible();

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

    await page.getByRole("button", { name: "Hide sidebar" }).click();
    await expect(page.getByRole("button", { name: "Show sidebar" })).toBeVisible();
    await page.getByRole("button", { name: "Show sidebar" }).click();
    await expect(page.getByRole("tab", { name: "Watchlist" })).toBeVisible();
  });

  test("switches theme, opens the dock, and persists a workspace", async ({ page }) => {
    await page.goto("/terminal");
    await page.getByRole("button", { name: "Toggle theme" }).click();
    await expect(page.locator("main[data-theme='light']")).toBeVisible();

    await page.getByRole("tab", { name: "Paper Trading" }).click();
    await expect(page.getByRole("heading", { name: "Paper Trading" })).toBeVisible();
    await page.getByRole("button", { name: "Buy 0.10" }).click();
    await expect(page.getByText(/BUY 0\.10 BTC-USD/)).toBeVisible();

    await page.getByRole("button", { name: "Save workspace" }).click();
    await expect(page.getByText(/Workspace saved locally/)).toBeVisible();
    await expect(page.evaluate(() => window.localStorage.getItem("openkline-terminal-workspace-v1"))).resolves.toContain("BTC-USD");
  });

  test("captures the terminal visual review matrix", async ({ page }, testInfo) => {
    const captures = [
      { name: "terminal-dark-1440x900.png", width: 1440, height: 900, light: false },
      { name: "terminal-dark-1920x1080.png", width: 1920, height: 1080, light: false },
      { name: "terminal-light-1440x900.png", width: 1440, height: 900, light: true },
      { name: "terminal-tablet-1024x768.png", width: 1024, height: 768, light: false },
      { name: "terminal-mobile-390x844.png", width: 390, height: 844, light: false },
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
