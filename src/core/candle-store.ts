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

export class CandleStore {
  private candles: Candle[] = [];
  private times: number[] = [];

  public setData(candles: readonly Candle[]): void {
    validateCandles(candles);
    this.candles = candles.map((candle) => ({ ...candle }));
    this.times = this.candles.map((candle) => candle.time);
  }

  /** Adopt an already validated, chart-owned snapshot without another full clone. */
  public adoptData(candles: Candle[]): void {
    this.candles = candles;
    this.times = candles.map((candle) => candle.time);
  }

  public update(candle: Candle): void {
    validateCandle(candle, this.candles.length);
    const latest = this.candles[this.candles.length - 1];
    if (latest !== undefined && candle.time > latest.time) {
      this.candles.push({ ...candle });
      this.times.push(candle.time);
      return;
    }
    const index = this.findInsertionIndex(candle.time);
    const current = this.candles[index];

    if (current !== undefined && current.time === candle.time) {
      this.candles[index] = { ...candle };
      return;
    }

    this.candles.splice(index, 0, { ...candle });
    this.times.splice(index, 0, candle.time);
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

  public getRange(from: number, to: number): Candle[] {
    return this.candles.slice(from, to).map((candle) => ({ ...candle }));
  }

  public getRangeByTime(from: number, to: number): Candle[] {
    return this.candles.slice(this.findInsertionIndex(from), this.findInsertionIndex(to)).map((candle) => ({ ...candle }));
  }

  /** Return a renderer-only shallow view without cloning every candle object. */
  public getRangeByTimeView(from: number, to: number): Candle[] {
    return this.candles.slice(this.findInsertionIndex(from), this.findInsertionIndex(to));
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
}
