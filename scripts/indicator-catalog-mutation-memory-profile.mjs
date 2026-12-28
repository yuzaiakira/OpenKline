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
  return {
    heapUsedBytes: value.heapUsed,
    heapTotalBytes: value.heapTotal,
    externalBytes: value.external,
    arrayBuffersBytes: value.arrayBuffers,
    rssBytes: value.rss,
    peakRssBytes: process.resourceUsage().maxRSS * 1024,
  };
}
function readPublicSnapshot(instance) {
  const readStarted = performance.now();
  const snapshot = instance.getResult();
  const pointCount = snapshot.outputs.reduce((total, output) => total + output.points.length, 0);
  if (snapshot.outputs.length === 0) throw new Error(`Public result is unexpectedly empty for ${instance.id}`);
  return { pointCount, elapsedMs: performance.now() - readStarted, memoryWhileSnapshotAlive: sampleMemory() };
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
const middleIndex = Math.floor(input.length / 2);
const middle = input[middleIndex];
const nearEndIndex = Math.max(0, input.length - 10);
const nearEnd = input[nearEndIndex];
if (latest === undefined || middle === undefined || nearEnd === undefined) throw new Error("Benchmark input is unexpectedly empty");
function replacement(source, delta) { return { ...source, close: source.close + delta, high: Math.max(source.high, source.close + delta) }; }
function appended(source, offset, delta = 0.01) {
  const close = source.close + delta;
  return { ...source, time: source.time + 60_000 * offset, close, high: Math.max(source.open, close) + 1, low: Math.min(source.open, close) - 1 };
}
function insertionOperation() {
  const left = input[Math.max(0, middleIndex - 1)];
  const right = input[Math.min(input.length - 1, middleIndex)];
  return [{ kind: "historical-insertion", candle: { time: Math.floor((left.time + right.time) / 2), open: right.open, high: right.high, low: right.low, close: right.close, volume: right.volume } }];
}
const operationsFor = new Map([
  ["replacement", () => [{ kind: "replacement", candle: replacement(latest, 0.01) }]],
  ["repeated-replacement", () => [0.01, 0.02, -0.015, 0.03, 0].map((delta) => ({ kind: "replacement", candle: replacement(latest, delta) }))],
  ["append", () => [{ kind: "append", candle: appended(latest, 1) }]],
  ["repeated-append", () => Array.from({ length: 5 }, (_value, index) => ({ kind: "append", candle: appended(latest, index + 1, (index + 1) / 100) }))],
  ["historical-correction-end", () => [{ kind: "historical-correction", candle: replacement(nearEnd, 0.01) }]],
  ["historical-correction-middle", () => [{ kind: "historical-correction", candle: replacement(middle, 0.01) }]],
  ["historical-correction", () => [{ kind: "historical-correction", candle: replacement(middle, 0.01) }]],
  ["historical-insertion", insertionOperation],
  ["parameter-update", () => []],
  ["mixed", () => [
    { kind: "replacement", candle: replacement(latest, 0.01) },
    { kind: "append", candle: appended(latest, 1) },
    { kind: "replacement", candle: appended(latest, 1, 0.02) },
    { kind: "historical-correction", candle: replacement(middle, 0.01) },
    ...insertionOperation(),
    { kind: "append", candle: appended(latest, 2, 0.03) },
  ]],
  ["initial", () => []],
  ["public-result", () => []],
]);
const mutations = [];
const selectedCases = process.env.OPENKLINE_MUTATION_CASES?.split(",").filter(Boolean);
const requestedCases = selectedCases ?? ["replacement", "append", "historical-correction"];
const unknownCases = requestedCases.filter((name) => !operationsFor.has(name));
if (unknownCases.length > 0) throw new Error(`Unknown mutation scenario: ${unknownCases.join(", ")}`);
const gcEach = process.env.OPENKLINE_MUTATION_GC_EACH === "1";
for (const name of requestedCases) {
  if (name === "parameter-update") {
    const started = performance.now();
    for (const instance of instances) {
      const parameters = paramsFor(instance.id, input);
      const definition = registry.getMetadata(instance.id).parameters[0];
      if (definition === undefined) continue;
      const current = parameters[definition.name];
      let next = current;
      if (definition.name === "anchorTime") next = input[Math.floor(input.length / 2)]?.time ?? current;
      else if (definition.type === "boolean") next = current !== true;
      else if (definition.type === "enum") {
        const values = definition.values ?? [];
        const index = values.indexOf(String(current));
        next = values[(index + 1) % values.length] ?? current;
      } else if (definition.type === "integer") {
        const number = typeof current === "number" ? current : definition.min ?? 1;
        next = definition.max !== undefined && number >= definition.max ? Math.max(definition.min ?? 1, number - 1) : number + 1;
      } else if (definition.type === "number") {
        const number = typeof current === "number" ? current : definition.min ?? 1;
        const candidate = number + 0.25;
        next = definition.max !== undefined && candidate > definition.max ? Math.max(definition.min ?? 0, number - 0.25) : candidate;
      }
      instance.setParameters({ ...parameters, [definition.name]: next });
    }
    const elapsedMs = performance.now() - started;
    collect();
    mutations.push({ name, elapsedMs: Number(elapsedMs.toFixed(3)), memoryAfterForcedGc: sampleMemory() });
    continue;
  }
  if (name === "public-result") {
    const started = performance.now();
    let materializationMs = 0;
    let snapshotPointCount = 0;
    let peakPublicMemory = sampleMemory();
    for (const instance of instances) {
      const read = readPublicSnapshot(instance);
      materializationMs += read.elapsedMs;
      snapshotPointCount += read.pointCount;
      const current = read.memoryWhileSnapshotAlive;
      if (current.heapUsedBytes > peakPublicMemory.heapUsedBytes) peakPublicMemory = current;
      collect();
    }
    collect();
    mutations.push({ name, elapsedMs: Number((performance.now() - started).toFixed(3)), materializationMs: Number(materializationMs.toFixed(3)), snapshotPointCount, peakPublicMemory, memoryAfterForcedGc: sampleMemory() });
    continue;
  }
  const operations = operationsFor.get(name)();
  const started = performance.now();
  for (const operation of operations) {
    for (const instance of instances) {
      if (verbose) console.log(JSON.stringify({ type: "mutation-start", mutation: name, operation: operation.kind, indicatorId: instance.id }));
      // Capture ownership identities only in verbose diagnostics. The ordinary
      // path must not retain prior output generations while corrections run.
      const beforePoints = verbose ? instance.result?.outputs.map((output) => output.points) : undefined;
      instance.update(operation.candle);
      if (gcEach) collect();
      if (verbose) {
        const afterPoints = instance.result?.outputs.map((output) => output.points);
        console.log(JSON.stringify({
          type: "mutation-instance",
          mutation: name,
          operation: operation.kind,
          indicatorId: instance.id,
          pointArraysReplaced: beforePoints?.filter((points, index) => points !== afterPoints?.[index]).length ?? 0,
          outputLengths: afterPoints?.map((points) => points.length) ?? [],
          memory: sampleMemory(),
        }));
      }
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
