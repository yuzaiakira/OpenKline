import assert from "node:assert/strict";
import test from "node:test";
import { ChartModel } from "../src/core/chart-model.js";
import { toHeikinAshi } from "../src/core/candle-series.js";
import { appendPointStoreStyleTransitionIndices, PointStore, PointValidationError, replacePointStoreFromTime } from "../src/core/point-store.js";
import { CandleStore, getCandleStoreRangeExtremaByTime } from "../src/core/candle-store.js";
import { getSeriesCollectionDataView, getSeriesCollectionTimePointsView, getSeriesSnapshotExperimentalMode, getSeriesSnapshotRange, getSeriesSnapshotSource, replaceSeriesCollectionDataFromTime, setSeriesCollectionData, updateSeriesCollectionPoint, SeriesCollection } from "../src/core/series-store.js";
import { withExperimentalRenderMode } from "../src/internal/experimental-series-style.js";
import { getPaneBounds, getPaneScaleRange } from "../src/core/chart-coordinates.js";
import { prepareCandleRenderPoints, preparePointBandRenderPairs, preparePointRenderPoints, type CandleLodSource, type PointLodSource } from "../src/renderer/candle-lod.js";
import { TimeScale } from "../src/core/scales.js";

test("experimental renderer modes stay private and clear when standard styles are applied", () => {
  const collection = new SeriesCollection();
  const id = collection.add("line", { id: "preview-line", style: { color: "#123456" } });
  collection.setData(id, [{ time: 1, value: 10 }, { time: 2, value: 12 }]);
  collection.setStyle(id, withExperimentalRenderMode({ color: "#123456" }, "step-line"));
  const step = collection.get(id);
  assert.equal(getSeriesSnapshotExperimentalMode(step), "step-line");
  assert.equal("__openklineExperimentalMode" in step.style, false);
  collection.setStyle(id, { color: "#654321" });
  assert.equal(getSeriesSnapshotExperimentalMode(collection.get(id)), "standard");
});

test("ChartModel shares one viewport across candle, line, area, and volume series", () => {
  const model = new ChartModel();
  model.resize(24);
  const candles = model.addSeries("candlestick", { id: "price", title: "Price" });
  const line = model.addSeries("line", { id: "average", title: "Average" });
  const area = model.addSeries("area", { id: "range", title: "Range" });
  const volume = model.addSeries("volume", { id: "volume", title: "Volume" });
  const times = [1, 2, 3, 4];

  model.setSeriesData(candles, times.map((time, index) => ({
    time,
    open: 10 + index,
    high: 12 + index,
    low: 9 + index,
    close: 11 + index,
  })));
  model.setSeriesData(line, times.map((time, index) => ({ time, value: 10.5 + index })));
  model.setSeriesData(area, times.map((time, index) => ({ time, value: 9.5 + index })));
  model.setSeriesData(volume, times.map((time, index) => ({ time, value: 100 + index * 10 })));

  const visible = model.getVisibleData();
  assert.deepEqual(visible.times, [2, 3, 4]);
  assert.deepEqual(visible.series.map((series) => series.type), ["candlestick", "line", "area", "volume"]);
  assert.equal(visible.series.find((series) => series.id === "average")?.data.length, 3);

  model.pan(-2);
  model.updateSeries(line, { time: 5, value: 15 });
  assert.equal(model.getVisibleData().times.includes(5), false, "panning keeps the non-latest viewport anchored");
  model.removeSeries(area);
  assert.deepEqual(model.getSeriesIds(), [candles, line, volume]);
});

