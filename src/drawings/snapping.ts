import type { Candle, SeriesPoint } from "../types.js";
import type { DrawingCoordinateConverter, DrawingPoint, DrawingSnapMode } from "./types.js";
import type { SeriesSnapshot } from "../core/series-store.js";

export const WEAK_DRAWING_SNAP_TOLERANCE_PX = 8;
export const STRONG_DRAWING_SNAP_TOLERANCE_PX = 24;
export const INDICATOR_DRAWING_SNAP_TOLERANCE_PX = 12;

/** Resolve snap targets in the chart coordinate system using raw visible model values. */
export function resolveDrawingSnap(
  point: DrawingPoint,
  mode: DrawingSnapMode | undefined,
  candles: readonly Candle[],
  series: readonly SeriesSnapshot[],
  converter: DrawingCoordinateConverter,
): DrawingPoint {
  if (mode === undefined || mode === "none") return point;
  const x = converter.xForTime(point.time);
  const y = converter.yForPrice(point.price);
  if (mode === "indicator") {
    let best: { point: DrawingPoint; distanceSquared: number } | null = null;
    for (const candidateSeries of series) {
      if (candidateSeries.paneId !== "main" || candidateSeries.style.visible === false) continue;
      if (candidateSeries.type !== "line" && candidateSeries.type !== "area" && candidateSeries.type !== "baseline" && candidateSeries.type !== "histogram") continue;
      for (const index of nearestIndices(candidateSeries.data, x, converter)) {
        const candidate = candidateSeries.data[index];
        if (candidate === undefined || !("value" in candidate) || !Number.isFinite(candidate.value)) continue;
        best = closest(best, { time: candidate.time, price: candidate.value }, x, y, converter);
      }
    }
    return best !== null && best.distanceSquared <= INDICATOR_DRAWING_SNAP_TOLERANCE_PX ** 2 ? best.point : point;
  }

  let best: { point: DrawingPoint; distanceSquared: number } | null = null;
  for (const index of nearestIndices(candles, x, converter)) {
    const candle = candles[index];
    if (candle === undefined) continue;
    for (const price of [candle.open, candle.high, candle.low, candle.close]) {
      best = closest(best, { time: candle.time, price }, x, y, converter);
    }
  }
  const tolerance = mode === "weak" ? WEAK_DRAWING_SNAP_TOLERANCE_PX : STRONG_DRAWING_SNAP_TOLERANCE_PX;
  return best !== null && best.distanceSquared <= tolerance ** 2 ? best.point : point;
}

function nearestIndices(points: readonly SeriesPoint[], x: number, converter: DrawingCoordinateConverter): readonly number[] {
  if (points.length === 0) return [];
  const ascending = converter.xForTime(points.at(-1)!.time) >= converter.xForTime(points[0]!.time);
  let low = 0;
  let high = points.length;
  while (low < high) {
    const middle = low + ((high - low) >>> 1);
    const candidateX = converter.xForTime(points[middle]!.time);
    if (ascending ? candidateX < x : candidateX > x) low = middle + 1;
    else high = middle;
  }
  return [low - 1, low].filter((index) => index >= 0 && index < points.length);
}

function closest(
  current: { point: DrawingPoint; distanceSquared: number } | null,
  candidate: DrawingPoint,
  x: number,
  y: number,
  converter: DrawingCoordinateConverter,
): { point: DrawingPoint; distanceSquared: number } {
  const dx = converter.xForTime(candidate.time) - x;
  const dy = converter.yForPrice(candidate.price) - y;
  const distanceSquared = dx * dx + dy * dy;
  return current === null || distanceSquared < current.distanceSquared ? { point: candidate, distanceSquared } : current;
}
