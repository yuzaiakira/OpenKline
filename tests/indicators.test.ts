import assert from "node:assert/strict";
import test from "node:test";
import {
  createDefaultIndicatorRegistry,
  IndicatorLifecycleError,
  IndicatorValidationError,
  type Candle,
  type IndicatorDefinition,
  type IndicatorResult,
} from "../src/index.js";
import { shareIndicatorInputView } from "../src/indicators/engine.js";
import { smaDefinition } from "../src/indicators/builtins.js";
import { FinancialTransformationEngine } from "../src/experimental/financial-transformations.js";
import { createTimeAlignedFinancialResult, equivolumeWidths, FinancialDisplayDomain } from "../src/experimental/financial-display-domain.js";

const registry = createDefaultIndicatorRegistry();

function candles(closes: readonly number[], volume = 10): Candle[] {
  return closes.map((close, index) => ({
    time: Date.UTC(2026, 0, 1) + index * 60_000,
    open: close - 0.25,
    high: close + 1,
    low: close - 1,
    close,
    volume,
  }));
}

function values(indicatorId: string, parameters: Record<string, unknown>, input: readonly Candle[], outputId = "value"): (number | null)[] {
  const result = registry.create(indicatorId, parameters);
  result.setInput(input);
  return result.getResult().outputs.find((output) => output.id === outputId)?.points.map((point) => point.value) ?? [];
}

function assertIndicatorResultsClose(actual: IndicatorResult, expected: IndicatorResult, label: string): void {
  assert.equal(actual.indicatorId, expected.indicatorId, `${label} indicator id`);
  assert.deepEqual(actual.parameters, expected.parameters, `${label} parameters`);
  assert.equal(actual.outputs.length, expected.outputs.length, `${label} output count`);
  actual.outputs.forEach((output, outputIndex) => {
    const reference = expected.outputs[outputIndex];
    assert.ok(reference, `${label} output ${outputIndex} exists`);
    assert.equal(output.id, reference.id, `${label} output id`);
    assert.equal(output.kind, reference.kind, `${label} output kind`);
    assert.equal(output.bandRole, reference.bandRole, `${label} output band role`);
    assert.equal(output.points.length, reference.points.length, `${label} output point count`);
    output.points.forEach((point, pointIndex) => {
      const expectedPoint = reference.points[pointIndex];
      assert.ok(expectedPoint, `${label} point ${pointIndex} exists`);
      assert.equal(point.time, expectedPoint.time, `${label} point ${pointIndex} timestamp`);
      if (point.value === null || expectedPoint.value === null) {
        assert.equal(point.value, expectedPoint.value, `${label} point ${pointIndex} null state`);
      } else {
        const tolerance = 1e-10 * Math.max(1, Math.abs(point.value), Math.abs(expectedPoint.value));
        assert.ok(Math.abs(point.value - expectedPoint.value) <= tolerance, `${label} point ${pointIndex}: ${point.value} differs from ${expectedPoint.value}`);
      }
    });
  });
}

test("SMA and EMA use explicit warm-up values and deterministic reference results", () => {
  const input = candles([1, 2, 3, 4, 5]);
  assert.deepEqual(values("SMA", { period: 3 }, input), [null, null, 2, 3, 4]);
  assert.deepEqual(values("EMA", { period: 3 }, input), [null, null, 2, 3, 4]);
});

test("RSI, ATR, and stochastic handle zero denominators and warm-up", () => {
  assert.deepEqual(values("RSI", { period: 3 }, candles([1, 2, 3, 2, 2, 4])), [null, null, null, 66.66666666666666, 66.66666666666666, 86.66666666666667]);

  const input = candles([10, 11, 10]);
  input[1] = { ...input[1]!, high: 14, low: 9 };
  input[2] = { ...input[2]!, high: 12, low: 8 };
  assert.deepEqual(values("ATR", { period: 2 }, input), [null, 3.5, 3.75]);
  assert.deepEqual(values("STOCHASTIC", { kPeriod: 2, dPeriod: 2 }, candles([10, 11, 10]), "k"), [null, 66.66666666666666, 33.33333333333333]);
});

test("MACD and Bollinger Bands expose multiple aligned output series", () => {
  const input = candles(Array.from({ length: 8 }, (_, index) => index + 1));
  const macd = registry.create("MACD", { fastPeriod: 3, slowPeriod: 5, signalPeriod: 2 });
  macd.setInput(input);
  const macdResult = macd.getResult();
  assert.deepEqual(macdResult.outputs.map((output) => output.id), ["macd", "signal", "histogram"]);
  assert.equal(macdResult.outputs[0]?.points[3]?.value, null);
  assert.notEqual(macdResult.outputs[0]?.points[4]?.value, null);
  assert.equal(macdResult.outputs[1]?.points[4]?.value, null);
  assert.notEqual(macdResult.outputs[1]?.points[5]?.value, null);
  assert.equal(macdResult.outputs[2]?.points.length, input.length);

  const bands = registry.create("BOLLINGER_BANDS", { period: 3, standardDeviations: 1 });
  bands.setInput(input.slice(0, 3));
  const bandValues = bands.getResult().outputs.map((output) => output.points[2]?.value);
  assert.equal(bandValues[0], 2);
  assert.equal(bandValues[1], 2 + Math.sqrt(2 / 3));
  assert.equal(bandValues[2], 2 - Math.sqrt(2 / 3));
});