test("professional candle types retain raw data while deriving visible Heikin-Ashi candles", () => {
  const raw = [
    { time: 1, open: 10, high: 14, low: 8, close: 12, volume: 5 },
    { time: 2, open: 12, high: 15, low: 11, close: 14, volume: 6 },
    { time: 3, open: 14, high: 16, low: 10, close: 11, volume: 7 },
  ];
  const derived = toHeikinAshi(raw);
  assert.deepEqual(derived, [
    { time: 1, open: 11, high: 14, low: 8, close: 11, volume: 5 },
    { time: 2, open: 11, high: 15, low: 11, close: 13, volume: 6 },
    { time: 3, open: 12, high: 16, low: 10, close: 12.75, volume: 7 },
  ]);
  assert.deepEqual(raw[1], { time: 2, open: 12, high: 15, low: 11, close: 14, volume: 6 }, "transform must not mutate market data");

  const model = new ChartModel();
  model.resize(800);
  const heikinAshi = model.addSeries("heikin-ashi", { id: "ha" });
  const ohlc = model.addSeries("ohlc", { id: "ohlc" });
  const hollow = model.addSeries("hollow-candlestick", { id: "hollow" });
  const baseline = model.addSeries("baseline", { id: "baseline" });
  model.setSeriesData(heikinAshi, raw);
  model.setSeriesData(ohlc, raw);
  model.setSeriesData(hollow, raw);
  model.setSeriesData(baseline, raw.map((candle) => ({ time: candle.time, value: candle.close - 12 })));

  assert.deepEqual(model.allCandles, raw, "primary indicator input remains raw OHLCV");
  assert.deepEqual(model.getSeries(heikinAshi).data, raw, "public series snapshots retain raw OHLCV");
  assert.deepEqual(model.getVisibleData().series.find((series) => series.id === heikinAshi)?.data, derived, "renderer snapshot derives Heikin-Ashi from the full raw history");
  assert.deepEqual(model.getVisibleData().series.map((series) => series.type), ["heikin-ashi", "ohlc", "hollow-candlestick", "baseline"]);

  model.updateSeries(heikinAshi, { time: 2, open: 12, high: 18, low: 11, close: 16, volume: 6 });
  const corrected = model.getVisibleData().series.find((series) => series.id === heikinAshi)?.data;
  assert.deepEqual(corrected, toHeikinAshi(model.allCandles), "historical corrections recompute subsequent display candles without replacing raw input");

  const baselineRange = getPaneScaleRange([{ id: "baseline", type: "baseline", paneId: "main", style: { baseline: 0 }, data: [{ time: 1, value: 100 }] }]);
  assert.deepEqual(baselineRange, { min: 0, max: 100 }, "baseline value participates in autoscale");
});

test("Heikin-Ashi revision cache recomputes only the changed suffix and preserves prior snapshots", () => {
  const raw: Array<{ time: number; open: number; high: number; low: number; close: number; volume: number }> = Array.from({ length: 512 }, (_, index) => {
    const close = 80 + Math.sin(index / 13) * 5 + index / 100;
    return { time: 1_000 + index * 60_000, open: close - 0.3, high: close + 1.2, low: close - 1.1, close, volume: index + 10 };
  });
  const model = new ChartModel();
  model.resize(2_048);
  const heikinAshi = model.addSeries("heikin-ashi", { id: "ha-cache" });
  model.setSeriesData(heikinAshi, raw);

  const visibleHeikinAshi = () => {
    model.setViewportState({ rangeStart: 0, visibleCount: raw.length });
    return model.getVisibleData().series.find((series) => series.id === heikinAshi)?.data;
  };
  const assertReference = (label: string) => {
    visibleHeikinAshi();
    const snapshot = model.getVisibleData().series.find((series) => series.id === heikinAshi);
    assert.deepEqual(snapshot?.data, toHeikinAshi(raw), label);
    if (snapshot === undefined) throw new Error("Heikin-Ashi snapshot is missing");
    const candles = snapshot.data as typeof raw;
    const scale = new TimeScale(raw.map((candle) => candle.time), { start: 0, end: 128 });
    assert.deepEqual(
      prepareCandleRenderPoints(candles, scale, { left: 0, right: 128 }, true, getSeriesSnapshotSource(snapshot) as unknown as CandleLodSource),
      prepareCandleRenderPoints(candles, scale, { left: 0, right: 128 }),
      `${label}: incremental LOD block updates match a fresh reference`,
    );
  };
  assertReference("initial full conversion matches the reference");

  const oldSnapshot = visibleHeikinAshi();
  const appendedClose = raw.at(-1)!.close + 0.4;
  const appended = { time: raw.at(-1)!.time + 60_000, open: appendedClose - 0.2, high: appendedClose + 1, low: appendedClose - 1, close: appendedClose, volume: 900 };
  model.updateSeries(heikinAshi, appended);
  raw.push(appended);
  assertReference("append incrementally extends the derived cache");
  assert.deepEqual(oldSnapshot, toHeikinAshi(raw.slice(0, -1)), "the prior renderer snapshot is unchanged after append");

  for (const index of [0, Math.floor(raw.length / 2), raw.length - 1]) {
    const current = raw[index]!;
    const close = current.close + (index + 1) / 10;
    const corrected = { ...current, open: current.open + 0.1, high: Math.max(current.high + 0.5, close), low: Math.min(current.low - 0.5, close), close };
    model.updateSeries(heikinAshi, corrected);
    raw[index] = corrected;
    assertReference(`replacement at index ${index} matches the full recursive reference`);
  }

  const middle = Math.floor(raw.length / 2);
  const before = raw[middle]!;
  const inserted = { ...before, time: before.time + 30_000, volume: before.volume + 1 };
  model.updateSeries(heikinAshi, inserted);
  raw.splice(middle + 1, 0, inserted);
  assertReference("historical insertion recomputes its suffix without changing source order");
});

