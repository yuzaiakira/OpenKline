import assert from "node:assert/strict";
import test from "node:test";
import { builtInDrawingTools, type DrawingGeometry, type DrawingSnapshot } from "../src/drawings/index.js";
import { FinancialTransformationEngine, type FinancialTransformationSettings } from "../src/experimental/financial-transformations.js";
import { createTimeAlignedFinancialResult, equivolumeWidths, FinancialDisplayDomain } from "../src/experimental/financial-display-domain.js";
import { getFinancialDrawingTool, hitTestFinancialDrawings, projectFinancialDrawings } from "../src/experimental/financial-drawing-adapter.js";
import type { Candle } from "../src/types.js";

const startTime = Date.UTC(2026, 0, 1);

function makeSource(): Candle[] {
  return Array.from({ length: 160 }, (_value, index) => {
    const close = 100 + Math.sin(index / 3.8) * 9 + Math.cos(index / 13) * 5 + index * 0.035;
    const open = close - Math.cos(index / 2.7) * 1.1;
    return { time: startTime + index * 60_000, open, high: Math.max(open, close) + 1.4, low: Math.min(open, close) - 1.3, close, volume: 100 + index * 7 };
  });
}

function snapshotFor(tool: typeof builtInDrawingTools[number], source: readonly Candle[], domain: FinancialDisplayDomain, id: string): DrawingSnapshot {
  const minimum = tool.minPoints;
  const mappedSourceIndices = domain.elements.map((element) => element.sourceEndIndex);
  const points = Array.from({ length: minimum }, (_value, index) => {
    const sourceIndex = mappedSourceIndices[(15 + index * 7) % mappedSourceIndices.length] ?? 0;
    const candle = source[sourceIndex]!;
    return { time: candle.time, price: candle.close + index * 0.55 };
  });
  if (tool.type === "long-position" || tool.type === "short-position" || tool.type === "risk-reward") {
    const entry = points[0]!;
    points[1] = { ...points[1]!, price: entry.price - 1 };
    points[2] = { ...points[2]!, price: entry.price + 2 };
    if (tool.type === "short-position") [points[1], points[2]] = [points[2]!, points[1]!];
  }
  return {
    id,
    type: tool.type,
    name: tool.name ?? tool.type,
    points,
    style: { ...(tool.settings?.defaultStyle ?? {}), ...(tool.type === "fibonacci-trend-time" ? { levels: [0] } : {}), color: "#17a07b", lineWidth: 1.5 },
    inputs: tool.settings?.defaults ?? {},
    text: `${tool.type} fixture`,
    zIndex: 1,
  };
}

function domains(source: readonly Candle[]): Array<{ name: string; domain: FinancialDisplayDomain }> {
  const result = createTimeAlignedFinancialResult(source);
  const all: Array<{ name: string; domain: FinancialDisplayDomain }> = [
    { name: "standard", domain: new FinancialDisplayDomain(result, { mode: "time-aligned" }) },
    { name: "equivolume", domain: new FinancialDisplayDomain(result, { mode: "variable-width", widths: equivolumeWidths(result, source) }) },
  ];
  const settings: FinancialTransformationSettings[] = [
    { kind: "renko", brickSize: 1.5, reversalBricks: 2, showDeveloping: true },
    { kind: "kagi", reversal: 1.5, reversalMode: "absolute", source: "high-low" },
    { kind: "line-break", lineCount: 3 },
    { kind: "point-and-figure", boxSize: 1, reversalBoxes: 3, source: "high-low" },
    { kind: "range-bars", range: 2.5, showDeveloping: true },
  ];
  for (const setting of settings) {
    const engine = new FinancialTransformationEngine(setting);
    const transformed = engine.setData(source);
    all.push({ name: setting.kind, domain: new FinancialDisplayDomain(transformed) });
    engine.dispose();
  }
  return all;
}

function projection(source: readonly Candle[], domain: FinancialDisplayDomain) {
  const view = { left: domain.getContentBounds().left, pixelsPerUnit: domain.mode === "time-aligned" ? 5 / 60_000 : 5, screenLeft: 20 };
  return {
    source,
    domain,
    view,
    bounds: { left: 20, right: 820, top: 10, bottom: 560 },
    yForPrice: (price: number) => 560 - (price - 75) * 4,
    priceForY: (y: number) => 75 + (560 - y) / 4,
  };
}

