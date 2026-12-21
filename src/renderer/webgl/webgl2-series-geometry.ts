import type { PriceScale, TimeScale } from "../../core/scales.js";
import type { PaneBounds } from "../../core/chart-coordinates.js";
import type { SeriesSnapshot } from "../../core/series-store.js";
import type { Candle, ChartTheme, SeriesPoint } from "../../types.js";
import { prepareCandleRenderPoints } from "../candle-lod.js";

const STRIDE = 6;
const MAX_ABS_CSS_COORDINATE = 10_000_000;
const parsedColors = new Map<string, readonly [number, number, number, number]>();
let colorCanvasContext: CanvasRenderingContext2D | null | undefined;

/** Reusable interleaved position/color storage for one pane draw batch. */
export class WebGlGeometryWriter {
  private values = new Float32Array(6 * 1024);
  private length = 0;

  public reset(): void { this.length = 0; }
  public get vertexCount(): number { return this.length / STRIDE; }
  public get view(): Float32Array { return this.values.subarray(0, this.length); }

  public addTriangle(
    ax: number, ay: number, bx: number, by: number, cx: number, cy: number,
    color: string, opacity = 1,
  ): void {
    if (![ax, ay, bx, by, cx, cy].every(Number.isFinite)) return;
    ax = boundCssCoordinate(ax);
    ay = boundCssCoordinate(ay);
    bx = boundCssCoordinate(bx);
    by = boundCssCoordinate(by);
    cx = boundCssCoordinate(cx);
    cy = boundCssCoordinate(cy);
    const [red, green, blue, alpha] = parseColor(color);
    const a = Math.max(0, Math.min(1, opacity)) * alpha;
    this.addVertex(ax, ay, red, green, blue, a);
    this.addVertex(bx, by, red, green, blue, a);
    this.addVertex(cx, cy, red, green, blue, a);
  }

  public addQuad(
    ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number,
    color: string, opacity = 1,
  ): void {
    this.addTriangle(ax, ay, bx, by, cx, cy, color, opacity);
    this.addTriangle(ax, ay, cx, cy, dx, dy, color, opacity);
  }

  public addRect(left: number, top: number, right: number, bottom: number, color: string, opacity = 1): void {
    if (![left, top, right, bottom].every(Number.isFinite)) return;
    const x0 = Math.min(left, right);
    const x1 = Math.max(left, right);
    const y0 = Math.min(top, bottom);
    const y1 = Math.max(top, bottom);
    this.addQuad(x0, y0, x1, y0, x1, y1, x0, y1, color, opacity);
  }

  public addSegment(x1: number, y1: number, x2: number, y2: number, width: number, color: string, opacity = 1): void {
    if (![x1, y1, x2, y2, width].every(Number.isFinite)) return;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const length = Math.hypot(dx, dy);
    if (length <= 0.000001) {
      this.addRect(x1 - width / 2, y1 - width / 2, x1 + width / 2, y1 + width / 2, color, opacity);
      return;
    }
    const px = -dy / length * width / 2;
    const py = dx / length * width / 2;
    this.addQuad(x1 + px, y1 + py, x2 + px, y2 + py, x2 - px, y2 - py, x1 - px, y1 - py, color, opacity);
  }

  private addVertex(x: number, y: number, red: number, green: number, blue: number, alpha: number): void {
    const required = this.length + STRIDE;
    if (required > this.values.length) {
      const next = new Float32Array(Math.max(required, this.values.length * 2));
      next.set(this.values);
      this.values = next;
    }
    this.values[this.length++] = x;
    this.values[this.length++] = y;
    this.values[this.length++] = red;
    this.values[this.length++] = green;
    this.values[this.length++] = blue;
    this.values[this.length++] = alpha;
  }
}

