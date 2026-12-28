import type { Candle } from "../types.js";
import { multiOutput, output, parameterRecord, point, withTimes } from "./math.js";
import {
  IndicatorValidationError,
  type IndicatorDefinition,
  type IndicatorIncrementalContext,
  type IndicatorIncrementalUpdate,
  type IndicatorPoint,
  type IndicatorResult,
  type IndicatorValue,
} from "./types.js";

export interface WindowParameters extends Record<string, unknown> { period: number; }
export interface SupertrendParameters extends Record<string, unknown> { period: number; multiplier: number; }
export interface StochasticRsiParameters extends Record<string, unknown> {
  rsiPeriod: number;
  stochPeriod: number;
  kSmoothing: number;
  dPeriod: number;
}
export interface BollingerWidthParameters extends Record<string, unknown> { period: number; standardDeviations: number; }

type AverageState = { count: number; seed: number; value: number | null };
type TripleAverageState = { first: AverageState; second: AverageState; third: AverageState; previousThird: number | null };
type SupertrendState = {
  count: number;
  previousClose: number | null;
  trSeed: number;
  atr: number | null;
  upper: number | null;
  lower: number | null;
  direction: 1 | -1;
};
type StochasticRsiState = {
  count: number;
  previousClose: number | null;
  changes: number;
  gainSeed: number;
  lossSeed: number;
  averageGain: number | null;
  averageLoss: number | null;
  rsiSamples: number;
  rsiMaximum: Array<{ index: number; value: number }>;
  rsiMaximumHead: number;
  rsiMinimum: Array<{ index: number; value: number }>;
  rsiMinimumHead: number;
  rawWindow: number[];
  rawCount: number;
  rawCursor: number;
  rawSum: number;
  dWindow: number[];
  dCount: number;
  dCursor: number;
  dSum: number;
};

const integer = (name: string, defaultValue: number) => ({ name, type: "integer" as const, required: true, min: 1, max: 100_000, defaultValue });
const numberParam = (name: string, defaultValue: number, min: number) => ({ name, type: "number" as const, required: true, min, max: 1_000_000, defaultValue });

export const wmaDefinition: IndicatorDefinition<WindowParameters> = {
  metadata: { id: "WMA", name: "Weighted Moving Average", version: 1, category: "trend", overlay: true, description: "Linearly weighted closing-price average; the newest close receives the greatest weight.", parameters: [integer("period", 20)], outputs: [{ id: "value", title: "WMA", kind: "line" }] },
  validateParameters: (parameters) => ({ period: readInteger(parameters, "period", 20) }),
  calculate: (input, parameters) => output("WMA", parameterRecord(parameters), "value", "WMA", "line", withTimes(input, weightedValues(input.map((candle) => candle.close), parameters.period))),
  calculateIncremental: appendWindow("WMA", "WMA", (window, index, period) => weightedWindow(window, index, period)),
  incrementalInputLength: (parameters) => parameters.period - 1,
  initializeIncrementalState: () => undefined,
};

export const rmaDefinition: IndicatorDefinition<WindowParameters> = {
  metadata: { id: "RMA", name: "Wilder's Moving Average", version: 1, category: "trend", overlay: true, description: "Closing-price average seeded by the first-period arithmetic mean, then smoothed with Wilder's 1/period recurrence.", parameters: [integer("period", 14)], outputs: [{ id: "value", title: "RMA", kind: "line" }] },
  validateParameters: (parameters) => ({ period: readInteger(parameters, "period", 14) }),
  calculate: (input, parameters) => calculateRecursiveAverage("RMA", input, parameters, "rma"),
  calculateIncremental: appendRecursiveAverage("RMA", "RMA", "rma"),
  incrementalInputLength: () => 0,
  initializeIncrementalState: (input, parameters) => initializeAverage(input, parameters.period, "rma"),
};

export const demaDefinition: IndicatorDefinition<WindowParameters> = {
  metadata: { id: "DEMA", name: "Double Exponential Moving Average", version: 1, category: "trend", overlay: true, description: "Two-stage EMA lag reduction: 2 × EMA(close) − EMA(EMA(close)); each stage uses a simple-mean seed.", parameters: [integer("period", 20)], outputs: [{ id: "value", title: "DEMA", kind: "line" }] },
  validateParameters: (parameters) => ({ period: readInteger(parameters, "period", 20) }),
  calculate: (input, parameters) => calculateTripleAverage("DEMA", input, parameters, 2),
  calculateIncremental: appendTripleAverage("DEMA", 2),
  incrementalInputLength: () => 0,
  initializeIncrementalState: (input, parameters) => initializeTripleAverage(input, parameters.period),
};

export const temaDefinition: IndicatorDefinition<WindowParameters> = {
  metadata: { id: "TEMA", name: "Triple Exponential Moving Average", version: 1, category: "trend", overlay: true, description: "Three-stage EMA lag reduction: 3 × EMA1 − 3 × EMA2 + EMA3, with each stage seeded by its first-period arithmetic mean.", parameters: [integer("period", 20)], outputs: [{ id: "value", title: "TEMA", kind: "line" }] },
  validateParameters: (parameters) => ({ period: readInteger(parameters, "period", 20) }),
  calculate: (input, parameters) => calculateTripleAverage("TEMA", input, parameters, 3),
  calculateIncremental: appendTripleAverage("TEMA", 3),
  incrementalInputLength: () => 0,
  initializeIncrementalState: (input, parameters) => initializeTripleAverage(input, parameters.period),
};

