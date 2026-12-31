#!/usr/bin/env node
import { performance } from "node:perf_hooks";
import { builtInDrawingTools } from "../dist/src/drawings/index.js";
import { createTimeAlignedFinancialResult, equivolumeWidths, FinancialDisplayDomain } from "../dist/src/experimental/financial-display-domain.js";
import { FinancialTransformationEngine } from "../dist/src/experimental/financial-transformations.js";
import { hitTestFinancialDrawings, projectFinancialDrawings } from "../dist/src/experimental/financial-drawing-adapter.js";

const sampleCount = Math.max(5, Number(process.env.OPENKLINE_FINANCIAL_DRAWING_SAMPLES ?? 30));
const sourceCount = Math.max(1_000, Number(process.env.OPENKLINE_FINANCIAL_DRAWING_SOURCE_COUNT ?? 10_000));
const source = makeSource(sourceCount);
const domains = makeDomains(source);
const tools = ["trend-line", "horizontal-line", "rectangle", "ellipse", "path", "fibonacci-retracement", "pitchfork", "text", "long-position"]
  .map((type) => builtInDrawingTools.find((tool) => tool.type === type))
  .filter((tool) => tool !== undefined);
const results = [];

for (const { name, domain } of domains) {
  const projection = {
    source,
    domain,
    view: { left: domain.getContentBounds().left, pixelsPerUnit: domain.mode === "time-aligned" ? 1.4 / 60_000 : 1.4, screenLeft: 0 },
    bounds: { left: 0, right: 1_280, top: 0, bottom: 720 },
    yForPrice: (price) => 720 - (price - 50) * 2.6,
    priceForY: (y) => 50 + (720 - y) / 2.6,
  };
  for (const drawingCount of [100, 1_000, 5_000]) {
    const drawings = makeDrawings(drawingCount, tools, domain, source);
    const reference = JSON.stringify(drawings);
    const prepareStart = performance.now();
    const prepared = projectFinancialDrawings(drawings, projection);
    const prepareMs = performance.now() - prepareStart;
    if (JSON.stringify(drawings) !== reference) throw new Error(`${name}/${drawingCount} projection mutated source anchors`);
    if (prepared.renderItems.length + prepared.unavailable.length !== drawings.length) throw new Error(`${name}/${drawingCount} lost drawings during projection`);
    const projectionSamples = measure(sampleCount, () => projectFinancialDrawings(drawings, projection));
    const hitSamples = measure(sampleCount, () => hitTestFinancialDrawings(drawings, 640, 360, 6, projection));
    results.push({
      domain: name,
      sourceCandleCount: source.length,
      financialElementCount: domain.length,
      drawingCount,
      projectedDrawingCount: prepared.renderItems.length,
      unavailableDrawingCount: prepared.unavailable.length,
      setupProjectionMs: round(prepareMs),
      projection: summarize(projectionSamples),
      hitTest: summarize(hitSamples),
    });
  }
}

process.stdout.write(`${JSON.stringify({
  status: "measured",
  node: process.version,
  platform: process.platform,
  arch: process.arch,
  warmups: 5,
  measuredSamples: sampleCount,
  sourceCandleCount: source.length,
  drawingTypes: tools.map((tool) => tool.type),
  method: "Canonical drawing-domain geometry projection and hit testing; timing excludes deterministic fixture construction; source snapshots are checked for mutation.",
  results,
}, null, 2)}\n`);

function makeSource(count) {
  const candles = new Array(count);
  let close = 80;
  const start = Date.UTC(2025, 0, 1);
  for (let index = 0; index < count; index += 1) {
    const open = close;
    close = Math.max(2, open + Math.sin(index / 5.2) * 0.34 + Math.cos(index / 41) * 0.12);
    candles[index] = { time: start + index * 60_000, open, high: Math.max(open, close) + 0.22, low: Math.min(open, close) - 0.22, close, volume: 100 + index % 4_000 };
  }
  return candles;
}

function makeDomains(candles) {
  const timeAligned = createTimeAlignedFinancialResult(candles);
  const domains = [
    { name: "standard", domain: new FinancialDisplayDomain(timeAligned, { mode: "time-aligned" }) },
    { name: "equivolume", domain: new FinancialDisplayDomain(timeAligned, { mode: "variable-width", widths: equivolumeWidths(timeAligned, candles) }) },
  ];
  const settings = [
    { kind: "renko", brickSize: 0.75, reversalBricks: 2, showDeveloping: true },
    { kind: "kagi", reversal: 0.75, reversalMode: "absolute", source: "high-low" },
    { kind: "line-break", lineCount: 3 },
    { kind: "point-and-figure", boxSize: 0.5, reversalBoxes: 3, source: "high-low" },
    { kind: "range-bars", range: 1.25, showDeveloping: true },
  ];
  for (const setting of settings) {
    const engine = new FinancialTransformationEngine(setting);
    domains.push({ name: setting.kind, domain: new FinancialDisplayDomain(engine.setData(candles)) });
    engine.dispose();
  }
  return domains;
}

function makeDrawings(count, availableTools, domain, candles) {
  const drawings = new Array(count);
  for (let index = 0; index < count; index += 1) {
    const tool = availableTools[index % availableTools.length];
    const pointCount = tool.minPoints;
    const points = Array.from({ length: pointCount }, (_value, pointIndex) => {
      const domainIndex = Math.min(domain.length - 1, 10 + ((index * 17 + pointIndex * 19) % Math.max(1, domain.length - 10)));
      const sourceIndex = domain.elements[domainIndex]?.sourceEndIndex ?? Math.min(candles.length - 1, domainIndex);
      const candle = candles[sourceIndex];
      return { time: candle.time, price: candle.close + (pointIndex - (pointCount - 1) / 2) * 0.6 };
    });
    if (tool.type === "long-position" || tool.type === "short-position" || tool.type === "risk-reward") {
      points[1] = { ...points[1], price: points[0].price - 1 };
      points[2] = { ...points[2], price: points[0].price + 2 };
      if (tool.type === "short-position") [points[1], points[2]] = [points[2], points[1]];
    }
    const snapshot = {
      id: `perf-${index}`,
      type: tool.type,
      points,
      style: { ...(tool.settings?.defaultStyle ?? {}), color: "#169c7a", lineWidth: 1.5 },
      inputs: tool.settings?.defaults ?? {},
      text: `Fixture ${index}`,
      zIndex: index,
    };
    tool.validate(snapshot);
    drawings[index] = snapshot;
  }
  return drawings;
}

function measure(samples, operation) {
  for (let index = 0; index < 5; index += 1) operation();
  const values = new Array(samples);
  for (let index = 0; index < samples; index += 1) {
    const start = performance.now();
    operation();
    values[index] = performance.now() - start;
  }
  return values;
}

function summarize(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return { sampleCount: sorted.length, p50Ms: round(sorted[Math.ceil(sorted.length * 0.5) - 1] ?? 0), p95Ms: round(sorted[Math.ceil(sorted.length * 0.95) - 1] ?? 0) };
}

function round(value) { return Number(value.toFixed(3)); }
