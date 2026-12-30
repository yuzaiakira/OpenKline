import {
  CandleStore,
  adoptCandleStoreData,
  getCandleStoreMutation,
  getCandleStoreRangeExtremaByTime,
  getCandleStoreRevision,
  getCandleStoreRangeView,
  getCandleStoreTimesView,
  getCandleStoreView,
} from "./candle-store.js";
import { createHeikinAshiCandle, isCandleSeriesType, toHeikinAshi } from "./candle-series.js";
import {
  PointStore,
  adoptPointStoreData,
  adoptPreparedPointStoreData,
  getPointStoreMutation,
  getPointStoreRangeExtremaByTime,
  getPointStoreRevision,
  getPointStoreView,
  replacePointStoreFromTime,
  type TimeValuePoint,
} from "./point-store.js";
import type {
  Candle,
  SeriesBand,
  SeriesOptions,
  SeriesPoint,
  SeriesStyle,
  SeriesType,
} from "../types.js";

export type SeriesData = readonly Candle[] | readonly TimeValuePoint[];

export interface SeriesSnapshot {
  id: string;
  type: SeriesType;
  paneId: string;
  title?: string;
  style: SeriesStyle;
  band?: SeriesBand;
  scaleReferencePrice?: number;
  data: SeriesPoint[];
}

export interface SeriesSnapshotSource {
  readonly identity: object;
  readonly revision: number;
  readonly data: readonly SeriesPoint[];
  readonly startIndex: number;
  readonly lastMutation: Readonly<{ revision: number; index: number; kind: "reset" | "append" | "replace" | "insert" }>;
}

/** Private renderer mode used by unpublished experimental chart-style adapters. */
export type InternalExperimentalRenderMode = "standard" | "step-line" | "line-markers" | "high-low" | "high-low-close" | "price-columns" | "equivolume";

const snapshotSources = new WeakMap<SeriesSnapshot, SeriesSnapshotSource>();
const snapshotRanges = new WeakMap<SeriesSnapshot, { readonly min: number; readonly max: number }>();
const snapshotExperimentalModes = new WeakMap<SeriesSnapshot, InternalExperimentalRenderMode>();

/** @internal Backing-store revision information for renderer-owned caches. */
export function getSeriesSnapshotSource(snapshot: SeriesSnapshot): SeriesSnapshotSource | undefined {
  return snapshotSources.get(snapshot);
}

/** @internal Exact range for coordinate preparation; omitted from snapshot shape. */
export function getSeriesSnapshotRange(snapshot: SeriesSnapshot): { readonly min: number; readonly max: number } | undefined {
  return snapshotRanges.get(snapshot);
}

/** @internal Renderer hint remains out of public style and workspace documents. */
export function getSeriesSnapshotExperimentalMode(snapshot: SeriesSnapshot): InternalExperimentalRenderMode {
  return snapshotExperimentalModes.get(snapshot) ?? "standard";
}

interface StoredSeries {
  id: string;
  type: SeriesType;
  paneId: string;
  title?: string;
  style: SeriesStyle;
  band?: SeriesBand;
  scaleReferencePrice?: number;
  experimentalRenderMode?: InternalExperimentalRenderMode;
  store: CandleStore | PointStore;
}

interface CandleRangeBlock { readonly min: number; readonly max: number }
const heikinAshiRangeBlocks = new WeakMap<readonly Candle[], readonly CandleRangeBlock[]>();
const RANGE_BLOCK_SIZE = 256;

export class SeriesCollection {
  private readonly series = new Map<string, StoredSeries>();
  private readonly heikinAshiCache = new WeakMap<CandleStore, { revision: number; cutoffTime: number | null; data: Candle[] }>();
  private nextId = 1;
  private timesCache: number[] | null = null;
  private timesSetCache: Set<number> | null = null;

