import { PaneLayout, type PaneConfig } from "./pane-layout.js";
import { isCandleSeriesType } from "./candle-series.js";
import { SeriesCollection, type SeriesData, type SeriesSnapshot } from "./series-store.js";
import type { Candle, PaneOptions, SeriesOptions, SeriesPoint, SeriesType } from "../types.js";

export interface VisiblePaneData {
  id: string;
  preferredHeight: number | null;
  minHeight: number;
  series: SeriesSnapshot[];
}

export interface VisibleChartData {
  series: SeriesSnapshot[];
  panes: VisiblePaneData[];
  times: number[];
  candles: Candle[];
  from: number;
  to: number;
}
/** Shared time/viewport model used by every chart series type. */
export class ChartModel {
  private readonly collection = new SeriesCollection();
  private readonly paneLayout = new PaneLayout();
  private viewportWidth = 800;
  private visibleCount = 100;
  private rangeStart = 0;
  private primaryCandleId: string | null = null;
  private replayCutoffTime: number | null = null;
  private timeAxisCache: number[] | null = null;
  private visibleDataCache: VisibleChartData | null = null;

  public addSeries(type: SeriesType, options: SeriesOptions = {}): string {
    const paneId = this.resolvePane(type, options.pane);
    const id = this.collection.add(type, { ...options, pane: paneId });
    if (isCandleSeriesType(type) && this.primaryCandleId === null) {
      this.primaryCandleId = id;
    }
    this.rangeStart = this.clampStart(this.rangeStart);
    this.invalidateTimeAxis();
    return id;
  }

  public removeSeries(id: string): void {
    const paneId = this.collection.getPaneId(id);
    this.collection.remove(id);
    if (this.primaryCandleId === id) {
      this.primaryCandleId = this.collection.getIds().find((seriesId) => isCandleSeriesType(this.collection.get(seriesId).type)) ?? null;
    }
    this.preserveViewportAfterDataChange(false);
    if (paneId !== "main" && !this.collection.getIds().some((seriesId) => this.collection.getPaneId(seriesId) === paneId)) {
      this.paneLayout.remove(paneId);
    }
    this.invalidateTimeAxis();
  }

  public addPane(options: PaneOptions = {}): string {
    const id = this.paneLayout.add(options);
    this.invalidateVisibleData();
    return id;
  }

  public removePane(id: string): void {
    if (id === "main") throw new Error("The main pane cannot be removed");
    for (const seriesId of this.collection.getIds()) {
      if (this.collection.getPaneId(seriesId) === id) this.collection.setPane(seriesId, "main");
    }
    this.paneLayout.remove(id);
    this.invalidateVisibleData();
  }

  public setPaneHeight(id: string, height: number): void {
    this.paneLayout.setHeight(id, height);
    this.invalidateVisibleData();
  }

  public getPaneHeight(id: string): number | null {
    return this.paneLayout.getHeight(id);
  }

  public getPaneIds(): string[] {
    return this.paneLayout.getIds();
  }

  public setSeriesPane(id: string, paneId: string): void {
    if (!this.paneLayout.has(paneId)) throw new Error(`Unknown pane id: ${paneId}`);
    this.collection.setPane(id, paneId);
    this.invalidateVisibleData();
  }

  public destroy(): void {
    this.collection.clear();
    this.paneLayout.clearAdditional();
    this.primaryCandleId = null;
    this.rangeStart = 0;
    this.visibleCount = 1;
    this.replayCutoffTime = null;
    this.invalidateTimeAxis();
  }

  /** Replace every candle-based series with one protected replay source. */
  public setReplaySource(candles: readonly Candle[]): void {
    const primary = this.ensurePrimaryCandles();
    for (const id of this.collection.getIds()) {
      if (id === primary || isCandleSeriesType(this.collection.get(id).type)) {
        this.collection.setData(id, candles);
      }
    }
    this.resetToLatest();
    this.invalidateTimeAxis();
  }