function geometryCandidates(geometry: DrawingGeometry): Array<{ x: number; y: number }> {
  if (geometry.kind === "line") return [geometry.from, geometry.to, { x: (geometry.from.x + geometry.to.x) / 2, y: (geometry.from.y + geometry.to.y) / 2 }];
  if (geometry.kind === "rectangle") return [
    { x: geometry.left + geometry.width / 2, y: geometry.top },
    { x: geometry.left + geometry.width / 2, y: geometry.top + geometry.height },
    { x: geometry.left, y: geometry.top + geometry.height / 2 },
    { x: geometry.left + geometry.width, y: geometry.top + geometry.height / 2 },
  ];
  if (geometry.kind === "polyline" || geometry.kind === "polygon") return geometry.points.flatMap((point, index) => {
    const next = geometry.points[(index + 1) % geometry.points.length];
    return next === undefined ? [point] : [point, { x: (point.x + next.x) / 2, y: (point.y + next.y) / 2 }];
  });
  if (geometry.kind === "ellipse") return [
    { x: geometry.cx + geometry.rx, y: geometry.cy }, { x: geometry.cx - geometry.rx, y: geometry.cy },
    { x: geometry.cx, y: geometry.cy + geometry.ry }, { x: geometry.cx, y: geometry.cy - geometry.ry },
  ];
  if (geometry.kind === "arc" || geometry.kind === "sector") {
    const angle = (geometry.startAngle + geometry.endAngle) / 2;
    return [
      { x: geometry.cx + Math.cos(angle) * geometry.radius, y: geometry.cy + Math.sin(angle) * geometry.radius },
      { x: geometry.cx + Math.cos(geometry.startAngle) * geometry.radius, y: geometry.cy + Math.sin(geometry.startAngle) * geometry.radius },
      { x: geometry.cx, y: geometry.cy },
    ];
  }
  if (geometry.kind === "quadratic") return [
    geometry.from,
    geometry.to,
    { x: 0.25 * geometry.from.x + 0.5 * geometry.control.x + 0.25 * geometry.to.x, y: 0.25 * geometry.from.y + 0.5 * geometry.control.y + 0.25 * geometry.to.y },
  ];
  if (geometry.kind === "cubic") return [
    geometry.from,
    geometry.to,
    { x: 0.125 * geometry.from.x + 0.375 * geometry.control1.x + 0.375 * geometry.control2.x + 0.125 * geometry.to.x, y: 0.125 * geometry.from.y + 0.375 * geometry.control1.y + 0.375 * geometry.control2.y + 0.125 * geometry.to.y },
  ];
  if (geometry.kind === "histogram" || geometry.kind === "table" || geometry.kind === "image") return [
    { x: geometry.x + geometry.width / 2, y: geometry.y + geometry.height / 2 },
    { x: geometry.x + geometry.width / 2, y: geometry.y },
  ];
  return [{ x: geometry.x, y: geometry.y }];
}

