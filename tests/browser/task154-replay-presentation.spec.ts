import { expect, test } from "@playwright/test";

test("presentation replay uses source-bar positions for synthetic and variable-width domains", async ({ page }) => {
  await page.goto("/examples/vanilla/index.html");
  const result = await page.evaluate(async () => {
    const { createChart } = await import("../../dist/src/index.js");
    const { ExperimentalChartPresentation } = await import("../../dist/src/experimental/chart-presentation.js");
    const host = document.createElement("div");
    host.style.width = "720px";
    host.style.height = "420px";
    document.body.appendChild(host);
    const chart = createChart(host, { autoSize: false, width: 720, height: 420 });
    const data = [
      { time: 1_700_000_000_000, open: 100, high: 100.5, low: 99.5, close: 100, volume: 100 },
      { time: 1_700_000_060_000, open: 100, high: 104.2, low: 99.8, close: 104, volume: 200 },
      { time: 1_700_000_120_000, open: 104, high: 104.4, low: 99.2, close: 99.5, volume: 300 },
      { time: 1_700_000_180_000, open: 99.5, high: 103.8, low: 99.2, close: 103.5, volume: 400 },
      { time: 1_700_000_240_000, open: 103.5, high: 103.8, low: 98.7, close: 99, volume: 500 },
      { time: 1_700_000_300_000, open: 99, high: 102.5, low: 98.7, close: 102, volume: 600 },
    ];
    chart.setData(data);
    const presentation = new ExperimentalChartPresentation(chart, host, data, {
      style: "renko",
      financialSettings: { kind: "renko", brickSize: 1, reversalBricks: 2, showDeveloping: true },
    });
    const replay = presentation.createReplay({ startAt: data[1]!.time });
    replay.start();
    const read = () => {
      const canvas = host.querySelector<HTMLCanvasElement>("canvas[data-openkline-synthetic='true']")!;
      return {
        cursor: replay.getStatus().currentIndex,
        visibleSourceBars: chart.getData().length,
        syntheticSourceCount: Number(canvas.dataset.sourceCount),
        displayElements: Number(canvas.dataset.elementCount),
      };
    };
    const renkoStart = read();
    replay.stepForward();
    const renkoNext = read();
    presentation.setStyle("equivolume");
    const equivolumeDuringReplay = read();
    replay.seekToBar(4);
    const equivolumeSeek = read();
    replay.exit();
    const afterExit = read();
    replay.dispose();
    presentation.dispose();
    const syntheticSurfaceRemoved = host.querySelector("canvas[data-openkline-synthetic='true']") === null;
    chart.destroy();
    const hostClean = host.childElementCount === 0;
    host.remove();
    return { renkoStart, renkoNext, equivolumeDuringReplay, equivolumeSeek, afterExit, syntheticSurfaceRemoved, hostClean };
  });

  expect(result.renkoStart).toMatchObject({ cursor: 1, visibleSourceBars: 2, syntheticSourceCount: 2 });
  expect(result.renkoStart.displayElements).toBeGreaterThan(result.renkoStart.syntheticSourceCount);
  expect(result.renkoNext).toMatchObject({ cursor: 2, visibleSourceBars: 3, syntheticSourceCount: 3 });
  expect(result.equivolumeDuringReplay).toMatchObject({ cursor: 2, visibleSourceBars: 3, syntheticSourceCount: 3, displayElements: 3 });
  expect(result.equivolumeSeek).toMatchObject({ cursor: 4, visibleSourceBars: 5, syntheticSourceCount: 5, displayElements: 5 });
  expect(result.afterExit).toMatchObject({ cursor: 4, visibleSourceBars: 6, syntheticSourceCount: 6, displayElements: 6 });
  expect(result.syntheticSurfaceRemoved).toBe(true);
  expect(result.hostClean).toBe(true);
});

test("each synthetic transformation advances and rewinds by source bars, not display elements", async ({ page }) => {
  await page.goto("/examples/vanilla/index.html");
  const results = await page.evaluate(async () => {
    const { createChart } = await import("../../dist/src/index.js");
    const { ExperimentalChartPresentation } = await import("../../dist/src/experimental/chart-presentation.js");
    const source = Array.from({ length: 12 }, (_, index) => {
      const closes = [100, 104, 99.5, 103.5, 99, 102, 106, 101, 98, 103, 107, 104];
      const close = closes[index]!;
      const previous = closes[Math.max(0, index - 1)]!;
      return { time: 1_700_000_000_000 + index * 60_000, open: previous, high: Math.max(previous, close) + 1, low: Math.min(previous, close) - 1, close, volume: 100 + index * 30 };
    });
    const settings = [
      { kind: "renko", brickSize: 1, reversalBricks: 2, showDeveloping: true },
      { kind: "kagi", reversal: 1.5, reversalMode: "absolute", source: "high-low" },
      { kind: "line-break", lineCount: 3 },
      { kind: "point-and-figure", boxSize: 1, reversalBoxes: 3, source: "high-low" },
      { kind: "range-bars", range: 2, showDeveloping: true },
    ] as const;
    const output: Array<{ style: string; forwardCounts: number[]; rewindCount: number; fullCount: number; displayCount: number }> = [];
    for (const configuration of settings) {
      const host = document.createElement("div");
      host.style.cssText = "width: 500px; height: 300px";
      document.body.append(host);
      const chart = createChart(host, { autoSize: false, width: 500, height: 300 });
      chart.setData(source);
      const presentation = new ExperimentalChartPresentation(chart, host, source, {
        style: configuration.kind,
        financialSettings: configuration,
      });
      const replay = presentation.createReplay({ startAt: source[2]!.time });
      replay.start();
      const canvas = host.querySelector<HTMLCanvasElement>("canvas[data-openkline-synthetic='true']")!;
      const forwardCounts = [Number(canvas.dataset.sourceCount)];
      replay.stepForward(); forwardCounts.push(Number(canvas.dataset.sourceCount));
      replay.stepForward(); forwardCounts.push(Number(canvas.dataset.sourceCount));
      replay.stepBackward();
      const rewindCount = Number(canvas.dataset.sourceCount);
      replay.exit();
      const fullCount = Number(canvas.dataset.sourceCount);
      const displayCount = Number(canvas.dataset.elementCount);
      replay.dispose(); presentation.dispose(); chart.destroy(); host.remove();
      output.push({ style: configuration.kind, forwardCounts, rewindCount, fullCount, displayCount });
    }
    return output;
  });
  expect(results.map((result) => result.style)).toEqual(["renko", "kagi", "line-break", "point-and-figure", "range-bars"]);
  for (const result of results) {
    expect(result.forwardCounts).toEqual([3, 4, 5]);
    expect(result.rewindCount).toBe(4);
    expect(result.fullCount).toBe(12);
    expect(result.displayCount).toBeGreaterThanOrEqual(0);
  }
});

