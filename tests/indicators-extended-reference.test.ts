import assert from "node:assert/strict";
import test from "node:test";
import { createDefaultIndicatorRegistry, IndicatorLifecycleError, IndicatorValidationError, type Candle, type IndicatorResult } from "../src/index.js";

const registry = createDefaultIndicatorRegistry();
const baseTime = Date.UTC(2026, 0, 1);

function candles(closes: readonly number[], options: { readonly volumes?: readonly (number | undefined)[]; readonly flatRange?: boolean } = {}): Candle[] {
  return closes.map((close, index) => {
    const radius = options.flatRange ? 0 : 1 + (index % 3) * 0.1;
    const volume = options.volumes === undefined ? 50 + index % 7 : options.volumes[index];
    return { time: baseTime + index * 60_000, open: options.flatRange ? close : close - 0.25, high: close + radius, low: close - radius, close, ...(volume === undefined ? {} : { volume }) };
  });
}

function outputValues(result: IndicatorResult, outputId = "value"): (number | null)[] {
  return result.outputs.find((item) => item.id === outputId)?.points.map((item) => item.value) ?? [];
}

function calculate(id: string, input: readonly Candle[], parameters: Record<string, unknown>, outputId = "value"): (number | null)[] {
  const instance = registry.create(id, parameters);
  instance.setInput(input);
  return outputValues(instance.getResult(), outputId);
}

function closeArrays(actual: readonly (number | null)[], expected: readonly (number | null)[], label: string): void {
  assert.equal(actual.length, expected.length, `${label} aligned length`);
  actual.forEach((value, index) => {
    const reference = expected[index];
    if (reference === undefined) throw new Error(`${label}[${index}] reference missing`);
    if (value === null || reference === null) assert.equal(value, reference, `${label}[${index}] null alignment`);
    else assert.ok(Math.abs(value - reference) <= 1e-9 * Math.max(1, Math.abs(reference)), `${label}[${index}] ${value} != ${reference}`);
  });
}
function closeResults(actual: IndicatorResult, expected: IndicatorResult, label: string): void {
  assert.equal(actual.indicatorId, expected.indicatorId, `${label} id`);
  assert.deepEqual(actual.parameters, expected.parameters, `${label} parameters`);
  assert.equal(actual.outputs.length, expected.outputs.length, `${label} output count`);
  actual.outputs.forEach((output, outputIndex) => {
    const reference = expected.outputs[outputIndex];
    assert.ok(reference, `${label} output ${outputIndex}`);
    assert.equal(output.id, reference.id, `${label} output id`);
    assert.equal(output.points.length, reference.points.length, `${label} point count`);
    output.points.forEach((item, index) => {
      const expectedPoint = reference.points[index];
      assert.ok(expectedPoint, `${label} point ${index}`);
      assert.equal(item.time, expectedPoint.time, `${label} time ${index}`);
      if (item.value === null || expectedPoint.value === null) assert.equal(item.value, expectedPoint.value, `${label} null ${index}`);
      else assert.ok(Math.abs(item.value - expectedPoint.value) <= 1e-10 * Math.max(1, Math.abs(expectedPoint.value)), `${label} value ${index}`);
    });
  });
}

