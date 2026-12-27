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
  await canvas.scrollIntoViewIfNeeded();

  // Use the actual primary-pane bounds and the post-scroll canvas rectangle.
  // A full-canvas fraction can land offscreen or on a pane separator in the
  // smaller emulated mobile viewport, where a null crosshair is correct.
  const pointer = await page.evaluate(() => {
    const canvas = document.querySelector("canvas");
    const chart = (globalThis as unknown as {
      __openklineChart: {
        getPrimaryDrawingPaneBounds(): { left: number; right: number; top: number; bottom: number } | null;
      };
    }).__openklineChart;
    const bounds = chart.getPrimaryDrawingPaneBounds();
    if (canvas === null || bounds === null || bounds.right <= bounds.left || bounds.bottom <= bounds.top) {
      throw new Error("RTL primary drawing pane is unavailable");
    }
    const rect = canvas.getBoundingClientRect();
    return {
      x: rect.left + bounds.left + (bounds.right - bounds.left) * 0.7,
      y: rect.top + bounds.top + (bounds.bottom - bounds.top) * 0.5,
    };
  });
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
    await page.evaluate((pointerX) => {
      const chart = (globalThis as unknown as {
        __openklineChart: {
          zoom(scale: number, anchorRatio?: number): void;
          getPrimaryDrawingPaneBounds(): { left: number; right: number } | null;
        };
      }).__openklineChart;
      const canvas = document.querySelector("canvas");
      const bounds = chart.getPrimaryDrawingPaneBounds();
      if (canvas === null || bounds === null || bounds.right <= bounds.left) throw new Error("RTL plot bounds are unavailable");
      const localX = pointerX - canvas.getBoundingClientRect().left;
      const visualRatio = (localX - bounds.left) / (bounds.right - bounds.left);
      chart.zoom(0.8, 1 - visualRatio);
    }, pointer.x);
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