export const hmaDefinition: IndicatorDefinition<WindowParameters> = {
  metadata: { id: "HMA", name: "Hull Moving Average", version: 1, category: "trend", overlay: true, description: "WMA of 2 × WMA(close, floor(period/2)) − WMA(close, period), using floor(sqrt(period)) for the final WMA.", parameters: [integer("period", 20)], outputs: [{ id: "value", title: "HMA", kind: "line" }] },
  validateParameters: (parameters) => ({ period: readInteger(parameters, "period", 20) }),
  calculate: (input, parameters) => output("HMA", parameterRecord(parameters), "value", "HMA", "line", withTimes(input, calculateHull(input, parameters.period))),
  calculateIncremental: (context) => {
    const points = context.previousResult.outputs[0]?.points;
    if (points === undefined) return undefined;
    const value = hullValue([...context.previousInput, context.candle], context.parameters.period);
    return output("HMA", parameterRecord(context.parameters), "value", "HMA", "line", appendPoint(points, point(context.candle.time, value)));
  },
  incrementalInputLength: (parameters) => parameters.period + Math.floor(Math.sqrt(parameters.period)) - 2,
  initializeIncrementalState: () => undefined,
};

export const supertrendDefinition: IndicatorDefinition<SupertrendParameters> = {
  metadata: { id: "SUPERTREND", name: "Supertrend", version: 1, category: "trend", overlay: true, description: "ATR-based trend line. ATR uses true range (first bar high−low), an arithmetic-mean seed, then Wilder smoothing; initial direction follows close versus the first midpoint.", parameters: [integer("period", 10), numberParam("multiplier", 3, 0)], outputs: [{ id: "value", title: "Supertrend", kind: "line" }] },
  validateParameters: (parameters) => ({ period: readInteger(parameters, "period", 10), multiplier: readNumber(parameters, "multiplier", 3, 0) }),
  calculate: (input, parameters) => calculateSupertrend(input, parameters),
  calculateIncremental: appendSupertrend,
  incrementalInputLength: () => 0,
  initializeIncrementalState: (input, parameters) => initializeSupertrend(input, parameters),
};

export const aroonDefinition: IndicatorDefinition<WindowParameters> = {
  metadata: { id: "AROON", name: "Aroon", version: 1, category: "momentum", overlay: false, description: "Aroon Up and Down use the most recent high and low in a period+1 candle window; ties select the newest occurrence.", parameters: [integer("period", 25)], outputs: [{ id: "up", title: "Aroon Up", kind: "line" }, { id: "down", title: "Aroon Down", kind: "line" }] },
  validateParameters: (parameters) => ({ period: readInteger(parameters, "period", 25) }),
  calculate: (input, parameters) => calculateAroon(input, parameters),
  calculateIncremental: appendAroon,
  incrementalInputLength: (parameters) => parameters.period,
  initializeIncrementalState: () => undefined,
};

export const stochasticRsiDefinition: IndicatorDefinition<StochasticRsiParameters> = {
  metadata: { id: "STOCH_RSI", name: "Stochastic RSI", version: 1, category: "oscillator", overlay: false, description: "Stochastic position of Wilder RSI in its rolling range, then SMA-smoothed %K and %D. Flat RSI windows return a neutral 50.", parameters: [integer("rsiPeriod", 14), integer("stochPeriod", 14), integer("kSmoothing", 3), integer("dPeriod", 3)], outputs: [{ id: "k", title: "%K", kind: "line" }, { id: "d", title: "%D", kind: "line" }] },
  validateParameters: (parameters) => ({ rsiPeriod: readInteger(parameters, "rsiPeriod", 14), stochPeriod: readInteger(parameters, "stochPeriod", 14), kSmoothing: readInteger(parameters, "kSmoothing", 3), dPeriod: readInteger(parameters, "dPeriod", 3) }),
  calculate: (input, parameters) => calculateStochasticRsi(input, parameters),
  calculateIncremental: appendStochasticRsi,
  incrementalInputLength: () => 0,
  initializeIncrementalState: (input, parameters) => initializeStochasticRsi(input, parameters),
};

export const cmoDefinition: IndicatorDefinition<WindowParameters> = {
  metadata: { id: "CMO", name: "Chande Momentum Oscillator", version: 1, category: "momentum", overlay: false, description: "100 × (sum of gains − sum of losses) / (sum of gains + sum of losses) over period close-to-close changes; a zero denominator returns 0.", parameters: [integer("period", 14)], outputs: [{ id: "value", title: "CMO", kind: "line" }] },
  validateParameters: (parameters) => ({ period: readInteger(parameters, "period", 14) }),
  calculate: (input, parameters) => output("CMO", parameterRecord(parameters), "value", "CMO", "line", withTimes(input, calculateCmo(input, parameters.period))),
  calculateIncremental: appendCmo,
  incrementalInputLength: (parameters) => parameters.period,
  initializeIncrementalState: () => undefined,
};

export const trixDefinition: IndicatorDefinition<WindowParameters> = {
  metadata: { id: "TRIX", name: "TRIX", version: 1, category: "momentum", overlay: false, description: "One-period percentage change of a triple EMA. Each EMA stage is seeded by the first period valid values from the previous stage; zero prior triple EMA yields null.", parameters: [integer("period", 15)], outputs: [{ id: "value", title: "TRIX (%)", kind: "line" }] },
  validateParameters: (parameters) => ({ period: readInteger(parameters, "period", 15) }),
  calculate: (input, parameters) => calculateTrix(input, parameters),
  calculateIncremental: appendTrix,
  incrementalInputLength: () => 0,
  initializeIncrementalState: (input, parameters) => initializeTripleAverage(input, parameters.period),
};