  public add(type: SeriesType, options: SeriesOptions = {}): string {
    const id = options.id ?? `${type}-${this.nextId++}`;
    if (this.series.has(id)) {
      throw new Error(`Series id already exists: ${id}`);
    }
    this.series.set(id, {
      id,
      type,
      paneId: options.pane ?? "main",
      ...(options.title === undefined ? {} : { title: options.title }),
      style: { ...options.style },
      ...(options.band === undefined ? {} : { band: { ...options.band } }),
      ...(options.scaleReferencePrice === undefined ? {} : { scaleReferencePrice: validateScaleReferencePrice(options.scaleReferencePrice) }),
      store: isCandleSeriesType(type) ? new CandleStore() : new PointStore(),
    });
    return id;
  }

  public remove(id: string): void {
    if (!this.series.delete(id)) {
      throw new Error(`Unknown series id: ${id}`);
    }
    this.invalidateTimes();
  }

  public clear(): void {
    this.series.clear();
    this.invalidateTimes();
  }

  public setData(id: string, data: SeriesData): void {
    this.setDataWithAxisChange(id, data);
  }

  private setDataWithAxisChange(id: string, data: SeriesData): boolean {
    const series = this.require(id);
    const preservesAxis = this.canAddSeriesTimesWithoutChangingUnion(series, data);
    if (isCandleSeriesType(series.type)) {
      if (data.length > 0 && !isCandleData(data)) {
        throw new Error(`Series ${id} requires OHLCV candle data`);
      }
      (series.store as CandleStore).setData(data as readonly Candle[]);
    } else {
      if (data.length > 0 && isCandleData(data)) {
        throw new Error(`Series ${id} requires time/value points`);
      }
      (series.store as PointStore).setData(data as readonly TimeValuePoint[]);
    }
    if (!preservesAxis) this.invalidateTimes();
    return !preservesAxis;
  }

  /** Adopt a chart-owned validated snapshot for the primary render source. */
  public adoptData(id: string, data: SeriesData): void {
    this.adoptDataWithAxisChange(id, data);
  }

  private adoptDataWithAxisChange(id: string, data: SeriesData, axisIsCoveredByPrimary = false, preparedTimes?: number[], styleTransitions?: number[]): boolean {
    const series = this.require(id);
    const preservesAxis = axisIsCoveredByPrimary || this.canAddSeriesTimesWithoutChangingUnion(series, data);
    if (isCandleSeriesType(series.type)) {
      adoptCandleStoreData(series.store as CandleStore, data as Candle[], preparedTimes);
    } else if (preparedTimes !== undefined && styleTransitions !== undefined) {
      adoptPreparedPointStoreData(series.store as PointStore, data as TimeValuePoint[], preparedTimes, styleTransitions);
    } else {
      adoptPointStoreData(series.store as PointStore, data as TimeValuePoint[]);
    }
    if (!preservesAxis) this.invalidateTimes();
    return !preservesAxis;
  }

  /** @internal Replace an owned indicator output tail without reprocessing its prefix. */
  // @ts-ignore -- module-local adapter accesses this private method by structural cast below.
  private replaceDataFromTimeWithAxisChange(id: string, fromTime: number, data: SeriesData, axisIsCoveredByPrimary = false): boolean {
    const series = this.require(id);
    if (isCandleSeriesType(series.type) || (data.length > 0 && isCandleData(data))) {
      throw new Error(`Series ${id} requires time/value point data`);
    }
    const preservesAxis = axisIsCoveredByPrimary || this.canAddSeriesTimesWithoutChangingUnion(series, data);
    replacePointStoreFromTime(series.store as PointStore, fromTime, data as readonly TimeValuePoint[]);
    if (!preservesAxis) this.invalidateTimes();
    return !preservesAxis;
  }

