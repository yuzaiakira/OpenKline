import type { Chart } from "../chart.js";
import type { Candle, LinePoint, SeriesApi, SeriesPoint, SeriesStyle, VolumePoint } from "../types.js";
import { withExperimentalRenderMode, type ExperimentalRenderMode } from "../internal/experimental-series-style.js";

/** Experimental display styles do not widen the protected root SeriesType union. */
export type ExperimentalChartStyleId =
  | "candlestick" | "ohlc" | "hollow-candlestick" | "heikin-ashi"
  | "line" | "step-line" | "line-markers" | "area" | "baseline" | "volume" | "histogram"
  | "high-low" | "high-low-close" | "price-columns" | "equivolume"
  | "renko" | "kagi" | "line-break" | "point-and-figure" | "range-bars";

export interface ExperimentalChartStyleDefinition {
  readonly id: ExperimentalChartStyleId;
  readonly name: string;
  readonly category: "candles" | "lines" | "range" | "volume";
  readonly description: string;
  readonly experimental: boolean;
}

export interface ExperimentalChartStyleControllerOptions {
  readonly idPrefix?: string;
  readonly style?: SeriesStyle;
}

const STYLE_DEFINITIONS: readonly ExperimentalChartStyleDefinition[] = Object.freeze([
  { id: "candlestick", name: "Candlestick", category: "candles", description: "OHLC bodies with high and low wicks.", experimental: false },
  { id: "ohlc", name: "OHLC Bars", category: "candles", description: "High and low stem with open-left and close-right ticks.", experimental: false },
  { id: "hollow-candlestick", name: "Hollow Candlestick", category: "candles", description: "Outlined rising bodies and filled falling bodies.", experimental: false },
  { id: "heikin-ashi", name: "Heikin-Ashi", category: "candles", description: "A recursive display projection; source OHLC remains unchanged.", experimental: false },
  { id: "high-low", name: "High-Low", category: "range", description: "One high-to-low stem per source candle.", experimental: true },
  { id: "high-low-close", name: "High-Low-Close", category: "range", description: "High-to-low stem with a right-side close tick.", experimental: true },
  { id: "price-columns", name: "Price Columns", category: "range", description: "Filled high-to-low columns colored by close versus open.", experimental: true },
  { id: "equivolume", name: "Equivolume", category: "range", description: "High-to-low filled columns with width scaled to visible relative volume.", experimental: true },
  { id: "renko", name: "Renko", category: "range", description: "Synthetic fixed-brick price display with source-aligned readouts.", experimental: true },
  { id: "kagi", name: "Kagi", category: "range", description: "Synthetic directional segments with shoulder and waist transitions.", experimental: true },
  { id: "line-break", name: "Line Break", category: "range", description: "Close-based blocks confirmed by the configured number of prior lines.", experimental: true },
  { id: "point-and-figure", name: "Point and Figure", category: "range", description: "Box-aligned X and O columns with explicit reversal rules.", experimental: true },
  { id: "range-bars", name: "Range Bars", category: "range", description: "OHLC-path range construction with developing-bar state.", experimental: true },
  { id: "line", name: "Line", category: "lines", description: "Close-price line with direct timestamp alignment.", experimental: false },
  { id: "step-line", name: "Step Line", category: "lines", description: "Holds the previous close horizontally and changes at each source timestamp.", experimental: true },
  { id: "line-markers", name: "Line with Markers", category: "lines", description: "Close-price line with visible point markers.", experimental: true },
  { id: "area", name: "Area", category: "lines", description: "Close-price line with a pane fill.", experimental: false },
  { id: "baseline", name: "Baseline", category: "lines", description: "Close-price line split around its configured reference.", experimental: false },
  { id: "volume", name: "Volume", category: "volume", description: "Source volume in its dedicated pane.", experimental: false },
  { id: "histogram", name: "Histogram", category: "volume", description: "Time-aligned volume values as columns.", experimental: false },
]);

/** Metadata for the unpublished `openkline/experimental/chart-styles` entry. */
export function getExperimentalChartStyleCatalog(): readonly ExperimentalChartStyleDefinition[] {
  return STYLE_DEFINITIONS.map((item) => ({ ...item }));
}

/**
 * Owns one price presentation over a Chart's original candles. Raw source data
 * remains the Chart's primary candle series; style changes only alter visible
 * presentation. This API is experimental and is not re-exported from Core's
 * protected root entry point.
 */
