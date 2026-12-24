import assert from "node:assert/strict";
import test from "node:test";
import {
  builtInDrawingTools,
  DrawingEngine,
  DrawingLifecycleError,
  DrawingValidationError,
} from "../src/index.js";
import type { DrawingGeometry, DrawingSnapshot, DrawingToolDefinition } from "../src/index.js";
import { resolveDrawingSnap } from "../src/drawings/snapping.js";

const converter = {
  xForTime: (time: number) => time,
  yForPrice: (price: number) => 100 - price,
  timeForX: (x: number) => x,
  priceForY: (y: number) => 100 - y,
};
const bounds = { left: 0, right: 100, top: 0, bottom: 100 };

test("built-in drawings validate anchors and expose geometry/hit testing", () => {
  const engine = new DrawingEngine();
  const horizontal = engine.create("horizontal-line", { points: [{ time: 10, price: 50 }] });
  const trend = engine.create("trend-line", { points: [{ time: 10, price: 20 }, { time: 90, price: 80 }] });
  const rectangle = engine.create("rectangle", { points: [{ time: 20, price: 20 }, { time: 80, price: 80 }], style: { fillColor: "#123456" } });
  const fibonacci = engine.create("fibonacci-retracement", { points: [{ time: 10, price: 20 }, { time: 90, price: 80 }] });
  const text = engine.create("text", { points: [{ time: 40, price: 50 }], text: "support" });

  assert.equal(engine.getAll().length, 5);
  assert.equal(engine.hitTest(0, 50, converter, bounds)?.id, horizontal.id);
  assert.equal(engine.get(trend.id).points.length, 2);
  assert.equal(engine.get(rectangle.id).style.fillColor, "#123456");
  assert.equal(builtInDrawingTools.find((tool) => tool.type === "fibonacci-retracement")?.getGeometry(engine.get(fibonacci.id), converter, bounds).length, 7);
  assert.equal(engine.get(text.id).text, "support");
});

test("professional drawing tools reuse geometry, hit testing, and validation contracts", () => {
  const engine = new DrawingEngine();
  const ray = engine.create("ray", { points: [{ time: 10, price: 20 }, { time: 20, price: 30 }] });
  const extended = engine.create("extended-line", { points: [{ time: 10, price: 20 }, { time: 20, price: 30 }] });
  const channel = engine.create("parallel-channel", { points: [{ time: 10, price: 20 }, { time: 40, price: 40 }, { time: 10, price: 30 }] });
  const extension = engine.create("fibonacci-extension", { points: [{ time: 10, price: 20 }, { time: 40, price: 40 }, { time: 60, price: 30 }] });
  const priceRange = engine.create("price-range", { points: [{ time: 20, price: 20 }, { time: 60, price: 40 }] });
  const dateRange = engine.create("date-range", { points: [{ time: 20, price: 20 }, { time: 60, price: 40 }] });
  const long = engine.create("long-position", { points: [{ time: 30, price: 50 }, { time: 35, price: 45 }, { time: 70, price: 65 }], style: { fillColor: "#22c55e33" } });
  const short = engine.create("short-position", { points: [{ time: 30, price: 50 }, { time: 35, price: 55 }, { time: 70, price: 35 }] });

  assert.equal(engine.getRenderItems(converter, bounds).find((item) => item.snapshot.id === ray.id)?.geometries.length, 1);
  assert.equal(engine.getRenderItems(converter, bounds).find((item) => item.snapshot.id === extended.id)?.geometries.length, 1);
  assert.equal(engine.getRenderItems(converter, bounds).find((item) => item.snapshot.id === channel.id)?.geometries.length, 2);
  assert.equal(engine.getRenderItems(converter, bounds).find((item) => item.snapshot.id === extension.id)?.geometries.length, 6);
  assert.equal(engine.getRenderItems(converter, bounds).find((item) => item.snapshot.id === priceRange.id)?.geometries.length, 2);
  assert.equal(engine.getRenderItems(converter, bounds).find((item) => item.snapshot.id === dateRange.id)?.geometries.length, 2);
  assert.equal(engine.getRenderItems(converter, bounds).find((item) => item.snapshot.id === long.id)?.geometries.length, 5);
  assert.equal(engine.getRenderItems(converter, bounds).find((item) => item.snapshot.id === short.id)?.geometries.length, 5);
  assert.ok(engine.getTool("ray").hitTest(engine.get(ray.id), 50, 40, converter, bounds, 1) >= 0);
  assert.throws(() => engine.create("long-position", { points: [{ time: 30, price: 50 }, { time: 35, price: 55 }, { time: 70, price: 65 }] }), DrawingValidationError);
  assert.throws(() => engine.create("parallel-channel", { points: [{ time: 10, price: 20 }, { time: 10, price: 20 }, { time: 10, price: 30 }] }), DrawingValidationError);
});