  /** @internal Read the store-owned source without copying for internal calculations. */
  // @ts-ignore -- module-local adapter accesses this private method by structural cast below.
  private getDataView(id: string, cutoffTime: number | null = null): readonly SeriesPoint[] {
    const series = this.require(id);
    if (series.store instanceof CandleStore) {
      if (cutoffTime === null || cutoffTime === Number.MAX_SAFE_INTEGER) return getCandleStoreView(series.store);
      const end = cutoffTime === Number.NEGATIVE_INFINITY ? Number.NEGATIVE_INFINITY : cutoffTime + 1;
      return getCandleStoreRangeView(series.store, Number.NEGATIVE_INFINITY, end);
    }
    if (cutoffTime === null || cutoffTime === Number.MAX_SAFE_INTEGER) return getPointStoreView(series.store);
    const end = cutoffTime === Number.NEGATIVE_INFINITY ? Number.NEGATIVE_INFINITY : cutoffTime + 1;
    return series.store.getRangeByTimeView(Number.NEGATIVE_INFINITY, end);
  }

  public update(id: string, point: SeriesPoint): void {
    this.updateWithAxisChange(id, point);
  }

  private updateWithAxisChange(id: string, point: SeriesPoint): boolean {
    const series = this.require(id);
    const cachedTimes = this.timesCache;
    const cachedSet = this.timesSetCache;
    if (isCandleSeriesType(series.type)) {
      if (!isCandle(point)) {
        throw new Error(`Series ${id} requires an OHLCV candle update`);
      }
      (series.store as CandleStore).update(point);
    } else {
      if (isCandle(point)) {
        throw new Error(`Series ${id} requires a time/value update`);
      }
      (series.store as PointStore).update(point);
    }
    if (cachedTimes === null) {
      this.invalidateTimes();
      return true;
    } else if ((cachedSet?.has(point.time) ?? this.hasSortedTime(cachedTimes, point.time))) {
      // Replacing an existing timestamp does not change the shared time axis.
      return false;
    } else if (point.time > (cachedTimes[cachedTimes.length - 1] ?? Number.NEGATIVE_INFINITY)) {
      cachedTimes.push(point.time);
      cachedSet?.add(point.time);
      return false;
    } else {
      // Historical insertion may belong anywhere in the sorted union.
      this.invalidateTimes();
      return true;
    }
  }

  public setStyle(id: string, style: SeriesStyle): void {
    const series = this.require(id);
    const experimentalMode = (style as SeriesStyle & { readonly __openklineExperimentalMode?: unknown }).__openklineExperimentalMode;
    if (experimentalMode === undefined || experimentalMode === "standard") delete series.experimentalRenderMode;
    else if (isExperimentalRenderMode(experimentalMode)) series.experimentalRenderMode = experimentalMode;
    const nextStyle = { ...style } as SeriesStyle & { __openklineExperimentalMode?: unknown };
    delete nextStyle.__openklineExperimentalMode;
    series.style = { ...series.style, ...nextStyle };
  }

  public setScaleReferencePrice(id: string, referencePrice: number | undefined): void {
    const series = this.require(id);
    if (referencePrice === undefined) {
      delete series.scaleReferencePrice;
      return;
    }
    series.scaleReferencePrice = validateScaleReferencePrice(referencePrice);
  }

  public setPane(id: string, paneId: string): void {
    const series = this.require(id);
    series.paneId = paneId;
  }

  public getPaneId(id: string): string {
    return this.require(id).paneId;
  }

  public getLatestTime(id: string, cutoffTime: number | null = null): number | undefined {
    const series = this.require(id);
    return series.store instanceof CandleStore
      ? series.store.getLatestTime(cutoffTime)
      : series.store.getTimes().at(-1);
  }

  public get(id: string, cutoffTime: number | null = null): SeriesSnapshot {
    const series = this.require(id);
    return this.snapshot(series, cutoffTime);
  }

  public getIds(): string[] {
    return [...this.series.keys()];
  }

  public getTimePoints(): number[] {
    if (this.timesCache !== null) {
      return [...this.timesCache];
    }
    const entries = [...this.series.values()];
    if (entries.length === 1) {
      this.timesCache = [...this.getTimesView(entries[0]!)];
      this.timesSetCache = null;
      return [...this.timesCache];
    }
    const times = new Set<number>();
    for (const series of entries) {
      for (const time of this.getTimesView(series)) {
        times.add(time);
      }
    }
    this.timesCache = [...times].sort((left, right) => left - right);
    this.timesSetCache = new Set(this.timesCache);
    return [...this.timesCache];
  }