export class ExperimentalChartStyleController {
  private readonly baseSeriesId: string;
  private readonly createdBaseSeries: boolean;
  private readonly originalBaseStyle: SeriesStyle;
  private readonly idPrefix: string;
  private readonly series = new Map<ExperimentalChartStyleId, SeriesApi<SeriesPoint>>();
  private source: Candle[];
  private selectedStyle: ExperimentalChartStyleId = "candlestick";
  private style: SeriesStyle;
  private disposed = false;

  public constructor(private readonly chart: Chart, candles: readonly Candle[], options: ExperimentalChartStyleControllerOptions = {}) {
    this.idPrefix = options.idPrefix ?? "experimental-chart-style";
    this.style = { ...(options.style ?? {}) };
    const before = chart.getSeriesInfo();
    this.createdBaseSeries = !before.some((item) => item.type === "candlestick");
    chart.setData(candles);
    this.source = chart.getData();
    const base = chart.getSeriesInfo().find((item) => item.type === "candlestick");
    if (base === undefined) throw new Error("An experimental chart style requires a primary candlestick series");
    this.baseSeriesId = base.id;
    this.originalBaseStyle = { ...base.style };
    this.setStyle("candlestick");
  }

  public getStyle(): ExperimentalChartStyleId {
    this.assertAlive();
    return this.selectedStyle;
  }

  public setStyle(style: ExperimentalChartStyleId, overrides: SeriesStyle = {}): void {
    this.assertAlive();
    if (!STYLE_DEFINITIONS.some((item) => item.id === style)) throw new RangeError(`Unsupported experimental chart style: ${String(style)}`);
    if (isSyntheticFinancialStyle(style)) throw new Error(`${style} uses a synthetic financial coordinate domain; use SyntheticFinancialChart`);
    this.style = { ...this.style, ...overrides };
    this.selectedStyle = style;
    for (const [id, series] of this.series) {
      if (id === style) continue;
      try { this.chart.removeSeries(series.id); } catch { /* a destroyed host chart already released its series */ }
      this.series.delete(id);
    }
    const candleMode = candleRenderModeFor(style);
    if (candleMode !== null) {
      this.chart.setSeriesStyle(this.baseSeriesId, withExperimentalRenderMode({ ...this.style, visible: true }, candleMode));
      return;
    }
    if (style === "candlestick") {
      this.chart.setSeriesStyle(this.baseSeriesId, withExperimentalRenderMode({ ...this.style, visible: true }, "standard"));
      return;
    }
    this.chart.setSeriesStyle(this.baseSeriesId, { ...this.originalBaseStyle, visible: false });
    const series = this.getOrCreateSeries(style);
    const renderMode = renderModeFor(style);
    const nextStyle = { ...this.style, visible: true };
    series.setStyle(withExperimentalRenderMode(nextStyle, renderMode ?? "standard"));
    series.setData(dataForStyle(style, this.source) as never);
  }

  public setData(candles: readonly Candle[]): void {
    this.assertAlive();
    this.chart.setData(candles);
    this.source = this.chart.getData();
    for (const [style, series] of this.series) series.setData(dataForStyle(style, this.source) as never);
    this.setStyle(this.selectedStyle);
  }

  /** @internal Adopt app-owned data already installed into Chart. */
  public adoptPreparedData(candles: Candle[]): void {
    this.assertAlive();
    this.source = candles;
    if (this.selectedStyle !== "candlestick" && !isSyntheticFinancialStyle(this.selectedStyle)) {
      const series = this.series.get(this.selectedStyle);
      series?.setData(dataForStyle(this.selectedStyle, this.source) as never);
    }
  }

