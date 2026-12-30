import type { Candle } from "../types.js";

export class CandleValidationError extends Error {
  public readonly index: number;

  public constructor(index: number, reason: string) {
    super(`Invalid candle at index ${index}: ${reason}`);
    this.name = "CandleValidationError";
    this.index = index;
  }
}

export function validateCandle(candle: Candle, index = 0): void {
  if (!Number.isFinite(candle.time) || candle.time < 0 || !Number.isInteger(candle.time)) {
    throw new CandleValidationError(index, "time must be a non-negative integer in milliseconds");
  }

  if (
    !Number.isFinite(candle.open)
    || !Number.isFinite(candle.high)
    || !Number.isFinite(candle.low)
    || !Number.isFinite(candle.close)
  ) {
    throw new CandleValidationError(index, "OHLC values must be finite numbers");
  }

  if (candle.high < Math.max(candle.open, candle.close)) {
    throw new CandleValidationError(index, "high must be greater than or equal to open and close");
  }

  if (candle.low > Math.min(candle.open, candle.close)) {
    throw new CandleValidationError(index, "low must be less than or equal to open and close");
  }

  if (candle.volume !== undefined && (!Number.isFinite(candle.volume) || candle.volume < 0)) {
    throw new CandleValidationError(index, "volume must be a finite, non-negative number");
  }
}

export function validateCandles(candles: readonly Candle[]): void {
  let previousTime: number | undefined;
  candles.forEach((candle, index) => {
    validateCandle(candle, index);
    if (previousTime !== undefined && candle.time <= previousTime) {
      throw new CandleValidationError(index, "timestamps must be strictly increasing");
    }
    previousTime = candle.time;
  });
}

interface ValidatedCandleSnapshot {
  readonly candles: Candle[];
  readonly times: number[];
  references: number;
  source: WeakRef<object> | undefined;
}

const validatedSnapshots = new WeakMap<object, ValidatedCandleSnapshot>();
const adoptedTimestampIndexes = new WeakMap<object, number[]>();
const sharedMutationSnapshots = new WeakMap<ValidatedCandleSnapshot, {
  readonly kind: "append" | "replace" | "insert";
  readonly index: number;
  readonly candle: Candle;
  readonly snapshot: ValidatedCandleSnapshot;
}>();

/**
 * Own one validated copy for a caller array while allowing independent stores
 * to share that immutable snapshot. The source is revalidated and compared on
 * each adoption, so later caller mutations never change a stored snapshot.
 */
function getValidatedSnapshot(input: readonly Candle[]): ValidatedCandleSnapshot {
  const cached = validatedSnapshots.get(input as object);
  let previousTime: number | undefined;
  let matches = cached !== undefined && cached.candles.length === input.length;
  for (let index = 0; index < input.length; index += 1) {
    const candle = input[index]!;
    validateCandle(candle, index);
    if (previousTime !== undefined && candle.time <= previousTime) {
      throw new CandleValidationError(index, "timestamps must be strictly increasing");
    }
    previousTime = candle.time;
    const previous = cached?.candles[index];
    if (previous === undefined || previous.time !== candle.time || previous.open !== candle.open
      || previous.high !== candle.high || previous.low !== candle.low || previous.close !== candle.close
      || previous.volume !== candle.volume) matches = false;
  }
  if (matches && cached !== undefined && cached.references > 0) return cached;
  const snapshot = input.map((candle) => ({ ...candle }));
  return { candles: snapshot, times: snapshot.map((candle) => candle.time), references: 0, source: undefined };
}

function acquireValidatedSnapshot(source: readonly Candle[], snapshot: ValidatedCandleSnapshot): void {
  snapshot.references += 1;
  snapshot.source = new WeakRef(source as object);
  validatedSnapshots.set(source as object, snapshot);
}

function releaseValidatedSnapshot(snapshot: ValidatedCandleSnapshot | undefined): void {
  if (snapshot === undefined) return;
  snapshot.references = Math.max(0, snapshot.references - 1);
  if (snapshot.references > 0) return;
  const source = snapshot.source?.deref();
  if (source !== undefined && validatedSnapshots.get(source) === snapshot) validatedSnapshots.delete(source);
  snapshot.source = undefined;
}

function getAdoptedTimestamps(input: readonly Candle[]): number[] {
  const cached = adoptedTimestampIndexes.get(input as object);
  if (cached !== undefined && cached.length === input.length) {
    let matches = true;
    for (let index = 0; index < input.length; index += 1) {
      if (cached[index] !== input[index]!.time) { matches = false; break; }
    }
    if (matches) return cached;
  }
  const times = input.map((candle) => candle.time);
  adoptedTimestampIndexes.set(input as object, times);
  return times;
}

