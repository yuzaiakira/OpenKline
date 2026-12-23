import type { Candle } from "../types.js";
import type { IndicatorPoint, IndicatorResult, IndicatorValue } from "./types.js";

export function point(time: number, value: IndicatorValue): IndicatorPoint {
  return { time, value };
}

export function output(
  indicatorId: string,
  parameters: Record<string, unknown>,
  id: string,
  title: string,
  kind: "line" | "histogram" | "band",
  points: readonly IndicatorPoint[],
): IndicatorResult {
  return {
    indicatorId,
    parameters: { ...parameters },
    outputs: [{ id, title, kind, points: points as IndicatorPoint[] }],
  };
}

export function multiOutput(
  indicatorId: string,
  parameters: Record<string, unknown>,
  outputs: IndicatorResult["outputs"],
): IndicatorResult {
  return { indicatorId, parameters: { ...parameters }, outputs: [...outputs] };
}

export function smaValues(values: readonly number[], period: number): IndicatorValue[] {
  const result: IndicatorValue[] = [];
  let sum = 0;
  for (let index = 0; index < values.length; index += 1) {
    sum += values[index] ?? 0;
    if (index >= period) sum -= values[index - period] ?? 0;
    result.push(index >= period - 1 ? sum / period : null);
  }
  return result;
}

export function emaValues(values: readonly number[], period: number): IndicatorValue[] {
  const result: IndicatorValue[] = [];
  const alpha = 2 / (period + 1);
  let previous: number | undefined;
  for (let index = 0; index < values.length; index += 1) {
    if (index < period - 1) {
      result.push(null);
      continue;
    }
    const value = values[index] ?? 0;
    if (previous === undefined) {
      previous = values.slice(index - period + 1, index + 1).reduce((sum, item) => sum + item, 0) / period;
    } else {
      previous = (value - previous) * alpha + previous;
    }
    result.push(previous);
  }
  return result;
}

export function closeValues(input: readonly Candle[]): number[] {
  return input.map((candle) => candle.close);
}

/** @internal Exact rolling high/low values in linear time with monotonic index queues. */
export function rollingCandleExtrema(input: readonly Candle[], period: number): {
  highs: (number | null)[];
  lows: (number | null)[];
} {
  const highs: (number | null)[] = new Array(input.length).fill(null);
  const lows: (number | null)[] = new Array(input.length).fill(null);
  const highQueue = new Uint32Array(input.length);
  const lowQueue = new Uint32Array(input.length);
  let highHead = 0;
  let highTail = 0;
  let lowHead = 0;
  let lowTail = 0;

  for (let index = 0; index < input.length; index += 1) {
    const firstInWindow = index - period + 1;
    while (highHead < highTail && highQueue[highHead]! < firstInWindow) highHead += 1;
    while (lowHead < lowTail && lowQueue[lowHead]! < firstInWindow) lowHead += 1;

    const candle = input[index]!;
    while (highHead < highTail && input[highQueue[highTail - 1]!]!.high <= candle.high) highTail -= 1;
    while (lowHead < lowTail && input[lowQueue[lowTail - 1]!]!.low >= candle.low) lowTail -= 1;
    highQueue[highTail++] = index;
    lowQueue[lowTail++] = index;

    if (firstInWindow >= 0) {
      highs[index] = input[highQueue[highHead]!]!.high;
      lows[index] = input[lowQueue[lowHead]!]!.low;
    }
  }
  return { highs, lows };
}

export function withTimes(input: readonly Candle[], values: readonly IndicatorValue[]): IndicatorPoint[] {
  return input.map((candle, index) => point(candle.time, values[index] ?? null));
}

export function trueRangeValues(input: readonly Candle[]): number[] {
  let previousClose: number | undefined;
  return input.map((candle) => {
    const range = previousClose === undefined
      ? candle.high - candle.low
      : Math.max(candle.high - candle.low, Math.abs(candle.high - previousClose), Math.abs(candle.low - previousClose));
    previousClose = candle.close;
    return range;
  });
}

export function wilderValues(values: readonly number[], period: number): IndicatorValue[] {
  const result: IndicatorValue[] = [];
  let previous: number | undefined;
  for (let index = 0; index < values.length; index += 1) {
    if (index < period - 1) {
      result.push(null);
      continue;
    }
    const value = values[index] ?? 0;
    if (previous === undefined) {
      previous = values.slice(index - period + 1, index + 1).reduce((sum, item) => sum + item, 0) / period;
    } else {
      previous = (previous * (period - 1) + value) / period;
    }
    result.push(previous);
  }
  return result;
}

export function parameterRecord(value: Record<string, unknown>): Record<string, unknown> {
  return { ...value };
}
