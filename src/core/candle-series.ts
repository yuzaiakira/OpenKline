import type { Candle, CandleSeriesType, SeriesType } from "../types.js";

export function isCandleSeriesType(type: SeriesType): type is CandleSeriesType {
  return type === "candlestick" || type === "ohlc" || type === "hollow-candlestick" || type === "heikin-ashi";
}

/**
 * Derive display-only Heikin-Ashi candles from raw OHLCV input.
 * Callers must retain the supplied raw data for indicators, persistence, and
 * financial anchors; this function never mutates either input or output state.
 */
export function toHeikinAshi(candles: readonly Candle[]): Candle[] {
  let previous: Candle | undefined;
  return candles.map((candle) => {
    const result = createHeikinAshiCandle(candle, previous);
    previous = result;
    return result;
  });
}

/** @internal Derive one candle using its already-derived predecessor. */
export function createHeikinAshiCandle(candle: Candle, previous?: Candle): Candle {
  const close = (candle.open + candle.high + candle.low + candle.close) / 4;
  const open = previous === undefined
    ? (candle.open + candle.close) / 2
    : (previous.open + previous.close) / 2;
  return {
    time: candle.time,
    open,
    high: Math.max(candle.high, open, close),
    low: Math.min(candle.low, open, close),
    close,
    ...(candle.volume === undefined ? {} : { volume: candle.volume }),
  };
}
