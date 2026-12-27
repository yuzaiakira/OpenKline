import { performance } from "node:perf_hooks";
import { createDefaultIndicatorRegistry } from "../dist/src/index.js";
import { builtInIndicatorDefinitions } from "../dist/src/indicators/builtins.js";

const existingIds = [
  "SMA", "EMA", "RSI", "MACD", "BOLLINGER_BANDS", "ATR", "STOCHASTIC", "VWAP",
  "ANCHORED_VWAP", "ROC", "CCI", "WILLIAMS_R", "OBV", "MFI", "ADX",
  "DONCHIAN_CHANNELS", "KELTNER_CHANNELS",
];
const newIds = [
  "WMA", "RMA", "DEMA", "TEMA", "HMA", "SUPERTREND", "AROON", "STOCH_RSI",
  "CMO", "TRIX", "CMF", "BOLLINGER_BAND_WIDTH",
];
const registry = createDefaultIndicatorRegistry();
const candleCounts = (process.env.OPENKLINE_INDICATOR_SIZES ?? "10000,100000,1000000")
  .split(",").map((value) => Number(value.trim())).filter((value) => Number.isSafeInteger(value) && value > 0);
const repeatCount = Number(process.env.OPENKLINE_INDICATOR_REPEATS ?? 3);
const skipExpandedAtMillion = process.env.OPENKLINE_INDICATOR_SKIP_EXPANDED_1M === "1";
const periodOverrideRaw = process.env.OPENKLINE_INDICATOR_PERIOD;
const periodOverride = periodOverrideRaw === undefined ? undefined : Number(periodOverrideRaw);

function makeCandles(count) {
  const start = Date.UTC(2026, 0, 1);
  return Array.from({ length: count }, (_value, index) => {
    const close = 100 + Math.sin(index / 23) * 4 + Math.cos(index / 97) * 1.7 + index / count;
    const open = close - Math.sin(index / 5) * 0.6;
    return { time: start + index * 60_000, open, high: Math.max(open, close) + 1, low: Math.min(open, close) - 1, close, volume: 1_000 + index % 20_000 };
  });
}

function percentile(samples, ratio) {
  const sorted = [...samples].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * ratio) - 1))] ?? 0;
}

function summarize(samples) {
  return {
    p50Ms: Number(percentile(samples, 0.5).toFixed(3)),
    p95Ms: Number(percentile(samples, 0.95).toFixed(3)),
    samplesMs: samples.map((value) => Number(value.toFixed(3))),
  };
}

function collectGarbage() {
  globalThis.gc?.();
}

function parametersFor(id, data) {
  if (id === "ANCHORED_VWAP") return { anchorTime: data[0]?.time ?? Date.UTC(2026, 0, 1), priceSource: "typical" };
  return Object.fromEntries(registry.getMetadata(id).parameters.map((parameter) => {
    const defaultValue = parameter.defaultValue ?? parameter.values?.[0] ?? parameter.min ?? 14;
    const mayOverridePeriod = parameter.name === "period"
      && periodOverride !== undefined
      && Number.isSafeInteger(periodOverride)
      && periodOverride > 0
      && (parameter.min === undefined || periodOverride >= parameter.min)
      && (parameter.max === undefined || periodOverride <= parameter.max);
    return [parameter.name, mayOverridePeriod ? periodOverride : defaultValue];
  }));
}

function calculateWorkload(data, ids) {
  collectGarbage();
  const heapBefore = process.memoryUsage().heapUsed;
  const instances = ids.map((id) => registry.create(id, parametersFor(id, data)));
  const started = performance.now();
  for (const instance of instances) instance.setInput(data);
  const calculationMs = performance.now() - started;
  const outputs = ids.reduce((total, id) => total + registry.getMetadata(id).outputs.length, 0);
  for (const instance of instances) instance.dispose();
  return { calculationMs, outputCount: outputs, heapBefore };
}