test("financial and pattern tools match deterministic geometry references", () => {
  const engine = new DrawingEngine();
  const retracement = engine.create("fibonacci-retracement", { points: [{ time: 10, price: 20 }, { time: 90, price: 80 }] });
  const retracementGeometry = engine.getTool("fibonacci-retracement").getGeometry(retracement.getSnapshot(), converter, bounds);
  assert.deepEqual(retracementGeometry[0], { kind: "line", from: { x: 10, y: 80 }, to: { x: 100, y: 80 }, label: "0.0%" });
  assert.deepEqual(retracementGeometry[3], { kind: "line", from: { x: 10, y: 50 }, to: { x: 100, y: 50 }, label: "50.0%" });

  const extension = engine.create("fibonacci-extension", { points: [{ time: 10, price: 20 }, { time: 30, price: 40 }, { time: 50, price: 30 }] });
  const extensionGeometry = engine.getTool("fibonacci-extension").getGeometry(extension.getSnapshot(), converter, bounds);
  assert.equal(extensionGeometry[4]?.kind, "line");
  if (extensionGeometry[4]?.kind === "line") {
    assert.equal(extensionGeometry[4].from.y, 37.64);
    assert.equal(extensionGeometry[4].label, "161.8%");
  }

  const ray = engine.create("ray", { points: [{ time: 10, price: 20 }, { time: 20, price: 30 }] });
  const extended = engine.create("extended-line", { points: [{ time: 10, price: 20 }, { time: 20, price: 30 }] });
  const rayLine = engine.getTool("ray").getGeometry(ray.getSnapshot(), converter, bounds)[0];
  const extendedLine = engine.getTool("extended-line").getGeometry(extended.getSnapshot(), converter, bounds)[0];
  assert.deepEqual(rayLine, { kind: "line", from: { x: 10, y: 80 }, to: { x: 90, y: 0 } });
  assert.deepEqual(extendedLine, { kind: "line", from: { x: 0, y: 90 }, to: { x: 90, y: 0 } });

  const pitchfork = engine.create("pitchfork", { points: [{ time: 10, price: 10 }, { time: 30, price: 40 }, { time: 50, price: 20 }] });
  const pitchforkGeometry = engine.getTool("pitchfork").getGeometry(pitchfork.getSnapshot(), converter, bounds);
  assert.equal(pitchforkGeometry.length, 3);
  const pitchforkAnchors = [{ x: 10, y: 90 }, { x: 30, y: 60 }, { x: 50, y: 80 }];
  const pitchforkMedian = { x: 40, y: 70 };
  pitchforkGeometry.forEach((geometry, index) => {
    assert.equal(geometry.kind, "line");
    if (geometry.kind === "line") {
      assert.ok(distanceToSegment(pitchforkAnchors[index]!, geometry.from, geometry.to) < 1e-8, "each fork leg must retain its anchor");
      assert.ok(distanceToSegment(pitchforkMedian, geometry.from, geometry.to) < 1e-8, "each fork leg must converge at the median point");
    }
  });

  const long = engine.create("long-position", { points: [{ time: 10, price: 100 }, { time: 20, price: 90 }, { time: 40, price: 120 }] });
  const positionGeometry = engine.getTool("long-position").getGeometry(long.getSnapshot(), converter, bounds);
  assert.equal(positionGeometry.length, 5);
  assert.deepEqual(positionGeometry.slice(2), [
    { kind: "line", from: { x: 10, y: 0 }, to: { x: 40, y: 0 }, label: "Entry 100.00" },
    { kind: "line", from: { x: 10, y: 10 }, to: { x: 40, y: 10 }, label: "Stop 90.00" },
    { kind: "line", from: { x: 10, y: -20 }, to: { x: 40, y: -20 }, label: "Target 120.00 · R:R 2.00" },
  ]);

  const vwap = engine.create("anchored-vwap", {
    points: [{ time: 10, price: 20 }],
    inputs: { rows: [{ time: 10, close: 20, volume: 10 }, { time: 20, close: 30, volume: 30 }] },
  });
  const vwapGeometry = engine.getTool("anchored-vwap").getGeometry(vwap.getSnapshot(), converter, bounds);
  assert.deepEqual(vwapGeometry[1], { kind: "polyline", points: [{ x: 10, y: 80 }, { x: 20, y: 72.5 }] });

  const headAndShoulders = engine.create("head-and-shoulders", {
    points: [{ time: 10, price: 60 }, { time: 20, price: 40 }, { time: 30, price: 80 }, { time: 40, price: 40 }, { time: 50, price: 60 }],
  });
  const hsGeometry = engine.getTool("head-and-shoulders").getGeometry(headAndShoulders.getSnapshot(), converter, bounds);
  assert.deepEqual(hsGeometry[1], { kind: "line", from: { x: 20, y: 60 }, to: { x: 40, y: 60 }, label: "Neckline" });
  assert.ok(hsGeometry.some((geometry) => geometry.kind === "text" && geometry.text === "LS"));
  assert.ok(hsGeometry.some((geometry) => geometry.kind === "text" && geometry.text === "H"));
  assert.ok(hsGeometry.some((geometry) => geometry.kind === "text" && geometry.text === "RS"));

  const impulse = engine.create("elliott-wave-impulse", { points: fixturePoints(engine.getTool("elliott-wave-impulse")) });
  const impulseGeometry = engine.getTool("elliott-wave-impulse").getGeometry(impulse.getSnapshot(), converter, bounds);
  assert.deepEqual(impulseGeometry.filter((geometry) => geometry.kind === "text").map((geometry) => geometry.kind === "text" ? geometry.text : ""), ["1", "2", "3", "4", "5"]);
  const trianglePattern = engine.create("triangle-pattern", { points: fixturePoints(engine.getTool("triangle-pattern")) });
  const triangleGeometry = engine.getTool("triangle-pattern").getGeometry(trianglePattern.getSnapshot(), converter, bounds)[0];
  assert.equal(triangleGeometry?.kind, "polyline");
  assert.equal(triangleGeometry?.kind === "polyline" ? triangleGeometry.closed : undefined, true);
});