test("VWAP requires explicit session semantics and resets only when requested", () => {
  const first = Date.UTC(2026, 0, 1, 23, 0);
  const input: Candle[] = [
    { time: first, open: 9, high: 11, low: 9, close: 10, volume: 10 },
    { time: first + 30 * 60 * 1_000, open: 19, high: 21, low: 19, close: 20, volume: 10 },
    { time: Date.UTC(2026, 0, 2, 1, 0), open: 29, high: 31, low: 29, close: 30, volume: 10 },
    { time: Date.UTC(2026, 0, 2, 2, 0), open: 39, high: 41, low: 39, close: 40 },
  ];
  assert.throws(() => registry.create("VWAP", {}), IndicatorValidationError);
  assert.deepEqual(values("VWAP", { session: "none" }, input), [10, 15, 20, null]);
  assert.deepEqual(values("VWAP", { session: "utc-day" }, input), [10, 15, 30, null]);
});

test("indicator updates support append optimization and correction recalculation", () => {
  const input = candles([1, 2, 3, 4]);
  const incremental = registry.create("SMA", { period: 3 });
  incremental.setInput(input);
  incremental.update({ ...candles([5])[0]!, time: input[3]!.time + 60_000 });

  const full = registry.create("SMA", { period: 3 });
  full.setInput(candles([1, 2, 3, 4, 5]));
  assert.deepEqual(incremental.getResult(), full.getResult());

  incremental.update({ ...input[1]!, open: 19.75, high: 21, low: 19, close: 20 });
  const corrected = registry.create("SMA", { period: 3 });
  corrected.setInput(candles([1, 20, 3, 4, 5]));
  assert.deepEqual(incremental.getResult(), corrected.getResult());
});

test("custom indicator input and incremental contexts cannot mutate shared candle ownership", () => {
  const customRegistry = createDefaultIndicatorRegistry();
  const mutatingDefinition: IndicatorDefinition = {
    metadata: {
      id: "MUTATING_CUSTOM",
      name: "Mutating custom indicator",
      version: 1,
      category: "custom",
      overlay: false,
      description: "Regression fixture that mutates its runtime inputs.",
      parameters: [],
      outputs: [{ id: "value", title: "Value", kind: "line" }],
    },
    validateParameters: () => ({}),
    calculate: (input) => {
      const points = input.map((candle) => ({ time: candle.time, value: candle.close }));
      const first = (input as Candle[])[0];
      if (first !== undefined) first.close = 999;
      return { indicatorId: "MUTATING_CUSTOM", parameters: {}, outputs: [{ id: "value", title: "Value", kind: "line", points }] };
    },
    calculateIncremental: (context) => {
      const first = (context.previousInput as Candle[])[0];
      if (first !== undefined) first.close = 888;
      return undefined;
    },
  };
  customRegistry.register(mutatingDefinition);
  const source = candles([2, 3]);
  const first = customRegistry.create("MUTATING_CUSTOM", {});
  const second = customRegistry.create("MUTATING_CUSTOM", {});
  first.setInput(source);
  second.setInput(source);
  assert.deepEqual(first.getResult().outputs[0]?.points.map((item) => item.value), [2, 3]);
  assert.deepEqual(second.getResult().outputs[0]?.points.map((item) => item.value), [2, 3]);
  assert.deepEqual(first.getInput().map((item) => item.close), [2, 3]);
  assert.deepEqual(second.getInput().map((item) => item.close), [2, 3]);

  first.update({ ...candles([4])[0]!, time: source[1]!.time + 60_000 });
  assert.deepEqual(first.getInput().map((item) => item.close), [2, 3, 4]);
  assert.deepEqual(second.getInput().map((item) => item.close), [2, 3]);
});

test("built-in append updates match full calculations across all stateful indicators", () => {
  const closes = Array.from({ length: 24 }, (_, index) => 100 + Math.sin(index / 2) * 4 + index * 0.2);
  const input = candles(closes.slice(0, 20));
  const next = candles([closes[20]!])[0]!;
  next.time = input[input.length - 1]!.time + 60_000;
  const cases: Array<[string, Record<string, unknown>]> = [
    ["RSI", { period: 5 }],
    ["MACD", { fastPeriod: 3, slowPeriod: 7, signalPeriod: 3 }],
    ["BOLLINGER_BANDS", { period: 5, standardDeviations: 2 }],
    ["ATR", { period: 5 }],
    ["STOCHASTIC", { kPeriod: 5, dPeriod: 3 }],
    ["VWAP", { session: "none" }],
  ];
  for (const [id, parameters] of cases) {
    const incremental = registry.create(id, parameters);
    incremental.setInput(input);
    incremental.update(next);
    const full = registry.create(id, parameters);
    full.setInput([...input, next]);
    assert.deepEqual(incremental.getResult(), full.getResult(), `${id} append result differs from full calculation`);
  }
});

