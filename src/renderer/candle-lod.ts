import { TimeScale } from "../core/scales.js";
import {
  CandleStore,
  getCandleStoreRangeExtremaByIndex,
  getCandleStoreView,
} from "../core/candle-store.js";
import {
  PointStore,
  appendPointStoreStyleExtremaIndices,
  appendPointStoreStyleTransitionIndices,
  getPointStoreRangeExtremaByIndex,
  getPointStoreView,
} from "../core/point-store.js";
import type { Candle } from "../types.js";

export interface CandleRenderPoint {
  readonly candle: Candle;
  readonly x: number;
}

interface CandleRenderBucket {
  readonly first: Candle;
  last: Candle;
  high: number;
  low: number;
  volume: number;
  hasVolume: boolean;
}

export interface CandleRenderPane {
  readonly left: number;
  readonly right: number;
}

export interface CandleLodSource {
  readonly identity: object;
  readonly revision: number;
  readonly data: readonly Candle[];
  readonly startIndex: number;
  readonly lastMutation: Readonly<{ revision: number; index: number; kind: "reset" | "append" | "replace" | "insert" }>;
}

interface CandleLodBlock {
  readonly highIndex: number;
  readonly lowIndex: number;
  readonly volume: number;
  readonly hasVolume: boolean;
}

interface CandleLodIndex {
  readonly revision: number;
  readonly data: readonly Candle[];
  readonly blocks: CandleLodBlock[];
}

export interface PointLodSource {
  readonly identity: object;
  readonly revision: number;
  readonly data: readonly { readonly time: number; readonly value: number; readonly color?: string }[];
  readonly startIndex: number;
  readonly lastMutation: Readonly<{ revision: number; index: number; kind: "reset" | "append" | "replace" | "insert" }>;
}

interface PointLodBlock {
  readonly minimumIndex: number;
  readonly maximumIndex: number;
}

interface PointLodIndex {
  readonly revision: number;
  readonly data: PointLodSource["data"];
  readonly blocks: PointLodBlock[];
}

const CANDLE_LOD_BLOCK_SIZE = 256;
const candleLodIndexes = new WeakMap<object, CandleLodIndex>();
const pointLodIndexes = new WeakMap<object, PointLodIndex>();

export interface PointRenderPoint<T extends { readonly time: number; readonly value: number } = { readonly time: number; readonly value: number }> {
  readonly point: T;
  readonly x: number;
}

export interface PointRenderPair<T extends { readonly time: number; readonly value: number } = { readonly time: number; readonly value: number }> {
  readonly upper: T;
  readonly lower: T;
  readonly x: number;
}

interface PointRenderBucket {
  first: number;
  last: number;
  minimum: number;
  maximum: number;
  minimumValue: number;
  maximumValue: number;
  styleSamples?: Map<string, PointStyleSamples>;
  crossingFirstStart?: number;
  crossingFirstEnd?: number;
  crossingLastStart?: number;
  crossingLastEnd?: number;
}

type PointStyleMode = "preserve-transitions" | "bucket-extrema";

interface PointStyleSamples {
  first: number;
  last: number;
  minimum: number;
  maximum: number;
  minimumValue: number;
  maximumValue: number;
}

/**
 * Build display-only candle aggregates when several source bars occupy one
 * CSS-pixel column. The source series is never changed: interaction, tooltips,
 * indicators, and scale calculations continue to consume the original data.
 */