test("specialist drawing formulas match financial, channel, Gann, measurement, and volume references", () => {
  const engine = new DrawingEngine();
  const retracement = engine.create("fibonacci-retracement", {
    points: [{ time: 10, price: 20 }, { time: 90, price: 80 }],
  });
  const retracementLines = engine.getTool("fibonacci-retracement").getGeometry(retracement.getSnapshot(), converter, bounds)
    .filter((item): item is Extract<DrawingGeometry, { kind: "line" }> => item.kind === "line");
  assert.deepEqual(retracementLines.map((item) => item.label), ["0.0%", "23.6%", "38.2%", "50.0%", "61.8%", "78.6%", "100.0%"]);
  assert.deepEqual(retracementLines.map((item) => Number((100 - item.from.y).toFixed(2))), [20, 34.16, 42.92, 50, 57.08, 67.16, 80]);

  const gannFan = engine.create("gann-fan", { points: [{ time: 10, price: 20 }, { time: 50, price: 40 }] });
  const fanLines = engine.getTool("gann-fan").getGeometry(gannFan.getSnapshot(), converter, bounds)
    .filter((item): item is Extract<DrawingGeometry, { kind: "line" }> => item.kind === "line");
  assert.equal(fanLines[0]?.label, "0.125×");
  assert.deepEqual(fanLines[0]?.from, { x: 10, y: 80 });
  assert.deepEqual(fanLines[0]?.to, { x: 100, y: 74.375 }, "Gann fan rays extend beyond the second anchor to the viewport edge");
  assert.equal(fanLines[3]?.label, "1×");
  assert.deepEqual(fanLines[3]?.to, { x: 100, y: 35 });
  assert.deepEqual(fanLines.at(-1)?.to, { x: 30, y: 0 }, "the steep 8× ray is clipped at the top viewport edge");

  const fixedSquare = engine.create("gann-square-fixed", { points: [{ time: 10, price: 20 }, { time: 40, price: 40 }] });
  const squareGeometry = engine.getTool("gann-square-fixed").getGeometry(fixedSquare.getSnapshot(), converter, bounds);
  assert.deepEqual(squareGeometry[0], { kind: "rectangle", left: 10, top: 60, width: 30, height: 30 });
  assert.deepEqual(squareGeometry[1], { kind: "line", from: { x: 10, y: 60 }, to: { x: 40, y: 90 } });

  const channel = engine.create("parallel-channel", { points: [{ time: 10, price: 20 }, { time: 40, price: 40 }, { time: 10, price: 30 }] });
  const channelLines = engine.getTool("parallel-channel").getGeometry(channel.getSnapshot(), converter, bounds)
    .filter((item): item is Extract<DrawingGeometry, { kind: "line" }> => item.kind === "line");
  assert.deepEqual(channelLines[0]?.from, { x: 0, y: 86.66666666666667 });
  assert.deepEqual(channelLines[0]?.to, { x: 100, y: 20 });
  assert.ok(Math.abs((channelLines[1]?.to.x ?? 0) - (channelLines[1]?.from.x ?? 0) - (channelLines[0]?.to.x ?? 0) + (channelLines[0]?.from.x ?? 0)) < 1e-8, "the offset boundary spans the same viewport interval");
  assert.ok(Math.abs((channelLines[1]?.from.y ?? 0) - (channelLines[0]?.from.y ?? 0) + 10) < 1e-8);
  assert.ok(Math.abs((channelLines[1]?.to.y ?? 0) - (channelLines[0]?.to.y ?? 0) + 10) < 1e-8, "the offset boundary preserves the baseline slope");

  const short = engine.create("short-position", { points: [{ time: 10, price: 100 }, { time: 20, price: 110 }, { time: 40, price: 80 }] });
  const shortLines = engine.getTool("short-position").getGeometry(short.getSnapshot(), converter, bounds)
    .filter((item): item is Extract<DrawingGeometry, { kind: "line" }> => item.kind === "line");
  assert.deepEqual(shortLines.map((item) => item.label), ["Entry 100.00", "Stop 110.00", "Target 80.00 · R:R 2.00"]);
  assert.throws(() => engine.create("short-position", { points: [{ time: 10, price: 100 }, { time: 20, price: 90 }, { time: 40, price: 80 }] }), DrawingValidationError);

  const measurement = engine.create("price-range", { points: [{ time: 10, price: 100 }, { time: 70, price: 125 }] });
  const measurementGeometry = engine.getTool("price-range").getGeometry(measurement.getSnapshot(), converter, bounds);
  assert.equal(measurementGeometry[1]?.kind, "text");
  assert.equal(measurementGeometry[1]?.kind === "text" ? measurementGeometry[1].text : "", "+25.00 (25.00%)");
  const combinedMeasurement = engine.create("date-price-range", {
    points: [{ time: 0, price: 100 }, { time: 120_000, price: 110 }],
    inputs: { barCount: 6, volume: 12_345 },
  });
  const combinedText = engine.getTool("date-price-range").getGeometry(combinedMeasurement.getSnapshot(), converter, bounds)[1];
  assert.equal(combinedText?.kind === "text" ? combinedText.text : "", "2m · 6 bars · +10.00 (10.00%) · vol 12,345");

  const profile = engine.create("fixed-range-volume-profile", {
    points: [{ time: 10, price: 20 }, { time: 40, price: 40 }],
    inputs: { rows: [{ price: 20, volume: 100 }, { price: 30, volume: 50 }] },
  });
  const histogramRows = engine.getTool("fixed-range-volume-profile").getGeometry(profile.getSnapshot(), converter, bounds)
    .filter((item): item is Extract<DrawingGeometry, { kind: "histogram" }> => item.kind === "histogram");
  assert.deepEqual(histogramRows.map(({ x, y, width, label }) => ({ x, y: Number(y.toFixed(5)), width, label })), [
    { x: 10, y: 66.11111, width: 30, label: "100" },
    { x: 10, y: 56.11111, width: 15, label: "50" },
  ]);

  const offscreenRay = engine.create("ray", { points: [{ time: 120, price: 20 }, { time: 80, price: 60 }] });
  const rayGeometry = engine.getTool("ray").getGeometry(offscreenRay.getSnapshot(), converter, bounds);
  assert.equal(rayGeometry.length, 1);
  assert.equal(rayGeometry[0]?.kind, "line");
  assert.equal(rayGeometry[0]?.kind === "line" ? Math.max(rayGeometry[0].from.x, rayGeometry[0].to.x) : 0, 100);
  assert.ok(engine.getTool("ray").hitTest(offscreenRay.getSnapshot(), 90, 50, converter, bounds, 2) >= 0, "an offscreen first anchor must not make a visible ray unselectable");
});

