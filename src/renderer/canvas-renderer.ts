import { PriceScale, TimeScale } from "../core/scales.js";
import { isCandleSeriesType } from "../core/candle-series.js";
import type { VisibleChartData, VisiblePaneData } from "../core/chart-model.js";
import type { SeriesSnapshot } from "../core/series-store.js";
import type { AxisLabelFormat, ChartDirection, ChartTheme, Candle, PriceScaleConfiguration, PriceScalePosition, SeriesPoint } from "../types.js";
import type { DrawingRenderItem, DrawingStyle } from "../drawings/types.js";
import type { PluginOverlayRenderItem } from "../extensions/types.js";
import { prepareCandleRenderPoints, type CandleRenderPoint } from "./candle-lod.js";

export interface RenderSize {
  width: number;
  height: number;
  devicePixelRatio: number;
}

export interface RenderOptions {
  locale: string;
  timeZone: string;
  pricePrecision: number;
  direction: ChartDirection;
  priceScale: PriceScaleConfiguration;
}

export interface PaneBounds {
  id: string;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface PlotBounds extends PaneBounds {
  volumeTop: number;
  volumeBottom: number;
}

export function getPaneBounds(width: number, height: number, panes: readonly VisiblePaneData[], axisPosition: PriceScalePosition = "left"): PaneBounds[] {
  const layout = panes.length === 0 ? [{ id: "main", preferredHeight: null, minHeight: 80, series: [] }] : panes;
  const left = axisPosition === "right" ? 12 : 68;
  const right = Math.max(left + 1, width - (axisPosition === "right" ? 68 : 12));
  const top = 14;
  const bottom = Math.max(top + 1, height - 30);
  const gap = layout.length > 1 ? 8 : 0;
  const available = Math.max(1, bottom - top - gap * (layout.length - 1));
  const main = layout.find((pane) => pane.id === "main") ?? layout[0]!;
  const nonMain = layout.filter((pane) => pane.id !== main.id);
  const minimumMain = main.minHeight ?? 80;
  const requestedNonMain = nonMain.reduce((sum, pane) => sum + Math.max(pane.preferredHeight ?? 140, pane.minHeight ?? 60), 0);
  const requestedTotal = minimumMain + requestedNonMain;
  const scale = requestedTotal > available ? available / Math.max(1, requestedTotal) : 1;
  const mainHeight = scale === 1
    ? Math.max(minimumMain, available - requestedNonMain)
    : minimumMain * scale;
  const heights = new Map<string, number>([[main.id, mainHeight]]);
  for (const pane of nonMain) {
    heights.set(pane.id, Math.max(pane.preferredHeight ?? 140, pane.minHeight ?? 60) * scale);
  }

  const bounds: PaneBounds[] = [];
  let cursor = top;
  for (const pane of layout) {
    const paneHeight = Math.max(1, heights.get(pane.id) ?? available / layout.length);
    bounds.push({ id: pane.id, left, right, top: cursor, bottom: cursor + paneHeight });
    cursor += paneHeight + gap;
  }
  return bounds;
}

/** Backwards-compatible main/volume bounds helper for interaction consumers. */
export function getPlotBounds(width: number, height: number, hasVolume = false): PlotBounds {
  const panes: VisiblePaneData[] = [
    { id: "main", preferredHeight: null, minHeight: 80, series: [] },
    ...(hasVolume ? [{ id: "volume", preferredHeight: 120, minHeight: 60, series: [] }] : []),
  ];
  const bounds = getPaneBounds(width, height, panes);
  const main = bounds[0] ?? { id: "main", left: 68, right: width - 12, top: 14, bottom: height - 30 };
  const volume = bounds.find((pane) => pane.id === "volume");
  return { ...main, volumeTop: volume?.top ?? main.bottom, volumeBottom: volume?.bottom ?? main.bottom };
}

export class CanvasRenderer {
  private readonly candleRenderCache = new WeakMap<readonly Candle[], { key: string; points: CandleRenderPoint[] }>();
  private overlayState: {
    data: VisibleChartData;
    size: RenderSize;
    theme: ChartTheme;
    options: RenderOptions;
    panes: PaneBounds[];
    timeScale: TimeScale;
    scales: Map<string, PriceScale>;
  } | null = null;
  private disposed = false;

  public constructor(private readonly canvas: HTMLCanvasElement) {}

  /** Drop retained frame state and release the canvas backing store. */
  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.overlayState = null;
    this.canvas.width = 0;
    this.canvas.height = 0;
  }