export const chaikinMoneyFlowDefinition: IndicatorDefinition<WindowParameters> = {
  metadata: { id: "CMF", name: "Chaikin Money Flow", version: 1, category: "volume", overlay: false, description: "Period money-flow volume divided by period volume. Any missing volume in the window or a zero total volume produces null; a flat high-low range contributes zero flow multiplier.", parameters: [integer("period", 20)], outputs: [{ id: "value", title: "CMF", kind: "line" }] },
  validateParameters: (parameters) => ({ period: readInteger(parameters, "period", 20) }),
  calculate: (input, parameters) => output("CMF", parameterRecord(parameters), "value", "CMF", "line", withTimes(input, calculateCmf(input, parameters.period))),
  calculateIncremental: appendCmf,
  incrementalInputLength: (parameters) => parameters.period - 1,
  initializeIncrementalState: () => undefined,
};

export const bollingerBandWidthDefinition: IndicatorDefinition<BollingerWidthParameters> = {
  metadata: { id: "BOLLINGER_BAND_WIDTH", name: "Bollinger Band Width", version: 1, category: "volatility", overlay: false, description: "100 × (upper band − lower band) / middle band, with population standard deviation and the same period/standard-deviation inputs as Bollinger Bands; zero middle returns null.", parameters: [integer("period", 20), numberParam("standardDeviations", 2, 0)], outputs: [{ id: "value", title: "Band Width (%)", kind: "line" }] },
  validateParameters: (parameters) => ({ period: readInteger(parameters, "period", 20), standardDeviations: readNumber(parameters, "standardDeviations", 2, 0) }),
  calculate: (input, parameters) => output("BOLLINGER_BAND_WIDTH", parameterRecord(parameters), "value", "Band Width (%)", "line", withTimes(input, calculateBollingerWidths(input.map((candle) => candle.close), parameters.period, parameters.standardDeviations))),
  calculateIncremental: (context) => {
    const points = context.previousResult.outputs[0]?.points;
    if (points === undefined) return undefined;
    const value = bollingerWidth([...context.previousInput, context.candle], context.previousInput.length, context.parameters);
    return output("BOLLINGER_BAND_WIDTH", parameterRecord(context.parameters), "value", "Band Width (%)", "line", appendPoint(points, point(context.candle.time, value)));
  },
  incrementalInputLength: (parameters) => parameters.period - 1,
  initializeIncrementalState: () => undefined,
};

export const extendedIndicatorDefinitions: readonly IndicatorDefinition[] = [
  wmaDefinition, rmaDefinition, demaDefinition, temaDefinition, hmaDefinition,
  supertrendDefinition, aroonDefinition, stochasticRsiDefinition, cmoDefinition,
  trixDefinition, chaikinMoneyFlowDefinition, bollingerBandWidthDefinition,
];

function calculateRecursiveAverage(id: "RMA", input: readonly Candle[], parameters: WindowParameters, mode: "rma"): IndicatorResult {
  let state = emptyAverage();
  const values = input.map((candle) => {
    const next = advanceAverage(state, candle.close, parameters.period, mode);
    state = next.state;
    return next.value;
  });
  return output(id, parameterRecord(parameters), "value", id, "line", withTimes(input, values));
}

function appendRecursiveAverage(id: "RMA", title: string, mode: "rma") {
  return (context: IndicatorIncrementalContext<WindowParameters>): IndicatorIncrementalUpdate | undefined => {
    const points = context.previousResult.outputs[0]?.points;
    if (points === undefined || !isAverageState(context.previousState)) return undefined;
    const next = advanceAverage(context.previousState, context.candle.close, context.parameters.period, mode);
    return { result: output(id, parameterRecord(context.parameters), "value", title, "line", appendPoint(points, point(context.candle.time, next.value))), state: next.state };
  };
}

function initializeAverage(input: readonly Candle[], period: number, mode: "rma"): AverageState {
  let state = emptyAverage();
  for (const candle of input) state = advanceAverage(state, candle.close, period, mode).state;
  return state;
}

function emptyAverage(): AverageState { return { count: 0, seed: 0, value: null }; }
function isAverageState(value: unknown): value is AverageState { return typeof value === "object" && value !== null && "count" in value && "seed" in value && "value" in value; }

function advanceAverage(state: AverageState, sample: number, period: number, mode: "rma" | "ema"): { state: AverageState; value: number | null } {
  if (state.count < period) {
    const count = state.count + 1;
    const seed = state.count === 0 ? sample : state.seed + (sample - state.seed) / count;
    const value = count === period ? finite(seed) : null;
    return { state: { count, seed, value }, value };
  }
  if (state.value === null) return { state: { ...state, count: state.count + 1 }, value: null };
  const alpha = mode === "rma" ? 1 / period : 2 / (period + 1);
  const value = finite(state.value + (sample - state.value) * alpha);
  return { state: { count: state.count + 1, seed: state.seed, value }, value };
}

function calculateTripleAverage(id: "DEMA" | "TEMA", input: readonly Candle[], parameters: WindowParameters, stages: 2 | 3): IndicatorResult {
  let rolling = emptyTriple();
  const values = input.map((candle) => {
    const next = advanceTriple(rolling, candle.close, parameters.period);
    rolling = next.state;
    return tripleValue(next, stages);
  });
  return output(id, parameterRecord(parameters), "value", id, "line", withTimes(input, values));
}

function appendTripleAverage(id: "DEMA" | "TEMA", stages: 2 | 3) {
  return (context: IndicatorIncrementalContext<WindowParameters>): IndicatorIncrementalUpdate | undefined => {
    const points = context.previousResult.outputs[0]?.points;
    if (points === undefined || !isTripleState(context.previousState)) return undefined;
    const next = advanceTriple(context.previousState, context.candle.close, context.parameters.period);
    return { result: output(id, parameterRecord(context.parameters), "value", id, "line", appendPoint(points, point(context.candle.time, tripleValue(next, stages)))), state: next.state };
  };
}