export function prepareCandleRenderPoints(
  candles: readonly Candle[],
  timeScale: TimeScale,
  pane: CandleRenderPane,
  applyLod = true,
  source?: CandleLodSource,
): CandleRenderPoint[] {
  const pixelColumns = Math.max(1, Math.ceil(pane.right - pane.left));
  const maxIndividualCandles = Math.max(512, pixelColumns * 2);
  if (!applyLod || candles.length <= maxIndividualCandles) {
    return candles.map((candle) => ({ candle, x: timeScale.xForTime(candle.time) }));
  }

  if (source !== undefined) {
    const indexed = prepareIndexedCandleRenderPoints(candles, timeScale, pane, source, pixelColumns);
    if (indexed !== null) return indexed;
  }

  const buckets = new Map<number, CandleRenderBucket>();
  for (let index = 0; index < candles.length; index += 1) {
    const candle = candles[index]!;
    const x = timeScale.xForTime(candle.time);
    const column = Math.max(0, Math.min(pixelColumns - 1, Math.floor(x - pane.left)));
    const current = buckets.get(column);
    if (current === undefined) {
      buckets.set(column, {
        first: candle,
        last: candle,
        high: candle.high,
        low: candle.low,
        volume: candle.volume ?? 0,
        hasVolume: candle.volume !== undefined,
      });
      continue;
    }
    current.last = candle;
    current.high = Math.max(current.high, candle.high);
    current.low = Math.min(current.low, candle.low);
    if (candle.volume !== undefined) {
      current.volume += candle.volume;
      current.hasVolume = true;
    }
  }

  return [...buckets.entries()].map(([column, bucket]) => ({
    candle: {
      time: bucket.first.time,
      open: bucket.first.open,
      high: bucket.high,
      low: bucket.low,
      close: bucket.last.close,
      ...(bucket.hasVolume ? { volume: bucket.volume } : {}),
    },
    x: pane.left + column + 0.5,
  }));
}

function prepareIndexedCandleRenderPoints(
  candles: readonly Candle[],
  timeScale: TimeScale,
  pane: CandleRenderPane,
  source: CandleLodSource,
  pixelColumns: number,
): CandleRenderPoint[] | null {
  const data = source.data;
  const start = source.startIndex;
  const end = start + candles.length;
  if (start < 0 || end > data.length || data[start]?.time !== candles[0]?.time || data[end - 1]?.time !== candles.at(-1)?.time) return null;
  const store = getCandleStoreRangeView(source);
  const index = store === null ? getCandleLodIndex(source) : null;
  const selected: CandleRenderPoint[] = [];
  const blockSize = CANDLE_LOD_BLOCK_SIZE;
  for (let column = 0; column < pixelColumns; column += 1) {
    const edgeX = pane.left + column;
    const leftTime = timeScale.timeForX(edgeX);
    const rightTime = timeScale.timeForX(edgeX + 1);
    const rtl = rightTime < leftTime;
    const firstTime = Math.min(leftTime, rightTime);
    const lastTime = Math.max(leftTime, rightTime);
    const first = Math.max(start, rtl
      ? column === pixelColumns - 1 ? lowerBoundCandle(data, firstTime) : upperBoundCandle(data, firstTime)
      : lowerBoundCandle(data, firstTime));
    const lastExclusive = Math.min(end, rtl || column === pixelColumns - 1
      ? upperBoundCandle(data, lastTime)
      : lowerBoundCandle(data, lastTime));
    if (first >= lastExclusive) continue;
    let highIndex = first;
    let lowIndex = first;
    let volume: number | undefined;
    if (store !== null) {
      const extrema = store.getRangeExtremaByIndex(first, lastExclusive);
      if (extrema === undefined) continue;
      highIndex = extrema.maxIndex;
      lowIndex = extrema.minIndex;
    } else {
      let high = Number.NEGATIVE_INFINITY;
      let low = Number.POSITIVE_INFINITY;
      let hasVolume = false;
      volume = 0;
      let cursor = first;
      while (cursor < lastExclusive && cursor % blockSize !== 0) {
        const candle = data[cursor]!;
        if (candle.high > high) { high = candle.high; highIndex = cursor; }
        if (candle.low < low) { low = candle.low; lowIndex = cursor; }
        if (candle.volume !== undefined) { volume += candle.volume; hasVolume = true; }
        cursor += 1;
      }
      while (cursor + blockSize <= lastExclusive) {
        const block = index!.blocks[Math.floor(cursor / blockSize)]!;
        const blockHigh = data[block.highIndex]!.high;
        const blockLow = data[block.lowIndex]!.low;
        if (blockHigh > high) { high = blockHigh; highIndex = block.highIndex; }
        if (blockLow < low) { low = blockLow; lowIndex = block.lowIndex; }
        volume += block.volume;
        hasVolume ||= block.hasVolume;
        cursor += blockSize;
      }
      while (cursor < lastExclusive) {
        const candle = data[cursor]!;
        if (candle.high > high) { high = candle.high; highIndex = cursor; }
        if (candle.low < low) { low = candle.low; lowIndex = cursor; }
        if (candle.volume !== undefined) { volume += candle.volume; hasVolume = true; }
        cursor += 1;
      }
      if (!hasVolume) volume = undefined;
    }
    const firstCandle = data[first]!;
    const lastCandle = data[lastExclusive - 1]!;
    selected.push({
      candle: {
        time: firstCandle.time,
        open: firstCandle.open,
        high: data[highIndex]!.high,
        low: data[lowIndex]!.low,
        close: lastCandle.close,
        ...(volume === undefined ? {} : { volume }),
      },
      x: pane.left + column + 0.5,
    });
  }
  return selected;
}

