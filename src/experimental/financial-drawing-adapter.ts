import { builtInDrawingTools } from "../drawings/index.js";
import type { DrawingBounds, DrawingCoordinateConverter, DrawingRenderItem, DrawingSnapshot, DrawingToolDefinition } from "../drawings/types.js";
import type { FinancialDisplayDomain } from "./financial-display-domain.js";

const TOOL_BY_TYPE = new Map<string, DrawingToolDefinition>(builtInDrawingTools.map((tool) => [tool.type, tool]));

export interface FinancialDrawingProjection {
  readonly source: readonly { readonly time: number }[];
  readonly domain: FinancialDisplayDomain;
  readonly view: { readonly left: number; readonly pixelsPerUnit: number; readonly screenLeft: number };
  readonly bounds: DrawingBounds;
  readonly yForPrice: (price: number) => number;
  readonly priceForY: (y: number) => number;
}

export interface ProjectedFinancialDrawings {
  readonly renderItems: readonly DrawingRenderItem[];
  readonly unavailable: readonly { readonly id: string; readonly reason: "unknown-tool" | "invalid-anchors" | "source-unavailable" | "geometry-error" }[];
  readonly ambiguousAnchorIds: readonly string[];
}

/** Projects the canonical drawing catalog through source time into a financial display domain. */
export function projectFinancialDrawings(
  drawings: readonly DrawingSnapshot[],
  projection: FinancialDrawingProjection,
): ProjectedFinancialDrawings {
  const renderItems: DrawingRenderItem[] = [];
  const unavailable: Array<{ readonly id: string; readonly reason: ProjectedFinancialDrawings["unavailable"][number]["reason"] }> = [];
  const ambiguous = new Set<string>();
  const converter = createFinancialDrawingConverter(projection);
  const ordered = [...drawings].sort((left, right) => left.zIndex - right.zIndex);

  for (const snapshot of ordered) {
    if (snapshot.style.visible === false) continue;
    const tool = TOOL_BY_TYPE.get(snapshot.type);
    if (tool === undefined) {
      unavailable.push({ id: snapshot.id, reason: "unknown-tool" });
      continue;
    }
    if (snapshot.points.length < tool.minPoints || snapshot.points.length > tool.maxPoints) {
      unavailable.push({ id: snapshot.id, reason: "invalid-anchors" });
      continue;
    }
    let hasMissingSource = false;
    for (const point of snapshot.points) {
      const sourceIndex = exactSourceIndex(projection.source, point.time);
      const range = sourceIndex < 0 ? null : projection.domain.sourceToDisplayRange(sourceIndex);
      if (range === null) { hasMissingSource = true; break; }
      if (range.from !== range.to) ambiguous.add(snapshot.id);
    }
    if (hasMissingSource) {
      unavailable.push({ id: snapshot.id, reason: "source-unavailable" });
      continue;
    }
    try {
      tool.validate(snapshot);
      const geometries = tool.getGeometry(snapshot, converter, projection.bounds);
      if (!geometries.every(geometryIsFinite)) {
        unavailable.push({ id: snapshot.id, reason: "geometry-error" });
        continue;
      }
      renderItems.push({ snapshot, geometries });
    } catch {
      unavailable.push({ id: snapshot.id, reason: "geometry-error" });
    }
  }
  return { renderItems, unavailable, ambiguousAnchorIds: [...ambiguous] };
}

/** Uses the same catalog geometry as painting, so selection follows visible shapes. */
export function hitTestFinancialDrawings(
  drawings: readonly DrawingSnapshot[],
  x: number,
  y: number,
  tolerance: number,
  projection: FinancialDrawingProjection,
): { readonly id: string; readonly pointIndex: number | null } | null {
  const converter = createFinancialDrawingConverter(projection);
  const ordered = [...drawings].sort((left, right) => right.zIndex - left.zIndex);
  for (const snapshot of ordered) {
    if (snapshot.style.visible === false) continue;
    const tool = TOOL_BY_TYPE.get(snapshot.type);
    if (tool === undefined || snapshot.points.length < tool.minPoints || snapshot.points.length > tool.maxPoints) continue;
    if (snapshot.points.some((point) => {
      const index = exactSourceIndex(projection.source, point.time);
      return index < 0 || projection.domain.sourceToDisplayRange(index) === null;
    })) continue;
    try {
      if (tool.hitTest(snapshot, x, y, converter, projection.bounds, tolerance) >= 0) {
        return { id: snapshot.id, pointIndex: nearestAnchor(snapshot, x, y, converter, tolerance) };
      }
    } catch {
      // Invalid or temporarily unavailable drawing geometry is preserved but not interactive.
    }
  }
  return null;
}

export function getFinancialDrawingTool(type: string): DrawingToolDefinition | null {
  return TOOL_BY_TYPE.get(type) ?? null;
}

function createFinancialDrawingConverter(projection: FinancialDrawingProjection): DrawingCoordinateConverter {
  return {
    xForTime: (time) => {
      const sourceIndex = exactSourceIndex(projection.source, time);
      const range = sourceIndex < 0 ? null : projection.domain.sourceToDisplayRange(sourceIndex);
      return range === null ? Number.NaN : projection.domain.displayToScreen(range.to, projection.view) ?? Number.NaN;
    },
    yForPrice: projection.yForPrice,
    timeForX: (x) => {
      const index = projection.domain.screenToDisplay(x, projection.view);
      return index === null ? Number.NaN : projection.domain.displayToSource(index)?.sourceEndTime ?? Number.NaN;
    },
    priceForY: projection.priceForY,
  };
}

function exactSourceIndex(source: readonly { readonly time: number }[], time: number): number {
  let low = 0;
  let high = source.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (source[middle]!.time < time) low = middle + 1;
    else high = middle;
  }
  return source[low]?.time === time ? low : -1;
}

function nearestAnchor(snapshot: DrawingSnapshot, x: number, y: number, converter: DrawingCoordinateConverter, tolerance: number): number | null {
  let bestIndex: number | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (let index = 0; index < snapshot.points.length; index += 1) {
    const point = snapshot.points[index]!;
    const distance = Math.hypot(converter.xForTime(point.time) - x, converter.yForPrice(point.price) - y);
    if (distance < bestDistance) { bestDistance = distance; bestIndex = index; }
  }
  return bestDistance <= tolerance ? bestIndex : null;
}

function geometryIsFinite(geometry: DrawingRenderItem["geometries"][number]): boolean {
  const values: number[] = [];
  switch (geometry.kind) {
    case "line": values.push(geometry.from.x, geometry.from.y, geometry.to.x, geometry.to.y); break;
    case "rectangle": values.push(geometry.left, geometry.top, geometry.width, geometry.height); break;
    case "polyline": case "polygon": for (const point of geometry.points) values.push(point.x, point.y); break;
    case "ellipse": values.push(geometry.cx, geometry.cy, geometry.rx, geometry.ry); break;
    case "arc": case "sector": values.push(geometry.cx, geometry.cy, geometry.radius, geometry.startAngle, geometry.endAngle); break;
    case "quadratic": values.push(geometry.from.x, geometry.from.y, geometry.control.x, geometry.control.y, geometry.to.x, geometry.to.y); break;
    case "cubic": values.push(geometry.from.x, geometry.from.y, geometry.control1.x, geometry.control1.y, geometry.control2.x, geometry.control2.y, geometry.to.x, geometry.to.y); break;
    case "histogram": case "table": case "image": values.push(geometry.x, geometry.y, geometry.width, geometry.height); break;
    case "text": values.push(geometry.x, geometry.y); break;
  }
  return values.every(Number.isFinite);
}