  /** @internal Adopt a prevalidated, shared primary time index. */
  // @ts-ignore -- module-local adapter accesses this private method structurally.
  private adoptCanonicalTimeAxis(times: number[]): void {
    this.timesCache = times;
    this.timesSetCache = null;
  }

  /** @internal Adopt validated candle and timestamp arrays without rebuilding either. */
  // @ts-ignore -- module-local adapter accesses this private method structurally.
  private adoptOwnedCandleData(id: string, candles: Candle[], times: number[]): void {
    const series = this.require(id);
    if (!isCandleSeriesType(series.type)) throw new Error(`Series ${id} is not a candle series`);
    if (times.length !== candles.length) throw new RangeError("Prepared candle timestamps must match the owned candle count");
    adoptCandleStoreData(series.store as CandleStore, candles, times);
    this.invalidateTimes();
  }

  /** @internal Stable chart-owned time-axis reference updated in place by mutations. */
  // @ts-ignore -- module-local adapter accesses this private method by structural cast below.
  private getTimePointsView(): readonly number[] {
    if (this.timesCache === null) this.getTimePoints();
    return this.timesCache ?? [];
  }

  public getTimePointCount(cutoffTime: number | null = null): number {
    if (this.timesCache === null) this.getTimePoints();
    const times = this.timesCache ?? [];
    return cutoffTime === null ? times.length : upperBound(times, cutoffTime);
  }

  public getTimePointsRange(from: number, to: number, cutoffTime: number | null = null): number[] {
    if (this.timesCache === null) this.getTimePoints();
    const times = this.timesCache ?? [];
    const end = cutoffTime === null ? to : Math.min(to, upperBound(times, cutoffTime));
    if (from === 0 && end === times.length) return times;
    return times.slice(from, end);
  }

  public getVisible(fromTime: number, toTime: number, cutoffTime: number | null = null, cloneData = true): SeriesSnapshot[] {
    return [...this.series.values()].map((series) => this.createSnapshot(
      series,
      this.getRangeByTime(series, fromTime, toTime, cutoffTime, cloneData),
      cutoffTime,
    ));
  }

  private require(id: string): StoredSeries {
    const series = this.series.get(id);
    if (series === undefined) {
      throw new Error(`Unknown series id: ${id}`);
    }
    return series;
  }

  private canAddSeriesTimesWithoutChangingUnion(series: StoredSeries, data: SeriesData): boolean {
    if (this.timesCache === null || series.store.length !== 0) return false;
    const times = this.timesCache;
    if (data.length === 0) return true;
    // Building the axis cache from a single primary series intentionally avoids
    // a duplicate Set. When a later output series arrives, build that Set once
    // instead of doing a binary search for every one of its timestamps.
    if (this.timesSetCache === null) {
      if (!this.hasSortedTime(times, data[0]!.time)) return false;
      this.timesSetCache = new Set(times);
    }
    const cachedSet = this.timesSetCache;
    for (const point of data) {
      if (!cachedSet.has(point.time)) return false;
    }
    return true;
  }

  private snapshot(series: StoredSeries, cutoffTime: number | null): SeriesSnapshot {
    return this.createSnapshot(series, this.getRawSnapshotData(series, cutoffTime), cutoffTime);
  }

