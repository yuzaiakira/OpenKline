import type { Candle } from "../types.js";
import type { DerivedFinancialElement, FinancialTransformationDelta, FinancialTransformationResult } from "./financial-transformations.js";

export type FinancialDisplayDomainMode = "time-aligned" | "synthetic-index" | "variable-width";

export interface FinancialDisplayDomainElement {
  readonly id: string;
  readonly displayIndex: number;
  readonly displayPosition: number;
  readonly displayWidth: number;
  readonly sourceStartIndex: number;
  readonly sourceEndIndex: number;
  readonly sourceStartTime: number;
  readonly sourceEndTime: number;
  readonly confirmed: boolean;
  readonly value: DerivedFinancialElement;
}

export interface FinancialDisplayViewport {
  /** Content coordinate at the left edge of the plot. */
  readonly left: number;
  /** CSS pixels per content coordinate. */
  readonly pixelsPerUnit: number;
  /** Plot left edge in screen coordinates. */
  readonly screenLeft: number;
}

/** Creates one genuine time-aligned display element per source candle. */
export function createTimeAlignedFinancialResult(source: readonly Candle[], sourceCount = source.length): FinancialTransformationResult {
  if (!Number.isInteger(sourceCount) || sourceCount < 0 || sourceCount > source.length) throw new RangeError("Time-aligned source count is outside the available history");
  const elements: DerivedFinancialElement[] = Array.from({ length: sourceCount }, (_value, index) => {
    const candle = source[index]!;
    return {
      kind: "bar",
      transform: "range-bars",
      sourceStartIndex: index,
      sourceEndIndex: index,
      sourceStartTime: candle.time,
      sourceEndTime: candle.time,
      displayIndex: index,
      provisional: false,
      open: candle.open,
      high: candle.high,
      low: candle.low,
      close: candle.close,
      direction: candle.close > candle.open ? 1 : candle.close < candle.open ? -1 : 0,
    };
  });
  return { kind: "range-bars", revision: 0, elements, sourceCount };
}

export interface FinancialSourceMapping {
  readonly displayIndex: number;
  readonly sourceStartIndex: number;
  readonly sourceEndIndex: number;
  readonly sourceStartTime: number;
  readonly sourceEndTime: number;
  readonly confirmed: boolean;
  readonly value: DerivedFinancialElement;
}

/**
 * Indexed coordinate mapping for time-based, synthetic-index, and
 * volume-allocated financial displays. It stores one prefix array and uses
 * binary search for pointer and source-range queries.
 */
export class FinancialDisplayDomain {
  private readonly mappedElements: FinancialDisplayDomainElement[];
  public readonly mode: FinancialDisplayDomainMode;
  private readonly centers: number[];
  private readonly sourceEnds: number[];
  private readonly sourceStarts: number[];
  private kind: FinancialTransformationResult["kind"];
  private sourceCount: number;
  private revision: number;