interface CandleRangeView {
  getAllView(): readonly Candle[];
  getRangeExtremaByIndex(start: number, end: number): { min: number; max: number; minIndex: number; maxIndex: number } | undefined;
}

function getCandleStoreRangeView(source: CandleLodSource): CandleRangeView | null {
  const store = source.identity;
  if (!(store instanceof CandleStore) || getCandleStoreView(store) !== source.data) return null;
  return {
    getAllView: () => getCandleStoreView(store),
    getRangeExtremaByIndex: (start, end) => getCandleStoreRangeExtremaByIndex(store, start, end),
  };
}

function getCandleLodIndex(source: CandleLodSource): CandleLodIndex {
  const cached = candleLodIndexes.get(source.identity);
  if (cached?.data === source.data && cached.revision === source.revision) return cached;
  if (
    cached !== undefined
    && cached.revision + 1 === source.revision
    && source.lastMutation.revision === source.revision
    && (source.lastMutation.kind === "append" || source.lastMutation.kind === "replace")
  ) {
    updateCandleLodBlock(cached.blocks, source.data, source.lastMutation.kind, source.lastMutation.index);
    const updated = { revision: source.revision, data: source.data, blocks: cached.blocks };
    candleLodIndexes.set(source.identity, updated);
    return updated;
  }
  const blocks: CandleLodBlock[] = [];
  for (let start = 0; start < source.data.length; start += CANDLE_LOD_BLOCK_SIZE) {
    blocks.push(createCandleLodBlock(source.data, start, Math.min(source.data.length, start + CANDLE_LOD_BLOCK_SIZE)));
  }
  const created = { revision: source.revision, data: source.data, blocks };
  candleLodIndexes.set(source.identity, created);
  return created;
}

function createCandleLodBlock(data: readonly Candle[], start: number, end: number): CandleLodBlock {
  let highIndex = start;
  let lowIndex = start;
  let volume = 0;
  let hasVolume = false;
  for (let index = start; index < end; index += 1) {
    const candle = data[index]!;
    if (candle.high > data[highIndex]!.high) highIndex = index;
    if (candle.low < data[lowIndex]!.low) lowIndex = index;
    if (candle.volume !== undefined) { volume += candle.volume; hasVolume = true; }
  }
  return { highIndex, lowIndex, volume, hasVolume };
}

function updateCandleLodBlock(blocks: CandleLodBlock[], data: readonly Candle[], kind: "append" | "replace", changedIndex: number): void {
  const blockIndex = Math.floor(changedIndex / CANDLE_LOD_BLOCK_SIZE);
  const start = blockIndex * CANDLE_LOD_BLOCK_SIZE;
  if (kind === "append" && changedIndex % CANDLE_LOD_BLOCK_SIZE === 0) {
    blocks.push(createCandleLodBlock(data, start, Math.min(data.length, start + CANDLE_LOD_BLOCK_SIZE)));
    return;
  }
  blocks[blockIndex] = createCandleLodBlock(data, start, Math.min(data.length, start + CANDLE_LOD_BLOCK_SIZE))!;
}

