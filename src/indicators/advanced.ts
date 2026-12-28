import type { Candle } from "../types.js";
import {
  emaValues,
  multiOutput,
  output,
  parameterRecord,
  point,
  rollingCandleExtrema,
  trueRangeValues,
  wilderValues,
  withTimes,
} from "./math.js";
import { IndicatorValidationError, type IndicatorDefinition, type IndicatorIncrementalContext, type IndicatorIncrementalUpdate, type IndicatorPoint, type IndicatorResult } from "./types.js";

export interface RateOfChangeParameters extends Record<string, unknown> { period: number; }
export interface CciParameters extends Record<string, unknown> { period: number; constant: number; }
export interface AdxParameters extends Record<string, unknown> { period: number; }
export interface KeltnerParameters extends Record<string, unknown> { period: number; multiplier: number; }

const periodParameter = (name = "period"): { name: string; type: "integer"; required: true; min: number } => ({ name, type: "integer", required: true, min: 1 });

export const rateOfChangeDefinition: IndicatorDefinition<RateOfChangeParameters> = {
  metadata: { id: "ROC", name: "Rate of Change", version: 1, category: "momentum", overlay: false, description: "Percentage change between the current close and the close a fixed period ago.", parameters: [{ ...periodParameter(), defaultValue: 14 }], outputs: [{ id: "value", title: "ROC", kind: "line" }] },
  validateParameters: (parameters) => ({ period: readInteger(parameters, "period") }),
  calculate: (input, parameters) => output("ROC", parameterRecord(parameters), "value", "ROC", "line", withTimes(input, input.map((candle, index) => {
    if (index < parameters.period) return null;
    const previous = input[index - parameters.period]?.close;
    return previous === undefined || previous === 0 ? null : (candle.close - previous) / previous * 100;
  }))),
  calculateIncremental: appendRoc,
  incrementalInputLength: (parameters) => parameters.period,
  initializeIncrementalState: () => undefined,
};

export const cciDefinition: IndicatorDefinition<CciParameters> = {
  metadata: { id: "CCI", name: "Commodity Channel Index", version: 1, category: "momentum", overlay: false, description: "Typical-price deviation from its simple moving average using the conventional constant.", parameters: [{ ...periodParameter(), defaultValue: 20 }, { name: "constant", type: "number", required: true, min: 0, defaultValue: 0.015 }], outputs: [{ id: "value", title: "CCI", kind: "line" }] },
  validateParameters: (parameters) => ({ period: readInteger(parameters, "period"), constant: readNonNegative(parameters, "constant") }),
  calculate: (input, parameters) => output("CCI", parameterRecord(parameters), "value", "CCI", "line", withTimes(input, calculateCci(input, parameters))),
  calculateIncremental: appendCci,
  incrementalInputLength: (parameters) => Math.max(0, parameters.period - 1),
  initializeIncrementalState: () => undefined,
};

export const williamsRDefinition: IndicatorDefinition<RateOfChangeParameters> = {
  metadata: { id: "WILLIAMS_R", name: "Williams %R", version: 1, category: "oscillator", overlay: false, description: "Momentum oscillator measuring the close within the rolling high-low range.", parameters: [{ ...periodParameter(), defaultValue: 14 }], outputs: [{ id: "value", title: "Williams %R", kind: "line" }] },
  validateParameters: (parameters) => ({ period: readInteger(parameters, "period") }),
  calculate: (input, parameters) => {
    const { highs, lows } = rollingCandleExtrema(input, parameters.period);
    const values = input.map((candle, index) => {
      const high = highs[index];
      const low = lows[index];
      if (high == null || low == null) return null;
      return high === low ? 0 : (high - candle.close) / (high - low) * -100;
    });
    return output("WILLIAMS_R", parameterRecord(parameters), "value", "Williams %R", "line", withTimes(input, values));
  },
  calculateIncremental: appendWilliamsR,
  incrementalInputLength: (parameters) => Math.max(0, parameters.period - 1),
  initializeIncrementalState: () => undefined,
};

