import type { IndicatorPoint, IndicatorResult } from "./types.js";
import type { Candle } from "../types.js";

const CHUNK_SIZE = 16_384;
const compactArrays = new WeakMap<object, CompactPointArray>();

interface PointChunk {
  times: Float64Array | null;
  readonly values: Float64Array;
  readonly valid: Uint8Array;
}
interface SharedTimestampTimeline { readonly times: Float64Array }
const sharedTimelines = new WeakMap<object, SharedTimestampTimeline>();

/**
 * Private segmented storage for trusted built-in outputs. Values and UTC
 * millisecond timestamps stay at Float64 precision; a bit marks null values.
 * Segments make append amortized without copying prior history.
 */
class CompactPointArray {
  private readonly chunks: PointChunk[] = [];
  private count = 0;
  private timeline: SharedTimestampTimeline | undefined;
  private timelineStart = 0;
  public readonly view: IndicatorPoint[];

  public constructor(points: readonly IndicatorPoint[], timeline?: SharedTimestampTimeline, timelineStart = 0) {
    this.timeline = timeline;
    this.timelineStart = timelineStart;
    this.view = new Proxy([] as IndicatorPoint[], {
      get: (_target, property, receiver) => {
        if (property === "length") return this.count;
        if (property === Symbol.iterator) return this.iterate.bind(this);
        if (property === "push") return this.push.bind(this);
        if (property === "pop") return this.pop.bind(this);
        if (property === "toJSON") return () => Array.from(this.iterate());
        const index = propertyIndex(property);
        if (index !== undefined) return this.get(index);
        return Reflect.get(_target, property, receiver);
      },
      set: (_target, property, value) => {
        if (property === "length") {
          const nextLength = Number(value);
          if (!Number.isSafeInteger(nextLength) || nextLength < 0 || nextLength > this.count) {
            throw new RangeError("Compact indicator output can only be truncated through length");
          }
          this.truncate(nextLength);
          return true;
        }
        const index = propertyIndex(property);
        if (index === undefined) return false;
        const point = value as IndicatorPoint;
        if (index === this.count) this.push(point);
        else this.set(index, point);
        return true;
      },
      has: (_target, property) => {
        const index = propertyIndex(property);
        return index === undefined ? Reflect.has(_target, property) : index < this.count;
      },
    });

    for (const point of points) this.push(point);
    compactArrays.set(this.view, this);
  }

  public get length(): number { return this.count; }

  public get(index: number): IndicatorPoint | undefined {
    if (!Number.isInteger(index) || index < 0 || index >= this.count) return undefined;
    const chunk = this.chunks[Math.floor(index / CHUNK_SIZE)]!;
    const slot = index % CHUNK_SIZE;
    return { time: this.timeAt(index, chunk, slot), value: this.isValid(chunk, slot) ? chunk.values[slot]! : null };
  }

  public push(point: IndicatorPoint): number {
    const index = this.count;
    const chunkIndex = Math.floor(index / CHUNK_SIZE);
    let chunk = this.chunks[chunkIndex];
    if (chunk === undefined) {
      chunk = { times: this.timeline === undefined ? new Float64Array(CHUNK_SIZE) : null, values: new Float64Array(CHUNK_SIZE), valid: new Uint8Array(CHUNK_SIZE >>> 3) };
      this.chunks.push(chunk);
    }
    this.write(chunk, index % CHUNK_SIZE, point, index);
    this.count += 1;
    return this.count;
  }

  public pop(): IndicatorPoint | undefined {
    if (this.count === 0) return undefined;
    const point = this.get(this.count - 1);
    this.truncate(this.count - 1);
    return point;
  }

  public set(index: number, point: IndicatorPoint): void {
    if (!Number.isInteger(index) || index < 0 || index >= this.count) throw new RangeError("Indicator point index is out of range");
    this.write(this.chunks[Math.floor(index / CHUNK_SIZE)]!, index % CHUNK_SIZE, point, index);
  }

  public forEach(visit: (time: number, value: number | null, index: number) => void, startIndex = 0): void {
    for (let index = Math.max(0, Math.floor(startIndex)); index < this.count; index += 1) {
      const chunk = this.chunks[Math.floor(index / CHUNK_SIZE)]!;
      const slot = index % CHUNK_SIZE;
      visit(this.timeAt(index, chunk, slot), this.isValid(chunk, slot) ? chunk.values[slot]! : null, index);
    }
  }

  public rebind(timeline: SharedTimestampTimeline, timelineStart: number): void {
    if (timelineStart < 0 || timelineStart + this.count > timeline.times.length) return;
    this.timeline = timeline;
    this.timelineStart = timelineStart;
    for (const chunk of this.chunks) chunk.times = null;
  }

