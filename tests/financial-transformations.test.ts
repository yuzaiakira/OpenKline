import assert from "node:assert/strict";
import test from "node:test";
import {
  FinancialTransformationEngine,
  GeneratedOutputLimitError,
  derivedIndicesForSource,
  sourceRangeForDerived,
  transformFinancialData,
  type FinancialTransformationSettings,
} from "../src/experimental/financial-transformations.js";
import { FinancialDisplayDomain, equivolumeWidths } from "../src/experimental/financial-display-domain.js";
import type { Candle } from "../src/types.js";

const candle = (index: number, close: number, open = close, high = Math.max(open, close), low = Math.min(open, close), volume?: number): Candle => ({
  time: Date.UTC(2026, 0, 1) + index * 60_000,
  open,
  high,
  low,
  close,
  ...(volume === undefined ? {} : { volume }),
});

test("Renko close construction emits aligned fixed bricks and preserves source ranges", () => {
  const candles = [candle(0, 10), candle(1, 15, 10, 15, 10), candle(2, 10, 15, 15, 10)];
  const result = transformFinancialData(candles, { kind: "renko", brickSize: 2, source: "close" });
  assert.deepEqual(result.elements.map((item) => item.kind === "bar" ? [item.open, item.close, item.provisional] : null), [[10, 12, false], [12, 14, false], [12, 10, false]]);
  assert.equal(result.elements[0]?.sourceStartTime, candles[0]?.time);
  assert.equal(result.elements[0]?.sourceEndTime, candles[1]?.time);
  assert.deepEqual(derivedIndicesForSource(result, 1), [0, 1]);
  assert.deepEqual(derivedIndicesForSource(result, 2), [2]);
});

test("Renko one-brick reversal closes on the prior brick boundary", () => {
  const candles = [candle(0, 10), candle(1, 12, 10, 12, 10), candle(2, 11, 12, 12, 11)];
  const result = transformFinancialData(candles, { kind: "renko", brickSize: 1, reversalBricks: 1 });
  assert.deepEqual(result.elements.map((item) => item.kind === "bar" ? [item.open, item.close] : null), [[10, 11], [11, 12], [12, 11]]);
  assert.equal(result.elements.at(-1)?.sourceEndIndex, 2);
});

test("Renko ATR sizing uses only previously completed candles", () => {
  const candles = [candle(0, 10, 10, 12, 8), candle(1, 11, 10, 12, 8), candle(2, 18, 11, 19, 10)];
  const result = transformFinancialData(candles, { kind: "renko", brickSize: "atr", atrPeriod: 2, source: "close" });
  assert.equal(result.elements.length, 2);
  assert.deepEqual(result.elements.map((item) => item.kind === "bar" ? [item.open, item.close] : null), [[10, 14], [14, 18]]);
  assert.ok(result.elements.every((item) => item.sourceEndIndex <= 2));
});

test("Kagi close reversal produces a completed prior leg and a developing reverse leg", () => {
  const candles = [candle(0, 10), candle(1, 13), candle(2, 12), candle(3, 10)];
  const result = transformFinancialData(candles, { kind: "kagi", reversal: 2, reversalMode: "absolute" });
  assert.equal(result.elements.length, 2);
  assert.deepEqual(result.elements.map((item) => item.kind === "kagi-segment" ? [item.fromPrice, item.toPrice, item.direction, item.provisional] : null), [[10, 13, 1, false], [13, 10, -1, true]]);
  assert.equal(sourceRangeForDerived(result, 0)?.sourceEndIndex, 1);
});

test("Kagi thickness changes when an active leg crosses a prior shoulder or waist", () => {
  const candles = [candle(0, 10), candle(1, 13), candle(2, 10), candle(3, 8)];
  const result = transformFinancialData(candles, { kind: "kagi", reversal: 2 });
  const segments = result.elements.filter((item) => item.kind === "kagi-segment");
  assert.deepEqual(segments.map((item) => item.kind === "kagi-segment" ? [item.fromPrice, item.toPrice, item.thickness, item.provisional] : null), [[10, 13, "yang", false], [13, 8, "yin", true]]);
});