test("switching synthetic styles during replay reconstructs only the visible source prefix", async ({ page }) => {
  await page.goto("/examples/vanilla/index.html");
  const results = await page.evaluate(async () => {
    const { createChart } = await import("../../dist/src/index.js");
    const { ExperimentalChartPresentation } = await import("../../dist/src/experimental/chart-presentation.js");
    const { transformFinancialData } = await import("../../dist/src/experimental/financial-transformations.js");
    const closes = [100, 104, 99.5, 103.5, 99, 102, 106, 101, 98, 103, 107, 104];
    const source = closes.map((close, index) => {
      const previous = closes[Math.max(0, index - 1)]!;
      return { time: 1_700_000_000_000 + index * 60_000, open: previous, high: Math.max(previous, close) + 1, low: Math.min(previous, close) - 1, close, volume: 100 + index * 30 };
    });
    const settings = [
      { kind: "renko", brickSize: 1, reversalBricks: 2, showDeveloping: true },
      { kind: "kagi", reversal: 1.5, reversalMode: "absolute", source: "high-low" },
      { kind: "line-break", lineCount: 3 },
      { kind: "point-and-figure", boxSize: 1, reversalBoxes: 3, source: "high-low" },
      { kind: "range-bars", range: 2, showDeveloping: true },
    ] as const;
    const host = document.createElement("div");
    host.style.cssText = "width: 500px; height: 300px";
    document.body.append(host);
    const chart = createChart(host, { autoSize: false, width: 500, height: 300 });
    chart.setData(source);
    const presentation = new ExperimentalChartPresentation(chart, host, source, {
      style: "renko",
      financialSettings: settings[0],
    });
    const replay = presentation.createReplay({ startAt: source[2]!.time });
    replay.start();
    replay.stepForward();
    const observed: Array<{ style: string; sourceCount: number; actual: unknown; expected: unknown }> = [];
    for (const configuration of settings) {
      presentation.setStyle(configuration.kind, configuration as any);
      const result = (presentation as any).engine.getResult();
      const expected = transformFinancialData(source.slice(0, 4), configuration as any);
      observed.push({
        style: configuration.kind,
        sourceCount: Number(host.querySelector<HTMLCanvasElement>("canvas[data-openkline-synthetic='true']")?.dataset.sourceCount),
        actual: JSON.stringify({ sourceCount: result.sourceCount, elements: result.elements }),
        expected: JSON.stringify({ sourceCount: expected.sourceCount, elements: expected.elements }),
      });
    }
    replay.exit(); replay.dispose(); presentation.dispose(); chart.destroy(); host.remove();
    return observed;
  });
  expect(results.map((result) => result.style)).toEqual(["renko", "kagi", "line-break", "point-and-figure", "range-bars"]);
  for (const result of results) {
    expect(result.sourceCount, result.style).toBe(4);
    expect(result.actual, result.style).toBe(result.expected);
  }
});

test("disposing a presentation exits replay and restores the chart-owned workspace", async ({ page }) => {
  await page.goto("/examples/vanilla/index.html");
  const result = await page.evaluate(async () => {
    const { createChart } = await import("../../dist/src/index.js");
    const { ExperimentalChartPresentation } = await import("../../dist/src/experimental/chart-presentation.js");
    const host = document.createElement("div");
    host.style.width = "640px";
    host.style.height = "360px";
    document.body.appendChild(host);
    const chart = createChart(host, { autoSize: false, width: 640, height: 360 });
    const data = Array.from({ length: 10 }, (_, index) => ({ time: 1_700_000_000_000 + index * 60_000, open: 100 + index, high: 102 + index, low: 99 + index, close: 101 + index }));
    chart.setData(data);
    const presentation = new ExperimentalChartPresentation(chart, host, data, { style: "kagi", financialSettings: { kind: "kagi", reversal: 1, reversalMode: "absolute" } });
    const replay = presentation.createReplay({ startAt: data[3]!.time });
    replay.start();
    const during = chart.getData().length;
    presentation.dispose();
    const after = chart.getData().length;
    const syntheticSurfaceRemoved = host.querySelector("canvas[data-openkline-synthetic='true']") === null;
    replay.dispose();
    chart.destroy();
    const emptyHost = host.childElementCount === 0;
    host.remove();
    return { during, after, syntheticSurfaceRemoved, emptyHost };
  });
  expect(result).toEqual({ during: 4, after: 10, syntheticSurfaceRemoved: true, emptyHost: true });
});