test("dense candle display aggregation preserves extrema and exact source detail returns", () => {
  const candles = Array.from({ length: 1_000 }, (_, index) => ({
    time: index,
    open: index,
    high: 1_000 + index,
    low: -index,
    close: index + 0.25,
    volume: index + 1,
  }));
  const denseScale = new TimeScale(candles.map((candle) => candle.time), { start: 0, end: 100 });
  const dense = prepareCandleRenderPoints(candles, denseScale, { left: 0, right: 100 });
  assert.ok(dense.length <= 100);
  assert.deepEqual(dense[0]?.candle, { time: 0, open: 0, high: 1_009, low: -9, close: 9.25, volume: 55 });
  assert.deepEqual(dense.at(-1)?.candle, { time: 990, open: 990, high: 1_999, low: -999, close: 999.25, volume: 9_955 });
  assert.equal(dense[0]?.x, 0.5);
  assert.equal(dense.at(-1)?.x, 99.5);

  const rtlScale = new TimeScale(candles.map((candle) => candle.time), { start: 0, end: 100 }, "rtl");
  const rtl = prepareCandleRenderPoints(candles, rtlScale, { left: 0, right: 100 });
  assert.ok((rtl[0]?.x ?? 0) > (rtl.at(-1)?.x ?? 0), "RTL reverses display columns without changing chronological aggregation");

  const exactScale = new TimeScale(candles.map((candle) => candle.time), { start: 0, end: 1_000 });
  const exact = prepareCandleRenderPoints(candles, exactScale, { left: 0, right: 1_000 });
  assert.equal(exact.length, candles.length);
  assert.equal(exact[0]?.candle, candles[0], "high-zoom rendering retains the original candle object");
  assert.equal(exact.at(-1)?.candle, candles.at(-1));
});

test("indexed candle LOD reuses source blocks and incorporates append or correction revisions", () => {
  const candles = Array.from({ length: 10_000 }, (_, index) => ({
    time: 1_700_000_000_000 + index * 60_000,
    open: 100 + index / 1_000,
    high: 102 + (index === 5_555 ? 100 : index / 1_000),
    low: 98 - (index === 7_777 ? 100 : index / 1_000),
    close: 101 + index / 1_000,
    volume: index,
  }));
  const collection = new SeriesCollection();
  const id = collection.add("candlestick", { id: "indexed-lod" });
  collection.setData(id, candles);
  const visible = collection.getVisible(candles[0]!.time, candles.at(-1)!.time + 1, null, false)[0]!;
  const source = getSeriesSnapshotSource(visible)!;
  const timeScale = new TimeScale(candles.map((candle) => candle.time), { start: 0, end: 100 });
  const dense = prepareCandleRenderPoints(visible.data as typeof candles, timeScale, { left: 0, right: 100 }, true, source as unknown as CandleLodSource);
  assert.ok(dense.length <= 100);
  assert.equal(Math.max(...dense.map((item) => item.candle.high)), candles[5_555]!.high);
  assert.equal(Math.min(...dense.map((item) => item.candle.low)), candles[7_777]!.low);

  const appended = { time: candles.at(-1)!.time + 60_000, open: 110, high: 400, low: 109, close: 399, volume: 5 };
  collection.update(id, appended);
  const next = collection.getVisible(candles[0]!.time, appended.time + 1, null, false)[0]!;
  const nextSource = getSeriesSnapshotSource(next)!;
  const appendScale = new TimeScale(next.data.map((point) => point.time), { start: 0, end: 100 });
  const afterAppend = prepareCandleRenderPoints(next.data as typeof candles, appendScale, { left: 0, right: 100 }, true, nextSource as unknown as CandleLodSource);
  assert.ok(afterAppend.some((item) => item.candle.high === appended.high), "incremental LOD index includes a new appended extreme");

  const correction = { ...candles[5_555]!, high: 500 };
  collection.update(id, correction);
  const corrected = collection.getVisible(candles[0]!.time, appended.time + 1, null, false)[0]!;
  const correctedSource = getSeriesSnapshotSource(corrected)!;
  const correctionScale = new TimeScale(corrected.data.map((point) => point.time), { start: 0, end: 100 });
  const afterCorrection = prepareCandleRenderPoints(corrected.data as typeof candles, correctionScale, { left: 0, right: 100 }, true, correctedSource as unknown as CandleLodSource);
  assert.ok(afterCorrection.some((item) => item.candle.high === correction.high), "historical corrections refresh the changed block extrema");
});