export const obvDefinition: IndicatorDefinition<Record<string, never>> = {
  metadata: { id: "OBV", name: "On-Balance Volume", version: 1, category: "volume", overlay: false, description: "Cumulative volume signed by close-to-close direction; missing volume contributes zero.", parameters: [], outputs: [{ id: "value", title: "OBV", kind: "line" }] },
  validateParameters: (parameters) => {
    if (!isRecord(parameters) || Object.keys(parameters).length !== 0) throw new IndicatorValidationError("OBV does not accept parameters");
    return {};
  },
  calculate: (input) => output("OBV", {}, "value", "OBV", "line", calculateObv(input)),
  calculateIncremental: appendObv,
  incrementalInputLength: () => 1,
  initializeIncrementalState: () => undefined,
};

export const mfiDefinition: IndicatorDefinition<RateOfChangeParameters> = {
  metadata: { id: "MFI", name: "Money Flow Index", version: 1, category: "volume", overlay: false, description: "Volume-weighted typical-price momentum with a 0–100 bounded money-flow ratio.", parameters: [{ ...periodParameter(), defaultValue: 14 }], outputs: [{ id: "value", title: "MFI", kind: "line" }] },
  validateParameters: (parameters) => ({ period: readInteger(parameters, "period") }),
  calculate: (input, parameters) => output("MFI", parameterRecord(parameters), "value", "MFI", "line", withTimes(input, calculateMfi(input, parameters.period))),
  calculateIncremental: appendMfi,
  incrementalInputLength: (parameters) => parameters.period,
  initializeIncrementalState: () => undefined,
};

export const adxDefinition: IndicatorDefinition<AdxParameters> = {
  metadata: { id: "ADX", name: "Average Directional Index", version: 1, category: "trend", overlay: false, description: "Wilder-smoothed trend strength with aligned +DI and -DI outputs.", parameters: [{ ...periodParameter(), defaultValue: 14 }], outputs: [{ id: "adx", title: "ADX", kind: "line" }, { id: "plusDi", title: "+DI", kind: "line" }, { id: "minusDi", title: "-DI", kind: "line" }] },
  validateParameters: (parameters) => ({ period: readInteger(parameters, "period") }),
  calculate: (input, parameters) => calculateAdx(input, parameters),
  calculateIncremental: appendAdx,
  incrementalInputLength: () => 0,
  initializeIncrementalState: initializeAdxState,
};

export const donchianChannelsDefinition: IndicatorDefinition<RateOfChangeParameters> = {
  metadata: { id: "DONCHIAN_CHANNELS", name: "Donchian Channels", version: 1, category: "trend", overlay: true, description: "Rolling highest high, lowest low, and midpoint channel boundaries.", parameters: [{ ...periodParameter(), defaultValue: 20 }], outputs: [{ id: "upper", title: "Upper", kind: "band", bandRole: "upper" }, { id: "middle", title: "Middle", kind: "line" }, { id: "lower", title: "Lower", kind: "band", bandRole: "lower" }] },
  validateParameters: (parameters) => ({ period: readInteger(parameters, "period") }),
  calculate: (input, parameters) => calculateDonchian(input, parameters),
  calculateIncremental: appendDonchian,
  incrementalInputLength: (parameters) => Math.max(0, parameters.period - 1),
  initializeIncrementalState: () => undefined,
};

export const keltnerChannelsDefinition: IndicatorDefinition<KeltnerParameters> = {
  metadata: { id: "KELTNER_CHANNELS", name: "Keltner Channels", version: 1, category: "volatility", overlay: true, description: "EMA close channel expanded by a Wilder ATR using the configured multiplier.", parameters: [{ ...periodParameter(), defaultValue: 20 }, { name: "multiplier", type: "number", required: true, min: 0, defaultValue: 2 }], outputs: [{ id: "upper", title: "Upper", kind: "band", bandRole: "upper" }, { id: "middle", title: "Middle", kind: "line" }, { id: "lower", title: "Lower", kind: "band", bandRole: "lower" }] },
  validateParameters: (parameters) => ({ period: readInteger(parameters, "period"), multiplier: readNonNegative(parameters, "multiplier") }),
  calculate: (input, parameters) => calculateKeltner(input, parameters),
  calculateIncremental: appendKeltner,
  incrementalInputLength: () => 0,
  initializeIncrementalState: initializeKeltnerState,
};

