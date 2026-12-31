import type { Chart } from "../chart.js";
import type { Candle, LinePoint, SeriesApi, SeriesPoint, SeriesStyle, VolumePoint } from "../types.js";
import { withExperimentalRenderMode, type ExperimentalRenderMode } from "../internal/experimental-series-style.js";
import { CHART_STYLE_REGISTRY, type ChartStyleDefinition, type ChartStyleId, getChartStyleDefinition, validateChartStyleSettings } from "./chart-style-registry.js";

/** Experimental display styles do not widen the protected root SeriesType union. */
export type ExperimentalChartStyleId = ChartStyleId;
export type ExperimentalChartStyleDefinition = ChartStyleDefinition;

export { CHART_STYLE_REGISTRY, getChartStyleDefinition, validateChartStyleSettings };
export { ChartStyleSelector, mountChartStyleSelector } from "./chart-style-selector.js";
export type { ChartStyleSelectorOptions } from "./chart-style-selector.js";
export type { ChartStyleId, ChartStyleSettingValue } from "./chart-style-registry.js";
export { financialSettingsForChartStyle, seriesStyleFromChartStyleSettings } from "./chart-style-settings.js";
export { createExperimentalChartWorkspaceState, parseExperimentalChartWorkspaceState, serializeExperimentalChartWorkspaceState } from "./workspace-state.js";
export type { ExperimentalChartWorkspaceEntry, ExperimentalChartWorkspaceState, ExperimentalChartWorkspaceStateInput, ExperimentalReplayPosition } from "./workspace-state.js";
export { ExperimentalChartPresentation } from "./chart-presentation.js";
export type { ExperimentalChartPresentationOptions } from "./chart-presentation.js";

export interface ExperimentalChartStyleControllerOptions {
  readonly idPrefix?: string;
  readonly style?: SeriesStyle;
}

/** Metadata for the unpublished `openkline/experimental/chart-styles` entry. */
export function getExperimentalChartStyleCatalog(): readonly ExperimentalChartStyleDefinition[] {
  return CHART_STYLE_REGISTRY.map((item) => ({
    ...item,
    dataRequirements: [...item.dataRequirements],
    settings: item.settings.map((setting) => setting.type === "select" ? { ...setting, options: setting.options.map((option) => ({ ...option })) } : { ...setting }),
  }));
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
    if (!sameCandles(chart.getData(), candles)) chart.setData(candles);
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
    if (getChartStyleDefinition(style) === null) throw new RangeError(`Unsupported experimental chart style: ${String(style)}`);
    if (isSyntheticFinancialStyle(style)) throw new Error(`${style} uses a synthetic financial coordinate domain; use SyntheticFinancialChart`);
    const previousStyle = this.selectedStyle;
    const existingSeries = this.series.get(style);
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
    if (previousStyle !== style || existingSeries === undefined) series.setData(dataForStyle(style, this.source) as never);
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
      let low = 0;
      let high = this.source.length;
      while (low < high) {
        const middle = (low + high) >>> 1;
        if (this.source[middle]!.time < candle.time) low = middle + 1;
        else high = middle;
      }
      const index = this.source[low]?.time === candle.time ? low : -1;
      if (index < 0) throw new Error("Historical style update must match an existing source timestamp");
      const next = [...this.source.slice(0, index), { ...candle }, ...this.source.slice(index + 1)];
      this.setData(next);
      return;
    }
    this.chart.update(candle);
    if (last === undefined || candle.time > last.time) this.source.push({ ...candle });
    else this.source[this.source.length - 1] = { ...candle };
    for (const [style, series] of this.series) {
      if ((style === "volume" || style === "histogram") && candle.volume === undefined) {
        continue;
      }
      const point = pointForStyle(style, candle);
      series.update(point as never);
    }
  }

  /** @internal Apply a source update already installed by the owning Chart. */
  public adoptUpdate(candle: Candle): void {
    this.assertAlive();
    const last = this.source.at(-1);
    if (last !== undefined && candle.time < last.time) {
      let low = 0;
      let high = this.source.length;
      while (low < high) {
        const middle = (low + high) >>> 1;
        if (this.source[middle]!.time < candle.time) low = middle + 1;
        else high = middle;
      }
      if (this.source[low]?.time !== candle.time) throw new RangeError("Historical style update must match an existing source timestamp");
      this.source[low] = { ...candle };
      for (const [style, series] of this.series) series.setData(dataForStyle(style, this.source) as never);
      return;
    }
    if (last === undefined || candle.time > last.time) this.source.push({ ...candle });
    else this.source[this.source.length - 1] = { ...candle };
    for (const [style, series] of this.series) {
      if ((style === "volume" || style === "histogram") && candle.volume === undefined) continue;
      series.update(pointForStyle(style, candle) as never);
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
    return getChartStyleDefinition(style)?.name ?? style;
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

function sameCandles(left: readonly Candle[], right: readonly Candle[]): boolean {
  if (left.length !== right.length) return false;
  for (let index = 0; index < left.length; index += 1) {
    const a = left[index]!;
    const b = right[index]!;
    if (a.time !== b.time || a.open !== b.open || a.high !== b.high || a.low !== b.low || a.close !== b.close || a.volume !== b.volume) return false;
  }
  return true;
}