  public render(
    data: VisibleChartData,
    size: RenderSize,
    theme: ChartTheme,
    options: RenderOptions,
    crosshair: { x: number; y: number } | null,
    drawings: readonly DrawingRenderItem[] = [],
    selectedDrawingId: string | null = null,
    overlays: readonly PluginOverlayRenderItem[] = [],
    selectedDrawingIds: readonly string[] = [],
  ): void {
    if (this.disposed) return;
    const context = this.canvas.getContext("2d");
    if (context === null) throw new Error("CanvasRenderingContext2D is unavailable");
    const { width, height, devicePixelRatio } = size;
    context.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    context.clearRect(0, 0, width, height);
    context.fillStyle = theme.background;
    context.fillRect(0, 0, width, height);
    if (data.viewportStartTime === null || data.viewportEndTime === null || width <= 0 || height <= 0) {
      this.overlayState = null;
      return;
    }

    const panes = getPaneBounds(width, height, data.panes, options.priceScale.axisPosition);
    const timeScale = new TimeScale([data.viewportStartTime, data.viewportEndTime], { start: panes[0]?.left ?? 68, end: panes[0]?.right ?? width - 12 }, options.direction);
    const scales = new Map<string, PriceScale>();
    for (const pane of panes) {
      const paneData = data.panes.find((candidate) => candidate.id === pane.id);
      const series = paneData?.series ?? [];
      const scale = createPanePriceScale(series, pane, pane.id === "main" ? options.priceScale : undefined);
      scales.set(pane.id, scale);
      const axisLabelFormat = series.find((item) => item.style.axisLabelFormat !== undefined)?.style.axisLabelFormat;
      this.drawGrid(context, pane, scale, timeScale, theme, options, axisLabelFormat);
      context.save();
      context.beginPath();
      context.rect(pane.left, pane.top, pane.right - pane.left, pane.bottom - pane.top);
      context.clip();
      this.drawBandRegions(context, series, timeScale, scale, theme);
      for (const item of series) {
        if (item.style.visible === false) continue;
        if (item.type === "candlestick") {
          this.drawCandles(context, item.data.filter(isCandle), timeScale, scale, pane, theme, item.style, item.scaleReferencePrice);
        } else if (item.type === "ohlc") {
          this.drawOhlc(context, item.data.filter(isCandle), timeScale, scale, pane, theme, item.style, item.scaleReferencePrice);
        } else if (item.type === "hollow-candlestick") {
          this.drawHollowCandles(context, item.data.filter(isCandle), timeScale, scale, pane, theme, item.style, item.scaleReferencePrice);
        } else if (item.type === "heikin-ashi") {
          // Heikin-Ashi opens are derived from prior bars; keep its exact
          // presentation rather than inventing an aggregate candle formula.
          this.drawCandles(context, item.data.filter(isCandle), timeScale, scale, pane, theme, item.style, item.scaleReferencePrice, false);
        } else if (item.type === "line") {
          this.drawLine(context, item.data.filter(isPoint), timeScale, scale, pane, item.style.color ?? theme.upCandle, item.style.lineWidth ?? 2, item.scaleReferencePrice);
        } else if (item.type === "area") {
          this.drawArea(context, item.data.filter(isPoint), timeScale, scale, pane, item.style.color ?? theme.upCandle, item.style.fillColor, item.style.lineWidth ?? 2, item.scaleReferencePrice);
        } else if (item.type === "baseline") {
          this.drawBaseline(context, item.data.filter(isPoint), timeScale, scale, pane, theme, item.style, item.scaleReferencePrice);
        } else if (item.type === "volume" || item.type === "histogram") {
          this.drawHistogram(context, asPoints(item.data), timeScale, scale, pane, theme, item.style);
        }
      }
      context.restore();
      if (pane.id !== panes[panes.length - 1]?.id) this.drawPaneDivider(context, pane, theme);
    }
    const mainPane = panes.find((pane) => pane.id === "main") ?? panes[0];
    const mainData = data.panes.find((pane) => pane.id === mainPane?.id);
    if (mainPane !== undefined && mainData !== undefined) {
      const scale = scales.get(mainPane.id) ?? createPanePriceScale(mainData.series, mainPane, options.priceScale);
      this.drawCurrentPriceMarker(context, mainData.series, mainPane, scale, theme, options);
    }
    if (mainPane !== undefined && mainData !== undefined && drawings.length > 0) {
      const scale = scales.get(mainPane.id) ?? createPanePriceScale(mainData.series, mainPane, options.priceScale);
      const converter = {
        xForTime: (time: number) => timeScale.xForTime(time),
        yForPrice: (price: number) => scale.yForPrice(price),
        timeForX: (x: number) => timeScale.timeForX(x),
        priceForY: (y: number) => scale.priceForY(y),
      };
      this.drawDrawings(context, drawings, converter, mainPane, theme, selectedDrawingId, selectedDrawingIds);
    }
    if (mainPane !== undefined && overlays.length > 0) {
      const lastPane = panes[panes.length - 1] ?? mainPane;
      this.drawPluginOverlays(context, overlays, mainPane, lastPane, theme);
    }
    const lastPane = panes[panes.length - 1];
    if (lastPane !== undefined) this.drawTimeLabels(context, timeScale, lastPane.bottom, theme, options);
    this.overlayState = { data, size, theme, options, panes, timeScale, scales };
    if (crosshair !== null) this.renderCrosshair(crosshair);
  }

  /** Draw only the transient crosshair layer over an already rendered frame. */
  public renderCrosshair(crosshair: { x: number; y: number } | null): void {
    if (crosshair === null || this.overlayState === null) return;
    const { data, size, theme, options, panes, timeScale, scales } = this.overlayState;
    const context = this.canvas.getContext("2d");
    if (context === null) throw new Error("CanvasRenderingContext2D is unavailable");
    context.setTransform(size.devicePixelRatio, 0, 0, size.devicePixelRatio, 0, 0);
    this.drawCrosshair(context, crosshair, panes, theme);
    this.drawTooltip(context, data, timeScale, crosshair, panes, scales, theme, options);
  }

  private drawGrid(context: CanvasRenderingContext2D, pane: PaneBounds, scale: PriceScale, timeScale: TimeScale, theme: ChartTheme, options: RenderOptions, axisLabelFormat: AxisLabelFormat | undefined): void {
    context.strokeStyle = theme.grid;
    context.fillStyle = theme.text;
    context.lineWidth = 1;
    context.font = "11px system-ui, sans-serif";
    const axisOnRight = options.priceScale.axisPosition === "right";
    context.textAlign = axisOnRight ? "left" : "right";
    context.textBaseline = "middle";
    context.setLineDash([1, 4]);
    const maximumTickCount = pane.id === "main" ? options.priceScale.axisTickCount ?? 8 : 8;
    for (const tick of scale.getTicks(options.pricePrecision, maximumTickCount)) {
      const y = scale.yForPrice(tick.price);
      if (!Number.isFinite(y) || y < pane.top - 1 || y > pane.bottom + 1) continue;
      context.beginPath();
      context.moveTo(pane.left, y + 0.5);
      context.lineTo(pane.right, y + 0.5);
      context.stroke();
      if (pane.id !== "main" || options.priceScale.axisVisible) {
        context.fillText(axisLabelFormat === "compact" ? formatCompactAxisLabel(tick.price) : tick.label, axisOnRight ? pane.right + 8 : pane.left - 8, y);
      }
    }
    for (const tick of timeScale.getTicks({ locale: options.locale, timeZone: options.timeZone })) {
      const x = timeScale.xForTime(tick.time);
      if (!Number.isFinite(x) || x < pane.left - 1 || x > pane.right + 1) continue;
      context.beginPath();
      context.moveTo(Math.round(x) + 0.5, pane.top);
      context.lineTo(Math.round(x) + 0.5, pane.bottom);
      context.stroke();
    }
    context.setLineDash([]);
  }

  private drawCandles(context: CanvasRenderingContext2D, candles: readonly Candle[], timeScale: TimeScale, scale: PriceScale, pane: PaneBounds, theme: ChartTheme, style: SeriesSnapshot["style"], scaleReferencePrice?: number, applyLod = true): void {
    const renderCandles = this.getCandleRenderPoints(candles, timeScale, pane, applyLod);
    const xs = renderCandles.map((item) => item.x);
    const bodyWidth = getBodyWidth(xs);
    for (const item of renderCandles) {
      const candle = item.candle;
      const x = item.x;
      const openY = yForSeriesValue(scale, candle.open, scaleReferencePrice);
      const closeY = yForSeriesValue(scale, candle.close, scaleReferencePrice);
      const color = candle.close >= candle.open ? style.upColor ?? theme.upCandle : style.downColor ?? theme.downCandle;
      context.strokeStyle = color;
      context.fillStyle = color;
      context.lineWidth = 1;
      context.beginPath();
      context.moveTo(Math.round(x) + 0.5, yForSeriesValue(scale, candle.high, scaleReferencePrice));
      context.lineTo(Math.round(x) + 0.5, yForSeriesValue(scale, candle.low, scaleReferencePrice));
      context.stroke();
      context.fillRect(x - bodyWidth / 2, Math.min(openY, closeY), bodyWidth, Math.max(1, Math.abs(closeY - openY)));
    }
  }