test("expanded drawing registry exposes functional geometry for each built-in catalog entry", () => {
  const engine = new DrawingEngine();
  const textTypes = new Set(["text", "anchored-text", "note", "callout"]);
  const positionTypes = new Set(["long-position", "risk-reward"]);
  const shortTypes = new Set(["short-position"]);
  for (const tool of builtInDrawingTools) {
    const points = positionTypes.has(tool.type)
      ? [{ time: 10, price: 100 }, { time: 20, price: 90 }, { time: 40, price: 120 }]
      : shortTypes.has(tool.type)
        ? [{ time: 10, price: 100 }, { time: 20, price: 110 }, { time: 40, price: 80 }]
        : Array.from({ length: tool.minPoints }, (_, index) => ({ time: 10 + index * 10, price: 100 + (index % 2 === 0 ? index * 2 : -index * 2) }));
    const drawing = engine.create(tool.type, { points, ...(textTypes.has(tool.type) ? { text: "annotation" } : {}) });
    const item = engine.getRenderItems(converter, bounds).find((candidate) => candidate.snapshot.id === drawing.id);
    assert.ok(item, `${tool.type} should render`);
    assert.ok(item.geometries.length > 0, `${tool.type} should expose geometry`);
    assert.ok(engine.getTool(tool.type).hitTest(drawing.getSnapshot(), 50, 50, converter, bounds, 6) >= -1);
  }
  assert.ok(builtInDrawingTools.length >= 60, "the registry should cover the broad drawing catalog");
});

test("every canonical drawing definition satisfies the shared creation, editing, persistence, and history contract", () => {
  const canonicalTools = builtInDrawingTools.filter((tool) => tool.aliasOf === undefined);
  assert.equal(canonicalTools.length, 96);
  const textTypes = new Set(["text", "anchored-text", "note", "callout", "comment", "price-note"]);

  for (const tool of canonicalTools) {
    const points = fixturePoints(tool);
    const options = { points, ...(textTypes.has(tool.type) ? { text: `${tool.type} fixture` } : {}) };
    const engine = new DrawingEngine();
    const drawing = engine.create(tool.type, options);
    const initial = engine.get(drawing.id);
    const item = engine.getRenderItems(converter, bounds).find((candidate) => candidate.snapshot.id === drawing.id);
    assert.ok(item?.geometries.length, `${tool.type} must produce creation geometry`);

    const tooFew: DrawingSnapshot = { ...initial, points: points.slice(0, tool.minPoints - 1) };
    assert.throws(() => tool.validate(tooFew), DrawingValidationError, `${tool.type} must reject fewer than its required anchors`);
    const invalidAnchor: DrawingSnapshot = { ...initial, points: points.map((point, index) => index === 0 ? { ...point, price: Number.NaN } : point) };
    assert.throws(() => tool.validate(invalidAnchor), DrawingValidationError, `${tool.type} must reject invalid anchors`);
    if (Number.isFinite(tool.maxPoints) && points.length < tool.maxPoints) {
      const tooMany: DrawingSnapshot = {
        ...initial,
        points: [...points, ...Array.from({ length: tool.maxPoints - points.length + 1 }, (_, index) => ({ time: 90 + index, price: 37 + index }))],
      };
      assert.throws(() => tool.validate(tooMany), DrawingValidationError, `${tool.type} must enforce its maximum anchor count`);
    }

    const hit = hitProbe(tool, initial, item.geometries);
    assert.ok(hit !== null, `${tool.type} must be selectable on its visible geometry`);
    assert.equal(engine.hitTest(hit!.x, hit!.y, converter, bounds)?.id, drawing.id, `${tool.type} must participate in engine selection`);

    const movedAnchor = { time: initial.points[0]!.time + 1, price: initial.points[0]!.price + 0.25 };
    engine.movePoint(drawing.id, 0, movedAnchor);
    assert.deepEqual(engine.get(drawing.id).points[0], movedAnchor, `${tool.type} must support anchor movement`);
    engine.move(drawing.id, 2, 1);
    assert.deepEqual(engine.get(drawing.id).points[0], { time: movedAnchor.time + 2, price: movedAnchor.price + 1 }, `${tool.type} must support whole-object movement`);
    engine.setStyle(drawing.id, { lineWidth: 2, color: "#2864dc" });
    assert.equal(engine.get(drawing.id).style.lineWidth, 2, `${tool.type} must accept relevant common style edits`);

    const beforePreview = engine.serialize();
    engine.preview(drawing.id, { name: `${tool.type} draft`, style: { color: "#e04b4b" } });
    assert.equal(engine.get(drawing.id).name, `${tool.type} draft`);
    assert.deepEqual(engine.serialize(), beforePreview, `${tool.type} preview must not leak into persistence`);
    engine.clearPreview(drawing.id);
    assert.deepEqual(engine.serialize(), beforePreview, `${tool.type} cancellation must not mutate committed state`);
    engine.preview(drawing.id, { style: { color: "#e04b4b" } });
    assert.equal(engine.commitPreview(drawing.id), true);
    assert.equal(engine.get(drawing.id).style.color, "#e04b4b");
    assert.equal(engine.undo(), true);
    assert.equal(engine.get(drawing.id).style.color, "#2864dc");
    assert.equal(engine.redo(), true);
    assert.equal(engine.get(drawing.id).style.color, "#e04b4b");

    engine.setVisible(drawing.id, false);
    assert.equal(engine.getRenderItems(converter, bounds).some((candidate) => candidate.snapshot.id === drawing.id), false, `${tool.type} hidden drawings must not render`);
    engine.setVisible(drawing.id, true);
    engine.setLocked(drawing.id, true);
    const locked = engine.get(drawing.id);
    engine.move(drawing.id, 5, 5);
    engine.movePoint(drawing.id, 0, { time: locked.points[0]!.time + 5, price: locked.points[0]!.price + 5 });
    assert.deepEqual(engine.get(drawing.id), locked, `${tool.type} locked drawings must not move`);
    engine.setLocked(drawing.id, false);

    const document = engine.serialize();
    const restored = new DrawingEngine();
    restored.restore(document);
    assert.deepEqual(restored.serialize(), document, `${tool.type} must serialize and restore`);
    engine.remove(drawing.id);
    assert.equal(engine.getCommittedAll().length, 0);
    assert.equal(engine.undo(), true, `${tool.type} deletion must be undoable`);
    assert.equal(engine.getCommittedAll().length, 1);
    assert.equal(engine.redo(), true, `${tool.type} deletion must be redoable`);
    assert.equal(engine.getCommittedAll().length, 0);
    engine.dispose();
    restored.dispose();
  }
});

