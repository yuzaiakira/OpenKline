import type { Candle } from "../types.js";

/** Price observations available to OHLC-derived transformations. */
export type TransformationSource = "close" | "high-low";

export type FinancialTransformationSettings =
  | { readonly kind: "renko"; readonly brickSize: number | "atr"; readonly atrPeriod?: number; readonly reversalBricks?: 1 | 2; readonly source?: TransformationSource; readonly showDeveloping?: boolean; readonly maxElements?: number }
  | { readonly kind: "kagi"; readonly reversal: number; readonly reversalMode?: "absolute" | "percent"; readonly source?: TransformationSource; readonly maxElements?: number }
  | { readonly kind: "line-break"; readonly lineCount?: number; readonly maxElements?: number }
  | { readonly kind: "point-and-figure"; readonly boxSize: number; readonly reversalBoxes?: number; readonly source?: TransformationSource; readonly maxElements?: number }
  | { readonly kind: "range-bars"; readonly range: number; readonly showDeveloping?: boolean; readonly maxElements?: number };

export interface SourceRangeMapping {
  /** Inclusive raw-candle index range that contributed to this element. */
  readonly sourceStartIndex: number;
  readonly sourceEndIndex: number;
  /** Original UTC millisecond timestamps. These are never synthesized. */
  readonly sourceStartTime: number;
  readonly sourceEndTime: number;
}

interface DerivedElementBase extends SourceRangeMapping {
  /** Stable ordinal within one deterministic reconstruction. */
  readonly displayIndex: number;
  /** True while the final financial element can still change with new input. */
  readonly provisional: boolean;
}

export interface DerivedBar extends DerivedElementBase {
  readonly kind: "bar";
  readonly transform: "renko" | "line-break" | "range-bars";
  readonly open: number;
  readonly high: number;
  readonly low: number;
  readonly close: number;
  readonly direction: -1 | 0 | 1;
}

export interface KagiSegment extends DerivedElementBase {
  readonly kind: "kagi-segment";
  readonly fromPrice: number;
  readonly toPrice: number;
  readonly direction: -1 | 1;
  readonly thickness: "yin" | "yang";
}

export interface PointAndFigureColumn extends DerivedElementBase {
  readonly kind: "point-and-figure-column";
  readonly direction: "X" | "O";
  readonly bottomBox: number;
  readonly topBox: number;
  readonly boxSize: number;
  readonly boxCount: number;
}

export type DerivedFinancialElement = DerivedBar | KagiSegment | PointAndFigureColumn;

export interface FinancialTransformationResult {
  readonly kind: FinancialTransformationSettings["kind"];
  readonly revision: number;
  readonly elements: readonly DerivedFinancialElement[];
  readonly sourceCount: number;
}

export class GeneratedOutputLimitError extends Error {
  public constructor(readonly limit: number, readonly kind: FinancialTransformationSettings["kind"]) {
    super(`${kind} transformation exceeded the configured ${limit} element limit`);
    this.name = "GeneratedOutputLimitError";
  }
}

/**
 * Exact, deterministic reconstruction of non-time-based financial elements.
 * The engine owns a validated copy of the raw input and never writes synthetic
 * timestamps into it. Updates currently rebuild the affected transform from
 * the raw snapshot so corrections and replay always have exact semantics.
 */
export class FinancialTransformationEngine {
  private source: Candle[] = [];
  private revision = 0;
  private result: FinancialTransformationResult;

  public constructor(private settings: FinancialTransformationSettings) {
    this.settings = validateSettings(settings);
    this.result = { kind: settings.kind, revision: 0, elements: [], sourceCount: 0 };
  }

  public setData(candles: readonly Candle[]): FinancialTransformationResult {
    const next = validateAndCopyCandles(candles);
    return this.commit(next, this.settings);
  }

  public append(candle: Candle): FinancialTransformationResult {
    const next = validateCandle(candle);
    const last = this.source.at(-1);
    if (last !== undefined && next.time <= last.time) throw new Error("Appended source candles must have a later timestamp");
    return this.commit([...this.source, next], this.settings);
  }

