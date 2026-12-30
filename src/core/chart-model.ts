import { PaneLayout, type PaneConfig } from "./pane-layout.js";
import { isCandleSeriesType } from "./candle-series.js";
import {
  SeriesCollection,
  getSeriesCollectionDataView,
  getSeriesCollectionTimePointsView,
  setSeriesCollectionData,
  adoptSeriesCollectionData,
  adoptSeriesCollectionCandleData,
  adoptSeriesCollectionTimeAxis,
  replaceSeriesCollectionDataFromTime,
  updateSeriesCollectionPoint,
  type SeriesData,
  type SeriesSnapshot,
} from "./series-store.js";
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
  /** Time-domain boundaries for the current viewport, including blank space. */
  viewportStartTime: number | null;
  viewportEndTime: number | null;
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
  /** Whether a live data update is allowed to advance the right edge. */
  private followLatest = true;
  private primaryCandleId: string | null = null;
  private replayCutoffTime: number | null = null;
  private timeAxisCache: readonly number[] | null = null;
  private visibleDataCache: VisibleChartData | null = null;

  public addSeries(type: SeriesType, options: SeriesOptions = {}): string {
    const paneId = this.resolvePane(type, options.pane);
    const id = this.collection.add(type, { ...options, pane: paneId });
    if (isCandleSeriesType(type) && this.primaryCandleId === null) {
      this.primaryCandleId = id;
    }
    this.invalidateVisibleData();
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
    this.followLatest = true;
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
    this.invalidateVisibleData();
  }

  public getReplayCutoff(): number | null {
    return this.replayCutoffTime;
  }

  public setSeriesData(id: string, data: SeriesData): void {
    const hadTimePoints = this.collection.getTimePointCount(this.replayCutoffTime) > 0;
    const wasAtLatest = this.followLatest && this.isAtLatest();
    const timeAxisChanged = setSeriesCollectionData(this.collection, id, data);
    if (!hadTimePoints) this.resetToLatest();
    else this.preserveViewportAfterDataChange(wasAtLatest);
    if (timeAxisChanged) this.invalidateTimeAxis();
    else this.invalidateVisibleData();
  }

  /** @internal Adopt a newly allocated, validated indicator projection. */
  // @ts-ignore -- module-local adapter accesses this private method by structural cast below.
  private setOwnedSeriesData(id: string, data: SeriesPoint[], axisIsCoveredByPrimary = false): void {
    const hadTimePoints = this.collection.getTimePointCount(this.replayCutoffTime) > 0;
    const wasAtLatest = this.followLatest && this.isAtLatest();
    const timeAxisChanged = adoptSeriesCollectionData(this.collection, id, data as SeriesData, axisIsCoveredByPrimary);
    if (!hadTimePoints) this.resetToLatest();
    else this.preserveViewportAfterDataChange(wasAtLatest);
    if (timeAxisChanged) this.invalidateTimeAxis();
    else this.invalidateVisibleData();
  }

  /** @internal Adopt only the changed suffix of a trusted derived series. */
  // @ts-ignore -- module-local adapter accesses this private method by structural cast below.
  private replaceOwnedSeriesDataFromTime(id: string, fromTime: number, data: SeriesPoint[], axisIsCoveredByPrimary = false): void {
    const hadTimePoints = this.collection.getTimePointCount(this.replayCutoffTime) > 0;
    const wasAtLatest = this.followLatest && this.isAtLatest();
    const timeAxisChanged = replaceSeriesCollectionDataFromTime(this.collection, id, fromTime, data, axisIsCoveredByPrimary);
    if (!hadTimePoints) this.resetToLatest();
    else this.preserveViewportAfterDataChange(wasAtLatest);
    if (timeAxisChanged) this.invalidateTimeAxis();
    else this.invalidateVisibleData();
  }

  public updateSeries(id: string, point: SeriesPoint): void {
    const hadTimePoints = this.collection.getTimePointCount(this.replayCutoffTime) > 0;
    const wasAtLatest = this.followLatest && this.isAtLatest();
    const timeAxisChanged = updateSeriesCollectionPoint(this.collection, id, point);
    if (!hadTimePoints) this.resetToLatest();
    else this.preserveViewportAfterDataChange(wasAtLatest);
    if (timeAxisChanged) this.invalidateTimeAxis();
    else this.invalidateVisibleData();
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

  /** Internal lifecycle diagnostic used when rebuilding a derived display. */
  public isFollowingLatest(): boolean {
    return this.followLatest;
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
      this.followLatest = false;
      this.invalidateVisibleData();
      return;
    }
    const firstTime = times[0]!;
    const lastTime = times[times.length - 1]!;
    const from = fromTime < firstTime || fromTime > lastTime
      ? Math.floor(this.indexForTime(fromTime, times))
      : lowerBound(times, fromTime);
    const to = toTime > lastTime
      ? Math.ceil(this.indexForTime(toTime, times)) + 1
      : Math.max(from + 1, upperBound(times, toTime));
    this.rangeStart = from;
    this.visibleCount = Math.max(1, to - from);
    this.followLatest = false;
    this.invalidateVisibleData();
  }

  public setViewportState(state: { rangeStart: number; visibleCount: number }): void {
    if (!Number.isInteger(state.rangeStart) || !Number.isInteger(state.visibleCount) || state.visibleCount < 1 || state.visibleCount > MAX_VISIBLE_COUNT) {
      throw new Error("Invalid viewport state");
    }
    this.visibleCount = state.visibleCount;
    this.rangeStart = state.rangeStart;
    this.followLatest = false;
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

  /** @internal Adopt validated app data and already aligned series without rebuilding their time union. */
  // @ts-ignore -- module-local adapter invokes this private method structurally.
  private setPreparedOwnedData(candles: Candle[], times: number[], alignedSeries: readonly { readonly id: string; readonly data: SeriesPoint[]; readonly styleTransitions: number[] }[]): void {
    const id = this.ensurePrimaryCandles();
    adoptSeriesCollectionCandleData(this.collection, id, candles, times);
    for (const series of alignedSeries) adoptSeriesCollectionData(this.collection, series.id, series.data as SeriesData, true, times, series.styleTransitions);
    adoptSeriesCollectionTimeAxis(this.collection, times);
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

    const wasAtLatest = this.followLatest && this.isAtLatest();
    this.viewportWidth = width;
    const length = this.collection.getTimePointCount(this.replayCutoffTime);
    if (length === 0) {
      this.visibleCount = 1;
      this.rangeStart = 0;
    } else {
      if (wasAtLatest) {
        this.rangeStart = Math.max(0, length - this.visibleCount);
      }
    }
    this.invalidateVisibleData();
  }

  /** Show every timestamp in the shared time axis. */
  public fitContent(): void {
    const length = this.collection.getTimePointCount(this.replayCutoffTime);
    const nextVisibleCount = Math.max(1, length);
    this.followLatest = false;
    if (this.visibleCount === nextVisibleCount && this.rangeStart === 0) return;
    this.visibleCount = nextVisibleCount;
    this.rangeStart = 0;
    this.invalidateVisibleData();
  }

  /** Restore the default density and follow the newest data. */
  public resetView(): void {
    this.followLatest = true;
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
    if (followLatest) {
      this.rangeStart = Math.max(0, length - this.visibleCount);
    }
  }

  public pan(deltaBars: number): void {
    if (!Number.isFinite(deltaBars)) {
      return;
    }
    this.followLatest = false;
    this.rangeStart = Math.round(this.rangeStart + deltaBars);
    this.invalidateVisibleData();
  }

  /** Set bar density around an anchor without clamping the viewport to data. */
  public setVisibleCount(count: number, anchorRatio = 0.5): void {
    if (!Number.isFinite(count) || count < 1 || this.collection.getTimePointCount(this.replayCutoffTime) === 0) return;
    this.followLatest = false;
    const safeAnchor = Math.min(1, Math.max(0, anchorRatio));
    const anchorIndex = this.rangeStart + Math.round((this.visibleCount - 1) * safeAnchor);
    this.visibleCount = Math.max(1, Math.min(MAX_VISIBLE_COUNT, Math.round(count)));
    this.rangeStart = Math.round(anchorIndex - Math.round((this.visibleCount - 1) * safeAnchor));
    this.invalidateVisibleData();
  }

  public zoom(scale: number, anchorRatio = 0.5): void {
    const length = this.collection.getTimePointCount(this.replayCutoffTime);
    if (!Number.isFinite(scale) || scale <= 0 || length === 0) {
      return;
    }

    this.setVisibleCount(this.visibleCount * scale, anchorRatio);
  }

  public getVisibleData(): VisibleChartData {
    if (this.visibleDataCache !== null) return this.visibleDataCache;
    const length = this.collection.getTimePointCount(this.replayCutoffTime);
    const from = this.rangeStart;
    const to = this.rangeStart + this.visibleCount;
    const dataFrom = Math.max(0, Math.floor(from));
    const dataTo = Math.min(length, Math.ceil(to));
    const visibleTimes = dataFrom < dataTo
      ? this.collection.getTimePointsRange(dataFrom, dataTo, this.replayCutoffTime)
      : [];
    const firstTime = visibleTimes[0];
    const lastTime = visibleTimes[visibleTimes.length - 1];
    const series = firstTime === undefined || lastTime === undefined
      ? []
      : this.collection.getVisible(firstTime, Math.min(Number.MAX_SAFE_INTEGER, lastTime + 1), this.replayCutoffTime, false);
    const viewportStartTime = this.timeForIndex(from, length);
    const viewportEndTime = this.timeForIndex(Math.max(from, to - 1), length);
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
      viewportStartTime,
      viewportEndTime,
      candles: primary === undefined ? [] : primary.data as Candle[],
      from,
      to,
    };
    return this.visibleDataCache;
  }

  public get allCandles(): Candle[] {
    return this.primaryCandleId === null ? [] : this.collection.get(this.primaryCandleId, this.replayCutoffTime).data as Candle[];
  }

  /** @internal Read the owned raw candle source without allocating a defensive clone. */
  // @ts-ignore -- module-local adapter accesses this private getter by structural cast below.
  private get allCandlesView(): readonly Candle[] {
    return this.primaryCandleId === null ? [] : getSeriesCollectionDataView(this.collection, this.primaryCandleId, this.replayCutoffTime) as readonly Candle[];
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

  private getTimeAxis(): readonly number[] {
    if (this.timeAxisCache === null) this.timeAxisCache = getSeriesCollectionTimePointsView(this.collection);
    return this.timeAxisCache;
  }

  private invalidateTimeAxis(): void {
    this.timeAxisCache = null;
    this.visibleDataCache = null;
  }

  private invalidateVisibleData(): void {
    this.visibleDataCache = null;
  }

  private timeForIndex(index: number, length: number): number | null {
    if (length === 0) return null;
    const safeIndex = Number.isFinite(index) ? index : 0;
    const first = this.collection.getTimePointsRange(0, Math.min(2, length), this.replayCutoffTime);
    if (safeIndex <= 0) {
      const start = first[0] ?? 0;
      const delta = (first[1] ?? start + 1) - start || 1;
      return start + safeIndex * delta;
    }
    if (safeIndex >= length - 1) {
      const tail = this.collection.getTimePointsRange(Math.max(0, length - 2), length, this.replayCutoffTime);
      const end = tail.at(-1) ?? 0;
      const delta = end - (tail.at(-2) ?? end - 1) || 1;
      return end + (safeIndex - (length - 1)) * delta;
    }
    const base = Math.floor(safeIndex);
    const points = this.collection.getTimePointsRange(base, Math.min(length, base + 2), this.replayCutoffTime);
    const start = points[0] ?? 0;
    const delta = (points[1] ?? start + 1) - start || 1;
    return start + (safeIndex - base) * delta;
  }

  private indexForTime(time: number, times: readonly number[]): number {
    if (times.length === 1) return time < times[0]! ? -1 : time > times[0]! ? 1 : 0;
    const first = times[0]!;
    const second = times[1]!;
    const last = times[times.length - 1]!;
    const previous = times[times.length - 2]!;
    if (time <= first) return (time - first) / (second - first || 1);
    if (time >= last) return times.length - 1 + (time - last) / (last - previous || 1);
    const upper = upperBound(times, time);
    const right = Math.min(times.length - 1, Math.max(1, upper));
    const left = right - 1;
    const leftTime = times[left]!;
    const rightTime = times[right]!;
    return left + (time - leftTime) / (rightTime - leftTime || 1);
  }
}