  /**
   * LOD preparation scans the complete visible source domain. Cache the
   * display-only result while the immutable visible snapshot and transform are
   * unchanged so repeated fit/redraw frames do not rescan million-bar data.
   */
  private getCandleRenderPoints(candles: readonly Candle[], timeScale: TimeScale, pane: PaneBounds, applyLod: boolean): CandleRenderPoint[] {
    const first = candles[0];
    const last = candles.at(-1);
    if (first === undefined || last === undefined) return [];
    const key = [
      candles.length,
      pane.left,
      pane.right,
      applyLod ? 1 : 0,
      timeScale.xForTime(first.time),
      timeScale.xForTime(last.time),
    ].join(":");
    const cached = this.candleRenderCache.get(candles);
    if (cached?.key === key) return cached.points;
    const points = prepareCandleRenderPoints(candles, timeScale, pane, applyLod);
    this.candleRenderCache.set(candles, { key, points });
    return points;
  }

  private drawOhlc(context: CanvasRenderingContext2D, candles: readonly Candle[], timeScale: TimeScale, scale: PriceScale, pane: PaneBounds, theme: ChartTheme, style: SeriesSnapshot["style"], scaleReferencePrice?: number): void {
    const renderCandles = this.getCandleRenderPoints(candles, timeScale, pane, true);
    const xs = renderCandles.map((item) => item.x);
    const bodyWidth = getBodyWidth(xs);
    const tickWidth = Math.max(1, bodyWidth / 2);
    context.lineWidth = normalizeLineWidth(style.lineWidth ?? 1);
    for (const item of renderCandles) {
      const candle = item.candle;
      const x = Math.round(item.x) + 0.5;
      const color = candle.close >= candle.open ? style.upColor ?? style.color ?? theme.upCandle : style.downColor ?? style.color ?? theme.downCandle;
      context.strokeStyle = color;
      context.beginPath();
      context.moveTo(x, yForSeriesValue(scale, candle.high, scaleReferencePrice));
      context.lineTo(x, yForSeriesValue(scale, candle.low, scaleReferencePrice));
      context.moveTo(x - tickWidth, yForSeriesValue(scale, candle.open, scaleReferencePrice));
      context.lineTo(x, yForSeriesValue(scale, candle.open, scaleReferencePrice));
      context.moveTo(x, yForSeriesValue(scale, candle.close, scaleReferencePrice));
      context.lineTo(x + tickWidth, yForSeriesValue(scale, candle.close, scaleReferencePrice));
      context.stroke();
    }
  }

  private drawHollowCandles(context: CanvasRenderingContext2D, candles: readonly Candle[], timeScale: TimeScale, scale: PriceScale, pane: PaneBounds, theme: ChartTheme, style: SeriesSnapshot["style"], scaleReferencePrice?: number): void {
    const renderCandles = this.getCandleRenderPoints(candles, timeScale, pane, true);
    const xs = renderCandles.map((item) => item.x);
    const bodyWidth = getBodyWidth(xs);
    context.lineWidth = normalizeLineWidth(style.lineWidth ?? 1);
    for (const item of renderCandles) {
      const candle = item.candle;
      const x = item.x;
      const openY = yForSeriesValue(scale, candle.open, scaleReferencePrice);
      const closeY = yForSeriesValue(scale, candle.close, scaleReferencePrice);
      const up = candle.close >= candle.open;
      const color = up
        ? style.hollowUpColor ?? style.upColor ?? style.color ?? theme.upCandle
        : style.downColor ?? style.color ?? theme.downCandle;
      context.strokeStyle = color;
      context.beginPath();
      context.moveTo(Math.round(x) + 0.5, yForSeriesValue(scale, candle.high, scaleReferencePrice));
      context.lineTo(Math.round(x) + 0.5, yForSeriesValue(scale, candle.low, scaleReferencePrice));
      context.stroke();
      const top = Math.min(openY, closeY);
      const height = Math.max(1, Math.abs(closeY - openY));
      if (up) {
        context.strokeRect(x - bodyWidth / 2, top, bodyWidth, height);
      } else {
        context.fillStyle = color;
        context.fillRect(x - bodyWidth / 2, top, bodyWidth, height);
      }
    }
  }

  private drawLine(context: CanvasRenderingContext2D, points: readonly Exclude<SeriesPoint, Candle>[], timeScale: TimeScale, scale: PriceScale, pane: PaneBounds, color: string, lineWidth: number, scaleReferencePrice?: number): void {
    const renderPoints = downsampleLinePoints(points, timeScale, pane);
    context.strokeStyle = color;
    context.lineWidth = normalizeLineWidth(lineWidth);
    context.beginPath();
    renderPoints.forEach((point, index) => {
      const x = timeScale.xForTime(point.time);
      const y = yForSeriesValue(scale, point.value, scaleReferencePrice);
      if (index === 0) context.moveTo(x, y); else context.lineTo(x, y);
    });
    context.stroke();
  }

  private drawArea(context: CanvasRenderingContext2D, points: readonly Exclude<SeriesPoint, Candle>[], timeScale: TimeScale, scale: PriceScale, pane: PaneBounds, color: string, fillColor: string | undefined, lineWidth: number, scaleReferencePrice?: number): void {
    if (points.length === 0) return;
    context.beginPath();
    points.forEach((point, index) => {
      const x = timeScale.xForTime(point.time);
      const y = yForSeriesValue(scale, point.value, scaleReferencePrice);
      if (index === 0) context.moveTo(x, y); else context.lineTo(x, y);
    });
    const last = points[points.length - 1];
    const first = points[0];
    if (last !== undefined && first !== undefined) {
      const baseline = clampScaleY(yForSeriesValue(scale, 0, scaleReferencePrice), pane);
      context.lineTo(timeScale.xForTime(last.time), baseline);
      context.lineTo(timeScale.xForTime(first.time), baseline);
      context.closePath();
      context.fillStyle = fillColor ?? color;
      context.globalAlpha = 0.2;
      context.fill();
      context.globalAlpha = 1;
    }
    this.drawLine(context, points, timeScale, scale, pane, color, lineWidth, scaleReferencePrice);
  }