  public replaceLatest(candle: Candle): FinancialTransformationResult {
    const next = validateCandle(candle);
    const last = this.source.at(-1);
    if (last === undefined || next.time !== last.time) throw new Error("Latest replacement must preserve the latest source timestamp");
    return this.commit([...this.source.slice(0, -1), next], this.settings);
  }

  public correct(index: number, candle: Candle): FinancialTransformationResult {
    if (!Number.isInteger(index) || index < 0 || index >= this.source.length) throw new RangeError("Correction index is outside the source history");
    const next = validateCandle(candle);
    if (next.time !== this.source[index]!.time) throw new Error("Historical replacement must preserve the source timestamp");
    return this.commit([...this.source.slice(0, index), next, ...this.source.slice(index + 1)], this.settings);
  }

  public insert(index: number, candle: Candle): FinancialTransformationResult {
    if (!Number.isInteger(index) || index < 0 || index > this.source.length) throw new RangeError("Insertion index is outside the source history");
    const next = validateCandle(candle);
    const before = this.source[index - 1];
    const after = this.source[index];
    if ((before !== undefined && next.time <= before.time) || (after !== undefined && next.time >= after.time)) throw new Error("Inserted source timestamps must preserve strict chronological order");
    return this.commit([...this.source.slice(0, index), next, ...this.source.slice(index)], this.settings);
  }

  public setSettings(settings: FinancialTransformationSettings): FinancialTransformationResult {
    const next = validateSettings(settings);
    return this.commit(this.source, next);
  }

  public getResult(): FinancialTransformationResult {
    return cloneResult(this.result);
  }

  public getSourceData(): Candle[] {
    return this.source.map((candle) => ({ ...candle }));
  }

  public dispose(): void {
    this.source = [];
    this.revision += 1;
    this.result = { kind: this.settings.kind, revision: this.revision, elements: [], sourceCount: 0 };
  }

  private commit(source: Candle[], settings: FinancialTransformationSettings): FinancialTransformationResult {
    const elements = transform(source, settings);
    this.revision += 1;
    this.source = source;
    this.settings = settings;
    this.result = { kind: settings.kind, revision: this.revision, elements, sourceCount: source.length };
    return cloneResult(this.result);
  }
}

export function transformFinancialData(candles: readonly Candle[], settings: FinancialTransformationSettings): FinancialTransformationResult {
  const source = validateAndCopyCandles(candles);
  const validated = validateSettings(settings);
  return { kind: validated.kind, revision: 1, elements: transform(source, validated), sourceCount: source.length };
}

/** Return all synthetic elements whose explicit source range contains an index. */
export function derivedIndicesForSource(result: FinancialTransformationResult, sourceIndex: number): number[] {
  if (!Number.isInteger(sourceIndex) || sourceIndex < 0 || sourceIndex >= result.sourceCount) return [];
  const indices: number[] = [];
  for (const element of result.elements) if (sourceIndex >= element.sourceStartIndex && sourceIndex <= element.sourceEndIndex) indices.push(element.displayIndex);
  return indices;
}

export function sourceRangeForDerived(result: FinancialTransformationResult, displayIndex: number): SourceRangeMapping | null {
  const element = result.elements[displayIndex];
  if (element === undefined || element.displayIndex !== displayIndex) return null;
  return { sourceStartIndex: element.sourceStartIndex, sourceEndIndex: element.sourceEndIndex, sourceStartTime: element.sourceStartTime, sourceEndTime: element.sourceEndTime };
}

function transform(candles: readonly Candle[], settings: FinancialTransformationSettings): DerivedFinancialElement[] {
  switch (settings.kind) {
    case "renko": return buildRenko(candles, settings);
    case "kagi": return buildKagi(candles, settings);
    case "line-break": return buildLineBreak(candles, settings);
    case "point-and-figure": return buildPointAndFigure(candles, settings);
    case "range-bars": return buildRangeBars(candles, settings);
  }
}

