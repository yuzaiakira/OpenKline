import { expect, test } from "@playwright/test";

const sizes = [
  [320, 568], [360, 800], [390, 844], [430, 932], [768, 1024],
  [1024, 768], [1280, 720], [1440, 900], [1920, 1080],
] as const;

test("captures Studio and Terminal responsive visual evidence at the requested viewport sizes", async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  await page.goto("/");
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await expect(page.locator('[data-studio-chart-surface] canvas').first()).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath(`task121-studio-en-${width}x${height}.png`), animations: "disabled" });
  }

  await page.goto("/terminal");
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await expect(page.locator('[data-terminal-chart-surface] canvas').first()).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath(`task121-terminal-en-${width}x${height}.png`), animations: "disabled" });
  }
});