export const advancedIndicatorDefinitions: readonly IndicatorDefinition[] = [rateOfChangeDefinition, cciDefinition, williamsRDefinition, obvDefinition, mfiDefinition, adxDefinition, donchianChannelsDefinition, keltnerChannelsDefinition];

function appendIndicatorPoint(points: readonly IndicatorPoint[], next: IndicatorPoint): readonly IndicatorPoint[] {
  (points as IndicatorPoint[]).push(next);
  return points;
}

function appendRoc(context: IndicatorIncrementalContext<RateOfChangeParameters>): IndicatorResult | undefined {
  const points = context.previousResult.outputs[0]?.points;
  if (points === undefined) return undefined;
  const previous = context.previousInput[0]?.close;
  const value = context.previousInputLength < context.parameters.period || previous === undefined || previous === 0
    ? null
    : (context.candle.close - previous) / previous * 100;
  return output("ROC", parameterRecord(context.parameters), "value", "ROC", "line", appendIndicatorPoint(points, point(context.candle.time, value)));
}

function appendCci(context: IndicatorIncrementalContext<CciParameters>): IndicatorResult | undefined {
  const points = context.previousResult.outputs[0]?.points;
  if (points === undefined) return undefined;
  const period = context.parameters.period;
  const window = [...context.previousInput.slice(-(period - 1)), context.candle];
  let value: number | null = null;
  if (context.previousInputLength >= period - 1 && window.length >= period) {
    const typical = window.slice(-period).map(typicalPrice);
    const latest = typical.at(-1)!;
    const mean = typical.reduce((sum, item) => sum + item, 0) / period;
    const deviation = typical.reduce((sum, item) => sum + Math.abs(item - mean), 0) / period;
    value = deviation === 0 || context.parameters.constant === 0 ? 0 : (latest - mean) / (context.parameters.constant * deviation);
  }
  return output("CCI", parameterRecord(context.parameters), "value", "CCI", "line", appendIndicatorPoint(points, point(context.candle.time, value)));
}

function appendWilliamsR(context: IndicatorIncrementalContext<RateOfChangeParameters>): IndicatorResult | undefined {
  const points = context.previousResult.outputs[0]?.points;
  if (points === undefined) return undefined;
  const period = context.parameters.period;
  const window = [...context.previousInput.slice(-(period - 1)), context.candle].slice(-period);
  let value: number | null = null;
  if (context.previousInputLength >= period - 1 && window.length >= period) {
    let high = Number.NEGATIVE_INFINITY;
    let low = Number.POSITIVE_INFINITY;
    for (const candle of window) { high = Math.max(high, candle.high); low = Math.min(low, candle.low); }
    value = high === low ? 0 : (high - context.candle.close) / (high - low) * -100;
  }
  return output("WILLIAMS_R", parameterRecord(context.parameters), "value", "Williams %R", "line", appendIndicatorPoint(points, point(context.candle.time, value)));
}

function appendObv(context: IndicatorIncrementalContext<Record<string, never>>): IndicatorResult | undefined {
  const points = context.previousResult.outputs[0]?.points;
  if (points === undefined) return undefined;
  const previousCandle = context.previousInput.at(-1);
  const previousValue = points.at(-1)?.value ?? 0;
  const volume = context.candle.volume ?? 0;
  const value = previousCandle === undefined ? 0
    : context.candle.close > previousCandle.close ? previousValue + volume
      : context.candle.close < previousCandle.close ? previousValue - volume
        : previousValue;
  return output("OBV", {}, "value", "OBV", "line", appendIndicatorPoint(points, point(context.candle.time, value)));
}