  public constructor(result: FinancialTransformationResult, options: { readonly mode?: FinancialDisplayDomainMode; readonly widths?: readonly number[] } = {}) {
    this.mode = options.mode ?? "synthetic-index";
    if (this.mode === "variable-width" && options.widths === undefined) throw new TypeError("Variable-width financial domains require one width per display element");
    if (options.widths !== undefined && options.widths.length !== result.elements.length) throw new RangeError("Display width count must match the financial element count");
    const elements: FinancialDisplayDomainElement[] = [];
    const centers: number[] = [];
    const sourceEnds: number[] = [];
    const sourceStarts: number[] = [];
    let variablePosition = 0;
    let previousEnd = -1;
    let previousStart = -1;
    for (let index = 0; index < result.elements.length; index += 1) {
      const value = result.elements[index]!;
      if (value.displayIndex !== index || value.sourceStartIndex < 0 || value.sourceEndIndex < value.sourceStartIndex || value.sourceEndIndex >= result.sourceCount) throw new RangeError("Financial element mappings are inconsistent with the source history");
      const width = options.widths?.[index] ?? 1;
      if (!Number.isFinite(width) || width <= 0) throw new RangeError("Financial display widths must be positive finite values");
      if (value.sourceEndIndex < previousEnd || value.sourceStartIndex < previousStart) throw new RangeError("Financial source mappings must be ordered by source history");
      const position = this.mode === "time-aligned" ? value.sourceEndTime : this.mode === "variable-width" ? variablePosition : index;
      const center = this.mode === "time-aligned" ? position : position + width / 2;
      centers.push(center);
      sourceEnds.push(value.sourceEndIndex);
      sourceStarts.push(value.sourceStartIndex);
      elements.push({
        id: `${result.kind}:${index}:${value.sourceStartIndex}:${value.sourceEndIndex}`,
        displayIndex: index,
        displayPosition: position,
        displayWidth: this.mode === "time-aligned" ? width : width,
        sourceStartIndex: value.sourceStartIndex,
        sourceEndIndex: value.sourceEndIndex,
        sourceStartTime: value.sourceStartTime,
        sourceEndTime: value.sourceEndTime,
        confirmed: !value.provisional,
        value: { ...value } as DerivedFinancialElement,
      });
      if (this.mode === "variable-width") variablePosition += width;
      previousEnd = value.sourceEndIndex;
      previousStart = value.sourceStartIndex;
    }
    this.mappedElements = elements;
    this.centers = centers;
    this.sourceEnds = sourceEnds;
    this.sourceStarts = sourceStarts;
    this.kind = result.kind;
    this.sourceCount = result.sourceCount;
    this.revision = result.revision;
  }

  public get elements(): readonly FinancialDisplayDomainElement[] { return this.mappedElements; }

  public get length(): number { return this.mappedElements.length; }

  /** Replaces only the changed display suffix; ordinary append does not rebuild earlier mappings. */
  public applyDelta(delta: FinancialTransformationDelta, widths?: readonly number[]): void {
    if (delta.kind !== this.kind || delta.revision <= this.revision) throw new RangeError("Financial display delta identity is stale or incompatible");
    if (delta.sourceCount < this.sourceCount || delta.sourceCount > this.sourceCount + 1) throw new RangeError("Financial display delta source count is not incremental");
    const start = delta.firstChangedDisplayIndex;
    if (!Number.isInteger(start) || start < 0 || start > this.length) throw new RangeError("Financial display delta starts outside the current domain");
    if (this.mode === "variable-width" && widths === undefined) throw new TypeError("Variable-width financial deltas require the changed element widths");
    if (widths !== undefined && widths.length !== delta.changed.length) throw new RangeError("Financial delta width count must match the changed element count");
    let variablePosition = start === 0 ? 0 : this.mappedElements[start - 1]!.displayPosition + this.mappedElements[start - 1]!.displayWidth;
    let previousEnd = start === 0 ? -1 : this.sourceEnds[start - 1]!;
    let previousStart = start === 0 ? -1 : this.sourceStarts[start - 1]!;
    const suffix: FinancialDisplayDomainElement[] = [];
    const centers: number[] = [];
    const sourceEnds: number[] = [];
    const sourceStarts: number[] = [];
    for (let offset = 0; offset < delta.changed.length; offset += 1) {
      const value = delta.changed[offset]!;
      const index = start + offset;
      if (value.displayIndex !== index || value.sourceStartIndex < 0 || value.sourceEndIndex < value.sourceStartIndex || value.sourceEndIndex >= delta.sourceCount) throw new RangeError("Financial delta source mappings are inconsistent");
      const width = widths?.[offset] ?? 1;
      if (!Number.isFinite(width) || width <= 0) throw new RangeError("Financial display widths must be positive finite values");
      if (value.sourceEndIndex < previousEnd || value.sourceStartIndex < previousStart) throw new RangeError("Financial source mappings must be ordered by source history");
      const position = this.mode === "time-aligned" ? value.sourceEndTime : this.mode === "variable-width" ? variablePosition : index;
      const center = this.mode === "time-aligned" ? position : position + width / 2;
      centers.push(center);
      sourceEnds.push(value.sourceEndIndex);
      sourceStarts.push(value.sourceStartIndex);
      suffix.push({
        id: `${delta.kind}:${index}:${value.sourceStartIndex}:${value.sourceEndIndex}`,
        displayIndex: index,
        displayPosition: position,
        displayWidth: width,
        sourceStartIndex: value.sourceStartIndex,
        sourceEndIndex: value.sourceEndIndex,
        sourceStartTime: value.sourceStartTime,
        sourceEndTime: value.sourceEndTime,
        confirmed: !value.provisional,
        value: { ...value } as DerivedFinancialElement,
      });
      if (this.mode === "variable-width") variablePosition += width;
      previousEnd = value.sourceEndIndex;
      previousStart = value.sourceStartIndex;
    }
    this.mappedElements.length = start;
    for (const element of suffix) this.mappedElements.push(element);
    this.centers.length = start;
    for (const center of centers) this.centers.push(center);
    this.sourceEnds.length = start;
    for (const sourceEnd of sourceEnds) this.sourceEnds.push(sourceEnd);
    this.sourceStarts.length = start;
    for (const sourceStart of sourceStarts) this.sourceStarts.push(sourceStart);
    this.kind = delta.kind;
    this.sourceCount = delta.sourceCount;
    this.revision = delta.revision;
  }