function refWma(values: readonly number[], period: number): (number | null)[] {
  return values.map((_value, index) => {
    if (index + 1 < period) return null;
    let weighted = 0;
    for (let offset = 0; offset < period; offset += 1) weighted += values[index + 1 - period + offset]! * (offset + 1);
    return weighted / (period * (period + 1) / 2);
  });
}
function refEma(values: readonly number[], period: number): (number | null)[] {
  const result = values.map(() => null as number | null);
  if (values.length < period) return result;
  let average = values.slice(0, period).reduce((sum, value) => sum + value, 0) / period;
  result[period - 1] = average;
  const alpha = 2 / (period + 1);
  for (let index = period; index < values.length; index += 1) { average = average + alpha * (values[index]! - average); result[index] = average; }
  return result;
}
function refRma(values: readonly number[], period: number): (number | null)[] {
  const result = values.map(() => null as number | null);
  if (values.length < period) return result;
  let average = values.slice(0, period).reduce((sum, value) => sum + value, 0) / period;
  result[period - 1] = average;
  for (let index = period; index < values.length; index += 1) { average += (values[index]! - average) / period; result[index] = average; }
  return result;
}
function refSma(values: readonly (number | null)[], period: number): (number | null)[] {
  return values.map((_value, index) => {
    if (index + 1 < period) return null;
    const window = values.slice(index + 1 - period, index + 1);
    if (window.some((item) => item === null)) return null;
    return window.reduce<number>((sum, item) => sum + (item ?? 0), 0) / period;
  });
}
function refRsi(closes: readonly number[], period: number): (number | null)[] {
  const result = closes.map(() => null as number | null);
  if (closes.length <= period) return result;
  let up = 0; let down = 0;
  for (let index = 1; index <= period; index += 1) { const delta = closes[index]! - closes[index - 1]!; up += Math.max(0, delta); down += Math.max(0, -delta); }
  let averageUp = up / period; let averageDown = down / period;
  const rsi = (): number => averageUp + averageDown === 0 ? 50 : averageUp / (averageUp + averageDown) * 100;
  result[period] = rsi();
  for (let index = period + 1; index < closes.length; index += 1) {
    const delta = closes[index]! - closes[index - 1]!;
    averageUp += (Math.max(0, delta) - averageUp) / period;
    averageDown += (Math.max(0, -delta) - averageDown) / period;
    result[index] = rsi();
  }
  return result;
}
function refAroon(input: readonly Candle[], period: number, output: "up" | "down"): (number | null)[] {
  return input.map((_candle, index) => {
    if (index < period) return null;
    let selectedAge = 0;
    for (let age = 1; age <= period; age += 1) {
      const current = input[index - selectedAge]!;
      const candidate = input[index - age]!;
      if (output === "up" ? candidate.high > current.high : candidate.low < current.low) selectedAge = age;
    }
    return (period - selectedAge) / period * 100;
  });
}
function refCmo(closes: readonly number[], period: number): (number | null)[] {
  return closes.map((_close, index) => {
    if (index < period) return null;
    let up = 0; let down = 0;
    for (let cursor = index - period + 1; cursor <= index; cursor += 1) {
      const delta = closes[cursor]! - closes[cursor - 1]!;
      up += Math.max(0, delta); down += Math.max(0, -delta);
    }
    return up + down === 0 ? 0 : (up - down) / (up + down) * 100;
  });
}
function refCmf(input: readonly Candle[], period: number): (number | null)[] {
  return input.map((_candle, index) => {
    if (index + 1 < period) return null;
    let flowVolume = 0; let volume = 0;
    for (let cursor = index + 1 - period; cursor <= index; cursor += 1) {
      const candle = input[cursor]!;
      if (candle.volume === undefined) return null;
      const range = candle.high - candle.low;
      const multiplier = range === 0 ? 0 : (2 * candle.close - candle.high - candle.low) / range;
      flowVolume += multiplier * candle.volume; volume += candle.volume;
    }
    return volume === 0 ? null : flowVolume / volume;
  });
}
function refBandWidth(input: readonly Candle[], period: number, deviations: number): (number | null)[] {
  return input.map((_candle, index) => {
    if (index + 1 < period) return null;
    const window = input.slice(index + 1 - period, index + 1).map((item) => item.close);
    const average = window.reduce((sum, value) => sum + value, 0) / period;
    if (average === 0) return null;
    const variance = window.reduce((sum, value) => sum + (value - average) ** 2, 0) / period;
    return 2 * deviations * Math.sqrt(variance) / Math.abs(average) * 100;
  });
}
function refSupertrend(input: readonly Candle[], period: number, multiplier: number): (number | null)[] {
  const trueRanges = input.map((item, index) => index === 0 ? item.high - item.low : Math.max(item.high - item.low, Math.abs(item.high - input[index - 1]!.close), Math.abs(item.low - input[index - 1]!.close)));
  const result = input.map(() => null as number | null);
  let atr = 0; let upper: number | null = null; let lower: number | null = null; let trend: 1 | -1 = 1;
  for (let index = 0; index < input.length; index += 1) {
    if (index < period - 1) { atr += trueRanges[index]!; continue; }
    if (index === period - 1) atr = (atr + trueRanges[index]!) / period;
    else atr += (trueRanges[index]! - atr) / period;
    const candle = input[index]!;
    const midpoint = (candle.high + candle.low) / 2;
    const basicUpper = midpoint + multiplier * atr;
    const basicLower = midpoint - multiplier * atr;
    if (upper === null || lower === null) {
      trend = candle.close >= midpoint ? 1 : -1;
      upper = basicUpper; lower = basicLower;
    } else {
      const priorClose = input[index - 1]!.close;
      upper = basicUpper < upper || priorClose > upper ? basicUpper : upper;
      lower = basicLower > lower || priorClose < lower ? basicLower : lower;
      trend = trend === 1 ? candle.close < lower ? -1 : 1 : candle.close > upper ? 1 : -1;
    }
    result[index] = trend === 1 ? lower : upper;
  }
  return result;
}

