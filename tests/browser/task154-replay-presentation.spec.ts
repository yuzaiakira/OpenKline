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

test("replay rejects presentation source mutations before equal-length data can stale the derived prefix", async ({ page }) => {
  await page.goto("/examples/vanilla/index.html");
  const result = await page.evaluate(async () => {
    const { createChart } = await import("../../dist/src/index.js");
    const { ExperimentalChartPresentation } = await import("../../dist/src/experimental/chart-presentation.js");
    const { transformFinancialData } = await import("../../dist/src/experimental/financial-transformations.js");
    const host = document.createElement("div");
    host.style.cssText = "width: 520px; height: 320px";
    document.body.append(host);
    const source = Array.from({ length: 8 }, (_, index) => {
      const close = 100 + (index % 2 === 0 ? index : -index * 0.6);
      return { time: 1_700_000_000_000 + index * 60_000, open: close - 0.25, high: close + 0.8, low: close - 0.9, close, volume: 100 + index };
    });
    const replacement = source.map((candle, index) => index === 2 ? { ...candle, close: candle.close + 40, high: candle.high + 40 } : { ...candle });
    const settings = { kind: "renko", brickSize: 1, reversalBricks: 2, showDeveloping: true } as const;
    const chart = createChart(host, { autoSize: false, width: 520, height: 320 });
    chart.setData(source);
    const presentation = new ExperimentalChartPresentation(chart, host, source, { style: "renko", financialSettings: settings });
    const replay = presentation.createReplay({ startAt: source[3]!.time });
    replay.start();
    const comparable = (value: any) => JSON.stringify({ sourceCount: value.sourceCount, elements: value.elements });
    const expectedPrefix = comparable(transformFinancialData(source.slice(0, 4), settings));
    const before = comparable((presentation as any).engine.getResult());
    const latestReplacement = { ...source.at(-1)!, close: 999, high: 1000 };
    const historicalCorrection = { ...source[1]!, close: 800, high: 801 };
    const cursorCorrection = { ...source[3]!, close: 700, high: 701 };
    const futureCorrection = { ...source[5]!, close: 600, high: 601 };
    const checks: Array<{ name: string; rejected: boolean }> = [];
    const attempt = (name: string, operation: () => void) => {
      let rejected = false;
      try { operation(); } catch { rejected = true; }
      checks.push({ name, rejected });
    };
    attempt("presentation.setData", () => presentation.setData(replacement));
    attempt("presentation.adoptData", () => presentation.adoptData(replacement));
    attempt("presentation.update", () => presentation.update(latestReplacement));
    attempt("presentation.adoptUpdate", () => presentation.adoptUpdate(latestReplacement));
    attempt("presentation.correct", () => presentation.update(historicalCorrection));
    attempt("presentation.correct-at-cursor", () => presentation.update(cursorCorrection));
    attempt("presentation.correct-after-cursor", () => presentation.update(futureCorrection));
    attempt("presentation.insert", () => presentation.insert(1, { ...source[0]!, time: source[0]!.time + 30_000 }));
    attempt("presentation.rebind", () => presentation.rebind(source));
    attempt("chart.setData", () => chart.setData(replacement));
    attempt("chart.update", () => chart.update(latestReplacement));
    const afterRejectedMutations = comparable((presentation as any).engine.getResult());
    const sourceSnapshotUnchanged = JSON.stringify(presentation.getSourceSnapshot()) === JSON.stringify(source);
    replay.exit();
    chart.setData(replacement); // Same count, new source revision after replay has ended.
    presentation.adoptData(chart.getData());
    const postReplaySource = presentation.getSourceSnapshot();
    const postReplayResult = comparable((presentation as any).engine.getResult());
    replay.dispose();
    const secondReplay = presentation.createReplay({ startAt: replacement[2]!.time });
    secondReplay.start();
    const revisedPrefixResult = comparable((presentation as any).engine.getResult());
    const revisedPrefixExpected = comparable(transformFinancialData(replacement.slice(0, 3), settings));
    secondReplay.exit();
    secondReplay.dispose();
    presentation.dispose();
    chart.destroy();
    host.remove();
    return {
      checks,
      before,
      afterRejectedMutations,
      expectedPrefix,
      sourceSnapshotUnchanged,
      postReplaySourceMatches: JSON.stringify(postReplaySource) === JSON.stringify(replacement),
      postReplayResultMatches: postReplayResult === comparable(transformFinancialData(replacement, settings)),
      revisedPrefixMatches: revisedPrefixResult === revisedPrefixExpected,
    };
  });

  expect(result.checks.map((check) => check.name)).toEqual([
    "presentation.setData", "presentation.adoptData", "presentation.update", "presentation.adoptUpdate",
    "presentation.correct", "presentation.correct-at-cursor", "presentation.correct-after-cursor",
    "presentation.insert", "presentation.rebind", "chart.setData", "chart.update",
  ]);
  expect(result.checks.every((check) => check.rejected)).toBe(true);
  expect(result.before).toBe(result.expectedPrefix);
  expect(result.afterRejectedMutations).toBe(result.before);
  expect(result.sourceSnapshotUnchanged).toBe(true);
  expect(result.postReplaySourceMatches).toBe(true);
  expect(result.postReplayResultMatches).toBe(true);
  expect(result.revisedPrefixMatches).toBe(true);
});