test("advanced primary indicators expose metadata, warm-up, and reference values", () => {
  const expected = ["ROC", "CCI", "WILLIAMS_R", "OBV", "MFI", "ADX", "DONCHIAN_CHANNELS", "KELTNER_CHANNELS"];
  assert.deepEqual(expected.every((id) => registry.getMetadata(id) !== undefined), true);
  assert.equal(registry.getMetadata("ROC")?.category, "momentum");
  assert.equal(registry.getMetadata("OBV")?.category, "volume");
  assert.equal(registry.getMetadata("DONCHIAN_CHANNELS")?.overlay, true);
  assert.deepEqual(values("ROC", { period: 2 }, candles([100, 110, 121, 110])), [null, null, 21, 0]);

  const rangeInput = candles([10, 12, 11, 13]);
  assert.deepEqual(values("WILLIAMS_R", { period: 2 }, rangeInput), [null, -25, -66.66666666666666, -25]);
  assert.deepEqual(values("OBV", {}, rangeInput), [0, 10, 0, 10]);
  assert.deepEqual(values("CCI", { period: 2, constant: 0.015 }, candles([10, 12, 11])), [null, 66.66666666666667, -66.66666666666667]);

  const money = candles([10, 12, 11, 13]);
  const { volume: _volume, ...withoutVolume } = money[2]!;
  money[2] = withoutVolume;
  assert.equal(values("MFI", { period: 2 }, money)[0], null);
  assert.notEqual(values("MFI", { period: 2 }, money)[1], null);
  assert.equal(values("MFI", { period: 2 }, money)[2], 100);

  const trendInput = candles([10, 12, 14, 16, 15, 17, 19, 18, 20, 22]);
  const adx = registry.create("ADX", { period: 3 });
  adx.setInput(trendInput);
  assert.deepEqual(adx.getResult().outputs.map((output) => output.id), ["adx", "plusDi", "minusDi"]);
  assert.equal(adx.getResult().outputs[1]?.points[1]?.value, null);
  assert.notEqual(adx.getResult().outputs[1]?.points[2]?.value, null);
  assert.ok(adx.getResult().outputs[0]?.points.some((point) => point.value !== null));

  const channels = registry.create("DONCHIAN_CHANNELS", { period: 2 });
  channels.setInput(candles([10, 12, 11]));
  assert.deepEqual(channels.getResult().outputs.map((output) => output.points[1]?.value), [13, 11, 9]);

  const keltner = registry.create("KELTNER_CHANNELS", { period: 3, multiplier: 2 });
  keltner.setInput(trendInput);
  const keltnerResult = keltner.getResult();
  assert.equal(keltnerResult.outputs[1]?.points[1]?.value, null);
  const middle = keltnerResult.outputs[1]?.points[2]?.value;
  const upper = keltnerResult.outputs[0]?.points[2]?.value;
  const lower = keltnerResult.outputs[2]?.points[2]?.value;
  assert.ok(typeof middle === "number" && typeof upper === "number" && typeof lower === "number");
  assert.ok(upper >= middle && middle >= lower);
});

test("rolling extrema indicators match the exact window reference across boundaries and oversized periods", () => {
  let state = 0x51f15e;
  const input = Array.from({ length: 311 }, (_, index): Candle => {
    state = (state * 1_664_525 + 1_013_904_223) >>> 0;
    const center = 75 + (state % 20_000) / 100;
    state = (state * 1_664_525 + 1_013_904_223) >>> 0;
    const spread = (state % 300) / 100;
    return {
      time: Date.UTC(2026, 0, 1) + index * 60_000,
      open: center - spread / 3,
      high: center + spread,
      low: center - spread,
      close: center + spread / 4,
      volume: index,
    };
  });

  for (const period of [1, 2, 7, 17, 257, 400]) {
    const rolling = registry.create("WILLIAMS_R", { period });
    rolling.setInput(input);
    const williams = rolling.getResult().outputs[0]?.points.map((point) => point.value) ?? [];
    const reference = input.map((candle, index) => {
      if (index < period - 1) return null;
      const window = input.slice(index - period + 1, index + 1);
      const high = Math.max(...window.map((item) => item.high));
      const low = Math.min(...window.map((item) => item.low));
      return high === low ? 0 : (high - candle.close) / (high - low) * -100;
    });
    assert.deepEqual(williams, reference, `Williams %R period ${period}`);

    const channels = registry.create("DONCHIAN_CHANNELS", { period });
    channels.setInput(input);
    const outputs = channels.getResult().outputs;
    const upper = outputs[0]?.points.map((point) => point.value) ?? [];
    const middle = outputs[1]?.points.map((point) => point.value) ?? [];
    const lower = outputs[2]?.points.map((point) => point.value) ?? [];
    const expectedHigh: (number | null)[] = [];
    const expectedMiddle: (number | null)[] = [];
    const expectedLow: (number | null)[] = [];
    for (let index = 0; index < input.length; index += 1) {
      if (index < period - 1) {
        expectedHigh.push(null);
        expectedMiddle.push(null);
        expectedLow.push(null);
        continue;
      }
      const window = input.slice(index - period + 1, index + 1);
      const high = Math.max(...window.map((item) => item.high));
      const low = Math.min(...window.map((item) => item.low));
      expectedHigh.push(high);
      expectedMiddle.push((high + low) / 2);
      expectedLow.push(low);
    }
    assert.deepEqual(upper, expectedHigh, `Donchian upper period ${period}`);
    assert.deepEqual(middle, expectedMiddle, `Donchian middle period ${period}`);
    assert.deepEqual(lower, expectedLow, `Donchian lower period ${period}`);

    const stochastic = registry.create("STOCHASTIC", { kPeriod: period, dPeriod: 3 });
    stochastic.setInput(input);
    const kValues = stochastic.getResult().outputs[0]?.points.map((point) => point.value) ?? [];
    const expectedK = input.map((candle, index) => {
      if (index < period - 1) return null;
      const window = input.slice(index - period + 1, index + 1);
      const high = Math.max(...window.map((item) => item.high));
      const low = Math.min(...window.map((item) => item.low));
      const range = high - low;
      return range === 0 ? 50 : (candle.close - low) / range * 100;
    });
    assert.deepEqual(kValues, expectedK, `Stochastic %K period ${period}`);
  }
});

