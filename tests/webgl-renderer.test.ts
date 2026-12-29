import assert from "node:assert/strict";
import test from "node:test";
import { PriceScale, TimeScale } from "../src/core/scales.js";
import { appendPaneSeriesGeometry, WebGlGeometryWriter } from "../src/renderer/webgl/webgl2-series-geometry.js";
import { getSeriesSnapshotExperimentalMode, SeriesCollection } from "../src/core/series-store.js";
import { withExperimentalRenderMode } from "../src/internal/experimental-series-style.js";
import type { SeriesSnapshot } from "../src/core/series-store.js";
import type { ChartTheme, Candle, LinePoint, SeriesPoint } from "../src/types.js";

const theme: ChartTheme = {
  background: "#ffffff", text: "#222222", grid: "#d8d8d8", border: "#aaaaaa",
  upCandle: "#159a65", downCandle: "#d84a55", crosshair: "#556677", volumeUp: "#159a65", volumeDown: "#d84a55",
};

test("GPU geometry batches all nine series in local pixel coordinates without mutating financial snapshots", () => {
  const candles: Candle[] = [
    { time: 1_700_000_000_000, open: 1_000_000_000, high: 1_000_000_012, low: 999_999_994, close: 1_000_000_006 },
    { time: 1_700_000_060_000, open: 1_000_000_006, high: 1_000_000_020, low: 1_000_000_001, close: 1_000_000_015 },
    { time: 1_700_000_120_000, open: 1_000_000_015, high: 1_000_000_021, low: 999_999_998, close: 1_000_000_003 },
  ];
  const original = structuredClone(candles);
  const points: SeriesPoint[] = candles.map((candle) => ({ time: candle.time, value: candle.close }));
  const series: SeriesSnapshot[] = [
    { id: "candle", type: "candlestick", paneId: "main", style: {}, data: candles },
    { id: "hollow", type: "hollow-candlestick", paneId: "main", style: { hollowUpColor: "#123456" }, data: candles },
    { id: "ohlc", type: "ohlc", paneId: "main", style: { lineWidth: 1.5 }, data: candles },
    { id: "ha", type: "heikin-ashi", paneId: "main", style: {}, data: candles },
    { id: "line", type: "line", paneId: "main", style: { lineWidth: 2 }, data: points },
    { id: "area", type: "area", paneId: "main", style: { fillOpacity: 0.3 }, data: points },
    { id: "baseline", type: "baseline", paneId: "main", style: { baseline: 1_000_000_008 }, data: points },
    { id: "volume", type: "volume", paneId: "volume", style: {}, data: [{ time: candles[0]!.time, value: -12, color: "#3355aa" }, { time: candles[1]!.time, value: 18 }] },
    { id: "histogram", type: "histogram", paneId: "volume", style: { upColor: "#aa3388" }, data: [{ time: candles[1]!.time, value: 7 }, { time: candles[2]!.time, value: -9 }] },
  ];
  const pane = { id: "main", left: 60, right: 620, top: 20, bottom: 320 };
  const volumePane = { id: "volume", left: 60, right: 620, top: 330, bottom: 420 };
  const timeScale = new TimeScale(candles.map((candle) => candle.time), { start: pane.left, end: pane.right });
  const priceScale = new PriceScale(999_999_980, 1_000_000_030, { start: pane.top, end: pane.bottom });
  const volumeScale = new PriceScale(-20, 20, { start: volumePane.top, end: volumePane.bottom });
  const writer = new WebGlGeometryWriter();
  appendPaneSeriesGeometry(writer, series.filter((item) => item.paneId === pane.id), timeScale, priceScale, pane, theme);
  appendPaneSeriesGeometry(writer, series.filter((item) => item.paneId === volumePane.id), timeScale, volumeScale, volumePane, theme);
  const geometry = writer.view;

  assert.ok(writer.vertexCount > 100, "all series should contribute batched triangles");
  assert.equal(geometry.length % 6, 0, "vertices use the interleaved position/color stride");
  assert.ok([...geometry].every(Number.isFinite), "invalid projections are excluded before upload");
  assert.ok(Math.max(...geometry.filter((_value, index) => index % 6 < 2)) < 1_000, "GPU x/y values are local CSS pixels, not epoch/price values");
  assert.deepEqual(candles, original, "LOD and projection must not rewrite financial data");
});

test("GPU geometry writer rejects non-finite projections and grows reusable typed storage", () => {
  const writer = new WebGlGeometryWriter();
  writer.addTriangle(Number.NaN, 0, 1, 1, 2, 2, "#ff0000");
  assert.equal(writer.vertexCount, 0);
  writer.addTriangle(1e40, 0, 1, 1, 2, 2, "#ff0000");
  assert.ok([...writer.view].every(Number.isFinite), "finite JavaScript projections remain finite in Float32 storage");
  assert.equal(writer.view[0], 10_000_000, "far-offscreen projections stay bounded before GPU upload");
  writer.reset();
  for (let index = 0; index < 3_000; index += 1) writer.addRect(index, 0, index + 1, 1, "#00ff00");
  assert.equal(writer.vertexCount, 18_000);
  assert.equal(writer.view[2], 0);
  assert.equal(writer.view[3], 1);
});