test("renderer-owned style series changes do not invalidate the authoritative replay source", async ({ page }) => {
  await page.goto("/examples/vanilla/index.html");
  const result = await page.evaluate(async () => {
    const { createChart } = await import("../../dist/src/index.js");
    const { ExperimentalChartPresentation } = await import("../../dist/src/experimental/chart-presentation.js");
    const host = document.createElement("div");
    host.style.cssText = "width: 520px; height: 320px";
    document.body.append(host);
    const source = Array.from({ length: 10 }, (_, index) => ({ time: 1_700_000_000_000 + index * 60_000, open: 100 + index, high: 102 + index, low: 99 + index, close: 101 + index }));
    const chart = createChart(host, { autoSize: false, width: 520, height: 320 });
    chart.setData(source);
    const presentation = new ExperimentalChartPresentation(chart, host, source, { style: "renko", financialSettings: { kind: "renko", brickSize: 1, reversalBricks: 2, showDeveloping: true } });
    const replay = presentation.createReplay({ startAt: source[3]!.time });
    replay.start();
    presentation.setStyle("line");
    replay.stepForward();
    const status = replay.getStatus();
    const sourceMatches = JSON.stringify(presentation.getSourceSnapshot()) === JSON.stringify(source);
    replay.exit();
    replay.dispose();
    presentation.dispose();
    chart.destroy();
    host.remove();
    return { state: status.state, index: status.currentIndex, sourceMatches };
  });
  expect(result).toEqual({ state: "paused", index: 4, sourceMatches: true });
});