test("advanced indicators handle append and correction paths like a fresh calculation", () => {
  const input = candles([100, 101, 99, 102, 103, 101, 104, 105]);
  const next = { ...candles([106])[0]!, time: input[input.length - 1]!.time + 60_000 };
  const cases: Array<[string, Record<string, unknown>]> = [
    ["ROC", { period: 3 }],
    ["CCI", { period: 3, constant: 0.015 }],
    ["WILLIAMS_R", { period: 3 }],
    ["OBV", {}],
    ["MFI", { period: 3 }],
    ["ADX", { period: 3 }],
    ["DONCHIAN_CHANNELS", { period: 3 }],
    ["KELTNER_CHANNELS", { period: 3, multiplier: 2 }],
  ];
  for (const [id, parameters] of cases) {
    const updated = registry.create(id, parameters);
    updated.setInput(input);
    updated.update(next);
    const full = registry.create(id, parameters);
    full.setInput([...input, next]);
    assert.deepEqual(updated.getResult(), full.getResult(), `${id} append result differs from full calculation`);
  }

  const corrected = registry.create("OBV", {});
  corrected.setInput(input);
  corrected.update({ ...input[3]!, open: 119.75, high: 121, low: 119, close: 120 });
  const expected = registry.create("OBV", {});
  expected.setInput([input[0]!, input[1]!, input[2]!, { ...input[3]!, open: 119.75, high: 121, low: 119, close: 120 }, ...input.slice(4)]);
  assert.deepEqual(corrected.getResult(), expected.getResult());
});

test("every built-in indicator append path matches full recomputation across warm-up and steady state", () => {
  const input = candles(Array.from({ length: 28 }, (_, index) => 80 + Math.sin(index / 2.4) * 7 + index * 0.3));
  const definitions: Array<[string, Record<string, unknown>]> = [
    ["SMA", { period: 5 }],
    ["EMA", { period: 5 }],
    ["RSI", { period: 5 }],
    ["MACD", { fastPeriod: 3, slowPeriod: 7, signalPeriod: 3 }],
    ["BOLLINGER_BANDS", { period: 5, standardDeviations: 2 }],
    ["ATR", { period: 5 }],
    ["STOCHASTIC", { kPeriod: 5, dPeriod: 3 }],
    ["VWAP", { session: "none" }],
    ["ANCHORED_VWAP", { anchorTime: input[0]!.time, priceSource: "typical" }],
    ["ROC", { period: 5 }],
    ["CCI", { period: 5, constant: 0.015 }],
    ["WILLIAMS_R", { period: 5 }],
    ["OBV", {}],
    ["MFI", { period: 5 }],
    ["ADX", { period: 5 }],
    ["DONCHIAN_CHANNELS", { period: 5 }],
    ["KELTNER_CHANNELS", { period: 5, multiplier: 2 }],
  ];
  const appended = [
    { ...candles([91])[0]!, time: input.at(-1)!.time + 60_000 },
    { ...candles([92])[0]!, time: input.at(-1)!.time + 120_000 },
  ];
  for (const [id, parameters] of definitions) {
    const updated = registry.create(id, parameters);
    updated.setInput(input);
    appended.forEach((candle) => updated.update(candle));
    const reference = registry.create(id, parameters);
    reference.setInput([...input, ...appended]);
    assertIndicatorResultsClose(updated.getResult(), reference.getResult(), id);
    updated.dispose();
    reference.dispose();
  }
});

test("every built-in indicator replaces the latest candle incrementally without changing reference output", () => {
  const input = candles(Array.from({ length: 28 }, (_, index) => 82 + Math.cos(index / 2.2) * 5 + index * 0.25));
  const definitions: Array<[string, Record<string, unknown>]> = [
    ["SMA", { period: 5 }], ["EMA", { period: 5 }], ["RSI", { period: 5 }],
    ["MACD", { fastPeriod: 3, slowPeriod: 7, signalPeriod: 3 }],
    ["BOLLINGER_BANDS", { period: 5, standardDeviations: 2 }], ["ATR", { period: 5 }],
    ["STOCHASTIC", { kPeriod: 5, dPeriod: 3 }], ["VWAP", { session: "none" }],
    ["ANCHORED_VWAP", { anchorTime: input[0]!.time, priceSource: "close" }],
    ["ROC", { period: 5 }], ["CCI", { period: 5, constant: 0.015 }],
    ["WILLIAMS_R", { period: 5 }], ["OBV", {}], ["MFI", { period: 5 }],
    ["ADX", { period: 5 }], ["DONCHIAN_CHANNELS", { period: 5 }], ["KELTNER_CHANNELS", { period: 5, multiplier: 2 }],
  ];
  for (const [id, parameters] of definitions) {
    const updated = registry.create(id, parameters);
    updated.setInput(input);
    const firstReplacement = { ...input.at(-1)!, close: input.at(-1)!.close + 2, high: input.at(-1)!.high + 2 };
    updated.update(firstReplacement);
    const secondReplacement = { ...firstReplacement, close: firstReplacement.close - 0.75, low: firstReplacement.low - 0.75 };
    updated.update(secondReplacement);
    const reference = registry.create(id, parameters);
    reference.setInput([...input.slice(0, -1), secondReplacement]);
    assertIndicatorResultsClose(updated.getResult(), reference.getResult(), `${id} latest replacement`);
    updated.dispose();
    reference.dispose();
  }
});