function buildRenko(candles: readonly Candle[], settings: Extract<FinancialTransformationSettings, { kind: "renko" }>): DerivedBar[] {
  if (candles.length === 0) return [];
  const limit = settings.maxElements ?? 1_000_000;
  const sourceMode = settings.source ?? "close";
  const reversalBricks = settings.reversalBricks ?? 2;
  const atr = settings.brickSize === "atr" ? previousAtrValues(candles, settings.atrPeriod ?? 14) : [];
  const result: DerivedBar[] = [];
  let anchor = candles[0]!.close;
  let close = anchor;
  let direction: -1 | 0 | 1 = 0;
  let unassignedStart = 0;

  const emit = (open: number, nextClose: number, sourceIndex: number): void => {
    if (result.length >= limit) throw new GeneratedOutputLimitError(limit, "renko");
    result.push(makeBar("renko", result.length, candles, unassignedStart, sourceIndex, open, nextClose, false));
    unassignedStart = sourceIndex + 1;
    close = nextClose;
  };
  const observe = (price: number, sourceIndex: number, box: number): void => {
    if (price + box === price || price - box === price) throw new RangeError("Renko brick size is below the numeric resolution of an observed price");
    const epsilon = Math.max(Number.MIN_VALUE, box * 1e-12);
    let turns = 0;
    if (direction === 0) {
      while (price >= anchor + box - epsilon) { emit(anchor, anchor + box, sourceIndex); anchor = close; direction = 1; if (++turns > limit) throw new GeneratedOutputLimitError(limit, "renko"); }
      while (direction === 0 && price <= anchor - box + epsilon) { emit(anchor, anchor - box, sourceIndex); anchor = close; direction = -1; if (++turns > limit) throw new GeneratedOutputLimitError(limit, "renko"); }
      return;
    }
    if (direction > 0) {
      while (price >= close + box - epsilon) { emit(close, close + box, sourceIndex); direction = 1; if (++turns > limit) throw new GeneratedOutputLimitError(limit, "renko"); }
      if (price <= close - reversalBricks * box + epsilon) {
        const open = close - box;
        emit(open, open - box, sourceIndex);
        direction = -1;
        while (price <= close - box + epsilon) { emit(close, close - box, sourceIndex); if (++turns > limit) throw new GeneratedOutputLimitError(limit, "renko"); }
      }
    } else {
      while (price <= close - box + epsilon) { emit(close, close - box, sourceIndex); direction = -1; if (++turns > limit) throw new GeneratedOutputLimitError(limit, "renko"); }
      if (price >= close + reversalBricks * box - epsilon) {
        const open = close + box;
        emit(open, open + box, sourceIndex);
        direction = 1;
        while (price >= close + box - epsilon) { emit(close, close + box, sourceIndex); if (++turns > limit) throw new GeneratedOutputLimitError(limit, "renko"); }
      }
    }
  };

  for (let index = 1; index < candles.length; index += 1) {
    const candle = candles[index]!;
    const box = settings.brickSize === "atr" ? atr[index] : settings.brickSize;
    if (box !== undefined && Number.isFinite(box) && box > 0) {
      const path = sourceMode === "close" ? [candle.close] : deterministicOhlcPath(candle);
      for (const price of path) observe(price, index, box);
    }
  }
  if (settings.showDeveloping === true && candles.length > 1) {
    const last = candles.at(-1)!;
    const price = sourceMode === "close" ? last.close : deterministicOhlcPath(last).at(-1)!;
    if (Math.abs(price - close) > Number.EPSILON * Math.max(1, Math.abs(price))) {
      if (result.length >= limit) throw new GeneratedOutputLimitError(limit, "renko");
      result.push(makeBar("renko", result.length, candles, unassignedStart, candles.length - 1, close, price, true));
    }
  }
  return result;
}