  public displayToSource(displayIndex: number): FinancialSourceMapping | null {
    const item = this.mappedElements[displayIndex];
    return item === undefined ? null : toSourceMapping(item);
  }

  public sourceToDisplayRange(sourceIndex: number): { readonly from: number; readonly to: number } | null {
    if (!Number.isInteger(sourceIndex) || sourceIndex < 0) return null;
    let low = 0;
    let high = this.sourceEnds.length;
    while (low < high) {
      const middle = (low + high) >>> 1;
      if (this.sourceEnds[middle]! < sourceIndex) low = middle + 1;
      else high = middle;
    }
    const from = low;
    if (from >= this.length) return null;
    low = from;
    high = this.sourceStarts.length;
    while (low < high) {
      const middle = (low + high) >>> 1;
      if (this.sourceStarts[middle]! <= sourceIndex) low = middle + 1;
      else high = middle;
    }
    const to = low - 1;
    return to < from ? null : { from, to };
  }

  public sourceRangeToDisplayRange(sourceFrom: number, sourceTo: number): { readonly from: number; readonly to: number } | null {
    if (!Number.isInteger(sourceFrom) || !Number.isInteger(sourceTo) || sourceFrom < 0 || sourceTo < sourceFrom) return null;
    let low = 0;
    let high = this.sourceEnds.length;
    while (low < high) {
      const middle = (low + high) >>> 1;
      if (this.sourceEnds[middle]! < sourceFrom) low = middle + 1;
      else high = middle;
    }
    const from = low;
    if (from >= this.length || this.sourceStarts[from]! > sourceTo) return null;
    low = from;
    high = this.sourceStarts.length;
    while (low < high) {
      const middle = (low + high) >>> 1;
      if (this.sourceStarts[middle]! <= sourceTo) low = middle + 1;
      else high = middle;
    }
    const to = low - 1;
    return to < from ? null : { from, to };
  }

  public displayToScreen(displayIndex: number, viewport: FinancialDisplayViewport): number | null {
    const center = this.centers[displayIndex];
    if (center === undefined || !Number.isFinite(viewport.pixelsPerUnit) || viewport.pixelsPerUnit <= 0) return null;
    return viewport.screenLeft + (center - viewport.left) * viewport.pixelsPerUnit;
  }

  /** Returns the nearest element center in O(log n). */
  public screenToDisplay(screenX: number, viewport: FinancialDisplayViewport): number | null {
    if (this.length === 0 || !Number.isFinite(screenX) || !Number.isFinite(viewport.pixelsPerUnit) || viewport.pixelsPerUnit <= 0) return null;
    const content = viewport.left + (screenX - viewport.screenLeft) / viewport.pixelsPerUnit;
    let low = 0;
    let high = this.centers.length;
    while (low < high) {
      const middle = (low + high) >>> 1;
      if (this.centers[middle]! < content) low = middle + 1;
      else high = middle;
    }
    if (low === 0) return 0;
    if (low === this.length) return this.length - 1;
    return content - this.centers[low - 1]! <= this.centers[low]! - content ? low - 1 : low;
  }