test("presentation-owned source updates are adopted exactly once by the shared chart engine", async ({ page }) => {
  await page.goto("/examples/vanilla/index.html");
  const result = await page.evaluate(async () => {
    const { createChart } = await import("../../dist/src/index.js");
    const { ExperimentalChartPresentation } = await import("../../dist/src/experimental/chart-presentation.js");
    const { transformFinancialData } = await import("../../dist/src/experimental/financial-transformations.js");
    const host = document.createElement("div");
    host.style.cssText = "width: 520px; height: 320px";
    document.body.append(host);
    const source = Array.from({ length: 5 }, (_, index) => {
      const close = 104 + Math.sin(index / 2) * 2;
      return { time: 1_700_050_000_000 + index * 60_000, open: close - 0.3, high: close + 0.8, low: close - 0.9, close, volume: 200 + index };
    });
    const settings = { kind: "renko", brickSize: 0.5, reversalBricks: 2, showDeveloping: true } as const;
    const chart = createChart(host, { autoSize: false, width: 520, height: 320 });
    chart.setData(source);
    const presentation = new ExperimentalChartPresentation(chart, host, source, { style: "renko", financialSettings: settings });
    const appended = { ...source.at(-1)!, time: source.at(-1)!.time + 60_000, close: source.at(-1)!.close + 1.1, high: source.at(-1)!.high + 1.1 };
    presentation.update(appended);
    const replacement = { ...appended, close: appended.close - 0.7, low: appended.low - 0.7 };
    presentation.update(replacement);
    const expectedSource = [...source, replacement];
    const actualResult = (presentation as any).engine.getResult();
    const expectedResult = transformFinancialData(expectedSource, settings);
    const match = JSON.stringify({ sourceCount: actualResult.sourceCount, elements: actualResult.elements }) === JSON.stringify({ sourceCount: expectedResult.sourceCount, elements: expectedResult.elements });
    const chartMatches = JSON.stringify(chart.getData()) === JSON.stringify(expectedSource);
    const presentationMatches = JSON.stringify(presentation.getSourceSnapshot()) === JSON.stringify(expectedSource);
    presentation.dispose(); chart.destroy(); host.remove();
    return { match, chartMatches, presentationMatches };
  });
  expect(result).toEqual({ match: true, chartMatches: true, presentationMatches: true });
});

test("short forward replay seeks match fresh source-prefix indicator reconstruction", async ({ page }) => {
  await page.goto("/examples/vanilla/index.html");
  const result = await page.evaluate(async () => {
    const { createChart } = await import("../../dist/src/index.js");
    const { readChartIndicatorOutputs } = await import("../../dist/src/internal/chart-indicator-output-access.js");
    const makeHost = (): HTMLElement => { const host = document.createElement("div"); host.style.cssText = "width: 560px; height: 340px"; document.body.append(host); return host; };
    const source = Array.from({ length: 64 }, (_, index) => {
      const close = 100 + index * 0.18 + Math.sin(index / 2.7) * 3;
      return { time: 1_700_080_000_000 + index * 60_000, open: close - Math.sin(index) * 0.4, high: close + 0.9, low: close - 0.8, close, volume: 500 + index * 7 };
    });
    const host = makeHost();
    const chart = createChart(host, { autoSize: false, width: 560, height: 340, timeZone: "UTC" });
    chart.setData(source);
    chart.addIndicator("EMA", { id: "seek-ema", parameters: { period: 7 }, pane: "main" });
    chart.addIndicator("RSI", { id: "seek-rsi", parameters: { period: 9 }, pane: "new" });
    chart.addIndicator("MACD", { id: "seek-macd", parameters: { fastPeriod: 5, slowPeriod: 12, signalPeriod: 4 }, pane: "new" });
    chart.addIndicator("BOLLINGER_BANDS", { id: "seek-bands", parameters: { period: 11, standardDeviations: 2 }, pane: "main" });
    const replay = chart.createReplay({ source, startAt: source[10]!.time });
    replay.start();
    replay.seekToBar(20); // Multi-bar incremental seek.
    replay.seekToBar(25); // Another short forward incremental seek.
    const actual = readChartIndicatorOutputs(chart).map((output) => ({ id: output.id, outputId: output.outputId, kind: output.kind, paneId: output.paneId, points: output.points }));
    const referenceHost = makeHost();
    const reference = createChart(referenceHost, { autoSize: false, width: 560, height: 340, timeZone: "UTC" });
    reference.setData(source.slice(0, 26));
    reference.addIndicator("EMA", { id: "seek-ema", parameters: { period: 7 }, pane: "main" });
    reference.addIndicator("RSI", { id: "seek-rsi", parameters: { period: 9 }, pane: "new" });
    reference.addIndicator("MACD", { id: "seek-macd", parameters: { fastPeriod: 5, slowPeriod: 12, signalPeriod: 4 }, pane: "new" });
    reference.addIndicator("BOLLINGER_BANDS", { id: "seek-bands", parameters: { period: 11, standardDeviations: 2 }, pane: "main" });
    const expected = readChartIndicatorOutputs(reference).map((output) => ({ id: output.id, outputId: output.outputId, kind: output.kind, paneId: output.paneId, points: output.points }));
    let maximumAbsoluteError = 0;
    const match = actual.length === expected.length && actual.every((output, outputIndex) => {
      const target = expected[outputIndex];
      if (target === undefined || output.id !== target.id || output.outputId !== target.outputId || output.kind !== target.kind || output.paneId !== target.paneId || output.points.length !== target.points.length) return false;
      return output.points.every((point, pointIndex) => {
        const targetPoint = target.points[pointIndex];
        if (targetPoint === undefined || point.time !== targetPoint.time) return false;
        if (point.value === null || targetPoint.value === null) return point.value === targetPoint.value;
        const error = Math.abs(point.value - targetPoint.value);
        maximumAbsoluteError = Math.max(maximumAbsoluteError, error);
        return error <= 1e-10 * Math.max(1, Math.abs(targetPoint.value));
      });
    });
    replay.exit(); replay.dispose(); chart.destroy(); reference.destroy(); host.remove(); referenceHost.remove();
    return { match, maximumAbsoluteError };
  });
  expect(result.match).toBe(true);
  expect(result.maximumAbsoluteError).toBeLessThan(1e-10);
});