export function appendPaneSeriesGeometry(
  writer: WebGlGeometryWriter,
  series: readonly SeriesSnapshot[],
  timeScale: TimeScale,
  scale: PriceScale,
  pane: PaneBounds,
  theme: ChartTheme,
): void {
  appendBandGeometry(writer, series, timeScale, scale, theme);
  for (const item of series) {
    if (item.style.visible === false) continue;
    if (item.type === "candlestick" || item.type === "heikin-ashi" || item.type === "ohlc" || item.type === "hollow-candlestick") {
      appendCandles(writer, item, timeScale, scale, pane, theme);
    } else if (item.type === "line" || item.type === "area") {
      appendLineSeries(writer, item, timeScale, scale, pane, theme);
    } else if (item.type === "baseline") {
      appendBaseline(writer, item, timeScale, scale, pane, theme);
    } else {
      appendHistogram(writer, item, timeScale, scale, pane, theme);
    }
  }
}

function appendCandles(writer: WebGlGeometryWriter, item: SeriesSnapshot, timeScale: TimeScale, scale: PriceScale, pane: PaneBounds, theme: ChartTheme): void {
  const candles = item.data.filter(isCandle);
  const points = prepareCandleRenderPoints(candles, timeScale, pane, item.type !== "heikin-ashi");
  const xs = points.map((point) => point.x);
  const bodyWidth = bodyWidthFor(xs);
  const tickWidth = Math.max(1, bodyWidth / 2);
  const lineWidth = item.type === "ohlc" || item.type === "hollow-candlestick" ? boundedWidth(item.style.lineWidth ?? 1) : 1;
  for (const point of points) {
    const candle = point.candle;
    const open = yForSeriesValue(scale, candle.open, item.scaleReferencePrice);
    const close = yForSeriesValue(scale, candle.close, item.scaleReferencePrice);
    const high = yForSeriesValue(scale, candle.high, item.scaleReferencePrice);
    const low = yForSeriesValue(scale, candle.low, item.scaleReferencePrice);
    if (![open, close, high, low].every(Number.isFinite)) continue;
    const up = candle.close >= candle.open;
    const color = item.type === "hollow-candlestick"
      ? up ? item.style.hollowUpColor ?? item.style.upColor ?? item.style.color ?? theme.upCandle : item.style.downColor ?? item.style.color ?? theme.downCandle
      : item.type === "ohlc"
        ? up ? item.style.upColor ?? item.style.color ?? theme.upCandle : item.style.downColor ?? item.style.color ?? theme.downCandle
        : up ? item.style.upColor ?? theme.upCandle : item.style.downColor ?? theme.downCandle;
    const top = Math.min(open, close);
    const bottom = Math.max(top + 1, Math.max(open, close));
    if (item.type === "ohlc") {
      writer.addSegment(point.x, high, point.x, low, lineWidth, color);
      writer.addSegment(point.x - tickWidth, open, point.x, open, lineWidth, color);
      writer.addSegment(point.x, close, point.x + tickWidth, close, lineWidth, color);
    } else if (item.type === "hollow-candlestick" && up) {
      writer.addRect(point.x - lineWidth / 2, high, point.x + lineWidth / 2, low, color);
      writer.addRect(point.x - bodyWidth / 2, top, point.x + bodyWidth / 2, top + lineWidth, color);
      writer.addRect(point.x - bodyWidth / 2, bottom - lineWidth, point.x + bodyWidth / 2, bottom, color);
      writer.addRect(point.x - bodyWidth / 2, top, point.x - bodyWidth / 2 + lineWidth, bottom, color);
      writer.addRect(point.x + bodyWidth / 2 - lineWidth, top, point.x + bodyWidth / 2, bottom, color);
    } else {
      writer.addRect(point.x - lineWidth / 2, high, point.x + lineWidth / 2, low, color);
      writer.addRect(point.x - bodyWidth / 2, top, point.x + bodyWidth / 2, bottom, color);
    }
  }
}

function appendLineSeries(writer: WebGlGeometryWriter, item: SeriesSnapshot, timeScale: TimeScale, scale: PriceScale, pane: PaneBounds, theme: ChartTheme): void {
  const points = downsample(item.data.filter(isPoint), timeScale, pane);
  const color = item.style.color ?? theme.upCandle;
  const lineWidth = boundedWidth(item.style.lineWidth ?? 2);
  if (item.type === "area") {
    const baseline = clamp(yForSeriesValue(scale, 0, item.scaleReferencePrice), pane);
    const fill = item.style.fillColor ?? color;
    for (let index = 0; index + 1 < points.length; index += 1) {
      const first = points[index]!;
      const second = points[index + 1]!;
      const x1 = timeScale.xForTime(first.time);
      const x2 = timeScale.xForTime(second.time);
      const y1 = yForSeriesValue(scale, first.value, item.scaleReferencePrice);
      const y2 = yForSeriesValue(scale, second.value, item.scaleReferencePrice);
      writer.addQuad(x1, y1, x2, y2, x2, baseline, x1, baseline, fill, 0.2);
    }
  }
  appendLine(writer, points, timeScale, scale, item.scaleReferencePrice, color, lineWidth);
}