test("dense point LOD keeps ordered extrema and baseline crossings without changing source points", () => {
  const points = Array.from({ length: 2_000 }, (_, index) => ({
    time: 1_700_000_000_000 + index * 60_000,
    value: index % 20 === 4 ? 1_000 : index % 20 === 10 ? -1_000 : (index % 2 === 0 ? 1 : -1),
  }));
  const original = structuredClone(points);
  const timeScale = new TimeScale(points.map((point) => point.time), { start: 0, end: 100 });
  const rendered = preparePointRenderPoints(points, timeScale, { left: 0, right: 100 }, 0);
  const sourceIndices = rendered.map(({ point }) => (point.time - points[0]!.time) / 60_000);

  assert.ok(rendered.length < points.length / 2, "paint geometry scales with pixel detail at dense zoom levels");
  assert.ok(sourceIndices.every((index, cursor) => cursor === 0 || sourceIndices[cursor - 1]! < index), "selected samples retain unique chronological order");
  assert.ok(rendered.some(({ point }) => point.value === 1_000), "positive display extrema survive aggregation");
  assert.ok(rendered.some(({ point }) => point.value === -1_000), "negative display extrema survive aggregation");
  assert.ok(rendered.some(({ point }, index) => {
    if (index === 0) return false;
    const previousIndex = sourceIndices[index - 1]!;
    const currentIndex = sourceIndices[index]!;
    return currentIndex === previousIndex + 1
      && (points[previousIndex]!.value < 0) !== (point.value < 0);
  }), "at least the first and last crossing pairs in each dense pixel bucket remain available");
  assert.deepEqual(points, original, "display aggregation does not mutate indicator or market data");
});

test("indexed point LOD reuses per-series extrema and updates after data revisions", () => {
  const points = Array.from({ length: 10_000 }, (_, index) => ({
    time: 1_700_000_000_000 + index * 60_000,
    value: index === 4_321 ? 10_000 : index === 8_765 ? -10_000 : Math.sin(index / 20),
  }));
  const collection = new SeriesCollection();
  const id = collection.add("line", { id: "indexed-point-lod" });
  collection.setData(id, points);
  const visible = collection.getVisible(points[0]!.time, points.at(-1)!.time + 1, null, false)[0]!;
  const source = getSeriesSnapshotSource(visible)!;
  const scale = new TimeScale(points.map((point) => point.time), { start: 0, end: 100 });
  const dense = preparePointRenderPoints(visible.data as typeof points, scale, { left: 0, right: 100 }, undefined, source as unknown as PointLodSource);
  assert.ok(dense.length < 500);
  assert.ok(dense.some((item) => item.point.value === 10_000));
  assert.ok(dense.some((item) => item.point.value === -10_000));

  const appended = { time: points.at(-1)!.time + 60_000, value: 20_000 };
  collection.update(id, appended);
  const next = collection.getVisible(points[0]!.time, appended.time + 1, null, false)[0]!;
  const nextSource = getSeriesSnapshotSource(next)!;
  const appendScale = new TimeScale(next.data.map((point) => point.time), { start: 0, end: 100 });
  const afterAppend = preparePointRenderPoints(next.data as typeof points, appendScale, { left: 0, right: 100 }, undefined, nextSource as unknown as PointLodSource);
  assert.ok(afterAppend.some((item) => item.point.value === 20_000));

  const correction = { ...points[4_321]!, value: 30_000 };
  collection.update(id, correction);
  const corrected = collection.getVisible(points[0]!.time, appended.time + 1, null, false)[0]!;
  const correctedSource = getSeriesSnapshotSource(corrected)!;
  const correctedScale = new TimeScale(corrected.data.map((point) => point.time), { start: 0, end: 100 });
  const afterCorrection = preparePointRenderPoints(corrected.data as typeof points, correctedScale, { left: 0, right: 100 }, undefined, correctedSource as unknown as PointLodSource);
  assert.ok(afterCorrection.some((item) => item.point.value === 30_000));
});