function emptyTriple(): TripleAverageState { return { first: emptyAverage(), second: emptyAverage(), third: emptyAverage(), previousThird: null }; }
function isTripleState(value: unknown): value is TripleAverageState { return typeof value === "object" && value !== null && "first" in value && "second" in value && "third" in value && "previousThird" in value; }
function initializeTripleAverage(input: readonly Candle[], period: number): TripleAverageState {
  let state = emptyTriple();
  for (const candle of input) state = advanceTriple(state, candle.close, period).state;
  return state;
}
function advanceTriple(state: TripleAverageState, close: number, period: number): { state: TripleAverageState; first: number | null; second: number | null; third: number | null; previousThird: number | null } {
  const first = advanceAverage(state.first, close, period, "ema");
  const second = first.value === null ? { state: state.second, value: null } : advanceAverage(state.second, first.value, period, "ema");
  const third = second.value === null ? { state: state.third, value: null } : advanceAverage(state.third, second.value, period, "ema");
  return { state: { first: first.state, second: second.state, third: third.state, previousThird: state.third.value }, first: first.value, second: second.value, third: third.value, previousThird: state.third.value };
}
function tripleValue(value: ReturnType<typeof advanceTriple>, stages: 2 | 3): number | null {
  if (value.first === null || value.second === null) return null;
  return stages === 2 ? finite(2 * value.first - value.second) : value.third === null ? null : finite(3 * value.first - 3 * value.second + value.third);
}

function calculateTrix(input: readonly Candle[], parameters: WindowParameters): IndicatorResult {
  let state = emptyTriple();
  const values = input.map((candle) => {
    const next = advanceTriple(state, candle.close, parameters.period);
    state = next.state;
    return next.third === null || next.previousThird === null || next.previousThird === 0 ? null : finite((next.third - next.previousThird) / next.previousThird * 100);
  });
  return output("TRIX", parameterRecord(parameters), "value", "TRIX (%)", "line", withTimes(input, values));
}
function appendTrix(context: IndicatorIncrementalContext<WindowParameters>): IndicatorIncrementalUpdate | undefined {
  const points = context.previousResult.outputs[0]?.points;
  if (points === undefined || !isTripleState(context.previousState)) return undefined;
  const next = advanceTriple(context.previousState, context.candle.close, context.parameters.period);
  const value = next.third === null || next.previousThird === null || next.previousThird === 0 ? null : finite((next.third - next.previousThird) / next.previousThird * 100);
  return { result: output("TRIX", parameterRecord(context.parameters), "value", "TRIX (%)", "line", appendPoint(points, point(context.candle.time, value))), state: next.state };
}

function weightedWindow(input: readonly Candle[], index: number, period: number): IndicatorValue {
  if (index < period - 1) return null;
  const start = index - period + 1;
  let value = 0;
  for (let offset = 0; offset < period; offset += 1) value += input[start + offset]!.close * ((offset + 1) / (period * (period + 1) / 2));
  return finite(value);
}
function weightedValues(values: readonly number[], period: number): IndicatorValue[] {
  const result: IndicatorValue[] = [];
  let mean = 0;
  let weighted = 0;
  for (let index = 0; index < values.length; index += 1) {
    const sample = values[index]!;
    if (index < period) {
      mean += (sample - mean) / (index + 1);
      weighted += sample * ((index + 1) / (period * (period + 1) / 2));
      result.push(index === period - 1 ? finite(weighted) : null);
      continue;
    }
    const oldest = values[index - period]!;
    const nextMean = mean + (sample - oldest) / period;
    weighted += (sample - mean) * (2 / (period + 1));
    mean = nextMean;
    result.push(finite(weighted));
  }
  return result;
}
function hullValue(input: readonly Candle[], period: number): IndicatorValue {
  const half = Math.max(1, Math.floor(period / 2));
  const root = Math.max(1, Math.floor(Math.sqrt(period)));
  const closes = input.map((candle) => candle.close);
  const fast = weightedValues(closes, half);
  const slow = weightedValues(closes, period);
  const differences: IndicatorValue[] = [];
  for (let index = period - 1; index < input.length; index += 1) {
    const fastValue = fast[index];
    const slowValue = slow[index];
    differences.push(fastValue === null || slowValue === null || fastValue === undefined || slowValue === undefined
      ? null
      : finite(2 * fastValue - slowValue));
  }
  return weightedNullableValues(differences, root).at(-1) ?? null;
}
function calculateHull(input: readonly Candle[], period: number): IndicatorValue[] {
  const half = Math.max(1, Math.floor(period / 2));
  const root = Math.max(1, Math.floor(Math.sqrt(period)));
  const fast = weightedValues(input.map((candle) => candle.close), half);
  const slow = weightedValues(input.map((candle) => candle.close), period);
  const start = period - 1;
  const differences: IndicatorValue[] = [];
  for (let index = start; index < input.length; index += 1) {
    const fastValue = fast[index];
    const slowValue = slow[index];
    differences.push(fastValue === null || slowValue === null || fastValue === undefined || slowValue === undefined
      ? null
      : finite(2 * fastValue - slowValue));
  }
  return [...new Array<IndicatorValue>(start).fill(null), ...weightedNullableValues(differences, root)];
}