function buildLineBreak(candles: readonly Candle[], settings: Extract<FinancialTransformationSettings, { kind: "line-break" }>): DerivedBar[] {
  const lineCount = settings.lineCount ?? 3;
  const limit = settings.maxElements ?? 1_000_000;
  if (candles.length === 0) return [];
  const result: DerivedBar[] = [makeBar("line-break", 0, candles, 0, 0, candles[0]!.open, candles[0]!.close, false)];
  let direction: -1 | 0 | 1 = Math.sign(candles[0]!.close - candles[0]!.open) as -1 | 0 | 1;
  let unassignedStart = 1;
  const maxQueue: number[] = [0];
  const minQueue: number[] = [0];
  let maxHead = 0;
  let minHead = 0;
  for (let sourceIndex = 1; sourceIndex < candles.length; sourceIndex += 1) {
    const candle = candles[sourceIndex]!;
    const cutoff = Math.max(0, result.length - lineCount);
    while (maxHead < maxQueue.length && maxQueue[maxHead]! < cutoff) maxHead += 1;
    while (minHead < minQueue.length && minQueue[minHead]! < cutoff) minHead += 1;
    const maxClose = result[maxQueue[maxHead]!]!.close;
    const minClose = result[minQueue[minHead]!]!.close;
    const close = candle.close;
    let nextDirection: -1 | 0 | 1 = direction;
    if (direction >= 0 && close > maxClose) nextDirection = 1;
    else if (direction <= 0 && close < minClose) nextDirection = -1;
    else if (direction > 0 && close < minClose) nextDirection = -1;
    else if (direction < 0 && close > maxClose) nextDirection = 1;
    else if (direction === 0 && close !== result.at(-1)!.close) nextDirection = Math.sign(close - result.at(-1)!.close) as -1 | 1;
    if (nextDirection === 0 || close === result.at(-1)!.close || (nextDirection > 0 && close <= result.at(-1)!.close) || (nextDirection < 0 && close >= result.at(-1)!.close)) continue;
    if (result.length >= limit) throw new GeneratedOutputLimitError(limit, "line-break");
    result.push(makeBar("line-break", result.length, candles, unassignedStart, sourceIndex, result.at(-1)!.close, close, false));
    direction = nextDirection;
    unassignedStart = sourceIndex + 1;
    while (maxQueue.length > maxHead && result[maxQueue.at(-1)!]!.close <= close) maxQueue.pop();
    while (minQueue.length > minHead && result[minQueue.at(-1)!]!.close >= close) minQueue.pop();
    maxQueue.push(result.length - 1);
    minQueue.push(result.length - 1);
  }
  return result;
}

function buildRangeBars(candles: readonly Candle[], settings: Extract<FinancialTransformationSettings, { kind: "range-bars" }>): DerivedBar[] {
  const size = settings.range;
  const limit = settings.maxElements ?? 1_000_000;
  if (candles.length === 0) return [];
  const result: DerivedBar[] = [];
  const first = candles[0]!;
  let open = first.open;
  let high = open;
  let low = open;
  let close = open;
  let unassignedStart = 0;
  const observe = (target: number, sourceIndex: number): void => {
    let cursor = close;
    let guard = 0;
    while (cursor !== target) {
      const up = target > cursor;
      const threshold = up ? low + size : high - size;
      if (up ? threshold <= cursor : threshold >= cursor) throw new RangeError("Range Bars size is below the numeric resolution of an observed price");
      const completes = up ? target >= threshold : target <= threshold;
      if (completes) {
        const nextClose = threshold;
        if (result.length >= limit) throw new GeneratedOutputLimitError(limit, "range-bars");
        const barHigh = up ? nextClose : high;
        const barLow = up ? low : nextClose;
        result.push(makeBar("range-bars", result.length, candles, unassignedStart, sourceIndex, open, nextClose, false, barHigh, barLow));
        unassignedStart = sourceIndex + 1;
        open = nextClose;
        high = nextClose;
        low = nextClose;
        close = nextClose;
        cursor = nextClose;
      } else {
        high = Math.max(high, target);
        low = Math.min(low, target);
        close = target;
        cursor = target;
      }
      if (++guard > limit) throw new GeneratedOutputLimitError(limit, "range-bars");
    }
  };
  for (let sourceIndex = 0; sourceIndex < candles.length; sourceIndex += 1) {
    const candle = candles[sourceIndex]!;
    if (sourceIndex > 0) observe(candle.open, sourceIndex);
    const path = deterministicOhlcPath(candle);
    for (const price of path) observe(price, sourceIndex);
  }
  if (settings.showDeveloping !== false && (high !== low || result.length === 0)) {
    if (result.length >= limit) throw new GeneratedOutputLimitError(limit, "range-bars");
    result.push(makeBar("range-bars", result.length, candles, unassignedStart, candles.length - 1, open, close, true, high, low));
  }
  return result;
}

