import { mkdir, writeFile } from "node:fs/promises";
import { performance } from "node:perf_hooks";
import { DrawingEngine } from "../dist/src/drawings/engine.js";

const outputPath = "artifacts/performance-high-scale/drawing-hit-test-benchmark.json";
const bounds = { left: 0, right: 920, top: 0, bottom: 560 };
const converter = {
  xForTime: (time) => time,
  yForPrice: (price) => 560 - price,
  timeForX: (x) => x,
  priceForY: (y) => 560 - y,
};

function percentile(samples, ratio) {
  const sorted = [...samples].sort((left, right) => left - right);
  return Number((sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * ratio) - 1))] ?? 0).toFixed(4));
}

function referenceHitTest(engine, x, y) {
  const candidates = engine.getAll().reverse();
  for (const drawing of candidates) {
    if (drawing.style.visible === false) continue;
    const pointIndex = drawing.points.findIndex((point) => Math.hypot(x - converter.xForTime(point.time), y - converter.yForPrice(point.price)) <= 6);
    if (pointIndex >= 0) return { id: drawing.id, pointIndex };
    if (engine.getTool(drawing.type).hitTest(drawing, x, y, converter, bounds, 6) >= 0) return { id: drawing.id, pointIndex: null };
  }
  return null;
}

function makeEngine(count, dense) {
  let seed = 0x7182f3;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x1_0000_0000;
  };
  const engine = new DrawingEngine();
  const types = ["trend-line", "ray", "extended-line", "horizontal-line", "vertical-line", "rectangle"];
  for (let index = 0; index < count; index += 1) {
    const type = types[index % types.length];
    const overlaps = dense && index < Math.min(100, count);
    const offscreen = !overlaps && index % 3 === 0;
    const baseTime = overlaps ? 440 + random() * 20 : offscreen ? 1_100 + random() * 500 : 20 + random() * 880;
    const basePrice = overlaps ? 270 + random() * 20 : 20 + random() * 520;
    const secondTime = overlaps ? 440 + random() * 30 : offscreen ? 1_200 + random() * 600 : 20 + random() * 880;
    const secondPrice = overlaps ? 270 + random() * 30 : 20 + random() * 520;
    engine.create(type, {
      id: `hit-${index}`,
      zIndex: index,
      style: { visible: index % 19 !== 0 },
      points: type === "horizontal-line"
        ? [{ time: Math.round(baseTime), price: basePrice }]
        : type === "vertical-line"
          ? [{ time: Math.round(baseTime), price: basePrice }]
          : [{ time: Math.round(baseTime), price: basePrice }, { time: Math.round(secondTime), price: secondPrice }],
    });
  }
  return engine;
}

const results = [];
for (const drawings of [100, 1_000, 5_000]) {
  for (const dense of [false, true]) {
    const engine = makeEngine(drawings, dense);
    const randomQueries = Array.from({ length: 180 }, (_, index) => dense
      ? { x: 450 + (index % 17) - 8, y: 280 + ((index * 13) % 17) - 8 }
      : { x: (index * 137) % 920, y: (index * 79) % 560 });
    const equivalenceChecks = randomQueries.slice(0, 80).every((query) => JSON.stringify(engine.hitTest(query.x, query.y, converter, bounds)) === JSON.stringify(referenceHitTest(engine, query.x, query.y)));
    if (!equivalenceChecks) throw new Error(`Cached and reference hit testing differ at ${drawings} drawings (${dense ? "dense" : "distributed"}).`);

    for (const query of randomQueries.slice(0, 30)) engine.hitTest(query.x, query.y, converter, bounds);
    const cachedSamples = [];
    const referenceSamples = [];
    for (const query of randomQueries) {
      let started = performance.now();
      engine.hitTest(query.x, query.y, converter, bounds);
      cachedSamples.push(performance.now() - started);
      started = performance.now();
      referenceHitTest(engine, query.x, query.y);
      referenceSamples.push(performance.now() - started);
    }
    results.push({
      drawings,
      scenario: dense ? "dense-overlap" : "distributed-offscreen",
      queries: randomQueries.length,
      referenceEquivalent: equivalenceChecks,
      cachedP50Ms: percentile(cachedSamples, 0.5),
      cachedP95Ms: percentile(cachedSamples, 0.95),
      legacyReferenceP50Ms: percentile(referenceSamples, 0.5),
      legacyReferenceP95Ms: percentile(referenceSamples, 0.95),
      sampledHitCount: randomQueries.reduce((total, query) => total + (engine.hitTest(query.x, query.y, converter, bounds) === null ? 0 : 1), 0),
    });
  }
  const engine = makeEngine(drawings, false);
  const noHitQueries = Array.from({ length: 180 }, (_, index) => ({ x: -2_000 - (index % 13), y: 1_500 + (index % 11) }));
  const noHitEquivalenceChecks = noHitQueries.every((query) =>
    engine.hitTest(query.x, query.y, converter, bounds) === null
    && referenceHitTest(engine, query.x, query.y) === null,
  );
  if (!noHitEquivalenceChecks) throw new Error(`No-hit reference queries produced a hit at ${drawings} drawings.`);
  for (const query of noHitQueries.slice(0, 30)) engine.hitTest(query.x, query.y, converter, bounds);
  const cachedSamples = [];
  const referenceSamples = [];
  for (const query of noHitQueries) {
    let started = performance.now();
    engine.hitTest(query.x, query.y, converter, bounds);
    cachedSamples.push(performance.now() - started);
    started = performance.now();
    referenceHitTest(engine, query.x, query.y);
    referenceSamples.push(performance.now() - started);
  }
  results.push({
    drawings,
    scenario: "worst-case-no-hit-offscreen",
    queries: noHitQueries.length,
    referenceEquivalent: noHitEquivalenceChecks,
    cachedP50Ms: percentile(cachedSamples, 0.5),
    cachedP95Ms: percentile(cachedSamples, 0.95),
    legacyReferenceP50Ms: percentile(referenceSamples, 0.5),
    legacyReferenceP95Ms: percentile(referenceSamples, 0.95),
    sampledHitCount: 0,
  });
}

const report = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  runtime: process.version,
  method: "DrawingEngine.hitTest compared with the previous getAll().reverse() defensive-snapshot reference; deterministic distributed, overlap, and guaranteed offscreen no-hit queries",
  resourceLimit: "5,000 drawings per engine; no Canvas2D frame or GPU timing is included",
  results,
};
await mkdir("artifacts/performance-high-scale", { recursive: true });
await writeFile(outputPath, `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify(report, null, 2));