test("Line Break applies a three-line close reversal and excludes unconfirmed points", () => {
  const closes = [10, 11, 12, 11, 9, 10];
  const candles = closes.map((close, index) => candle(index, close));
  const result = transformFinancialData(candles, { kind: "line-break", lineCount: 3 });
  assert.deepEqual(result.elements.map((item) => item.kind === "bar" ? [item.open, item.close] : null), [[10, 10], [10, 11], [11, 12], [12, 9]]);
  assert.deepEqual(derivedIndicesForSource(result, 3), [3]);
  assert.deepEqual(derivedIndicesForSource(result, 4), [3]);
});

test("Line Break can expose a deterministic provisional close-based line without changing confirmed history", () => {
  const candles = [candle(0, 10), candle(1, 11), candle(2, 10.5)];
  const confirmed = transformFinancialData(candles, { kind: "line-break", lineCount: 3 });
  const developing = transformFinancialData(candles, { kind: "line-break", lineCount: 3, showDeveloping: true });
  assert.equal(confirmed.elements.length, 2);
  assert.equal(developing.elements.length, 3);
  assert.equal(developing.elements[0]?.provisional, false);
  assert.equal(developing.elements[1]?.provisional, false);
  assert.equal(developing.elements[2]?.provisional, true);
  assert.equal(developing.elements[2]?.sourceStartIndex, 2);
  assert.equal(developing.elements[2]?.sourceEndIndex, 2);
  assert.equal(developing.elements[2]?.kind === "bar" ? developing.elements[2].close : null, 10.5);
});

test("Point and Figure aligns boxes and starts a reversed O column at the configured count", () => {
  const candles = [candle(0, 10), candle(1, 13), candle(2, 10)];
  const result = transformFinancialData(candles, { kind: "point-and-figure", boxSize: 1, reversalBoxes: 3 });
  assert.equal(result.elements.length, 2);
  const first = result.elements[0];
  const second = result.elements[1];
  assert.equal(first?.kind, "point-and-figure-column");
  assert.equal(second?.kind, "point-and-figure-column");
  if (first?.kind === "point-and-figure-column" && second?.kind === "point-and-figure-column") {
    assert.deepEqual([first.direction, first.bottomBox, first.topBox, first.boxCount], ["X", 11, 13, 3]);
    assert.deepEqual([second.direction, second.bottomBox, second.topBox, second.boxCount], ["O", 10, 12, 3]);
    assert.equal(first.provisional, false);
    assert.equal(second.provisional, true);
  }
});

test("Point and Figure rounds decimal tick ratios at floating-point boundaries", () => {
  const candles = [candle(0, 10), candle(1, 10.3), candle(2, 9.7)];
  const result = transformFinancialData(candles, { kind: "point-and-figure", boxSize: 0.1, reversalBoxes: 3 });
  const columns = result.elements.filter((item) => item.kind === "point-and-figure-column");
  assert.deepEqual(columns.map((item) => item.kind === "point-and-figure-column" ? [item.direction, item.bottomBox, item.topBox, item.boxCount] : null), [["X", 101, 103, 3], ["O", 97, 102, 6]]);
});

test("Range Bars use the documented deterministic OHLC path approximation", () => {
  const candles = [candle(0, 12, 10, 12, 10), candle(1, 16, 12, 16, 12)];
  const result = transformFinancialData(candles, { kind: "range-bars", range: 2, showDeveloping: true });
  assert.deepEqual(result.elements.map((item) => item.kind === "bar" ? [item.open, item.high, item.low, item.close, item.provisional] : null), [[10, 12, 10, 12, false], [12, 14, 12, 14, false], [14, 16, 14, 16, false]]);
  assert.ok(result.elements.every((item) => item.sourceStartTime <= item.sourceEndTime));
});

test("Empty input and insufficient transform history are deterministic", () => {
  for (const settings of [
    { kind: "renko", brickSize: 1 },
    { kind: "kagi", reversal: 1 },
    { kind: "line-break", lineCount: 3 },
    { kind: "point-and-figure", boxSize: 1 },
    { kind: "range-bars", range: 1 },
  ] as const satisfies readonly FinancialTransformationSettings[]) {
    assert.deepEqual(transformFinancialData([], settings).elements, []);
  }
  assert.deepEqual(transformFinancialData([candle(0, 10)], { kind: "kagi", reversal: 1 }).elements, []);
  assert.deepEqual(transformFinancialData([candle(0, 10)], { kind: "renko", brickSize: "atr", atrPeriod: 2 }).elements, []);
});

