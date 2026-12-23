import { expect, test } from "@playwright/test";

test("vanilla example uses the available width and exposes current indicator values", async ({ page }) => {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 320, height: 568 }]) {
    await page.setViewportSize(viewport);
    await page.goto("/examples/vanilla/index.html");
    const chart = page.locator("#chart");
    const legend = page.getByRole("region", { name: "Indicator pane values" });
    await expect(chart).toBeVisible();
    await expect(legend.locator("[data-indicator]")).toHaveCount(3);
    await expect(legend.locator("[data-indicator-output]")).toHaveCount(6);
    await expect(legend.getByRole("heading", { name: /RSI/ })).toBeVisible();
    const layout = await page.evaluate(() => {
      const chartElement = document.querySelector<HTMLElement>("#chart")!;
      const main = document.querySelector<HTMLElement>("main")!;
      return {
        chartWidth: chartElement.getBoundingClientRect().width,
        documentWidth: document.documentElement.scrollWidth,
        viewportWidth: window.innerWidth,
      };
    });
    expect(layout.chartWidth).toBeGreaterThan(viewport.width * 0.9);
    expect(layout.documentWidth).toBeLessThanOrEqual(layout.viewportWidth);
    if (viewport.width === 1440) {
      await page.screenshot({ path: test.info().outputPath("vanilla-indicator-layout-1440x900.png"), fullPage: true, animations: "disabled" });
    }
    if (viewport.width === 390) {
      await page.screenshot({ path: test.info().outputPath("vanilla-indicator-layout-390x844.png"), fullPage: true, animations: "disabled" });
    }
  }
});
