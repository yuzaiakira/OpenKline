#!/usr/bin/env node
import { performance } from "node:perf_hooks";
import { FinancialTransformationEngine, transformFinancialData } from "../dist/src/experimental/financial-transformations.js";

const sizes = [1_000, 10_000, 100_000, 1_000_000];
const measuredSamples = Number(process.env.OPENKLINE_FINANCIAL_BENCH_SAMPLES ?? 30);
const warmupSamples = 3;
const definitions = [
  { kind: "renko", brickSize: 0.75, reversalBricks: 2, showDeveloping: true },
  { kind: "renko", brickSize: "atr", atrPeriod: 14, source: "high-low" },
  { kind: "kagi", reversal: 1.5, reversalMode: "absolute", source: "high-low" },
  { kind: "line-break", lineCount: 3 },
  { kind: "point-and-figure", boxSize: 0.5, reversalBoxes: 3, source: "high-low" },
  { kind: "range-bars", range: 1.25, showDeveloping: true },
];

function memory() {
  const usage = process.memoryUsage();
  return { heapUsedBytes: usage.heapUsed, externalBytes: usage.external, arrayBuffersBytes: usage.arrayBuffers, rssBytes: usage.rss, peakRssBytes: process.resourceUsage().maxRSS * 1024 };
}

function candles(count) {
  const output = new Array(count);
  let state = 0x15c0ffee;
  let close = 80;
  for (let index = 0; index < count; index += 1) {
    state = (state * 1_664_525 + 1_013_904_223) >>> 0;
    const change = ((state / 0x1_0000_0000) - 0.497) * 1.4;
    const open = close;
    close = Math.max(2, open + change);
    const high = Math.max(open, close) + 0.2;
    const low = Math.min(open, close) - 0.2;
    output[index] = { time: Date.UTC(2025, 0, 1) + index * 60_000, open, high, low, close, volume: 300 + state % 2_000 };
  }
  return output;
}

function percentile(values, ratio) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(sorted.length * ratio) - 1)] ?? 0;
}

function summary(values) {
  return {
    sampleCount: values.length,
    p50Ms: Number(percentile(values, 0.5).toFixed(2)),
    p95Ms: Number(percentile(values, 0.95).toFixed(2)),
    maxMs: Number(Math.max(...values).toFixed(2)),
  };
}

function replacement(base, close) {
  return { ...base, close, high: Math.max(base.open, close, base.high), low: Math.min(base.open, close, base.low) };
}

function computeInitial(source, settings) {
  const started = performance.now();
  const count = transformFinancialData(source, settings).elements.length;
  return { elapsed: performance.now() - started, count };
}

function computeSnapshot(engine) {
  const started = performance.now();
  const count = engine.getResult().elements.length;
  return { elapsed: performance.now() - started, count };
}

