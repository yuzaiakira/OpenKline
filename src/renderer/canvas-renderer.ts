import type { SeriesSnapshot } from "../core/series-store.js";
import type { PriceScale, TimeScale } from "../core/scales.js";
import type { AxisLabelFormat, ChartTheme, Candle, SeriesPoint } from "../types.js";
import { prepareCandleRenderPoints, preparePointBandRenderPairs, preparePointRenderPoints, type CandleLodSource, type CandleRenderPoint, type PointLodSource, type PointRenderPoint } from "./candle-lod.js";
import { getSeriesSnapshotExperimentalMode, getSeriesSnapshotSource } from "../core/series-store.js";
import type { PaneBounds } from "../core/chart-coordinates.js";
import type { ChartCoordinateSystem } from "../core/chart-coordinates.js";
import type { ChartRenderer, CurrentPriceMarker, RendererDataSnapshot, RendererFrame, RendererOverlayFrame, RenderOptions } from "./contract.js";
import { CanvasAnnotationPainter } from "./canvas-annotation-painter.js";
import { fitCanvasLabelToBounds, normalizeLineWidth, normalizeOpacity } from "./canvas-paint-utils.js";

export class CanvasRenderer implements ChartRenderer {
  public readonly capabilities = {
    backend: "canvas2d",
    seriesTypes: ["candlestick", "ohlc", "hollow-candlestick", "heikin-ashi", "line", "area", "baseline", "volume", "histogram"],
    panes: true,
    drawings: true,
    pluginOverlays: true,
    crosshair: true,
    tooltips: true,
    devicePixelRatio: true,
    partialCrosshair: true,
  } as const;
  private readonly candleRenderCache = new WeakMap<readonly Candle[], { key: string; points: CandleRenderPoint[] }>();
  private readonly pointRenderCache = new WeakMap<readonly SeriesPoint[], { key: string; points: readonly PointRenderPoint<Exclude<SeriesPoint, Candle>>[] }>();
  private readonly annotations = new CanvasAnnotationPainter(() => this.disposed);
  private overlayState: {
    revision: number;
    data: RendererDataSnapshot;
    size: { width: number; height: number; devicePixelRatio: number };
    theme: ChartTheme;
    options: RenderOptions;
    coordinates: ChartCoordinateSystem;
  } | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private baseFrame: ImageData | null = null;
  private baseFrameWidth = 0;
  private baseFrameHeight = 0;
  private tooltipDateFormatter: { key: string; formatter: Intl.DateTimeFormat } | null = null;
  private theme: ChartTheme | null = null;
  private disposed = false;

  public constructor(private readonly layer: "full" | "backdrop" | "foreground" = "full") {}

  public mount(host: HTMLElement, options: { size: { width: number; height: number; devicePixelRatio: number }; theme: ChartTheme; role: "img"; accessibilityLabel: string }): HTMLElement {
    if (this.disposed) throw new Error("Cannot mount a disposed renderer");
    if (this.canvas !== null) throw new Error("Renderer is already mounted");
    const canvas = document.createElement("canvas");
    canvas.setAttribute("role", options.role);
    canvas.setAttribute("aria-label", options.accessibilityLabel);
    canvas.tabIndex = 0;
    canvas.style.display = "block";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.touchAction = "none";
    if (this.layer !== "full") {
      canvas.style.position = "absolute";
      canvas.style.inset = "0";
      canvas.style.pointerEvents = "none";
      canvas.tabIndex = -1;
      canvas.setAttribute("aria-hidden", "true");
      canvas.removeAttribute("role");
      canvas.removeAttribute("aria-label");
    }
    host.appendChild(canvas);
    this.canvas = canvas;
    this.theme = options.theme;
    this.resize(options.size);
    return canvas;
  }

  public resize(size: { width: number; height: number; devicePixelRatio: number }): void {
    const canvas = this.canvas;
    if (canvas === null || this.disposed) return;
    const pixelWidth = Math.max(1, Math.floor(size.width * size.devicePixelRatio));
    const pixelHeight = Math.max(1, Math.floor(size.height * size.devicePixelRatio));
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    this.baseFrame = null;
  }

  public setTheme(theme: ChartTheme): void {
    this.theme = theme;
  }

  public setAccessibilityLabel(label: string): void {
    this.canvas?.setAttribute("aria-label", label);
  }

  public setCursor(cursor: string): void {
    if (this.canvas !== null) this.canvas.style.cursor = cursor;
  }