  private createSnapshot(series: StoredSeries, data: SeriesPoint[], cutoffTime: number | null = null): SeriesSnapshot {
    const first = data[0];
    const last = data.at(-1);
    let range: { min: number; max: number } | undefined;
    if (first !== undefined && last !== undefined) {
      if (series.store instanceof CandleStore && series.type !== "heikin-ashi") {
        range = getCandleStoreRangeExtremaByTime(series.store, first.time, last.time + 1);
      } else if (series.store instanceof CandleStore) {
        range = getCandleArrayExtrema(this.getHeikinAshiData(series, cutoffTime), first.time, last.time + 1);
      } else if (series.store instanceof PointStore) {
        range = getPointStoreRangeExtremaByTime(series.store, first.time, last.time + 1);
      } else {
        let min = Number.POSITIVE_INFINITY;
        let max = Number.NEGATIVE_INFINITY;
        for (const point of data) {
          if (isCandle(point)) {
            min = Math.min(min, point.low);
            max = Math.max(max, point.high);
          } else {
            min = Math.min(min, point.value);
            max = Math.max(max, point.value);
          }
        }
        range = { min, max };
      }
    }
    const snapshot: SeriesSnapshot = {
      id: series.id,
      type: series.type,
      paneId: series.paneId,
      ...(series.title === undefined ? {} : { title: series.title }),
      style: { ...series.style },
      ...(series.band === undefined ? {} : { band: { ...series.band } }),
      ...(series.scaleReferencePrice === undefined ? {} : { scaleReferencePrice: series.scaleReferencePrice }),
      data,
    };
    if (range !== undefined) snapshotRanges.set(snapshot, range);
    if (series.experimentalRenderMode !== undefined) snapshotExperimentalModes.set(snapshot, series.experimentalRenderMode);
    const store = series.store;
    const dataSource = store instanceof CandleStore && series.type === "heikin-ashi"
      ? this.getHeikinAshiData(series, cutoffTime)
      : store instanceof CandleStore ? getCandleStoreView(store) : getPointStoreView(store);
    snapshotSources.set(snapshot, {
      identity: store,
      revision: store instanceof CandleStore ? getCandleStoreRevision(store) : getPointStoreRevision(store),
      data: dataSource,
      startIndex: first === undefined ? 0 : lowerBoundSeriesTime(dataSource, first.time),
      lastMutation: store instanceof CandleStore ? getCandleStoreMutation(store) : getPointStoreMutation(store),
    });
    return snapshot;
  }

  private getTimesView(series: StoredSeries): readonly number[] {
    return series.store instanceof CandleStore ? getCandleStoreTimesView(series.store) : series.store.getTimesView();
  }

  private hasSortedTime(values: readonly number[], target: number): boolean {
    let low = 0;
    let high = values.length - 1;
    while (low <= high) {
      const middle = Math.floor((low + high) / 2);
      const value = values[middle];
      if (value === target) return true;
      if (value === undefined || value > target) high = middle - 1;
      else low = middle + 1;
    }
    return false;
  }

  private getRangeByTime(series: StoredSeries, from: number, to: number, cutoffTime: number | null = null, cloneData = true): SeriesPoint[] {
    const effectiveTo = cutoffTime === null
      ? to
      : Math.min(to, cutoffTime === Number.MAX_SAFE_INTEGER ? Number.POSITIVE_INFINITY : cutoffTime + 1);
    if (series.store instanceof CandleStore) {
      if (series.type !== "heikin-ashi") return cloneData ? series.store.getRangeByTime(from, effectiveTo) : getCandleStoreRangeView(series.store, from, effectiveTo) as Candle[];
      const derived = this.getHeikinAshiData(series, cutoffTime);
      const start = lowerBoundCandle(derived, from);
      const end = lowerBoundCandle(derived, effectiveTo);
      return !cloneData && start === 0 && end === derived.length ? derived : derived.slice(start, end);
    }
    return cloneData ? series.store.getRangeByTime(from, effectiveTo) : series.store.getRangeByTimeView(from, effectiveTo);
  }

  private getRawSnapshotData(series: StoredSeries, cutoffTime: number | null): SeriesPoint[] {
    const effectiveTo = cutoffTime === null
      ? Number.POSITIVE_INFINITY
      : cutoffTime === Number.MAX_SAFE_INTEGER ? Number.POSITIVE_INFINITY : cutoffTime + 1;
    return series.store.getRangeByTime(Number.NEGATIVE_INFINITY, effectiveTo);
  }

