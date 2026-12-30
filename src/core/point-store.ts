import type { LinePoint, VolumePoint } from "../types.js";

export type TimeValuePoint = LinePoint | VolumePoint;

export class PointValidationError extends Error {
  public readonly index: number;

  public constructor(index: number, reason: string) {
    super(`Invalid point at index ${index}: ${reason}`);
    this.name = "PointValidationError";
    this.index = index;
  }
}

export function validatePoint(point: TimeValuePoint, index = 0): void {
  if (!Number.isFinite(point.time) || point.time < 0 || !Number.isInteger(point.time)) {
    throw new PointValidationError(index, "time must be a non-negative integer in milliseconds");
  }
  if (!Number.isFinite(point.value)) {
    throw new PointValidationError(index, "value must be finite");
  }
  if ("color" in point && point.color !== undefined && point.color.length === 0) {
    throw new PointValidationError(index, "color must not be empty");
  }
}

export function validatePoints(points: readonly TimeValuePoint[]): void {
  let previousTime: number | undefined;
  points.forEach((point, index) => {
    validatePoint(point, index);
    if (previousTime !== undefined && point.time <= previousTime) {
      throw new PointValidationError(index, "timestamps must be strictly increasing");
    }
    previousTime = point.time;
  });
}

export class PointStore<T extends TimeValuePoint = TimeValuePoint> {
  private static readonly EXTREMA_BLOCK_SIZE = 64;
  private points: T[] = [];
  private times: number[] = [];
  private blockExtrema: Array<{ min: number; max: number; minIndex: number; maxIndex: number }> | null = null;
  private colorTransitions: number[] = [];
  private dataRevision = 0;
  private mutation: { revision: number; index: number; kind: "reset" | "append" | "replace" | "insert" } = { revision: 0, index: 0, kind: "reset" };

  public setData(points: readonly T[]): void {
    validatePoints(points);
    this.points = points.map((point) => ({ ...point }));
    this.times = this.points.map((point) => point.time);
    this.blockExtrema = null;
    this.rebuildColorTransitions();
    this.recordMutation("reset", 0);
  }

  /** @internal Replace a validated tail while retaining an untouched prefix. */
  // @ts-ignore -- called through the module-local structural adapter below.
  private replaceFromTime(fromTime: number, points: readonly T[]): void {
    const start = this.findInsertionIndex(fromTime);
    let previous = this.points[start - 1];
    let previousStyle = previous === undefined ? undefined : pointRenderStyleKey(previous);
    const next = this.points.slice(0, start);
    const nextTimes = this.times.slice(0, start);
    const transitions = this.colorTransitions.slice(0, this.findColorTransition(start));
    for (let offset = 0; offset < points.length; offset += 1) {
      const point = points[offset]!;
      const index = start + offset;
      validatePoint(point, index);
      if (point.time < fromTime) throw new PointValidationError(index, "replacement timestamps must not precede the replacement time");
      if (previous !== undefined && point.time <= previous.time) throw new PointValidationError(index, "timestamps must be strictly increasing");
      const style = pointRenderStyleKey(point);
      if (previousStyle !== undefined && style !== previousStyle) transitions.push(index);
      next.push({ ...point } as T);
      nextTimes.push(point.time);
      previous = point;
      previousStyle = style;
    }
    this.points = next;
    this.times = nextTimes;
    this.colorTransitions = transitions;
    this.blockExtrema = null;
    this.recordMutation("replace", start);
  }

  /** Adopt a validated, newly allocated internal point snapshot. */
  // @ts-ignore -- module-local adapter accesses this private slot by structural cast below.
  private adoptData(points: T[]): void {
    validatePoints(points);
    this.points = points;
    this.times = points.map((point) => point.time);
    this.blockExtrema = null;
    this.rebuildColorTransitions();
    this.recordMutation("reset", 0);
  }

  /** @internal Adopt cooperatively validated point, time, and style-index arrays. */
  // @ts-ignore -- module-local adapter accesses this private slot structurally.
  private adoptPreparedData(points: T[], times: number[], transitions: number[]): void {
    if (times.length !== points.length) throw new RangeError("Prepared point timestamps must match the owned point count");
    this.points = points;
    this.times = times;
    this.blockExtrema = null;
    this.colorTransitions = transitions;
    this.recordMutation("reset", 0);
  }