test("Engine snapshots are defensive and append, replacement, correction, and insertion rebuild exactly", () => {
  const original = [candle(0, 10), candle(1, 14), candle(2, 13)];
  const engine = new FinancialTransformationEngine({ kind: "renko", brickSize: 2, showDeveloping: true });
  const first = engine.setData(original);
  original[1]!.close = 90;
  const firstValue = first.elements[0]?.kind === "bar" ? first.elements[0].close : null;
  engine.append(candle(3, 18));
  assert.equal(first.elements[0]?.kind === "bar" ? first.elements[0].close : null, firstValue);
  const current = engine.getResult();
  (current.elements[0] as unknown as { displayIndex: number }).displayIndex = 99;
  assert.equal(engine.getResult().elements[0]?.displayIndex, 0);

  engine.replaceLatest(candle(3, 16));
  const replacement = engine.getSourceData();
  assert.equal(replacement.at(-1)?.close, 16);
  engine.correct(1, candle(1, 12));
  const corrected = engine.getSourceData();
  assert.equal(corrected[1]?.close, 12);
  engine.insert(2, candle(1.5, 15));
  assert.deepEqual(engine.getSourceData().map((item) => item.time), [candle(0, 10).time, candle(1, 12).time, candle(1.5, 15).time, candle(2, 13).time, candle(3, 16).time]);
  const replay = transformFinancialData(engine.getSourceData().slice(0, 3), { kind: "renko", brickSize: 2, showDeveloping: true });
  assert.ok(replay.elements.every((item) => item.sourceEndIndex < 3));
  engine.dispose();
  assert.equal(engine.getResult().elements.length, 0);
});

test("Invalid parameters, OHLC, order, and excessive output are rejected", () => {
  assert.throws(() => transformFinancialData([], { kind: "renko", brickSize: 0 }), RangeError);
  assert.throws(() => transformFinancialData([], { kind: "point-and-figure", boxSize: 1, reversalBoxes: 0 }), RangeError);
  assert.throws(() => transformFinancialData([candle(0, 10), candle(1, 9)], { kind: "line-break", maxElements: 0 }), RangeError);
  assert.throws(() => transformFinancialData([candle(1, 10), candle(0, 11)], { kind: "line-break" }), /strictly ascending/);
  assert.throws(() => transformFinancialData([{ ...candle(0, 10), high: 9 }], { kind: "range-bars", range: 1 }), /inconsistent OHLC/);
  assert.throws(() => transformFinancialData([candle(0, 10), candle(1, 100)], { kind: "renko", brickSize: 1, maxElements: 10 }), GeneratedOutputLimitError);
});

test("Historical correction matches a fresh deterministic reconstruction", () => {
  const initial = [candle(0, 10), candle(1, 15), candle(2, 12), candle(3, 18)];
  const corrected = [...initial.slice(0, 2), candle(2, 8), initial[3]!];
  const engine = new FinancialTransformationEngine({ kind: "point-and-figure", boxSize: 1, reversalBoxes: 3 });
  engine.setData(initial);
  engine.correct(2, corrected[2]!);
  assert.deepEqual(engine.getResult().elements, transformFinancialData(corrected, { kind: "point-and-figure", boxSize: 1, reversalBoxes: 3 }).elements);
});

test("large Line Break windows use exact rolling extrema", () => {
  const candles = Array.from({ length: 20_000 }, (_, index) => candle(index, 100 + index));
  const result = transformFinancialData(candles, { kind: "line-break", lineCount: 10_000 });
  assert.equal(result.elements.length, candles.length);
  assert.deepEqual(result.elements.slice(-2).map((item) => item.kind === "bar" ? item.close : null), [20_098, 20_099]);
});