function lowerBoundCandle(candles: readonly Candle[], time: number): number {
  let low = 0;
  let high = candles.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if ((candles[middle]?.time ?? Number.POSITIVE_INFINITY) < time) low = middle + 1;
    else high = middle;
  }
  return low;
}

function upperBoundCandle(candles: readonly Candle[], time: number): number {
  let low = 0;
  let high = candles.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if ((candles[middle]?.time ?? Number.NEGATIVE_INFINITY) <= time) low = middle + 1;
    else high = middle;
  }
  return low;
}

/**
 * Shared display-only point LOD for lines, filled lines, baselines, and bars.
 * It keeps each pixel bucket's first, last, minimum, and maximum observations,
 * plus the first and last baseline-crossing pairs when a baseline is supplied.
 * Returned points preserve their original values, timestamps, order, and style.
 */
export function preparePointRenderPoints<T extends { readonly time: number; readonly value: number }>(
  points: readonly T[],
  timeScale: TimeScale,
  pane: CandleRenderPane,
  baseline?: number,
  source?: PointLodSource,
  styleMode: PointStyleMode = "preserve-transitions",
): readonly PointRenderPoint<T>[] {
  const width = Math.max(1, pane.right - pane.left);
  const pixelColumns = Math.max(1, Math.ceil(width));
  const maximumPoints = Math.max(512, Math.min(4_096, pixelColumns * 4));
  if (points.length <= maximumPoints) return points.map((point) => ({ point, x: timeScale.xForTime(point.time) }));
  if (source !== undefined && baseline === undefined) {
    const indexed = prepareIndexedPointRenderPoints(points, timeScale, pane, source, pixelColumns, styleMode);
    if (indexed !== null) return indexed as readonly PointRenderPoint<T>[];
  }

  const buckets = new Map<number, PointRenderBucket>();
  let previous: T | undefined;
  const styleTransitions = new Set<number>();
  for (let index = 0; index < points.length; index += 1) {
    const point = points[index]!;
    if (styleMode === "preserve-transitions" && previous !== undefined && pointRenderStyleKey(previous) !== pointRenderStyleKey(point)) {
      styleTransitions.add(index - 1);
      styleTransitions.add(index);
    }
    const x = timeScale.xForTime(point.time);
    const column = Math.max(0, Math.min(pixelColumns - 1, Math.floor(x - pane.left)));
    let bucket = buckets.get(column);
    if (bucket === undefined) {
      bucket = {
        first: index,
        last: index,
        minimum: index,
        maximum: index,
        minimumValue: point.value,
        maximumValue: point.value,
        ...(styleMode === "bucket-extrema" ? { styleSamples: new Map() } : {}),
      };
      buckets.set(column, bucket);
    } else {
      bucket.last = index;
      if (point.value < bucket.minimumValue) { bucket.minimum = index; bucket.minimumValue = point.value; }
      if (point.value > bucket.maximumValue) { bucket.maximum = index; bucket.maximumValue = point.value; }
    }
    if (styleMode === "bucket-extrema") updatePointStyleSamples(bucket.styleSamples!, point, index);
    if (baseline !== undefined && previous !== undefined) {
      const previousOffset = previous.value - baseline;
      const offset = point.value - baseline;
      if ((previousOffset < 0 && offset >= 0) || (previousOffset > 0 && offset <= 0)) {
        bucket.crossingFirstStart ??= index - 1;
        bucket.crossingFirstEnd ??= index;
        bucket.crossingLastStart = index - 1;
        bucket.crossingLastEnd = index;
      }
    }
    previous = point;
  }

  const selected = new Set<number>();
  for (const index of styleTransitions) selected.add(index);
  for (const bucket of buckets.values()) {
    selected.add(bucket.first);
    selected.add(bucket.minimum);
    selected.add(bucket.maximum);
    selected.add(bucket.last);
    if (bucket.crossingFirstStart !== undefined) selected.add(bucket.crossingFirstStart);
    if (bucket.crossingFirstEnd !== undefined) selected.add(bucket.crossingFirstEnd);
    if (bucket.crossingLastStart !== undefined) selected.add(bucket.crossingLastStart);
    if (bucket.crossingLastEnd !== undefined) selected.add(bucket.crossingLastEnd);
    if (bucket.styleSamples !== undefined) {
      for (const sample of bucket.styleSamples.values()) {
        selected.add(sample.first);
        selected.add(sample.last);
        selected.add(sample.minimum);
        selected.add(sample.maximum);
      }
    }
  }
  return [...selected].sort((left, right) => left - right).map((index) => {
    const point = points[index]!;
    return { point, x: timeScale.xForTime(point.time) };
  });
}