function appendMfi(context: IndicatorIncrementalContext<RateOfChangeParameters>): IndicatorResult | undefined {
  const points = context.previousResult.outputs[0]?.points;
  if (points === undefined) return undefined;
  const period = context.parameters.period;
  const combined = [...context.previousInput.slice(-period), context.candle];
  let value: number | null = null;
  if (context.previousInputLength >= period - 1 && combined.length >= period) {
    const start = Math.max(0, combined.length - period);
    let positiveFlow = 0;
    let negativeFlow = 0;
    for (let index = start; index < combined.length; index += 1) {
      const current = combined[index]!;
      const previous = combined[index - 1];
      if (previous === undefined) continue;
      const currentTypical = typicalPrice(current);
      const previousTypical = typicalPrice(previous);
      const flow = currentTypical * (current.volume ?? 0);
      if (currentTypical > previousTypical) positiveFlow += flow;
      else if (currentTypical < previousTypical) negativeFlow += flow;
    }
    value = negativeFlow === 0 ? (positiveFlow === 0 ? 50 : 100) : 100 - 100 / (1 + positiveFlow / negativeFlow);
  }
  return output("MFI", parameterRecord(context.parameters), "value", "MFI", "line", appendIndicatorPoint(points, point(context.candle.time, value)));
}

interface AdxState {
  count: number;
  previousHigh: number | null;
  previousLow: number | null;
  previousClose: number | null;
  trSum: number;
  plusSum: number;
  minusSum: number;
  trAverage: number | null;
  plusAverage: number | null;
  minusAverage: number | null;
  dxCount: number;
  dxSum: number;
  adxAverage: number | null;
}

function emptyAdxState(): AdxState {
  return { count: 0, previousHigh: null, previousLow: null, previousClose: null, trSum: 0, plusSum: 0, minusSum: 0, trAverage: null, plusAverage: null, minusAverage: null, dxCount: 0, dxSum: 0, adxAverage: null };
}

function initializeAdxState(input: readonly Candle[], parameters: AdxParameters): AdxState {
  let state = emptyAdxState();
  for (const candle of input) state = advanceAdxState(state, candle, parameters.period).state;
  return state;
}

function appendAdx(context: IndicatorIncrementalContext<AdxParameters>): IndicatorIncrementalUpdate | undefined {
  const adx = context.previousResult.outputs[0]?.points;
  const plus = context.previousResult.outputs[1]?.points;
  const minus = context.previousResult.outputs[2]?.points;
  if (adx === undefined || plus === undefined || minus === undefined || typeof context.previousState !== "object" || context.previousState === null) return undefined;
  const next = advanceAdxState(context.previousState as AdxState, context.candle, context.parameters.period);
  return {
    result: multiOutput("ADX", parameterRecord(context.parameters), [
      { id: "adx", title: "ADX", kind: "line", points: appendIndicatorPoint(adx, point(context.candle.time, next.adx)) },
      { id: "plusDi", title: "+DI", kind: "line", points: appendIndicatorPoint(plus, point(context.candle.time, next.plusDi)) },
      { id: "minusDi", title: "-DI", kind: "line", points: appendIndicatorPoint(minus, point(context.candle.time, next.minusDi)) },
    ]),
    state: next.state,
  };
}