test("failed rebuilds leave engine settings, source data, and published results unchanged", () => {
  const source = [candle(0, 10), candle(1, 11)];
  const engine = new FinancialTransformationEngine({ kind: "renko", brickSize: 2, maxElements: 10 });
  const published = engine.setData(source);
  const beforeSource = engine.getSourceData();
  const beforeResult = engine.getResult();
  assert.throws(() => engine.append(candle(2, 1_000)), GeneratedOutputLimitError);
  assert.deepEqual(engine.getSourceData(), beforeSource);
  assert.deepEqual(engine.getResult(), beforeResult);
  assert.throws(() => engine.setSettings({ kind: "renko", brickSize: 0.0001, maxElements: 10 }), GeneratedOutputLimitError);
  assert.deepEqual(engine.getSourceData(), beforeSource);
  assert.deepEqual(engine.getResult(), beforeResult);
  assert.deepEqual(published, beforeResult);
});

test("transformations reject values whose derived arithmetic cannot be represented safely", () => {
  const huge = [candle(0, 1e308), candle(1, 1e308, 1e308, 1e308, -1e308)];
  assert.throws(() => transformFinancialData(huge, { kind: "renko", brickSize: "atr", atrPeriod: 1 }), /finite price precision/);
  assert.throws(() => transformFinancialData([candle(0, 1e308), candle(1, 1e308)], { kind: "point-and-figure", boxSize: 1e-300 }), /safe numeric range/);
  assert.throws(() => transformFinancialData([candle(0, 1), candle(1, 1.1, 1, 1.1, 1)], { kind: "range-bars", range: Number.MIN_VALUE }), /numeric resolution/);
  assert.deepEqual(transformFinancialData([candle(0, 0), candle(1, 0)], { kind: "kagi", reversal: 1, reversalMode: "percent" }).elements, []);
});

test("deterministic update sequences match fresh reconstruction for every transformation", () => {
  const settings: readonly FinancialTransformationSettings[] = [
    { kind: "renko", brickSize: 1.25, reversalBricks: 2, showDeveloping: true },
    { kind: "renko", brickSize: "atr", atrPeriod: 7, source: "high-low" },
    { kind: "kagi", reversal: 1.5, reversalMode: "absolute", source: "high-low" },
    { kind: "kagi", reversal: 2.5, reversalMode: "percent" },
    { kind: "line-break", lineCount: 7, showDeveloping: true },
    { kind: "point-and-figure", boxSize: 0.5, reversalBoxes: 4, source: "high-low" },
    { kind: "range-bars", range: 0.75, showDeveloping: true },
  ];
  let state = 0x5eed1234;
  const random = (): number => { state = (state * 1_664_525 + 1_013_904_223) >>> 0; return state / 0x1_0000_0000; };
  const history: Candle[] = [];
  let close = 80;
  for (let index = 0; index < 180; index += 1) {
    const open = close;
    close = Math.max(2, open + (random() - 0.5) * 5);
    const spread = 0.1 + random() * 2;
    history.push(candle(index, close, open, Math.max(open, close) + spread, Math.min(open, close) - spread, Math.round(random() * 1_000)));
  }
  for (const definition of settings) {
    const engine = new FinancialTransformationEngine(definition);
    engine.setData(history.slice(0, 80));
    for (let index = 80; index < history.length; index += 1) {
      engine.append(history[index]!);
      assert.deepEqual(engine.getResult().elements, transformFinancialData(history.slice(0, index + 1), definition).elements, `${definition.kind} append ${index}`);
      if (index % 17 === 0) {
        const corrected = { ...history[index]!, close: history[index]!.close + 0.37, high: history[index]!.high + 0.37 };
        engine.replaceLatest(corrected);
        history[index] = corrected;
        assert.deepEqual(engine.getResult().elements, transformFinancialData(history.slice(0, index + 1), definition).elements, `${definition.kind} replacement ${index}`);
      }
      if (index % 31 === 0) {
        const target = Math.max(0, index - 9);
        const original = history[target]!;
        const corrected = { ...original, close: original.close - 0.21, low: Math.min(original.low, original.close - 0.21) };
        engine.correct(target, corrected);
        history[target] = corrected;
        assert.deepEqual(engine.getResult().elements, transformFinancialData(history.slice(0, index + 1), definition).elements, `${definition.kind} historical correction ${index}`);
      }
    }
    engine.dispose();
  }
});

