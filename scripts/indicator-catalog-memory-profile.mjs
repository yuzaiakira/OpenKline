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
const workloads = new Map([
  ["existing-17", existingIds],
  ["new-12", newIds],
  ["expanded-29", builtInIndicatorDefinitions.map((definition) => definition.metadata.id)],
]);
const count = Number(process.env.OPENKLINE_MEMORY_CANDLES ?? "1000000");
const workloadName = process.env.OPENKLINE_MEMORY_WORKLOAD ?? "expanded-29";
const ids = workloads.get(workloadName);
if (!Number.isSafeInteger(count) || count < 1 || ids === undefined) {
  throw new Error("Use OPENKLINE_MEMORY_CANDLES=<positive integer> and workload existing-17, new-12, or expanded-29");
}
const registry = createDefaultIndicatorRegistry();
const outputCount = ids.reduce((total, id) => total + registry.getMetadata(id).outputs.length, 0);

function makeCandles(length) {
  const start = Date.UTC(2026, 0, 1);
  return Array.from({ length }, (_value, index) => {
    const close = 100 + Math.sin(index / 23) * 4 + Math.cos(index / 97) * 1.7 + index / length;
    const open = close - Math.sin(index / 5) * 0.6;
    return { time: start + index * 60_000, open, high: Math.max(open, close) + 1, low: Math.min(open, close) - 1, close, volume: 1_000 + index % 20_000 };
  });
}

function memory() {
  const current = process.memoryUsage();
  return {
    heapUsedBytes: current.heapUsed,
    heapTotalBytes: current.heapTotal,
    externalBytes: current.external,
    arrayBuffersBytes: current.arrayBuffers,
    rssBytes: current.rss,
    peakRssBytes: process.resourceUsage().maxRSS * 1024,
  };
}

function collect() {
  if (typeof globalThis.gc === "function") globalThis.gc();
}

collect();
const candles = makeCandles(count);
collect();
const before = memory();
const instances = ids.map((id) => registry.create(id, Object.fromEntries(registry.getMetadata(id).parameters.map((parameter) => [
  parameter.name,
  parameter.defaultValue ?? parameter.values?.[0] ?? parameter.min ?? 14,
]))));
const steps = [];
const started = performance.now();
for (let index = 0; index < instances.length; index += 1) {
  const itemStarted = performance.now();
  instances[index].setInput(candles);
  steps.push({ index: index + 1, id: instances[index].id, elapsedMs: Number((performance.now() - itemStarted).toFixed(3)), memory: memory() });
}
const initializedMs = performance.now() - started;
collect();
const retained = memory();
console.log(JSON.stringify({
  type: "retained-workload",
  node: process.version,
  platform: process.platform,
  arch: process.arch,
  gcAvailable: typeof globalThis.gc === "function",
  workload: workloadName,
  candleCount: count,
  instanceCount: instances.length,
  outputCount,
  outputPointCount: count * outputCount,
  initializedMs: Number(initializedMs.toFixed(3)),
  before,
  retainedAfterForcedGc: retained,
  perInstance: steps,
}));

for (const instance of instances) instance.dispose();
collect();
collect();
console.log(JSON.stringify({ type: "after-disposal-with-source-retained", memory: memory() }));
instances.length = 0;
collect();
collect();
console.log(JSON.stringify({ type: "after-disposal-and-instance-release-with-source-retained", memory: memory() }));