function buildPointAndFigure(candles: readonly Candle[], settings: Extract<FinancialTransformationSettings, { kind: "point-and-figure" }>): PointAndFigureColumn[] {
  if (candles.length === 0) return [];
  const size = settings.boxSize;
  const reversal = settings.reversalBoxes ?? 3;
  const limit = settings.maxElements ?? 1_000_000;
  let direction: "X" | "O" | null = null;
  let top = Math.floor(candles[0]!.close / size);
  let bottom = top;
  let unassignedStart = 0;
  const result: PointAndFigureColumn[] = [];
  const updateColumn = (sourceIndex: number, newTop: number, newBottom: number): void => {
    const previous = result.at(-1);
    if (previous === undefined) return;
    result[result.length - 1] = makeColumn(previous.displayIndex, candles, previous.sourceStartIndex, sourceIndex, previous.direction, newBottom, newTop, size, true);
  };
  const newColumn = (nextDirection: "X" | "O", sourceIndex: number, newTop: number, newBottom: number): void => {
    if (result.length >= limit) throw new GeneratedOutputLimitError(limit, "point-and-figure");
    if (result.length > 0) result[result.length - 1] = { ...result.at(-1)!, provisional: false };
    result.push(makeColumn(result.length, candles, unassignedStart, sourceIndex, nextDirection, newBottom, newTop, size, true));
    unassignedStart = sourceIndex + 1;
    direction = nextDirection;
    top = newTop;
    bottom = newBottom;
  };
  const observe = (price: number, sourceIndex: number): void => {
    const box = pointAndFigureBoxIndex(price, size);
    if (direction === null) {
      if (box > top) newColumn("X", sourceIndex, box, top + 1);
      else if (box < bottom) newColumn("O", sourceIndex, bottom - 1, box);
      return;
    }
    if (direction === "X") {
      if (box > top) { top = box; updateColumn(sourceIndex, top, bottom); }
      else if (box <= top - reversal) newColumn("O", sourceIndex, top - 1, box);
    } else {
      if (box < bottom) { bottom = box; updateColumn(sourceIndex, top, bottom); }
      else if (box >= bottom + reversal) newColumn("X", sourceIndex, box, bottom + 1);
    }
  };
  for (let sourceIndex = 1; sourceIndex < candles.length; sourceIndex += 1) {
    const candle = candles[sourceIndex]!;
    const values = (settings.source ?? "close") === "close" ? [candle.close] : deterministicOhlcPath(candle);
    for (const value of values) observe(value, sourceIndex);
  }
  return result;
}

function pointAndFigureBoxIndex(price: number, size: number): number {
  const scaled = price / size;
  if (!Number.isFinite(scaled) || Math.abs(scaled) > Number.MAX_SAFE_INTEGER) throw new RangeError("Point and Figure box index is outside the safe numeric range");
  const nearest = Math.round(scaled);
  const tolerance = Number.EPSILON * Math.max(1, Math.abs(scaled)) * 4;
  const index = Math.abs(scaled - nearest) <= tolerance ? nearest : Math.floor(scaled);
  if (!Number.isSafeInteger(index)) throw new RangeError("Point and Figure box index is outside the safe numeric range");
  return index;
}