test("dense point LOD preserves per-point color transitions and refreshes them after corrections", () => {
  const points = Array.from({ length: 5_000 }, (_, index) => ({
    time: 1_700_000_000_000 + index * 60_000,
    value: 10,
    ...(index === 2_500 ? { color: "#ff00aa" } : {}),
  }));
  const scale = new TimeScale(points.map((point) => point.time), { start: 0, end: 100 });
  const direct = preparePointRenderPoints(points, scale, { left: 0, right: 100 });
  const directIndices = new Set(direct.map(({ point }) => (point.time - points[0]!.time) / 60_000));
  assert.ok(directIndices.has(2_499) && directIndices.has(2_500) && directIndices.has(2_501), "the custom-color run and its boundaries remain visible");

  const collection = new SeriesCollection();
  const id = collection.add("volume", { id: "colored-volume" });
  collection.setData(id, points);
  const visible = collection.getVisible(points[0]!.time, points.at(-1)!.time + 1, null, false)[0]!;
  const source = getSeriesSnapshotSource(visible)!;
  const indexed = preparePointRenderPoints(visible.data as typeof points, scale, { left: 0, right: 100 }, undefined, source as unknown as PointLodSource);
  assert.ok(indexed.some(({ point }) => point.color === "#ff00aa"));

  collection.update(id, { time: points[2_500]!.time, value: 10 });
  const corrected = collection.getVisible(points[0]!.time, points.at(-1)!.time + 1, null, false)[0]!;
  const correctedSource = getSeriesSnapshotSource(corrected)!;
  const correctedPoints = preparePointRenderPoints(corrected.data as typeof points, scale, { left: 0, right: 100 }, undefined, correctedSource as unknown as PointLodSource);
  assert.ok(correctedPoints.every(({ point }) => point.color !== "#ff00aa"), "replacing the custom-colored point removes stale LOD style boundaries");
});

test("dense histogram LOD keeps each color's edges and extrema per pixel bucket", () => {
  const points = Array.from({ length: 10_000 }, (_, index) => ({
    time: 1_700_000_000_000 + index * 60_000,
    value: index === 2_501 ? 25_000 : index === 7_502 ? -30_000 : (index % 2 === 0 ? 2 : -2),
    color: index % 2 === 0 ? "#22c55e" : "#ef4444",
  }));
  const collection = new SeriesCollection();
  const id = collection.add("volume", { id: "dense-colored-volume" });
  collection.setData(id, points);
  const visible = collection.getVisible(points[0]!.time, points.at(-1)!.time + 1, null, false)[0]!;
  const source = getSeriesSnapshotSource(visible)!;
  const scale = new TimeScale(points.map((point) => point.time), { start: 0, end: 100 });
  const rendered = preparePointRenderPoints(
    visible.data as typeof points,
    scale,
    { left: 0, right: 100 },
    undefined,
    source as unknown as PointLodSource,
    "bucket-extrema",
  );
  assert.ok(rendered.length < points.length / 5, "alternating per-bar colors no longer disable display LOD");
  assert.ok(rendered.some(({ point }) => point.color === "#22c55e"));
  assert.ok(rendered.some(({ point }) => point.color === "#ef4444"));
  assert.ok(rendered.some(({ point }) => point.value === 25_000));
  assert.ok(rendered.some(({ point }) => point.value === -30_000));
});