/** WMA for derived values, preserving a null whenever its complete window is invalid. */
function weightedNullableValues(values: readonly IndicatorValue[], period: number): IndicatorValue[] {
  const result: IndicatorValue[] = new Array(values.length).fill(null);
  let missing = 0;
  let mean: number | null = null;
  let weighted: number | null = null;
  const weightFactor = 2 / (period + 1);
  for (let index = 0; index < values.length; index += 1) {
    if (values[index] === null) missing += 1;
    if (index >= period && values[index - period] === null) missing -= 1;
    if (index < period - 1 || missing > 0) {
      mean = null;
      weighted = null;
      continue;
    }

    const sample = values[index]!;
    if (sample === null) continue;
    if (mean === null || weighted === null) {
      let nextMean = 0;
      let nextWeighted = 0;
      const start = index - period + 1;
      const divisor = period * (period + 1) / 2;
      for (let offset = 0; offset < period; offset += 1) {
        const value = values[start + offset];
        if (value === null || value === undefined) { nextMean = Number.NaN; break; }
        nextMean += value / period;
        nextWeighted += value * ((offset + 1) / divisor);
      }
      mean = finite(nextMean);
      weighted = finite(nextWeighted);
    } else {
      const expired = values[index - period];
      if (expired === null || expired === undefined) {
        mean = null;
        weighted = null;
        continue;
      }
      const previousMean = mean;
      mean = finite(mean + sample / period - expired / period);
      weighted = finite(weighted + sample * weightFactor - previousMean * weightFactor);
    }
    result[index] = weighted;
  }
  return result;
}

function calculateAroon(input: readonly Candle[], parameters: WindowParameters): IndicatorResult {
  const up: IndicatorPoint[] = [];
  const down: IndicatorPoint[] = [];
  const highQueue = new Int32Array(input.length);
  const lowQueue = new Int32Array(input.length);
  let highHead = 0; let highTail = 0; let lowHead = 0; let lowTail = 0;
  input.forEach((candle, index) => {
    const first = index - parameters.period;
    while (highHead < highTail && highQueue[highHead]! < first) highHead += 1;
    while (lowHead < lowTail && lowQueue[lowHead]! < first) lowHead += 1;
    while (highHead < highTail && input[highQueue[highTail - 1]!]!.high <= candle.high) highTail -= 1;
    while (lowHead < lowTail && input[lowQueue[lowTail - 1]!]!.low >= candle.low) lowTail -= 1;
    highQueue[highTail++] = index;
    lowQueue[lowTail++] = index;
    if (index < parameters.period) {
      up.push(point(candle.time, null)); down.push(point(candle.time, null));
    } else {
      const highAge = index - highQueue[highHead]!;
      const lowAge = index - lowQueue[lowHead]!;
      up.push(point(candle.time, (parameters.period - highAge) / parameters.period * 100));
      down.push(point(candle.time, (parameters.period - lowAge) / parameters.period * 100));
    }
  });
  return multiOutput("AROON", parameterRecord(parameters), [
    { id: "up", title: "Aroon Up", kind: "line", points: up },
    { id: "down", title: "Aroon Down", kind: "line", points: down },
  ]);
}
function aroonAt(input: readonly Candle[], index: number, period: number): [IndicatorValue, IndicatorValue] {
  if (index < period) return [null, null];
  let highAge = 0; let lowAge = 0;
  for (let age = 1; age <= period; age += 1) {
    if (input[index - age]!.high > input[index - highAge]!.high) highAge = age;
    if (input[index - age]!.low < input[index - lowAge]!.low) lowAge = age;
  }
  return [(period - highAge) / period * 100, (period - lowAge) / period * 100];
}
function appendAroon(context: IndicatorIncrementalContext<WindowParameters>): IndicatorResult | undefined {
  const up = context.previousResult.outputs[0]?.points; const down = context.previousResult.outputs[1]?.points;
  if (up === undefined || down === undefined) return undefined;
  const combined = [...context.previousInput, context.candle];
  const [upValue, downValue] = aroonAt(combined, combined.length - 1, context.parameters.period);
  return multiOutput("AROON", parameterRecord(context.parameters), [
    { id: "up", title: "Aroon Up", kind: "line", points: appendPoint(up, point(context.candle.time, upValue)) },
    { id: "down", title: "Aroon Down", kind: "line", points: appendPoint(down, point(context.candle.time, downValue)) },
  ]);
}

function cmoValue(input: readonly Candle[], index: number, period: number): IndicatorValue {
  if (index < period) return null;
  let gains = 0; let losses = 0;
  for (let cursor = index - period + 1; cursor <= index; cursor += 1) {
    const change = input[cursor]!.close - input[cursor - 1]!.close;
    if (change > 0) gains += change; else losses -= change;
  }
  const total = gains + losses;
  return total === 0 ? 0 : finite((gains - losses) / total * 100);
}
function calculateCmo(input: readonly Candle[], period: number): IndicatorValue[] {
  const values: IndicatorValue[] = new Array(input.length).fill(null);
  let gains = 0; let losses = 0;
  for (let index = 1; index < input.length; index += 1) {
    const change = input[index]!.close - input[index - 1]!.close;
    if (change > 0) gains += change; else losses -= change;
    if (index > period) {
      const expired = input[index - period]!.close - input[index - period - 1]!.close;
      if (expired > 0) gains -= expired; else losses += expired;
    }
    if (index >= period) {
      const total = gains + losses;
      values[index] = !Number.isFinite(total) ? null : total === 0 ? 0 : finite((gains - losses) / total * 100);
    }
    if (!Number.isFinite(gains) || !Number.isFinite(losses)) {
      const start = Math.max(1, index - period + 1);
      gains = 0; losses = 0;
      for (let cursor = start; cursor <= index; cursor += 1) {
        const activeChange = input[cursor]!.close - input[cursor - 1]!.close;
        if (activeChange > 0) gains += activeChange; else losses -= activeChange;
      }
    }
  }
  return values;
}
function appendCmo(context: IndicatorIncrementalContext<WindowParameters>): IndicatorResult | undefined {
  const points = context.previousResult.outputs[0]?.points;
  if (points === undefined) return undefined;
  const combined = [...context.previousInput, context.candle];
  return output("CMO", parameterRecord(context.parameters), "value", "CMO", "line", appendPoint(points, point(context.candle.time, cmoValue(combined, combined.length - 1, context.parameters.period))));
}