function buildKagi(candles: readonly Candle[], settings: Extract<FinancialTransformationSettings, { kind: "kagi" }>): KagiSegment[] {
  if (candles.length < 2) return [];
  const limit = settings.maxElements ?? 1_000_000;
  const sourceMode = settings.source ?? "close";
  const result: KagiSegment[] = [];
  let direction: -1 | 0 | 1 = 0;
  let pivot = candles[0]!.close;
  let pivotIndex = 0;
  let extreme = pivot;
  let extremeIndex = 0;
  let priorHigh = pivot;
  let priorLow = pivot;
  let active: KagiSegment | null = null;
  const thresholdAt = (value: number): number => settings.reversalMode === "percent" ? Math.abs(value) * settings.reversal / 100 : settings.reversal;
  const updateActive = (sourceIndex: number, toPrice: number): void => {
    if (active === null) return;
    active = { ...active, toPrice, sourceEndIndex: sourceIndex, sourceEndTime: candles[sourceIndex]!.time, provisional: true };
  };
  const observe = (price: number, sourceIndex: number): void => {
    if (direction === 0) {
      const change = price - pivot;
      const threshold = thresholdAt(pivot);
      if (threshold > 0 && Math.abs(change) >= threshold) {
        direction = change > 0 ? 1 : -1;
        extreme = price;
        extremeIndex = sourceIndex;
        active = makeKagiSegment(result.length, candles, pivotIndex, sourceIndex, pivot, price, direction, direction > 0 && price > priorHigh ? "yang" : "yin", true);
      }
      return;
    }
    const extended = direction > 0 ? price > extreme : price < extreme;
    if (extended) {
      extreme = price;
      extremeIndex = sourceIndex;
      updateActive(sourceIndex, price);
      return;
    }
    const reversalThreshold = thresholdAt(extreme);
    const reversal = reversalThreshold > 0 && (direction > 0 ? extreme - price >= reversalThreshold : price - extreme >= reversalThreshold);
    if (!reversal || active === null) return;
    const completed = { ...active, toPrice: extreme, sourceEndIndex: extremeIndex, sourceEndTime: candles[extremeIndex]!.time, provisional: false };
    if (result.length >= limit) throw new GeneratedOutputLimitError(limit, "kagi");
    result.push(completed);
    if (direction > 0) priorHigh = Math.max(priorHigh, extreme); else priorLow = Math.min(priorLow, extreme);
    pivot = extreme;
    pivotIndex = extremeIndex;
    direction = direction > 0 ? -1 : 1;
    extreme = price;
    extremeIndex = sourceIndex;
    const thickness = direction > 0 ? price > priorHigh ? "yang" : "yin" : price < priorLow ? "yin" : "yang";
    active = makeKagiSegment(result.length, candles, pivotIndex, sourceIndex, pivot, price, direction, thickness, true);
  };
  for (let sourceIndex = 1; sourceIndex < candles.length; sourceIndex += 1) {
    const candle = candles[sourceIndex]!;
    const values = sourceMode === "close" ? [candle.close] : deterministicOhlcPath(candle);
    for (const price of values) observe(price, sourceIndex);
  }
  const finalActive = active as KagiSegment | null;
  if (finalActive !== null) {
    if (result.length >= limit) throw new GeneratedOutputLimitError(limit, "kagi");
    result.push({ ...finalActive, toPrice: extreme, sourceEndIndex: extremeIndex, sourceEndTime: candles[extremeIndex]!.time, provisional: true });
  }
  return result;
}

