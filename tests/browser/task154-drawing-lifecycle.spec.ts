import { expect, test } from "@playwright/test";

test("canonical drawing lifecycle commands preserve anchors across all seven financial domains", async ({ page }) => {
  await page.goto("/examples/vanilla/index.html");
  const result = await page.evaluate(async () => {
    const { createChart } = await import("../../dist/src/index.js");
    const { builtInDrawingTools } = await import("../../dist/src/drawings/index.js");
    const { ExperimentalChartPresentation } = await import("../../dist/src/experimental/chart-presentation.js");
    const source = Array.from({ length: 160 }, (_value, index) => {
      const close = 100 + Math.sin(index / 3.8) * 9 + Math.cos(index / 13) * 5 + index * 0.035;
      const open = close - Math.cos(index / 2.7) * 1.1;
      return { time: Date.UTC(2026, 0, 1) + index * 60_000, open, high: Math.max(open, close) + 1.4, low: Math.min(open, close) - 1.3, close, volume: 100 + index * 7 };
    });
    const domainSettings = [
      { style: "candlestick", settings: undefined },
      { style: "renko", settings: { kind: "renko", brickSize: 1.5, reversalBricks: 2, showDeveloping: true } },
      { style: "kagi", settings: { kind: "kagi", reversal: 1.5, reversalMode: "absolute", source: "high-low" } },
      { style: "line-break", settings: { kind: "line-break", lineCount: 3 } },
      { style: "point-and-figure", settings: { kind: "point-and-figure", boxSize: 1, reversalBoxes: 3, source: "high-low" } },
      { style: "range-bars", settings: { kind: "range-bars", range: 2.5, showDeveloping: true } },
      { style: "equivolume", settings: undefined },
    ] as const;
    const canonicalTools = builtInDrawingTools.filter((tool: { aliasOf?: string }) => tool.aliasOf === undefined);
    const metrics: Array<{ domain: string; created: number; edited: number; selected: number; hiddenAndRestored: number; undoRestored: number; redoRemoved: number; roundTripPreserved: number; disposed: boolean }> = [];
    for (const domain of domainSettings) {
      const host = document.createElement("div");
      host.style.cssText = "width: 680px; height: 360px";
      document.body.append(host);
      const chart = createChart(host, { autoSize: false, width: 680, height: 360 });
      chart.setData(source);
      const presentation = new ExperimentalChartPresentation(chart, host, source, { style: "candlestick" });
      if (domain.style !== "candlestick") presentation.setStyle(domain.style, domain.settings as never);
      let created = 0;
      let edited = 0;
      let selected = 0;
      let hiddenAndRestored = 0;
      let undoRestored = 0;
      let redoRemoved = 0;
      for (const [toolIndex, tool] of canonicalTools.entries()) {
        const points = Array.from({ length: tool.minPoints }, (_value, index) => {
          const candle = source[(12 + toolIndex * 3 + index * 7) % source.length]!;
          return { time: candle.time, price: candle.close + index * 0.55 };
        });
        if (["long-position", "short-position", "risk-reward"].includes(tool.type)) {
          points[1] = { ...points[1]!, price: points[0]!.price - 1 };
          points[2] = { ...points[2]!, price: points[0]!.price + 2 };
          if (tool.type === "short-position") [points[1], points[2]] = [points[2]!, points[1]!];
        }
        const drawingOptions = {
          points,
          inputs: tool.settings?.defaults ?? {},
          text: `Lifecycle check for ${tool.type}`,
          ...(tool.settings?.defaultStyle === undefined ? {} : { style: tool.settings.defaultStyle }),
        };
        const drawing = chart.addDrawing(tool.type, drawingOptions);
        created += 1;
        chart.setDrawingVisibility(drawing.id, false);
        chart.setDrawingVisibility(drawing.id, true);
        hiddenAndRestored += 1;
        chart.setDrawingLocked(drawing.id, true);
        chart.setDrawingLocked(drawing.id, false);
        const moved = points.map((point, index) => ({ time: point.time, price: point.price + (index === 0 ? 0.125 : 0) }));
        chart.setDrawingPoints(drawing.id, moved);
        edited += 1;
        chart.selectDrawing(drawing.id);
        selected += 1;
        const snapshot = chart.getDrawings().find((item: { id: string }) => item.id === drawing.id);
        if (snapshot === undefined || snapshot.points.length !== tool.minPoints || JSON.stringify(snapshot.points) !== JSON.stringify(moved)) throw new Error(`${domain.style}/${tool.type} did not retain all edited anchors`);
        chart.removeDrawing(drawing.id);
        if (!chart.undoDrawing() || !chart.getDrawings().some((item: { id: string }) => item.id === drawing.id)) throw new Error(`${domain.style}/${tool.type} undo did not restore the drawing`);
        undoRestored += 1;
        if (!chart.redoDrawing() || chart.getDrawings().some((item: { id: string }) => item.id === drawing.id)) throw new Error(`${domain.style}/${tool.type} redo did not remove the drawing`);
        redoRemoved += 1;
        chart.addDrawing(tool.type, { ...drawingOptions, points: moved });
      }
      const beforeStyleRoundTrip = new Map(chart.getDrawings().map((drawing: { id: string; points: unknown }) => [drawing.id, JSON.stringify(drawing.points)]));
      presentation.setStyle("candlestick");
      if (domain.style !== "candlestick") presentation.setStyle(domain.style, domain.settings as never);
      const afterStyleRoundTrip = chart.getDrawings();
      const roundTripPreserved = [...beforeStyleRoundTrip].every(([id, anchors]) => afterStyleRoundTrip.some((item: { id: string; points: unknown }) => item.id === id && JSON.stringify(item.points) === anchors));
      if (!roundTripPreserved) throw new Error(`${domain.style} style round trip changed drawing ownership or anchors`);
      presentation.dispose();
      chart.destroy();
      const disposed = host.childElementCount === 0;
      host.remove();
      metrics.push({ domain: domain.style, created, edited, selected, hiddenAndRestored, undoRestored, redoRemoved, roundTripPreserved: roundTripPreserved ? afterStyleRoundTrip.length : -1, disposed });
    }
    return { canonicalCount: canonicalTools.length, combinations: metrics.length * canonicalTools.length, metrics };
  });
  expect(result.canonicalCount).toBe(96);
  expect(result.combinations).toBe(672);
  for (const metric of result.metrics) {
    expect(metric.created).toBe(96);
    expect(metric.edited).toBe(96);
    expect(metric.selected).toBe(96);
    expect(metric.hiddenAndRestored).toBe(96);
    expect(metric.undoRestored).toBe(96);
    expect(metric.redoRemoved).toBe(96);
    expect(metric.roundTripPreserved).toBe(96);
    expect(metric.disposed).toBe(true);
  }
});