const initial = [];
const mutations = [];
for (const size of sizes) {
  const source = candles(size);
  for (const settings of definitions) {
    global.gc?.();
    const before = memory();
    const samples = [];
    let outputCount = 0;
    for (let sample = 0; sample < warmupSamples + measuredSamples; sample += 1) {
      const measurement = computeInitial(source, settings);
      outputCount = measurement.count;
      if (sample >= warmupSamples) samples.push(measurement.elapsed);
      global.gc?.();
    }
    initial.push({ size, kind: settings.kind, settings: { ...settings }, initialComputation: summary(samples), outputCount, before, after: memory() });
  }

  if (size <= 100_000) {
    const samplesForSize = [];
    for (const settings of definitions) {
      const engine = new FinancialTransformationEngine(settings);
      engine.setData(source);
      let outputCount = engine.getResult().elements.length;
      const latest = source.at(-1);
      const middleIndex = Math.floor(size / 2);
      const earlyIndex = 0;
      const recentIndex = Math.max(0, size - 2);
      if (latest === undefined || source[earlyIndex] === undefined || source[middleIndex] === undefined || source[recentIndex] === undefined) continue;
      const latestA = replacement(latest, Math.max(2, latest.close + 0.3));
      const latestB = replacement(latest, Math.max(2, latest.close - 0.3));
      let appended = { ...latest };
      const positions = [
        ["early-correction", earlyIndex],
        ["middle-correction", middleIndex],
        ["recent-correction", recentIndex],
      ];
      const operationSamples = [];

      const measure = (operation, mutate) => {
        const values = [];
        for (let sample = 0; sample < warmupSamples + measuredSamples; sample += 1) {
          const started = performance.now();
          mutate(sample);
          const elapsed = performance.now() - started;
          if (sample >= warmupSamples) values.push(elapsed);
        }
        operationSamples.push({ operation, ...summary(values) });
      };

      measure("append-incremental", (sample) => {
        const prior = appended;
        const close = Math.max(2, prior.close + ((sample % 2 === 0) ? 0.2 : -0.2));
        appended = replacement({ ...prior, time: prior.time + 60_000 }, close);
        engine.appendIncremental(appended);
      });

      engine.setData(source);
      measure("latest-replacement-incremental", (sample) => {
        const choice = sample % 2 === 0 ? latestA : latestB;
        engine.replaceLatestIncremental(choice);
      });

      engine.setData(source);
      for (const [operation, index] of positions) {
        const base = engine.getSourceData()[index];
        if (base === undefined) continue;
        const changed = replacement(base, Math.max(2, base.close + 0.11));
        measure(operation, (sample) => engine.correctIncremental(index, sample % 2 === 0 ? changed : base));
        engine.setData(source);
      }

      if (size === 100_000) {
        const targets = [0, 25_000, 50_000, 75_000, 99_998].map((index) => ({ index, base: source[index] }));
        const changedTargets = targets.map(({ index, base }) => ({ index, base, changed: replacement(base, Math.max(2, base.close + 0.17)) }));
        measure("five-correction-sequence", (sample) => {
          for (let index = 0; index < changedTargets.length; index += 1) {
            const target = changedTargets[index];
            engine.correctIncremental(target.index, (sample + index) % 2 === 0 ? target.changed : target.base);
          }
        });
        engine.setData(source);
      }

      const snapshotSamples = [];
      for (let sample = 0; sample < warmupSamples + measuredSamples; sample += 1) {
        const measurement = computeSnapshot(engine);
        if (sample >= warmupSamples) snapshotSamples.push(measurement.elapsed);
        if (sample === warmupSamples + measuredSamples - 1) outputCount = measurement.count;
        global.gc?.();
      }
      operationSamples.push({ operation: "defensive-snapshot", ...summary(snapshotSamples) });

      const replaySamples = [];
      for (let sample = 0; sample < warmupSamples + measuredSamples; sample += 1) {
        const position = Math.floor(size * (sample % 2 === 0 ? 0.65 : 0.8));
        const started = performance.now();
        engine.setReplayPosition(position);
        const elapsed = performance.now() - started;
        if (sample >= warmupSamples) replaySamples.push(elapsed);
      }
      engine.setReplayPosition(size);
      operationSamples.push({ operation: "replay-prefix-rebuild", ...summary(replaySamples) });
      samplesForSize.push({ kind: settings.kind, settings: { ...settings }, outputCount, operations: operationSamples });
      engine.dispose();
      global.gc?.();
    }
    mutations.push({ size, warmupSamples, samplesPerOperation: measuredSamples, transformations: samplesForSize });
  }
}

console.log(JSON.stringify({
  status: "measured",
  note: "Initial and mutation distributions use warmed p50/p95 samples. Incremental methods return deltas; defensive snapshot copying is timed separately. Source insertion/prepending and 1m historical correction are omitted from this bounded run. Node heap, external, ArrayBuffer, RSS, and process high-water RSS are separate values and are not additive.",
  warmupSamples,
  samplesPerOperation: measuredSamples,
  initial,
  mutations,
  finalMemory: memory(),
}, null, 2));