test("checkpointed mutations match the independent reconstruction for 1,000 mixed operations per transform", () => {
  const definitions: readonly FinancialTransformationSettings[] = [
    { kind: "renko", brickSize: 1.25, reversalBricks: 2, showDeveloping: true },
    { kind: "renko", brickSize: "atr", atrPeriod: 7, source: "high-low" },
    { kind: "kagi", reversal: 1.5, reversalMode: "absolute", source: "high-low" },
    { kind: "kagi", reversal: 2.5, reversalMode: "percent" },
    { kind: "line-break", lineCount: 7 },
    { kind: "point-and-figure", boxSize: 0.5, reversalBoxes: 4, source: "high-low" },
    { kind: "range-bars", range: 0.75, showDeveloping: true },
  ];
  for (const [definitionIndex, definition] of definitions.entries()) {
    let randomState = (0x4a31_5eed ^ definitionIndex) >>> 0;
    const random = (): number => { randomState = (randomState * 1_664_525 + 1_013_904_223) >>> 0; return randomState / 0x1_0000_0000; };
    const history: Candle[] = Array.from({ length: 96 }, (_, index) => {
      const base = 65 + Math.sin(index / 5) * 4 + Math.sin(index / 13) * 2;
      const open = index === 0 ? base : historyClose(index - 1);
      const close = Math.max(2, base + (random() - 0.5) * 2);
      return candle(index, close, open, Math.max(open, close) + 0.7, Math.min(open, close) - 0.7, Math.round(random() * 1_000));
    });
    const engine = new FinancialTransformationEngine(definition);
    engine.setData(history);
    const verify = (label: string): void => {
      const actual = engine.getResult();
      const expected = transformFinancialData(history, definition);
      assert.equal(actual.sourceCount, history.length, `${definition.kind} ${label} source count`);
      assert.deepEqual(actual.elements, expected.elements, `${definition.kind} ${label}`);
      for (const item of actual.elements) {
        assert.ok(item.sourceStartIndex <= item.sourceEndIndex);
        assert.equal(item.sourceStartTime, history[item.sourceStartIndex]?.time);
        assert.equal(item.sourceEndTime, history[item.sourceEndIndex]?.time);
      }
    };
    for (let operation = 0; operation < 1_000; operation += 1) {
      const kind = operation % 5;
      if (kind === 0) {
        const previous = history.at(-1)!;
        const close = Math.max(2, previous.close + (random() - 0.5) * 4);
        const next = { time: previous.time + 60_000, open: previous.close, high: Math.max(previous.close, close) + 0.6, low: Math.min(previous.close, close) - 0.6, close, volume: Math.round(random() * 1_000) };
        history.push(next);
        engine.appendIncremental(next);
        verify(`append ${operation}`);
      } else if (kind === 1) {
        const latest = history.at(-1)!;
        const close = Math.max(2, latest.close + (random() - 0.5) * 1.2);
        const next = { ...latest, close, high: Math.max(latest.open, close, latest.high), low: Math.min(latest.open, close, latest.low) };
        history[history.length - 1] = next;
        engine.replaceLatestIncremental(next);
        verify(`replacement ${operation}`);
      } else if (kind === 2) {
        const index = operation % 15 === 2 ? 0 : operation % 15 === 7 ? Math.floor(history.length / 2) : history.length - 1;
        const prior = history[index]!;
        const close = Math.max(2, prior.close + (random() - 0.5) * 0.8);
        const next = { ...prior, close, high: Math.max(prior.open, close, prior.high), low: Math.min(prior.open, close, prior.low) };
        history[index] = next;
        engine.correctIncremental(index, next);
        verify(`correction ${operation}`);
      } else if (kind === 3) {
        const index = 1 + (operation % (history.length - 2));
        const before = history[index - 1]!;
        const after = history[index]!;
        if (after.time - before.time > 2) {
          const time = before.time + Math.floor((after.time - before.time) / 2);
          const close = Math.max(2, before.close + (random() - 0.5) * 2);
          const next = { time, open: before.close, high: Math.max(before.close, close) + 0.5, low: Math.min(before.close, close) - 0.5, close, volume: Math.round(random() * 1_000) };
          history.splice(index, 0, next);
          engine.insertIncremental(index, next);
        }
        verify(`insertion ${operation}`);
      } else {
        const position = Math.floor(history.length * (0.25 + random() * 0.65));
        engine.setReplayPosition(position);
        assert.deepEqual(engine.getResult().elements, transformFinancialData(history.slice(0, position), definition).elements, `${definition.kind} replay prefix ${operation}`);
        engine.advanceReplay(Math.min(2, history.length - position));
        const advanced = Math.min(history.length, position + 2);
        assert.deepEqual(engine.getResult().elements, transformFinancialData(history.slice(0, advanced), definition).elements, `${definition.kind} replay advance ${operation}`);
        engine.rewindReplay(1);
        assert.deepEqual(engine.getResult().elements, transformFinancialData(history.slice(0, Math.max(0, advanced - 1)), definition).elements, `${definition.kind} replay rewind ${operation}`);
        engine.setReplayPosition(history.length);
        verify(`replay reset ${operation}`);
      }
    }
    engine.dispose();
  }

  function historyClose(index: number): number { return 65 + Math.sin(index / 5) * 4 + Math.sin(index / 13) * 2; }
});