test("GPU line and band geometry preserve indicator gaps instead of connecting across missing values", () => {
  const times = [1_700_000_000_000, 1_700_000_060_000, 1_700_000_120_000, 1_700_000_180_000];
  const upper: SeriesPoint[] = times.map((time, index) => ({ time, value: 110 + index }));
  const lower: SeriesPoint[] = times.map((time, index) => ({ time, value: 90 + index }));
  const pane = { id: "main", left: 40, right: 440, top: 20, bottom: 220 };
  const timeScale = new TimeScale(times, { start: pane.left, end: pane.right });
  const priceScale = new PriceScale(80, 120, { start: pane.top, end: pane.bottom });
  const line: SeriesSnapshot = { id: "line", type: "line", paneId: "main", style: {}, data: upper };
  const lineWriter = new WebGlGeometryWriter();
  appendPaneSeriesGeometry(lineWriter, [line], timeScale, priceScale, pane, theme, new Map([["line", [times[2]!]]]));
  assert.equal(lineWriter.vertexCount, 12, "the two visible line segments each emit one quad; no quad spans the break");

  const upperBand: SeriesSnapshot = { id: "upper", type: "line", paneId: "main", style: {}, data: upper, band: { group: "band", role: "upper" } };
  const lowerBand: SeriesSnapshot = { id: "lower", type: "line", paneId: "main", style: {}, data: lower, band: { group: "band", role: "lower" } };
  const bandWriter = new WebGlGeometryWriter();
  appendPaneSeriesGeometry(bandWriter, [upperBand, lowerBand], timeScale, priceScale, pane, theme, new Map([["upper", [times[2]!]], ["lower", [times[2]!]]]));
  assert.equal(bandWriter.vertexCount, 36, "two band quads and four boundary segments stop and resume at the same timestamp boundary");
});

test("GPU experimental chart modes use shared mapped data and emit distinct geometry", () => {
  const candles: Candle[] = [
    { time: 1_700_000_000_000, open: 10, high: 13, low: 8, close: 12, volume: 100 },
    { time: 1_700_000_060_000, open: 12, high: 14, low: 10, close: 11, volume: 300 },
  ];
  const collection = new SeriesCollection();
  const price = collection.add("candlestick", { id: "preview-price", style: { upColor: theme.upCandle, downColor: theme.downCandle } });
  collection.setData(price, candles);
  const times = candles.map((item) => item.time);
  const pane = { id: "main", left: 40, right: 440, top: 20, bottom: 220 };
  const timeScale = new TimeScale(times, { start: pane.left, end: pane.right });
  const priceScale = new PriceScale(7, 15, { start: pane.top, end: pane.bottom });
  const counts = new Map<string, number>();
  for (const mode of ["standard", "high-low", "high-low-close", "price-columns", "equivolume"] as const) {
    collection.setStyle(price, withExperimentalRenderMode({}, mode));
    const snapshot = collection.get(price);
    const writer = new WebGlGeometryWriter();
    appendPaneSeriesGeometry(writer, [snapshot], timeScale, priceScale, pane, theme);
    counts.set(mode, writer.vertexCount);
    assert.equal(getSeriesSnapshotExperimentalMode(snapshot), mode);
    assert.equal("__openklineExperimentalMode" in snapshot.style, false);
  }
  assert.notEqual(counts.get("standard"), counts.get("high-low"));
  assert.equal(counts.get("high-low"), counts.get("price-columns"));
  assert.notEqual(counts.get("high-low"), counts.get("high-low-close"));
  assert.deepEqual(collection.get(price).data, candles);
});

test("GPU Step Line and marker modes preserve the same source points", () => {
  const collection = new SeriesCollection();
  const line = collection.add("line", { id: "preview-line", style: { color: "#336699", lineWidth: 2 } });
  const points: LinePoint[] = [{ time: 10, value: 10 }, { time: 20, value: 14 }, { time: 30, value: 11 }];
  collection.setData(line, points);
  const pane = { id: "main", left: 40, right: 440, top: 20, bottom: 220 };
  const timeScale = new TimeScale(points.map((point) => point.time), { start: pane.left, end: pane.right });
  const priceScale = new PriceScale(8, 16, { start: pane.top, end: pane.bottom });
  const vertices = new Map<string, number>();
  for (const mode of ["standard", "step-line", "line-markers"] as const) {
    collection.setStyle(line, withExperimentalRenderMode({ color: "#336699", lineWidth: 2 }, mode));
    const writer = new WebGlGeometryWriter();
    appendPaneSeriesGeometry(writer, [collection.get(line)], timeScale, priceScale, pane, theme);
    vertices.set(mode, writer.vertexCount);
  }
  assert.ok(vertices.get("step-line")! > vertices.get("standard")!);
  assert.ok(vertices.get("line-markers")! > vertices.get("standard")!);
  assert.deepEqual(collection.get(line).data, points);
});