  private getHeikinAshiData(series: StoredSeries, cutoffTime: number | null): Candle[] {
    const store = series.store;
    if (!(store instanceof CandleStore)) return [];
    const normalizedCutoff = cutoffTime === Number.MAX_SAFE_INTEGER ? null : cutoffTime;
    const revision = getCandleStoreRevision(store);
    const cached = this.heikinAshiCache.get(store);
    if (cached?.revision === revision && cached.cutoffTime === normalizedCutoff) return cached.data;
    if (normalizedCutoff === null && cached?.cutoffTime === null && cached.revision + 1 === revision) {
      const mutation = getCandleStoreMutation(store);
      const raw = getCandleStoreView(store);
      if (mutation.kind === "append" && mutation.index === cached.data.length && raw.length === cached.data.length + 1) {
        const data = cached.data.slice();
        data.push(createHeikinAshiCandle(raw[mutation.index]!, data.at(-1)));
        this.heikinAshiCache.set(store, { revision, cutoffTime: null, data });
        return data;
      }
      if ((mutation.kind === "replace" || mutation.kind === "insert") && mutation.index <= cached.data.length) {
        const data = cached.data.slice(0, mutation.index);
        for (let index = mutation.index; index < raw.length; index += 1) {
          data.push(createHeikinAshiCandle(raw[index]!, data.at(-1)));
        }
        this.heikinAshiCache.set(store, { revision, cutoffTime: null, data });
        return data;
      }
    }
    const raw = normalizedCutoff === null
      ? getCandleStoreView(store)
      : getCandleStoreRangeView(store, Number.NEGATIVE_INFINITY, normalizedCutoff + 1) as Candle[];
    const data = toHeikinAshi(raw);
    this.heikinAshiCache.set(store, { revision, cutoffTime: normalizedCutoff, data });
    return data;
  }

  private invalidateTimes(): void {
    this.timesCache = null;
    this.timesSetCache = null;
  }
}

function isExperimentalRenderMode(value: unknown): value is InternalExperimentalRenderMode {
  return value === "standard" || value === "step-line" || value === "line-markers" || value === "high-low" || value === "high-low-close" || value === "price-columns" || value === "equivolume";
}

interface SeriesCollectionInternal {
  setDataWithAxisChange(id: string, data: SeriesData): boolean;
  adoptDataWithAxisChange(id: string, data: SeriesData, axisIsCoveredByPrimary?: boolean, preparedTimes?: number[], styleTransitions?: number[]): boolean;
  replaceDataFromTimeWithAxisChange(id: string, fromTime: number, data: SeriesData, axisIsCoveredByPrimary?: boolean): boolean;
  updateWithAxisChange(id: string, point: SeriesPoint): boolean;
  getDataView(id: string, cutoffTime?: number | null): readonly SeriesPoint[];
  getTimePointsView(): readonly number[];
}

function seriesCollectionInternal(collection: SeriesCollection): SeriesCollectionInternal {
  return collection as unknown as SeriesCollectionInternal;
}

/** @internal Return whether a data replacement changed the shared time axis. */
export function setSeriesCollectionData(collection: SeriesCollection, id: string, data: SeriesData): boolean {
  return seriesCollectionInternal(collection).setDataWithAxisChange(id, data);
}
/** @internal */
export function adoptSeriesCollectionData(collection: SeriesCollection, id: string, data: SeriesData, axisIsCoveredByPrimary = false, preparedTimes?: number[], styleTransitions?: number[]): boolean {
  return seriesCollectionInternal(collection).adoptDataWithAxisChange(id, data, axisIsCoveredByPrimary, preparedTimes, styleTransitions);
}

/** @internal Install a validated primary time axis after aligned series data adoption. */
export function adoptSeriesCollectionTimeAxis(collection: SeriesCollection, times: number[]): void {
  (collection as unknown as { adoptCanonicalTimeAxis(values: number[]): void }).adoptCanonicalTimeAxis(times);
}