test("synthetic display mapping handles repeated source timestamps and stable variable widths", () => {
  const source = [candle(0, 10, 10, 10, 10, 0), candle(1, 15, 10, 15, 10, 100), candle(2, 15, 15, 15, 15)];
  const result = transformFinancialData(source, { kind: "renko", brickSize: 2, showDeveloping: true });
  const widths = equivolumeWidths(result, source);
  const domain = new FinancialDisplayDomain(result, { mode: "variable-width", widths });
  assert.ok(domain.length >= 2);
  const sourceMapping = domain.sourceToDisplayRange(1);
  assert.ok(sourceMapping !== null);
  assert.ok(sourceMapping.to > sourceMapping.from, "one source candle can map to multiple generated bricks");
  const first = domain.elements[sourceMapping.from]!;
  const viewport = { left: 0, pixelsPerUnit: 8, screenLeft: 52 };
  const screen = domain.displayToScreen(first.displayIndex, viewport);
  assert.notEqual(screen, null);
  assert.equal(domain.screenToDisplay(screen!, viewport), first.displayIndex);
  assert.deepEqual(domain.screenToSource(screen!, viewport)?.value, first.value);
  assert.deepEqual(domain.visibleDisplayRange(first.displayPosition, first.displayPosition + first.displayWidth), { from: first.displayIndex, to: first.displayIndex });
  assert.ok(widths.every((width) => Number.isFinite(width) && width > 0));

  const repeatedTimes = result.elements.filter((item) => item.sourceEndTime === source[1]!.time);
  assert.ok(repeatedTimes.length >= 2);
  const timed = new FinancialDisplayDomain(result, { mode: "time-aligned" });
  assert.equal(timed.elements.filter((item) => item.displayPosition === source[1]!.time).length, repeatedTimes.length);
  assert.equal(equivolumeWidths({ ...result, elements: [{ ...result.elements[0]!, sourceStartIndex: 2, sourceEndIndex: 2 }] }, source)[0], 0.45);
});

test("financial display deltas update only their suffix and match fresh domain reconstruction", () => {
  const source = [candle(0, 10), candle(1, 13), candle(2, 9), candle(3, 14), candle(4, 12)];
  const engine = new FinancialTransformationEngine({ kind: "renko", brickSize: 1.5, showDeveloping: true });
  engine.setData(source);
  const domain = new FinancialDisplayDomain(engine.getResult());
  const verify = (delta: ReturnType<FinancialTransformationEngine["appendIncremental"]>): void => {
    domain.applyDelta(delta);
    const fresh = new FinancialDisplayDomain(engine.getResult());
    assert.deepEqual(domain.elements, fresh.elements);
    for (let index = 0; index < domain.length; index += 1) {
      assert.deepEqual(domain.displayToSource(index), fresh.displayToSource(index));
    }
  };

  const next = candle(5, 15, 12, 15, 12);
  verify(engine.appendIncremental(next));
  const replacement = { ...next, high: 16, close: 13 };
  verify(engine.replaceLatestIncremental(replacement));
  const early = { ...source[1]!, close: 11, high: 13, low: 11 };
  verify(engine.correctIncremental(1, early));
  const inserted = { ...candle(2, 12), time: source[1]!.time + 30_000 };
  verify(engine.insertIncremental(2, inserted));
  engine.dispose();
});