function appendBaseline(writer: WebGlGeometryWriter, item: SeriesSnapshot, timeScale: TimeScale, scale: PriceScale, pane: PaneBounds, theme: ChartTheme): void {
  const points = downsample(item.data.filter(isPoint), timeScale, pane);
  if (points.length === 0) return;
  const baseline = item.style.baseline ?? 0;
  const baselineY = clamp(yForSeriesValue(scale, baseline, item.scaleReferencePrice), pane);
  const aboveColor = item.style.aboveColor ?? item.style.color ?? theme.upCandle;
  const belowColor = item.style.belowColor ?? item.style.color ?? theme.downCandle;
  const aboveFill = item.style.aboveFillColor ?? item.style.fillColor ?? aboveColor;
  const belowFill = item.style.belowFillColor ?? item.style.fillColor ?? belowColor;
  const aboveAlpha = item.style.aboveFillOpacity ?? item.style.fillOpacity ?? 0.16;
  const belowAlpha = item.style.belowFillOpacity ?? item.style.fillOpacity ?? 0.16;
  for (let index = 0; index + 1 < points.length; index += 1) {
    const first = points[index]!;
    const second = points[index + 1]!;
    const x1 = timeScale.xForTime(first.time);
    const x2 = timeScale.xForTime(second.time);
    const y1 = yForSeriesValue(scale, first.value, item.scaleReferencePrice);
    const y2 = yForSeriesValue(scale, second.value, item.scaleReferencePrice);
    const offset1 = first.value - baseline;
    const offset2 = second.value - baseline;
    const upColor = offset1 >= 0 ? aboveColor : belowColor;
    const upFill = offset1 >= 0 ? aboveFill : belowFill;
    const alpha = offset1 >= 0 ? aboveAlpha : belowAlpha;
    if ((offset1 < 0 && offset2 > 0) || (offset1 > 0 && offset2 < 0)) {
      const ratio = Math.abs(offset1) / (Math.abs(offset1) + Math.abs(offset2));
      const crossingX = x1 + (x2 - x1) * ratio;
      writer.addQuad(x1, y1, crossingX, baselineY, crossingX, baselineY, x1, baselineY, upFill, alpha);
      const otherFill = offset2 >= 0 ? aboveFill : belowFill;
      const otherAlpha = offset2 >= 0 ? aboveAlpha : belowAlpha;
      writer.addQuad(crossingX, baselineY, x2, y2, x2, baselineY, crossingX, baselineY, otherFill, otherAlpha);
      writer.addSegment(x1, y1, crossingX, baselineY, boundedWidth(item.style.lineWidth ?? 2), upColor);
      writer.addSegment(crossingX, baselineY, x2, y2, boundedWidth(item.style.lineWidth ?? 2), offset2 >= 0 ? aboveColor : belowColor);
    } else {
      writer.addQuad(x1, y1, x2, y2, x2, baselineY, x1, baselineY, upFill, alpha);
      writer.addSegment(x1, y1, x2, y2, boundedWidth(item.style.lineWidth ?? 2), upColor);
    }
  }
  writer.addSegment(pane.left, baselineY, pane.right, baselineY, 1, item.style.color ?? theme.crosshair);
}