function previousAtrValues(candles: readonly Candle[], period: number): Array<number | undefined> {
  const output: Array<number | undefined> = Array(candles.length);
  let priorClose: number | undefined;
  let count = 0;
  let sum = 0;
  let atr: number | undefined;
  for (let index = 0; index < candles.length; index += 1) {
    output[index] = atr;
    const candle = candles[index]!;
    const tr = priorClose === undefined ? candle.high - candle.low : Math.max(candle.high - candle.low, Math.abs(candle.high - priorClose), Math.abs(candle.low - priorClose));
    if (!Number.isFinite(tr)) throw new RangeError("ATR-derived Renko input exceeded finite price precision");
    if (atr === undefined) {
      sum += tr;
      count += 1;
      if (!Number.isFinite(sum)) throw new RangeError("ATR-derived Renko input exceeded finite price precision");
      if (count === period) atr = sum / period;
    } else atr += (tr - atr) / period;
    priorClose = candle.close;
  }
  return output;
}

function deterministicOhlcPath(candle: Candle): number[] {
  return candle.close >= candle.open ? [candle.open, candle.low, candle.high, candle.close] : [candle.open, candle.high, candle.low, candle.close];
}

function makeBar(transform: DerivedBar["transform"], displayIndex: number, candles: readonly Candle[], start: number, end: number, open: number, close: number, provisional: boolean, explicitHigh?: number, explicitLow?: number): DerivedBar {
  const sourceStartIndex = Math.max(0, Math.min(start, end));
  const sourceEndIndex = Math.max(sourceStartIndex, end);
  const high = explicitHigh ?? Math.max(open, close);
  const low = explicitLow ?? Math.min(open, close);
  if (![open, high, low, close].every(Number.isFinite)) throw new RangeError("Transformation arithmetic exceeded finite price precision");
  return {
    kind: "bar", transform, displayIndex,
    sourceStartIndex, sourceEndIndex,
    sourceStartTime: candles[sourceStartIndex]!.time,
    sourceEndTime: candles[sourceEndIndex]!.time,
    open, high, low, close,
    direction: close > open ? 1 : close < open ? -1 : 0,
    provisional,
  };
}

function makeKagiSegment(displayIndex: number, candles: readonly Candle[], start: number, end: number, fromPrice: number, toPrice: number, direction: -1 | 1, thickness: "yin" | "yang", provisional: boolean): KagiSegment {
  const startIndex = Math.max(0, Math.min(start, end));
  const endIndex = Math.max(startIndex, end);
  if (![fromPrice, toPrice].every(Number.isFinite)) throw new RangeError("Kagi arithmetic exceeded finite price precision");
  return { kind: "kagi-segment", displayIndex, sourceStartIndex: startIndex, sourceEndIndex: endIndex, sourceStartTime: candles[startIndex]!.time, sourceEndTime: candles[endIndex]!.time, fromPrice, toPrice, direction, thickness, provisional };
}

function makeColumn(displayIndex: number, candles: readonly Candle[], start: number, end: number, direction: "X" | "O", bottomBox: number, topBox: number, boxSize: number, provisional: boolean): PointAndFigureColumn {
  const startIndex = Math.max(0, Math.min(start, end));
  const endIndex = Math.max(startIndex, end);
  const boxCount = topBox - bottomBox + 1;
  if (!Number.isSafeInteger(bottomBox) || !Number.isSafeInteger(topBox) || !Number.isFinite(boxSize) || boxSize <= 0 || !Number.isSafeInteger(boxCount) || boxCount < 1 || !Number.isFinite(bottomBox * boxSize) || !Number.isFinite(topBox * boxSize)) throw new RangeError("Point and Figure output exceeded the safe numeric range");
  return { kind: "point-and-figure-column", displayIndex, sourceStartIndex: startIndex, sourceEndIndex: endIndex, sourceStartTime: candles[startIndex]!.time, sourceEndTime: candles[endIndex]!.time, direction, bottomBox, topBox, boxSize, boxCount, provisional };
}