  public update(point: T): void {
    validatePoint(point, this.points.length);
    const latest = this.points[this.points.length - 1];
    if (latest !== undefined && point.time > latest.time) {
      const index = this.points.length;
      this.points.push({ ...point });
      this.times.push(point.time);
      this.recordMutation("append", index);
      this.updateBlockExtrema("append", index);
      if (index > 0 && pointRenderStyleKey(this.points[index - 1]!) !== pointRenderStyleKey(this.points[index]!)) this.colorTransitions.push(index);
      return;
    }
    const index = this.findInsertionIndex(point.time);
    const current = this.points[index];
    if (current !== undefined && current.time === point.time) {
      this.points[index] = { ...point };
      this.recordMutation("replace", index);
      this.updateBlockExtrema("replace", index);
      this.refreshColorTransitionsAround(index);
      return;
    }
    this.points.splice(index, 0, { ...point });
    this.times.splice(index, 0, point.time);
    this.recordMutation("insert", index);
    this.blockExtrema = null;
    this.rebuildColorTransitions();
  }

  public get length(): number {
    return this.points.length;
  }

  public getLatestTime(): number | undefined {
    return this.points[this.points.length - 1]?.time;
  }

  public getAll(): T[] {
    return this.points.map((point) => ({ ...point }));
  }

  /** @internal Read-only store view for calculations that already own the store. */
  // @ts-ignore -- module-local adapter accesses this private slot by structural cast below.
  private getAllView(): readonly T[] {
    return this.points;
  }

  /** @internal */
  // @ts-ignore -- module-local adapter accesses this private slot by structural cast below.
  private get revision(): number {
    return this.dataRevision;
  }

  /** @internal */
  // @ts-ignore -- module-local adapter accesses this private slot by structural cast below.
  private get lastMutation(): Readonly<{ revision: number; index: number; kind: "reset" | "append" | "replace" | "insert" }> {
    return this.mutation;
  }

  public getRangeByTime(from: number, to: number): T[] {
    return this.points.slice(this.findInsertionIndex(from), this.findInsertionIndex(to)).map((point) => ({ ...point }));
  }

  /** Return a renderer-only shallow view without cloning every point object. */
  public getRangeByTimeView(from: number, to: number): T[] {
    const start = this.findInsertionIndex(from);
    const end = this.findInsertionIndex(to);
    return start === 0 && end === this.points.length ? this.points : this.points.slice(start, end);
  }

  /** @internal Exact visible value range backed by small mutation-aware blocks. */
  // @ts-ignore -- module-local adapter accesses this private slot by structural cast below.
  private getRangeExtremaByTime(from: number, to: number): { min: number; max: number } | undefined {
    const start = this.findInsertionIndex(from);
    const end = this.findInsertionIndex(to);
    if (start >= end) return undefined;
    const extrema = this.getRangeExtremaByIndex(start, end);
    return extrema === undefined ? undefined : { min: extrema.min, max: extrema.max };
  }

  /** @internal Exact indexed range query used by display LOD buckets. */
  private getRangeExtremaByIndex(start: number, end: number): { min: number; max: number; minIndex: number; maxIndex: number } | undefined {
    start = Math.max(0, Math.floor(start));
    end = Math.min(this.points.length, Math.ceil(end));
    if (start >= end) return undefined;
    this.ensureBlockExtrema();
    let min = Number.POSITIVE_INFINITY;
    let max = Number.NEGATIVE_INFINITY;
    let minIndex = start;
    let maxIndex = start;
    const size = PointStore.EXTREMA_BLOCK_SIZE;
    let index = start;
    while (index < end && index % size !== 0) {
      const currentIndex = index++;
      const value = this.points[currentIndex]!.value;
      if (value < min) { min = value; minIndex = currentIndex; }
      if (value > max) { max = value; maxIndex = currentIndex; }
    }
    while (index + size <= end) {
      const block = this.blockExtrema![Math.floor(index / size)]!;
      if (block.min < min) { min = block.min; minIndex = block.minIndex; }
      if (block.max > max) { max = block.max; maxIndex = block.maxIndex; }
      index += size;
    }
    while (index < end) {
      const currentIndex = index++;
      const value = this.points[currentIndex]!.value;
      if (value < min) { min = value; minIndex = currentIndex; }
      if (value > max) { max = value; maxIndex = currentIndex; }
    }
    return { min, max, minIndex, maxIndex };
  }