test("MACD replacement state bootstraps from a large history without rebuilding point-object outputs", () => {
  const input = candles(Array.from({ length: 2_048 }, (_, index) => 94 + Math.sin(index / 5) * 6 + index * 0.01));
  const parameters = { fastPeriod: 12, slowPeriod: 26, signalPeriod: 9 };
  const replacement = { ...input.at(-1)!, close: input.at(-1)!.close + 0.45, high: input.at(-1)!.high + 0.45 };
  const updated = registry.create("MACD", parameters);
  updated.setInput(input);
  updated.update(replacement);
  const reference = registry.create("MACD", parameters);
  reference.setInput([...input.slice(0, -1), replacement]);
  assertIndicatorResultsClose(updated.getResult(), reference.getResult(), "MACD latest replacement state bootstrap");
  updated.dispose();
  reference.dispose();
});

test("shared chart input snapshots keep all built-in append, replacement, and historical correction results exact", () => {
  const original = candles(Array.from({ length: 28 }, (_, index) => 82 + Math.sin(index / 2.2) * 5 + index * 0.25));
  const definitions: Array<[string, Record<string, unknown>]> = [
    ["SMA", { period: 5 }], ["EMA", { period: 5 }], ["RSI", { period: 5 }],
    ["MACD", { fastPeriod: 3, slowPeriod: 7, signalPeriod: 3 }],
    ["BOLLINGER_BANDS", { period: 5, standardDeviations: 2 }], ["ATR", { period: 5 }],
    ["STOCHASTIC", { kPeriod: 5, dPeriod: 3 }], ["VWAP", { session: "none" }],
    ["ANCHORED_VWAP", { anchorTime: original[0]!.time, priceSource: "close" }],
    ["ROC", { period: 5 }], ["CCI", { period: 5, constant: 0.015 }],
    ["WILLIAMS_R", { period: 5 }], ["OBV", {}], ["MFI", { period: 5 }],
    ["ADX", { period: 5 }], ["DONCHIAN_CHANNELS", { period: 5 }], ["KELTNER_CHANNELS", { period: 5, multiplier: 2 }],
  ];
  for (const [id, parameters] of definitions) {
    const shared = [...original];
    const updated = registry.create(id, parameters);
    updated.setInput(shareIndicatorInputView(shared));
    const appended = { ...candles([96])[0]!, time: original.at(-1)!.time + 60_000 };
    shared.push(appended);
    updated.update(appended);
    const replacement = { ...appended, close: appended.close - 1, high: appended.high + 1 };
    shared[shared.length - 1] = replacement;
    updated.update(replacement);
    const historical = { ...shared[9]!, close: shared[9]!.close + 1.25, high: shared[9]!.high + 1.25 };
    shared[9] = historical;
    updated.update(historical);
    const reference = registry.create(id, parameters);
    reference.setInput(shared);
    assertIndicatorResultsClose(updated.getResult(), reference.getResult(), `${id} shared append/replacement/correction`);
    updated.dispose();
    reference.dispose();
  }
});

test("built-in historical correction suffix caches survive repeated corrections and later appends", () => {
  const original = candles(Array.from({ length: 64 }, (_, index) => 83 + Math.sin(index / 3.1) * 4 + index / 5));
  const definitions: Array<[string, Record<string, unknown>]> = [
    ["SMA", { period: 7 }], ["EMA", { period: 7 }], ["RSI", { period: 7 }],
    ["MACD", { fastPeriod: 3, slowPeriod: 9, signalPeriod: 4 }],
    ["BOLLINGER_BANDS", { period: 7, standardDeviations: 2 }], ["ATR", { period: 7 }],
    ["STOCHASTIC", { kPeriod: 7, dPeriod: 3 }], ["VWAP", { session: "none" }],
    ["ANCHORED_VWAP", { anchorTime: original[0]!.time, priceSource: "close" }],
    ["ROC", { period: 7 }], ["CCI", { period: 7, constant: 0.015 }],
    ["WILLIAMS_R", { period: 7 }], ["OBV", {}], ["MFI", { period: 7 }],
    ["ADX", { period: 7 }], ["DONCHIAN_CHANNELS", { period: 7 }], ["KELTNER_CHANNELS", { period: 7, multiplier: 2 }],
  ];
  for (const [id, parameters] of definitions) {
    const shared = [...original];
    const updated = registry.create(id, parameters);
    updated.setInput(shareIndicatorInputView(shared));
    for (const correctedIndex of [0, Math.floor(original.length / 2), original.length - 1]) {
      for (const delta of [0.35, -0.2]) {
        const current = shared[correctedIndex]!;
        const correction = { ...current, close: current.close + delta, high: Math.max(current.high, current.close + delta), low: Math.min(current.low, current.close + delta) };
        shared[correctedIndex] = correction;
        updated.update(correction);
        const reference = registry.create(id, parameters);
        reference.setInput(shared);
        assertIndicatorResultsClose(updated.getResult(), reference.getResult(), `${id} correction at index ${correctedIndex}, delta ${delta}`);
        reference.dispose();
      }
    }

    const insertionIndex = Math.floor(shared.length / 2);
    const previous = shared[insertionIndex - 1]!;
    const next = shared[insertionIndex]!;
    const inserted = { time: Math.floor((previous.time + next.time) / 2), open: 90, high: 93, low: 88, close: 91, volume: 240 };
    shared.splice(insertionIndex, 0, inserted);
    updated.update(inserted);
    const insertionReference = registry.create(id, parameters);
    insertionReference.setInput(shared);
    assertIndicatorResultsClose(updated.getResult(), insertionReference.getResult(), `${id} historical insertion`);
    insertionReference.dispose();

    const appended = { ...candles([91])[0]!, time: shared.at(-1)!.time + 60_000 };
    shared.push(appended);
    updated.update(appended);
    const reference = registry.create(id, parameters);
    reference.setInput(shared);
    assertIndicatorResultsClose(updated.getResult(), reference.getResult(), `${id} append after repeated correction`);
    updated.dispose();
    reference.dispose();
  }
});