  public screenToSource(screenX: number, viewport: FinancialDisplayViewport): FinancialSourceMapping | null {
    const displayIndex = this.screenToDisplay(screenX, viewport);
    return displayIndex === null ? null : this.displayToSource(displayIndex);
  }

  /** Visible display-index range for an inclusive content-coordinate window. */
  public visibleDisplayRange(left: number, right: number): { readonly from: number; readonly to: number } | null {
    if (!Number.isFinite(left) || !Number.isFinite(right) || right < left || this.length === 0) return null;
    const from = lowerBound(this.centers, left);
    const after = upperBound(this.centers, right);
    return from >= after ? null : { from, to: after - 1 };
  }

  public getContentBounds(): { readonly left: number; readonly right: number } {
    if (this.length === 0) return { left: 0, right: 0 };
    const first = this.mappedElements[0]!;
    const last = this.mappedElements.at(-1)!;
    if (this.mode === "time-aligned") return { left: this.centers[0]!, right: this.centers[this.length - 1]! };
    return { left: first.displayPosition, right: last.displayPosition + last.displayWidth };
  }
}

/** Stable full-history width allocation for Equivolume; viewport changes do not reflow bars. */
export function equivolumeWidths(result: FinancialTransformationResult, source: readonly Candle[], options: { readonly minWidth?: number; readonly maxWidth?: number; readonly sourceCount?: number } = {}): number[] {
  const minWidth = options.minWidth ?? 0.45;
  const maxWidth = options.maxWidth ?? 1.8;
  if (!Number.isFinite(minWidth) || !Number.isFinite(maxWidth) || minWidth <= 0 || maxWidth < minWidth) throw new RangeError("Equivolume width bounds must be positive and ordered");
  const sourceCount = options.sourceCount ?? source.length;
  if (!Number.isInteger(sourceCount) || sourceCount < 0 || sourceCount > source.length) throw new RangeError("Equivolume source count is outside the available history");
  const volumePrefix = new Float64Array(sourceCount + 1);
  const missingPrefix = new Uint32Array(sourceCount + 1);
  for (let index = 0; index < sourceCount; index += 1) {
    const volume = source[index]?.volume;
    const total = volumePrefix[index]! + (volume ?? 0);
    volumePrefix[index + 1] = Number.isFinite(total) ? total : Number.MAX_VALUE;
    missingPrefix[index + 1] = missingPrefix[index]! + (volume === undefined ? 1 : 0);
  }
  const totals = result.elements.map((element) => {
    const start = element.sourceStartIndex;
    const end = element.sourceEndIndex;
    if (start < 0 || end < start || end >= sourceCount || missingPrefix[end + 1] !== missingPrefix[start]) return null;
    return Math.max(0, volumePrefix[end + 1]! - volumePrefix[start]!);
  });
  let maximum = 0;
  for (const value of totals) if (value !== null && value > maximum) maximum = value;
  if (maximum === 0) maximum = 1;
  return totals.map((value) => value === null || value <= 0 ? minWidth : minWidth + (maxWidth - minWidth) * Math.sqrt(value / maximum));
}

function toSourceMapping(item: FinancialDisplayDomainElement): FinancialSourceMapping {
  return { displayIndex: item.displayIndex, sourceStartIndex: item.sourceStartIndex, sourceEndIndex: item.sourceEndIndex, sourceStartTime: item.sourceStartTime, sourceEndTime: item.sourceEndTime, confirmed: item.confirmed, value: item.value };
}

function lowerBound(values: readonly number[], value: number): number {
  let low = 0;
  let high = values.length;
  while (low < high) { const middle = (low + high) >>> 1; if (values[middle]! < value) low = middle + 1; else high = middle; }
  return low;
}

function upperBound(values: readonly number[], value: number): number {
  let low = 0;
  let high = values.length;
  while (low < high) { const middle = (low + high) >>> 1; if (values[middle]! <= value) low = middle + 1; else high = middle; }
  return low;
}