/** Downsample paired band outputs at the union of their selected source times. */
export function preparePointBandRenderPairs<T extends { readonly time: number; readonly value: number }>(
  upper: readonly T[],
  lower: readonly T[],
  timeScale: TimeScale,
  pane: CandleRenderPane,
  upperSource?: PointLodSource,
  lowerSource?: PointLodSource,
  preserveTimes: ReadonlySet<number> = new Set(),
): readonly PointRenderPair<T>[] {
  const upperRender = preparePointRenderPoints(upper, timeScale, pane, undefined, upperSource);
  const lowerRender = preparePointRenderPoints(lower, timeScale, pane, undefined, lowerSource);
  const times = new Set<number>();
  for (const point of upperRender) times.add(point.point.time);
  for (const point of lowerRender) times.add(point.point.time);
  for (const time of preserveTimes) times.add(time);
  const sortedTimes = [...times].sort((left, right) => left - right);
  const pairs: PointRenderPair<T>[] = [];
  for (const time of sortedTimes) {
    const upperPoint = findPointAtTime(upper, time);
    const lowerPoint = findPointAtTime(lower, time);
    if (upperPoint !== undefined && lowerPoint !== undefined) pairs.push({ upper: upperPoint, lower: lowerPoint, x: timeScale.xForTime(time) });
  }
  return pairs;
}

function findPointAtTime<T extends { readonly time: number }>(points: readonly T[], time: number): T | undefined {
  let low = 0;
  let high = points.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if ((points[middle]?.time ?? Number.POSITIVE_INFINITY) < time) low = middle + 1;
    else high = middle;
  }
  return points[low]?.time === time ? points[low] : undefined;
}