  /** Restrict every series and the shared time axis to bars through this time. */
  public setReplayCutoff(time: number | null): void {
    if (time !== null && time !== Number.NEGATIVE_INFINITY && (!Number.isFinite(time) || !Number.isInteger(time) || time < 0)) {
      throw new Error("Replay cutoff must be null or a non-negative integer timestamp");
    }
    this.replayCutoffTime = time;
    this.visibleCount = Math.min(Math.max(1, this.visibleCount), Math.max(1, this.collection.getTimePointCount(time)));
    this.rangeStart = this.clampStart(this.rangeStart);
    this.invalidateVisibleData();
  }

  public getReplayCutoff(): number | null {
    return this.replayCutoffTime;
  }

  public setSeriesData(id: string, data: SeriesData): void {
    const hadTimePoints = this.collection.getTimePointCount(this.replayCutoffTime) > 0;
    const wasAtLatest = this.isAtLatest();
    this.collection.setData(id, data);
    if (!hadTimePoints) this.resetToLatest();
    else this.preserveViewportAfterDataChange(wasAtLatest);
    this.invalidateTimeAxis();
  }

  public updateSeries(id: string, point: SeriesPoint): void {
    const hadTimePoints = this.collection.getTimePointCount(this.replayCutoffTime) > 0;
    const wasAtLatest = this.isAtLatest();
    this.collection.update(id, point);
    if (!hadTimePoints) this.resetToLatest();
    else this.preserveViewportAfterDataChange(wasAtLatest);
    this.invalidateTimeAxis();
  }

  public setSeriesStyle(id: string, style: SeriesOptions["style"]): void {
    this.collection.setStyle(id, style ?? {});
    this.invalidateVisibleData();
  }

  public setSeriesScaleReferencePrice(id: string, referencePrice: number | undefined): void {
    this.collection.setScaleReferencePrice(id, referencePrice);
    this.invalidateVisibleData();
  }

  public getSeries(id: string): SeriesSnapshot {
    return this.collection.get(id, this.replayCutoffTime);
  }

  public getSeriesIds(): string[] {
    return this.collection.getIds();
  }

  public getAllSeries(): SeriesSnapshot[] {
    return this.collection.getIds().map((id) => this.collection.get(id, this.replayCutoffTime));
  }

  public getPaneConfigs(): PaneConfig[] {
    return this.paneLayout.getConfigs();
  }

  public getViewportState(): { readonly rangeStart: number; readonly visibleCount: number } {
    return { rangeStart: this.rangeStart, visibleCount: this.visibleCount };
  }

  /** Set the viewport from UTC time boundaries without assuming equal bar spacing. */
  public setVisibleTimeRange(fromTime: number, toTime: number): void {
    if (!Number.isFinite(fromTime) || !Number.isFinite(toTime) || fromTime > toTime) {
      throw new Error("Visible time range must contain finite ascending boundaries");
    }
    const times = this.getTimeAxis();
    if (times.length === 0) {
      this.visibleCount = 1;
      this.rangeStart = 0;
      this.invalidateVisibleData();
      return;
    }
    const from = lowerBound(times, fromTime);
    const to = Math.max(from + 1, upperBound(times, toTime));
    this.rangeStart = this.clampStart(from);
    this.visibleCount = Math.min(Math.max(1, to - from), times.length);
    this.rangeStart = this.clampStart(this.rangeStart);
    this.invalidateVisibleData();
  }

  public setViewportState(state: { rangeStart: number; visibleCount: number }): void {
    if (!Number.isInteger(state.rangeStart) || state.rangeStart < 0 || !Number.isInteger(state.visibleCount) || state.visibleCount < 1) {
      throw new Error("Invalid viewport state");
    }
    this.visibleCount = Math.min(Math.max(1, state.visibleCount), Math.max(1, this.collection.getTimePointCount(this.replayCutoffTime)));
    this.rangeStart = this.clampStart(state.rangeStart);
    this.invalidateVisibleData();
  }

