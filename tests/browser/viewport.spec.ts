import { expect, test } from "@playwright/test";

test.describe("unrestricted chart viewport interactions", () => {
  test("pans freely, scales both axes, preserves anchors, and resets deterministically", async ({ page }) => {
    await page.goto("/examples/vanilla/index.html", { waitUntil: "networkidle" });
    await page.waitForFunction(() => Boolean((globalThis as { __openklineChart?: unknown }).__openklineChart));

    // Keep the browser gesture geometry generous: the vanilla example starts
    // with several indicator panes, so remove those panes for a clear main
    // plot and time-axis hit target. The chart engine remains the same.
    await page.evaluate(() => {
      const chart = (globalThis as unknown as { __openklineChart: { removeIndicator(id: string): void; resetZoom(): void } }).__openklineChart;
      ["indicator-1", "indicator-2", "indicator-3", "indicator-4"].forEach((id) => chart.removeIndicator(id));
      chart.resetZoom();
    });
    const canvas = page.locator("canvas");
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    if (box === null) return;

    const initial = await page.evaluate(() => {
      const chart = (globalThis as unknown as {
        __openklineChart: {
          getData(): Array<{ time: number; open: number; high: number; low: number; close: number }>;
          getViewportState(): { rangeStart: number; visibleCount: number; barSpacing: number; priceScale: { autoScale: boolean; range?: { min: number; max: number } } };
          getVisibleTimeRange(): { from: number | null; to: number | null };
        };
      }).__openklineChart;
      return { data: chart.getData(), viewport: chart.getViewportState(), time: chart.getVisibleTimeRange() };
    });
    expect(initial.data.length).toBeGreaterThan(10);
    expect(initial.viewport.priceScale.autoScale).toBe(true);

    const plotX = box.x + box.width * 0.55;
    const plotY = box.y + box.height * 0.24;

    // A single plot gesture changes both dimensions and exits autoscale only
    // for the price domain. Neither transform mutates the source OHLC data.
    await page.mouse.move(plotX, plotY);
    await page.mouse.down();
    await page.mouse.move(plotX - 420, plotY + 65, { steps: 8 });
    await page.mouse.up();
    const afterCombinedPan = await page.evaluate(() => {
      const chart = (globalThis as unknown as {
        __openklineChart: {
          getViewportState(): { rangeStart: number; visibleCount: number; priceScale: { autoScale: boolean; range?: { min: number; max: number } } };
          getData(): unknown[];
        };
      }).__openklineChart;
      return { viewport: chart.getViewportState(), data: chart.getData() };
    });
    expect(afterCombinedPan.viewport.rangeStart).not.toBe(initial.viewport.rangeStart);
    expect(afterCombinedPan.viewport.priceScale.autoScale).toBe(false);
    expect(afterCombinedPan.viewport.priceScale.range).toBeDefined();
    expect(afterCombinedPan.data).toEqual(initial.data);

    // Move past the newest bar. The visible index range and UTC time domain
    // may be completely blank, but the chart must not recenter itself.
    for (let index = 0; index < 3; index += 1) {
      await page.mouse.move(box.x + box.width * 0.72, plotY);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * 0.08, plotY, { steps: 8 });
      await page.mouse.up();
    }
    const futureBlank = await page.evaluate(() => {
      const chart = (globalThis as unknown as {
        __openklineChart: {
          getVisibleRange(): { from: number; to: number };
          getVisibleTimeRange(): { from: number | null; to: number | null };
        };
      }).__openklineChart;
      return { range: chart.getVisibleRange(), time: chart.getVisibleTimeRange() };
    });
    expect(futureBlank.range.from).toBeGreaterThan(initial.data.length);
    expect(futureBlank.time.from).toBeGreaterThan(initial.data.at(-1)!.time);

    // A stream update must not snap a manually positioned future viewport to
    // the new right edge.
    const streamCheck = await page.evaluate(() => {
      const chart = (globalThis as unknown as {
        __openklineChart: {
          getData(): Array<{ time: number; open: number; high: number; low: number; close: number }>;
          getVisibleRange(): { from: number; to: number };
          update(candle: { time: number; open: number; high: number; low: number; close: number }): void;
        };
      }).__openklineChart;
      const before = chart.getVisibleRange();
      const last = chart.getData().at(-1)!;
      chart.update({ time: last.time + 3_600_000, open: last.close, high: last.close + 1, low: last.close - 1, close: last.close + 0.25 });
      return { before, after: chart.getVisibleRange() };
    });
    expect(streamCheck.after).toEqual(streamCheck.before);

    // Reset returns both domains to a coherent default before axis tests.
    await page.evaluate(() => (globalThis as unknown as { __openklineChart: { resetZoom(): void } }).__openklineChart.resetZoom());
    const reset = await page.evaluate(() => (globalThis as unknown as { __openklineChart: { getViewportState(): { rangeStart: number; visibleCount: number; barSpacing: number; priceScale: { autoScale: boolean } } } }).__openklineChart.getViewportState());
    expect(reset.priceScale.autoScale).toBe(true);

    // Price-axis dragging changes only the display range and keeps the anchor
    // in raw-price coordinates.
    await page.mouse.move(box.x + 20, box.y + box.height * 0.24);
    await page.mouse.down();
    await page.mouse.move(box.x + 20, box.y + box.height * 0.34, { steps: 8 });
    await page.mouse.up();
    const priceAxis = await page.evaluate(() => (globalThis as unknown as { __openklineChart: { getPriceScaleState(): { autoScale: boolean; range?: { min: number; max: number } } } }).__openklineChart.getPriceScaleState());
    expect(priceAxis.autoScale).toBe(false);
    expect(priceAxis.range).toBeDefined();

    await page.evaluate(() => (globalThis as unknown as { __openklineChart: { resetZoom(): void } }).__openklineChart.resetZoom());
    const beforeTimeAxis = await page.evaluate(() => (globalThis as unknown as { __openklineChart: { getViewportState(): { visibleCount: number; barSpacing: number } } }).__openklineChart.getViewportState());
    const timeAxisY = box.y + box.height - 15;
    await page.mouse.move(box.x + box.width * 0.62, timeAxisY);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.30, timeAxisY, { steps: 8 });
    await page.mouse.up();
    const afterTimeAxis = await page.evaluate(() => (globalThis as unknown as { __openklineChart: { getViewportState(): { visibleCount: number; barSpacing: number } } }).__openklineChart.getViewportState());
    expect(afterTimeAxis.visibleCount).not.toBe(beforeTimeAxis.visibleCount);
    expect(afterTimeAxis.barSpacing).not.toBe(beforeTimeAxis.barSpacing);

    // Wheel zoom is pointer-centered. On mobile WebKit native wheel events are
    // unavailable, so exercise the same public operation there.
    await page.evaluate(() => (globalThis as unknown as { __openklineChart: { resetZoom(): void } }).__openklineChart.resetZoom());
    const beforeWheel = await page.evaluate(() => (globalThis as unknown as { __openklineChart: { getViewportState(): { rangeStart: number; visibleCount: number } } }).__openklineChart.getViewportState());
    await page.mouse.move(plotX, plotY);
    if (test.info().project.name === "mobile-safari") {
      await page.evaluate(() => (globalThis as unknown as { __openklineChart: { zoomIn(anchorRatio?: number): void } }).__openklineChart.zoomIn(0.5));
    } else {
      await page.mouse.wheel(0, -500);
    }
    const afterWheel = await page.evaluate(() => (globalThis as unknown as { __openklineChart: { getViewportState(): { rangeStart: number; visibleCount: number } } }).__openklineChart.getViewportState());
    expect(afterWheel.visibleCount).toBeLessThan(beforeWheel.visibleCount);

    // Public zoom APIs and drawing anchors operate on the same coordinate
    // transforms without rewriting the source candles or drawing points.
    const transformCheck = await page.evaluate(() => {
      const chart = (globalThis as unknown as {
        __openklineChart: {
          getData(): Array<{ time: number; low: number; high: number; open: number; close: number }>;
          getDrawings(): Array<{ id: string; points: Array<{ time: number; price: number }> }>;
          addDrawing(type: string, options: { id: string; points: Array<{ time: number; price: number }> }): { id: string };
          setHorizontalZoom(scale: number, anchorRatio?: number): void;
          setVerticalZoom(scale: number, anchorPrice?: number): void;
          zoomAroundTime(time: number, scale: number): void;
          zoomAroundPrice(price: number, scale: number): void;
          resetZoom(): void;
          getPriceScaleState(): { autoScale: boolean };
        };
      }).__openklineChart;
      const data = chart.getData();
      const source = data.map((candle) => ({ ...candle }));
      chart.addDrawing("trend-line", { id: "viewport-anchor", points: [{ time: data[10]!.time, price: data[10]!.low }, { time: data[25]!.time, price: data[25]!.high }] });
      const points = chart.getDrawings().find((drawing) => drawing.id === "viewport-anchor")!.points;
      chart.setHorizontalZoom(0.8, 0.35);
      chart.setVerticalZoom(0.7);
      chart.zoomAroundTime(data[18]!.time, 1.2);
      chart.zoomAroundPrice(data[18]!.close, 0.9);
      const after = chart.getDrawings().find((drawing) => drawing.id === "viewport-anchor")!.points;
      const unchanged = JSON.stringify(points) === JSON.stringify(after) && JSON.stringify(source) === JSON.stringify(chart.getData());
      chart.resetZoom();
      return { unchanged, auto: chart.getPriceScaleState().autoScale };
    });
    expect(transformCheck.unchanged).toBe(true);
    expect(transformCheck.auto).toBe(true);
  });
});
