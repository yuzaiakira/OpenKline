import { expect, type Page } from "@playwright/test";

type MouseButton = "left" | "right" | "middle";

type PaneBounds = {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
  readonly chartWidth: number;
  readonly chartHeight: number;
};

async function resolvePrimaryPanePoint(page: Page, xFraction: number, yFraction: number, priceAxis = false): Promise<{ readonly x: number; readonly y: number }> {
  const synthetic = page.locator("#chart-host [data-openkline-synthetic]");
  const canvas = (await synthetic.count()) > 0 ? synthetic : page.locator("#chart-host canvas").first();
  await canvas.scrollIntoViewIfNeeded();
  return page.evaluate(({ xFraction: requestedX, yFraction: requestedY, priceAxis: usePriceAxis }) => {
    const target = document.querySelector<HTMLCanvasElement>("#chart-host [data-openkline-synthetic]") ?? document.querySelector<HTMLCanvasElement>("#chart-host canvas");
    const chart = (globalThis as typeof globalThis & { __openklineChartWorkbenchChart?: { getPrimaryDrawingPaneBounds(): PaneBounds } }).__openklineChartWorkbenchChart;
    if (target === null || chart === undefined) throw new Error("Chart Workbench drawing target is unavailable");
    const pane = chart.getPrimaryDrawingPaneBounds();
    const rect = target.getBoundingClientRect();
    if (pane.chartWidth <= 0 || pane.chartHeight <= 0 || rect.width <= 0 || rect.height <= 0) throw new Error("Chart Workbench drawing pane has no visible size");
    const clamp = (value: number): number => Math.max(0.08, Math.min(0.92, value));
    const localX = usePriceAxis
      ? Math.min(rect.width - 1, pane.right + Math.max(4, (pane.chartWidth - pane.right) * 0.55))
      : pane.left + (pane.right - pane.left) * clamp(requestedX);
    const localY = pane.top + (pane.bottom - pane.top) * clamp(requestedY);
    const point = { x: rect.left + localX, y: rect.top + localY };
    if (point.x < 0 || point.x > innerWidth || point.y < 0 || point.y > innerHeight) {
      throw new Error(`Primary drawing point is outside the viewport: ${JSON.stringify({ point, rect, pane, viewport: { width: innerWidth, height: innerHeight } })}`);
    }
    const hit = document.elementFromPoint(point.x, point.y);
    if (hit !== target) throw new Error(`Primary drawing point is covered by ${hit?.tagName ?? "no element"}`);
    return point;
  }, { xFraction, yFraction, priceAxis });
}

export async function clickPrimaryChartPane(page: Page, xFraction: number, yFraction: number, button: MouseButton = "left"): Promise<void> {
  const point = await resolvePrimaryPanePoint(page, xFraction, yFraction);
  await page.mouse.click(point.x, point.y, { button });
}

export async function clickChartPriceAxis(page: Page, yFraction = 0.5): Promise<void> {
  const point = await resolvePrimaryPanePoint(page, 0.9, yFraction, true);
  await page.mouse.click(point.x, point.y, { button: "right" });
}

export async function selectWorkbenchChartStyle(page: Page, style: string, search?: string): Promise<void> {
  const host = page.locator("#chart-style-selector-host");
  const trigger = host.locator("button.trigger");
  if (await trigger.getAttribute("aria-expanded") !== "true") await trigger.click();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  const searchbox = host.getByRole("searchbox", { name: "Search chart styles" });
  await expect(searchbox).toBeVisible();
  await searchbox.fill(search ?? "");
  await host.locator(`[data-style-id="${style}"]`).click();
}

/** Release the real demo chart before the browser context is discarded. */
export async function disposeWorkbenchChart(page: Page): Promise<void> {
  if (page.isClosed()) return;
  try {
    await page.evaluate(() => {
      const host = globalThis as typeof globalThis & { __openklineChartWorkbenchChart?: { destroy?: () => void }; __openklineDemo?: { syntheticChart?: { destroy?: () => void }; financialEngine?: { dispose?: () => void }; chartStyleSelector?: { destroy?: () => void } } };
      host.__openklineDemo?.chartStyleSelector?.destroy?.();
      host.__openklineDemo?.syntheticChart?.destroy?.();
      host.__openklineDemo?.financialEngine?.dispose?.();
      host.__openklineChartWorkbenchChart?.destroy?.();
      delete host.__openklineChartWorkbenchChart;
      delete host.__openklineDemo;
    });
  } catch (error) {
    // A failed navigation can destroy the page execution context before the
    // suite's cleanup hook runs. Preserve the original navigation failure and
    // only suppress that specific cleanup race.
    const message = error instanceof Error ? error.message : String(error);
    if (page.isClosed() || message.includes("Execution context was destroyed, most likely because of a navigation")) return;
    throw error;
  }
}