interface ChartModelInternal {
  get allCandlesView(): readonly Candle[];
  setOwnedSeriesData(id: string, data: SeriesPoint[], axisIsCoveredByPrimary?: boolean): void;
  replaceOwnedSeriesDataFromTime(id: string, fromTime: number, data: SeriesPoint[], axisIsCoveredByPrimary?: boolean): void;
  setPreparedOwnedData(candles: Candle[], times: number[], alignedSeries: readonly { readonly id: string; readonly data: SeriesPoint[]; readonly styleTransitions: number[] }[]): void;
}

function chartModelInternal(model: ChartModel): ChartModelInternal {
  return model as unknown as ChartModelInternal;
}

/** @internal Read model-owned candle storage without the public defensive clone. */
export function getChartModelCandleView(model: ChartModel): readonly Candle[] { return chartModelInternal(model).allCandlesView; }
/** @internal Adopt a built-in indicator's newly allocated point output. */
export function setChartModelOwnedSeriesData(model: ChartModel, id: string, data: SeriesPoint[], axisIsCoveredByPrimary = false): void {
  chartModelInternal(model).setOwnedSeriesData(id, data, axisIsCoveredByPrimary);
}
/** @internal Adopt worker-prepared chart arrays and matching source-aligned series. */
export function setChartModelPreparedOwnedData(model: ChartModel, candles: Candle[], times: number[], alignedSeries: readonly { readonly id: string; readonly data: SeriesPoint[]; readonly styleTransitions: number[] }[]): void {
  chartModelInternal(model).setPreparedOwnedData(candles, times, alignedSeries);
}
/** @internal Replace only a trusted built-in indicator output suffix. */
export function replaceChartModelOwnedSeriesDataFromTime(model: ChartModel, id: string, fromTime: number, data: SeriesPoint[], axisIsCoveredByPrimary = false): void {
  chartModelInternal(model).replaceOwnedSeriesDataFromTime(id, fromTime, data, axisIsCoveredByPrimary);
}

const MAX_VISIBLE_COUNT = 1_000_000;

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