function cmfValue(input: readonly Candle[], index: number, period: number): IndicatorValue {
  if (index < period - 1) return null;
  let flow = 0; let volume = 0;
  for (let cursor = index - period + 1; cursor <= index; cursor += 1) {
    const candle = input[cursor]!;
    if (candle.volume === undefined) return null;
    const range = candle.high - candle.low;
    const multiplier = range === 0 ? 0 : ((candle.close - candle.low) - (candle.high - candle.close)) / range;
    flow += multiplier * candle.volume;
    volume += candle.volume;
  }
  return volume === 0 ? null : finite(flow / volume);
}
function calculateCmf(input: readonly Candle[], period: number): IndicatorValue[] {
  const values: IndicatorValue[] = new Array(input.length).fill(null);
  let flow = 0; let volume = 0; let missing = 0;
  for (let index = 0; index < input.length; index += 1) {
    const contribution = moneyFlowContribution(input[index]!);
    if (contribution === null) missing += 1;
    else { flow += contribution.flow; volume += contribution.volume; }
    const expiredIndex = index - period;
    if (expiredIndex >= 0) {
      const expired = moneyFlowContribution(input[expiredIndex]!);
      if (expired === null) missing -= 1;
      else { flow -= expired.flow; volume -= expired.volume; }
    }
    if (index >= period - 1 && missing === 0) values[index] = volume === 0 ? null : finite(flow / volume);
    if (!Number.isFinite(flow) || !Number.isFinite(volume)) {
      flow = 0; volume = 0; missing = 0;
      const start = Math.max(0, index - period + 1);
      for (let cursor = start; cursor <= index; cursor += 1) {
        const active = moneyFlowContribution(input[cursor]!);
        if (active === null) missing += 1;
        else { flow += active.flow; volume += active.volume; }
      }
      if (!Number.isFinite(flow) || !Number.isFinite(volume)) values[index] = null;
    }
  }
  return values;
}
function moneyFlowContribution(candle: Candle): { flow: number; volume: number } | null {
  if (candle.volume === undefined) return null;
  const range = candle.high - candle.low;
  const multiplier = range === 0 ? 0 : ((candle.close - candle.low) - (candle.high - candle.close)) / range;
  return { flow: multiplier * candle.volume, volume: candle.volume };
}
function appendCmf(context: IndicatorIncrementalContext<WindowParameters>): IndicatorResult | undefined {
  const points = context.previousResult.outputs[0]?.points;
  if (points === undefined) return undefined;
  const combined = [...context.previousInput, context.candle];
  return output("CMF", parameterRecord(context.parameters), "value", "CMF", "line", appendPoint(points, point(context.candle.time, cmfValue(combined, combined.length - 1, context.parameters.period))));
}

function bollingerWidth(input: readonly Candle[], index: number, parameters: BollingerWidthParameters): IndicatorValue {
  const start = Math.max(0, index - parameters.period + 1);
  const values = input.slice(start, index + 1).map((candle) => candle.close);
  if (values.length < parameters.period) return null;
  return calculateBollingerWidths(values, parameters.period, parameters.standardDeviations).at(-1) ?? null;
}

function calculateBollingerWidths(input: readonly number[], period: number, standardDeviations: number): IndicatorValue[] {
  const values: IndicatorValue[] = new Array(input.length).fill(null);
  const ring = new Float64Array(period);
  let count = 0; let mean = 0; let m2 = 0;
  for (let index = 0; index < input.length; index += 1) {
    const sample = input[index]!;
    if (count === period) {
      const expired = ring[index % period]!;
      const nextCount = count - 1;
      const nextMean = nextCount === 0 ? 0 : mean + (mean - expired) / nextCount;
      m2 -= (expired - mean) * (expired - nextMean);
      mean = nextMean;
      count = nextCount;
    }
    ring[index % period] = sample;
    count += 1;
    const delta = sample - mean;
    const nextMean = mean + delta / count;
    m2 += delta * (sample - nextMean);
    mean = nextMean;
    if (count === period && mean !== 0 && Number.isFinite(mean) && Number.isFinite(m2) && m2 >= 0) {
      values[index] = finite(2 * standardDeviations * Math.sqrt(m2 / period) / Math.abs(mean) * 100);
    }
  }
  return values;
}