  public truncate(length: number): void {
    if (length < 0 || length > this.count) throw new RangeError("Invalid indicator output length");
    const retainedChunks = Math.ceil(length / CHUNK_SIZE);
    this.chunks.length = retainedChunks;
    this.count = length;
  }

  private *iterate(): IterableIterator<IndicatorPoint> {
    for (let index = 0; index < this.count; index += 1) yield this.get(index)!;
  }

  private write(chunk: PointChunk, slot: number, point: IndicatorPoint, index: number): void {
    if (this.timeline !== undefined && this.timeline.times[this.timelineStart + index] !== point.time) this.detachTimeline();
    if (this.timeline === undefined) {
      if (chunk.times === null) chunk.times = new Float64Array(CHUNK_SIZE);
      chunk.times[slot] = point.time;
    }
    const byteIndex = slot >>> 3;
    const bit = 1 << (slot & 7);
    if (point.value === null) {
      chunk.values[slot] = 0;
      chunk.valid[byteIndex] = (chunk.valid[byteIndex] ?? 0) & ~bit;
    } else {
      chunk.values[slot] = point.value;
      chunk.valid[byteIndex] = (chunk.valid[byteIndex] ?? 0) | bit;
    }
  }

  private isValid(chunk: PointChunk, slot: number): boolean {
    return (chunk.valid[slot >>> 3]! & (1 << (slot & 7))) !== 0;
  }

  private timeAt(index: number, chunk: PointChunk, slot: number): number {
    const time = this.timeline?.times[this.timelineStart + index] ?? chunk.times?.[slot];
    if (time === undefined) throw new Error("Compact indicator timestamp is unavailable");
    return time;
  }

  private detachTimeline(): void {
    const previous = this.timeline;
    if (previous === undefined) return;
    for (let index = 0; index < this.count; index += 1) {
      const chunk = this.chunks[Math.floor(index / CHUNK_SIZE)]!;
      if (chunk.times === null) chunk.times = new Float64Array(CHUNK_SIZE);
      chunk.times[index % CHUNK_SIZE] = previous.times[this.timelineStart + index]!;
    }
    this.timeline = undefined;
    this.timelineStart = 0;
  }
}

function propertyIndex(property: PropertyKey): number | undefined {
  if (typeof property !== "string" || !/^(0|[1-9]\d*)$/.test(property)) return undefined;
  const index = Number(property);
  return Number.isSafeInteger(index) ? index : undefined;
}

function timelineFor(input: readonly Candle[]): SharedTimestampTimeline {
  const key = input as object;
  let timeline = sharedTimelines.get(key);
  if (timeline === undefined || timeline.times.length !== input.length) {
    timeline = { times: Float64Array.from(input, (candle) => candle.time) };
    sharedTimelines.set(key, timeline);
  }
  return timeline;
}

function timelineStart(points: readonly IndicatorPoint[], input: readonly Candle[]): number | undefined {
  const first = points[0];
  if (first === undefined) return undefined;
  let low = 0;
  let high = input.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (input[middle]!.time < first.time) low = middle + 1;
    else high = middle;
  }
  const last = points[points.length - 1];
  return last !== undefined && low + points.length <= input.length && input[low + points.length - 1]?.time === last.time ? low : undefined;
}

export function rebindCompactResultTimeline(result: IndicatorResult, input: readonly Candle[]): void {
  const timeline = timelineFor(input);
  for (const output of result.outputs) {
    const compact = compactArrays.get(output.points as object);
    if (compact === undefined) continue;
    const start = timelineStart(output.points, input);
    if (start !== undefined) compact.rebind(timeline, start);
  }
}

/** @internal Compact only library-owned built-in result arrays. */
export function compactBuiltInResult(result: IndicatorResult, input?: readonly Candle[]): IndicatorResult {
  const timeline = input === undefined ? undefined : timelineFor(input);
  let changed = false;
  const outputs = result.outputs.map((output) => {
    const existing = compactArrays.get(output.points as object);
    if (existing !== undefined) {
      if (timeline !== undefined) {
        const start = timelineStart(output.points, input!);
        if (start !== undefined) existing.rebind(timeline, start);
      }
      return output;
    }
    changed = true;
    const start = input === undefined ? undefined : timelineStart(output.points, input);
    return { ...output, points: new CompactPointArray(output.points, start === undefined ? undefined : timeline, start ?? 0).view };
  });
  return changed ? { ...result, outputs } : result;
}

/** @internal Fast access for chart code that owns a trusted built-in result. */
export function forEachCompactPoint(points: readonly IndicatorPoint[], visit: (time: number, value: number | null, index: number) => void, startIndex = 0): boolean {
  const compact = compactArrays.get(points as object);
  if (compact === undefined) return false;
  compact.forEach(visit, startIndex);
  return true;
}