function getSharedMutationSnapshot(
  base: ValidatedCandleSnapshot,
  kind: "append" | "replace" | "insert",
  index: number,
  candle: Candle,
): ValidatedCandleSnapshot {
  const cached = sharedMutationSnapshots.get(base);
  const previous = cached?.candle;
  if (cached?.kind === kind && cached.index === index && previous !== undefined
    && previous.time === candle.time && previous.open === candle.open && previous.high === candle.high
    && previous.low === candle.low && previous.close === candle.close && previous.volume === candle.volume) {
    return cached.snapshot;
  }

  // Reuse the immutable candle objects and copy only the arrays. Independent
  // stores applying the same revision then share this new immutable snapshot.
  const nextCandles = base.candles.slice();
  const nextTimes = base.times.slice();
  if (kind === "append") {
    nextCandles.push({ ...candle });
    nextTimes.push(candle.time);
  } else if (kind === "replace") {
    nextCandles[index] = { ...candle };
  } else {
    nextCandles.splice(index, 0, { ...candle });
    nextTimes.splice(index, 0, candle.time);
  }
  const snapshot: ValidatedCandleSnapshot = { candles: nextCandles, times: nextTimes, references: 0, source: undefined };
  sharedMutationSnapshots.set(base, { kind, index, candle: { ...candle }, snapshot });
  return snapshot;
}

export class CandleStore {
  private static readonly EXTREMA_BLOCK_SIZE = 64;
  private candles: Candle[] = [];
  private times: number[] = [];
  private sharedSnapshot = false;
  private sharedSnapshotRecord: ValidatedCandleSnapshot | undefined;
  private blockExtrema: Array<{ min: number; max: number; minIndex: number; maxIndex: number }> | null = null;
  private dataRevision = 0;
  private mutation: { revision: number; index: number; kind: "reset" | "append" | "replace" | "insert" } = { revision: 0, index: 0, kind: "reset" };

  public setData(candles: readonly Candle[]): void {
    const snapshot = getValidatedSnapshot(candles);
    if (this.sharedSnapshotRecord !== snapshot) {
      releaseValidatedSnapshot(this.sharedSnapshotRecord);
      acquireValidatedSnapshot(candles, snapshot);
      this.sharedSnapshotRecord = snapshot;
    }
    this.candles = snapshot.candles;
    this.times = snapshot.times;
    this.sharedSnapshot = true;
    this.blockExtrema = null;
    this.recordMutation("reset", 0);
  }

  /** Adopt the chart-owned array and share its revision-checked timestamp index. */
  public adoptData(candles: Candle[]): void {
    // The public method cannot assume that its caller relinquishes ownership.
    // Chart-owned arrays use the module-local adapter below to avoid this copy.
    this.setData(candles);
  }

  /** @internal Adopt an array whose ownership is already held by the chart. */
  // @ts-ignore -- module-local adapter accesses this private slot below.
  private adoptOwnedData(candles: Candle[], times?: number[]): void {
    if (times !== undefined && times.length !== candles.length) throw new RangeError("Prepared candle timestamps must match the owned candle count");
    releaseValidatedSnapshot(this.sharedSnapshotRecord);
    this.sharedSnapshotRecord = undefined;
    this.candles = candles;
    this.times = times ?? getAdoptedTimestamps(candles);
    this.sharedSnapshot = false;
    this.blockExtrema = null;
    this.recordMutation("reset", 0);
  }

  public update(candle: Candle): void {
    validateCandle(candle, this.candles.length);
    if (this.sharedSnapshot && this.sharedSnapshotRecord !== undefined) {
      const latest = this.candles[this.candles.length - 1];
      const kind = latest !== undefined && candle.time > latest.time
        ? "append"
        : this.candles[this.findInsertionIndex(candle.time)]?.time === candle.time ? "replace" : "insert";
      const index = kind === "append" ? this.candles.length : this.findInsertionIndex(candle.time);
      const snapshot = getSharedMutationSnapshot(this.sharedSnapshotRecord, kind, index, candle);
      snapshot.references += 1;
      releaseValidatedSnapshot(this.sharedSnapshotRecord);
      this.sharedSnapshotRecord = snapshot;
      this.candles = snapshot.candles;
      this.times = snapshot.times;
      this.sharedSnapshot = true;
      this.blockExtrema = null;
      this.recordMutation(kind, index);
      return;
    }
    this.ensureOwned();
    const latest = this.candles[this.candles.length - 1];
    if (latest !== undefined && candle.time > latest.time) {
      const index = this.candles.length;
      this.candles.push({ ...candle });
      this.times.push(candle.time);
      this.recordMutation("append", index);
      this.updateBlockExtrema("append", index);
      return;
    }
    const index = this.findInsertionIndex(candle.time);
    const current = this.candles[index];

    if (current !== undefined && current.time === candle.time) {
      this.candles[index] = { ...candle };
      this.recordMutation("replace", index);
      this.updateBlockExtrema("replace", index);
      return;
    }

    this.candles.splice(index, 0, { ...candle });
    this.times.splice(index, 0, candle.time);
    this.recordMutation("insert", index);
    this.blockExtrema = null;
  }

