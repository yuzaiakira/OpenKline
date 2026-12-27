import { expect, test } from "@playwright/test";

test("renderer lab compares equivalent Canvas2D and WebGL2 states and restores a real GPU context", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/examples/renderer-lab/index.html");
  await expect.poll(() => page.evaluate(() => Boolean((globalThis as { __openKlineRendererLab?: unknown }).__openKlineRendererLab)), {
    message: "Renderer Lab module should finish mounting after the document is ready",
  }).toBe(true);
  await expect(page.getByRole("heading", { name: "Renderer Lab" })).toBeVisible();
  const webgl2Available = await page.evaluate(() => document.createElement("canvas").getContext("webgl2") !== null);
  test.skip(!webgl2Available, "This browser environment has no WebGL2 context; context-loss coverage is unavailable here.");
  await page.locator("#mode").selectOption("compare");
  await page.locator("#series").selectOption("baseline");
  await page.locator("#count").selectOption("1000");
  await page.locator("#theme").selectOption("light");
  await page.getByRole("button", { name: "Render", exact: true }).click();
  await expect(page.locator(".chart-card")).toHaveCount(2);
  await expect(page.locator("#details")).toContainText("Canvas2D baseline");
  await expect(page.locator("#details")).toContainText("WebGL2 hybrid");
  await expect(page.locator("#details")).toContainText("webgl2-hybrid");
  await page.screenshot({ path: testInfo.outputPath("task10-canvas2d-webgl2-comparison.png"), fullPage: false, animations: "disabled" });

  await page.getByRole("button", { name: "Lose and restore GPU context" }).click();
  await expect.poll(async () => page.locator("#details").textContent()).toContain('"resourceSetCount": 2');
  expect(errors).toEqual([]);
});

test("renderer lab reports Canvas2D fallback for context-limited chart groups", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/examples/renderer-lab/index.html");
  await expect.poll(() => page.evaluate(() => Boolean((globalThis as { __openKlineRendererLab?: unknown }).__openKlineRendererLab))).toBe(true);
  await page.locator("#mode").selectOption("auto");
  await page.locator("#chart-count").selectOption("5");
  await page.getByRole("button", { name: "Render", exact: true }).click();
  await expect(page.locator(".chart-card")).toHaveCount(5);
  await expect(page.locator("#details")).toContainText("canvas2d-fallback");
  expect(errors).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath("renderer-lab-context-limit-fallback.png"), fullPage: false, animations: "disabled" });
});