  private drawBaseline(context: CanvasRenderingContext2D, points: readonly Exclude<SeriesPoint, Candle>[], timeScale: TimeScale, scale: PriceScale, pane: PaneBounds, theme: ChartTheme, style: SeriesSnapshot["style"], scaleReferencePrice?: number): void {
    if (points.length === 0) return;
    const baseline = style.baseline ?? 0;
    const baselineY = clampScaleY(yForSeriesValue(scale, baseline, scaleReferencePrice), pane);
    const aboveColor = style.aboveColor ?? style.color ?? theme.upCandle;
    const belowColor = style.belowColor ?? style.color ?? theme.downCandle;
    const aboveFill = style.aboveFillColor ?? style.fillColor ?? aboveColor;
    const belowFill = style.belowFillColor ?? style.fillColor ?? belowColor;
    const aboveOpacity = normalizeOpacity(style.aboveFillOpacity ?? style.fillOpacity ?? 0.16);
    const belowOpacity = normalizeOpacity(style.belowFillOpacity ?? style.fillOpacity ?? 0.16);
    context.lineWidth = normalizeLineWidth(style.lineWidth ?? 2);

    const fillSegment = (color: string, opacity: number, fromY: number, toY: number, fromX: number, toX: number): void => {
      context.fillStyle = color;
      context.globalAlpha = opacity;
      context.beginPath();
      context.moveTo(fromX, baselineY);
      context.lineTo(fromX, fromY);
      context.lineTo(toX, toY);
      context.lineTo(toX, baselineY);
      context.closePath();
      context.fill();
      context.globalAlpha = 1;
    };

    for (let index = 0; index < points.length - 1; index += 1) {
      const from = points[index]!;
      const to = points[index + 1]!;
      const fromX = timeScale.xForTime(from.time);
      const toX = timeScale.xForTime(to.time);
      const fromY = yForSeriesValue(scale, from.value, scaleReferencePrice);
      const toY = yForSeriesValue(scale, to.value, scaleReferencePrice);
      const fromOffset = from.value - baseline;
      const toOffset = to.value - baseline;
      if ((fromOffset >= 0 && toOffset >= 0) || (fromOffset <= 0 && toOffset <= 0)) {
        fillSegment(fromOffset >= 0 ? aboveFill : belowFill, fromOffset >= 0 ? aboveOpacity : belowOpacity, fromY, toY, fromX, toX);
      } else {
        const ratio = Math.abs(fromOffset) / (Math.abs(fromOffset) + Math.abs(toOffset));
        const crossingX = fromX + (toX - fromX) * ratio;
        fillSegment(fromOffset > 0 ? aboveFill : belowFill, fromOffset > 0 ? aboveOpacity : belowOpacity, fromY, baselineY, fromX, crossingX);
        fillSegment(toOffset > 0 ? aboveFill : belowFill, toOffset > 0 ? aboveOpacity : belowOpacity, baselineY, toY, crossingX, toX);
      }
      context.strokeStyle = fromOffset >= 0 ? aboveColor : belowColor;
      context.beginPath();
      context.moveTo(fromX, fromY);
      context.lineTo(toX, toY);
      context.stroke();
      if ((fromOffset > 0 && toOffset < 0) || (fromOffset < 0 && toOffset > 0)) {
        context.strokeStyle = toOffset >= 0 ? aboveColor : belowColor;
        context.beginPath();
        context.moveTo(fromX + (toX - fromX) * (Math.abs(fromOffset) / (Math.abs(fromOffset) + Math.abs(toOffset))), baselineY);
        context.lineTo(toX, toY);
        context.stroke();
      }
    }
    context.strokeStyle = style.color ?? theme.crosshair;
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(pane.left, baselineY + 0.5);
    context.lineTo(pane.right, baselineY + 0.5);
    context.stroke();
  }

  private drawBandRegions(context: CanvasRenderingContext2D, series: readonly SeriesSnapshot[], timeScale: TimeScale, scale: PriceScale, theme: ChartTheme): void {
    const groups = new Map<string, { upper?: SeriesSnapshot; lower?: SeriesSnapshot }>();
    for (const item of series) {
      if (item.band === undefined) continue;
      const group = groups.get(item.band.group) ?? {};
      group[item.band.role] = item;
      groups.set(item.band.group, group);
    }

    context.save();
    for (const group of groups.values()) {
      if (group.upper === undefined || group.lower === undefined) continue;
      const upperSeries = group.upper;
      const lowerSeries = group.lower;
      const lowerByTime = new Map(lowerSeries.data.filter(isPoint).map((point) => [point.time, point.value]));
      const pairs = upperSeries.data
        .filter(isPoint)
        .map((point) => ({ upper: point, lower: lowerByTime.get(point.time) }))
        .filter((pair): pair is { upper: Exclude<SeriesPoint, Candle>; lower: number } => pair.lower !== undefined);
      if (pairs.length < 2) continue;

      context.beginPath();
      pairs.forEach((pair, index) => {
        const x = timeScale.xForTime(pair.upper.time);
        const y = yForSeriesValue(scale, pair.upper.value, upperSeries.scaleReferencePrice);
        if (index === 0) context.moveTo(x, y); else context.lineTo(x, y);
      });
      for (let index = pairs.length - 1; index >= 0; index -= 1) {
        const pair = pairs[index];
        if (pair === undefined) continue;
        context.lineTo(timeScale.xForTime(pair.upper.time), yForSeriesValue(scale, pair.lower, lowerSeries.scaleReferencePrice));
      }
      context.closePath();
      context.fillStyle = group.upper.style.fillColor
        ?? group.lower.style.fillColor
        ?? theme.bandFill
        ?? group.upper.style.color
        ?? theme.upCandle;
      context.globalAlpha = normalizeOpacity(
        group.upper.style.fillOpacity
        ?? group.lower.style.fillOpacity
        ?? theme.bandFillOpacity
        ?? 0.16,
      );
      context.fill();
    }
    context.restore();
  }

  private drawHistogram(context: CanvasRenderingContext2D, points: readonly Exclude<SeriesPoint, Candle>[], timeScale: TimeScale, scale: PriceScale, pane: PaneBounds, theme: ChartTheme, style: SeriesSnapshot["style"]): void {
    const bodyWidth = getBodyWidth(points.map((point) => timeScale.xForTime(point.time)));
    const baseline = clampScaleY(scale.yForPrice(0), pane);
    for (const point of points) {
      const y = scale.yForPrice(point.value);
      const color = "color" in point && point.color !== undefined
        ? point.color
        : point.value >= 0 ? style.upColor ?? style.color ?? theme.volumeUp : style.downColor ?? style.color ?? theme.volumeDown;
      context.fillStyle = color;
      context.fillRect(timeScale.xForTime(point.time) - bodyWidth / 2, Math.min(y, baseline), bodyWidth, Math.max(1, Math.abs(y - baseline)));
    }
  }

  private drawPaneDivider(context: CanvasRenderingContext2D, pane: PaneBounds, theme: ChartTheme): void {
    context.strokeStyle = theme.border;
    context.beginPath();
    context.moveTo(pane.left, pane.bottom + 4);
    context.lineTo(pane.right, pane.bottom + 4);
    context.stroke();
  }