test("band LOD keeps paired upper and lower extrema at their original timestamps", () => {
  const upper = Array.from({ length: 2_000 }, (_, index) => ({ time: index, value: index === 789 ? 10_000 : 100 + Math.sin(index / 20) }));
  const lower = Array.from({ length: 2_000 }, (_, index) => ({ time: index, value: index === 1_234 ? -10_000 : 90 + Math.cos(index / 25) }));
  const scale = new TimeScale(upper.map((point) => point.time), { start: 0, end: 100 });
  const pairs = preparePointBandRenderPairs(upper, lower, scale, { left: 0, right: 100 });
  assert.ok(pairs.length < 1_000);
  assert.ok(pairs.some((pair) => pair.upper.time === 789 && pair.upper.value === 10_000 && pair.lower.time === 789));
  assert.ok(pairs.some((pair) => pair.lower.time === 1_234 && pair.lower.value === -10_000 && pair.upper.time === 1_234));
});

test("ChartModel replay cutoff masks every series while retaining protected source data", () => {
  const model = new ChartModel();
  model.resize(800);
  const candles = model.addSeries("candlestick", { id: "price" });
  const heikin = model.addSeries("heikin-ashi", { id: "ha" });
  const line = model.addSeries("line", { id: "line" });
  const volume = model.addSeries("volume", { id: "volume" });
  const raw = [
    { time: 10, open: 10, high: 12, low: 9, close: 11, volume: 100 },
    { time: 20, open: 11, high: 14, low: 10, close: 13, volume: 110 },
    { time: 35, open: 13, high: 15, low: 12, close: 14, volume: 120 },
  ];
  model.setSeriesData(candles, raw);
  model.setSeriesData(heikin, raw);
  model.setSeriesData(line, raw.map((candle) => ({ time: candle.time, value: candle.close })));
  model.setSeriesData(volume, raw.map((candle) => ({ time: candle.time, value: candle.volume ?? 0 })));

  model.setReplayCutoff(20);
  assert.deepEqual(model.allCandles.map((candle) => candle.time), [10, 20]);
  assert.deepEqual(model.getVisibleData().times, [10, 20]);
  assert.deepEqual(model.getSeries(line).data.map((point) => point.time), [10, 20]);
  assert.deepEqual(model.getSeries(volume).data.map((point) => point.time), [10, 20]);
  assert.equal(model.getSeries(heikin).data.length, 2);

  model.setReplayCutoff(35);
  assert.equal(model.allCandles.length, 3, "the protected source can reveal the next bar");
  model.setReplayCutoff(null);
  assert.equal(model.getSeries(line).data.length, 3, "exiting the mask restores the complete source");
});

test("ChartModel reads the latest candle time without cloning the full history", () => {
  const model = new ChartModel();
  const data = Array.from({ length: 10 }, (_, index) => ({
    time: index + 1,
    open: 10,
    high: 12,
    low: 8,
    close: 11,
  }));
  const id = model.addSeries("candlestick", { id: "price" });
  model.setSeriesData(id, data);
  assert.equal(model.getLatestCandleTime(), 10);
  model.setReplayCutoff(5);
  assert.equal(model.getLatestCandleTime(), 5);
  model.setReplayCutoff(Number.NEGATIVE_INFINITY);
  assert.equal(model.getLatestCandleTime(), undefined);
});

test("store range summaries stay exact after append, latest replacement, and historical insertion", () => {
  const candles = new CandleStore();
  const source = Array.from({ length: 600 }, (_, index) => ({
    time: index * 10,
    open: 100 + index,
    high: 101 + index,
    low: 99 + index,
    close: 100 + index,
  }));
  candles.setData(source);
  assert.deepEqual(getCandleStoreRangeExtremaByTime(candles, 700, 4_500), {
    min: Math.min(...source.slice(70, 450).map((item) => item.low)),
    max: Math.max(...source.slice(70, 450).map((item) => item.high)),
  });
  candles.update({ time: 5_990, open: 100, high: 500, low: 1, close: 200 });
  assert.deepEqual(getCandleStoreRangeExtremaByTime(candles, 5_000, 6_000), { min: 1, max: 699 });
  candles.update({ time: 6_000, open: 200, high: 900, low: 0.5, close: 400 });
  assert.deepEqual(getCandleStoreRangeExtremaByTime(candles, 5_990, 6_001), { min: 0.5, max: 900 });
  candles.update({ time: 5_995, open: 300, high: 800, low: 0.25, close: 500 });
  assert.deepEqual(getCandleStoreRangeExtremaByTime(candles, 5_990, 6_001), { min: 0.25, max: 900 });

  const collection = new SeriesCollection();
  const line = collection.add("line", { id: "range-line" });
  const points = Array.from({ length: 600 }, (_, index) => ({ time: index * 10, value: index }));
  collection.setData(line, points);
  assert.deepEqual(getSeriesSnapshotRange(collection.get(line)), { min: 0, max: 599 });
  collection.update(line, { time: 5_990, value: -50 });
  assert.deepEqual(getSeriesSnapshotRange(collection.get(line)), { min: -50, max: 598 });
  collection.update(line, { time: 6_000, value: 700 });
  assert.deepEqual(getSeriesSnapshotRange(collection.get(line)), { min: -50, max: 700 });
});