function fixturePoints(tool: DrawingToolDefinition): Array<{ time: number; price: number }> {
  if (["long-position", "risk-reward"].includes(tool.type)) return [{ time: 10, price: 100 }, { time: 20, price: 90 }, { time: 40, price: 120 }];
  if (tool.type === "short-position") return [{ time: 10, price: 100 }, { time: 20, price: 110 }, { time: 40, price: 80 }];
  return Array.from({ length: tool.minPoints }, (_, index) => ({ time: 10 + index * 10, price: 100 + (index % 2 === 0 ? index * 2 : -index * 2) }));
}

function distanceToSegment(point: { x: number; y: number }, from: { x: number; y: number }, to: { x: number; y: number }): number {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const lengthSquared = dx * dx + dy * dy;
  const ratio = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((point.x - from.x) * dx + (point.y - from.y) * dy) / lengthSquared));
  return Math.hypot(point.x - (from.x + ratio * dx), point.y - (from.y + ratio * dy));
}

function hitProbe(tool: DrawingToolDefinition, snapshot: DrawingSnapshot, geometries: readonly DrawingGeometry[]): { x: number; y: number } | null {
  const probes = geometries.flatMap((geometry) => {
    if (geometry.kind === "line") return [{ x: (geometry.from.x + geometry.to.x) / 2, y: (geometry.from.y + geometry.to.y) / 2 }];
    if (geometry.kind === "rectangle") return [{ x: geometry.left + geometry.width / 2, y: geometry.top }, { x: geometry.left, y: geometry.top + geometry.height / 2 }];
    if (geometry.kind === "polyline" || geometry.kind === "polygon") return geometry.points.slice(0, -1).map((point, index) => ({ x: (point.x + geometry.points[index + 1]!.x) / 2, y: (point.y + geometry.points[index + 1]!.y) / 2 }));
    if (geometry.kind === "ellipse") return [{ x: geometry.cx + geometry.rx, y: geometry.cy }];
    if (geometry.kind === "arc" || geometry.kind === "sector") return [{ x: geometry.cx + geometry.radius * Math.cos((geometry.startAngle + geometry.endAngle) / 2), y: geometry.cy + geometry.radius * Math.sin((geometry.startAngle + geometry.endAngle) / 2) }];
    if (geometry.kind === "quadratic" || geometry.kind === "cubic") return [{ x: (geometry.from.x + geometry.to.x) / 2, y: (geometry.from.y + geometry.to.y) / 2 }];
    if (geometry.kind === "histogram") return [{ x: geometry.x + geometry.width / 2, y: geometry.y + geometry.height / 2 }];
    if (geometry.kind === "table" || geometry.kind === "image") return [{ x: geometry.x + geometry.width / 2, y: geometry.y + geometry.height / 2 }];
    return [{ x: geometry.x, y: geometry.y }];
  });
  return probes.find((probe) => tool.hitTest(snapshot, probe.x, probe.y, converter, bounds, 4) >= 0) ?? null;
}

