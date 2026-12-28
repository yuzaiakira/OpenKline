import { performance } from "node:perf_hooks";
import { createDefaultIndicatorRegistry } from "../dist/src/index.js";
import { builtInIndicatorDefinitions } from "../dist/src/indicators/builtins.js";

const count = Number(process.env.OPENKLINE_MUTATION_CANDLES ?? "100000");
const registry = createDefaultIndicatorRegistry();
const requestedIds = process.env.OPENKLINE_MUTATION_INDICATORS?.split(",").map((id) => id.trim().toUpperCase()).filter(Boolean);
const allIds = builtInIndicatorDefinitions.map((definition) => definition.metadata.id);
const ids = requestedIds === undefined ? allIds : allIds.filter((id) => requestedIds.includes(id));
if (!Number.isSafeInteger(count) || count < 1) throw new Error("OPENKLINE_MUTATION_CANDLES must be a positive integer");
if (requestedIds !== undefined && ids.length !== requestedIds.length) throw new Error("OPENKLINE_MUTATION_INDICATORS contains an unknown or duplicate indicator id");

function makeCandles(length) {
  const start = Date.UTC(2026, 0, 1);
  return Array.from({ length }, (_value, index) => {
    const close = 100 + Math.sin(index / 23) * 4 + Math.cos(index / 97) * 1.7 + index / length;
    const open = close - Math.sin(index / 5) * 0.6;
    return { time: start + index * 60_000, open, high: Math.max(open, close) + 1, low: Math.min(open, close) - 1, close, volume: 1_000 + index % 20_000 };
  });
}

function paramsFor(id, input) {
  if (id === "ANCHORED_VWAP") return { anchorTime: input[0]?.time ?? 0, priceSource: "typical" };
  return Object.fromEntries(registry.getMetadata(id).parameters.map((parameter) => [
    parameter.name,
    parameter.defaultValue ?? parameter.values?.[0] ?? parameter.min ?? 14,
  ]));
}

function collect() { globalThis.gc?.(); }
function sampleMemory() {
  const value = process.memoryUsage();
  return { heapUsedBytes: value.heapUsed, rssBytes: value.rss, peakRssBytes: process.resourceUsage().maxRSS * 1024 };
}

collect();
const input = makeCandles(count);
const instances = ids.map((id) => registry.create(id, paramsFor(id, input)));
const initializeStart = performance.now();
for (const instance of instances) instance.setInput(input);
const initializeMs = performance.now() - initializeStart;
collect();
const retained = sampleMemory();
const verbose = process.env.OPENKLINE_MUTATION_VERBOSE === "1";
if (verbose) console.log(JSON.stringify({ type: "retained-before-mutation", memory: retained }));

const latest = input.at(-1);
const middle = input[Math.floor(input.length / 2)];
if (latest === undefined || middle === undefined) throw new Error("Benchmark input is unexpectedly empty");
const cases = [
  ["replacement", { ...latest, close: latest.close + 0.01, high: latest.high + 0.01 }],
  ["append", { ...latest, time: latest.time + 60_000 }],
  ["historical-correction", { ...middle, close: middle.close + 0.01, high: middle.high + 0.01 }],
];
const mutations = [];
const selectedCases = process.env.OPENKLINE_MUTATION_CASES?.split(",").filter(Boolean);
const mutationCases = selectedCases === undefined ? cases : cases.filter(([name]) => selectedCases.includes(name));
const gcEach = process.env.OPENKLINE_MUTATION_GC_EACH === "1";
for (const [name, candle] of mutationCases) {
  const started = performance.now();
  for (const instance of instances) {
    if (verbose) console.log(JSON.stringify({ type: "mutation-start", mutation: name, indicatorId: instance.id }));
    const beforePoints = instance.result?.outputs.map((output) => output.points);
    instance.update(candle);
    if (gcEach) collect();
    if (verbose) {
      const afterPoints = instance.result?.outputs.map((output) => output.points);
      console.log(JSON.stringify({
        type: "mutation-instance",
        mutation: name,
        indicatorId: instance.id,
        pointArraysReplaced: beforePoints?.filter((points, index) => points !== afterPoints?.[index]).length ?? 0,
        outputLengths: afterPoints?.map((points) => points.length) ?? [],
        memory: sampleMemory(),
      }));
    }
  }
  const elapsedMs = performance.now() - started;
  collect();
  mutations.push({ name, elapsedMs: Number(elapsedMs.toFixed(3)), memoryAfterForcedGc: sampleMemory() });
}

console.log(JSON.stringify({
  type: "indicator-mutation-memory-profile",
  node: process.version,
  platform: process.platform,
  arch: process.arch,
  gcAvailable: typeof globalThis.gc === "function",
  candleCount: count,
  instanceCount: instances.length,
  outputPointCount: count * ids.reduce((sum, id) => sum + registry.getMetadata(id).outputs.length, 0),
  initializationMs: Number(initializeMs.toFixed(3)),
  retainedAfterForcedGc: retained,
  mutations,
}));
for (const instance of instances) instance.dispose();
collect();
collect();
console.log(JSON.stringify({ type: "after-disposal-source-retained", memory: sampleMemory() }));
