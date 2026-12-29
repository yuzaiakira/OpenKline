#!/usr/bin/env node
import { performance } from "node:perf_hooks";
import { FinancialTransformationEngine, transformFinancialData } from "../dist/src/experimental/financial-transformations.js";

const sizes = [1_000, 10_000, 100_000, 1_000_000];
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

const initial = [];
const mutations = [];
for (const size of sizes) {
  const source = candles(size);
  for (const settings of definitions) {
    global.gc?.();
    const before = memory();
    const started = performance.now();
    let result = transformFinancialData(source, settings);
    const elapsedMs = performance.now() - started;
    const after = memory();
    initial.push({ size, kind: settings.kind, settings: { ...settings }, elapsedMs: Number(elapsedMs.toFixed(2)), outputCount: result.elements.length, before, after });
    result = undefined;
    global.gc?.();
  }
  if (size <= 100_000) {
    const mutationSamples = [];
    for (const settings of definitions) {
      const engine = new FinancialTransformationEngine(settings);
      engine.setData(source);
      const latest = source.at(-1);
      if (latest === undefined) continue;
      for (const [operation, mutate] of [
        ["replace", (index) => engine.replaceLatest({ ...latest, close: latest.close + 0.5, high: Math.max(latest.high, latest.close + 0.5) })],
        ["append", () => engine.append({ ...latest, time: latest.time + 60_000 })],
        ["middle-correction", () => engine.correct(Math.floor(size / 2), { ...source[Math.floor(size / 2)], close: source[Math.floor(size / 2)].close + 0.25, high: source[Math.floor(size / 2)].high + 0.25 })],
      ]) {
        const samples = [];
        for (let sample = 0; sample < 3; sample += 1) {
          const begin = performance.now();
          mutate(sample);
          samples.push(performance.now() - begin);
          if (operation === "replace") engine.replaceLatest(latest);
          else if (operation === "append") engine.setData(source);
          else engine.setData(source);
        }
        mutationSamples.push({ operation, kind: settings.kind, p50Ms: Number(percentile(samples, 0.5).toFixed(2)), p95Ms: Number(percentile(samples, 0.95).toFixed(2)), outputCount: engine.getResult().elements.length });
      }
      engine.dispose();
    }
    mutations.push({ size, samples: mutationSamples });
    global.gc?.();
  }
}

console.log(JSON.stringify({ status: "measured", note: "Synchronous transforms are timed as whole operations. heapUsed is JS heap; external and arrayBuffers are reported separately and are not additive. RSS is process memory, and peak RSS is a process-wide high-water mark.", initial, mutations }, null, 2));