  public get length(): number {
    return this.candles.length;
  }

  public getLatestTime(cutoffTime: number | null = null): number | undefined {
    if (cutoffTime === null) return this.candles[this.candles.length - 1]?.time;
    const index = this.findInsertionIndex(cutoffTime + 1) - 1;
    return index < 0 ? undefined : this.candles[index]?.time;
  }

  public getAll(): Candle[] {
    return this.candles.map((candle) => ({ ...candle }));
  }

  /** @internal Read-only chart-owned snapshot used by calculation engines. */
  // @ts-ignore -- module-local adapter accesses this private slot by structural cast below.
  private getAllView(): readonly Candle[] {
    return this.candles;
  }

  /** @internal Revision and last change are used only by display caches. */
  // @ts-ignore -- module-local adapter accesses this private slot by structural cast below.
  private get revision(): number {
    return this.dataRevision;
  }

  /** @internal */
  // @ts-ignore -- module-local adapter accesses this private slot by structural cast below.
  private get lastMutation(): Readonly<{ revision: number; index: number; kind: "reset" | "append" | "replace" | "insert" }> {
    return this.mutation;
  }

  public getRange(from: number, to: number): Candle[] {
    return this.candles.slice(from, to).map((candle) => ({ ...candle }));
  }

  public getRangeByTime(from: number, to: number): Candle[] {
    return this.candles.slice(this.findInsertionIndex(from), this.findInsertionIndex(to)).map((candle) => ({ ...candle }));
  }

  /** Return a defensive snapshot. Internal rendering uses getCandleStoreRangeView. */
  public getRangeByTimeView(from: number, to: number): Candle[] {
    const start = this.findInsertionIndex(from);
    const end = this.findInsertionIndex(to);
    return this.candles.slice(start, end).map((candle) => ({ ...candle }));
  }

  /** @internal Borrow a chart-owned range for module-local rendering code. */
  // @ts-ignore -- module-local adapter accesses this private slot below.
  private getRangeByTimeInternalView(from: number, to: number): Candle[] {
    const start = this.findInsertionIndex(from);
    const end = this.findInsertionIndex(to);
    return start === 0 && end === this.candles.length ? this.candles : this.candles.slice(start, end);
  }