function advanceAdxState(state: AdxState, candle: Candle, period: number): { state: AdxState; adx: number | null; plusDi: number | null; minusDi: number | null } {
  const index = state.count;
  const trueRange = state.previousClose === null
    ? candle.high - candle.low
    : Math.max(candle.high - candle.low, Math.abs(candle.high - state.previousClose), Math.abs(candle.low - state.previousClose));
  const up = state.previousHigh === null ? 0 : candle.high - state.previousHigh;
  const down = state.previousLow === null ? 0 : state.previousLow - candle.low;
  const plusDirectional = up > down && up > 0 ? up : 0;
  const minusDirectional = down > up && down > 0 ? down : 0;
  let trSum = state.trSum;
  let plusSum = state.plusSum;
  let minusSum = state.minusSum;
  let trAverage = state.trAverage;
  let plusAverage = state.plusAverage;
  let minusAverage = state.minusAverage;
  if (index < period - 1) {
    trSum += trueRange;
    plusSum += plusDirectional;
    minusSum += minusDirectional;
  } else if (index === period - 1) {
    trAverage = (trSum + trueRange) / period;
    plusAverage = (plusSum + plusDirectional) / period;
    minusAverage = (minusSum + minusDirectional) / period;
  } else {
    trAverage = trAverage === null ? null : (trAverage * (period - 1) + trueRange) / period;
    plusAverage = plusAverage === null ? null : (plusAverage * (period - 1) + plusDirectional) / period;
    minusAverage = minusAverage === null ? null : (minusAverage * (period - 1) + minusDirectional) / period;
  }
  const plusDi = trAverage === null || trAverage === 0 || plusAverage === null ? null : plusAverage / trAverage * 100;
  const minusDi = trAverage === null || trAverage === 0 || minusAverage === null ? null : minusAverage / trAverage * 100;
  const dx = plusDi === null || minusDi === null ? null : plusDi + minusDi === 0 ? 0 : Math.abs(plusDi - minusDi) / (plusDi + minusDi) * 100;
  let dxCount = state.dxCount;
  let dxSum = state.dxSum;
  let adxAverage = state.adxAverage;
  if (dx !== null) {
    dxCount += 1;
    if (dxCount < period) dxSum += dx;
    else if (dxCount === period) { dxSum += dx; adxAverage = dxSum / period; }
    else if (adxAverage !== null) adxAverage = (adxAverage * (period - 1) + dx) / period;
  }
  return {
    state: { count: index + 1, previousHigh: candle.high, previousLow: candle.low, previousClose: candle.close, trSum, plusSum, minusSum, trAverage, plusAverage, minusAverage, dxCount, dxSum, adxAverage },
    adx: adxAverage,
    plusDi,
    minusDi,
  };
}

function appendDonchian(context: IndicatorIncrementalContext<RateOfChangeParameters>): IndicatorResult | undefined {
  const upper = context.previousResult.outputs[0]?.points;
  const middle = context.previousResult.outputs[1]?.points;
  const lower = context.previousResult.outputs[2]?.points;
  if (upper === undefined || middle === undefined || lower === undefined) return undefined;
  const period = context.parameters.period;
  const window = [...context.previousInput.slice(-(period - 1)), context.candle].slice(-period);
  let high: number | null = null;
  let low: number | null = null;
  let center: number | null = null;
  if (context.previousInputLength >= period - 1 && window.length >= period) {
    high = Number.NEGATIVE_INFINITY;
    low = Number.POSITIVE_INFINITY;
    for (const candle of window) { high = Math.max(high, candle.high); low = Math.min(low, candle.low); }
    center = (high + low) / 2;
  }
  return multiOutput("DONCHIAN_CHANNELS", parameterRecord(context.parameters), [
    { id: "upper", title: "Upper", kind: "band", bandRole: "upper", points: appendIndicatorPoint(upper, point(context.candle.time, high)) },
    { id: "middle", title: "Middle", kind: "line", points: appendIndicatorPoint(middle, point(context.candle.time, center)) },
    { id: "lower", title: "Lower", kind: "band", bandRole: "lower", points: appendIndicatorPoint(lower, point(context.candle.time, low)) },
  ]);
}

interface KeltnerState {
  count: number;
  previousClose: number | null;
  emaSum: number;
  ema: number | null;
  atrSum: number;
  atr: number | null;
}

function initializeKeltnerState(input: readonly Candle[], parameters: KeltnerParameters): KeltnerState {
  let state: KeltnerState = { count: 0, previousClose: null, emaSum: 0, ema: null, atrSum: 0, atr: null };
  for (const candle of input) state = advanceKeltnerState(state, candle, parameters.period);
  return state;
}

function appendKeltner(context: IndicatorIncrementalContext<KeltnerParameters>): IndicatorIncrementalUpdate | undefined {
  const upper = context.previousResult.outputs[0]?.points;
  const middle = context.previousResult.outputs[1]?.points;
  const lower = context.previousResult.outputs[2]?.points;
  if (upper === undefined || middle === undefined || lower === undefined || typeof context.previousState !== "object" || context.previousState === null) return undefined;
  const state = advanceKeltnerState(context.previousState as KeltnerState, context.candle, context.parameters.period);
  const upperValue = state.ema === null || state.atr === null ? null : state.ema + context.parameters.multiplier * state.atr;
  const lowerValue = state.ema === null || state.atr === null ? null : state.ema - context.parameters.multiplier * state.atr;
  return {
    result: multiOutput("KELTNER_CHANNELS", parameterRecord(context.parameters), [
      { id: "upper", title: "Upper", kind: "band", bandRole: "upper", points: appendIndicatorPoint(upper, point(context.candle.time, upperValue)) },
      { id: "middle", title: "Middle", kind: "line", points: appendIndicatorPoint(middle, point(context.candle.time, state.ema)) },
      { id: "lower", title: "Lower", kind: "band", bandRole: "lower", points: appendIndicatorPoint(lower, point(context.candle.time, lowerValue)) },
    ]),
    state,
  };
}