test("shared time-axis view stays stable for replacements and appends and invalidates on historical insertions", () => {
  const collection = new SeriesCollection();
  const price = collection.add("candlestick", { id: "axis-price" });
  const candles = [
    { time: 10, open: 1, high: 2, low: 0, close: 1 },
    { time: 20, open: 1, high: 3, low: 0, close: 2 },
    { time: 30, open: 2, high: 4, low: 1, close: 3 },
  ];
  collection.setData(price, candles);
  const axis = getSeriesCollectionTimePointsView(collection);
  assert.equal(collection.getTimePointsRange(0, candles.length), axis, "a full-range snapshot reuses the stable axis array");
  assert.equal(collection.getVisible(10, 31, null, false)[0]?.data, getSeriesCollectionDataView(collection, price), "a full-range chart snapshot reuses its store-owned data array");
  const line = collection.add("line", { id: "axis-line" });
  assert.equal(getSeriesCollectionTimePointsView(collection), axis, "adding an empty series does not replace the shared axis");
  assert.equal(setSeriesCollectionData(collection, line, candles.map((candle) => ({ time: candle.time, value: candle.close }))), false, "adding only existing timestamps does not invalidate the axis");
  assert.equal(getSeriesCollectionTimePointsView(collection), axis);
  assert.equal(updateSeriesCollectionPoint(collection, line, { time: 30, value: 5 }), false, "replacement keeps the axis unchanged");
  assert.equal(updateSeriesCollectionPoint(collection, price, { time: 40, open: 3, high: 5, low: 2, close: 4 }), false, "chronological append extends the existing axis in place");
  assert.deepEqual(axis, [10, 20, 30, 40]);
  assert.equal(updateSeriesCollectionPoint(collection, price, { time: 15, open: 1, high: 2, low: 0, close: 1 }), true, "historical insertion requires a refreshed sorted axis");
  assert.notEqual(getSeriesCollectionTimePointsView(collection), axis);
  assert.deepEqual(getSeriesCollectionTimePointsView(collection), [10, 15, 20, 30, 40]);
});

test("PointStore rejects malformed and duplicate time/value data", () => {
  const store = new PointStore();
  assert.throws(
    () => store.setData([{ time: 2, value: 1 }, { time: 1, value: 2 }]),
    PointValidationError,
  );
  store.setData([{ time: 1, value: 1 }]);
  store.update({ time: 2, value: 3 });
  store.update({ time: 1, value: 2 });
  assert.deepEqual(store.getAll(), [{ time: 1, value: 2 }, { time: 2, value: 3 }]);
});

test("derived-series tail replacement preserves snapshots and avoids rebuilding the shared time axis", () => {
  const collection = new SeriesCollection();
  const candles = collection.add("candlestick", { id: "tail-price" });
  const indicator = collection.add("line", { id: "tail-indicator" });
  const source = Array.from({ length: 5 }, (_, index) => ({ time: index + 1, open: 10, high: 12, low: 8, close: 11 }));
  collection.setData(candles, source);
  collection.setData(indicator, source.map((candle) => ({ time: candle.time, value: candle.close })));
  const axis = getSeriesCollectionTimePointsView(collection);
  const previousView = getSeriesCollectionDataView(collection, indicator);

  assert.equal(replaceSeriesCollectionDataFromTime(collection, indicator, 3, [{ time: 3, value: 30 }, { time: 4, value: 40 }], true), false);
  assert.deepEqual(getSeriesCollectionDataView(collection, indicator), [{ time: 1, value: 11 }, { time: 2, value: 11 }, { time: 3, value: 30 }, { time: 4, value: 40 }]);
  assert.deepEqual(previousView, source.map((candle) => ({ time: candle.time, value: candle.close })), "the previously published view stays intact");
  assert.equal(getSeriesCollectionTimePointsView(collection), axis, "trusted output times remain covered by the primary series");

  replaceSeriesCollectionDataFromTime(collection, indicator, 4, [], true);
  assert.deepEqual(getSeriesCollectionDataView(collection, indicator), [{ time: 1, value: 11 }, { time: 2, value: 11 }, { time: 3, value: 30 }]);
});