test("the drawing-domain contract exercises every canonical tool in all seven financial domains", () => {
  const source = makeSource();
  const available = domains(source);
  const canonicalTools = builtInDrawingTools.filter((tool) => tool.aliasOf === undefined);
  assert.equal(available.length, 7);
  assert.equal(canonicalTools.length, 96);
  let tested = 0;
  let projected = 0;
  let unavailable = 0;
  const unavailableCases: string[] = [];
  for (const financialDomain of available) {
    for (const tool of canonicalTools) {
      const drawing = snapshotFor(tool, source, financialDomain.domain, `${financialDomain.name}:${tool.type}`);
      const before = JSON.stringify(drawing);
      const result = projectFinancialDrawings([drawing], projection(source, financialDomain.domain));
      tested += 1;
      assert.equal(JSON.stringify(drawing), before, `${financialDomain.name}/${tool.type} changed source anchors or metadata`);
      if (result.unavailable.length === 0) {
        projected += 1;
        assert.equal(result.renderItems.length, 1, `${financialDomain.name}/${tool.type} did not return one shared catalog geometry`);
        assert.equal(result.renderItems[0]!.snapshot.id, drawing.id);
        for (const geometry of result.renderItems[0]!.geometries) {
          const values: number[] = [];
          if (geometry.kind === "line") values.push(geometry.from.x, geometry.from.y, geometry.to.x, geometry.to.y);
          else if (geometry.kind === "polyline" || geometry.kind === "polygon") values.push(...geometry.points.flatMap((point) => [point.x, point.y]));
          else if (geometry.kind === "rectangle") values.push(geometry.left, geometry.top, geometry.width, geometry.height);
          else if (geometry.kind === "ellipse") values.push(geometry.cx, geometry.cy, geometry.rx, geometry.ry);
          else if (geometry.kind === "arc" || geometry.kind === "sector") values.push(geometry.cx, geometry.cy, geometry.radius, geometry.startAngle, geometry.endAngle);
          else if (geometry.kind === "quadratic") values.push(geometry.from.x, geometry.from.y, geometry.control.x, geometry.control.y, geometry.to.x, geometry.to.y);
          else if (geometry.kind === "cubic") values.push(geometry.from.x, geometry.from.y, geometry.control1.x, geometry.control1.y, geometry.control2.x, geometry.control2.y, geometry.to.x, geometry.to.y);
          else if (geometry.kind === "histogram" || geometry.kind === "table" || geometry.kind === "image") values.push(geometry.x, geometry.y, geometry.width, geometry.height);
          else values.push(geometry.x, geometry.y);
          assert.ok(values.every(Number.isFinite), `${financialDomain.name}/${tool.type} produced non-finite screen geometry`);
        }
        const view = projection(source, financialDomain.domain);
        const candidates = result.renderItems[0]!.geometries.flatMap(geometryCandidates);
        const selection = candidates.map(({ x, y }) => hitTestFinancialDrawings([drawing], x, y, 10, view)).find((hit) => hit?.id === drawing.id) ?? null;
        assert.ok(selection !== null, `${financialDomain.name}/${tool.type} geometry did not hit-test to its source drawing`);
      } else {
        unavailable += 1;
        unavailableCases.push(`${financialDomain.name}/${tool.type}:${result.unavailable[0]?.reason}`);
        assert.equal(result.unavailable.length, 1);
        assert.ok(["source-unavailable", "geometry-error", "invalid-anchors", "unknown-tool"].includes(result.unavailable[0]!.reason));
      }
    }
  }
  assert.equal(tested, 672);
  assert.equal(projected + unavailable, 672);
  assert.equal(unavailable, 0, `Unexpectedly unavailable combinations: ${unavailableCases.join(", ")}`);
});

test("multi-anchor path drawings keep every original point and select through canonical geometry", () => {
  const source = makeSource();
  const domain = domains(source).find((item) => item.name === "equivolume")!.domain;
  const tool = getFinancialDrawingTool("path");
  assert.ok(tool !== null);
  const drawing: DrawingSnapshot = {
    id: "multi-anchor-path",
    type: "path",
    points: source.slice(20, 28).map((candle, index) => ({ time: candle.time, price: candle.close + index })),
    style: { color: "#d2a84e", lineWidth: 2 },
    zIndex: 3,
  };
  const projected = projectFinancialDrawings([drawing], projection(source, domain));
  assert.equal(projected.renderItems[0]?.snapshot.points.length, 8);
  const geometry = projected.renderItems[0]?.geometries.find((item) => item.kind === "polyline");
  assert.ok(geometry?.kind === "polyline");
  assert.equal(geometry.points.length, 8);
  const midpoint = geometry.points[3]!;
  const hit = hitTestFinancialDrawings([drawing], midpoint.x, midpoint.y, 2, projection(source, domain));
  assert.equal(hit?.id, drawing.id);
});

test("unavailable source anchors stay preserved and are reported without nearest-time relocation", () => {
  const source = makeSource();
  const domain = domains(source).find((item) => item.name === "renko")!.domain;
  const sourceTime = source[5]!.time + 30_000;
  const drawing: DrawingSnapshot = {
    id: "missing-anchor",
    type: "trend-line",
    points: [{ time: sourceTime, price: 99 }, { time: source[20]!.time, price: 103 }],
    style: { color: "#fff" },
    zIndex: 0,
  };
  const before = structuredClone(drawing);
  const result = projectFinancialDrawings([drawing], projection(source, domain));
  assert.deepEqual(result.unavailable, [{ id: drawing.id, reason: "source-unavailable" }]);
  assert.deepEqual(drawing, before);
});