test("Chart-owned live revisions rebind the presentation after replay reconnect without a full-copy update path", async ({ page }) => {
  await page.goto("/examples/vanilla/index.html");
  const result = await page.evaluate(async () => {
    const { createChart } = await import("../../dist/src/index.js");
    const { ExperimentalChartPresentation } = await import("../../dist/src/experimental/chart-presentation.js");
    const { transformFinancialData } = await import("../../dist/src/experimental/financial-transformations.js");
    const source = Array.from({ length: 10 }, (_, index) => {
      const close = 80 + index * 0.7 + Math.sin(index) * 1.2;
      return { time: 1_700_100_000_000 + index * 60_000, open: close - 0.3, high: close + 1, low: close - 1, close, volume: 500 + index };
    });
    const corrected = source.map((candle, index) => index === 4 ? { ...candle, close: candle.close + 22, high: candle.high + 22 } : { ...candle });
    const settings = { kind: "renko", brickSize: 1, reversalBricks: 2, showDeveloping: true } as const;
    const host = document.createElement("div");
    host.style.cssText = "width: 520px; height: 320px";
    document.body.append(host);
    const chart = createChart(host, { autoSize: false, width: 520, height: 320 });
    let barsRequestCount = 0;
    let subscribeCount = 0;
    let unsubscribeCount = 0;
    const realtime: { callback?: (candle: (typeof source)[number]) => void } = {};
    const secondBars: { resolve?: (bars: readonly (typeof source)[number][]) => void } = {};
    const secondRequestSignal: { resolve?: () => void } = {};
    const secondRequestStarted = new Promise<void>((resolve) => { secondRequestSignal.resolve = resolve; });
    const datafeed = {
      resolveSymbol: async (symbol: string) => ({ symbol, timezone: "UTC", pricePrecision: 2 }),
      getBars: async () => {
        barsRequestCount += 1;
        if (barsRequestCount === 1) return source;
        secondRequestSignal.resolve?.();
        return await new Promise<readonly (typeof source)[number][]>((resolve) => { secondBars.resolve = resolve; });
      },
      subscribeBars: (args: { onBar: (candle: typeof source[number]) => void }) => {
        subscribeCount += 1;
        realtime.callback = args.onBar;
        return () => { unsubscribeCount += 1; };
      },
    };
    await chart.setDatafeed(datafeed as any, { symbol: "DEMO", timeframe: "1m", from: source[0]!.time, to: source.at(-1)!.time });
    const presentation = new ExperimentalChartPresentation(chart, host, chart.getData(), { style: "renko", financialSettings: settings });
    const replay = presentation.createReplay({ startAt: source[3]!.time });
    replay.start();
    const staleRealtime = { ...source.at(-1)!, close: 777, high: 778 };
    realtime.callback?.(staleRealtime);
    replay.pause();
    const replayPrefix = chart.getData();
    const replayPresentationSource = presentation.getSourceSnapshot();
    const setDataEvent = new Promise<void>((resolve) => {
      const unsubscribe = chart.subscribe("dataUpdated", (event) => {
        if (event.kind === "set" && chart.getData().at(-1)?.close === corrected.at(-1)?.close) {
          unsubscribe();
          resolve();
        }
      });
      replay.exit();
    });
    await secondRequestStarted;
    secondBars.resolve?.(corrected);
    await setDataEvent;
    const restoredChart = chart.getData();
    const restoredPresentation = presentation.getSourceSnapshot();
    const resultMatchesReference = JSON.stringify((presentation as any).engine.getResult().elements) === JSON.stringify(transformFinancialData(corrected, settings).elements);
    replay.dispose();
    presentation.dispose();
    chart.destroy();
    host.remove();
    return {
      replayPrefixCount: replayPrefix.length,
      replayPresentationCount: replayPresentationSource.length,
      restoredChartCount: restoredChart.length,
      restoredPresentationCount: restoredPresentation.length,
      restoredPresentationMatches: JSON.stringify(restoredPresentation) === JSON.stringify(corrected),
      resultMatchesReference,
      barsRequestCount,
      subscribeCount,
      unsubscribeCount,
    };
  });
  expect(result).toMatchObject({
    replayPrefixCount: 4,
    replayPresentationCount: 10,
    restoredChartCount: 10,
    restoredPresentationCount: 10,
    restoredPresentationMatches: true,
    resultMatchesReference: true,
    barsRequestCount: 2,
    subscribeCount: 2,
    unsubscribeCount: 2,
  });
});