test("derived-series tail replacement refreshes only the affected point-color boundaries", () => {
  const store = new PointStore();
  store.setData([
    { time: 1, value: 1, color: "red" },
    { time: 2, value: 2, color: "red" },
    { time: 3, value: 3, color: "blue" },
    { time: 4, value: 4, color: "blue" },
    { time: 5, value: 5, color: "red" },
  ]);
  replacePointStoreFromTime(store, 3, [
    { time: 3, value: 30, color: "blue" },
    { time: 4, value: 40, color: "red" },
    { time: 5, value: 50, color: "red" },
  ]);
  const transitions = new Set<number>();
  appendPointStoreStyleTransitionIndices(store, 0, 5, transitions);
  assert.deepEqual([...transitions].sort((left, right) => left - right), [1, 2, 3]);
});

test("ChartModel keeps panes independent while sharing one time viewport", () => {
  const model = new ChartModel();
  model.resize(32);
  const candles = model.addSeries("candlestick", { id: "price" });
  const rsiPane = model.addPane({ id: "rsi", height: 140 });
  const rsi = model.addSeries("line", { id: "rsi-value", pane: rsiPane });
  const volume = model.addSeries("volume", { id: "volume" });
  const times = [1, 2, 3, 4, 5];
  model.setSeriesData(candles, times.map((time) => ({ time, open: 10, high: 12, low: 8, close: 11 })));
  model.setSeriesData(rsi, times.map((time, index) => ({ time, value: 30 + index * 10 })));
  model.setSeriesData(volume, times.map((time) => ({ time, value: 100 })));

  const visible = model.getVisibleData();
  assert.deepEqual(visible.panes.map((pane) => pane.id), ["main", "rsi", "volume"]);
  assert.deepEqual(visible.panes.find((pane) => pane.id === "rsi")?.series.map((series) => series.id), ["rsi-value"]);
  assert.deepEqual(visible.panes.find((pane) => pane.id === "volume")?.series.map((series) => series.id), ["volume"]);
  model.removePane(rsiPane);
  assert.equal(model.getSeries("rsi-value").paneId, "main");
  model.removeSeries(volume);
  assert.deepEqual(model.getPaneIds(), ["main"]);
});

test("pane minimum heights are carried into renderer layout", () => {
  const model = new ChartModel();
  model.resize(800);
  model.addPane({ id: "oscillator", height: 120, minHeight: 96 });
  const bounds = getPaneBounds(800, 420, model.getVisibleData().panes);
  const oscillator = bounds.find((pane) => pane.id === "oscillator");
  assert.ok(oscillator !== undefined);
  assert.ok(oscillator.bottom - oscillator.top >= 96);
});

test("crowded indicator panes preserve configured minimums while fitting preferred extras", () => {
  const panes = [
    { id: "main", preferredHeight: null, minHeight: 80, series: [] },
    { id: "volume", preferredHeight: 65, minHeight: 55, series: [] },
    { id: "hma", preferredHeight: 180, minHeight: 60, series: [] },
    { id: "macd", preferredHeight: 180, minHeight: 60, series: [] },
    { id: "stoch-rsi", preferredHeight: 180, minHeight: 60, series: [] },
    { id: "cmf", preferredHeight: 180, minHeight: 60, series: [] },
  ];
  const bounds = getPaneBounds(1_280, 720, panes, "right");
  for (const pane of panes) {
    const paneBounds = bounds.find((candidate) => candidate.id === pane.id);
    assert.ok(paneBounds !== undefined, `${pane.id} bounds should exist`);
    assert.ok(paneBounds.bottom - paneBounds.top >= pane.minHeight, `${pane.id} minimum height should be preserved`);
  }
  const main = bounds.find((pane) => pane.id === "main");
  const last = bounds.at(-1);
  assert.ok(main !== undefined && main.bottom - main.top >= 80);
  assert.ok(last !== undefined && last.bottom <= 690.01, "all panes should remain inside the chart viewport");
});