function advanceKeltnerState(state: KeltnerState, candle: Candle, period: number): KeltnerState {
  const index = state.count;
  const trueRange = state.previousClose === null
    ? candle.high - candle.low
    : Math.max(candle.high - candle.low, Math.abs(candle.high - state.previousClose), Math.abs(candle.low - state.previousClose));
  let emaSum = state.emaSum;
  let ema = state.ema;
  let atrSum = state.atrSum;
  let atr = state.atr;
  if (index < period - 1) {
    emaSum += candle.close;
    atrSum += trueRange;
  } else if (index === period - 1) {
    ema = (emaSum + candle.close) / period;
    atr = (atrSum + trueRange) / period;
  } else {
    ema = ema === null ? null : (candle.close - ema) * (2 / (period + 1)) + ema;
    atr = atr === null ? null : (atr * (period - 1) + trueRange) / period;
  }
  return { count: index + 1, previousClose: candle.close, emaSum, ema, atrSum, atr };
}

function typicalPrice(candle: Candle): number {
  return (candle.high + candle.low + candle.close) / 3;
}

function calculateCci(input: readonly Candle[], parameters: CciParameters): (number | null)[] {
  const typical = input.map((candle) => (candle.high + candle.low + candle.close) / 3);
  return typical.map((value, index) => {
    if (index < parameters.period - 1) return null;
    const window = typical.slice(index - parameters.period + 1, index + 1);
    const mean = window.reduce((sum, item) => sum + item, 0) / parameters.period;
    const deviation = window.reduce((sum, item) => sum + Math.abs(item - mean), 0) / parameters.period;
    return deviation === 0 || parameters.constant === 0 ? 0 : (value - mean) / (parameters.constant * deviation);
  });
}

function calculateObv(input: readonly Candle[]): ReturnType<typeof point>[] {
  let total = 0;
  return input.map((candle, index) => {
    const previous = input[index - 1];
    if (previous !== undefined) {
      const volume = candle.volume ?? 0;
      if (candle.close > previous.close) total += volume;
      else if (candle.close < previous.close) total -= volume;
    }
    return point(candle.time, total);
  });
}

function calculateMfi(input: readonly Candle[], period: number): (number | null)[] {
  const typical = input.map((candle) => (candle.high + candle.low + candle.close) / 3);
  const positive = input.map((candle, index) => index === 0 || typical[index]! <= typical[index - 1]! ? 0 : typical[index]! * (candle.volume ?? 0));
  const negative = input.map((candle, index) => index === 0 || typical[index]! >= typical[index - 1]! ? 0 : typical[index]! * (candle.volume ?? 0));
  return input.map((_candle, index) => {
    if (index < period - 1) return null;
    const start = index - period + 1;
    const positiveFlow = positive.slice(start, index + 1).reduce((sum, value) => sum + value, 0);
    const negativeFlow = negative.slice(start, index + 1).reduce((sum, value) => sum + value, 0);
    if (negativeFlow === 0) return positiveFlow === 0 ? 50 : 100;
    return 100 - 100 / (1 + positiveFlow / negativeFlow);
  });
}