function calculateSupertrend(input: readonly Candle[], parameters: SupertrendParameters): IndicatorResult {
  let state = emptySupertrend();
  const values = input.map((candle) => { const next = advanceSupertrend(state, candle, parameters); state = next.state; return next.value; });
  return output("SUPERTREND", parameterRecord(parameters), "value", "Supertrend", "line", withTimes(input, values));
}
function emptySupertrend(): SupertrendState { return { count: 0, previousClose: null, trSeed: 0, atr: null, upper: null, lower: null, direction: 1 }; }
function initializeSupertrend(input: readonly Candle[], parameters: SupertrendParameters): SupertrendState {
  let state = emptySupertrend(); for (const candle of input) state = advanceSupertrend(state, candle, parameters).state; return state;
}
function advanceSupertrend(state: SupertrendState, candle: Candle, parameters: SupertrendParameters): { state: SupertrendState; value: IndicatorValue } {
  const trueRange = state.previousClose === null ? candle.high - candle.low : Math.max(candle.high - candle.low, Math.abs(candle.high - state.previousClose), Math.abs(candle.low - state.previousClose));
  let atr = state.atr; let trSeed = state.trSeed;
  if (state.count < parameters.period - 1) trSeed += trueRange;
  else if (state.count === parameters.period - 1) atr = (trSeed + trueRange) / parameters.period;
  else if (atr !== null) atr = atr + (trueRange - atr) / parameters.period;
  if (atr === null) return { state: { ...state, count: state.count + 1, previousClose: candle.close, trSeed, atr }, value: null };
  const middle = candle.high / 2 + candle.low / 2;
  const basicUpper = middle + parameters.multiplier * atr;
  const basicLower = middle - parameters.multiplier * atr;
  if (state.upper === null || state.lower === null) {
    const direction: 1 | -1 = candle.close >= middle ? 1 : -1;
    const upper = finite(basicUpper); const lower = finite(basicLower);
    if (upper === null || lower === null) return { state: { count: state.count + 1, previousClose: candle.close, trSeed, atr, upper: null, lower: null, direction }, value: null };
    return { state: { count: state.count + 1, previousClose: candle.close, trSeed, atr, upper, lower, direction }, value: direction === 1 ? lower : upper };
  }
  const rawUpper = basicUpper < state.upper || (state.previousClose ?? candle.close) > state.upper ? basicUpper : state.upper;
  const rawLower = basicLower > state.lower || (state.previousClose ?? candle.close) < state.lower ? basicLower : state.lower;
  const upper = finite(rawUpper); const lower = finite(rawLower);
  if (upper === null || lower === null) return { state: { count: state.count + 1, previousClose: candle.close, trSeed, atr, upper: null, lower: null, direction: state.direction }, value: null };
  const direction: 1 | -1 = state.direction === 1 ? (candle.close < lower ? -1 : 1) : (candle.close > upper ? 1 : -1);
  return { state: { count: state.count + 1, previousClose: candle.close, trSeed, atr, upper, lower, direction }, value: finite(direction === 1 ? lower : upper) };
}
function appendSupertrend(context: IndicatorIncrementalContext<SupertrendParameters>): IndicatorIncrementalUpdate | undefined {
  const points = context.previousResult.outputs[0]?.points;
  if (points === undefined || !isSupertrendState(context.previousState)) return undefined;
  const next = advanceSupertrend(context.previousState, context.candle, context.parameters);
  return { result: output("SUPERTREND", parameterRecord(context.parameters), "value", "Supertrend", "line", appendPoint(points, point(context.candle.time, next.value))), state: next.state };
}
function isSupertrendState(value: unknown): value is SupertrendState { return typeof value === "object" && value !== null && "count" in value && "atr" in value && "upper" in value && "direction" in value; }