function appendHistogram(writer: WebGlGeometryWriter, item: SeriesSnapshot, timeScale: TimeScale, scale: PriceScale, pane: PaneBounds, theme: ChartTheme): void {
  const points = item.data.filter(isPoint);
  const xs = points.map((point) => timeScale.xForTime(point.time));
  const width = bodyWidthFor(xs);
  const baseline = clamp(scale.yForPrice(0), pane);
  for (let index = 0; index < points.length; index += 1) {
    const point = points[index]!;
    const y = scale.yForPrice(point.value);
    if (!Number.isFinite(y)) continue;
    const color = "color" in point && point.color !== undefined
      ? point.color
      : point.value >= 0 ? item.style.upColor ?? item.style.color ?? theme.volumeUp : item.style.downColor ?? item.style.color ?? theme.volumeDown;
    const x = xs[index]!;
    writer.addRect(x - width / 2, Math.min(y, baseline), x + width / 2, Math.max(y, baseline) + 1, color);
  }
}

function appendBandGeometry(writer: WebGlGeometryWriter, series: readonly SeriesSnapshot[], timeScale: TimeScale, scale: PriceScale, theme: ChartTheme): void {
  const groups = new Map<string, { upper?: SeriesSnapshot; lower?: SeriesSnapshot }>();
  for (const item of series) {
    if (item.band === undefined) continue;
    const group = groups.get(item.band.group) ?? {};
    group[item.band.role] = item;
    groups.set(item.band.group, group);
  }
  for (const group of groups.values()) {
    const upper = group.upper;
    const lower = group.lower;
    if (upper === undefined || lower === undefined || upper.style.visible === false || lower.style.visible === false) continue;
    const lowerValues = new Map(lower.data.filter(isPoint).map((point) => [point.time, point.value]));
    const pairs = upper.data.filter(isPoint).flatMap((point) => {
      const low = lowerValues.get(point.time);
      return low === undefined ? [] : [{ time: point.time, high: point.value, low }];
    });
    const fill = upper.style.fillColor ?? lower.style.fillColor ?? theme.bandFill ?? upper.style.color ?? theme.upCandle;
    const opacity = upper.style.fillOpacity ?? lower.style.fillOpacity ?? theme.bandFillOpacity ?? 0.16;
    for (let index = 0; index + 1 < pairs.length; index += 1) {
      const first = pairs[index]!;
      const second = pairs[index + 1]!;
      writer.addQuad(
        timeScale.xForTime(first.time), yForSeriesValue(scale, first.high, upper.scaleReferencePrice),
        timeScale.xForTime(second.time), yForSeriesValue(scale, second.high, upper.scaleReferencePrice),
        timeScale.xForTime(second.time), yForSeriesValue(scale, second.low, lower.scaleReferencePrice),
        timeScale.xForTime(first.time), yForSeriesValue(scale, first.low, lower.scaleReferencePrice), fill, opacity,
      );
    }
  }
}

function appendLine(writer: WebGlGeometryWriter, points: readonly Exclude<SeriesPoint, Candle>[], timeScale: TimeScale, scale: PriceScale, reference: number | undefined, color: string, width: number): void {
  let previous: Exclude<SeriesPoint, Candle> | undefined;
  for (const point of points) {
    const x = timeScale.xForTime(point.time);
    const y = yForSeriesValue(scale, point.value, reference);
    if (!Number.isFinite(x) || !Number.isFinite(y)) { previous = undefined; continue; }
    if (previous !== undefined) writer.addSegment(timeScale.xForTime(previous.time), yForSeriesValue(scale, previous.value, reference), x, y, width, color);
    previous = point;
  }
}

function downsample(points: readonly Exclude<SeriesPoint, Candle>[], timeScale: TimeScale, pane: PaneBounds): readonly Exclude<SeriesPoint, Candle>[] {
  const limit = Math.max(512, Math.min(4_096, Math.floor((pane.right - pane.left) * 4)));
  if (points.length <= limit) return points;
  const buckets = new Map<number, { first: number; last: number; low: number; high: number; min: number; max: number }>();
  const width = Math.max(1, pane.right - pane.left);
  for (let index = 0; index < points.length; index += 1) {
    const point = points[index]!;
    const bucketId = Math.max(0, Math.min(Math.ceil(width) - 1, Math.floor(timeScale.xForTime(point.time) - pane.left)));
    const bucket = buckets.get(bucketId);
    if (bucket === undefined) buckets.set(bucketId, { first: index, last: index, low: index, high: index, min: point.value, max: point.value });
    else {
      bucket.last = index;
      if (point.value < bucket.min) { bucket.min = point.value; bucket.low = index; }
      if (point.value > bucket.max) { bucket.max = point.value; bucket.high = index; }
    }
  }
  const selected = new Set<number>();
  for (const bucket of buckets.values()) { selected.add(bucket.first); selected.add(bucket.low); selected.add(bucket.high); selected.add(bucket.last); }
  return [...selected].sort((a, b) => a - b).map((index) => points[index]!);
}