function prepareIndexedPointRenderPoints<T extends { readonly time: number; readonly value: number }>(
  points: readonly T[],
  timeScale: TimeScale,
  pane: CandleRenderPane,
  source: PointLodSource,
  pixelColumns: number,
  styleMode: PointStyleMode,
): readonly PointRenderPoint<T>[] | null {
  const data = source.data;
  const start = source.startIndex;
  const end = start + points.length;
  if (start < 0 || end > data.length || data[start]?.time !== points[0]?.time || data[end - 1]?.time !== points.at(-1)?.time) return null;
  const store = getPointStoreRangeView(source);
  const index = store === null ? getPointLodIndex(source) : null;
  const selected = new Set<number>();
  for (let column = 0; column < pixelColumns; column += 1) {
    const edgeX = pane.left + column;
    const leftTime = timeScale.timeForX(edgeX);
    const rightTime = timeScale.timeForX(edgeX + 1);
    const rtl = rightTime < leftTime;
    const firstTime = Math.min(leftTime, rightTime);
    const lastTime = Math.max(leftTime, rightTime);
    const first = Math.max(start, rtl
      ? column === pixelColumns - 1 ? lowerBoundPoint(data, firstTime) : upperBoundPoint(data, firstTime)
      : lowerBoundPoint(data, firstTime));
    const lastExclusive = Math.min(end, rtl || column === pixelColumns - 1
      ? upperBoundPoint(data, lastTime)
      : lowerBoundPoint(data, lastTime));
    if (first >= lastExclusive) continue;
    let minimumIndex = first;
    let maximumIndex = first;
    if (store !== null) {
      const extrema = store.getRangeExtremaByIndex(first, lastExclusive);
      if (extrema === undefined) continue;
      minimumIndex = extrema.minIndex;
      maximumIndex = extrema.maxIndex;
    } else {
      let minimum = Number.POSITIVE_INFINITY;
      let maximum = Number.NEGATIVE_INFINITY;
      let cursor = first;
      while (cursor < lastExclusive && cursor % CANDLE_LOD_BLOCK_SIZE !== 0) {
        const value = data[cursor]!.value;
        if (value < minimum) { minimum = value; minimumIndex = cursor; }
        if (value > maximum) { maximum = value; maximumIndex = cursor; }
        cursor += 1;
      }
      while (cursor + CANDLE_LOD_BLOCK_SIZE <= lastExclusive) {
        const block = index!.blocks[Math.floor(cursor / CANDLE_LOD_BLOCK_SIZE)]!;
        const blockMinimum = data[block.minimumIndex]!.value;
        const blockMaximum = data[block.maximumIndex]!.value;
        if (blockMinimum < minimum) { minimum = blockMinimum; minimumIndex = block.minimumIndex; }
        if (blockMaximum > maximum) { maximum = blockMaximum; maximumIndex = block.maximumIndex; }
        cursor += CANDLE_LOD_BLOCK_SIZE;
      }
      while (cursor < lastExclusive) {
        const value = data[cursor]!.value;
        if (value < minimum) { minimum = value; minimumIndex = cursor; }
        if (value > maximum) { maximum = value; maximumIndex = cursor; }
        cursor += 1;
      }
    }
    selected.add(first);
    selected.add(minimumIndex);
    selected.add(maximumIndex);
    selected.add(lastExclusive - 1);
    if (styleMode === "bucket-extrema") {
      if (store !== null) store.appendStyleExtremaIndices(first, lastExclusive, selected);
      else appendPointStyleExtremaIndices(data, first, lastExclusive, selected);
    } else if (store !== null) {
      store.appendStyleTransitionIndices(first, lastExclusive, selected);
    } else {
      for (let cursor = first + 1; cursor < lastExclusive; cursor += 1) {
        if (pointRenderStyleKey(data[cursor - 1]!) !== pointRenderStyleKey(data[cursor]!)) {
          selected.add(cursor - 1);
          selected.add(cursor);
        }
      }
    }
  }
  return [...selected].sort((left, right) => left - right).map((sourceIndex) => {
    const point = points[sourceIndex - start]!;
    return { point, x: timeScale.xForTime(point.time) };
  });
}

interface PointRangeView {
  getAllView(): readonly { readonly time: number; readonly value: number; readonly color?: string }[];
  getRangeExtremaByIndex(start: number, end: number): { min: number; max: number; minIndex: number; maxIndex: number } | undefined;
  appendStyleTransitionIndices(start: number, end: number, target: Set<number>): void;
  appendStyleExtremaIndices(start: number, end: number, target: Set<number>): void;
}

function getPointStoreRangeView(source: PointLodSource): PointRangeView | null {
  const store = source.identity;
  if (!(store instanceof PointStore) || getPointStoreView(store) !== source.data) return null;
  return {
    getAllView: () => getPointStoreView(store),
    getRangeExtremaByIndex: (start, end) => getPointStoreRangeExtremaByIndex(store, start, end),
    appendStyleTransitionIndices: (start, end, target) => appendPointStoreStyleTransitionIndices(store, start, end, target),
    appendStyleExtremaIndices: (start, end, target) => appendPointStoreStyleExtremaIndices(store, start, end, target),
  };
}

