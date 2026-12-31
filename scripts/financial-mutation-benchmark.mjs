#!/usr/bin/env node
import { performance } from "node:perf_hooks";
import { getHeapStatistics } from "node:v8";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { FinancialTransformationEngine } from "../dist/src/experimental/financial-transformations.js";

const sizes = (process.env.OPENKLINE_MUTATION_BENCH_SIZES ?? "1000,10000,100000,1000000")
  .split(",").map(Number).filter((value) => Number.isSafeInteger(value) && value > 0);
const requestedSamples = Number(process.env.OPENKLINE_MUTATION_BENCH_SAMPLES ?? 30);
const warmups = 3;
const allDefinitions = [
  { id: "renko-fixed", kind: "renko", brickSize: 0.75, reversalBricks: 2, showDeveloping: true },
  { id: "renko-atr", kind: "renko", brickSize: "atr", atrPeriod: 14, source: "high-low" },
  { id: "kagi", kind: "kagi", reversal: 1.5, reversalMode: "absolute", source: "high-low" },
  { id: "line-break", kind: "line-break", lineCount: 3 },
  { id: "point-and-figure", kind: "point-and-figure", boxSize: 0.5, reversalBoxes: 3, source: "high-low" },
  { id: "range-bars", kind: "range-bars", range: 1.25, showDeveloping: true },
];
const selectedSetting = process.env.OPENKLINE_MUTATION_BENCH_SETTING;
const definitions = selectedSetting === undefined || selectedSetting === ""
  ? allDefinitions
  : allDefinitions.filter((definition) => definition.id === selectedSetting);
if (definitions.length === 0) throw new Error(`Unknown financial benchmark setting: ${selectedSetting}`);

if (process.env.OPENKLINE_MUTATION_BENCH_CHILD !== "1" && sizes.includes(1_000_000)) {
  const script = fileURLToPath(import.meta.url);
  const records = [];
  const childSpecs = [];
  const smallerSizes = sizes.filter((size) => size < 1_000_000);
  if (smallerSizes.length > 0) childSpecs.push({ sizes: smallerSizes.join(","), setting: undefined, isolate: "small-and-medium" });
  for (const definition of allDefinitions) childSpecs.push({ sizes: "1000000", setting: definition.id, isolate: definition.id });
  const childSummaries = [];
  for (const spec of childSpecs) {
    const child = spawnSync(process.execPath, ["--expose-gc", "--max-old-space-size=4096", script], {
      encoding: "utf8",
      maxBuffer: 32 * 1024 * 1024,
      env: {
        ...process.env,
        OPENKLINE_MUTATION_BENCH_CHILD: "1",
        OPENKLINE_MUTATION_BENCH_SIZES: spec.sizes,
        ...(spec.setting === undefined ? { OPENKLINE_MUTATION_BENCH_SETTING: "" } : { OPENKLINE_MUTATION_BENCH_SETTING: spec.setting }),
      },
    });
    if (child.status !== 0) throw new Error(`Financial mutation child ${spec.isolate} failed: ${(child.stderr ?? "").slice(-5000)}`);
    const report = JSON.parse(child.stdout);
    records.push(...report.results.map((item) => ({ ...item, processIsolation: spec.isolate })));
    childSummaries.push({ processIsolation: spec.isolate, finalMemory: report.finalMemory, heapLimitMiB: report.heapLimitMiB });
  }
  process.stdout.write(`${JSON.stringify({
    status: "measured",
    node: process.version,
    processIsolation: childSummaries,
    note: "Each million-candle transformation configuration ran in its own Node process with the established 4096 MiB heap ceiling. Smaller sizes ran together in a child process. Results are transformation-engine timings, not chart rendering.",
    results: records,
  }, null, 2)}\n`);
  process.exit(0);
}

function makeCandles(count) {
  const result = new Array(count);
  let state = 0x15c0ffee;
  let close = 80;
  const start = Date.UTC(2025, 0, 1);
  for (let index = 0; index < count; index += 1) {
    state = (state * 1_664_525 + 1_013_904_223) >>> 0;
    const change = ((state / 0x1_0000_0000) - 0.497) * 1.4;
    const open = close;
    close = Math.max(2, open + change);
    result[index] = {
      time: start + index * 60_000,
      open,
      high: Math.max(open, close) + 0.2,
      low: Math.min(open, close) - 0.2,
      close,
      volume: 300 + state % 2_000,
    };
  }
  return result;
}