/** @internal Adopt chunk-validated candle storage and its prebuilt time index. */
export function adoptSeriesCollectionCandleData(collection: SeriesCollection, id: string, candles: Candle[], times: number[]): void {
  (collection as unknown as { adoptOwnedCandleData(seriesId: string, rows: Candle[], timestamps: number[]): void }).adoptOwnedCandleData(id, candles, times);
}
/** @internal Replace a derived series suffix and preserve its unchanged prefix. */
export function replaceSeriesCollectionDataFromTime(collection: SeriesCollection, id: string, fromTime: number, data: SeriesPoint[], axisIsCoveredByPrimary = false): boolean {
  return seriesCollectionInternal(collection).replaceDataFromTimeWithAxisChange(id, fromTime, data as SeriesData, axisIsCoveredByPrimary);
}
/** @internal */
export function updateSeriesCollectionPoint(collection: SeriesCollection, id: string, point: SeriesPoint): boolean {
  return seriesCollectionInternal(collection).updateWithAxisChange(id, point);
}
/** @internal */
export function getSeriesCollectionDataView(collection: SeriesCollection, id: string, cutoffTime: number | null = null): readonly SeriesPoint[] {
  return seriesCollectionInternal(collection).getDataView(id, cutoffTime);
}
/** @internal */
export function getSeriesCollectionTimePointsView(collection: SeriesCollection): readonly number[] {
  return seriesCollectionInternal(collection).getTimePointsView();
}

function validateScaleReferencePrice(referencePrice: number): number {
  if (!Number.isFinite(referencePrice) || referencePrice <= 0) throw new Error("Series scaleReferencePrice must be a positive finite number");
  return referencePrice;
}

function isCandle(value: SeriesPoint): value is Candle {
  return "open" in value && "high" in value && "low" in value && "close" in value;
}

function isCandleData(data: SeriesData): data is readonly Candle[] {
  const first = data[0];
  return first !== undefined && isCandle(first);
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

function lowerBoundCandle(candles: readonly Candle[], target: number): number {
  let low = 0;
  let high = candles.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if ((candles[middle]?.time ?? Number.POSITIVE_INFINITY) < target) low = middle + 1;
    else high = middle;
  }
  return low;
}

function lowerBoundSeriesTime(points: readonly SeriesPoint[], target: number): number {
  let low = 0;
  let high = points.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if ((points[middle]?.time ?? Number.POSITIVE_INFINITY) < target) low = middle + 1;
    else high = middle;
  }
  return low;
}

function getCandleArrayExtrema(candles: readonly Candle[], fromTime: number, toTime: number): { min: number; max: number } | undefined {
  const start = lowerBoundCandle(candles, fromTime);
  const end = lowerBoundCandle(candles, toTime);
  if (start >= end) return undefined;
  let blocks = heikinAshiRangeBlocks.get(candles);
  if (blocks === undefined) {
    const next: CandleRangeBlock[] = [];
    for (let blockStart = 0; blockStart < candles.length; blockStart += RANGE_BLOCK_SIZE) {
      let min = Number.POSITIVE_INFINITY;
      let max = Number.NEGATIVE_INFINITY;
      const blockEnd = Math.min(candles.length, blockStart + RANGE_BLOCK_SIZE);
      for (let index = blockStart; index < blockEnd; index += 1) {
        const candle = candles[index]!;
        min = Math.min(min, candle.low);
        max = Math.max(max, candle.high);
      }
      next.push({ min, max });
    }
    blocks = next;
    heikinAshiRangeBlocks.set(candles, blocks);
  }
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  let index = start;
  while (index < end && index % RANGE_BLOCK_SIZE !== 0) {
    const candle = candles[index++]!;
    min = Math.min(min, candle.low);
    max = Math.max(max, candle.high);
  }
  while (index + RANGE_BLOCK_SIZE <= end) {
    const block = blocks[Math.floor(index / RANGE_BLOCK_SIZE)]!;
    min = Math.min(min, block.min);
    max = Math.max(max, block.max);
    index += RANGE_BLOCK_SIZE;
  }
  while (index < end) {
    const candle = candles[index++]!;
    min = Math.min(min, candle.low);
    max = Math.max(max, candle.high);
  }
  return { min, max };
}