test("identical replay prefixes produce identical chart, indicator, scale, crosshair, and synthetic results despite different futures", async ({ page }) => {
  await page.goto("/examples/vanilla/index.html");
  const matrix = await page.evaluate(async () => {
    const { createChart } = await import("../../dist/src/index.js");
    const { ExperimentalChartPresentation } = await import("../../dist/src/experimental/chart-presentation.js");
    const { readChartIndicatorOutputs } = await import("../../dist/src/internal/chart-indicator-output-access.js");
    const sourceA = Array.from({ length: 36 }, (_, index) => {
      const close = 110 + index * 0.24 + Math.sin(index / 2.8) * 2.2;
      const open = close - Math.cos(index / 3.2) * 0.65;
      return { time: 1_700_200_000_000 + index * 60_000, open, high: Math.max(open, close) + 1, low: Math.min(open, close) - 0.9, close, volume: 300 + index * 11 };
    });
    const sourceB = sourceA.map((candle, index) => {
      if (index < 26) return { ...candle };
      const open = 500 + index * 2;
      const close = index % 2 === 0 ? 50 : 1_200;
      return {
        time: candle.time,
        open,
        high: Math.max(open, close) + 60 + index,
        low: Math.min(open, close) - 40 - index,
        close,
        volume: 900_000 + index * 13,
      };
    });
    const configurations = [
      { style: "candlestick" },
      { style: "renko", settings: { kind: "renko", brickSize: 1, reversalBricks: 2, showDeveloping: true } },
      { style: "renko", settings: { kind: "renko", brickSize: "atr", atrPeriod: 5, reversalBricks: 2, showDeveloping: true } },
      { style: "kagi", settings: { kind: "kagi", reversal: 1.2, reversalMode: "absolute", source: "high-low" } },
      { style: "line-break", settings: { kind: "line-break", lineCount: 3, showDeveloping: true } },
      { style: "point-and-figure", settings: { kind: "point-and-figure", boxSize: 0.5, reversalBoxes: 3, source: "high-low" } },
      { style: "range-bars", settings: { kind: "range-bars", range: 1.25, showDeveloping: true } },
      { style: "equivolume" },
    ] as const;
    const targets = [2, 8, 15, 20, 25];
    const rows: Array<{ style: string; settings: string; index: number; left: string; right: string }> = [];
    for (const configuration of configurations) {
      const histories: Array<{ chart: any; presentation: any; replay: any; host: HTMLElement }> = [];
      for (const candles of [sourceA, sourceB]) {
        const host = document.createElement("div");
        host.style.cssText = "width: 620px; height: 360px";
        document.body.append(host);
        const chart = createChart(host, { autoSize: false, width: 620, height: 360, timeZone: "UTC" });
        chart.setData(candles);
        chart.addIndicator("EMA", { id: "causal-ema", parameters: { period: 5 }, pane: "main" });
        chart.addIndicator("MACD", { id: "causal-macd", parameters: { fastPeriod: 3, slowPeriod: 8, signalPeriod: 4 }, pane: "new" });
        const presentation = new ExperimentalChartPresentation(chart, host, candles, {
          style: configuration.style as any,
          ...(!("settings" in configuration) ? {} : { financialSettings: configuration.settings as any }),
        });
        const replay = presentation.createReplay({ startAt: candles[0]!.time });
        replay.start();
        histories.push({ chart, presentation, replay, host });
      }
      for (const index of targets) {
        const snapshots = histories.map(({ chart, presentation, replay }) => {
          replay.seekToBar(index);
          const current = chart.getData();
          let crosshair: unknown = null;
          const unsubscribe = chart.subscribe("crosshairMove", (event: unknown) => { crosshair = event; });
          chart.setCrosshairAtTime(current.at(-1)?.time ?? null, current.at(-1)?.close ?? null);
          unsubscribe();
          const indicators = readChartIndicatorOutputs(chart).map((output: any) => ({
            id: output.id,
            outputId: output.outputId,
            kind: output.kind,
            paneId: output.paneId,
            points: output.points.map((point: any) => [point.time, point.value]),
          }));
          const financial = (presentation as any).engine?.getResult();
          const canvas = presentation.synthetic?.canvas as HTMLCanvasElement | undefined;
          const tooltip = presentation.synthetic?.tooltip?.textContent ?? "";
          return JSON.stringify({
            current,
            lastPrice: current.at(-1)?.close ?? null,
            visibleRange: chart.getVisibleTimeRange(),
            scale: chart.getPriceScaleState(),
            indicators,
            financial: financial === undefined ? null : { sourceCount: financial.sourceCount, elements: financial.elements },
            displaySourceCount: canvas?.dataset.sourceCount ?? null,
            displayElementCount: canvas?.dataset.elementCount ?? null,
            crosshair,
            tooltip,
          });
        });
        rows.push({ style: configuration.style, settings: JSON.stringify("settings" in configuration ? configuration.settings : {}), index, left: snapshots[0]!, right: snapshots[1]! });
      }
      for (const { replay, presentation, chart, host } of histories) {
        replay.exit(); replay.dispose(); presentation.dispose(); chart.destroy(); host.remove();
      }
    }
    return { rows, configurations: configurations.length, prefixes: targets.length };
  });
  expect(matrix.configurations).toBe(8);
  expect(matrix.prefixes).toBe(5);
  expect(matrix.rows).toHaveLength(40);
  for (const row of matrix.rows) expect(row.left, `${row.style}/${row.settings}/source-index-${row.index}`).toBe(row.right);
});