  /** Legacy convenience API: create/reuse the primary candlestick series. */
  public setData(candles: readonly Candle[]): void {
    const id = this.ensurePrimaryCandles();
    this.collection.setData(id, candles);
    this.resetToLatest();
    this.invalidateTimeAxis();
  }

  /** Adopt a validated chart-owned candle snapshot without a second full clone. */
  public setOwnedData(candles: Candle[]): void {
    const id = this.ensurePrimaryCandles();
    this.collection.adoptData(id, candles);
    this.resetToLatest();
    this.invalidateTimeAxis();
  }

  /** Legacy convenience API for the primary candlestick series. */
  public update(candle: Candle): void {
    const id = this.ensurePrimaryCandles();
    this.updateSeries(id, candle);
  }

  public resize(width: number): void {
    if (!Number.isFinite(width) || width < 0) {
      throw new Error("Chart width must be a non-negative finite number");
    }

    const wasAtLatest = this.isAtLatest();
    this.viewportWidth = width;
    const length = this.collection.getTimePointCount(this.replayCutoffTime);
    if (length === 0) {
      this.visibleCount = 1;
      this.rangeStart = 0;
    } else {
      this.visibleCount = Math.min(Math.max(1, this.visibleCount), length);
      if (wasAtLatest) {
        this.rangeStart = Math.max(0, length - this.visibleCount);
      } else {
        this.rangeStart = this.clampStart(this.rangeStart);
      }
    }
    this.invalidateVisibleData();
  }

  /** Show every timestamp in the shared time axis. */
  public fitContent(): void {
    const length = this.collection.getTimePointCount(this.replayCutoffTime);
    const nextVisibleCount = Math.max(1, length);
    if (this.visibleCount === nextVisibleCount && this.rangeStart === 0) return;
    this.visibleCount = nextVisibleCount;
    this.rangeStart = 0;
    this.invalidateVisibleData();
  }

  /** Restore the default density and follow the newest data. */
  public resetView(): void {
    this.visibleCount = this.calculateVisibleCount();
    this.rangeStart = Math.max(0, this.collection.getTimePointCount(this.replayCutoffTime) - this.visibleCount);
    this.invalidateVisibleData();
  }

  private preserveViewportAfterDataChange(followLatest: boolean): void {
    const length = this.collection.getTimePointCount(this.replayCutoffTime);
    if (length === 0) {
      this.visibleCount = 1;
      this.rangeStart = 0;
      return;
    }
    this.visibleCount = Math.min(Math.max(1, this.visibleCount), length);
    if (followLatest) {
      this.rangeStart = Math.max(0, length - this.visibleCount);
    } else {
      this.rangeStart = this.clampStart(this.rangeStart);
    }
  }

  public pan(deltaBars: number): void {
    if (!Number.isFinite(deltaBars)) {
      return;
    }
    this.rangeStart = this.clampStart(this.rangeStart + Math.round(deltaBars));
    this.invalidateVisibleData();
  }

  public zoom(scale: number, anchorRatio = 0.5): void {
    const length = this.collection.getTimePointCount(this.replayCutoffTime);
    if (!Number.isFinite(scale) || scale <= 0 || length === 0) {
      return;
    }

    const safeAnchor = Math.min(1, Math.max(0, anchorRatio));
    const anchorIndex = this.rangeStart + Math.round((this.visibleCount - 1) * safeAnchor);
    const nextCount = Math.max(1, Math.min(length, Math.round(this.visibleCount * scale)));
    this.visibleCount = nextCount;
    this.rangeStart = this.clampStart(anchorIndex - Math.round((nextCount - 1) * safeAnchor));
    this.invalidateVisibleData();
  }