function yForSeriesValue(scale: PriceScale, value: number, reference: number | undefined): number {
  if (reference !== undefined && (scale.mode === "percentage" || scale.mode === "indexed")) {
    return scale.yForScaleValue(scale.mode === "percentage" ? (value / reference - 1) * 100 : value / reference * 100);
  }
  return scale.yForPrice(value);
}

function bodyWidthFor(xs: readonly number[]): number {
  let spacing = 12;
  if (xs.length > 1) {
    spacing = Number.POSITIVE_INFINITY;
    for (let index = 1; index < xs.length; index += 1) spacing = Math.min(spacing, Math.abs(xs[index]! - xs[index - 1]!));
    if (!Number.isFinite(spacing)) spacing = 12;
  }
  return Math.max(1, Math.min(18, spacing * 0.7));
}

function boundedWidth(width: number): number { return Math.max(0.5, Math.min(12, Number.isFinite(width) ? width : 1)); }
function boundCssCoordinate(value: number): number { return Math.max(-MAX_ABS_CSS_COORDINATE, Math.min(MAX_ABS_CSS_COORDINATE, value)); }
function clamp(value: number, pane: PaneBounds): number { return Number.isFinite(value) ? Math.max(pane.top, Math.min(pane.bottom, value)) : pane.bottom; }
function isCandle(point: SeriesPoint): point is Candle { return "open" in point && "high" in point && "low" in point && "close" in point; }
function isPoint(point: SeriesPoint): point is Exclude<SeriesPoint, Candle> { return !isCandle(point); }

function parseColor(css: string): readonly [number, number, number, number] {
  const cached = parsedColors.get(css);
  if (cached !== undefined) return cached;
  let result: readonly [number, number, number, number] | null = parseColorValue(css.trim());
  if (result === null && typeof document !== "undefined") {
    if (colorCanvasContext === undefined) colorCanvasContext = document.createElement("canvas").getContext("2d");
    const context = colorCanvasContext;
    if (context !== null && context !== undefined) {
      const prior = context.fillStyle;
      context.fillStyle = css;
      const normalized = context.fillStyle;
      if (normalized !== prior || css === prior) result = parseColorValue(normalized);
    }
  }
  if (result === null) throw new Error(`Unsupported WebGL series color: ${css}`);
  parsedColors.set(css, result);
  return result;
}

function parseColorValue(css: string): readonly [number, number, number, number] | null {
  const hex = /^#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.exec(css)?.[1];
  if (hex !== undefined) {
    const digits = hex.length <= 4 ? [...hex].map((part) => part + part).join("") : hex;
    return [parseInt(digits.slice(0, 2), 16) / 255, parseInt(digits.slice(2, 4), 16) / 255, parseInt(digits.slice(4, 6), 16) / 255, digits.length === 8 ? parseInt(digits.slice(6, 8), 16) / 255 : 1];
  }
  const rgb = /^rgba?\(\s*([\d.]+)%?[,\s]+([\d.]+)%?[,\s]+([\d.]+)%?(?:\s*[,/]\s*([\d.]+)%?)?\s*\)$/i.exec(css);
  if (rgb !== null) {
    const percent = css.includes("%");
    const channel = (value: string): number => Math.max(0, Math.min(1, Number(value) / (percent ? 100 : 255)));
    const alphaValue = rgb[4] === undefined ? 1 : Number(rgb[4]) / (css.includes("/") && css.slice(css.indexOf("/")).includes("%") ? 100 : 1);
    return [channel(rgb[1]!), channel(rgb[2]!), channel(rgb[3]!), Math.max(0, Math.min(1, alphaValue))];
  }
  return null;
}