function calculateAdx(input: readonly Candle[], parameters: AdxParameters): IndicatorResult {
  const trueRanges = trueRangeValues(input);
  const plusDirectional = input.map((candle, index) => {
    const previous = input[index - 1]; if (previous === undefined) return 0;
    const up = candle.high - previous.high; const down = previous.low - candle.low;
    return up > down && up > 0 ? up : 0;
  });
  const minusDirectional = input.map((candle, index) => {
    const previous = input[index - 1]; if (previous === undefined) return 0;
    const up = candle.high - previous.high; const down = previous.low - candle.low;
    return down > up && down > 0 ? down : 0;
  });
  const tr = wilderValues(trueRanges, parameters.period);
  const plus = wilderValues(plusDirectional, parameters.period);
  const minus = wilderValues(minusDirectional, parameters.period);
  const plusDi = input.map((_candle, index) => { const range = tr[index]; return range === null || range === undefined || range === 0 || plus[index] === null || plus[index] === undefined ? null : plus[index]! / range * 100; });
  const minusDi = input.map((_candle, index) => { const range = tr[index]; return range === null || range === undefined || range === 0 || minus[index] === null || minus[index] === undefined ? null : minus[index]! / range * 100; });
  const dx = input.map((_candle, index) => { const positive = plusDi[index]; const negative = minusDi[index]; if (positive === null || positive === undefined || negative === null || negative === undefined) return null; const total = positive + negative; return total === 0 ? 0 : Math.abs(positive - negative) / total * 100; });
  return multiOutput("ADX", parameterRecord(parameters), [
    { id: "adx", title: "ADX", kind: "line", points: withTimes(input, wilderNullable(dx, parameters.period)) },
    { id: "plusDi", title: "+DI", kind: "line", points: withTimes(input, plusDi) },
    { id: "minusDi", title: "-DI", kind: "line", points: withTimes(input, minusDi) },
  ]);
}

function calculateDonchian(input: readonly Candle[], parameters: RateOfChangeParameters): IndicatorResult {
  const { highs: upper, lows: lower } = rollingCandleExtrema(input, parameters.period);
  const middle = upper.map((high, index) => high == null || lower[index] == null ? null : (high + lower[index]!) / 2);
  return multiOutput("DONCHIAN_CHANNELS", parameterRecord(parameters), [
    { id: "upper", title: "Upper", kind: "band", bandRole: "upper", points: withTimes(input, upper) },
    { id: "middle", title: "Middle", kind: "line", points: withTimes(input, middle) },
    { id: "lower", title: "Lower", kind: "band", bandRole: "lower", points: withTimes(input, lower) },
  ]);
}

function calculateKeltner(input: readonly Candle[], parameters: KeltnerParameters): IndicatorResult {
  const middle = emaValues(input.map((candle) => candle.close), parameters.period); const atr = wilderValues(trueRangeValues(input), parameters.period);
  const upper = middle.map((value, index) => value === null || atr[index] === null ? null : value + parameters.multiplier * (atr[index] ?? 0));
  const lower = middle.map((value, index) => value === null || atr[index] === null ? null : value - parameters.multiplier * (atr[index] ?? 0));
  return multiOutput("KELTNER_CHANNELS", parameterRecord(parameters), [
    { id: "upper", title: "Upper", kind: "band", bandRole: "upper", points: withTimes(input, upper) },
    { id: "middle", title: "Middle", kind: "line", points: withTimes(input, middle) },
    { id: "lower", title: "Lower", kind: "band", bandRole: "lower", points: withTimes(input, lower) },
  ]);
}

function wilderNullable(values: readonly (number | null)[], period: number): (number | null)[] {
  const result = values.map(() => null as number | null); let count = 0; let sum = 0; let previous: number | null = null;
  values.forEach((value, index) => {
    if (value === null) return; count += 1;
    if (count < period) { sum += value; return; }
    if (count === period) { sum += value; previous = sum / period; } else if (previous !== null) previous = (previous * (period - 1) + value) / period;
    result[index] = previous;
  });
  return result;
}

function readInteger(parameters: unknown, name: string): number {
  if (!isRecord(parameters) || !Number.isInteger(parameters[name]) || (parameters[name] as number) < 1) throw new IndicatorValidationError(`${name} must be a positive integer`);
  return parameters[name] as number;
}

function readNonNegative(parameters: unknown, name: string): number {
  if (!isRecord(parameters) || typeof parameters[name] !== "number" || !Number.isFinite(parameters[name]) || (parameters[name] as number) < 0) throw new IndicatorValidationError(`${name} must be a finite non-negative number`);
  return parameters[name] as number;
}

function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === "object" && value !== null; }