test("anchored VWAP append keeps its sparse pre-anchor output and starts at the inclusive anchor", () => {
  const input = candles([10, 11, 12]);
  const anchor = input.at(-1)!.time + 120_000;
  const updated = registry.create("ANCHORED_VWAP", { anchorTime: anchor, priceSource: "close" });
  updated.setInput(input);
  const beforeAnchor = { ...candles([13])[0]!, time: anchor - 60_000 };
  updated.update(beforeAnchor);
  assert.deepEqual(updated.getResult().outputs[0]?.points, []);
  const atAnchor = { ...candles([14])[0]!, time: anchor };
  updated.update(atAnchor);
  const reference = registry.create("ANCHORED_VWAP", { anchorTime: anchor, priceSource: "close" });
  reference.setInput([...input, beforeAnchor, atAnchor]);
  assert.deepEqual(updated.getResult(), reference.getResult());
});

test("registry supports independent custom indicators and disposal", () => {
  const custom: IndicatorDefinition<{ multiplier: number }> = {
    metadata: {
      id: "DOUBLE_CLOSE",
      name: "Double Close",
      version: 1,
      description: "Test custom indicator.",
      parameters: [{ name: "multiplier", type: "number", required: true }],
      outputs: [{ id: "value", title: "Value", kind: "line" }],
    },
    validateParameters: (parameters) => {
      if (typeof parameters !== "object" || parameters === null || typeof (parameters as { multiplier?: unknown }).multiplier !== "number") {
        throw new IndicatorValidationError("multiplier is required");
      }
      return { multiplier: (parameters as { multiplier: number }).multiplier };
    },
    calculate: (input, parameters) => ({
      indicatorId: "DOUBLE_CLOSE",
      parameters,
      outputs: [{
        id: "value",
        title: "Value",
        kind: "line",
        points: input.map((candle) => ({ time: candle.time, value: candle.close * parameters.multiplier })),
      }],
    }),
  };
  const customRegistry = createDefaultIndicatorRegistry();
  customRegistry.register(custom);
  const first = customRegistry.create("DOUBLE_CLOSE", { multiplier: 2 });
  const second = customRegistry.create("DOUBLE_CLOSE", { multiplier: 3 });
  first.setInput(candles([2]));
  second.setInput(candles([2]));
  assert.equal(first.getResult().outputs[0]?.points[0]?.value, 4);
  assert.equal(second.getResult().outputs[0]?.points[0]?.value, 6);
  first.dispose();
  assert.throws(() => first.getResult(), IndicatorLifecycleError);
  assert.equal(customRegistry.unregister("DOUBLE_CLOSE"), true);
});

test("built-in indicator output remains privately owned while public results are defensive copies", () => {
  const instance = registry.create("SMA", { period: 2 });
  instance.setInput(candles([10, 12, 14]));
  const exposed = instance.getResult();
  const exposedPoints = exposed.outputs[0]?.points as Array<{ time: number; value: number | null }> | undefined;
  assert.ok(exposedPoints);
  exposedPoints[2] = { time: exposedPoints[2]!.time, value: -999 };
  assert.equal(instance.getResult().outputs[0]?.points[2]?.value, 13);
});

test("compact built-in result views preserve array compatibility and previously returned snapshots", () => {
  const input = candles([10, 12, 14, 15]);
  const instance = registry.create("SMA", { period: 2 });
  instance.setInput(input);
  const internalPoints = instance.getResultReference?.().outputs[0]?.points;
  assert.ok(internalPoints);
  assert.equal(Array.isArray(internalPoints), true);
  assert.deepEqual(internalPoints.map((item) => item.value), [null, 11, 13, 14.5]);

  const afterInitial = instance.getResult();
  const appended = { ...input.at(-1)!, time: input.at(-1)!.time + 60_000, close: 18, high: 19 };
  instance.update(appended);
  const afterAppend = instance.getResult();
  assert.deepEqual(afterInitial.outputs[0]?.points.map((item) => item.value), [null, 11, 13, 14.5]);

  const replacement = { ...appended, close: 16, high: 17 };
  instance.update(replacement);
  const afterReplacement = instance.getResult();
  assert.deepEqual(afterAppend.outputs[0]?.points.map((item) => item.value), [null, 11, 13, 14.5, 16.5]);

  const historical = { ...input[1]!, close: 20, high: 21 };
  instance.update(historical);
  assert.deepEqual(afterReplacement.outputs[0]?.points.map((item) => item.value), [null, 11, 13, 14.5, 15.5]);

  instance.setParameters({ period: 3 });
  assert.deepEqual(afterInitial.outputs[0]?.points.map((item) => item.value), [null, 11, 13, 14.5]);
  const second = registry.create("SMA", { period: 2 });
  second.setInput(input);
  assert.equal(second.getResult().outputs[0]?.points.length, 4);
  instance.dispose();
  assert.deepEqual(afterReplacement.outputs[0]?.points.map((item) => item.value), [null, 11, 13, 14.5, 15.5]);
  second.dispose();
});

