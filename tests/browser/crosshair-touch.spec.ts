import { expect, test } from "@playwright/test";

test("keeps the last touch crosshair value after the touch pointer leaves", async ({ page }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith("mobile-"), "This case verifies mobile pointer lifecycle behavior");
  await page.goto("/examples/vanilla/index.html");
  await page.waitForFunction(() => Boolean((globalThis as { __openklineChart?: unknown }).__openklineChart));
  const canvas = page.locator("canvas");
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  if (box === null) throw new Error("Chart canvas has no layout bounds");

  const result = await page.evaluate(({ x, y }) => {
    const chart = (globalThis as unknown as {
      __openklineChart: { subscribe(name: "crosshairMove", handler: (event: { time: number | null }) => void): void };
    }).__openklineChart;
    const target = document.querySelector("canvas");
    if (target === null) throw new Error("Chart canvas is missing");
    const events: Array<number | null> = [];
    chart.subscribe("crosshairMove", (event) => events.push(event.time));
    target.dispatchEvent(new PointerEvent("pointermove", {
      bubbles: true,
      pointerId: 41,
      pointerType: "touch",
      isPrimary: true,
      clientX: x,
      clientY: y,
    }));
    const afterMove = events.at(-1) ?? null;
    target.dispatchEvent(new PointerEvent("pointerleave", {
      bubbles: false,
      pointerId: 41,
      pointerType: "touch",
      isPrimary: true,
      clientX: x,
      clientY: y,
    }));
    return { afterMove, afterLeave: events.at(-1) ?? null };
  }, { x: box.x + box.width * 0.45, y: box.y + box.height * 0.4 });

  expect(result.afterMove).not.toBeNull();
  expect(result.afterLeave).toBe(result.afterMove);
});