  private drawDrawings(
    context: CanvasRenderingContext2D,
    drawings: readonly DrawingRenderItem[],
    converter: { xForTime(time: number): number; yForPrice(price: number): number },
    pane: PaneBounds,
    theme: ChartTheme,
    selectedDrawingId: string | null,
    selectedDrawingIds: readonly string[] = [],
  ): void {
    context.save();
    context.beginPath();
    context.rect(pane.left, pane.top, pane.right - pane.left, pane.bottom - pane.top);
    context.clip();
    for (const item of drawings) {
      const style = item.snapshot.style;
      const color = style.color ?? theme.crosshair;
      context.strokeStyle = color;
      context.fillStyle = style.fillColor ?? color;
      context.lineWidth = normalizeLineWidth(style.lineWidth ?? 1.5);
      context.globalAlpha = normalizeOpacity(style.opacity ?? 0.9);
      context.setLineDash(lineDash(style.lineStyle ?? style.borderStyle));
      for (const geometry of item.geometries) {
        if (geometry.kind === "line") {
          const geometryStyle = geometry.style;
          if (geometryStyle !== undefined) {
            context.strokeStyle = geometryStyle.color ?? color;
            context.lineWidth = normalizeLineWidth(geometryStyle.lineWidth ?? style.lineWidth ?? 1.5);
            context.globalAlpha = normalizeOpacity(geometryStyle.opacity ?? style.opacity ?? 0.9);
            context.setLineDash(lineDash(geometryStyle.lineStyle ?? style.lineStyle ?? style.borderStyle));
          }
          const line = extendDrawingLine(geometry.from, geometry.to, style, pane);
          context.beginPath();
          context.moveTo(line.from.x, line.from.y);
          context.lineTo(line.to.x, line.to.y);
          context.stroke();
          if (geometry.label !== undefined && style.showPrice !== false) {
            context.fillStyle = geometryStyle?.color ?? style.textColor ?? color;
            context.font = drawingTextFont(style, 11);
            context.textAlign = "left";
            context.textBaseline = "bottom";
            context.fillText(geometry.label, line.from.x + 4, line.from.y - 3);
          }
          if (style.showTime === true && item.snapshot.points[0] !== undefined) {
            context.fillStyle = geometryStyle?.color ?? style.textColor ?? color;
            context.font = drawingTextFont(style, 10);
            context.textAlign = "left";
            context.textBaseline = "top";
            context.fillText(new Date(item.snapshot.points[0].time).toISOString().slice(0, 16).replace("T", " "), line.from.x + 4, line.from.y + 3);
          }
          if (geometryStyle !== undefined) {
            context.strokeStyle = color;
            context.lineWidth = normalizeLineWidth(style.lineWidth ?? 1.5);
            context.globalAlpha = normalizeOpacity(style.opacity ?? 0.9);
            context.setLineDash(lineDash(style.lineStyle ?? style.borderStyle));
          }
        } else if (geometry.kind === "rectangle") {
          context.strokeRect(geometry.left, geometry.top, geometry.width, geometry.height);
          if (style.fillColor !== undefined) {
            context.save();
            context.globalAlpha = normalizeOpacity(style.fillOpacity ?? 0.14);
            context.fillRect(geometry.left, geometry.top, geometry.width, geometry.height);
            context.restore();
          }
        } else if (geometry.kind === "polyline") {
          if (geometry.points.length === 0) continue;
          context.beginPath();
          context.moveTo(geometry.points[0]!.x, geometry.points[0]!.y);
          for (const point of geometry.points.slice(1)) context.lineTo(point.x, point.y);
          if (geometry.closed === true) context.closePath();
          if (style.fillColor !== undefined && geometry.closed === true) {
            context.save();
            context.globalAlpha = normalizeOpacity(style.fillOpacity ?? 0.14);
            context.fill();
            context.restore();
          }
          context.stroke();
        } else if (geometry.kind === "ellipse") {
          context.beginPath();
          context.ellipse(geometry.cx, geometry.cy, Math.max(0.5, geometry.rx), Math.max(0.5, geometry.ry), 0, 0, Math.PI * 2);
          if (style.fillColor !== undefined) {
            context.save();
            context.globalAlpha = normalizeOpacity(style.fillOpacity ?? 0.14);
            context.fill();
            context.restore();
          }
          context.stroke();
        } else if (geometry.kind === "arc") {
          context.beginPath();
          context.arc(geometry.cx, geometry.cy, Math.max(0.5, geometry.radius), geometry.startAngle, geometry.endAngle);
          context.stroke();
        } else if (geometry.kind === "polygon") {
          if (geometry.points.length === 0) continue;
          context.beginPath();
          context.moveTo(geometry.points[0]!.x, geometry.points[0]!.y);
          for (const point of geometry.points.slice(1)) context.lineTo(point.x, point.y);
          context.closePath();
          if (geometry.fill !== false || style.fillColor !== undefined) {
            context.save();
            context.globalAlpha = normalizeOpacity(style.fillOpacity ?? 0.14);
            context.fill();
            context.restore();
          }
          context.stroke();
        } else if (geometry.kind === "sector") {
          context.beginPath();
          context.moveTo(geometry.cx, geometry.cy);
          context.arc(geometry.cx, geometry.cy, Math.max(0.5, geometry.radius), geometry.startAngle, geometry.endAngle);
          context.closePath();
          context.save();
          context.globalAlpha = normalizeOpacity(style.fillOpacity ?? 0.14);
          context.fill();
          context.restore();
          context.stroke();
        } else if (geometry.kind === "quadratic") {
          context.beginPath();
          context.moveTo(geometry.from.x, geometry.from.y);
          context.quadraticCurveTo(geometry.control.x, geometry.control.y, geometry.to.x, geometry.to.y);
          context.stroke();
        } else if (geometry.kind === "cubic") {
          context.beginPath();
          context.moveTo(geometry.from.x, geometry.from.y);
          context.bezierCurveTo(geometry.control1.x, geometry.control1.y, geometry.control2.x, geometry.control2.y, geometry.to.x, geometry.to.y);
          context.stroke();
        } else if (geometry.kind === "histogram") {
          context.save();
          context.globalAlpha = normalizeOpacity(style.fillOpacity ?? style.opacity ?? 0.75);
          context.fillRect(geometry.x, geometry.y, geometry.width, geometry.height);
          context.restore();
          if (geometry.label !== undefined) {
            context.fillStyle = style.textColor ?? color;
            context.font = "10px system-ui, sans-serif";
            context.fillText(geometry.label, geometry.x + 3, geometry.y + 12);
          }
        } else if (geometry.kind === "table") {
          context.strokeRect(geometry.x, geometry.y, geometry.width, geometry.height);
          const rowCount = Math.max(1, geometry.rows.length);
          const columnCount = Math.max(1, geometry.rows.reduce((max, row) => Math.max(max, row.length), 0));
          const rowHeight = geometry.height / rowCount;
          const columnWidth = geometry.width / columnCount;
          context.beginPath();
          for (let row = 1; row < rowCount; row += 1) {
            context.moveTo(geometry.x, geometry.y + row * rowHeight);
            context.lineTo(geometry.x + geometry.width, geometry.y + row * rowHeight);
          }
          for (let column = 1; column < columnCount; column += 1) {
            context.moveTo(geometry.x + column * columnWidth, geometry.y);
            context.lineTo(geometry.x + column * columnWidth, geometry.y + geometry.height);
          }
          context.stroke();
          context.fillStyle = style.textColor ?? color;
          context.font = drawingTextFont(style, 11);
          context.textBaseline = "middle";
          for (let row = 0; row < geometry.rows.length; row += 1) {
            for (let column = 0; column < (geometry.rows[row]?.length ?? 0); column += 1) {
              context.fillText(geometry.rows[row]![column] ?? "", geometry.x + column * columnWidth + 4, geometry.y + row * rowHeight + rowHeight / 2);
            }
          }
        } else if (geometry.kind === "image") {
          context.strokeRect(geometry.x, geometry.y, geometry.width, geometry.height);
          // Rendering remains deterministic in SSR/test environments. Browsers can opt in to
          // loading the source without making the drawing engine depend on DOM globals.
          const ImageCtor = typeof Image === "undefined" ? undefined : Image;
          if (ImageCtor !== undefined && geometry.source.length > 0) {
            const image = new ImageCtor();
            image.onload = () => {
              if (!this.disposed) context.drawImage(image, geometry.x, geometry.y, geometry.width, geometry.height);
            };
            image.src = geometry.source;
          }
        } else {
          context.fillStyle = style.textColor ?? color;
          context.font = drawingTextFont(style, 13);
          context.textAlign = style.textStyle?.horizontalAlign ?? "left";
          context.textBaseline = style.textStyle?.verticalAlign === "middle" ? "middle" : style.textStyle?.verticalAlign === "bottom" ? "bottom" : "top";
          context.fillText(geometry.text, geometry.x, geometry.y);
        }
      }
      if (item.snapshot.id === selectedDrawingId || selectedDrawingIds.includes(item.snapshot.id)) {
        context.fillStyle = style.textColor ?? color;
        for (const point of item.snapshot.points) {
          context.beginPath();
          context.arc(converter.xForTime(point.time), converter.yForPrice(point.price), 4, 0, Math.PI * 2);
          context.fill();
        }
      }
    }
    context.globalAlpha = 1;
    context.setLineDash([]);
    context.restore();
  }