const closes = Array.from({ length: 52 }, (_item, index) => 41 + Math.sin(index / 3) * 4 + index * 0.31 + Math.cos(index / 7));
const input = candles(closes);

test("advanced averages match independent window and nested-EMA references", () => {
  const period = 5;
  const closesOnly = input.map((item) => item.close);
  const ema1 = refEma(closesOnly, period);
  const ema2 = refEma(ema1.slice(period - 1).map((value) => value!), period);
  const ema2Aligned = [...new Array<number | null>(period - 1).fill(null), ...ema2];
  const ema3 = refEma(ema2.slice(period - 1).map((value) => value!), period);
  const ema3Aligned = [...new Array<number | null>(2 * (period - 1)).fill(null), ...ema3];
  const dema = closesOnly.map((_value, index) => ema1[index] === null || ema2Aligned[index] === null ? null : 2 * ema1[index]! - ema2Aligned[index]!);
  const tema = closesOnly.map((_value, index) => ema1[index] === null || ema2Aligned[index] === null || ema3Aligned[index] === null ? null : 3 * ema1[index]! - 3 * ema2Aligned[index]! + ema3Aligned[index]!);
  const half = Math.floor(period / 2); const root = Math.floor(Math.sqrt(period));
  const fast = refWma(closesOnly, half); const slow = refWma(closesOnly, period);
  const difference = fast.map((_value, index) => fast[index] === null || slow[index] === null ? null : 2 * fast[index]! - slow[index]!);
  const hull = [...new Array<number | null>(period - 1).fill(null), ...refWma(difference.slice(period - 1).map((value) => value!), root)];
  closeArrays(calculate("WMA", input, { period }), refWma(closesOnly, period), "WMA");
  closeArrays(calculate("RMA", input, { period }), refRma(closesOnly, period), "RMA");
  closeArrays(calculate("DEMA", input, { period }), dema, "DEMA");
  closeArrays(calculate("TEMA", input, { period }), tema, "TEMA");
  closeArrays(calculate("HMA", input, { period }), hull, "HMA");
});