  public getVisibleData(): VisibleChartData {
    if (this.visibleDataCache !== null) return this.visibleDataCache;
    const from = this.clampStart(this.rangeStart);
    const to = Math.min(this.collection.getTimePointCount(this.replayCutoffTime), from + this.visibleCount);
    const visibleTimes = this.collection.getTimePointsRange(from, to, this.replayCutoffTime);
    const firstTime = visibleTimes[0];
    const lastTime = visibleTimes[visibleTimes.length - 1];
    const series = firstTime === undefined || lastTime === undefined
      ? []
      : this.collection.getVisible(firstTime, Math.min(Number.MAX_SAFE_INTEGER, lastTime + 1), this.replayCutoffTime, false);
    const primary = this.primaryCandleId === null ? undefined : series.find((item) => item.id === this.primaryCandleId);
    const panes = this.paneLayout.getConfigs().map((pane) => ({
      id: pane.id,
      preferredHeight: pane.preferredHeight,
      minHeight: pane.minHeight,
      series: series.filter((item) => item.paneId === pane.id),
    }));
    this.visibleDataCache = {
      series,
      panes,
      times: visibleTimes,
      candles: primary === undefined ? [] : primary.data as Candle[],
      from,
      to,
    };
    return this.visibleDataCache;
  }

  public get allCandles(): Candle[] {
    return this.primaryCandleId === null ? [] : this.collection.get(this.primaryCandleId, this.replayCutoffTime).data as Candle[];
  }

  public getLatestCandleTime(): number | undefined {
    return this.primaryCandleId === null
      ? undefined
      : this.collection.getLatestTime(this.primaryCandleId, this.replayCutoffTime);
  }

  public isPrimaryCandleSeries(id: string): boolean {
    return this.primaryCandleId === id;
  }

  public get barSpacing(): number {
    return this.viewportWidth / Math.max(this.visibleCount, 1);
  }

  private ensurePrimaryCandles(): string {
    if (this.primaryCandleId !== null) {
      return this.primaryCandleId;
    }
    this.primaryCandleId = this.collection.add("candlestick");
    return this.primaryCandleId;
  }

  private resolvePane(type: SeriesType, requestedPane: string | undefined): string {
    if (requestedPane === "new") {
      return this.paneLayout.add({ height: 160 });
    }
    const paneId = requestedPane ?? (type === "volume" || type === "histogram" ? "volume" : "main");
    if (!this.paneLayout.has(paneId)) {
      this.paneLayout.add({ id: paneId, height: type === "volume" || type === "histogram" ? 120 : 160 });
    }
    return paneId;
  }

  private resetToLatest(): void {
    this.resetView();
  }

  private isAtLatest(): boolean {
    return this.rangeStart + this.visibleCount >= this.collection.getTimePointCount(this.replayCutoffTime);
  }

  private calculateVisibleCount(): number {
    const length = this.collection.getTimePointCount(this.replayCutoffTime);
    if (length === 0) {
      return 1;
    }
    return Math.min(length, Math.max(1, Math.floor(this.viewportWidth / 8)));
  }

  private clampStart(start: number): number {
    const length = this.collection.getTimePointCount(this.replayCutoffTime);
    return Math.max(0, Math.min(Math.max(0, length - this.visibleCount), Math.round(start)));
  }

  private getTimeAxis(): readonly number[] {
    if (this.timeAxisCache === null) this.timeAxisCache = this.collection.getTimePoints();
    return this.timeAxisCache;
  }

  private invalidateTimeAxis(): void {
    this.timeAxisCache = null;
    this.visibleDataCache = null;
  }

  private invalidateVisibleData(): void {
    this.visibleDataCache = null;
  }
}

function lowerBound(values: readonly number[], target: number): number {
  let low = 0;
  let high = values.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if ((values[middle] ?? Number.POSITIVE_INFINITY) < target) low = middle + 1;
    else high = middle;
  }
  return low;
}

function upperBound(values: readonly number[], target: number): number {
  let low = 0;
  let high = values.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if ((values[middle] ?? Number.POSITIVE_INFINITY) <= target) low = middle + 1;
    else high = middle;
  }
  return low;
}