test("compact built-in storage stays equivalent across append, replacement, correction, and insertion for all 29 built-ins", () => {
  const initial = candles(Array.from({ length: 48 }, (_, index) => 85 + Math.sin(index / 3) * 5 + index * 0.17));
  const append = { ...initial.at(-1)!, time: initial.at(-1)!.time + 60_000, close: initial.at(-1)!.close + 0.4, high: initial.at(-1)!.high + 0.4 };
  const correction = { ...initial[17]!, close: initial[17]!.close - 0.6, low: initial[17]!.low - 0.6 };
  const insertion = { ...initial[26]!, time: initial[26]!.time + 30_000, close: initial[26]!.close + 0.2 };

  const definitions = registry.listMetadata();
  assert.equal(definitions.length, 29);
  for (const metadata of definitions) {
    const parameters = Object.fromEntries(metadata.parameters.map((parameter) => [
      parameter.name,
      parameter.defaultValue ?? parameter.values?.[0] ?? parameter.min ?? 0,
    ]));
    const instance = registry.create(metadata.id, parameters);
    let current = [...initial];
    instance.setInput(current);
    const appendSnapshot = instance.getResult();
    const appendSnapshotJson = JSON.stringify(appendSnapshot);

    current.push(append);
    instance.update(append);
    let reference = registry.create(metadata.id, parameters);
    reference.setInput(current);
    assertIndicatorResultsClose(instance.getResult(), reference.getResult(), `${metadata.id} append`);
    assert.equal(JSON.stringify(appendSnapshot), appendSnapshotJson, `${metadata.id} append kept its prior snapshot unchanged`);
    reference.dispose();

    const replacement = { ...append, close: append.close - 0.25, high: append.high };
    current[current.length - 1] = replacement;
    instance.update(replacement);
    reference = registry.create(metadata.id, parameters);
    reference.setInput(current);
    assertIndicatorResultsClose(instance.getResult(), reference.getResult(), `${metadata.id} replacement`);
    reference.dispose();

    current[17] = correction;
    instance.update(correction);
    reference = registry.create(metadata.id, parameters);
    reference.setInput(current);
    assertIndicatorResultsClose(instance.getResult(), reference.getResult(), `${metadata.id} historical correction`);
    reference.dispose();

    current.push(insertion);
    current.sort((left, right) => left.time - right.time);
    instance.update(insertion);
    reference = registry.create(metadata.id, parameters);
    reference.setInput(current);
    assertIndicatorResultsClose(instance.getResult(), reference.getResult(), `${metadata.id} historical insertion`);
    reference.dispose();
    instance.dispose();
  }
});