  /** Drop retained frame state and release the canvas backing store. */
  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.annotations.dispose();
    this.overlayState = null;
    this.baseFrame = null;
    this.baseFrameWidth = 0;
    this.baseFrameHeight = 0;
    this.tooltipDateFormatter = null;
    if (this.canvas !== null) {
      this.canvas.width = 0;
      this.canvas.height = 0;
      this.canvas.remove();
      this.canvas = null;
    }
  }

  public render(frame: RendererFrame): void {
    const canvas = this.canvas;
    if (this.disposed || canvas === null) return;
    const { scene, crosshair } = frame;
    this.annotations.beginFrame(frame.revision);
    const { data, options } = scene;
    const theme = this.theme ?? scene.theme;
    const { width, height, devicePixelRatio } = scene.coordinates.size;
    const context = canvas.getContext("2d");
    if (context === null) throw new Error("CanvasRenderingContext2D is unavailable");
    context.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    context.clearRect(0, 0, width, height);
    if (this.layer !== "foreground") {
      context.fillStyle = theme.background;
      context.fillRect(0, 0, width, height);
    }
    if (data.viewportStartTime === null || data.viewportEndTime === null || width <= 0 || height <= 0) {
      this.overlayState = null;
      this.baseFrame = null;
      return;
    }

    const coordinates = scene.coordinates;
    const panes = scene.clipPanes;
    const timeScale = coordinates.timeScale;
    if (timeScale === null) {
      this.overlayState = null;
      this.baseFrame = null;
      return;
    }
    const scales = coordinates.priceScales;
    for (const pane of panes) {
      const paneData = data.panes.find((candidate) => candidate.id === pane.id);
      const series = paneData?.series ?? [];
      const scale = scales.get(pane.id);
      if (scale === undefined) continue;
      const axisLabelFormat = series.find((item) => item.style.axisLabelFormat !== undefined)?.style.axisLabelFormat;
      if (this.layer !== "foreground") this.drawGrid(context, pane, scale, timeScale, theme, options, axisLabelFormat, devicePixelRatio);
      context.save();
      context.beginPath();
      context.rect(pane.left, pane.top, pane.right - pane.left, pane.bottom - pane.top);
      context.clip();
      if (this.layer === "full") this.drawBandRegions(context, series, timeScale, scale, pane, theme, scene.seriesBreaks);
      for (const item of this.layer === "full" ? series : []) {
        if (item.style.visible === false) continue;
        if (item.type === "candlestick") {
          this.drawCandles(context, item.data as readonly Candle[], timeScale, scale, pane, theme, item.style, item.scaleReferencePrice, true, getCandleLodSource(item), getSeriesSnapshotExperimentalMode(item), devicePixelRatio);
        } else if (item.type === "ohlc") {
          this.drawOhlc(context, item.data as readonly Candle[], timeScale, scale, pane, theme, item.style, item.scaleReferencePrice, getCandleLodSource(item), devicePixelRatio);
        } else if (item.type === "hollow-candlestick") {
          this.drawHollowCandles(context, item.data as readonly Candle[], timeScale, scale, pane, theme, item.style, item.scaleReferencePrice, getCandleLodSource(item), devicePixelRatio);
        } else if (item.type === "heikin-ashi") {
          // Aggregate only the already-derived display bars. Source candles and
          // the Heikin-Ashi calculation remain untouched.
          this.drawCandles(context, item.data as readonly Candle[], timeScale, scale, pane, theme, item.style, item.scaleReferencePrice, true, getCandleLodSource(item), getSeriesSnapshotExperimentalMode(item), devicePixelRatio);
        } else if (item.type === "line") {
          this.drawLine(context, item.data as readonly Exclude<SeriesPoint, Candle>[], timeScale, scale, pane, item.style.color ?? theme.upCandle, item.style.lineWidth ?? 2, item.scaleReferencePrice, getPointLodSource(item), scene.seriesBreaks.get(item.id), getSeriesSnapshotExperimentalMode(item), devicePixelRatio);
        } else if (item.type === "area") {
          this.drawArea(context, item.data as readonly Exclude<SeriesPoint, Candle>[], timeScale, scale, pane, item.style.color ?? theme.upCandle, item.style.fillColor, item.style.lineWidth ?? 2, item.scaleReferencePrice, getPointLodSource(item));
        } else if (item.type === "baseline") {
          this.drawBaseline(context, item.data as readonly Exclude<SeriesPoint, Candle>[], timeScale, scale, pane, theme, item.style, item.scaleReferencePrice, getPointLodSource(item));
        } else if (item.type === "volume" || item.type === "histogram") {
          this.drawHistogram(context, item.data as readonly Exclude<SeriesPoint, Candle>[], timeScale, scale, pane, theme, item.style, getPointLodSource(item));
        }
      }
      context.restore();
      if (this.layer !== "foreground" && pane.id !== panes[panes.length - 1]?.id) this.drawPaneDivider(context, pane, theme);
    }
    if (this.layer === "backdrop") {
      this.overlayState = null;
      this.baseFrame = null;
      return;
    }
    const mainPane = panes.find((pane) => pane.id === "main") ?? panes[0];
    const currentPriceMarker = scene.currentPriceMarker;
    if (mainPane !== undefined && currentPriceMarker !== null) {
      const markerPane = coordinates.pane(currentPriceMarker.paneId);
      const scale = coordinates.priceScale(currentPriceMarker.paneId);
      if (markerPane !== undefined && scale !== undefined) this.drawCurrentPriceMarker(context, currentPriceMarker, markerPane, scale, theme, options);
    }
    const mainData = data.panes.find((pane) => pane.id === mainPane?.id);
    if (mainPane !== undefined && mainData !== undefined && scene.drawings.length > 0) {
      const scale = scales.get(mainPane.id);
      if (scale === undefined) return;
      const converter = {
        xForTime: (time: number) => timeScale.xForTime(time),
        yForPrice: (price: number) => scale.yForPrice(price),
        timeForX: (x: number) => timeScale.timeForX(x),
        priceForY: (y: number) => scale.priceForY(y),
      };
      this.annotations.drawDrawings(context, scene.drawings, converter, mainPane, theme, scene.selectedDrawingId, scene.selectedDrawingIds);
    }
    if (mainPane !== undefined && scene.overlays.length > 0) {
      const lastPane = panes[panes.length - 1] ?? mainPane;
      this.annotations.drawPluginOverlays(context, scene.overlays, mainPane, lastPane, theme);
    }
    const lastPane = panes[panes.length - 1];
    if (lastPane !== undefined) this.drawTimeLabels(context, timeScale, lastPane, theme, options);
    this.overlayState = { revision: frame.revision, data, size: coordinates.size, theme, options, coordinates };
    this.baseFrame = null;
    if (crosshair !== null) {
      this.captureBaseFrame();
      this.drawCrosshairOverlay(crosshair);
    }
  }

  /** Draw only the transient crosshair layer over an already rendered frame. */
  public renderOverlay(frame: RendererOverlayFrame): void {
    const canvas = this.canvas;
    if (this.disposed || canvas === null || this.overlayState === null) return;
    if (frame.revision < this.overlayState.revision) return;
    if (this.baseFrame === null || this.baseFrameWidth !== canvas.width || this.baseFrameHeight !== canvas.height) this.captureBaseFrame();
    if (this.baseFrame === null) return;
    const context = canvas.getContext("2d");
    if (context === null) return;
    context.putImageData(this.baseFrame, 0, 0);
    if (frame.crosshair !== null) this.drawCrosshairOverlay(frame.crosshair);
  }

  private drawCrosshairOverlay(crosshair: { x: number; y: number }): void {
    const canvas = this.canvas;
    const state = this.overlayState;
    if (canvas === null || state === null) return;
    const { data, size, theme, options, coordinates } = state;
    const timeScale = coordinates.timeScale;
    if (timeScale === null) return;
    const context = canvas.getContext("2d");
    if (context === null) throw new Error("CanvasRenderingContext2D is unavailable");
    context.setTransform(size.devicePixelRatio, 0, 0, size.devicePixelRatio, 0, 0);
    this.drawCrosshair(context, crosshair, coordinates.panes, theme, size.devicePixelRatio);
    this.drawTooltip(context, data, timeScale, crosshair, coordinates.panes, coordinates.priceScales, size, theme, options);
    this.drawCrosshairScaleLabels(context, data, timeScale, crosshair, coordinates.panes, coordinates.priceScales, size, theme, options);
  }

  private captureBaseFrame(): void {
    const canvas = this.canvas;
    const context = canvas?.getContext("2d");
    if (canvas === null || context === null || context === undefined || canvas.width <= 0 || canvas.height <= 0) {
      this.baseFrame = null;
      this.baseFrameWidth = 0;
      this.baseFrameHeight = 0;
      return;
    }
    try {
      this.baseFrame = context.getImageData(0, 0, canvas.width, canvas.height);
      this.baseFrameWidth = canvas.width;
      this.baseFrameHeight = canvas.height;
    } catch {
      this.baseFrame = null;
      this.baseFrameWidth = 0;
      this.baseFrameHeight = 0;
    }
  }

  private drawGrid(context: CanvasRenderingContext2D, pane: PaneBounds, scale: PriceScale, timeScale: TimeScale, theme: ChartTheme, options: RenderOptions, axisLabelFormat: AxisLabelFormat | undefined, dpr: number): void {
    context.save();
    context.strokeStyle = theme.grid;
    context.fillStyle = theme.text;
    context.lineWidth = devicePixelStrokeWidth(1, dpr);
    context.font = "500 11px system-ui, sans-serif";
    const axisOnRight = options.priceScale.axisPosition === "right";
    context.textAlign = axisOnRight ? "left" : "right";
    context.textBaseline = "middle";
    const maximumTickCount = pane.id === "main" ? options.priceScale.axisTickCount ?? 8 : 8;
    const priceTicks = scale.getTicks(options.pricePrecision, maximumTickCount);
    for (let index = 0; index < priceTicks.length; index += 1) {
      const tick = priceTicks[index];
      if (tick === undefined) continue;
      const y = scale.yForPrice(tick.price);
      if (!Number.isFinite(y) || y < pane.top - 1 || y > pane.bottom + 1) continue;
      const major = index % 2 === 0 || index === priceTicks.length - 1;
      context.globalAlpha = major ? 0.48 : 0.25;
      context.setLineDash(major ? [] : [1, 4]);
      context.beginPath();
      const alignedY = alignStrokeCenter(y, dpr, 1);
      context.moveTo(pane.left, alignedY);
      context.lineTo(pane.right, alignedY);
      context.stroke();
      if (pane.id !== "main" || options.priceScale.axisVisible) {
        context.globalAlpha = 0.82;
        context.fillText(axisLabelFormat === "compact" ? formatCompactAxisLabel(tick.price) : tick.label, axisOnRight ? pane.right + 8 : pane.left - 8, y);
        context.globalAlpha = 0.54;
        context.setLineDash([]);
        context.beginPath();
        const edgeX = axisOnRight ? pane.right : pane.left;
        const tickEnd = edgeX + (axisOnRight ? 4 : -4);
        context.moveTo(alignStrokeCenter(edgeX, dpr, 1), alignedY);
        context.lineTo(alignStrokeCenter(tickEnd, dpr, 1), alignedY);
        context.stroke();
      }
    }
    const timeTicks = timeScale.getTicks({ locale: options.locale, timeZone: options.timeZone });
    context.globalAlpha = 0.25;
    context.setLineDash([1, 5]);
    for (const tick of timeTicks) {
      const x = timeScale.xForTime(tick.time);
      if (!Number.isFinite(x) || x < pane.left - 1 || x > pane.right + 1) continue;
      context.beginPath();
      const alignedX = alignStrokeCenter(x, dpr, 1);
      context.moveTo(alignedX, pane.top);
      context.lineTo(alignedX, pane.bottom);
      context.stroke();
    }
    context.restore();
  }

  private drawCandles(context: CanvasRenderingContext2D, candles: readonly Candle[], timeScale: TimeScale, scale: PriceScale, pane: PaneBounds, theme: ChartTheme, style: SeriesSnapshot["style"], scaleReferencePrice?: number, applyLod = true, source?: CandleLodSource, mode: ReturnType<typeof getSeriesSnapshotExperimentalMode> = "standard", dpr = 1): void {
    const renderCandles = this.getCandleRenderPoints(candles, timeScale, pane, applyLod, source);
    const xs = renderCandles.map((item) => item.x);
    const bodyWidth = devicePixelLength(getBodyWidth(xs), dpr);
    const volumeReference = mode === "equivolume" ? meanVisibleVolume(renderCandles) : 0;
    for (const item of renderCandles) {
      const candle = item.candle;
      const x = alignStrokeCenter(item.x, dpr, 1);
      const openY = yForSeriesValue(scale, candle.open, scaleReferencePrice);
      const closeY = yForSeriesValue(scale, candle.close, scaleReferencePrice);
      const color = candle.close >= candle.open ? style.upColor ?? theme.upCandle : style.downColor ?? theme.downCandle;
      context.strokeStyle = color;
      context.fillStyle = color;
      context.lineWidth = devicePixelStrokeWidth(1, dpr);
      const highY = yForSeriesValue(scale, candle.high, scaleReferencePrice);
      const lowY = yForSeriesValue(scale, candle.low, scaleReferencePrice);
      if (mode === "high-low" || mode === "high-low-close") {
        const alignedX = x;
        context.beginPath();
        context.moveTo(alignedX, alignStrokeCenter(highY, dpr, 1));
        context.lineTo(alignedX, alignStrokeCenter(lowY, dpr, 1));
        if (mode === "high-low-close") {
          const closeY = yForSeriesValue(scale, candle.close, scaleReferencePrice);
          const tickWidth = Math.max(2 / dpr, bodyWidth / 2);
          const alignedCloseY = alignStrokeCenter(closeY, dpr, 1);
          context.moveTo(alignedX, alignedCloseY);
          context.lineTo(alignedX + tickWidth, alignedCloseY);
        }
        context.stroke();
        continue;
      }
      if (mode === "price-columns" || mode === "equivolume") {
        const volume = candle.volume ?? 0;
        if (mode === "equivolume" && (volume <= 0 || volumeReference <= 0)) continue;
        const ratio = volumeReference > 0 ? volume / volumeReference : 0;
        const width = mode === "equivolume"
          ? Math.min(pane.right - pane.left, bodyWidth * ratio)
          : bodyWidth;
        if (width <= 0) continue;
        context.fillRect(devicePixelEdge(x - width / 2, dpr), devicePixelEdge(Math.min(highY, lowY), dpr), devicePixelLength(width, dpr), Math.max(1 / dpr, devicePixelLength(Math.abs(lowY - highY), dpr)));
        continue;
      }
      context.beginPath();
      context.moveTo(x, alignStrokeCenter(highY, dpr, 1));
      context.lineTo(x, alignStrokeCenter(lowY, dpr, 1));
      context.stroke();
      context.fillRect(devicePixelEdge(x - bodyWidth / 2, dpr), devicePixelEdge(Math.min(openY, closeY), dpr), bodyWidth, Math.max(1 / dpr, devicePixelLength(Math.abs(closeY - openY), dpr)));
    }
  }

  /**
   * LOD preparation scans the complete visible source domain. Cache the
   * display-only result while the immutable visible snapshot and transform are
   * unchanged so repeated fit/redraw frames do not rescan million-bar data.
   */
  private getCandleRenderPoints(candles: readonly Candle[], timeScale: TimeScale, pane: PaneBounds, applyLod: boolean, source?: CandleLodSource): CandleRenderPoint[] {
    const first = candles[0];
    const last = candles.at(-1);
    if (first === undefined || last === undefined) return [];
    const key = [
      candles.length,
      pane.left,
      pane.right,
      applyLod ? 1 : 0,
      source?.revision ?? "",
      source?.startIndex ?? "",
      timeScale.xForTime(first.time),
      timeScale.xForTime(last.time),
    ].join(":");
    const cached = this.candleRenderCache.get(candles);
    if (cached?.key === key) return cached.points;
    const points = prepareCandleRenderPoints(candles, timeScale, pane, applyLod, source);
    this.candleRenderCache.set(candles, { key, points });
    return points;
  }

  private getPointRenderPoints(
    points: readonly Exclude<SeriesPoint, Candle>[],
    timeScale: TimeScale,
    pane: PaneBounds,
    baseline?: number,
    source?: PointLodSource,
    styleMode: "preserve-transitions" | "bucket-extrema" = "preserve-transitions",
  ): readonly PointRenderPoint<Exclude<SeriesPoint, Candle>>[] {
    const first = points[0];
    const last = points.at(-1);
    if (first === undefined || last === undefined) return [];
    const key = [points.length, pane.left, pane.right, source?.revision ?? "", source?.startIndex ?? "", timeScale.xForTime(first.time), timeScale.xForTime(last.time), baseline ?? "", styleMode].join(":");
    const cached = this.pointRenderCache.get(points);
    if (cached?.key === key) return cached.points;
    const rendered = preparePointRenderPoints(points, timeScale, pane, baseline, source, styleMode);
    this.pointRenderCache.set(points, { key, points: rendered });
    return rendered;
  }

  private drawOhlc(context: CanvasRenderingContext2D, candles: readonly Candle[], timeScale: TimeScale, scale: PriceScale, pane: PaneBounds, theme: ChartTheme, style: SeriesSnapshot["style"], scaleReferencePrice?: number, source?: CandleLodSource, dpr = 1): void {
    const renderCandles = this.getCandleRenderPoints(candles, timeScale, pane, true, source);
    const xs = renderCandles.map((item) => item.x);
    const bodyWidth = devicePixelLength(getBodyWidth(xs), dpr);
    const tickWidth = Math.max(1, bodyWidth / 2);
    context.lineWidth = devicePixelStrokeWidth(normalizeLineWidth(style.lineWidth ?? 1), dpr);
    for (const item of renderCandles) {
      const candle = item.candle;
      const x = alignStrokeCenter(item.x, dpr, style.lineWidth ?? 1);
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

  private drawHollowCandles(context: CanvasRenderingContext2D, candles: readonly Candle[], timeScale: TimeScale, scale: PriceScale, pane: PaneBounds, theme: ChartTheme, style: SeriesSnapshot["style"], scaleReferencePrice?: number, source?: CandleLodSource, dpr = 1): void {
    const renderCandles = this.getCandleRenderPoints(candles, timeScale, pane, true, source);
    const xs = renderCandles.map((item) => item.x);
    const bodyWidth = devicePixelLength(getBodyWidth(xs), dpr);
    context.lineWidth = devicePixelStrokeWidth(normalizeLineWidth(style.lineWidth ?? 1), dpr);
    for (const item of renderCandles) {
      const candle = item.candle;
      const x = alignStrokeCenter(item.x, dpr, style.lineWidth ?? 1);
      const openY = yForSeriesValue(scale, candle.open, scaleReferencePrice);
      const closeY = yForSeriesValue(scale, candle.close, scaleReferencePrice);
      const up = candle.close >= candle.open;
      const color = up
        ? style.hollowUpColor ?? style.upColor ?? style.color ?? theme.upCandle
        : style.downColor ?? style.color ?? theme.downCandle;
      context.strokeStyle = color;
      context.beginPath();
      context.moveTo(x, alignStrokeCenter(yForSeriesValue(scale, candle.high, scaleReferencePrice), dpr, style.lineWidth ?? 1));
      context.lineTo(x, alignStrokeCenter(yForSeriesValue(scale, candle.low, scaleReferencePrice), dpr, style.lineWidth ?? 1));
      context.stroke();
      const top = Math.min(openY, closeY);
      const height = Math.max(1, Math.abs(closeY - openY));
      if (up) {
        context.strokeRect(devicePixelEdge(x - bodyWidth / 2, dpr), devicePixelEdge(top, dpr), bodyWidth, Math.max(1 / dpr, devicePixelLength(height, dpr)));
      } else {
        context.fillStyle = color;
        context.fillRect(devicePixelEdge(x - bodyWidth / 2, dpr), devicePixelEdge(top, dpr), bodyWidth, Math.max(1 / dpr, devicePixelLength(height, dpr)));
      }
    }
  }

  private drawLine(context: CanvasRenderingContext2D, points: readonly Exclude<SeriesPoint, Candle>[], timeScale: TimeScale, scale: PriceScale, pane: PaneBounds, color: string, lineWidth: number, scaleReferencePrice?: number, source?: PointLodSource, breakTimes: readonly number[] = [], mode: ReturnType<typeof getSeriesSnapshotExperimentalMode> = "standard", dpr = 1): void {
    context.strokeStyle = color;
    context.lineWidth = devicePixelStrokeWidth(normalizeLineWidth(lineWidth), dpr);
    const breaks = new Set(breakTimes);
    const segments = splitAtTimes(points, breaks);
    for (const segment of segments) {
      const renderPoints = breaks.size === 0
        ? this.getPointRenderPoints(segment, timeScale, pane, undefined, source)
        : preparePointRenderPoints(segment, timeScale, pane);
      if (renderPoints.length === 0) continue;
      context.beginPath();
      renderPoints.forEach(({ point, x: rawX }, index) => {
        const x = alignStrokeCenter(rawX, dpr, lineWidth);
        const y = alignStrokeCenter(yForSeriesValue(scale, point.value, scaleReferencePrice), dpr, lineWidth);
        if (index === 0) context.moveTo(x, y);
        else if (mode === "step-line") {
          const previous = renderPoints[index - 1]!;
          context.lineTo(x, alignStrokeCenter(yForSeriesValue(scale, previous.point.value, scaleReferencePrice), dpr, lineWidth));
          context.lineTo(x, y);
        } else context.lineTo(x, y);
      });
      context.stroke();
      if (mode === "line-markers") {
        const radius = Math.max(1.5, Math.min(4, normalizeLineWidth(lineWidth) + 0.5));
        context.fillStyle = color;
        for (const { point, x: rawX } of renderPoints) {
          const x = alignStrokeCenter(rawX, dpr, lineWidth);
          context.beginPath();
          context.arc(x, alignStrokeCenter(yForSeriesValue(scale, point.value, scaleReferencePrice), dpr, lineWidth), radius, 0, Math.PI * 2);
          context.fill();
        }
      }
    }
  }

  private drawArea(context: CanvasRenderingContext2D, points: readonly Exclude<SeriesPoint, Candle>[], timeScale: TimeScale, scale: PriceScale, pane: PaneBounds, color: string, fillColor: string | undefined, lineWidth: number, scaleReferencePrice?: number, source?: PointLodSource): void {
    if (points.length === 0) return;
    const renderPoints = this.getPointRenderPoints(points, timeScale, pane, undefined, source);
    context.beginPath();
    renderPoints.forEach(({ point, x }, index) => {
      const y = yForSeriesValue(scale, point.value, scaleReferencePrice);
      if (index === 0) context.moveTo(x, y); else context.lineTo(x, y);
    });
    const last = renderPoints.at(-1);
    const first = renderPoints[0];
    if (last !== undefined && first !== undefined) {
      const baseline = clampScaleY(yForSeriesValue(scale, 0, scaleReferencePrice), pane);
      context.lineTo(last.x, baseline);
      context.lineTo(first.x, baseline);
      context.closePath();
      context.fillStyle = fillColor ?? color;
      context.globalAlpha = 0.2;
      context.fill();
      context.globalAlpha = 1;
    }
    context.strokeStyle = color;
    context.lineWidth = normalizeLineWidth(lineWidth);
    context.beginPath();
    renderPoints.forEach(({ point, x }, index) => {
      const y = yForSeriesValue(scale, point.value, scaleReferencePrice);
      if (index === 0) context.moveTo(x, y); else context.lineTo(x, y);
    });
    context.stroke();
  }

  private drawBaseline(context: CanvasRenderingContext2D, points: readonly Exclude<SeriesPoint, Candle>[], timeScale: TimeScale, scale: PriceScale, pane: PaneBounds, theme: ChartTheme, style: SeriesSnapshot["style"], scaleReferencePrice?: number, source?: PointLodSource): void {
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
    const renderPoints = this.getPointRenderPoints(points, timeScale, pane, baseline, source);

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

    for (let index = 0; index < renderPoints.length - 1; index += 1) {
      const first = renderPoints[index]!;
      const second = renderPoints[index + 1]!;
      const from = first.point;
      const to = second.point;
      const fromX = first.x;
      const toX = second.x;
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

  private drawBandRegions(context: CanvasRenderingContext2D, series: readonly SeriesSnapshot[], timeScale: TimeScale, scale: PriceScale, pane: PaneBounds, theme: ChartTheme, seriesBreaks: ReadonlyMap<string, readonly number[]>): void {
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
      const breakTimes = new Set([...(seriesBreaks.get(upperSeries.id) ?? []), ...(seriesBreaks.get(lowerSeries.id) ?? [])]);
      const pairs = preparePointBandRenderPairs(
        upperSeries.data as readonly Exclude<SeriesPoint, Candle>[],
        lowerSeries.data as readonly Exclude<SeriesPoint, Candle>[],
        timeScale,
        pane,
        getPointLodSource(upperSeries),
        getPointLodSource(lowerSeries),
        breakTimes,
      );
      if (pairs.length < 2) continue;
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
      let segmentStart = 0;
      for (let index = 1; index <= pairs.length; index += 1) {
        const pair = pairs[index];
        if (index < pairs.length && pair !== undefined && !breakTimes.has(pair.upper.time)) continue;
        const segment = pairs.slice(segmentStart, index);
        if (segment.length >= 2) {
          context.beginPath();
          segment.forEach((item, segmentIndex) => {
            const y = yForSeriesValue(scale, item.upper.value, upperSeries.scaleReferencePrice);
            if (segmentIndex === 0) context.moveTo(item.x, y); else context.lineTo(item.x, y);
          });
          for (let reverse = segment.length - 1; reverse >= 0; reverse -= 1) {
            const item = segment[reverse]!;
            context.lineTo(item.x, yForSeriesValue(scale, item.lower.value, lowerSeries.scaleReferencePrice));
          }
          context.closePath();
          context.fill();
        }
        segmentStart = index;
      }
    }
    context.restore();
  }

  private drawHistogram(context: CanvasRenderingContext2D, points: readonly Exclude<SeriesPoint, Candle>[], timeScale: TimeScale, scale: PriceScale, pane: PaneBounds, theme: ChartTheme, style: SeriesSnapshot["style"], source?: PointLodSource): void {
    const renderPoints = this.getPointRenderPoints(points, timeScale, pane, undefined, source, "bucket-extrema");
    const bodyWidth = getBodyWidth(renderPoints.map((item) => item.x));
    const baseline = clampScaleY(scale.yForPrice(0), pane);
    for (const { point, x } of renderPoints) {
      const y = scale.yForPrice(point.value);
      const color = "color" in point && point.color !== undefined
        ? point.color
        : point.value >= 0 ? style.upColor ?? style.color ?? theme.volumeUp : style.downColor ?? style.color ?? theme.volumeDown;
      context.fillStyle = color;
      context.fillRect(x - bodyWidth / 2, Math.min(y, baseline), bodyWidth, Math.max(1, Math.abs(y - baseline)));
    }
  }

  private drawPaneDivider(context: CanvasRenderingContext2D, pane: PaneBounds, theme: ChartTheme): void {
    context.strokeStyle = theme.border;
    context.beginPath();
    context.moveTo(pane.left, pane.bottom + 4);
    context.lineTo(pane.right, pane.bottom + 4);
    context.stroke();
  }

  private drawCurrentPriceMarker(
    context: CanvasRenderingContext2D,
    marker: CurrentPriceMarker,
    pane: PaneBounds,
    scale: PriceScale,
    theme: ChartTheme,
    options: RenderOptions,
  ): void {
    const y = yForSeriesValue(scale, marker.close, marker.scaleReferencePrice);
    if (!Number.isFinite(y) || y < pane.top - 1 || y > pane.bottom + 1) return;

    const axisOnRight = options.priceScale.axisPosition === "right";
    const color = marker.close >= marker.open ? marker.upColor ?? theme.upCandle : marker.downColor ?? theme.downCandle;
    const label = scale.formatPrice(displayValueForSeries(scale, marker.close, marker.scaleReferencePrice), options.pricePrecision);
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

  private drawTimeLabels(context: CanvasRenderingContext2D, timeScale: TimeScale, pane: PaneBounds, theme: ChartTheme, options: RenderOptions): void {
    context.save();
    context.fillStyle = theme.text;
    context.font = "500 11px system-ui, sans-serif";
    context.textAlign = "center";
    context.textBaseline = "top";
    const ticks = timeScale.getTicks({ locale: options.locale, timeZone: options.timeZone })
      .map((tick) => ({ ...tick, x: timeScale.xForTime(tick.time) }))
      .sort((left, right) => left.x - right.x);
    const dayFormatter = new Intl.DateTimeFormat(options.locale, { year: "numeric", month: "2-digit", day: "2-digit", timeZone: options.timeZone });
    let rightmostLabel = Number.NEGATIVE_INFINITY;
    let previousLabel: string | undefined;
    let previousDay: string | undefined;
    for (const tick of ticks) {
      if (tick.label === previousLabel) continue;
      previousLabel = tick.label;
      const day = dayFormatter.format(new Date(tick.time));
      const dayBoundary = previousDay !== undefined && day !== previousDay;
      previousDay = day;
      const width = context.measureText(tick.label).width;
      const placement = fitCanvasLabelToBounds(tick.x, width, pane.left, pane.right);
      if (placement === null || placement.left < rightmostLabel + 8) continue;
      context.fillStyle = theme.text;
      context.globalAlpha = dayBoundary ? 0.9 : 0.72;
      context.font = `${dayBoundary ? "600" : "500"} 11px system-ui, sans-serif`;
      context.textAlign = placement.align;
      context.fillText(tick.label, placement.x, pane.bottom + 8);
      rightmostLabel = placement.right;
    }
    context.restore();
  }

  private drawCrosshair(context: CanvasRenderingContext2D, crosshair: { x: number; y: number }, panes: readonly PaneBounds[], theme: ChartTheme, dpr: number): void {
    const first = panes[0];
    const last = panes[panes.length - 1];
    if (first === undefined || last === undefined) return;
    context.save();
    context.beginPath();
    context.rect(first.left, first.top, first.right - first.left, last.bottom - first.top);
    context.clip();
    context.strokeStyle = theme.crosshair;
    context.lineWidth = devicePixelStrokeWidth(1, dpr);
    context.setLineDash([4, 4]);
    const alignedX = alignStrokeCenter(crosshair.x, dpr, 1);
    context.beginPath();
    context.moveTo(alignedX, first.top);
    context.lineTo(alignedX, last.bottom);
    const activePane = panes.find((pane) => crosshair.y >= pane.top && crosshair.y <= pane.bottom);
    if (activePane !== undefined) {
      const alignedY = alignStrokeCenter(crosshair.y, dpr, 1);
      context.moveTo(activePane.left, alignedY);
      context.lineTo(activePane.right, alignedY);
    }
    context.stroke();
    context.setLineDash([]);
    context.restore();
  }

  private drawTooltip(context: CanvasRenderingContext2D, data: RendererDataSnapshot, timeScale: TimeScale, crosshair: { x: number; y: number }, panes: readonly PaneBounds[], scales: ReadonlyMap<string, PriceScale>, size: { height: number }, theme: ChartTheme, options: RenderOptions): void {
    const time = nearestTime(data.times, timeScale.timeForX(crosshair.x));
    if (time === null) return;
    const formatter = this.getTooltipDateFormatter(options);
    const lines = [formatter.format(new Date(time))];
    const activePane = panes.find((pane) => crosshair.y >= pane.top && crosshair.y <= pane.bottom) ?? panes[0];
    if (activePane === undefined) return;
    for (const series of data.series) {
      const value = findPointAtTime(series.data, time);
      if (value === undefined) continue;
      const scale = scales.get(series.paneId);
      const rawPrice = isCandle(value) ? value.close : value.value;
      const displayPrice = scale === undefined
        ? rawPrice
        : displayValueForSeries(scale, rawPrice, series.scaleReferencePrice);
      const text = scale?.formatPrice(displayPrice, options.pricePrecision) ?? displayPrice.toFixed(options.pricePrecision);
      lines.push(`${series.title ?? series.id}: ${text}`);
    }
    const boxWidth = Math.min(280, Math.max(128, ...lines.map((line) => context.measureText(line).width + 20)));
    const boxHeight = lines.length * 17 + 12;
    const x = crosshair.x + boxWidth + 8 < activePane.right ? crosshair.x + 8 : crosshair.x - boxWidth - 8;
    const y = Math.max(0, Math.min(size.height - boxHeight, crosshair.y - boxHeight - 8));
    context.save();
    context.fillStyle = theme.background;
    context.globalAlpha = 0.96;
    context.fillRect(x, y, boxWidth, boxHeight);
    context.globalAlpha = 1;
    context.strokeStyle = theme.border;
    context.strokeRect(x, y, boxWidth, boxHeight);
    context.fillStyle = theme.text;
    context.textAlign = "left";
    context.textBaseline = "top";
    lines.forEach((line, index) => {
      context.globalAlpha = index === 0 ? 0.96 : 0.84;
      context.font = `${index === 0 ? "600" : "500"} 11px system-ui, sans-serif`;
      context.fillText(line, x + 8, y + 6 + index * 17, boxWidth - 16);
    });
    context.restore();
  }

  private drawCrosshairScaleLabels(context: CanvasRenderingContext2D, data: RendererDataSnapshot, timeScale: TimeScale, crosshair: { x: number; y: number }, panes: readonly PaneBounds[], scales: ReadonlyMap<string, PriceScale>, size: { width: number; height: number; devicePixelRatio: number }, theme: ChartTheme, options: RenderOptions): void {
    const activePane = panes.find((pane) => crosshair.y >= pane.top && crosshair.y <= pane.bottom);
    if (activePane === undefined || crosshair.x < activePane.left || crosshair.x > activePane.right) return;
    const scale = scales.get(activePane.id);
    if (scale === undefined) return;
    const rawPrice = scale.priceForY(crosshair.y);
    if (!Number.isFinite(rawPrice)) return;
    const price = scale.formatPrice(rawPrice, options.pricePrecision);
    const axisOnRight = options.priceScale.axisPosition === "right";
    context.save();
    context.font = "600 11px system-ui, sans-serif";
    const labelHeight = 19;
    const labelWidth = context.measureText(price).width + 16;
    const labelX = axisOnRight ? activePane.right + 2 : activePane.left - labelWidth - 2;
    const labelY = Math.max(activePane.top, Math.min(activePane.bottom - labelHeight, crosshair.y - labelHeight / 2));
    context.fillStyle = theme.crosshair;
    context.fillRect(labelX, labelY, labelWidth, labelHeight);
    context.fillStyle = theme.background;
    context.font = "600 11px system-ui, sans-serif";
    context.textAlign = "left";
    context.textBaseline = "middle";
    context.fillText(price, labelX + 7, labelY + labelHeight / 2);

    const time = nearestTime(data.times, timeScale.timeForX(crosshair.x));
    if (time !== null) {
      const timePane = panes[panes.length - 1] ?? activePane;
      const timeLabel = this.getTooltipDateFormatter(options).format(new Date(time));
      const timeWidth = Math.min(context.measureText(timeLabel).width + 16, timePane.right - timePane.left);
      const timeLeft = Math.max(timePane.left, Math.min(timePane.right - timeWidth, crosshair.x - timeWidth / 2));
      const top = Math.min(size.height - labelHeight - 1, timePane.bottom + 5);
      if (timeWidth > 0 && top > timePane.bottom - 1) {
        context.fillStyle = theme.crosshair;
        context.fillRect(timeLeft, top, timeWidth, labelHeight);
        context.fillStyle = theme.background;
        context.textAlign = "center";
        context.fillText(timeLabel, timeLeft + timeWidth / 2, top + labelHeight / 2, Math.max(1, timeWidth - 8));
      }
    }
    context.restore();
  }

  private getTooltipDateFormatter(options: RenderOptions): Intl.DateTimeFormat {
    const key = `${options.locale}|${options.timeZone}`;
    if (this.tooltipDateFormatter?.key === key) return this.tooltipDateFormatter.formatter;
    const formatter = new Intl.DateTimeFormat(options.locale, { dateStyle: "short", timeStyle: "short", timeZone: options.timeZone });
    this.tooltipDateFormatter = { key, formatter };
    return formatter;
  }
}

function splitAtTimes<T extends { readonly time: number }>(points: readonly T[], breakTimes: ReadonlySet<number>): T[][] {
  if (points.length === 0) return [];
  if (breakTimes.size === 0) return [points as T[]];
  const segments: T[][] = [];
  let segment: T[] = [];
  for (const point of points) {
    if (breakTimes.has(point.time) && segment.length > 0) {
      segments.push(segment);
      segment = [];
    }
    segment.push(point);
  }
  if (segment.length > 0) segments.push(segment);
  return segments;
}

/** Shared pane scale factory used by rendering and chart interaction contexts. */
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

function pixelRatio(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 1;
}

/** Use integral backing-store pixels for thin strokes while retaining CSS geometry. */
function devicePixelStrokeWidth(cssWidth: number, dpr: number): number {
  const ratio = pixelRatio(dpr);
  return Math.max(1, Math.round(normalizeLineWidth(cssWidth) * ratio)) / ratio;
}

/** Center a stroke on a backing-store pixel according to its physical width parity. */
function alignStrokeCenter(value: number, dpr: number, cssWidth: number): number {
  const ratio = pixelRatio(dpr);
  const physicalWidth = Math.max(1, Math.round(normalizeLineWidth(cssWidth) * ratio));
  const offset = physicalWidth % 2 === 1 ? 0.5 : 0;
  return (Math.round(value * ratio - offset) + offset) / ratio;
}

function devicePixelEdge(value: number, dpr: number): number {
  const ratio = pixelRatio(dpr);
  return Math.round(value * ratio) / ratio;
}

function devicePixelLength(value: number, dpr: number): number {
  const ratio = pixelRatio(dpr);
  return Math.max(1 / ratio, Math.round(Math.max(0, value) * ratio) / ratio);
}

function meanVisibleVolume(points: readonly CandleRenderPoint[]): number {
  let total = 0;
  let count = 0;
  for (const point of points) if (point.candle.volume !== undefined) { total += point.candle.volume; count += 1; }
  return count > 0 ? total / count : 0;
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

function clampScaleY(value: number, pane: PaneBounds): number {
  return Number.isFinite(value) ? Math.max(pane.top, Math.min(pane.bottom, value)) : pane.bottom;
}

function isCandle(point: SeriesPoint): point is Candle {
  return "open" in point && "high" in point && "low" in point && "close" in point;
}

function getCandleLodSource(series: SeriesSnapshot): CandleLodSource | undefined {
  return getSeriesSnapshotSource(series) as unknown as CandleLodSource | undefined;
}

function getPointLodSource(series: SeriesSnapshot): PointLodSource | undefined {
  return getSeriesSnapshotSource(series) as unknown as PointLodSource | undefined;
}

function nearestTime(times: readonly number[], target: number): number | null {
  if (times.length === 0 || !Number.isFinite(target)) return null;
  let low = 0;
  let high = times.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    const time = times[middle];
    if (time !== undefined && time < target) low = middle + 1;
    else high = middle;
  }
  if (low === 0) return times[0] ?? null;
  if (low >= times.length) return times[times.length - 1] ?? null;
  const previous = times[low - 1];
  const next = times[low];
  if (previous === undefined) return next ?? null;
  if (next === undefined) return previous;
  return target - previous <= next - target ? previous : next;
}

function findPointAtTime(points: readonly SeriesPoint[], time: number): SeriesPoint | undefined {
  let low = 0;
  let high = points.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    const point = points[middle];
    if (point !== undefined && point.time < time) low = middle + 1;
    else high = middle;
  }
  const point = points[low];
  return point?.time === time ? point : undefined;
}