  /** @internal Exact visible low/high query backed by small mutation-aware blocks. */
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
    end = Math.min(this.candles.length, Math.ceil(end));
    if (start >= end) return undefined;
    this.ensureBlockExtrema();
    let min = Number.POSITIVE_INFINITY;
    let max = Number.NEGATIVE_INFINITY;
    let minIndex = start;
    let maxIndex = start;
    const size = CandleStore.EXTREMA_BLOCK_SIZE;
    let index = start;
    while (index < end && index % size !== 0) {
      const currentIndex = index++;
      const candle = this.candles[currentIndex]!;
      if (candle.low < min) { min = candle.low; minIndex = currentIndex; }
      if (candle.high > max) { max = candle.high; maxIndex = currentIndex; }
    }
    while (index + size <= end) {
      const block = this.blockExtrema![Math.floor(index / size)]!;
      if (block.min < min) { min = block.min; minIndex = block.minIndex; }
      if (block.max > max) { max = block.max; maxIndex = block.maxIndex; }
      index += size;
    }
    while (index < end) {
      const currentIndex = index++;
      const candle = this.candles[currentIndex]!;
      if (candle.low < min) { min = candle.low; minIndex = currentIndex; }
      if (candle.high > max) { max = candle.high; maxIndex = currentIndex; }
    }
    return { min, max, minIndex, maxIndex };
  }

  public getTimes(): number[] {
    return [...this.times];
  }

  /** Internal read-only time view used to build the shared axis without a map allocation. */
  public getTimesView(): readonly number[] {
    return [...this.times];
  }

  /** @internal Borrow the chart-owned timestamp index for module-local use. */
  // @ts-ignore -- module-local adapter accesses this private slot below.
  private getTimesInternalView(): readonly number[] { return this.times; }

  private findInsertionIndex(time: number): number {
    let low = 0;
    let high = this.candles.length;

    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      const middleCandle = this.candles[middle];
      if (middleCandle === undefined || middleCandle.time >= time) {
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

  private ensureOwned(): void {
    if (!this.sharedSnapshot) return;
    this.candles = this.candles.map((candle) => ({ ...candle }));
    this.times = [...this.times];
    this.sharedSnapshot = false;
    releaseValidatedSnapshot(this.sharedSnapshotRecord);
    this.sharedSnapshotRecord = undefined;
    this.blockExtrema = null;
  }

  private ensureBlockExtrema(): void {
    if (this.blockExtrema !== null) return;
    const size = CandleStore.EXTREMA_BLOCK_SIZE;
    this.blockExtrema = [];
    for (let start = 0; start < this.candles.length; start += size) {
      let min = Number.POSITIVE_INFINITY;
      let max = Number.NEGATIVE_INFINITY;
      let minIndex = start;
      let maxIndex = start;
      const end = Math.min(this.candles.length, start + size);
      for (let index = start; index < end; index += 1) {
        const candle = this.candles[index]!;
        if (candle.low < min) { min = candle.low; minIndex = index; }
        if (candle.high > max) { max = candle.high; maxIndex = index; }
      }
      this.blockExtrema.push({ min, max, minIndex, maxIndex });
    }
  }

  private updateBlockExtrema(kind: "append" | "replace", index: number): void {
    if (this.blockExtrema === null) return;
    const size = CandleStore.EXTREMA_BLOCK_SIZE;
    const blockIndex = Math.floor(index / size);
    if (kind === "append" && index % size === 0) {
      const candle = this.candles[index]!;
      this.blockExtrema.push({ min: candle.low, max: candle.high, minIndex: index, maxIndex: index });
      return;
    }
    const start = blockIndex * size;
    const end = Math.min(this.candles.length, start + size);
    let min = Number.POSITIVE_INFINITY;
    let max = Number.NEGATIVE_INFINITY;
    let minIndex = start;
    let maxIndex = start;
    for (let cursor = start; cursor < end; cursor += 1) {
      const candle = this.candles[cursor]!;
      if (candle.low < min) { min = candle.low; minIndex = cursor; }
      if (candle.high > max) { max = candle.high; maxIndex = cursor; }
    }
    this.blockExtrema[blockIndex] = { min, max, minIndex, maxIndex };
  }
}

interface CandleStoreInternalView {
  getAllView(): readonly Candle[];
  getRangeByTimeInternalView(from: number, to: number): Candle[];
  getTimesInternalView(): readonly number[];
  adoptOwnedData(candles: Candle[], times?: number[]): void;
  revision: number;
  lastMutation: Readonly<{ revision: number; index: number; kind: "reset" | "append" | "replace" | "insert" }>;
  getRangeExtremaByTime(from: number, to: number): { min: number; max: number } | undefined;
  getRangeExtremaByIndex(start: number, end: number): { min: number; max: number; minIndex: number; maxIndex: number } | undefined;
}

function candleStoreInternal(store: CandleStore): CandleStoreInternalView {
  return store as unknown as CandleStoreInternalView;
}

/** @internal Renderer and model implementation access; not part of the package entry point. */
export function getCandleStoreView(store: CandleStore): readonly Candle[] { return candleStoreInternal(store).getAllView(); }
/** @internal Zero-copy chart-owned range view; never expose through the package entry point. */
export function getCandleStoreRangeView(store: CandleStore, from: number, to: number): readonly Candle[] {
  return candleStoreInternal(store).getRangeByTimeInternalView(from, to);
}
/** @internal Zero-copy chart-owned time view; never expose through the package entry point. */
export function getCandleStoreTimesView(store: CandleStore): readonly number[] { return candleStoreInternal(store).getTimesInternalView(); }
/** @internal Transfer an already-owned chart array into its store. */
export function adoptCandleStoreData(store: CandleStore, candles: Candle[], times?: number[]): void { candleStoreInternal(store).adoptOwnedData(candles, times); }
/** @internal */
export function getCandleStoreRevision(store: CandleStore): number { return candleStoreInternal(store).revision; }
/** @internal */
export function getCandleStoreMutation(store: CandleStore): CandleStoreInternalView["lastMutation"] { return candleStoreInternal(store).lastMutation; }
/** @internal */
export function getCandleStoreRangeExtremaByTime(store: CandleStore, from: number, to: number): { min: number; max: number } | undefined {
  return candleStoreInternal(store).getRangeExtremaByTime(from, to);
}
/** @internal */
export function getCandleStoreRangeExtremaByIndex(store: CandleStore, start: number, end: number): ReturnType<CandleStoreInternalView["getRangeExtremaByIndex"]> {
  return candleStoreInternal(store).getRangeExtremaByIndex(start, end);
}