test("momentum and oscillator definitions match independent formulas and null warm-up", () => {
  const period = 5;
  closeArrays(calculate("AROON", input, { period }, "up"), refAroon(input, period, "up"), "Aroon Up");
  closeArrays(calculate("AROON", input, { period }, "down"), refAroon(input, period, "down"), "Aroon Down");
  closeArrays(calculate("CMO", input, { period }), refCmo(closes, period), "CMO");
  const first = refEma(closes, period);
  const secondStage = refEma(first.slice(period - 1).map((value) => value!), period);
  const second = [...new Array<number | null>(period - 1).fill(null), ...secondStage];
  const thirdStage = refEma(second.slice(2 * (period - 1)).map((value) => value!), period);
  const third = [...new Array<number | null>(2 * (period - 1)).fill(null), ...thirdStage];
  const trixAligned = closes.map((_value, index) => index === 0 || third[index] === null || third[index] === undefined || third[index - 1] === null || third[index - 1] === undefined || third[index - 1] === 0 ? null : (third[index]! - third[index - 1]!) / third[index - 1]! * 100);
  closeArrays(calculate("TRIX", input, { period }), trixAligned, "TRIX");

  const flat = candles(new Array(30).fill(25), { flatRange: true });
  const stochastic = calculate("STOCH_RSI", flat, { rsiPeriod: 3, stochPeriod: 4, kSmoothing: 2, dPeriod: 2 }, "k");
  assert.ok(stochastic.slice(0, 7).every((value) => value === null));
  assert.ok(stochastic.slice(7).every((value) => value === 50));
  const output = registry.create("STOCH_RSI", { rsiPeriod: 3, stochPeriod: 4, kSmoothing: 2, dPeriod: 2 });
  output.setInput(input);
  const rsi = refRsi(closes, 3);
  const raw = rsi.map((_value, index) => {
    if (index < 3 + 4 - 1 || rsi.slice(index - 3, index + 1).some((value) => value === null)) return null;
    const window = rsi.slice(index - 3, index + 1) as number[];
    const current = rsi[index]!;
    return Math.max(...window) === Math.min(...window) ? 50 : (current - Math.min(...window)) / (Math.max(...window) - Math.min(...window)) * 100;
  });
  const k = refSma(raw, 2);
  closeArrays(outputValues(output.getResult(), "k"), k, "Stochastic RSI %K");
  closeArrays(outputValues(output.getResult(), "d"), refSma(k, 2), "Stochastic RSI %D");
});

test("volatility and volume indicators match independent references and missing-volume policy", () => {
  closeArrays(calculate("SUPERTREND", input, { period: 7, multiplier: 2.5 }), refSupertrend(input, 7, 2.5), "Supertrend");
  closeArrays(calculate("CMF", input, { period: 6 }), refCmf(input, 6), "CMF");
  closeArrays(calculate("BOLLINGER_BAND_WIDTH", input, { period: 6, standardDeviations: 2 }), refBandWidth(input, 6, 2), "Bollinger Band Width");
  const missing = candles([10, 11, 12, 13, 14], { volumes: [1, undefined, 1, 1, 1] });
  assert.deepEqual(calculate("CMF", missing, { period: 2 }), [null, null, null, 0, 0]);
  const zeroVolume = candles([10, 11, 12], { volumes: [0, 0, 0] });
  assert.deepEqual(calculate("CMF", zeroVolume, { period: 2 }), [null, null, null]);
  assert.deepEqual(calculate("BOLLINGER_BAND_WIDTH", candles([0, 0, 0], { flatRange: true }), { period: 2, standardDeviations: 2 }), [null, null, null]);
});