  /** @internal Add boundaries needed to preserve dense per-point volume colors. */
  // @ts-ignore -- module-local adapter accesses this private slot by structural cast below.
  private appendStyleTransitionIndices(start: number, end: number, target: Set<number>): void {
    const firstTransition = this.findColorTransition(start + 1);
    for (let cursor = firstTransition; cursor < this.colorTransitions.length; cursor += 1) {
      const index = this.colorTransitions[cursor]!;
      if (index >= end) break;
      target.add(index - 1);
      target.add(index);
    }
  }

  /** @internal Keep per-style extrema and edges while aggregating dense histogram bars. */
  // @ts-ignore -- module-local adapter accesses this private slot by structural cast below.
  private appendStyleExtremaIndices(start: number, end: number, target: Set<number>): void {
    const styles = new Map<string, { first: number; last: number; minimum: number; maximum: number; minimumValue: number; maximumValue: number }>();
    for (let index = start; index < end; index += 1) {
      const point = this.points[index]!;
      const key = pointRenderStyleKey(point);
      const sample = styles.get(key);
      if (sample === undefined) {
        styles.set(key, { first: index, last: index, minimum: index, maximum: index, minimumValue: point.value, maximumValue: point.value });
        continue;
      }
      sample.last = index;
      if (point.value < sample.minimumValue) { sample.minimum = index; sample.minimumValue = point.value; }
      if (point.value > sample.maximumValue) { sample.maximum = index; sample.maximumValue = point.value; }
    }
    for (const sample of styles.values()) {
      target.add(sample.first);
      target.add(sample.last);
      target.add(sample.minimum);
      target.add(sample.maximum);
    }
  }

  public getTimes(): number[] {
    return [...this.times];
  }

  /** Internal read-only time view used to build the shared axis without a map allocation. */
  public getTimesView(): readonly number[] {
    return this.times;
  }

  private findInsertionIndex(time: number): number {
    let low = 0;
    let high = this.points.length;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      const point = this.points[middle];
      if (point === undefined || point.time >= time) {
        high = middle;
      } else {
        low = middle + 1;
      }
    }
    return low;
  }

  private recordMutation(kind: "reset" | "append" | "replace" | "insert", index: number): void {
    this.dataRevision += 1;
    this.mutation = { revision: this.dataRevision, index, kind };
  }

  private ensureBlockExtrema(): void {
    if (this.blockExtrema !== null) return;
    const size = PointStore.EXTREMA_BLOCK_SIZE;
    this.blockExtrema = [];
    for (let start = 0; start < this.points.length; start += size) {
      let min = Number.POSITIVE_INFINITY;
      let max = Number.NEGATIVE_INFINITY;
      let minIndex = start;
      let maxIndex = start;
      const end = Math.min(this.points.length, start + size);
      for (let index = start; index < end; index += 1) {
        const value = this.points[index]!.value;
        if (value < min) { min = value; minIndex = index; }
        if (value > max) { max = value; maxIndex = index; }
      }
      this.blockExtrema.push({ min, max, minIndex, maxIndex });
    }
  }

  private updateBlockExtrema(kind: "append" | "replace", index: number): void {
    if (this.blockExtrema === null) return;
    const size = PointStore.EXTREMA_BLOCK_SIZE;
    const blockIndex = Math.floor(index / size);
    if (kind === "append" && index % size === 0) {
      const value = this.points[index]!.value;
      this.blockExtrema.push({ min: value, max: value, minIndex: index, maxIndex: index });
      return;
    }
    const start = blockIndex * size;
    const end = Math.min(this.points.length, start + size);
    let min = Number.POSITIVE_INFINITY;
    let max = Number.NEGATIVE_INFINITY;
    let minIndex = start;
    let maxIndex = start;
    for (let cursor = start; cursor < end; cursor += 1) {
      const value = this.points[cursor]!.value;
      if (value < min) { min = value; minIndex = cursor; }
      if (value > max) { max = value; maxIndex = cursor; }
    }
    this.blockExtrema[blockIndex] = { min, max, minIndex, maxIndex };
  }

  private rebuildColorTransitions(): void {
    this.colorTransitions = [];
    for (let index = 1; index < this.points.length; index += 1) {
      if (pointRenderStyleKey(this.points[index - 1]!) !== pointRenderStyleKey(this.points[index]!)) this.colorTransitions.push(index);
    }
  }

  private refreshColorTransitionsAround(index: number): void {
    for (const boundary of [index, index + 1]) {
      const position = this.findColorTransition(boundary);
      if (this.colorTransitions[position] === boundary) this.colorTransitions.splice(position, 1);
      if (boundary > 0 && boundary < this.points.length && pointRenderStyleKey(this.points[boundary - 1]!) !== pointRenderStyleKey(this.points[boundary]!)) {
        const insertion = this.findColorTransition(boundary);
        this.colorTransitions.splice(insertion, 0, boundary);
      }
    }
  }

  private findColorTransition(index: number): number {
    let low = 0;
    let high = this.colorTransitions.length;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if ((this.colorTransitions[middle] ?? Number.POSITIVE_INFINITY) < index) low = middle + 1;
      else high = middle;
    }
    return low;
  }
}