test("extended drawing catalog exposes category metadata and specialized geometry", () => {
  const engine = new DrawingEngine();
  const cases: Array<{ type: string; points: number; kind: string; text?: string }> = [
    { type: "disjoint-channel", points: 4, kind: "line" },
    { type: "double-curve", points: 4, kind: "quadratic" },
    { type: "fibonacci-trend-time", points: 3, kind: "line" },
    { type: "fibonacci-speed-resistance-arcs", points: 2, kind: "arc" },
    { type: "fibonacci-spiral", points: 2, kind: "polyline" },
    { type: "gann-square-fixed", points: 2, kind: "rectangle" },
    { type: "sector", points: 3, kind: "sector" },
    { type: "fixed-range-volume-profile", points: 2, kind: "histogram" },
    { type: "table", points: 2, kind: "table" },
    { type: "image", points: 2, kind: "image" },
  ];
  for (const item of cases) {
    const tool = engine.getTool(item.type);
    assert.ok(tool.name && tool.category && tool.settings?.properties, `${item.type} should expose palette metadata`);
    const drawing = engine.create(item.type, {
      points: Array.from({ length: item.points }, (_, index) => ({ time: 10 + index * 20, price: 20 + index * 10 })),
      ...(item.type === "table" ? { inputs: { rows: [["A", "B"], ["1", "2"]] } } : {}),
      ...(item.type === "image" ? { inputs: { source: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'/>" } } : {}),
    });
    const geometry = engine.getRenderItems(converter, bounds).find((candidate) => candidate.snapshot.id === drawing.id)?.geometries ?? [];
    assert.ok(geometry.some((candidate) => candidate.kind === item.kind), `${item.type} should emit ${item.kind} geometry`);
  }
  const profile = engine.getTool("fixed-range-volume-profile");
  const snapshot = engine.getAll().find((item) => item.type === "fixed-range-volume-profile");
  assert.ok(snapshot && profile.hitTest(snapshot, 10, 50, converter, bounds, 8) >= -1);
});

test("drawing groups, templates, rich settings, and workspace state round-trip", () => {
  const engine = new DrawingEngine();
  const group = engine.createGroup("Analysis");
  const template = engine.saveTemplate("Blue trend", "trend-line", { color: "#38bdf8", lineStyle: "dashed" });
  engine.setDefaultTemplate("trend-line", template.id);
  const line = engine.create("trend-line", { points: [{ time: 10, price: 20 }, { time: 80, price: 70 }], groupId: group.id, inputs: { label: "support" }, visibility: { minIntervalMs: 60_000 } });
  line.setName("Support trend");
  assert.equal(engine.get(line.id).style.lineStyle, "dashed");
  assert.equal(engine.get(line.id).groupId, group.id);
  const clone = engine.clone(line.id);
  assert.notEqual(clone.id, line.id);
  engine.setGroupVisibility(group.id, false);
  assert.equal(engine.getRenderItems(converter, bounds).some((item) => item.snapshot.groupId === group.id), false);
  const workspace = engine.getWorkspaceState();
  const restored = new DrawingEngine();
  restored.restoreWorkspaceState(workspace);
  assert.equal(restored.getGroups()[0]?.name, "Analysis");
  assert.equal(restored.getTemplates("trend-line").some((item) => item.id === template.id), true);
});

test("drawings support locked editing, undo/redo, and versioned round trips", () => {
  const engine = new DrawingEngine();
  const line = engine.create("horizontal-line", { points: [{ time: 10, price: 50 }] });
  line.setLocked(true);
  line.setPoints([{ time: 20, price: 70 }]);
  assert.deepEqual(line.getSnapshot().points, [{ time: 10, price: 50 }]);
  engine.remove(line.id);
  assert.equal(engine.getAll().length, 0);
  assert.equal(engine.undo(), true);
  assert.equal(engine.getAll().length, 1);
  assert.equal(engine.redo(), true);
  assert.equal(engine.getAll().length, 0);

  const second = engine.create("vertical-line", { points: [{ time: 33, price: 10 }] });
  const editable = engine.create("trend-line", { points: [{ time: 20, price: 20 }, { time: 80, price: 80 }] });
  engine.movePoint(editable.id, 1, { time: 90, price: 90 });
  assert.equal(engine.get(editable.id).points[1]?.time, 90);
  const note = engine.create("text", { points: [{ time: 40, price: 50 }], text: "old" });
  note.setText("new");
  note.setZIndex(10);
  assert.equal(engine.get(note.id).text, "new");
  assert.equal(engine.getAll().at(-1)?.id, note.id);
  const serialized = engine.serialize();
  engine.restore({ version: 1, drawings: [] });
  assert.equal(engine.getAll().length, 0);
  engine.restore(serialized);
  assert.equal(engine.get(second.id).points[0]?.time, 33);
  assert.throws(() => engine.restore({ version: 2, drawings: [] }), DrawingValidationError);
  engine.dispose();
  assert.throws(() => engine.getAll(), DrawingLifecycleError);
});

test("drawing z-index has deterministic render and hit-test semantics", () => {
  const engine = new DrawingEngine();
  const back = engine.create("horizontal-line", {
    id: "z-back",
    points: [{ time: 10, price: 50 }],
    zIndex: 0,
    style: { color: "#ef4444" },
  });
  const front = engine.create("horizontal-line", {
    id: "z-front",
    points: [{ time: 10, price: 50 }],
    zIndex: 1,
    style: { color: "#3b82f6" },
  });

  assert.deepEqual(engine.getAll().map((drawing) => drawing.id), [back.id, front.id]);
  assert.deepEqual(engine.getRenderItems(converter, bounds).map((item) => item.snapshot.id), [back.id, front.id]);
  assert.equal(engine.hitTest(50, 50, converter, bounds)?.id, front.id);

  engine.setZIndex(back.id, 5);
  assert.deepEqual(engine.getAll().map((drawing) => drawing.id), [front.id, back.id]);
  assert.deepEqual(engine.getRenderItems(converter, bounds).map((item) => item.snapshot.id), [front.id, back.id]);
  assert.equal(engine.hitTest(50, 50, converter, bounds)?.id, back.id);
  assert.equal(engine.undo(), true);
  assert.deepEqual(engine.getAll().map((drawing) => drawing.id), [back.id, front.id]);
  assert.equal(engine.redo(), true);
  assert.deepEqual(engine.getAll().map((drawing) => drawing.id), [front.id, back.id]);

  assert.throws(() => engine.setZIndex(back.id, Number.NaN), /must be finite/);
  assert.throws(() => engine.setZIndex(back.id, Number.POSITIVE_INFINITY), /must be finite/);
  assert.throws(() => engine.setZIndex("missing", 2), /Unknown drawing/);

  front.setLocked(true);
  engine.setZIndex(front.id, 99);
  assert.equal(engine.get(front.id).zIndex, 1);

  const saved = engine.serialize();
  engine.restore({ version: 1, drawings: [] });
  engine.restore(saved);
  assert.deepEqual(engine.getAll().map((drawing) => ({ id: drawing.id, zIndex: drawing.zIndex })), [
    { id: front.id, zIndex: 1 },
    { id: back.id, zIndex: 5 },
  ]);
  engine.dispose();
  assert.throws(() => engine.setZIndex(back.id, 0), DrawingLifecycleError);
});

test("cached topmost hit-test order matches the defensive snapshot reference after mutations", () => {
  const engine = new DrawingEngine();
  let seed = 0x62a59;
  const random = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x1_0000_0000;
  };
  const twoPointTools = ["trend-line", "ray", "extended-line", "rectangle", "circle", "fibonacci-retracement", "price-range"] as const;
  for (let index = 0; index < 120; index += 1) {
    const time = Math.round(random() * 100);
    const price = Math.round(random() * 100);
    const type = index % 8 === 0 ? "horizontal-line" : index % 8 === 1 ? "vertical-line" : twoPointTools[index % twoPointTools.length]!;
    engine.create(type, {
      id: `cache-${index}`,
      points: type === "horizontal-line" || type === "vertical-line"
        ? [{ time, price }]
        : [{ time, price }, { time: Math.round(random() * 100), price: Math.round(random() * 100) }],
      zIndex: Math.round(random() * 9),
      style: { visible: random() > 0.12 },
    });
  }

  const referenceHit = (x: number, y: number): ReturnType<DrawingEngine["hitTest"]> => {
    for (const drawing of engine.getAll().reverse()) {
      if (drawing.style.visible === false) continue;
      const pointIndex = drawing.points.findIndex((point) => Math.hypot(x - converter.xForTime(point.time), y - converter.yForPrice(point.price)) <= 6);
      if (pointIndex >= 0) return { id: drawing.id, pointIndex };
      if (engine.getTool(drawing.type).hitTest(drawing, x, y, converter, bounds, 6) >= 0) return { id: drawing.id, pointIndex: null };
    }
    return null;
  };
  const compareQueries = (): void => {
    for (let index = 0; index < 240; index += 1) {
      const x = Math.round(random() * 100);
      const y = Math.round(random() * 100);
      assert.deepEqual(engine.hitTest(x, y, converter, bounds), referenceHit(x, y), `query ${index} at ${x},${y}`);
    }
  };

  compareQueries();
  engine.setZIndex("cache-5", 30);
  engine.movePoint("cache-6", 0, { time: 50, price: 44 });
  engine.preview("cache-7", { style: { visible: false } });
  compareQueries();
  engine.clearPreview("cache-7");
  assert.equal(engine.undo(), true);
  compareQueries();
  assert.equal(engine.redo(), true);
  compareQueries();
  const saved = engine.serialize();
  engine.restore({ version: 1, drawings: [] });
  assert.equal(engine.hitTest(50, 50, converter, bounds), null);
  engine.restore(saved);
  compareQueries();
});

test("drawing style patches merge color, width, visibility, and lock for property editors", () => {
  const engine = new DrawingEngine();
  const line = engine.create("trend-line", {
    points: [{ time: 10, price: 20 }, { time: 90, price: 80 }],
    style: { color: "#fbbf24", lineWidth: 2 },
  });
  engine.setStyle(line.id, { color: "#ef4444", lineWidth: 4 });
  assert.equal(engine.get(line.id).style.color, "#ef4444");
  assert.equal(engine.get(line.id).style.lineWidth, 4);
  engine.setStyle(line.id, { visible: false, locked: true });
  assert.equal(engine.get(line.id).style.visible, false);
  assert.equal(engine.get(line.id).style.locked, true);
  assert.equal(engine.get(line.id).style.color, "#ef4444");
  engine.setStyle(line.id, { visible: true });
  assert.equal(engine.get(line.id).style.visible, true);
  assert.equal(engine.get(line.id).style.locked, true);
});

test("custom drawing tools use the same registration contract", () => {
  const custom: DrawingToolDefinition = {
    type: "custom-ray",
    minPoints: 2,
    maxPoints: 2,
    validate: (snapshot) => {
      if (snapshot.points.length !== 2) throw new DrawingValidationError("ray requires two points");
    },
    getGeometry: (snapshot, converter) => [{
      kind: "line",
      from: { x: converter.xForTime(snapshot.points[0]!.time), y: converter.yForPrice(snapshot.points[0]!.price) },
      to: { x: 200, y: converter.yForPrice(snapshot.points[1]!.price) },
    }],
    hitTest: () => 0,
  };
  const engine = new DrawingEngine();
  engine.registerTool(custom);
  const drawing = engine.create("custom-ray", { points: [{ time: 1, price: 10 }, { time: 2, price: 20 }] });
  assert.equal(drawing.type, "custom-ray");
  assert.equal(engine.unregisterTool("custom-ray"), true);
  assert.throws(() => engine.create("custom-ray", { points: [{ time: 1, price: 10 }, { time: 2, price: 20 }] }), /Unknown drawing tool/);
});

test("analytical rows, level styles, alerts, and template application affect drawing output", () => {
  const engine = new DrawingEngine();
  const fibonacci = engine.create("fibonacci-retracement", {
    points: [{ time: 10, price: 20 }, { time: 90, price: 80 }],
    style: {
      levels: [0, 0.5, 1],
      levelStyles: [{ value: 0.5, color: "#f97316", lineWidth: 4, enabled: true, showLabel: true }],
    },
  });
  const fibGeometry = engine.getTool("fibonacci-retracement").getGeometry(fibonacci.getSnapshot(), converter, bounds);
  assert.equal(fibGeometry.length, 3);
  const styledLine = fibGeometry.filter((item): item is Extract<typeof item, { kind: "line" }> => item.kind === "line").find((item) => item.style?.color === "#f97316");
  assert.equal(styledLine?.style?.lineWidth, 4);

  const avwap = engine.create("anchored-vwap", {
    points: [{ time: 10, price: 20 }],
    inputs: { rows: [{ time: 10, close: 20, volume: 10 }, { time: 20, close: 30, volume: 30 }] },
  });
  assert.ok(engine.getTool("anchored-vwap").getGeometry(avwap.getSnapshot(), converter, bounds).some((item) => item.kind === "polyline"));

  const profile = engine.create("fixed-range-volume-profile", {
    points: [{ time: 10, price: 20 }, { time: 40, price: 40 }],
    inputs: { rows: [{ price: 20, volume: 100 }, { price: 30, volume: 50 }] },
  });
  assert.equal(engine.getTool("fixed-range-volume-profile").getGeometry(profile.getSnapshot(), converter, bounds).filter((item) => item.kind === "histogram").length, 2);

  avwap.setAlert({ enabled: true, condition: "crossing", direction: "up", frequency: "bar-close", message: "AVWAP crossed" });
  assert.equal(avwap.getSnapshot().alert?.condition, "crossing");
  const template = engine.saveTemplate("Orange", "trend-line", { color: "#f97316", lineWidth: 3 });
  const trend = engine.create("trend-line", { points: [{ time: 10, price: 20 }, { time: 30, price: 40 }] });
  engine.applyTemplate(trend.id, template.id);
  assert.equal(trend.getSnapshot().style.color, "#f97316");
});

test("object-tree group mutations participate in drawing history", () => {
  const engine = new DrawingEngine();
  const root = engine.createGroup("Root");
  const child = engine.createGroup("Child", root.id);
  const line = engine.create("trend-line", { points: [{ time: 1, price: 10 }, { time: 2, price: 20 }] });
  engine.assignGroup(line.id, child.id);
  engine.setGroupVisibility(root.id, false);
  assert.equal(engine.getRenderItems(converter, bounds).length, 0);
  assert.equal(engine.undo(), true);
  assert.equal(engine.getGroups().find((group) => group.id === root.id)?.visible, true);
  assert.equal(engine.redo(), true);
  assert.equal(engine.getGroups().find((group) => group.id === root.id)?.visible, false);
});

test("drawing catalog exposes canonical identities for compatibility aliases", () => {
  const aliases = builtInDrawingTools.filter((tool) => tool.aliasOf !== undefined);
  const canonical = new Set(builtInDrawingTools.map((tool) => tool.canonicalType ?? tool.type));
  assert.equal(builtInDrawingTools.length, 99);
  assert.equal(canonical.size, 96);
  assert.deepEqual(aliases.map((tool) => [tool.type, tool.aliasOf]), [
    ["fibonacci-trend-extension", "fibonacci-extension"],
    ["zoom-in", "rectangle"],
    ["position-forecast", "forecast-projection"],
  ]);
});

test("drawing settings previews stay out of history and persistence until committed", () => {
  const engine = new DrawingEngine();
  const line = engine.create("trend-line", { points: [{ time: 10, price: 20 }, { time: 80, price: 70 }], style: { color: "#4c9ffe" } });
  const original = line.getSnapshot();
  engine.preview(line.id, { name: "Preview only", points: [{ time: 12, price: 22 }, { time: 82, price: 72 }], style: { color: "#ef5350", lineWidth: 4 } });
  assert.equal(engine.get(line.id).name, "Preview only");
  assert.equal(engine.getCommittedAll()[0]?.name, original.name);
  assert.equal(engine.serialize().drawings[0]?.style.color, "#4c9ffe");
  engine.clearPreview(line.id);
  assert.deepEqual(engine.get(line.id), original);

  engine.preview(line.id, { name: "Committed", style: { color: "#22c55e" } });
  assert.equal(engine.commitPreview(line.id), true);
  assert.equal(engine.get(line.id).name, "Committed");
  assert.equal(engine.undo(), true);
  assert.equal(engine.get(line.id).name, original.name);
});

test("drawing workspace retains magnet snap modes", () => {
  const engine = new DrawingEngine();
  for (const mode of ["none", "weak", "strong", "indicator", "visible-ohlc"] as const) {
    engine.setSnapMode(mode);
    assert.equal(engine.getWorkspaceState().snapMode, mode);
  }
  engine.setKeepDrawing(true);
  const workspace = engine.getWorkspaceState();
  const restored = new DrawingEngine();
  restored.restoreWorkspaceState(workspace);
  assert.equal(restored.getWorkspaceState().keepDrawing, true);
  assert.equal(restored.getWorkspaceState().snapMode, "visible-ohlc");
});

test("drawing snapping uses pixel thresholds and raw visible primary-pane indicator values", () => {
  const pixelConverter = {
    xForTime: (time: number) => time / 10,
    yForPrice: (price: number) => 100 - price,
    timeForX: (x: number) => x * 10,
    priceForY: (y: number) => 100 - y,
  };
  const candles = [
    { time: 100, open: 50, high: 52, low: 48, close: 51, volume: 100 },
    { time: 200, open: 55, high: 57, low: 54, close: 56, volume: 120 },
  ];
  const original = { time: 101, price: 49.8 };
  assert.deepEqual(resolveDrawingSnap(original, "none", candles, [], pixelConverter), original);
  assert.deepEqual(resolveDrawingSnap(original, "weak", candles, [], pixelConverter), { time: 100, price: 50 });
  assert.deepEqual(resolveDrawingSnap({ time: 280, price: 50 }, "weak", candles, [], pixelConverter), { time: 280, price: 50 });
  assert.deepEqual(resolveDrawingSnap({ time: 280, price: 50 }, "strong", candles, [], pixelConverter), { time: 200, price: 54 });
  assert.deepEqual(resolveDrawingSnap({ time: 500, price: 50 }, "visible-ohlc", candles, [], pixelConverter), { time: 500, price: 50 });
  assert.deepEqual(resolveDrawingSnap(original, "strong", [], [], pixelConverter), original);

  const indicatorSeries = [
    { id: "overlay", type: "line" as const, paneId: "main", style: { visible: true }, data: [{ time: 100, value: 49.5 }] },
    { id: "hidden", type: "line" as const, paneId: "main", style: { visible: false }, data: [{ time: 100, value: 50 }] },
    { id: "secondary", type: "line" as const, paneId: "oscillator", style: { visible: true }, data: [{ time: 100, value: 50 }] },
  ];
  assert.deepEqual(resolveDrawingSnap({ time: 101, price: 49.8 }, "indicator", [], indicatorSeries, pixelConverter), { time: 100, price: 49.5 });
  assert.deepEqual(resolveDrawingSnap({ time: 101, price: 20 }, "indicator", [], indicatorSeries, pixelConverter), { time: 101, price: 20 });
  assert.deepEqual(resolveDrawingSnap(original, "indicator", [], [], pixelConverter), original);
});