test("all new indicators preserve full/incremental, replacement, correction, and snapshot equivalence", () => {
  const cases: ReadonlyArray<readonly [string, Record<string, unknown>]> = [
    ["WMA", { period: 5 }], ["RMA", { period: 5 }], ["DEMA", { period: 5 }], ["TEMA", { period: 5 }], ["HMA", { period: 5 }],
    ["SUPERTREND", { period: 5, multiplier: 2 }], ["AROON", { period: 5 }],
    ["STOCH_RSI", { rsiPeriod: 4, stochPeriod: 5, kSmoothing: 2, dPeriod: 3 }], ["CMO", { period: 5 }], ["TRIX", { period: 5 }],
    ["CMF", { period: 5 }], ["BOLLINGER_BAND_WIDTH", { period: 5, standardDeviations: 2 }],
  ];
  for (const [id, parameters] of cases) {
    const instance = registry.create(id, parameters);
    instance.setInput(input.slice(0, 30));
    for (const candle of input.slice(30)) instance.update(candle);
    let reference = registry.create(id, parameters);
    reference.setInput(input);
    closeResults(instance.getResult(), reference.getResult(), `${id} append`);
    const snapshot = instance.getResult();
    const snapshotJson = JSON.stringify(snapshot);
    const replacement = { ...input.at(-1)!, close: input.at(-1)!.close + 0.75, high: input.at(-1)!.high + 0.75 };
    instance.update(replacement);
    const replacedInput = [...input.slice(0, -1), replacement];
    reference = registry.create(id, parameters); reference.setInput(replacedInput);
    closeResults(instance.getResult(), reference.getResult(), `${id} latest replacement`);
    assert.equal(JSON.stringify(snapshot), snapshotJson, `${id} published snapshot unchanged`);
    const corrected = { ...replacedInput[17]!, close: replacedInput[17]!.close + 0.35, high: replacedInput[17]!.high + 0.35 };
    instance.update(corrected);
    const correctedInput = [...replacedInput]; correctedInput[17] = corrected;
    reference = registry.create(id, parameters); reference.setInput(correctedInput);
    closeResults(instance.getResult(), reference.getResult(), `${id} historical correction`);
    const inserted = { ...input[12]!, time: input[12]!.time + 30_000, close: input[12]!.close + 0.1 };
    instance.update(inserted);
    const insertedInput = [...correctedInput, inserted].sort((left, right) => left.time - right.time);
    reference = registry.create(id, parameters); reference.setInput(insertedInput);
    closeResults(instance.getResult(), reference.getResult(), `${id} out-of-order insertion`);
    instance.dispose(); reference.dispose();
    assert.throws(() => instance.getResult(), IndicatorLifecycleError, `${id} disposal`);
  }
});

test("new definitions accept documented defaults and reject invalid parameter boundaries", () => {
  for (const id of ["WMA", "RMA", "DEMA", "TEMA", "HMA", "SUPERTREND", "AROON", "STOCH_RSI", "CMO", "TRIX", "CMF", "BOLLINGER_BAND_WIDTH"]) {
    assert.equal(registry.create(id, undefined).getResult().indicatorId, id);
  }
  for (const [id, parameters] of [["WMA", { period: 0 }], ["RMA", { period: 100_001 }], ["SUPERTREND", { period: 2, multiplier: -1 }], ["BOLLINGER_BAND_WIDTH", { period: 2, standardDeviations: Number.NaN }]] as const) {
    assert.throws(() => registry.create(id, parameters), IndicatorValidationError);
  }
});

test("extended instances keep independent parameters and safely handle empty and insufficient inputs", () => {
  const first = registry.create("RMA", { period: 3 });
  const second = registry.create("RMA", { period: 5 });
  first.setInput(input);
  second.setInput(input.slice(0, 9));
  closeArrays(outputValues(first.getResult()), refRma(closes, 3), "independent RMA first");
  closeArrays(outputValues(second.getResult()), refRma(closes.slice(0, 9), 5), "independent RMA second");
  first.setParameters({ period: 4 });
  closeArrays(outputValues(first.getResult()), refRma(closes, 4), "RMA parameter update");
  closeArrays(outputValues(second.getResult()), refRma(closes.slice(0, 9), 5), "other RMA instance unchanged");
  for (const id of ["WMA", "RMA", "DEMA", "TEMA", "HMA", "SUPERTREND", "AROON", "STOCH_RSI", "CMO", "TRIX", "CMF", "BOLLINGER_BAND_WIDTH"]) {
    const empty = registry.create(id, undefined);
    empty.setInput([]);
    assert.ok(empty.getResult().outputs.every((output) => output.points.length === 0), `${id} empty input`);
    const short = registry.create(id, { period: 10 });
    short.setInput(input.slice(0, 3));
    assert.ok(short.getResult().outputs.every((output) => output.points.length === 3), `${id} short input remains aligned`);
    for (const output of short.getResult().outputs) {
      assert.ok(output.points.every((point) => point.value === null || Number.isFinite(point.value)), `${id}/${output.id} never emits a non-finite value`);
    }
    empty.dispose();
    short.dispose();
  }
  first.dispose(); second.dispose();
});