  private drawPluginOverlays(
    context: CanvasRenderingContext2D,
    overlays: readonly PluginOverlayRenderItem[],
    firstPane: PaneBounds,
    lastPane: PaneBounds,
    theme: ChartTheme,
  ): void {
    context.save();
    context.beginPath();
    context.rect(firstPane.left, firstPane.top, firstPane.right - firstPane.left, lastPane.bottom - firstPane.top);
    context.clip();
    for (const overlay of overlays) {
      for (const command of overlay.commands) {
        context.globalAlpha = normalizeOpacity(command.alpha ?? 1);
        if (command.kind === "line") {
          context.setLineDash(command.dash === undefined ? [] : [...command.dash]);
          context.strokeStyle = command.color ?? theme.crosshair;
          context.lineWidth = normalizeLineWidth(command.lineWidth ?? 1.5);
          context.beginPath();
          context.moveTo(command.from.x, command.from.y);
          context.lineTo(command.to.x, command.to.y);
          context.stroke();
        } else if (command.kind === "rectangle") {
          context.setLineDash([]);
          context.strokeStyle = command.color ?? theme.crosshair;
          context.fillStyle = command.fillColor ?? "transparent";
          context.lineWidth = normalizeLineWidth(command.lineWidth ?? 1.5);
          if (command.fillColor !== undefined) context.fillRect(command.left, command.top, command.width, command.height);
          context.strokeRect(command.left, command.top, command.width, command.height);
        } else {
          context.setLineDash([]);
          context.fillStyle = command.color ?? theme.text;
          context.font = command.font ?? "12px system-ui, sans-serif";
          context.textAlign = "left";
          context.textBaseline = "top";
          context.fillText(command.text, command.x, command.y);
        }
      }
    }
    context.globalAlpha = 1;
    context.setLineDash([]);
    context.restore();
  }

  private drawCurrentPriceMarker(
    context: CanvasRenderingContext2D,
    series: readonly SeriesSnapshot[],
    pane: PaneBounds,
    scale: PriceScale,
    theme: ChartTheme,
    options: RenderOptions,
  ): void {
    const primary = series.find((item) => item.style.visible !== false && isCandleSeriesType(item.type) && item.data.some(isCandle));
    if (primary === undefined) return;
    let lastCandle: Candle | undefined;
    for (const point of primary.data) {
      if (isCandle(point)) lastCandle = point;
    }
    if (lastCandle === undefined) return;
    const y = yForSeriesValue(scale, lastCandle.close, primary.scaleReferencePrice);
    if (!Number.isFinite(y) || y < pane.top - 1 || y > pane.bottom + 1) return;

    const axisOnRight = options.priceScale.axisPosition === "right";
    const color = lastCandle.close >= lastCandle.open ? primary.style.upColor ?? theme.upCandle : primary.style.downColor ?? theme.downCandle;
    const label = scale.formatPrice(displayValueForSeries(scale, lastCandle.close, primary.scaleReferencePrice), options.pricePrecision);
    context.save();
    context.font = "11px system-ui, sans-serif";
    context.textBaseline = "middle";
    context.textAlign = "left";
    // Keep the price pill wide enough for the compact two-sided padding used
    // by professional chart axes while preserving the label's tabular text.
    const labelWidth = context.measureText(label).width + 16;
    const labelHeight = 18;
    const labelX = axisOnRight ? pane.right + 2 : pane.left - labelWidth - 2;
    const labelY = Math.max(pane.top, Math.min(pane.bottom - labelHeight, y - labelHeight / 2));
    context.globalAlpha = 0.78;
    context.strokeStyle = color;
    context.lineWidth = 1;
    context.setLineDash([3, 3]);
    context.beginPath();
    context.moveTo(pane.left, Math.round(y) + 0.5);
    context.lineTo(pane.right, Math.round(y) + 0.5);
    context.stroke();
    context.setLineDash([]);
    context.globalAlpha = 1;
    context.fillStyle = color;
    context.fillRect(labelX, labelY, labelWidth, labelHeight);
    context.fillStyle = "#ffffff";
    context.fillText(label, labelX + 6, labelY + labelHeight / 2);
    context.restore();
  }

  private drawTimeLabels(context: CanvasRenderingContext2D, timeScale: TimeScale, y: number, theme: ChartTheme, options: RenderOptions): void {
    context.fillStyle = theme.text;
    context.font = "12px system-ui, sans-serif";
    context.textAlign = "center";
    context.textBaseline = "top";
    const ticks = timeScale.getTicks({ locale: options.locale, timeZone: options.timeZone })
      .map((tick) => ({ ...tick, x: timeScale.xForTime(tick.time) }))
      .sort((left, right) => left.x - right.x);
    let rightmostLabel = Number.NEGATIVE_INFINITY;
    for (const tick of ticks) {
      const width = context.measureText(tick.label).width;
      const left = tick.x - width / 2;
      if (left < rightmostLabel + 8) continue;
      context.fillText(tick.label, tick.x, y + 8);
      rightmostLabel = tick.x + width / 2;
    }
  }

