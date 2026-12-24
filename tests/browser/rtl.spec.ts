import { expect, test } from "@playwright/test";

test("RTL wheel zoom keeps the crosshair time anchored under the pointer", async ({ page }) => {
  await page.goto("/examples/vanilla/index.html");
  await expect.poll(() => page.evaluate(() => Boolean((globalThis as { __openklineChart?: unknown }).__openklineChart)), {
    message: "Vanilla chart module should finish mounting after the document is ready",
  }).toBe(true);
  const canvas = page.locator("canvas");
  await expect(canvas).toHaveCount(1);

  await page.evaluate(() => {
    const chart = (globalThis as unknown as {
      __openklineChart: {
        setOptions(options: { direction: "rtl" }): void;
        subscribe(name: "crosshairMove", handler: (event: { time: number | null }) => void): void;
      };
    }).__openklineChart;
    chart.setOptions({ direction: "rtl" });
    chart.subscribe("crosshairMove", (event) => {
      (globalThis as unknown as { __rtlCrosshair?: { time: number | null } }).__rtlCrosshair = event;
    });
  });

  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  if (box === null) return;

  // Use a point in the upper plot pane. The vertical midpoint can land on a
  // separator between stacked indicator panes under Pixel 7 emulation, where
  // the chart correctly reports a null crosshair.
  const pointer = { x: box.x + box.width * 0.7, y: box.y + box.height * 0.3 };
  await page.mouse.move(pointer.x, pointer.y);
  await expect.poll(async () => page.evaluate(() => (globalThis as { __rtlCrosshair?: { time: number | null } }).__rtlCrosshair?.time ?? null)).not.toBeNull();
  const beforeState = await page.evaluate(() => ({
    time: (globalThis as { __rtlCrosshair?: { time: number | null } }).__rtlCrosshair?.time ?? null,
    range: (globalThis as unknown as { __openklineChart: { getVisibleRange(): { from: number; to: number } } }).__openklineChart.getVisibleRange(),
  }));
  const before = beforeState.time;
  expect(before).not.toBeNull();

  // Playwright's mobile WebKit does not expose mouse.wheel. Use the public
  // zoom path with the same pointer anchor so this test remains a causal RTL
  // anchoring check without pretending to verify a native wheel gesture.
  if (test.info().project.name === "mobile-safari") {
    await page.evaluate(() => {
      const chart = (globalThis as unknown as {
        __openklineChart: { zoom(scale: number, anchorRatio?: number): void };
      }).__openklineChart;
      // Chart.zoom takes the logical time-axis ratio; RTL reverses the visual
      // pointer ratio used by the native wheel handler.
      chart.zoom(0.8, 0.18);
    });
  } else {
    await page.mouse.wheel(0, -500);
  }
  await page.mouse.move(pointer.x, pointer.y);
  const afterState = await page.evaluate(() => ({
    time: (globalThis as { __rtlCrosshair?: { time: number | null } }).__rtlCrosshair?.time ?? null,
    range: (globalThis as unknown as { __openklineChart: { getVisibleRange(): { from: number; to: number } } }).__openklineChart.getVisibleRange(),
  }));
  const after = afterState.time;
  expect(after).not.toBeNull();
  expect(Math.abs(after! - before!)).toBeLessThan(60 * 60 * 1_000);
});