test("synthetic drawing pointer hits select and edit source anchors across financial domains", async ({ page }) => {
  await page.goto("/examples/vanilla/index.html");
  await page.evaluate(async () => {
    const { createChart } = await import("../../dist/src/index.js");
    const { ExperimentalChartPresentation } = await import("../../dist/src/experimental/chart-presentation.js");
    const source = Array.from({ length: 180 }, (_value, index) => {
      const close = 101 + Math.sin(index / 4) * 7 + Math.cos(index / 15) * 2 + index * 0.02;
      const open = close - Math.cos(index / 3) * 0.8;
      return { time: Date.UTC(2026, 0, 1) + index * 60_000, open, high: Math.max(open, close) + 1, low: Math.min(open, close) - 1, close, volume: 300 + index * 5 };
    });
    const host = document.createElement("div");
    host.style.cssText = "position:fixed;left:40px;top:40px;width:720px;height:420px;z-index:1000";
    document.body.append(host);
    const chart = createChart(host, { autoSize: false, width: 720, height: 420 });
    chart.setData(source);
    const presentation: any = new ExperimentalChartPresentation(chart, host, source, { style: "renko", financialSettings: { kind: "renko", brickSize: 1.5, reversalBricks: 2, showDeveloping: true } });
    (window as any).__task154DrawingPointer = { chart, presentation, source, host };
  });

  const cases = [
    { style: "renko", settings: { kind: "renko", brickSize: 1.5, reversalBricks: 2, showDeveloping: true }, type: "trend-line" },
    { style: "kagi", settings: { kind: "kagi", reversal: 1.5, reversalMode: "absolute", source: "high-low" }, type: "parallel-channel" },
    { style: "line-break", settings: { kind: "line-break", lineCount: 3 }, type: "triangle" },
    { style: "point-and-figure", settings: { kind: "point-and-figure", boxSize: 1, reversalBoxes: 3, source: "high-low" }, type: "fibonacci-retracement" },
    { style: "range-bars", settings: { kind: "range-bars", range: 2.5, showDeveloping: true }, type: "freehand" },
    { style: "equivolume", settings: undefined, type: "text" },
  ] as const;
  for (const item of cases) {
    const target = await page.evaluate(async ({ style, settings, type }) => {
      const state = (window as any).__task154DrawingPointer;
      const { chart, presentation, source } = state;
      presentation.setStyle(style, settings as never);
      const tool = chart.getDrawingTool(type);
      const firstIndex = 42;
      const points = Array.from({ length: tool.minPoints }, (_value: unknown, index: number) => {
        const candle = source[firstIndex + index * 9];
        return { time: candle.time, price: candle.close + index * 0.45 };
      });
      const drawing = chart.addDrawing(type, { points, text: "Pointer lifecycle", inputs: tool.settings?.defaults ?? {}, ...(tool.settings?.defaultStyle === undefined ? {} : { style: tool.settings.defaultStyle }) });
      chart.selectDrawing(null);
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      const surface = presentation.synthetic;
      const plot = surface.plotBounds();
      const view = surface.getViewState();
      const sourceIndex = source.findIndex((candle: { time: number }) => candle.time === points[0]!.time);
      const mapped = surface.domain.sourceToDisplayRange(sourceIndex);
      if (mapped === null) throw new Error(`${style}/${type} has no display mapping for its test anchor`);
      const localX = surface.domain.displayToScreen(mapped.to, { left: view.left, pixelsPerUnit: view.pixelsPerUnit, screenLeft: plot.left });
      const localY = plot.bottom - (points[0]!.price - surface.priceMin) / (surface.priceMax - surface.priceMin) * plot.height;
      const rect = surface.canvas.getBoundingClientRect();
      return { id: drawing.id, x: rect.left + localX, y: rect.top + localY, before: drawing.getSnapshot().points, hit: surface.hitDrawing(localX, localY) };
    }, item as any);
    expect(target.hit?.id, `${item.style}/${item.type} must hit the projected drawing anchor`).toBe(target.id);
    await page.mouse.click(target.x, target.y);
    expect(await page.evaluate(() => (window as any).__task154DrawingPointer.chart.getSelectedDrawingId())).toBe(target.id);
    await page.mouse.move(target.x, target.y);
    await page.mouse.down();
    await page.mouse.move(target.x + 24, target.y + 14, { steps: 3 });
    await page.mouse.up();
    const after = await page.evaluate((id) => (window as any).__task154DrawingPointer.chart.getDrawings().find((drawing: { id: string }) => drawing.id === id)?.points, target.id);
    expect(after, `${item.style}/${item.type} source anchors remain present after pointer edit`).toHaveLength(target.before.length);
    expect(after).not.toEqual(target.before);
    await page.evaluate((id) => (window as any).__task154DrawingPointer.chart.removeDrawing(id), target.id);
  }
  const disposed = await page.evaluate(() => {
    const { chart, presentation, host } = (window as any).__task154DrawingPointer;
    presentation.dispose();
    chart.destroy();
    const result = host.childElementCount === 0;
    host.remove();
    delete (window as any).__task154DrawingPointer;
    return result;
  });
  expect(disposed).toBe(true);
});
