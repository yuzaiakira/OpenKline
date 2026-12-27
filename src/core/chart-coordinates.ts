import { PriceScale, TimeScale } from "./scales.js";
import type { VisibleChartData, VisiblePaneData } from "./chart-model.js";
import { getSeriesSnapshotRange, type SeriesSnapshot } from "./series-store.js";
import type { Candle, ChartDirection, PriceScaleConfiguration, PriceScalePosition, SeriesPoint } from "../types.js";

export interface CoordinateSize {
  readonly width: number;
  readonly height: number;
  readonly devicePixelRatio: number;
}

export interface PaneBounds {
  readonly id: string;
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

export interface PlotBounds extends PaneBounds {
  readonly volumeTop: number;
  readonly volumeBottom: number;
}

export interface ChartCoordinateSystem {
  readonly size: CoordinateSize;
  readonly panes: readonly PaneBounds[];
  readonly timeScale: TimeScale | null;
  readonly priceScales: ReadonlyMap<string, PriceScale>;
  pane(id?: string): PaneBounds | undefined;
  priceScale(id?: string): PriceScale | undefined;
  xForTime(time: number): number | null;
  timeForX(x: number): number | null;
  yForPrice(price: number, paneId?: string): number | null;
  priceForY(y: number, paneId?: string): number | null;
}

export interface CoordinateOptions {
  readonly direction: ChartDirection;
  readonly priceScale: PriceScaleConfiguration;
}

/** Pane and plot geometry in logical CSS pixels, independent of the paint backend. */
export function getPaneBounds(
  width: number,
  height: number,
  panes: readonly VisiblePaneData[],
  axisPosition: PriceScalePosition = "left",
): PaneBounds[] {
  const layout = panes.length === 0 ? [{ id: "main", preferredHeight: null, minHeight: 80, series: [] }] : panes;
  const left = axisPosition === "right" ? 12 : 68;
  const right = Math.max(left + 1, width - (axisPosition === "right" ? 68 : 12));
  const top = 14;
  const bottom = Math.max(top + 1, height - 30);
  const gap = layout.length > 1 ? 8 : 0;
  const available = Math.max(1, bottom - top - gap * (layout.length - 1));
  const main = layout.find((pane) => pane.id === "main") ?? layout[0]!;
  const nonMain = layout.filter((pane) => pane.id !== main.id);
  // Keep the main plot visible in crowded layouts. Its configured minimum is
  // capped on short viewports so it stays in the upper canvas slice; on larger
  // viewports, reserve a little more room for the primary price chart before
  // distributing compressed preferred heights among secondary panes.
  const configuredMainMinimum = main.minHeight ?? 80;
  const compactMainLimit = Math.max(80, available * 0.32);
  const mainTargetHeight = Math.max(
    Math.min(configuredMainMinimum, compactMainLimit),
    Math.min(160, available * 0.32),
  );
  const paneHeights = nonMain.map((pane) => {
    const minHeight = pane.minHeight ?? 60;
    return {
      id: pane.id,
      minHeight,
      preferredHeight: Math.max(pane.preferredHeight ?? 140, minHeight),
    };
  });
  const minimumNonMain = paneHeights.reduce((sum, pane) => sum + pane.minHeight, 0);
  const preferredNonMain = paneHeights.reduce((sum, pane) => sum + pane.preferredHeight, 0);
  const minimumTotal = mainTargetHeight + minimumNonMain;
  const heights = new Map<string, number>();

  if (minimumTotal > available) {
    // When even the configured minima do not fit, scale all minima together
    // to keep every pane inside the viewport. In the normal crowded case,
    // preserve every minimum and scale only preferred-height extras below.
    const minimumScale = available / minimumTotal;
    heights.set(main.id, mainTargetHeight * minimumScale);
    for (const pane of paneHeights) heights.set(pane.id, pane.minHeight * minimumScale);
  } else if (mainTargetHeight + preferredNonMain <= available) {
    // Secondary panes keep their preferred heights; the main pane owns the
    // remaining space.
    for (const pane of paneHeights) heights.set(pane.id, pane.preferredHeight);
    heights.set(main.id, available - preferredNonMain);
  } else {
    // Keep the main and all secondary minimums, then share remaining space
    // across each secondary pane's requested height above its minimum.
    const extraDemand = preferredNonMain - minimumNonMain;
    const extraBudget = available - minimumTotal;
    for (const pane of paneHeights) {
      const requestedExtra = pane.preferredHeight - pane.minHeight;
      const extra = extraDemand === 0 ? 0 : (requestedExtra / extraDemand) * extraBudget;
      heights.set(pane.id, pane.minHeight + extra);
    }
    heights.set(main.id, mainTargetHeight);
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

export function getPaneScaleRange(series: readonly SeriesSnapshot[], configuration?: PriceScaleConfiguration): { min: number; max: number } {
  const priceSeries = configuration === undefined
    ? series
    : series.filter((item) => item.type !== "volume" && item.type !== "histogram");
  const scaleSeries = configuration?.scalePriceChartOnly === true
    ? priceSeries.filter((item) => item.type === "candlestick" || item.type === "ohlc" || item.type === "hollow-candlestick" || item.type === "heikin-ashi")
    : priceSeries;
  return getPaneRange(scaleSeries.length > 0 ? scaleSeries : priceSeries, configuration?.scalePriceChartOnly === true, configuration);
}

/**
 * One transform set is shared by hit testing, drawings, overlays and every
 * renderer. Input series and candle arrays are referenced without copying.
 */
export function createChartCoordinateSystem(
  data: Pick<VisibleChartData, "panes" | "viewportStartTime" | "viewportEndTime">,
  size: CoordinateSize,
  options: CoordinateOptions,
): ChartCoordinateSystem {
  const panes = getPaneBounds(size.width, size.height, data.panes, options.priceScale.axisPosition);
  const firstPane = panes[0];
  const timeScale = data.viewportStartTime === null || data.viewportEndTime === null || firstPane === undefined
    ? null
    : new TimeScale([data.viewportStartTime, data.viewportEndTime], { start: firstPane.left, end: firstPane.right }, options.direction);
  const priceScales = new Map<string, PriceScale>();
  for (const pane of panes) {
    const paneData = data.panes.find((candidate) => candidate.id === pane.id);
    priceScales.set(pane.id, createPanePriceScale(paneData?.series ?? [], pane, pane.id === "main" ? options.priceScale : undefined));
  }
  const pane = (id = "main"): PaneBounds | undefined => panes.find((candidate) => candidate.id === id);
  const priceScale = (id = "main"): PriceScale | undefined => priceScales.get(id);
  return {
    size,
    panes,
    timeScale,
    priceScales,
    pane,
    priceScale,
    xForTime: (time) => timeScale?.xForTime(time) ?? null,
    timeForX: (x) => timeScale?.timeForX(x) ?? null,
    yForPrice: (price, paneId) => priceScale(paneId)?.yForPrice(price) ?? null,
    priceForY: (y, paneId) => priceScale(paneId)?.priceForY(y) ?? null,
  };
}

export function logicalToDevicePixel(value: number, devicePixelRatio: number): number {
  return Math.round(value * Math.max(1, devicePixelRatio));
}

export function deviceToLogicalPixel(value: number, devicePixelRatio: number): number {
  return value / Math.max(1, devicePixelRatio);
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
    const range = getSeriesSnapshotRange(item);
    if (range !== undefined) {
      min = Math.min(min, comparableRawValue(range.min, item.scaleReferencePrice, configuration));
      max = Math.max(max, comparableRawValue(range.max, item.scaleReferencePrice, configuration));
      continue;
    }
    for (const point of item.data) {
      if (isCandleValue(point)) {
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

function isCandleValue(value: SeriesPoint): value is Candle {
  return "open" in value && "high" in value && "low" in value && "close" in value;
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