  private drawCrosshair(context: CanvasRenderingContext2D, crosshair: { x: number; y: number }, panes: readonly PaneBounds[], theme: ChartTheme): void {
    const first = panes[0];
    const last = panes[panes.length - 1];
    if (first === undefined || last === undefined) return;
    context.save();
    context.beginPath();
    context.rect(first.left, first.top, first.right - first.left, last.bottom - first.top);
    context.clip();
    context.strokeStyle = theme.crosshair;
    context.setLineDash([4, 4]);
    context.beginPath();
    context.moveTo(Math.round(crosshair.x) + 0.5, first.top);
    context.lineTo(Math.round(crosshair.x) + 0.5, last.bottom);
    const activePane = panes.find((pane) => crosshair.y >= pane.top && crosshair.y <= pane.bottom);
    if (activePane !== undefined) {
      context.moveTo(activePane.left, Math.round(crosshair.y) + 0.5);
      context.lineTo(activePane.right, Math.round(crosshair.y) + 0.5);
    }
    context.stroke();
    context.setLineDash([]);
    context.restore();
  }

  private drawTooltip(context: CanvasRenderingContext2D, data: VisibleChartData, timeScale: TimeScale, crosshair: { x: number; y: number }, panes: readonly PaneBounds[], scales: ReadonlyMap<string, PriceScale>, theme: ChartTheme, options: RenderOptions): void {
    const time = nearestTime(data.times, timeScale.timeForX(crosshair.x));
    if (time === null) return;
    const formatter = new Intl.DateTimeFormat(options.locale, { dateStyle: "short", timeStyle: "short", timeZone: options.timeZone });
    const lines = [formatter.format(new Date(time))];
    for (const series of data.series) {
      const value = series.data.find((point) => point.time === time);
      if (value === undefined) continue;
      const scale = scales.get(series.paneId);
      const rawPrice = isCandle(value) ? value.close : value.value;
      const displayPrice = scale === undefined
        ? rawPrice
        : displayValueForSeries(scale, rawPrice, series.scaleReferencePrice);
      const text = scale?.formatPrice(displayPrice, options.pricePrecision) ?? displayPrice.toFixed(options.pricePrecision);
      lines.push(`${series.title ?? series.id}: ${text}`);
    }
    const activePane = panes.find((pane) => crosshair.y >= pane.top && crosshair.y <= pane.bottom) ?? panes[0];
    if (activePane === undefined) return;
    const boxWidth = Math.min(240, Math.max(120, ...lines.map((line) => context.measureText(line).width + 20)));
    const boxHeight = lines.length * 16 + 12;
    const x = crosshair.x + boxWidth + 8 < activePane.right ? crosshair.x + 8 : crosshair.x - boxWidth - 8;
    const y = Math.max(activePane.top, Math.min(activePane.bottom - boxHeight, crosshair.y - boxHeight - 8));
    context.fillStyle = theme.background;
    context.globalAlpha = 0.94;
    context.fillRect(x, y, boxWidth, boxHeight);
    context.globalAlpha = 1;
    context.strokeStyle = theme.border;
    context.strokeRect(x, y, boxWidth, boxHeight);
    context.fillStyle = theme.text;
    context.textAlign = "left";
    context.textBaseline = "top";
    lines.forEach((line, index) => context.fillText(line, x + 8, y + 6 + index * 16));
  }
}

/** Shared pane scale factory used by rendering and chart interaction contexts. */
export function createPanePriceScale(
  series: readonly SeriesSnapshot[],
  pane: PaneBounds,
  configuration?: PriceScaleConfiguration,
): PriceScale {
  const priceSeries = configuration === undefined
    ? series
    : series.filter((item) => item.type !== "volume" && item.type !== "histogram");
  const scaleSeries = configuration?.scalePriceChartOnly === true
    ? priceSeries.filter((item) => item.type === "candlestick" || item.type === "ohlc" || item.type === "hollow-candlestick" || item.type === "heikin-ashi")
    : priceSeries;
  const derivedRange = getPaneRange(scaleSeries.length > 0 ? scaleSeries : priceSeries, configuration?.scalePriceChartOnly === true, configuration);
  const range = configuration?.autoScale === false && configuration.range !== undefined
    ? configuration.range
    : derivedRange;
  return new PriceScale(range.min, range.max, { start: pane.top, end: pane.bottom }, configuration ?? {});
}

export function getPriceRange(series: readonly SeriesSnapshot[]): { min: number; max: number } {
  return getPaneRange(series.filter((item) => item.type !== "volume" && item.type !== "histogram"));
}

function yForSeriesValue(scale: PriceScale, value: number, scaleReferencePrice: number | undefined): number {
  if (scaleReferencePrice !== undefined && (scale.mode === "percentage" || scale.mode === "indexed")) {
    const normalized = scale.mode === "percentage"
      ? ((value / scaleReferencePrice) - 1) * 100
      : (value / scaleReferencePrice) * 100;
    return scale.yForScaleValue(normalized);
  }
  return scale.yForPrice(value);
}

function displayValueForSeries(scale: PriceScale, value: number, scaleReferencePrice: number | undefined): number {
  if (scaleReferencePrice !== undefined && (scale.mode === "percentage" || scale.mode === "indexed")) {
    const normalized = scale.mode === "percentage"
      ? ((value / scaleReferencePrice) - 1) * 100
      : (value / scaleReferencePrice) * 100;
    return scale.priceForScaleValue(normalized);
  }
  return value;
}

export function getPaneScaleRange(series: readonly SeriesSnapshot[], configuration?: PriceScaleConfiguration): { min: number; max: number } {
  const priceSeries = configuration === undefined
    ? series
    : series.filter((item) => item.type !== "volume" && item.type !== "histogram");
  const scaleSeries = configuration?.scalePriceChartOnly === true
    ? priceSeries.filter((item) => item.type === "candlestick" || item.type === "ohlc" || item.type === "hollow-candlestick" || item.type === "heikin-ashi")
    : priceSeries;
  return getPaneRange(scaleSeries.length > 0 ? scaleSeries : priceSeries, configuration?.scalePriceChartOnly === true, configuration);
}

function getPaneRange(series: readonly SeriesSnapshot[], includeHidden = false, configuration?: PriceScaleConfiguration): { min: number; max: number } {
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const item of series) {
    if (!includeHidden && item.style.visible === false) continue;
    if (item.type === "baseline" && item.style.baseline !== undefined && Number.isFinite(item.style.baseline)) {
      const baseline = comparableRawValue(item.style.baseline, item.scaleReferencePrice, configuration);
      min = Math.min(min, baseline);
      max = Math.max(max, baseline);
    }
    for (const point of item.data) {
      if (isCandle(point)) {
        min = Math.min(min, comparableRawValue(point.low, item.scaleReferencePrice, configuration));
        max = Math.max(max, comparableRawValue(point.high, item.scaleReferencePrice, configuration));
      } else {
        min = Math.min(min, comparableRawValue(point.value, item.scaleReferencePrice, configuration));
        max = Math.max(max, comparableRawValue(point.value, item.scaleReferencePrice, configuration));
      }
    }
  }
  if (!Number.isFinite(min) || !Number.isFinite(max)) return { min: 0, max: 1 };
  if (min === max) return { min: min - 0.5, max: max + 0.5 };
  return { min, max };
}