function validateSettings(settings: FinancialTransformationSettings): FinancialTransformationSettings {
  if (typeof settings !== "object" || settings === null || !["renko", "kagi", "line-break", "point-and-figure", "range-bars"].includes((settings as { kind?: string }).kind ?? "")) throw new TypeError("A supported financial transformation kind is required");
  const limit = settings.maxElements ?? 1_000_000;
  if (!Number.isInteger(limit) || limit < 1 || limit > 5_000_000) throw new RangeError("maxElements must be an integer from 1 through 5,000,000");
  const period = settings.kind === "renko" ? settings.atrPeriod ?? 14 : 14;
  if (settings.kind === "renko" && settings.brickSize !== "atr" && (!Number.isFinite(settings.brickSize) || settings.brickSize <= 0)) throw new RangeError("Renko brickSize must be positive or 'atr'");
  if (settings.kind === "renko" && settings.brickSize === "atr" && (!Number.isInteger(period) || period < 1 || period > 100_000)) throw new RangeError("Renko ATR period must be an integer from 1 through 100,000");
  if (settings.kind === "renko" && settings.reversalBricks !== undefined && settings.reversalBricks !== 1 && settings.reversalBricks !== 2) throw new RangeError("Renko reversalBricks must be 1 or 2");
  if (settings.kind === "kagi" && (!Number.isFinite(settings.reversal) || settings.reversal <= 0 || (settings.reversalMode === "percent" && settings.reversal > 100))) throw new RangeError("Kagi reversal must be positive; percentage reversal cannot exceed 100");
  if (settings.kind === "kagi" && settings.reversalMode !== undefined && settings.reversalMode !== "absolute" && settings.reversalMode !== "percent") throw new RangeError("Kagi reversalMode must be 'absolute' or 'percent'");
  if (settings.kind === "line-break" && settings.lineCount !== undefined && (!Number.isInteger(settings.lineCount) || settings.lineCount < 1 || settings.lineCount > 10_000)) throw new RangeError("Line Break lineCount must be an integer from 1 through 10,000");
  if (settings.kind === "point-and-figure" && (!Number.isFinite(settings.boxSize) || settings.boxSize <= 0 || (settings.reversalBoxes !== undefined && (!Number.isInteger(settings.reversalBoxes) || settings.reversalBoxes < 1 || settings.reversalBoxes > 100_000)))) throw new RangeError("Point and Figure requires a positive box size and an integer reversal count");
  if (settings.kind === "range-bars" && (!Number.isFinite(settings.range) || settings.range <= 0)) throw new RangeError("Range Bars range must be a positive finite number");
  if ("source" in settings && settings.source !== undefined && settings.source !== "close" && settings.source !== "high-low") throw new RangeError("Transformation source must be 'close' or 'high-low'");
  if ("showDeveloping" in settings && settings.showDeveloping !== undefined && typeof settings.showDeveloping !== "boolean") throw new TypeError("showDeveloping must be Boolean");
  return { ...settings, maxElements: limit } as FinancialTransformationSettings;
}

function validateAndCopyCandles(candles: readonly Candle[]): Candle[] {
  const copy = candles.map(validateCandle);
  for (let index = 1; index < copy.length; index += 1) if (copy[index]!.time <= copy[index - 1]!.time) throw new Error("Transformation input timestamps must be strictly ascending");
  return copy;
}

function validateCandle(candle: Candle): Candle {
  if (!Number.isSafeInteger(candle.time) || ![candle.open, candle.high, candle.low, candle.close].every(Number.isFinite)) throw new TypeError("Transformation input requires finite OHLC values and an integer UTC millisecond timestamp");
  if (candle.high < Math.max(candle.open, candle.close) || candle.low > Math.min(candle.open, candle.close) || candle.high < candle.low) throw new RangeError("Transformation candle has inconsistent OHLC relationships");
  if (candle.volume !== undefined && (!Number.isFinite(candle.volume) || candle.volume < 0)) throw new RangeError("Transformation candle volume must be finite and non-negative");
  return { time: candle.time, open: candle.open, high: candle.high, low: candle.low, close: candle.close, ...(candle.volume === undefined ? {} : { volume: candle.volume }) };
}

function cloneResult(result: FinancialTransformationResult): FinancialTransformationResult {
  return { kind: result.kind, revision: result.revision, sourceCount: result.sourceCount, elements: result.elements.map((element) => ({ ...element })) };
}