function memory() {
  const value = process.memoryUsage();
  return {
    heapUsedBytes: value.heapUsed,
    externalBytes: value.external,
    arrayBuffersBytes: value.arrayBuffers,
    rssBytes: value.rss,
    peakRssBytes: process.resourceUsage().maxRSS * 1024,
  };
}

function percentile(samples, ratio) {
  const sorted = [...samples].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(sorted.length * ratio) - 1)] ?? 0;
}

function summarize(samples) {
  return {
    sampleCount: samples.length,
    p50Ms: Number(percentile(samples, 0.5).toFixed(3)),
    p95Ms: Number(percentile(samples, 0.95).toFixed(3)),
    maxMs: Number(Math.max(...samples).toFixed(3)),
  };
}

function changedCandle(base, index) {
  const delta = index % 2 === 0 ? 0.11 : -0.11;
  const close = Math.max(2, base.close + delta);
  return { ...base, close, high: Math.max(base.open, close, base.high), low: Math.min(base.open, close, base.low) };
}

function insertionAt(source, position) {
  const index = position === "prepend" ? 0
    : position === "early" ? Math.min(1, source.length)
      : position === "middle" ? Math.floor(source.length / 2)
        : Math.max(0, source.length - 1);
  const before = source[index - 1];
  const after = source[index];
  const time = before === undefined ? after.time - 60_000
    : after === undefined ? before.time + 60_000
      : before.time + Math.floor((after.time - before.time) / 2);
  const close = before?.close ?? after?.open ?? 80;
  return { index, candle: { time, open: close, high: close + 0.3, low: close - 0.3, close, volume: 900 } };
}

const records = [];
for (const size of sizes) {
  const source = makeCandles(size);
  const samples = size >= 1_000_000 ? Math.min(5, requestedSamples) : requestedSamples;
  for (const settings of definitions) {
    const engine = new FinancialTransformationEngine(settings);
    engine.setData(source);
    const initialElementCount = engine.getResult().elements.length;
    const operations = [];
    const reset = () => engine.setData(source);

    const measure = (name, mutate) => {
      const values = [];
      let generatedElementCount = initialElementCount;
      let changedElementCount = 0;
      for (let sample = 0; sample < warmups + samples; sample += 1) {
        reset();
        const started = performance.now();
        const delta = mutate(sample);
        const elapsed = performance.now() - started;
        generatedElementCount = engine.getResult().elements.length;
        changedElementCount = delta.changed.length;
        if (sample >= warmups) values.push(elapsed);
        if (sample % 5 === 0) global.gc?.();
      }
      operations.push({
        operation: name,
        timing: summarize(values),
        changedElementCount,
        generatedElementCount,
      });
    };

    const last = source.at(-1);
    const nextTime = last.time + 60_000;
    measure("append", (sample) => engine.appendIncremental({ ...changedCandle(last, sample), time: nextTime }));
    measure("latest-replacement", (sample) => engine.replaceLatestIncremental(changedCandle(last, sample)));
    for (const [name, index] of [["early-correction", 0], ["middle-correction", Math.floor(size / 2)], ["recent-correction", size - 1]]) {
      measure(name, (sample) => engine.correctIncremental(index, changedCandle(source[index], sample)));
    }
    for (const position of ["early", "middle", "recent", "prepend"]) {
      const insertion = insertionAt(source, position);
      measure(`${position}-insertion`, () => engine.insertIncremental(insertion.index, insertion.candle));
    }
    const snapshotSamples = [];
    for (let sample = 0; sample < warmups + samples; sample += 1) {
      const started = performance.now();
      engine.getResult();
      const elapsed = performance.now() - started;
      if (sample >= warmups) snapshotSamples.push(elapsed);
    }
    operations.push({ operation: "defensive-snapshot", timing: summarize(snapshotSamples), generatedElementCount: initialElementCount });
    records.push({ size, kind: settings.kind, settings, warmups, measuredSamples: samples, initialElementCount, operations, memory: memory() });
    engine.dispose();
    global.gc?.();
  }
}

process.stdout.write(`${JSON.stringify({
  status: "measured",
  node: process.version,
  platform: process.platform,
  arch: process.arch,
  heapLimitMiB: Math.round(getHeapStatistics().heap_size_limit / 1_048_576),
  note: "Mutation timing excludes setData reset and snapshot extraction; each correction/insertion is measured after reset to the deterministic original source. One-million-candle scenarios use five measured samples. This is transformation-engine timing, not chart rendering.",
  results: records,
  finalMemory: memory(),
}, null, 2)}\n`);