function comparableRawValue(value: number, seriesReferencePrice: number | undefined, configuration: PriceScaleConfiguration | undefined): number {
  if (seriesReferencePrice === undefined || configuration?.referencePrice === undefined || (configuration.mode !== "percentage" && configuration.mode !== "indexed")) return value;
  if (!Number.isFinite(seriesReferencePrice) || seriesReferencePrice <= 0 || !Number.isFinite(configuration.referencePrice) || configuration.referencePrice <= 0) return value;
  const normalized = configuration.mode === "percentage"
    ? ((value / seriesReferencePrice) - 1) * 100
    : (value / seriesReferencePrice) * 100;
  return configuration.mode === "percentage"
    ? (normalized / 100 + 1) * configuration.referencePrice
    : normalized / 100 * configuration.referencePrice;
}

function getBodyWidth(xs: readonly number[]): number {
  let spacing = 12;
  if (xs.length > 1) {
    spacing = Number.POSITIVE_INFINITY;
    for (let index = 1; index < xs.length; index += 1) {
      const current = xs[index];
      const previous = xs[index - 1];
      if (current !== undefined && previous !== undefined) spacing = Math.min(spacing, Math.abs(current - previous));
    }
    if (!Number.isFinite(spacing)) spacing = 12;
  }
  return Math.max(1, Math.min(18, spacing * 0.7));
}

function formatCompactAxisLabel(value: number): string {
  if (!Number.isFinite(value)) return "";
  const sign = value < 0 ? "-" : "";
  const absolute = Math.abs(value);
  if (absolute >= 1_000_000_000) return `${sign}${(absolute / 1_000_000_000).toFixed(2)}B`;
  if (absolute >= 1_000_000) return `${sign}${(absolute / 1_000_000).toFixed(2)}M`;
  if (absolute >= 1_000) return `${sign}${(absolute / 1_000).toFixed(2)}K`;
  return `${sign}${absolute.toFixed(2)}`;
}

function normalizeLineWidth(value: number): number {
  return Number.isFinite(value) ? Math.max(1, Math.min(8, value)) : 2;
}

function normalizeOpacity(value: number): number {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0.16;
}

function drawingTextFont(style: DrawingStyle, fallbackSize: number): string {
  const textStyle = style.textStyle;
  const italic = textStyle?.italic === true ? "italic " : "";
  const weight = textStyle?.fontWeight ?? (textStyle?.bold === true ? "bold" : "normal");
  const size = textStyle?.fontSize ?? fallbackSize;
  const family = textStyle?.fontFamily ?? "system-ui, sans-serif";
  return `${italic}${weight} ${size}px ${family}`;
}

function extendDrawingLine(
  from: { readonly x: number; readonly y: number },
  to: { readonly x: number; readonly y: number },
  style: DrawingStyle,
  pane: PaneBounds,
): { from: { x: number; y: number }; to: { x: number; y: number } } {
  if (style.extendLeft !== true && style.extendRight !== true) return { from, to };
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) < 1e-9) {
    return {
      from: style.extendLeft === true || style.extendRight === true ? { x: from.x, y: pane.top } : from,
      to: style.extendLeft === true || style.extendRight === true ? { x: from.x, y: pane.bottom } : to,
    };
  }
  const atX = (x: number) => ({ x, y: from.y + (x - from.x) * dy / dx });
  const left = atX(pane.left);
  const right = atX(pane.right);
  const increasing = from.x <= to.x;
  const start = increasing ? from : to;
  const end = increasing ? to : from;
  const nextStart = style.extendLeft === true ? left : start;
  const nextEnd = style.extendRight === true ? right : end;
  return increasing ? { from: nextStart, to: nextEnd } : { from: nextEnd, to: nextStart };
}

function lineDash(style: "solid" | "dashed" | "dotted" | "dash-dot" | undefined): number[] {
  if (style === "dashed") return [8, 5];
  if (style === "dotted") return [2, 4];
  if (style === "dash-dot") return [8, 4, 2, 4];
  return [];
}

function clampScaleY(value: number, pane: PaneBounds): number {
  return Number.isFinite(value) ? Math.max(pane.top, Math.min(pane.bottom, value)) : pane.bottom;
}

function downsampleLinePoints(
  points: readonly Exclude<SeriesPoint, Candle>[],
  timeScale: TimeScale,
  pane: PaneBounds,
): readonly Exclude<SeriesPoint, Candle>[] {
  const maxPoints = Math.max(512, Math.min(4_096, Math.floor((pane.right - pane.left) * 4)));
  if (points.length <= maxPoints) return points;
  interface Bucket {
    first: number;
    last: number;
    minimum: number;
    maximum: number;
    minimumValue: number;
    maximumValue: number;
  }
  const buckets = new Map<number, Bucket>();
  const width = Math.max(1, pane.right - pane.left);
  for (let index = 0; index < points.length; index += 1) {
    const point = points[index]!;
    const x = timeScale.xForTime(point.time);
    const bucketIndex = Math.max(0, Math.min(Math.ceil(width) - 1, Math.floor(x - pane.left)));
    const bucket = buckets.get(bucketIndex);
    if (bucket === undefined) {
      buckets.set(bucketIndex, { first: index, last: index, minimum: index, maximum: index, minimumValue: point.value, maximumValue: point.value });
      continue;
    }
    bucket.last = index;
    if (point.value < bucket.minimumValue) {
      bucket.minimum = index;
      bucket.minimumValue = point.value;
    }
    if (point.value > bucket.maximumValue) {
      bucket.maximum = index;
      bucket.maximumValue = point.value;
    }
  }
  const selected = new Set<number>();
  for (const bucket of buckets.values()) {
    selected.add(bucket.first);
    selected.add(bucket.minimum);
    selected.add(bucket.maximum);
    selected.add(bucket.last);
  }
  return [...selected].sort((left, right) => left - right).map((index) => points[index]!);
}

function isCandle(point: SeriesPoint): point is Candle {
  return "open" in point && "high" in point && "low" in point && "close" in point;
}

function isPoint(point: SeriesPoint): point is Exclude<SeriesPoint, Candle> {
  return !isCandle(point);
}

function asPoints(points: readonly SeriesPoint[]): readonly Exclude<SeriesPoint, Candle>[] {
  return points as readonly Exclude<SeriesPoint, Candle>[];
}

function nearestTime(times: readonly number[], target: number): number | null {
  if (times.length === 0 || !Number.isFinite(target)) return null;
  return times.reduce((nearest, time) => Math.abs(time - target) < Math.abs(nearest - target) ? time : nearest, times[0] ?? target);
}