  public update(candle: Candle): void {
    this.assertAlive();
    const last = this.source.at(-1);
    if (last !== undefined && candle.time < last.time) {
      const index = this.source.findIndex((item) => item.time === candle.time);
      if (index < 0) throw new Error("Historical style update must match an existing source timestamp");
      const next = [...this.source.slice(0, index), { ...candle }, ...this.source.slice(index + 1)];
      this.setData(next);
      return;
    }
    this.chart.update(candle);
    this.source = this.chart.getData();
    for (const [style, series] of this.series) {
      if ((style === "volume" || style === "histogram") && candle.volume === undefined) {
        series.setData(dataForStyle(style, this.source) as never);
        continue;
      }
      const point = pointForStyle(style, candle);
      series.update(point as never);
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    let remaining: Set<string>;
    try { remaining = new Set(this.chart.getSeriesIds()); } catch { remaining = new Set(); }
    for (const series of this.series.values()) if (remaining.has(series.id)) {
      try { this.chart.removeSeries(series.id); } catch { /* a destroyed host chart already released its series */ }
    }
    this.series.clear();
    if (remaining.has(this.baseSeriesId)) {
      try {
        if (this.createdBaseSeries) this.chart.removeSeries(this.baseSeriesId);
        else this.chart.setSeriesStyle(this.baseSeriesId, withExperimentalRenderMode(this.originalBaseStyle, "standard"));
      } catch { /* disposal remains safe after host chart destruction */ }
    }
    this.source = [];
  }

  private getOrCreateSeries(style: ExperimentalChartStyleId): SeriesApi<SeriesPoint> {
    const existing = this.series.get(style);
    if (existing !== undefined) return existing;
    const id = this.uniqueId(style);
    const options = { id, title: this.styleName(style), pane: style === "volume" || style === "histogram" ? "new" : "main", style: { ...this.style, visible: false } };
    let series: SeriesApi<SeriesPoint>;
    if (style === "ohlc") series = this.chart.addOhlcSeries(options) as SeriesApi<SeriesPoint>;
    else if (style === "hollow-candlestick") series = this.chart.addHollowCandlestickSeries(options) as SeriesApi<SeriesPoint>;
    else if (style === "heikin-ashi") series = this.chart.addHeikinAshiSeries(options) as SeriesApi<SeriesPoint>;
    else if (style === "line" || style === "step-line" || style === "line-markers") series = this.chart.addLineSeries(options) as SeriesApi<SeriesPoint>;
    else if (style === "area") series = this.chart.addAreaSeries(options) as SeriesApi<SeriesPoint>;
    else if (style === "baseline") series = this.chart.addBaselineSeries(options) as SeriesApi<SeriesPoint>;
    else if (style === "volume") series = this.chart.addVolumeSeries(options) as SeriesApi<SeriesPoint>;
    else series = this.chart.addHistogramSeries(options) as SeriesApi<SeriesPoint>;
    this.series.set(style, series);
    return series;
  }

  private uniqueId(style: ExperimentalChartStyleId): string {
    const existing = new Set(this.chart.getSeriesIds());
    let id = `${this.idPrefix}-${style}`;
    let suffix = 2;
    while (existing.has(id)) id = `${this.idPrefix}-${style}-${suffix++}`;
    return id;
  }

  private styleName(style: ExperimentalChartStyleId): string {
    return STYLE_DEFINITIONS.find((item) => item.id === style)?.name ?? style;
  }

  private assertAlive(): void {
    if (this.disposed) throw new Error("Experimental chart style controller is disposed");
  }
}

export function isSyntheticFinancialStyle(style: ExperimentalChartStyleId): boolean {
  return style === "renko" || style === "kagi" || style === "line-break" || style === "point-and-figure" || style === "range-bars";
}

export function createExperimentalChartStyleController(chart: Chart, candles: readonly Candle[], options?: ExperimentalChartStyleControllerOptions): ExperimentalChartStyleController {
  return new ExperimentalChartStyleController(chart, candles, options);
}

function renderModeFor(style: ExperimentalChartStyleId): ExperimentalRenderMode | null {
  switch (style) {
    case "step-line": case "line-markers": return style;
    default: return null;
  }
}

function candleRenderModeFor(style: ExperimentalChartStyleId): ExperimentalRenderMode | null {
  switch (style) {
    case "high-low": case "high-low-close": case "price-columns": case "equivolume": return style;
    default: return null;
  }
}

function dataForStyle(style: ExperimentalChartStyleId, candles: readonly Candle[]): readonly SeriesPoint[] {
  if (style === "line" || style === "step-line" || style === "line-markers" || style === "area" || style === "baseline") return candles.map((candle) => ({ time: candle.time, value: candle.close }));
  if (style === "volume" || style === "histogram") return candles.filter((candle) => candle.volume !== undefined).map((candle) => ({ time: candle.time, value: candle.volume! }));
  return candles.map((candle) => ({ ...candle }));
}

function pointForStyle(style: ExperimentalChartStyleId, candle: Candle): SeriesPoint {
  if (style === "line" || style === "step-line" || style === "line-markers" || style === "area" || style === "baseline") return { time: candle.time, value: candle.close } satisfies LinePoint;
  if (style === "volume" || style === "histogram") return { time: candle.time, value: candle.volume ?? 0 } satisfies VolumePoint;
  return { ...candle };
}