function appendPointStyleExtremaIndices(
  points: readonly { readonly value: number; readonly color?: string }[],
  start: number,
  end: number,
  target: Set<number>,
): void {
  const samples = new Map<string, PointStyleSamples>();
  for (let index = start; index < end; index += 1) updatePointStyleSamples(samples, points[index]!, index);
  for (const sample of samples.values()) {
    target.add(sample.first);
    target.add(sample.last);
    target.add(sample.minimum);
    target.add(sample.maximum);
  }
}

function updatePointStyleSamples(
  samples: Map<string, PointStyleSamples>,
  point: { readonly value: number; readonly color?: string },
  index: number,
): void {
  const key = pointRenderStyleKey(point);
  const sample = samples.get(key);
  if (sample === undefined) {
    samples.set(key, { first: index, last: index, minimum: index, maximum: index, minimumValue: point.value, maximumValue: point.value });
    return;
  }
  sample.last = index;
  if (point.value < sample.minimumValue) { sample.minimum = index; sample.minimumValue = point.value; }
  if (point.value > sample.maximumValue) { sample.maximum = index; sample.maximumValue = point.value; }
}

function pointRenderStyleKey(point: { readonly value: number; readonly color?: unknown }): string {
  if (typeof point.color === "string") return `custom:${point.color}`;
  return "default";
}

function getPointLodIndex(source: PointLodSource): PointLodIndex {
  const cached = pointLodIndexes.get(source.identity);
  if (cached?.data === source.data && cached.revision === source.revision) return cached;
  if (
    cached !== undefined
    && cached.revision + 1 === source.revision
    && source.lastMutation.revision === source.revision
    && (source.lastMutation.kind === "append" || source.lastMutation.kind === "replace")
  ) {
    updatePointLodBlock(cached.blocks, source.data, source.lastMutation.kind, source.lastMutation.index);
    const updated = { revision: source.revision, data: source.data, blocks: cached.blocks };
    pointLodIndexes.set(source.identity, updated);
    return updated;
  }
  const blocks: PointLodBlock[] = [];
  for (let start = 0; start < source.data.length; start += CANDLE_LOD_BLOCK_SIZE) {
    blocks.push(createPointLodBlock(source.data, start, Math.min(source.data.length, start + CANDLE_LOD_BLOCK_SIZE)));
  }
  const created = { revision: source.revision, data: source.data, blocks };
  pointLodIndexes.set(source.identity, created);
  return created;
}

function createPointLodBlock(data: PointLodSource["data"], start: number, end: number): PointLodBlock {
  let minimumIndex = start;
  let maximumIndex = start;
  for (let index = start + 1; index < end; index += 1) {
    if (data[index]!.value < data[minimumIndex]!.value) minimumIndex = index;
    if (data[index]!.value > data[maximumIndex]!.value) maximumIndex = index;
  }
  return { minimumIndex, maximumIndex };
}

function updatePointLodBlock(blocks: PointLodBlock[], data: PointLodSource["data"], kind: "append" | "replace", changedIndex: number): void {
  const blockIndex = Math.floor(changedIndex / CANDLE_LOD_BLOCK_SIZE);
  const start = blockIndex * CANDLE_LOD_BLOCK_SIZE;
  if (kind === "append" && changedIndex % CANDLE_LOD_BLOCK_SIZE === 0) {
    blocks.push(createPointLodBlock(data, start, Math.min(data.length, start + CANDLE_LOD_BLOCK_SIZE)));
    return;
  }
  blocks[blockIndex] = createPointLodBlock(data, start, Math.min(data.length, start + CANDLE_LOD_BLOCK_SIZE));
}

function lowerBoundPoint(points: PointLodSource["data"], time: number): number {
  let low = 0;
  let high = points.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if ((points[middle]?.time ?? Number.POSITIVE_INFINITY) < time) low = middle + 1;
    else high = middle;
  }
  return low;
}

function upperBoundPoint(points: PointLodSource["data"], time: number): number {
  let low = 0;
  let high = points.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if ((points[middle]?.time ?? Number.NEGATIVE_INFINITY) <= time) low = middle + 1;
    else high = middle;
  }
  return low;
}