function emptyStochasticRsi(): StochasticRsiState {
  return {
    count: 0, previousClose: null, changes: 0, gainSeed: 0, lossSeed: 0, averageGain: null, averageLoss: null,
    rsiSamples: 0, rsiMaximum: [], rsiMaximumHead: 0, rsiMinimum: [], rsiMinimumHead: 0,
    rawWindow: [], rawCount: 0, rawCursor: 0, rawSum: 0,
    dWindow: [], dCount: 0, dCursor: 0, dSum: 0,
  };
}
function cloneStochasticRsiState(state: StochasticRsiState): StochasticRsiState {
  return {
    ...state,
    rsiMaximum: state.rsiMaximum.slice(),
    rsiMinimum: state.rsiMinimum.slice(),
    rawWindow: state.rawWindow.slice(),
    dWindow: state.dWindow.slice(),
  };
}
function initializeStochasticRsi(input: readonly Candle[], parameters: StochasticRsiParameters): StochasticRsiState {
  const state = emptyStochasticRsi();
  for (const candle of input) advanceStochasticRsiInPlace(state, candle, parameters);
  return state;
}
function calculateStochasticRsi(input: readonly Candle[], parameters: StochasticRsiParameters): IndicatorResult {
  const state = emptyStochasticRsi(); const k: IndicatorPoint[] = []; const d: IndicatorPoint[] = [];
  for (const candle of input) {
    const next = advanceStochasticRsiInPlace(state, candle, parameters);
    k.push(point(candle.time, next.k)); d.push(point(candle.time, next.d));
  }
  return multiOutput("STOCH_RSI", parameterRecord(parameters), [{ id: "k", title: "%K", kind: "line", points: k }, { id: "d", title: "%D", kind: "line", points: d }]);
}
function advanceStochasticRsi(state: StochasticRsiState, candle: Candle, parameters: StochasticRsiParameters): { state: StochasticRsiState; k: IndicatorValue; d: IndicatorValue } {
  const next = cloneStochasticRsiState(state);
  const values = advanceStochasticRsiInPlace(next, candle, parameters);
  return { state: next, k: values.k, d: values.d };
}
function advanceStochasticRsiInPlace(state: StochasticRsiState, candle: Candle, parameters: StochasticRsiParameters): { k: IndicatorValue; d: IndicatorValue } {
  let rsi: number | null = null;
  if (state.previousClose !== null) {
    const change = candle.close - state.previousClose; const gain = Math.max(0, change); const loss = Math.max(0, -change);
    if (state.changes < parameters.rsiPeriod) {
      state.changes += 1;
      state.gainSeed += gain;
      state.lossSeed += loss;
      if (state.changes === parameters.rsiPeriod) {
        state.averageGain = finite(state.gainSeed / parameters.rsiPeriod);
        state.averageLoss = finite(state.lossSeed / parameters.rsiPeriod);
      }
    } else if (state.averageGain !== null && state.averageLoss !== null) {
      state.averageGain = finite((state.averageGain * (parameters.rsiPeriod - 1) + gain) / parameters.rsiPeriod);
      state.averageLoss = finite((state.averageLoss * (parameters.rsiPeriod - 1) + loss) / parameters.rsiPeriod);
    }
    if (state.averageGain !== null && state.averageLoss !== null) {
      const total = state.averageGain + state.averageLoss;
      rsi = !Number.isFinite(total) ? null : total === 0 ? 50 : finite(state.averageGain / total * 100);
    }
  }
  state.count += 1;
  state.previousClose = candle.close;
  let raw: IndicatorValue = null;
  if (rsi !== null) {
    const sampleIndex = state.rsiSamples++;
    while (state.rsiMaximum.length > state.rsiMaximumHead && state.rsiMaximum.at(-1)!.value <= rsi) state.rsiMaximum.pop();
    state.rsiMaximum.push({ index: sampleIndex, value: rsi });
    while (state.rsiMinimum.length > state.rsiMinimumHead && state.rsiMinimum.at(-1)!.value >= rsi) state.rsiMinimum.pop();
    state.rsiMinimum.push({ index: sampleIndex, value: rsi });
    const firstInWindow = sampleIndex - parameters.stochPeriod + 1;
    while (state.rsiMaximumHead < state.rsiMaximum.length && state.rsiMaximum[state.rsiMaximumHead]!.index < firstInWindow) state.rsiMaximumHead += 1;
    while (state.rsiMinimumHead < state.rsiMinimum.length && state.rsiMinimum[state.rsiMinimumHead]!.index < firstInWindow) state.rsiMinimumHead += 1;
    if (state.rsiSamples >= parameters.stochPeriod) {
      const minimum = state.rsiMinimum[state.rsiMinimumHead]!.value;
      const maximum = state.rsiMaximum[state.rsiMaximumHead]!.value;
      raw = maximum === minimum ? 50 : finite((rsi - minimum) / (maximum - minimum) * 100);
    }
    compactRsiDeque(state, "maximum");
    compactRsiDeque(state, "minimum");
  }
  let k: IndicatorValue = null; let d: IndicatorValue = null;
  if (raw !== null) {
    if (state.rawCount < parameters.kSmoothing) {
      state.rawWindow.push(raw);
      state.rawCount += 1;
      state.rawSum += raw;
    } else {
      const expired = state.rawWindow[state.rawCursor]!;
      state.rawSum += raw - expired;
      state.rawWindow[state.rawCursor] = raw;
      state.rawCursor = (state.rawCursor + 1) % parameters.kSmoothing;
    }
    if (state.rawCount === parameters.kSmoothing) {
      k = finite(state.rawSum / parameters.kSmoothing);
      if (k !== null) {
        if (state.dCount < parameters.dPeriod) {
          state.dWindow.push(k);
          state.dCount += 1;
          state.dSum += k;
        } else {
          const expired = state.dWindow[state.dCursor]!;
          state.dSum += k - expired;
          state.dWindow[state.dCursor] = k;
          state.dCursor = (state.dCursor + 1) % parameters.dPeriod;
        }
        if (state.dCount === parameters.dPeriod) d = finite(state.dSum / parameters.dPeriod);
      }
    }
  }
  return { k, d };
}
function compactRsiDeque(state: StochasticRsiState, kind: "maximum" | "minimum"): void {
  const field = kind === "maximum" ? "rsiMaximum" : "rsiMinimum";
  const headField = kind === "maximum" ? "rsiMaximumHead" : "rsiMinimumHead";
  const queue = state[field];
  const head = state[headField];
  if (head > 4096 && head * 2 > queue.length) {
    state[field] = queue.slice(head);
    state[headField] = 0;
  }
}
function appendStochasticRsi(context: IndicatorIncrementalContext<StochasticRsiParameters>): IndicatorIncrementalUpdate | undefined {
  const k = context.previousResult.outputs[0]?.points; const d = context.previousResult.outputs[1]?.points;
  if (k === undefined || d === undefined || !isStochasticRsiState(context.previousState)) return undefined;
  const next = advanceStochasticRsi(context.previousState, context.candle, context.parameters);
  return { result: multiOutput("STOCH_RSI", parameterRecord(context.parameters), [{ id: "k", title: "%K", kind: "line", points: appendPoint(k, point(context.candle.time, next.k)) }, { id: "d", title: "%D", kind: "line", points: appendPoint(d, point(context.candle.time, next.d)) }]), state: next.state };
}
function isStochasticRsiState(value: unknown): value is StochasticRsiState { return typeof value === "object" && value !== null && "count" in value && "rsiMaximum" in value && "rawWindow" in value && "dWindow" in value; }

function appendWindow(id: "WMA", title: string, calculate: (input: readonly Candle[], index: number, period: number) => IndicatorValue) {
  return (context: IndicatorIncrementalContext<WindowParameters>): IndicatorResult | undefined => {
    const points = context.previousResult.outputs[0]?.points;
    if (points === undefined) return undefined;
    const input = [...context.previousInput, context.candle];
    return output(id, parameterRecord(context.parameters), "value", title, "line", appendPoint(points, point(context.candle.time, calculate(input, input.length - 1, context.parameters.period))));
  };
}

function readInteger(parameters: unknown, name: string, defaultValue: number): number {
  const value = isRecord(parameters) && parameters[name] !== undefined ? parameters[name] : defaultValue;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > 100_000) throw new IndicatorValidationError(`${name} must be an integer from 1 to 100000`);
  return value;
}
function readNumber(parameters: unknown, name: string, defaultValue: number, minimum: number): number {
  const value = isRecord(parameters) && parameters[name] !== undefined ? parameters[name] : defaultValue;
  if (typeof value !== "number" || !Number.isFinite(value) || value < minimum || value > 1_000_000) throw new IndicatorValidationError(`${name} must be a finite number from ${minimum} to 1000000`);
  return value;
}
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === "object" && value !== null; }
function finite(value: number): number | null { return Number.isFinite(value) ? value : null; }
function appendPoint(points: readonly IndicatorPoint[], next: IndicatorPoint): IndicatorPoint[] { const mutable = points as IndicatorPoint[]; mutable.push(next); return mutable; }