test("each built-in indicator keeps correct source outputs and display mappings through mutation and replay across every financial domain", () => {
  const initial = candles(Array.from({ length: 48 }, (_, index) => 90 + Math.sin(index / 3.4) * 4 + index * 0.11));
  const domainSettings = [
    { name: "renko-fixed", settings: { kind: "renko", brickSize: 1.25, reversalBricks: 2, showDeveloping: true } },
    { name: "kagi", settings: { kind: "kagi", reversal: 1.25, reversalMode: "absolute", source: "high-low" } },
    { name: "line-break", settings: { kind: "line-break", lineCount: 3, showDeveloping: true } },
    { name: "point-and-figure", settings: { kind: "point-and-figure", boxSize: 0.5, reversalBoxes: 3, source: "high-low" } },
    { name: "range-bars", settings: { kind: "range-bars", range: 1.5, showDeveloping: true } },
    { name: "renko-atr", settings: { kind: "renko", brickSize: "atr", atrPeriod: 7, reversalBricks: 2, showDeveloping: true } },
  ] as const;
  const definitions = registry.listMetadata();
  assert.equal(definitions.length, 29);
  let verifiedOutputs = 0;
  let verifiedMappings = 0;

  for (const metadata of definitions) {
    const parameters = Object.fromEntries(metadata.parameters.map((parameter) => [
      parameter.name,
      parameter.name === "anchorTime" ? initial[0]!.time : parameter.defaultValue ?? parameter.values?.[0] ?? parameter.min ?? 0,
    ]));
    const instance = registry.create(metadata.id, parameters);
    let current = [...initial];
    instance.setInput(current);

    const verify = (label: string): void => {
      const expected = registry.create(metadata.id, parameters);
      expected.setInput(current);
      const actualResult = instance.getResult();
      const expectedResult = expected.getResult();
      assertIndicatorResultsClose(actualResult, expectedResult, `${metadata.id} ${label}`);
      for (const output of actualResult.outputs) {
        verifiedOutputs += 1;
        const sourceIndexByTime = new Map(current.map((candle, index) => [candle.time, index]));
        const displayDomains: Array<{ name: string; domain: FinancialDisplayDomain }> = [];
        const timeAligned = createTimeAlignedFinancialResult(current);
        displayDomains.push({ name: "standard", domain: new FinancialDisplayDomain(timeAligned, { mode: "time-aligned" }) });
        displayDomains.push({ name: "equivolume", domain: new FinancialDisplayDomain(timeAligned, { mode: "variable-width", widths: equivolumeWidths(timeAligned, current) }) });
        for (const configuration of domainSettings) {
          const engine = new FinancialTransformationEngine(configuration.settings);
          const financial = engine.setData(current);
          displayDomains.push({ name: configuration.name, domain: new FinancialDisplayDomain(financial) });
          engine.dispose();
        }
        for (const { name, domain } of displayDomains) {
          for (const point of output.points) {
            const sourceIndex = sourceIndexByTime.get(point.time);
            assert.notEqual(sourceIndex, undefined, `${metadata.id}/${output.id}/${name} source timestamp`);
            const mapped = domain.sourceToDisplayRange(sourceIndex!);
            if (mapped !== null) {
              assert.ok(mapped.from >= 0 && mapped.to >= mapped.from && mapped.to < domain.length, `${metadata.id}/${output.id}/${name} display range`);
              const elements = domain.elements.slice(mapped.from, mapped.to + 1);
              assert.ok(elements.some((element) => element.sourceStartIndex <= sourceIndex! && element.sourceEndIndex >= sourceIndex!), `${metadata.id}/${output.id}/${name} source overlap`);
            }
            verifiedMappings += 1;
          }
        }
      }
      expected.dispose();
    };

    verify("initial");
    const appended = { ...current.at(-1)!, time: current.at(-1)!.time + 60_000, close: current.at(-1)!.close + 0.35, high: current.at(-1)!.high + 0.35 };
    current.push(appended);
    instance.update(appended);
    verify("append");
    const replacement = { ...current.at(-1)!, close: current.at(-1)!.close - 0.22, high: current.at(-1)!.high };
    current[current.length - 1] = replacement;
    instance.update(replacement);
    verify("latest replacement");

    for (const [label, index, delta] of [["early correction", 2, 0.7], ["middle correction", 24, -0.55], ["recent correction", current.length - 2, 0.3]] as const) {
      const existing = current[index]!;
      const corrected = { ...existing, close: existing.close + delta, high: Math.max(existing.high, existing.close + delta), low: Math.min(existing.low, existing.close + delta) };
      current[index] = corrected;
      instance.update(corrected);
      verify(label);
    }

    const insertionIndex = 19;
    const prior = current[insertionIndex - 1]!;
    const next = current[insertionIndex]!;
    const inserted = { time: Math.floor((prior.time + next.time) / 2), open: prior.close, high: Math.max(prior.close, next.close) + 0.4, low: Math.min(prior.close, next.close) - 0.4, close: (prior.close + next.close) / 2, volume: 240 };
    current.splice(insertionIndex, 0, inserted);
    instance.update(inserted);
    verify("historical insertion");

    for (const prefixLength of [1, 5, 17, 33, current.length]) {
      const prefix = current.slice(0, prefixLength);
      instance.setInput(prefix);
      const saved = current;
      current = prefix;
      verify(`replay prefix ${prefixLength}`);
      current = saved;
    }
    instance.setInput(current);
    verify("replay restore");
    instance.dispose();
  }

  assert.ok(verifiedOutputs >= 29 * 8);
  assert.ok(verifiedMappings > verifiedOutputs * 10);
  const expected = registry.create("SMA", { period: 3 });
  expected.setInput(initial);
  const reference = expected.getResult();
  const missingOutput = { ...reference, outputs: reference.outputs.slice(1) };
  assert.throws(() => assertIndicatorResultsClose(missingOutput, reference, "negative-control missing output"));
  const changedTime = { ...reference, outputs: reference.outputs.map((output, index) => index === 0 ? { ...output, points: output.points.map((point, pointIndex) => pointIndex === 0 ? { ...point, time: point.time + 1 } : point) } : output) };
  assert.throws(() => assertIndicatorResultsClose(changedTime, reference, "negative-control timestamp"));
  const changedValue = { ...reference, outputs: reference.outputs.map((output, index) => index === 0 ? { ...output, points: output.points.map((point, pointIndex) => pointIndex === output.points.length - 1 && point.value !== null ? { ...point, value: point.value + 100 } : point) } : output) };
  assert.throws(() => assertIndicatorResultsClose(changedValue, reference, "negative-control value"));
  const prefixOnly = registry.create("SMA", { period: 3 });
  prefixOnly.setInput(initial.slice(0, 12));
  assert.throws(() => assertIndicatorResultsClose(reference, prefixOnly.getResult(), "negative-control future output"));
  expected.dispose();
  prefixOnly.dispose();
});

test("a modified built-in definition does not inherit trusted internal result ownership", () => {
  let externallyOwned: IndicatorResult | undefined;
  const modified = {
    ...smaDefinition,
    calculate: (input: readonly Candle[], parameters: Parameters<typeof smaDefinition.calculate>[1]) => {
      externallyOwned = smaDefinition.calculate(input, parameters);
      return externallyOwned;
    },
  } satisfies typeof smaDefinition;
  const customRegistry = createDefaultIndicatorRegistry();
  assert.equal(customRegistry.unregister("SMA"), true);
  customRegistry.register(modified);
  const instance = customRegistry.create("SMA", { period: 2 });
  instance.setInput(candles([10, 12, 14]));

  const internal = instance.getResultReference?.();
  assert.ok(internal);
  assert.notEqual(internal, externallyOwned, "modified calculators must be copied into instance-owned storage");
  const externalPoint = externallyOwned?.outputs[0]?.points[2] as { time: number; value: number | null } | undefined;
  assert.ok(externalPoint);
  (externallyOwned!.outputs[0]!.points as Array<{ time: number; value: number | null }>)[2] = { ...externalPoint, value: -999 };
  assert.equal(instance.getResult().outputs[0]?.points[2]?.value, 13);
  instance.dispose();
});