function updateWorkload(data, ids, kind) {
  const instances = ids.map((id) => registry.create(id, parametersFor(id, data)));
  for (const instance of instances) instance.setInput(data);
  const middleIndex = Math.floor(data.length / 2);
  const nextTime = data.at(-1).time + 60_000;
  const source = kind === "correction" ? data[middleIndex] : data.at(-1);
  const candle = { ...source, close: source.close + 0.001, high: source.high + 0.001, ...(kind === "append" ? { time: nextTime } : {}) };
  const started = performance.now();
  for (const instance of instances) {
    const indicatorStarted = performance.now();
    if (verboseMutations) console.log(JSON.stringify({ type: "mutation-start", workloadId: instance.id, mutation: kind }));
    instance.update(candle);
    if (verboseMutations) console.log(JSON.stringify({ type: "mutation-step", workloadId: instance.id, mutation: kind, elapsedMs: Number((performance.now() - indicatorStarted).toFixed(3)) }));
  }
  const elapsed = performance.now() - started;
  for (const instance of instances) instance.dispose();
  return elapsed;
}

const workloads = [
  { name: "existing-17", ids: existingIds },
  { name: "new-12", ids: newIds },
  { name: "expanded-29", ids: builtInIndicatorDefinitions.map((definition) => definition.metadata.id) },
].filter((workload) => process.env.OPENKLINE_INDICATOR_WORKLOAD === undefined || process.env.OPENKLINE_INDICATOR_WORKLOAD === workload.name);
const verboseMutations = process.env.OPENKLINE_INDICATOR_VERBOSE_MUTATIONS === "1";
console.log(JSON.stringify({ type: "environment", node: process.version, platform: process.platform, arch: process.arch, gcAvailable: typeof globalThis.gc === "function", periodOverride: periodOverride ?? null }));

for (const count of candleCounts) {
  const data = makeCandles(count);
  const repeats = count === 1_000_000 ? 1 : repeatCount;
  for (const workload of workloads) {
    if (count === 1_000_000 && workload.name === "expanded-29" && skipExpandedAtMillion) {
      console.log(JSON.stringify({ type: "skipped", candleCount: count, workload: workload.name, reason: "OPENKLINE_INDICATOR_SKIP_EXPANDED_1M=1; this combined workload previously exceeded the Node heap limit." }));
      continue;
    }
    const samples = [];
    let outputCount = 0;
    let heapBefore = 0;
    for (let iteration = 0; iteration < repeats; iteration += 1) {
      const sample = calculateWorkload(data, workload.ids);
      samples.push(sample.calculationMs);
      outputCount = sample.outputCount;
      heapBefore = sample.heapBefore;
      collectGarbage();
    }
    console.log(JSON.stringify({
      type: "initial",
      candleCount: count,
      workload: workload.name,
      indicatorCount: workload.ids.length,
      outputCount,
      periodOverride: periodOverride ?? null,
      initialCalculation: summarize(samples),
      heapBeforeBytes: heapBefore,
      heapAfterDisposeBytes: process.memoryUsage().heapUsed,
    }));
  }
  if (count === 100_000) {
    for (const workload of workloads) {
      for (const kind of ["append", "replacement", "correction"]) {
        const samples = [];
        for (let iteration = 0; iteration < 2; iteration += 1) samples.push(updateWorkload(data, workload.ids, kind));
        console.log(JSON.stringify({ type: "incremental", candleCount: count, workload: workload.name, mutation: kind, timing: summarize(samples) }));
      }
    }
  }
  if (count === 1_000_000) {
    for (const id of ["EMA", "SUPERTREND", "STOCH_RSI", "CMF", "BOLLINGER_BAND_WIDTH"]) {
      const sample = calculateWorkload(data, [id]);
      collectGarbage();
      console.log(JSON.stringify({
        type: "representative",
        candleCount: count,
        indicatorId: id,
        outputCount: sample.outputCount,
        initialCalculationMs: Number(sample.calculationMs.toFixed(3)),
        heapBeforeBytes: sample.heapBefore,
        heapAfterDisposeBytes: process.memoryUsage().heapUsed,
      }));
    }
  }
}
console.log(JSON.stringify({ type: "complete", measurement: "Synchronous registry create plus setInput calculation. Output reads are excluded. Append/replacement/correction are timed after initialization; no rendering, completed paint, or GPU timing is included." }));