interface PointStoreInternalView {
  getAllView(): readonly TimeValuePoint[];
  adoptData(points: TimeValuePoint[]): void;
  adoptPreparedData(points: TimeValuePoint[], times: number[], transitions: number[]): void;
  replaceFromTime(fromTime: number, points: readonly TimeValuePoint[]): void;
  revision: number;
  lastMutation: Readonly<{ revision: number; index: number; kind: "reset" | "append" | "replace" | "insert" }>;
  getRangeExtremaByTime(from: number, to: number): { min: number; max: number } | undefined;
  getRangeExtremaByIndex(start: number, end: number): { min: number; max: number; minIndex: number; maxIndex: number } | undefined;
  appendStyleTransitionIndices(start: number, end: number, target: Set<number>): void;
  appendStyleExtremaIndices(start: number, end: number, target: Set<number>): void;
}

function pointStoreInternal(store: PointStore): PointStoreInternalView {
  return store as unknown as PointStoreInternalView;
}

/** @internal Renderer and model implementation access; not part of the package entry point. */
export function adoptPointStoreData(store: PointStore, points: TimeValuePoint[]): void { pointStoreInternal(store).adoptData(points); }
/** @internal Adopt cooperative preparation output without revalidating or rebuilding style indexes. */
export function adoptPreparedPointStoreData(store: PointStore, points: TimeValuePoint[], times: number[], transitions: number[]): void { pointStoreInternal(store).adoptPreparedData(points, times, transitions); }
/** @internal */
export function replacePointStoreFromTime(store: PointStore, fromTime: number, points: readonly TimeValuePoint[]): void {
  pointStoreInternal(store).replaceFromTime(fromTime, points);
}
/** @internal */
export function getPointStoreView(store: PointStore): readonly TimeValuePoint[] { return pointStoreInternal(store).getAllView(); }
/** @internal */
export function getPointStoreRevision(store: PointStore): number { return pointStoreInternal(store).revision; }
/** @internal */
export function getPointStoreMutation(store: PointStore): PointStoreInternalView["lastMutation"] { return pointStoreInternal(store).lastMutation; }
/** @internal */
export function getPointStoreRangeExtremaByTime(store: PointStore, from: number, to: number): { min: number; max: number } | undefined {
  return pointStoreInternal(store).getRangeExtremaByTime(from, to);
}
/** @internal */
export function getPointStoreRangeExtremaByIndex(store: PointStore, start: number, end: number): ReturnType<PointStoreInternalView["getRangeExtremaByIndex"]> {
  return pointStoreInternal(store).getRangeExtremaByIndex(start, end);
}
/** @internal */
export function appendPointStoreStyleTransitionIndices(store: PointStore, start: number, end: number, target: Set<number>): void {
  pointStoreInternal(store).appendStyleTransitionIndices(start, end, target);
}
/** @internal */
export function appendPointStoreStyleExtremaIndices(store: PointStore, start: number, end: number, target: Set<number>): void {
  pointStoreInternal(store).appendStyleExtremaIndices(start, end, target);
}

function pointRenderStyleKey(point: TimeValuePoint): string {
  if ("color" in point && point.color !== undefined) return `custom:${point.color}`;
  return "default";
}

