import { DrawingValidationError, type DrawingCoordinateConverter, type DrawingGeometry, type DrawingInputValue, type DrawingLevelStyle, type DrawingSnapshot, type DrawingToolDefinition } from "./types.js";

export const horizontalLineTool: DrawingToolDefinition = {
  type: "horizontal-line",
  minPoints: 1,
  maxPoints: 1,
  validate: requirePoints(1),
  getGeometry: (snapshot, converter, bounds) => [{ kind: "line", from: { x: bounds.left, y: converter.yForPrice(snapshot.points[0]!.price) }, to: { x: bounds.right, y: converter.yForPrice(snapshot.points[0]!.price) } }],
  hitTest: (snapshot, _x, y, converter, _bounds, tolerance) => Math.abs(y - converter.yForPrice(snapshot.points[0]!.price)) <= tolerance ? 0 : -1,
};

export const verticalLineTool: DrawingToolDefinition = {
  type: "vertical-line",
  minPoints: 1,
  maxPoints: 1,
  validate: requirePoints(1),
  getGeometry: (snapshot, converter, bounds) => [{ kind: "line", from: { x: converter.xForTime(snapshot.points[0]!.time), y: bounds.top }, to: { x: converter.xForTime(snapshot.points[0]!.time), y: bounds.bottom } }],
  hitTest: (snapshot, x, _y, converter, _bounds, tolerance) => Math.abs(x - converter.xForTime(snapshot.points[0]!.time)) <= tolerance ? 0 : -1,
};

export const trendLineTool: DrawingToolDefinition = {
  type: "trend-line",
  minPoints: 2,
  maxPoints: 2,
  validate: requirePoints(2),
  getGeometry: (snapshot, converter) => [{ kind: "line", from: screenPoint(snapshot.points[0]!, converter), to: screenPoint(snapshot.points[1]!, converter) }],
  hitTest: (snapshot, x, y, converter, _bounds, tolerance) => segmentDistance(x, y, screenPoint(snapshot.points[0]!, converter), screenPoint(snapshot.points[1]!, converter)) <= tolerance ? nearestPointIndex(snapshot, x, y, converter) : -1,
};

export const rayTool: DrawingToolDefinition = {
  type: "ray",
  minPoints: 2,
  maxPoints: 2,
  validate: requirePoints(2),
  getGeometry: (snapshot, converter, bounds) => {
    const first = screenPoint(snapshot.points[0]!, converter);
    const second = screenPoint(snapshot.points[1]!, converter);
    const line = clipLine(first, second, bounds, 0, Number.POSITIVE_INFINITY);
    return line === null ? [] : [{ kind: "line", from: line.from, to: line.to }];
  },
  hitTest: (snapshot, x, y, converter, bounds, tolerance) => lineHit(snapshot, x, y, converter, bounds, tolerance, 0, Number.POSITIVE_INFINITY),
};

export const extendedLineTool: DrawingToolDefinition = {
  type: "extended-line",
  minPoints: 2,
  maxPoints: 2,
  validate: requirePoints(2),
  getGeometry: (snapshot, converter, bounds) => {
    const line = clipLine(screenPoint(snapshot.points[0]!, converter), screenPoint(snapshot.points[1]!, converter), bounds, Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY);
    return line === null ? [] : [{ kind: "line", from: line.from, to: line.to }];
  },
  hitTest: (snapshot, x, y, converter, bounds, tolerance) => lineHit(snapshot, x, y, converter, bounds, tolerance, Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY),
};

export const parallelChannelTool: DrawingToolDefinition = {
  type: "parallel-channel",
  minPoints: 3,
  maxPoints: 3,
  validate: (snapshot) => {
    requirePoints(3)(snapshot);
    const first = snapshot.points[0]!;
    const second = snapshot.points[1]!;
    const third = snapshot.points[2]!;
    if (first.time === second.time && first.price === second.price) throw new DrawingValidationError("Parallel channel baseline requires two distinct points");
    if (first.time === third.time && first.price === third.price) throw new DrawingValidationError("Parallel channel offset requires a distinct point");
  },
  getGeometry: (snapshot, converter, bounds) => {
    const first = screenPoint(snapshot.points[0]!, converter);
    const second = screenPoint(snapshot.points[1]!, converter);
    const third = screenPoint(snapshot.points[2]!, converter);
    const dx = second.x - first.x;
    const dy = second.y - first.y;
    const length = Math.hypot(dx, dy);
    if (length === 0) return [];
    const normalX = -dy / length;
    const normalY = dx / length;
    const offset = (third.x - first.x) * normalX + (third.y - first.y) * normalY;
    const parallelStart = { x: first.x + normalX * offset, y: first.y + normalY * offset };
    const baseline = clipLine(first, second, bounds, Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY);
    const parallel = clipLine(parallelStart, { x: parallelStart.x + dx, y: parallelStart.y + dy }, bounds, Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY);
    return [baseline, parallel].filter((line): line is { kind: "line"; from: { x: number; y: number }; to: { x: number; y: number } } => line !== null).map((line) => ({ kind: "line", from: line.from, to: line.to }));
  },
  hitTest: (snapshot, x, y, converter, bounds, tolerance) => parallelChannelTool.getGeometry(snapshot, converter, bounds).some((geometry) => geometry.kind === "line" && segmentDistance(x, y, geometry.from, geometry.to) <= tolerance) ? 0 : -1,
};

export const rectangleTool: DrawingToolDefinition = {
  type: "rectangle",
  minPoints: 2,
  maxPoints: 2,
  validate: requirePoints(2),
  getGeometry: (snapshot, converter) => {
    const first = screenPoint(snapshot.points[0]!, converter);
    const second = screenPoint(snapshot.points[1]!, converter);
    return [{ kind: "rectangle", left: Math.min(first.x, second.x), top: Math.min(first.y, second.y), width: Math.abs(second.x - first.x), height: Math.abs(second.y - first.y) }];
  },
  hitTest: (snapshot, x, y, converter, _bounds, tolerance) => {
    const geometry = rectangleTool.getGeometry(snapshot, converter, { left: 0, right: 0, top: 0, bottom: 0 })[0];
    if (geometry?.kind !== "rectangle") return -1;
    const nearHorizontal = (Math.abs(y - geometry.top) <= tolerance || Math.abs(y - (geometry.top + geometry.height)) <= tolerance) && x >= geometry.left - tolerance && x <= geometry.left + geometry.width + tolerance;
    const nearVertical = (Math.abs(x - geometry.left) <= tolerance || Math.abs(x - (geometry.left + geometry.width)) <= tolerance) && y >= geometry.top - tolerance && y <= geometry.top + geometry.height + tolerance;
    return nearHorizontal || nearVertical ? nearestPointIndex(snapshot, x, y, converter) : -1;
  },
};

export const fibonacciRetracementTool: DrawingToolDefinition = {
  type: "fibonacci-retracement",
  minPoints: 2,
  maxPoints: 2,
  validate: requirePoints(2),
  getGeometry: (snapshot, converter, bounds) => {
    const first = snapshot.points[0]!;
    const second = snapshot.points[1]!;
    const levels = fibonacciLevels(snapshot.style.levels);
    return levels.map((level, index) => {
      const levelStyle = resolveLevelStyle(snapshot, level, index);
      if (levelStyle?.enabled === false) return null;
      const price = first.price + (second.price - first.price) * level;
      const line: Extract<DrawingGeometry, { kind: "line" }> = {
        kind: "line" as const,
        from: { x: converter.xForTime(first.time), y: converter.yForPrice(price) },
        to: { x: bounds.right, y: converter.yForPrice(price) },
        ...(snapshot.style.showLabels === false || levelStyle?.showLabel === false ? {} : { label: levelStyle?.name ?? `${(level * 100).toFixed(1)}%` }),
        ...(levelStyle === undefined ? {} : { style: levelStyle }),
      };
      return line;
    }).filter((line): line is Extract<DrawingGeometry, { kind: "line" }> => line !== null);
  },
  hitTest: (snapshot, x, y, converter, bounds, tolerance) => fibonacciRetracementTool.getGeometry(snapshot, converter, bounds).some((geometry) => geometry.kind === "line" && segmentDistance(x, y, geometry.from, geometry.to) <= tolerance) ? 0 : -1,
};

export const fibonacciExtensionTool: DrawingToolDefinition = {
  type: "fibonacci-extension",
  minPoints: 3,
  maxPoints: 3,
  validate: requirePoints(3),
  getGeometry: (snapshot, converter, bounds) => {
    const start = snapshot.points[0]!;
    const end = snapshot.points[1]!;
    const retracement = snapshot.points[2]!;
    const levels = snapshot.style.levels === undefined
      ? [0, 0.618, 1, 1.272, 1.618, 2.618]
      : fibonacciLevels(snapshot.style.levels);
    return levels.map((level, index) => {
      const levelStyle = resolveLevelStyle(snapshot, level, index);
      if (levelStyle?.enabled === false) return null;
      const price = retracement.price + (end.price - start.price) * level;
      const line: Extract<DrawingGeometry, { kind: "line" }> = {
        kind: "line" as const,
        from: { x: converter.xForTime(retracement.time), y: converter.yForPrice(price) },
        to: { x: bounds.right, y: converter.yForPrice(price) },
        ...(snapshot.style.showLabels === false || levelStyle?.showLabel === false ? {} : { label: levelStyle?.name ?? `${(level * 100).toFixed(1)}%` }),
        ...(levelStyle === undefined ? {} : { style: levelStyle }),
      };
      return line;
    }).filter((line): line is Extract<DrawingGeometry, { kind: "line" }> => line !== null);
  },
  hitTest: (snapshot, x, y, converter, bounds, tolerance) => fibonacciExtensionTool.getGeometry(snapshot, converter, bounds).some((geometry) => geometry.kind === "line" && segmentDistance(x, y, geometry.from, geometry.to) <= tolerance) ? 0 : -1,
};

export const priceRangeTool: DrawingToolDefinition = {
  type: "price-range",
  minPoints: 2,
  maxPoints: 2,
  validate: requirePoints(2),
  getGeometry: (snapshot, converter) => {
    const first = screenPoint(snapshot.points[0]!, converter);
    const second = screenPoint(snapshot.points[1]!, converter);
    const start = snapshot.points[0]!;
    const end = snapshot.points[1]!;
    const change = end.price - start.price;
    const percent = start.price === 0 ? "n/a" : `${(change / start.price * 100).toFixed(2)}%`;
    const rectangle = { kind: "rectangle" as const, left: Math.min(first.x, second.x), top: Math.min(first.y, second.y), width: Math.abs(second.x - first.x), height: Math.abs(second.y - first.y) };
    return snapshot.style.showStatistics === false
      ? [rectangle]
      : [rectangle, { kind: "text" as const, x: Math.min(first.x, second.x) + 4, y: Math.min(first.y, second.y) + 4, text: `${change >= 0 ? "+" : ""}${change.toFixed(2)} (${percent})` }];
  },
  hitTest: (snapshot, x, y, converter, _bounds, tolerance) => rectangleHit(snapshot, x, y, converter, tolerance),
};

export const dateRangeTool: DrawingToolDefinition = {
  type: "date-range",
  minPoints: 2,
  maxPoints: 2,
  validate: requirePoints(2),
  getGeometry: (snapshot, converter, bounds) => {
    const first = screenPoint(snapshot.points[0]!, converter);
    const second = screenPoint(snapshot.points[1]!, converter);
    const duration = Math.abs(snapshot.points[1]!.time - snapshot.points[0]!.time);
    const rectangle = { kind: "rectangle" as const, left: Math.min(first.x, second.x), top: bounds.top, width: Math.abs(second.x - first.x), height: bounds.bottom - bounds.top };
    return snapshot.style.showStatistics === false
      ? [rectangle]
      : [rectangle, { kind: "text" as const, x: Math.min(first.x, second.x) + 4, y: bounds.top + 4, text: formatDuration(duration) }];
  },
  hitTest: (snapshot, x, y, converter, bounds, tolerance) => {
    const first = converter.xForTime(snapshot.points[0]!.time);
    const second = converter.xForTime(snapshot.points[1]!.time);
    const left = Math.min(first, second);
    const right = Math.max(first, second);
    return (Math.abs(x - left) <= tolerance || Math.abs(x - right) <= tolerance) && y >= bounds.top - tolerance && y <= bounds.bottom + tolerance ? 0 : -1;
  },
};

export const longPositionTool = createPositionTool("long-position");
export const shortPositionTool = createPositionTool("short-position");

export const textTool: DrawingToolDefinition = {
  type: "text",
  minPoints: 1,
  maxPoints: 1,
  validate: (snapshot) => {
    requirePoints(1)(snapshot);
    if (snapshot.text === undefined || snapshot.text.trim() === "") throw new DrawingValidationError("Text drawing requires non-empty text");
  },
  getGeometry: (snapshot, converter) => [{ kind: "text", x: converter.xForTime(snapshot.points[0]!.time), y: converter.yForPrice(snapshot.points[0]!.price), text: snapshot.text ?? "" }],
  hitTest: (snapshot, x, y, converter, _bounds, tolerance) => {
    const point = snapshot.points[0]!;
    return Math.hypot(x - converter.xForTime(point.time), y - converter.yForPrice(point.price)) <= 32 + tolerance ? 0 : -1;
  },
};

export const horizontalRayTool: DrawingToolDefinition = {
  type: "horizontal-ray",
  minPoints: 1,
  maxPoints: 1,
  validate: requirePoints(1),
  getGeometry: (snapshot, converter, bounds) => [{ kind: "line", from: { x: converter.xForTime(snapshot.points[0]!.time), y: converter.yForPrice(snapshot.points[0]!.price) }, to: { x: bounds.right, y: converter.yForPrice(snapshot.points[0]!.price) } }],
  hitTest: (snapshot, x, y, converter, bounds, tolerance) => {
    const anchor = screenPoint(snapshot.points[0]!, converter);
    return x >= anchor.x - tolerance && x <= bounds.right + tolerance && Math.abs(y - anchor.y) <= tolerance ? 0 : -1;
  },
};

export const crossLineTool: DrawingToolDefinition = {
  type: "cross-line",
  minPoints: 1,
  maxPoints: 1,
  validate: requirePoints(1),
  getGeometry: (snapshot, converter, bounds) => {
    const point = screenPoint(snapshot.points[0]!, converter);
    return [
      { kind: "line", from: { x: bounds.left, y: point.y }, to: { x: bounds.right, y: point.y } },
      { kind: "line", from: { x: point.x, y: bounds.top }, to: { x: point.x, y: bounds.bottom } },
    ];
  },
  hitTest: (snapshot, x, y, converter, _bounds, tolerance) => {
    const point = screenPoint(snapshot.points[0]!, converter);
    return Math.abs(x - point.x) <= tolerance || Math.abs(y - point.y) <= tolerance ? 0 : -1;
  },
};

export const infoLineTool = createInfoLineTool("info-line");
export const trendAngleTool = createInfoLineTool("trend-angle");
export const arrowTool = createArrowTool("arrow");
export const dotTool = createDotTool("dot");

export const regressionChannelTool = createParallelVariant("regression-channel");
export const regressionTrendTool = createParallelVariant("regression-trend");
export const flatTopChannelTool = createFlatChannelTool("flat-top-channel", "top");
export const flatBottomChannelTool = createFlatChannelTool("flat-bottom-channel", "bottom");
export const pitchforkTool = createPitchforkTool("pitchfork");
export const insidePitchforkTool = createPitchforkTool("inside-pitchfork");
export const schiffPitchforkTool = createPitchforkTool("schiff-pitchfork");
export const modifiedSchiffPitchforkTool = createPitchforkTool("modified-schiff-pitchfork");

export const rotatedRectangleTool = createRotatedRectangleTool();
export const ellipseTool = createEllipseTool("ellipse", false);
export const circleTool = createEllipseTool("circle", true);
export const triangleTool = createPolylineTool("triangle", 3, 3, true);
export const polylineTool = createPolylineTool("polyline", 2, 128, false);
export const pathTool = createPolylineTool("path", 2, 256, false);
export const brushTool = createPolylineTool("brush", 2, 512, false);
export const freehandTool = createPolylineTool("freehand", 2, 512, false);
export const highlighterTool = createPolylineTool("highlighter", 2, 512, false);
export const arcTool = createArcTool();
export const curveTool = createCurveTool();

export const fibonacciChannelTool = createFibonacciChannelTool();
export const fibonacciTimeZonesTool = createFibonacciTimeZonesTool("fibonacci-time-zones");
export const fibonacciTimeZoneTool = createFibonacciTimeZonesTool("fibonacci-time-zone");
export const fibonacciCirclesTool = createFibonacciCirclesTool();
export const fibonacciArcsTool = createFibonacciArcsTool();
export const fibonacciFanTool = createFanTool("fibonacci-fan", [0.236, 0.382, 0.5, 0.618, 0.786, 1]);
export const fibonacciWedgeTool = createPolylineTool("fibonacci-wedge", 3, 3, true);
export const gannFanTool = createFanTool("gann-fan", [0.125, 0.25, 0.5, 1, 2, 4, 8]);
export const gannBoxTool = createGannBoxTool();

export const abcdTool = createPatternTool("abcd", 4, 4);
export const xabcdTool = createPatternTool("xabcd", 5, 5);
export const headAndShouldersTool = createPatternTool("head-and-shoulders", 5, 5);
export const trianglePatternTool = createPatternTool("triangle-pattern", 3, 3);
export const elliottWaveImpulseTool = createPatternTool("elliott-wave-impulse", 6, 6);
export const elliottWaveCorrectionTool = createPatternTool("elliott-wave-correction", 4, 4);
export const cyclicLinesTool = createCyclicLinesTool();

export const datePriceRangeTool = createDatePriceRangeTool("date-price-range");
export const rulerTool = createDatePriceRangeTool("ruler");
export const riskRewardTool = createPositionTool("risk-reward");
export const forecastProjectionTool = createForecastTool();
export const anchoredVwapDrawingTool = createAnchoredVwapTool();

export const anchoredTextTool = createAnnotationTool("anchored-text", 1, 1, true);
export const noteTool = createAnnotationTool("note", 1, 1, true);
export const calloutTool = createAnnotationTool("callout", 2, 2, true);
export const priceLabelTool = createAnnotationTool("price-label", 1, 1, false);
export const arrowMarkerTool = createMarkerTool("arrow-marker", "arrow");
export const flagMarkerTool = createMarkerTool("flag-marker", "flag");
export const verticalAnnotationLabelTool = createAnnotationTool("vertical-annotation-label", 1, 1, false, "vertical");
export const horizontalAnnotationLabelTool = createAnnotationTool("horizontal-annotation-label", 1, 1, false, "horizontal");

// Additional drawing tools. Each has a dedicated definition so it can be
// independently configured, rendered and hit-tested through the public API.
export const disjointChannelTool = createDisjointChannelTool();
export const doubleCurveTool = createDoubleCurveTool();
export const fibonacciTrendExtensionTool = aliasTool("fibonacci-trend-extension", fibonacciExtensionTool);
export const fibonacciTrendTimeTool = createFibonacciTrendTimeTool();
export const fibonacciSpeedResistanceFanTool = createFanTool("fibonacci-speed-resistance-fan", [0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.618]);
export const fibonacciSpeedResistanceArcsTool = createFibonacciSpeedResistanceArcsTool();
export const fibonacciSpiralTool = createFibonacciSpiralTool();
export const pitchfanTool = createPitchforkTool("pitchfan");
export const gannSquareTool = createGannSquareTool("gann-square", false);
export const gannSquareFixedTool = createGannSquareTool("gann-square-fixed", true);
export const cypherTool = createPatternTool("cypher", 5, 5);
export const threeDrivesTool = createPatternTool("three-drives", 6, 6);
export const timeCyclesTool = createCyclicLinesToolWithType("time-cycles");
export const sineLineTool = createSineLineTool();
export const measureTool = createDatePriceRangeTool("measure");
export const zoomInTool = createZoomInTool();
export const positionForecastTool = createForecastVariant("position-forecast");
export const barsPatternTool = createBarsPatternTool();
export const ghostFeedTool = createGhostFeedTool();
export const sectorTool = createSectorTool();
export const fixedRangeVolumeProfileTool = createVolumeProfileTool("fixed-range-volume-profile", 2, 2);
export const anchoredVolumeProfileTool = createVolumeProfileTool("anchored-volume-profile", 1, 2);
export const priceNoteTool = createAnnotationTool("price-note", 1, 1, false);
export const pinTool = createPinTool();
export const tableTool = createTableTool();
export const commentTool = createAnnotationTool("comment", 1, 1, false);
export const signpostTool = createSignpostTool();
export const imageTool = createImageTool();
export const iconTool = createIconTool("icon");
export const stickerTool = createIconTool("sticker");
export const arrowMarksTool = createArrowMarksTool();

const rawBuiltInDrawingTools: readonly DrawingToolDefinition[] = [
  horizontalLineTool,
  verticalLineTool,
  trendLineTool,
  rayTool,
  extendedLineTool,
  parallelChannelTool,
  rectangleTool,
  fibonacciRetracementTool,
  fibonacciExtensionTool,
  priceRangeTool,
  dateRangeTool,
  longPositionTool,
  shortPositionTool,
  textTool,
  horizontalRayTool,
  crossLineTool,
  infoLineTool,
  trendAngleTool,
  arrowTool,
  dotTool,
  regressionChannelTool,
  regressionTrendTool,
  flatTopChannelTool,
  flatBottomChannelTool,
  pitchforkTool,
  insidePitchforkTool,
  schiffPitchforkTool,
  modifiedSchiffPitchforkTool,
  rotatedRectangleTool,
  ellipseTool,
  circleTool,
  triangleTool,
  polylineTool,
  pathTool,
  brushTool,
  freehandTool,
  highlighterTool,
  arcTool,
  curveTool,
  fibonacciChannelTool,
  fibonacciTimeZonesTool,
  fibonacciTimeZoneTool,
  fibonacciCirclesTool,
  fibonacciArcsTool,
  fibonacciFanTool,
  fibonacciWedgeTool,
  gannFanTool,
  gannBoxTool,
  abcdTool,
  xabcdTool,
  headAndShouldersTool,
  trianglePatternTool,
  elliottWaveImpulseTool,
  elliottWaveCorrectionTool,
  cyclicLinesTool,
  datePriceRangeTool,
  rulerTool,
  riskRewardTool,
  forecastProjectionTool,
  anchoredVwapDrawingTool,
  anchoredTextTool,
  noteTool,
  calloutTool,
  priceLabelTool,
  arrowMarkerTool,
  flagMarkerTool,
  verticalAnnotationLabelTool,
  horizontalAnnotationLabelTool,
  disjointChannelTool,
  doubleCurveTool,
  fibonacciTrendExtensionTool,
  fibonacciTrendTimeTool,
  fibonacciSpeedResistanceFanTool,
  fibonacciSpeedResistanceArcsTool,
  fibonacciSpiralTool,
  pitchfanTool,
  gannSquareTool,
  gannSquareFixedTool,
  cypherTool,
  threeDrivesTool,
  timeCyclesTool,
  sineLineTool,
  measureTool,
  zoomInTool,
  positionForecastTool,
  barsPatternTool,
  ghostFeedTool,
  sectorTool,
  fixedRangeVolumeProfileTool,
  anchoredVolumeProfileTool,
  priceNoteTool,
  pinTool,
  tableTool,
  commentTool,
  signpostTool,
  imageTool,
  iconTool,
  stickerTool,
  arrowMarksTool,
];

export const builtInDrawingTools: readonly DrawingToolDefinition[] = rawBuiltInDrawingTools.map(decorateTool);

function aliasTool(type: string, base: DrawingToolDefinition): DrawingToolDefinition {
  return {
    ...base,
    type,
    canonicalType: base.canonicalType ?? base.type,
    aliasOf: base.canonicalType ?? base.type,
    getGeometry: (snapshot, converter, bounds) => base.getGeometry(snapshot, converter, bounds),
    hitTest: (snapshot, x, y, converter, bounds, tolerance) => base.hitTest(snapshot, x, y, converter, bounds, tolerance),
  };
}

function createDisjointChannelTool(): DrawingToolDefinition {
  return {
    type: "disjoint-channel",
    minPoints: 4,
    maxPoints: 4,
    validate: requirePoints(4),
    getGeometry: (snapshot, converter, bounds) => {
      const first = clipLine(screenPoint(snapshot.points[0]!, converter), screenPoint(snapshot.points[1]!, converter), bounds, Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY);
      const second = clipLine(screenPoint(snapshot.points[2]!, converter), screenPoint(snapshot.points[3]!, converter), bounds, Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY);
      return [first, second].filter((line): line is { from: ScreenPoint; to: ScreenPoint } => line !== null).map((line) => ({ kind: "line" as const, from: line.from, to: line.to }));
    },
    hitTest: (snapshot, x, y, converter, bounds, tolerance) => geometryHit(createDisjointChannelTool().getGeometry(snapshot, converter, bounds), x, y, tolerance) ? nearestPointIndex(snapshot, x, y, converter) : -1,
  };
}

function createDoubleCurveTool(): DrawingToolDefinition {
  return {
    type: "double-curve",
    minPoints: 4,
    maxPoints: 4,
    validate: requirePoints(4),
    getGeometry: (snapshot, converter) => {
      const points = snapshot.points.map((point) => screenPoint(point, converter));
      return [
        { kind: "quadratic" as const, from: points[0]!, control: points[1]!, to: points[2]! },
        { kind: "quadratic" as const, from: points[1]!, control: points[2]!, to: points[3]! },
      ];
    },
    hitTest: (snapshot, x, y, converter, _bounds, tolerance) => geometryHit(createDoubleCurveTool().getGeometry(snapshot, converter, { left: 0, right: 0, top: 0, bottom: 0 }), x, y, tolerance) ? nearestPointIndex(snapshot, x, y, converter) : -1,
  };
}

function createFibonacciTrendTimeTool(): DrawingToolDefinition {
  return {
    type: "fibonacci-trend-time",
    minPoints: 3,
    maxPoints: 3,
    validate: requirePoints(3),
    getGeometry: (snapshot, converter, bounds) => {
      const first = snapshot.points[0]!;
      const delta = Math.max(1, Math.abs(snapshot.points[1]!.time - first.time));
      const direction = snapshot.points[1]!.time >= first.time ? 1 : -1;
      const levels = fibonacciLevels(snapshot.style.levels ?? [0, 0.382, 0.618, 1, 1.618, 2.618]);
      return levels.map((level) => {
        const x = converter.xForTime(Math.max(0, Math.round(first.time + direction * delta * level)));
        return { kind: "line" as const, from: { x, y: bounds.top }, to: { x, y: bounds.bottom }, ...(snapshot.style.showLabels === false ? {} : { label: `T${level}` }) };
      });
    },
    hitTest: (snapshot, x, y, converter, bounds, tolerance) => geometryHit(createFibonacciTrendTimeTool().getGeometry(snapshot, converter, bounds), x, y, tolerance) ? 0 : -1,
  };
}

function createFibonacciSpeedResistanceArcsTool(): DrawingToolDefinition {
  return {
    type: "fibonacci-speed-resistance-arcs",
    minPoints: 2,
    maxPoints: 2,
    validate: requirePoints(2),
    getGeometry: (snapshot, converter) => {
      const center = screenPoint(snapshot.points[0]!, converter);
      const edge = screenPoint(snapshot.points[1]!, converter);
      const radius = Math.max(1, Math.hypot(edge.x - center.x, edge.y - center.y));
      return fibonacciLevels(snapshot.style.levels ?? [0.382, 0.5, 0.618, 1, 1.618]).map((level) => ({ kind: "arc" as const, cx: center.x, cy: center.y, radius: radius * level, startAngle: 0, endAngle: Math.PI }));
    },
    hitTest: (snapshot, x, y, converter, bounds, tolerance) => geometryHit(createFibonacciSpeedResistanceArcsTool().getGeometry(snapshot, converter, bounds), x, y, tolerance) ? 0 : -1,
  };
}

function createFibonacciSpiralTool(): DrawingToolDefinition {
  return {
    type: "fibonacci-spiral",
    minPoints: 2,
    maxPoints: 2,
    validate: requirePoints(2),
    getGeometry: (snapshot, converter) => {
      const center = screenPoint(snapshot.points[0]!, converter);
      const edge = screenPoint(snapshot.points[1]!, converter);
      const baseRadius = Math.max(2, Math.hypot(edge.x - center.x, edge.y - center.y));
      const turns = Math.max(1, Math.min(6, inputNumber(snapshot, "turns", 2)));
      const points = Array.from({ length: 65 }, (_, index) => {
        const progress = index / 64;
        const angle = progress * turns * Math.PI * 2;
        const radius = baseRadius * (0.12 + progress);
        return { x: center.x + Math.cos(angle) * radius, y: center.y + Math.sin(angle) * radius };
      });
      return [{ kind: "polyline", points }];
    },
    hitTest: (snapshot, x, y, converter, bounds, tolerance) => geometryHit(createFibonacciSpiralTool().getGeometry(snapshot, converter, bounds), x, y, tolerance) ? 0 : -1,
  };
}

function createGannSquareTool(type: string, fixed: boolean): DrawingToolDefinition {
  return {
    type,
    minPoints: 2,
    maxPoints: 2,
    validate: requirePoints(2),
    getGeometry: (snapshot, converter) => {
      const first = screenPoint(snapshot.points[0]!, converter);
      const second = screenPoint(snapshot.points[1]!, converter);
      const left = Math.min(first.x, second.x);
      const top = Math.min(first.y, second.y);
      const size = fixed ? Math.max(Math.abs(second.x - first.x), Math.abs(second.y - first.y)) : undefined;
      const width = size ?? Math.abs(second.x - first.x);
      const height = size ?? Math.abs(second.y - first.y);
      const right = left + width;
      const bottom = top + height;
      return [
        { kind: "rectangle" as const, left, top, width, height },
        { kind: "line" as const, from: { x: left, y: top }, to: { x: right, y: bottom } },
        { kind: "line" as const, from: { x: right, y: top }, to: { x: left, y: bottom } },
        { kind: "line" as const, from: { x: left + width / 2, y: top }, to: { x: left + width / 2, y: bottom } },
        { kind: "line" as const, from: { x: left, y: top + height / 2 }, to: { x: right, y: top + height / 2 } },
      ];
    },
    hitTest: (snapshot, x, y, converter, bounds, tolerance) => geometryHit(createGannSquareTool(type, fixed).getGeometry(snapshot, converter, bounds), x, y, tolerance) ? nearestPointIndex(snapshot, x, y, converter) : -1,
  };
}

function createSineLineTool(): DrawingToolDefinition {
  return {
    type: "sine-line",
    minPoints: 2,
    maxPoints: 2,
    validate: requirePoints(2),
    getGeometry: (snapshot, converter) => {
      const first = screenPoint(snapshot.points[0]!, converter);
      const second = screenPoint(snapshot.points[1]!, converter);
      const width = Math.max(12, second.x - first.x);
      const midpoint = (first.y + second.y) / 2;
      const amplitude = Math.max(8, Math.abs(second.y - first.y) / 2);
      const points = Array.from({ length: 49 }, (_, index) => {
        const progress = index / 48;
        return { x: first.x + width * progress, y: midpoint + Math.sin(progress * Math.PI * 2) * amplitude };
      });
      return [{ kind: "polyline", points }];
    },
    hitTest: (snapshot, x, y, converter, bounds, tolerance) => geometryHit(createSineLineTool().getGeometry(snapshot, converter, bounds), x, y, tolerance) ? nearestPointIndex(snapshot, x, y, converter) : -1,
  };
}

function createZoomInTool(): DrawingToolDefinition {
  return aliasTool("zoom-in", rectangleTool);
}

function createForecastVariant(type: string): DrawingToolDefinition {
  return aliasTool(type, forecastProjectionTool);
}

function createBarsPatternTool(): DrawingToolDefinition {
  return {
    type: "bars-pattern",
    minPoints: 3,
    maxPoints: 3,
    validate: requirePoints(3),
    getGeometry: (snapshot, converter) => {
      const first = screenPoint(snapshot.points[0]!, converter);
      const second = screenPoint(snapshot.points[1]!, converter);
      const target = screenPoint(snapshot.points[2]!, converter);
      const dx = second.x - first.x;
      const dy = second.y - first.y;
      return [{ kind: "polyline", closed: true, points: [target, { x: target.x + dx, y: target.y + dy }, { x: target.x + dx, y: target.y }, target] }];
    },
    hitTest: (snapshot, x, y, converter, bounds, tolerance) => geometryHit(createBarsPatternTool().getGeometry(snapshot, converter, bounds), x, y, tolerance) ? nearestPointIndex(snapshot, x, y, converter) : -1,
  };
}

function createGhostFeedTool(): DrawingToolDefinition {
  return {
    type: "ghost-feed",
    minPoints: 2,
    maxPoints: 2,
    validate: requirePoints(2),
    getGeometry: (snapshot, converter) => {
      const first = screenPoint(snapshot.points[0]!, converter);
      const second = screenPoint(snapshot.points[1]!, converter);
      const dx = second.x - first.x;
      const dy = second.y - first.y;
      return [
        { kind: "polyline", points: [first, second, { x: second.x + dx, y: second.y + dy }, { x: second.x + 2 * dx, y: second.y + 2 * dy }] },
        { kind: "line", from: second, to: { x: second.x + 2 * dx, y: second.y + 2 * dy } },
      ];
    },
    hitTest: (snapshot, x, y, converter, bounds, tolerance) => geometryHit(createGhostFeedTool().getGeometry(snapshot, converter, bounds), x, y, tolerance) ? nearestPointIndex(snapshot, x, y, converter) : -1,
  };
}

function createSectorTool(): DrawingToolDefinition {
  return {
    type: "sector",
    minPoints: 3,
    maxPoints: 3,
    validate: requirePoints(3),
    getGeometry: (snapshot, converter) => {
      const center = screenPoint(snapshot.points[0]!, converter);
      const start = screenPoint(snapshot.points[1]!, converter);
      const end = screenPoint(snapshot.points[2]!, converter);
      let startAngle = Math.atan2(start.y - center.y, start.x - center.x);
      let endAngle = Math.atan2(end.y - center.y, end.x - center.x);
      while (endAngle < startAngle) endAngle += Math.PI * 2;
      return [{ kind: "sector", cx: center.x, cy: center.y, radius: Math.max(1, Math.hypot(start.x - center.x, start.y - center.y)), startAngle, endAngle }];
    },
    hitTest: (snapshot, x, y, converter, bounds, tolerance) => geometryHit(createSectorTool().getGeometry(snapshot, converter, bounds), x, y, tolerance) ? nearestPointIndex(snapshot, x, y, converter) : -1,
  };
}

function createVolumeProfileTool(type: string, minPoints: number, maxPoints: number): DrawingToolDefinition {
  return {
    type,
    minPoints,
    maxPoints,
    validate: requireAtLeast(minPoints, maxPoints),
    getGeometry: (snapshot, converter, bounds) => {
      const rows = volumeProfileRows(snapshot);
      const anchor = converter.xForTime(snapshot.points[0]!.time);
      const end = snapshot.points[1] === undefined ? bounds.right : converter.xForTime(snapshot.points[1]!.time);
      const left = Math.min(anchor, end);
      const range = Math.max(24, Math.abs(end - anchor));
      const maxVolume = Math.max(1, ...rows.map((row) => row.volume));
      const rowHeight = Math.max(3, (bounds.bottom - bounds.top) / (rows.length * 1.8));
      return rows.map((row) => {
        const y = converter.yForPrice(row.price) - rowHeight / 2;
        return { kind: "histogram" as const, x: left, y, width: range * row.volume / maxVolume, height: rowHeight, ...(snapshot.style.showLabels === false ? {} : { label: row.volume.toFixed(0) }) };
      });
    },
    hitTest: (snapshot, x, y, converter, bounds, tolerance) => geometryHit(createVolumeProfileTool(type, minPoints, maxPoints).getGeometry(snapshot, converter, bounds), x, y, tolerance) ? 0 : -1,
  };
}

function createPinTool(): DrawingToolDefinition {
  return {
    type: "pin",
    minPoints: 1,
    maxPoints: 1,
    validate: requirePoints(1),
    getGeometry: (snapshot, converter) => {
      const point = screenPoint(snapshot.points[0]!, converter);
      return [{ kind: "line", from: point, to: { x: point.x, y: point.y + 16 } }, { kind: "ellipse", cx: point.x, cy: point.y, rx: 6, ry: 6 }];
    },
    hitTest: (snapshot, x, y, converter, bounds, tolerance) => geometryHit(createPinTool().getGeometry(snapshot, converter, bounds), x, y, tolerance) ? 0 : -1,
  };
}

function createTableTool(): DrawingToolDefinition {
  return {
    type: "table",
    minPoints: 2,
    maxPoints: 2,
    validate: requirePoints(2),
    getGeometry: (snapshot, converter) => {
      const first = screenPoint(snapshot.points[0]!, converter);
      const second = screenPoint(snapshot.points[1]!, converter);
      const rows = inputTableRows(snapshot);
      return [{ kind: "table", x: Math.min(first.x, second.x), y: Math.min(first.y, second.y), width: Math.max(32, Math.abs(second.x - first.x)), height: Math.max(24, Math.abs(second.y - first.y)), rows }];
    },
    hitTest: (snapshot, x, y, converter, bounds, tolerance) => geometryHit(createTableTool().getGeometry(snapshot, converter, bounds), x, y, tolerance) ? 0 : -1,
  };
}

function createSignpostTool(): DrawingToolDefinition {
  return {
    type: "signpost",
    minPoints: 2,
    maxPoints: 2,
    validate: requirePoints(2),
    getGeometry: (snapshot, converter) => {
      const anchor = screenPoint(snapshot.points[0]!, converter);
      const label = screenPoint(snapshot.points[1]!, converter);
      const text = inputString(snapshot, "label", snapshot.text?.trim() || "Signpost");
      return [{ kind: "line", from: anchor, to: label }, { kind: "rectangle", left: label.x, top: label.y - 18, width: Math.max(52, text.length * 7 + 12), height: 20 }, { kind: "text", x: label.x + 6, y: label.y - 14, text }];
    },
    hitTest: (snapshot, x, y, converter, bounds, tolerance) => geometryHit(createSignpostTool().getGeometry(snapshot, converter, bounds), x, y, tolerance) ? nearestPointIndex(snapshot, x, y, converter) : -1,
  };
}

function createImageTool(): DrawingToolDefinition {
  return {
    type: "image",
    minPoints: 2,
    maxPoints: 2,
    validate: requirePoints(2),
    getGeometry: (snapshot, converter) => {
      const first = screenPoint(snapshot.points[0]!, converter);
      const second = screenPoint(snapshot.points[1]!, converter);
      return [{ kind: "image", x: Math.min(first.x, second.x), y: Math.min(first.y, second.y), width: Math.max(1, Math.abs(second.x - first.x)), height: Math.max(1, Math.abs(second.y - first.y)), source: inputString(snapshot, "source", "") }];
    },
    hitTest: (snapshot, x, y, converter, bounds, tolerance) => geometryHit(createImageTool().getGeometry(snapshot, converter, bounds), x, y, tolerance) ? 0 : -1,
  };
}

function createIconTool(type: string): DrawingToolDefinition {
  return {
    type,
    minPoints: 1,
    maxPoints: 1,
    validate: requirePoints(1),
    getGeometry: (snapshot, converter) => {
      const point = screenPoint(snapshot.points[0]!, converter);
      return [{ kind: "text", x: point.x, y: point.y, text: inputString(snapshot, "icon", type === "sticker" ? "◆" : "★") }];
    },
    hitTest: (snapshot, x, y, converter, _bounds, tolerance) => {
      const point = screenPoint(snapshot.points[0]!, converter);
      return Math.hypot(x - point.x, y - point.y) <= 20 + tolerance ? 0 : -1;
    },
  };
}

function createArrowMarksTool(): DrawingToolDefinition {
  return {
    type: "arrow-marks",
    minPoints: 2,
    maxPoints: 128,
    validate: requireAtLeast(2, 128),
    getGeometry: (snapshot, converter) => arrowMarksGeometry(snapshot, converter),
    hitTest: (snapshot, x, y, converter, _bounds, tolerance) => geometryHit(arrowMarksGeometry(snapshot, converter), x, y, tolerance) ? nearestPointIndex(snapshot, x, y, converter) : -1,
  };
}

function arrowMarksGeometry(snapshot: DrawingSnapshot, converter: DrawingCoordinateConverter): readonly DrawingGeometry[] {
  const geometries: DrawingGeometry[] = [];
  for (let index = 0; index < snapshot.points.length - 1; index += 1) {
    const from = screenPoint(snapshot.points[index]!, converter);
    const to = screenPoint(snapshot.points[index + 1]!, converter);
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    const size = 7;
    geometries.push({ kind: "line", from, to });
    geometries.push({ kind: "line", from: { x: to.x - Math.cos(angle - Math.PI / 6) * size, y: to.y - Math.sin(angle - Math.PI / 6) * size }, to });
    geometries.push({ kind: "line", from: { x: to.x - Math.cos(angle + Math.PI / 6) * size, y: to.y - Math.sin(angle + Math.PI / 6) * size }, to });
  }
  return geometries;
}

function inputNumber(snapshot: DrawingSnapshot, key: string, fallback: number): number {
  const value = snapshot.inputs?.[key];
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function inputString(snapshot: DrawingSnapshot, key: string, fallback: string): string {
  const value = snapshot.inputs?.[key];
  return typeof value === "string" ? value : fallback;
}

function inputTableRows(snapshot: DrawingSnapshot): readonly (readonly string[])[] {
  const value = snapshot.inputs?.rows;
  if (Array.isArray(value)) {
    const rows = value.filter((row): row is readonly DrawingInputValue[] => Array.isArray(row)).map((row) => row.map((cell) => typeof cell === "string" || typeof cell === "number" || typeof cell === "boolean" ? String(cell) : ""));
    if (rows.length > 0) return rows;
  }
  return [["Time", "Price"], [new Date(snapshot.points[0]!.time).toISOString().slice(0, 10), snapshot.points[0]!.price.toFixed(2)]];
}

function volumeProfileRows(snapshot: DrawingSnapshot): readonly { price: number; volume: number }[] {
  const value = snapshot.inputs?.rows;
  if (Array.isArray(value)) {
    const rows = value.flatMap((row) => {
      if (typeof row !== "object" || row === null || Array.isArray(row)) return [];
      const candidate = row as { readonly [key: string]: DrawingInputValue };
      const price = candidate.price;
      const volume = candidate.volume;
      return typeof price === "number" && Number.isFinite(price) && typeof volume === "number" && Number.isFinite(volume) && volume >= 0 ? [{ price, volume }] : [];
    });
    if (rows.length > 0) return rows.slice(0, 128);
  }
  const low = Math.min(...snapshot.points.map((point) => point.price));
  const high = Math.max(...snapshot.points.map((point) => point.price));
  const span = Math.max(0.0001, high - low);
  return Array.from({ length: 12 }, (_, index) => ({ price: low + span * (index + 0.5) / 12, volume: 1 + Math.sin(index * 1.7) ** 2 + (index % 4) / 3 }));
}

function decorateTool(tool: DrawingToolDefinition): DrawingToolDefinition {
  const category = categoryForType(tool.type);
  const name = tool.name ?? tool.type.split("-").map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(" ");
  const anchorHandles = tool.anchorHandles ?? Array.from({ length: Math.min(tool.maxPoints, 8) }, (_, index) => ({ id: `point-${index + 1}`, pointIndex: index, label: `Point ${index + 1}` }));
  const freehand = ["brush", "freehand", "highlighter"].includes(tool.type);
  const capabilities = {
    supportsFill: ["rectangle", "rotated-rectangle", "ellipse", "circle", "triangle", "sector", "gann-box", "gann-square", "gann-square-fixed", "table", "image"].includes(tool.type),
    supportsText: category === "annotation" || tool.type.includes("fibonacci") || tool.type.includes("range") || tool.type.includes("position") || tool.type === "measure",
    supportsLevels: category === "fibonacci" || category === "gann",
    supportsCoordinates: tool.minPoints > 0,
    supportsVisibility: true,
    supportsAlert: category !== "cursor",
    supportsTemplate: true,
    supportsClone: true,
    supportsFreehand: freehand || tool.type === "path",
  };
  const properties = [
    { id: "color", label: "Line color", type: "color" as const, tab: "style" as const },
    { id: "lineWidth", label: "Line width", type: "number" as const, tab: "style" as const, min: 1, max: 8, step: 0.5 },
    { id: "lineStyle", label: "Line style", type: "select" as const, tab: "style" as const, options: [{ value: "solid", label: "Solid" }, { value: "dashed", label: "Dashed" }, { value: "dotted", label: "Dotted" }, { value: "dash-dot", label: "Dash-dot" }] },
    { id: "fillColor", label: "Fill color", type: "color" as const, tab: "style" as const },
    { id: "fillOpacity", label: "Fill opacity", type: "number" as const, tab: "style" as const, min: 0, max: 1, step: 0.05 },
    { id: "extendLeft", label: "Extend left", type: "boolean" as const, tab: "style" as const },
    { id: "extendRight", label: "Extend right", type: "boolean" as const, tab: "style" as const },
    { id: "showPrice", label: "Price labels", type: "boolean" as const, tab: "style" as const },
    { id: "showTime", label: "Time labels", type: "boolean" as const, tab: "style" as const },
    { id: "showStatistics", label: "Statistics", type: "boolean" as const, tab: "style" as const },
    { id: "text", label: "Text", type: "string" as const, tab: "text" as const },
    { id: "fontSize", label: "Font size", type: "number" as const, tab: "text" as const, min: 8, max: 64, step: 1 },
    { id: "textColor", label: "Text color", type: "color" as const, tab: "text" as const },
    { id: "bold", label: "Bold", type: "boolean" as const, tab: "text" as const },
    { id: "italic", label: "Italic", type: "boolean" as const, tab: "text" as const },
    { id: "wrap", label: "Wrap text", type: "boolean" as const, tab: "text" as const },
    { id: "points", label: "Coordinates", type: "coordinates" as const, tab: "coordinates" as const },
    { id: "levels", label: "Fibonacci levels", type: "levels" as const, tab: "style" as const },
    { id: "levelStyles", label: "Level table", type: "level-styles" as const, tab: "style" as const },
    { id: "levelVisibility", label: "Show level labels", type: "boolean" as const, tab: "style" as const },
    { id: "rows", label: "Rows", type: "number" as const, tab: "inputs" as const, min: 1, max: 200, step: 1 },
    { id: "valueAreaPercentage", label: "Value area %", type: "number" as const, tab: "inputs" as const, min: 1, max: 100, step: 1 },
    { id: "volumeMode", label: "Volume mode", type: "select" as const, tab: "inputs" as const, options: [{ value: "up-down", label: "Up / down" }, { value: "total", label: "Total" }] },
    { id: "showPoc", label: "Point of control", type: "boolean" as const, tab: "style" as const },
    { id: "showVah", label: "Value area high", type: "boolean" as const, tab: "style" as const },
    { id: "showVal", label: "Value area low", type: "boolean" as const, tab: "style" as const },
    { id: "entry", label: "Entry", type: "number" as const, tab: "inputs" as const, step: 0.01 },
    { id: "stopLoss", label: "Stop loss", type: "number" as const, tab: "inputs" as const, step: 0.01 },
    { id: "takeProfit", label: "Take profit", type: "number" as const, tab: "inputs" as const, step: 0.01 },
    { id: "riskPercentage", label: "Risk %", type: "number" as const, tab: "inputs" as const, min: 0, max: 100, step: 0.1 },
    { id: "accountSize", label: "Account size", type: "number" as const, tab: "inputs" as const, min: 0, step: 0.01 },
    { id: "minIntervalMs", label: "Minimum interval", type: "number" as const, tab: "visibility" as const, min: 0 },
    { id: "alertEnabled", label: "Enable alert", type: "boolean" as const, tab: "alert" as const },
    { id: "alertCondition", label: "Condition", type: "select" as const, tab: "alert" as const, options: [{ value: "crossing", label: "Crossing" }, { value: "touching", label: "Touching" }, { value: "entering", label: "Entering" }, { value: "leaving", label: "Leaving" }] },
    { id: "alertMessage", label: "Message", type: "string" as const, tab: "alert" as const },
  ];
  const positionTools = ["long-position", "short-position", "risk-reward"];
  const measurementTools = ["price-range", "date-range", "date-price-range", "ruler", "measure"];
  const specializedProperties = properties.filter((property) => {
    if (["fillColor", "fillOpacity"].includes(property.id) && capabilities.supportsFill !== true) return false;
    if (["text", "fontSize", "textColor", "bold", "italic", "wrap"].includes(property.id) && capabilities.supportsText !== true) return false;
    if (["levels", "levelStyles", "levelVisibility"].includes(property.id) && capabilities.supportsLevels !== true) return false;
    if (["rows", "valueAreaPercentage", "volumeMode", "showPoc", "showVah", "showVal"].includes(property.id) && category !== "volume") return false;
    if (["entry", "stopLoss", "takeProfit", "riskPercentage", "accountSize"].includes(property.id) && !positionTools.includes(tool.type)) return false;
    if (property.id === "showStatistics" && !measurementTools.includes(tool.type) && !positionTools.includes(tool.type)) return false;
    if (["alertEnabled", "alertCondition", "alertMessage"].includes(property.id) && capabilities.supportsAlert !== true) return false;
    return true;
  });
  return { ...tool, canonicalType: tool.canonicalType ?? tool.type, name, category, icon: tool.icon ?? category.slice(0, 1).toUpperCase(), anchorHandles, anchorCreation: tool.anchorCreation ?? (freehand ? "freehand" : category === "annotation" ? "text" : "click"), capabilities, settings: { ...tool.settings, properties: tool.settings?.properties ?? specializedProperties, defaultStyle: tool.settings?.defaultStyle ?? { color: "#4c9ffe", lineWidth: 1.5 } } };
}

function categoryForType(type: string): import("./types.js").DrawingCategory {
  if (["dot", "cross-line", "info-line"].includes(type)) return "cursor";
  if (type.includes("channel")) return "channel";
  if (type.includes("pitch") || type === "pitchfork" || type === "pitchfan") return "pitchfork";
  if (type.includes("fibonacci")) return "fibonacci";
  if (type.includes("gann")) return "gann";
  if (["abcd", "xabcd", "cypher", "three-drives", "head-and-shoulders", "triangle-pattern", "elliott-wave-impulse", "elliott-wave-correction"].includes(type)) return "pattern";
  if (["cyclic-lines", "time-cycles", "sine-line"].includes(type)) return "cyclic";
  if (["forecast-projection", "position-forecast", "bars-pattern", "ghost-feed"].includes(type)) return "forecast";
  if (type.includes("volume") || type === "anchored-vwap") return "volume";
  if (["price-range", "date-range", "date-price-range", "ruler", "measure", "zoom-in"].includes(type)) return "measurement";
  if (["rectangle", "rotated-rectangle", "ellipse", "circle", "triangle", "polyline", "path", "brush", "freehand", "highlighter", "arc", "curve", "double-curve", "sector"].includes(type)) return "shape";
  if (["text", "anchored-text", "note", "price-note", "pin", "table", "callout", "comment", "price-label", "signpost", "image", "icon", "sticker", "arrow-marker", "flag-marker", "arrow-marks", "vertical-annotation-label", "horizontal-annotation-label"].includes(type)) return "annotation";
  return "trend";
}

function requirePoints(count: number): (snapshot: DrawingSnapshot) => void {
  return (snapshot) => {
    if (snapshot.points.length !== count) throw new DrawingValidationError(`${snapshot.type} requires exactly ${count} point(s)`);
    for (const point of snapshot.points) {
      if (!Number.isInteger(point.time) || point.time < 0 || !Number.isFinite(point.price)) throw new DrawingValidationError("Drawing anchors require a valid time and finite price");
    }
  };
}

function screenPoint(point: { time: number; price: number }, converter: DrawingCoordinateConverter): { x: number; y: number } {
  return { x: converter.xForTime(point.time), y: converter.yForPrice(point.price) };
}

function nearestPointIndex(snapshot: DrawingSnapshot, x: number, y: number, converter: DrawingCoordinateConverter): number {
  let best = 0;
  let distance = Number.POSITIVE_INFINITY;
  snapshot.points.forEach((point, index) => {
    const next = Math.hypot(x - converter.xForTime(point.time), y - converter.yForPrice(point.price));
    if (next < distance) { distance = next; best = index; }
  });
  return best;
}

function segmentDistance(x: number, y: number, from: { x: number; y: number }, to: { x: number; y: number }): number {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (dx === 0 && dy === 0) return Math.hypot(x - from.x, y - from.y);
  const ratio = Math.max(0, Math.min(1, ((x - from.x) * dx + (y - from.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - (from.x + ratio * dx), y - (from.y + ratio * dy));
}

function lineHit(snapshot: DrawingSnapshot, x: number, y: number, converter: DrawingCoordinateConverter, bounds: { left: number; right: number; top: number; bottom: number }, tolerance: number, minT: number, maxT: number): number {
  const line = clipLine(screenPoint(snapshot.points[0]!, converter), screenPoint(snapshot.points[1]!, converter), bounds, minT, maxT);
  return line !== null && segmentDistance(x, y, line.from, line.to) <= tolerance ? nearestPointIndex(snapshot, x, y, converter) : -1;
}

function rectangleHit(snapshot: DrawingSnapshot, x: number, y: number, converter: DrawingCoordinateConverter, tolerance: number): number {
  const geometry = rectangleTool.getGeometry(snapshot, converter, { left: 0, right: 0, top: 0, bottom: 0 })[0];
  if (geometry?.kind !== "rectangle") return -1;
  const nearHorizontal = (Math.abs(y - geometry.top) <= tolerance || Math.abs(y - (geometry.top + geometry.height)) <= tolerance) && x >= geometry.left - tolerance && x <= geometry.left + geometry.width + tolerance;
  const nearVertical = (Math.abs(x - geometry.left) <= tolerance || Math.abs(x - (geometry.left + geometry.width)) <= tolerance) && y >= geometry.top - tolerance && y <= geometry.top + geometry.height + tolerance;
  return nearHorizontal || nearVertical ? nearestPointIndex(snapshot, x, y, converter) : -1;
}

function clipLine(from: { x: number; y: number }, to: { x: number; y: number }, bounds: { left: number; right: number; top: number; bottom: number }, minT: number, maxT: number): { from: { x: number; y: number }; to: { x: number; y: number } } | null {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (dx === 0 && dy === 0) return null;
  let lower = minT;
  let upper = maxT;
  const constraints: Array<[number, number]> = [
    [-dx, from.x - bounds.left],
    [dx, bounds.right - from.x],
    [-dy, from.y - bounds.top],
    [dy, bounds.bottom - from.y],
  ];
  for (const [coefficient, constant] of constraints) {
    if (coefficient === 0) {
      if (constant < 0) return null;
      continue;
    }
    const value = constant / coefficient;
    if (coefficient < 0) lower = Math.max(lower, value);
    else upper = Math.min(upper, value);
  }
  if (lower > upper || !Number.isFinite(lower) || !Number.isFinite(upper)) return null;
  return { from: { x: from.x + dx * lower, y: from.y + dy * lower }, to: { x: from.x + dx * upper, y: from.y + dy * upper } };
}

function createPositionTool(type: "long-position" | "short-position" | "risk-reward"): DrawingToolDefinition {
  return {
    type,
    minPoints: 3,
    maxPoints: 3,
    validate: (snapshot) => {
      requirePoints(3)(snapshot);
      const entry = snapshot.points[0]!.price;
      const stop = snapshot.points[1]!.price;
      const target = snapshot.points[2]!.price;
      const valid = type === "long-position"
        ? stop < entry && entry < target
        : type === "short-position"
          ? target < entry && entry < stop
          : (stop < entry && entry < target) || (target < entry && entry < stop);
      if (!valid) throw new DrawingValidationError(`${type} requires entry, stop, and target levels in trading order`);
    },
    getGeometry: (snapshot, converter, bounds) => {
      const entry = snapshot.points[0]!;
      const stop = snapshot.points[1]!;
      const target = snapshot.points[2]!;
      const entryX = converter.xForTime(entry.time);
      const endX = Math.max(entryX, converter.xForTime(target.time));
      const left = Math.min(entryX, endX);
      const width = Math.max(1, endX - left);
      const entryY = converter.yForPrice(entry.price);
      const stopY = converter.yForPrice(stop.price);
      const targetY = converter.yForPrice(target.price);
      const riskTop = Math.min(entryY, stopY);
      const rewardTop = Math.min(entryY, targetY);
      const riskHeight = Math.abs(entryY - stopY);
      const rewardHeight = Math.abs(entryY - targetY);
      const risk = Math.abs(entry.price - stop.price);
      const reward = Math.abs(target.price - entry.price);
      const ratio = risk === 0 ? "n/a" : (reward / risk).toFixed(2);
      const geometry: readonly DrawingGeometry[] = [
        { kind: "rectangle", left, top: riskTop, width, height: Math.max(1, riskHeight) },
        { kind: "rectangle", left, top: rewardTop, width, height: Math.max(1, rewardHeight) },
        { kind: "line", from: { x: left, y: entryY }, to: { x: Math.min(bounds.right, left + width), y: entryY }, label: `Entry ${entry.price.toFixed(2)}` },
        { kind: "line", from: { x: left, y: stopY }, to: { x: Math.min(bounds.right, left + width), y: stopY }, label: `Stop ${stop.price.toFixed(2)}` },
        { kind: "line", from: { x: left, y: targetY }, to: { x: Math.min(bounds.right, left + width), y: targetY }, label: `Target ${target.price.toFixed(2)} · R:R ${ratio}` },
      ];
      return snapshot.style.showStatistics === false ? geometry.slice(0, 2) : geometry;
    },
    hitTest: (snapshot, x, y, converter, bounds, tolerance) => {
      const geometries = createPositionToolGeometry(snapshot, converter, bounds);
      return geometries.some((geometry) => geometry.kind === "line" && segmentDistance(x, y, geometry.from, geometry.to) <= tolerance) || geometries.some((geometry) => geometry.kind === "rectangle" && rectangleBorderDistance(x, y, geometry) <= tolerance) ? 0 : -1;
    },
  };
}

function createPositionToolGeometry(snapshot: DrawingSnapshot, converter: DrawingCoordinateConverter, bounds: { left: number; right: number; top: number; bottom: number }): readonly import("./types.js").DrawingGeometry[] {
  const entry = snapshot.points[0]!;
  const stop = snapshot.points[1]!;
  const target = snapshot.points[2]!;
  const left = Math.min(converter.xForTime(entry.time), converter.xForTime(target.time));
  const right = Math.max(left + 1, converter.xForTime(target.time));
  const entryY = converter.yForPrice(entry.price);
  const stopY = converter.yForPrice(stop.price);
  const targetY = converter.yForPrice(target.price);
  const riskTop = Math.min(entryY, stopY);
  const rewardTop = Math.min(entryY, targetY);
  return [
    { kind: "rectangle", left, top: riskTop, width: right - left, height: Math.max(1, Math.abs(entryY - stopY)) },
    { kind: "rectangle", left, top: rewardTop, width: right - left, height: Math.max(1, Math.abs(entryY - targetY)) },
    { kind: "line", from: { x: left, y: entryY }, to: { x: Math.min(bounds.right, right), y: entryY } },
    { kind: "line", from: { x: left, y: stopY }, to: { x: Math.min(bounds.right, right), y: stopY } },
    { kind: "line", from: { x: left, y: targetY }, to: { x: Math.min(bounds.right, right), y: targetY } },
  ];
}

function rectangleBorderDistance(x: number, y: number, rectangle: { left: number; top: number; width: number; height: number }): number {
  const right = rectangle.left + rectangle.width;
  const bottom = rectangle.top + rectangle.height;
  const horizontal = Math.min(Math.abs(y - rectangle.top), Math.abs(y - bottom)) + Math.max(rectangle.left - x, 0) + Math.max(x - right, 0);
  const vertical = Math.min(Math.abs(x - rectangle.left), Math.abs(x - right)) + Math.max(rectangle.top - y, 0) + Math.max(y - bottom, 0);
  return Math.min(horizontal, vertical);
}

function formatDuration(milliseconds: number): string {
  const seconds = Math.round(milliseconds / 1_000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.round(hours / 24)}d`;
}

type ScreenPoint = { readonly x: number; readonly y: number };
type Orientation = "vertical" | "horizontal";

function createInfoLineTool(type: "info-line" | "trend-angle"): DrawingToolDefinition {
  return {
    type,
    minPoints: 2,
    maxPoints: 2,
    validate: requirePoints(2),
    getGeometry: (snapshot, converter) => {
      const first = screenPoint(snapshot.points[0]!, converter);
      const second = screenPoint(snapshot.points[1]!, converter);
      const priceDelta = snapshot.points[1]!.price - snapshot.points[0]!.price;
      const timeDelta = snapshot.points[1]!.time - snapshot.points[0]!.time;
      const label = type === "trend-angle"
        ? `${(Math.atan2(second.y - first.y, second.x - first.x) * 180 / Math.PI).toFixed(1)}°`
        : `${timeDelta >= 0 ? "+" : ""}${timeDelta} bars · ${priceDelta >= 0 ? "+" : ""}${priceDelta.toFixed(2)}`;
      return [{ kind: "line", from: first, to: second, label }];
    },
    hitTest: (snapshot, x, y, converter, _bounds, tolerance) => segmentDistance(x, y, screenPoint(snapshot.points[0]!, converter), screenPoint(snapshot.points[1]!, converter)) <= tolerance ? nearestPointIndex(snapshot, x, y, converter) : -1,
  };
}

function createArrowTool(type: "arrow"): DrawingToolDefinition {
  return {
    type,
    minPoints: 2,
    maxPoints: 2,
    validate: requirePoints(2),
    getGeometry: (snapshot, converter) => {
      const from = screenPoint(snapshot.points[0]!, converter);
      const to = screenPoint(snapshot.points[1]!, converter);
      const angle = Math.atan2(to.y - from.y, to.x - from.x);
      const size = 9;
      const left = { x: to.x - Math.cos(angle - Math.PI / 6) * size, y: to.y - Math.sin(angle - Math.PI / 6) * size };
      const right = { x: to.x - Math.cos(angle + Math.PI / 6) * size, y: to.y - Math.sin(angle + Math.PI / 6) * size };
      return [
        { kind: "line", from, to },
        { kind: "line", from: left, to },
        { kind: "line", from: right, to },
      ];
    },
    hitTest: (snapshot, x, y, converter, _bounds, tolerance) => geometryHit(createArrowToolGeometry(snapshot, converter), x, y, tolerance) ? nearestPointIndex(snapshot, x, y, converter) : -1,
  };
}

function createArrowToolGeometry(snapshot: DrawingSnapshot, converter: DrawingCoordinateConverter): readonly DrawingGeometry[] {
  const from = screenPoint(snapshot.points[0]!, converter);
  const to = screenPoint(snapshot.points[1]!, converter);
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  const size = 9;
  return [
    { kind: "line", from, to },
    { kind: "line", from: { x: to.x - Math.cos(angle - Math.PI / 6) * size, y: to.y - Math.sin(angle - Math.PI / 6) * size }, to },
    { kind: "line", from: { x: to.x - Math.cos(angle + Math.PI / 6) * size, y: to.y - Math.sin(angle + Math.PI / 6) * size }, to },
  ];
}

function createDotTool(type: "dot"): DrawingToolDefinition {
  return {
    type,
    minPoints: 1,
    maxPoints: 1,
    validate: requirePoints(1),
    getGeometry: (snapshot, converter) => {
      const point = screenPoint(snapshot.points[0]!, converter);
      return [{ kind: "ellipse", cx: point.x, cy: point.y, rx: 4, ry: 4 }];
    },
    hitTest: (snapshot, x, y, converter, _bounds, tolerance) => {
      const point = screenPoint(snapshot.points[0]!, converter);
      return Math.hypot(x - point.x, y - point.y) <= 6 + tolerance ? 0 : -1;
    },
  };
}

function createParallelVariant(type: string): DrawingToolDefinition {
  return {
    type,
    minPoints: 3,
    maxPoints: 3,
    validate: parallelChannelTool.validate,
    getGeometry: (snapshot, converter, bounds) => parallelChannelTool.getGeometry(snapshot, converter, bounds),
    hitTest: (snapshot, x, y, converter, bounds, tolerance) => parallelChannelTool.hitTest(snapshot, x, y, converter, bounds, tolerance),
  };
}

function createFlatChannelTool(type: "flat-top-channel" | "flat-bottom-channel", edge: "top" | "bottom"): DrawingToolDefinition {
  return {
    type,
    minPoints: 3,
    maxPoints: 3,
    validate: requirePoints(3),
    getGeometry: (snapshot, converter, _bounds) => {
      const first = screenPoint(snapshot.points[0]!, converter);
      const second = screenPoint(snapshot.points[1]!, converter);
      const third = screenPoint(snapshot.points[2]!, converter);
      const y = edge === "top" ? Math.min(first.y, third.y) : Math.max(first.y, third.y);
      const x1 = Math.min(first.x, second.x);
      const x2 = Math.max(first.x, second.x);
      const other = edge === "top" ? Math.max(first.y, third.y) : Math.min(first.y, third.y);
      return [
        { kind: "line", from: { x: x1, y }, to: { x: x2, y } },
        { kind: "line", from: { x: x1, y: other }, to: { x: x2, y: other } },
        { kind: "line", from: { x: x1, y }, to: { x: x1, y: other } },
        { kind: "line", from: { x: x2, y }, to: { x: x2, y: other } },
      ].map((line) => ({ kind: "line", from: line.from, to: line.to }));
    },
    hitTest: (snapshot, x, y, converter, bounds, tolerance) => geometryHit(createFlatChannelToolGeometry(snapshot, converter, bounds, edge), x, y, tolerance) ? nearestPointIndex(snapshot, x, y, converter) : -1,
  };
}

function createFlatChannelToolGeometry(snapshot: DrawingSnapshot, converter: DrawingCoordinateConverter, bounds: { left: number; right: number; top: number; bottom: number }, edge: "top" | "bottom"): readonly DrawingGeometry[] {
  const first = screenPoint(snapshot.points[0]!, converter);
  const second = screenPoint(snapshot.points[1]!, converter);
  const third = screenPoint(snapshot.points[2]!, converter);
  const y = edge === "top" ? Math.min(first.y, third.y) : Math.max(first.y, third.y);
  const x1 = Math.min(first.x, second.x);
  const x2 = Math.max(first.x, second.x);
  const other = edge === "top" ? Math.max(first.y, third.y) : Math.min(first.y, third.y);
  return [
    { kind: "line", from: { x: Math.max(bounds.left, x1), y }, to: { x: Math.min(bounds.right, x2), y } },
    { kind: "line", from: { x: Math.max(bounds.left, x1), y: other }, to: { x: Math.min(bounds.right, x2), y: other } },
  ];
}

function createPitchforkTool(type: string): DrawingToolDefinition {
  return {
    type,
    minPoints: 3,
    maxPoints: 3,
    validate: requirePoints(3),
    getGeometry: (snapshot, converter, bounds) => {
      const first = screenPoint(snapshot.points[0]!, converter);
      const second = screenPoint(snapshot.points[1]!, converter);
      const third = screenPoint(snapshot.points[2]!, converter);
      const midpoint = type === "pitchfork"
        ? { x: (second.x + third.x) / 2, y: (second.y + third.y) / 2 }
        : { x: (first.x + second.x + third.x) / 3, y: (first.y + second.y + third.y) / 3 };
      const lines = [
        clipLine(first, midpoint, bounds, Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY),
        clipLine(second, midpoint, bounds, Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY),
        clipLine(third, midpoint, bounds, Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY),
      ];
      return lines.filter((line): line is { from: ScreenPoint; to: ScreenPoint } => line !== null).map((line) => ({ kind: "line", from: line.from, to: line.to }));
    },
    hitTest: (snapshot, x, y, converter, bounds, tolerance) => geometryHit(createPitchforkTool(type).getGeometry(snapshot, converter, bounds), x, y, tolerance) ? 0 : -1,
  };
}

function createRotatedRectangleTool(): DrawingToolDefinition {
  return {
    type: "rotated-rectangle",
    minPoints: 3,
    maxPoints: 3,
    validate: requirePoints(3),
    getGeometry: (snapshot, converter) => {
      const first = screenPoint(snapshot.points[0]!, converter);
      const second = screenPoint(snapshot.points[1]!, converter);
      const third = screenPoint(snapshot.points[2]!, converter);
      const offset = { x: third.x - first.x, y: third.y - first.y };
      return [{ kind: "polyline", closed: true, points: [first, second, { x: second.x + offset.x, y: second.y + offset.y }, { x: first.x + offset.x, y: first.y + offset.y }] }];
    },
    hitTest: (snapshot, x, y, converter, _bounds, tolerance) => geometryHit(rotatedRectangleGeometry(snapshot, converter), x, y, tolerance) ? nearestPointIndex(snapshot, x, y, converter) : -1,
  };
}

function rotatedRectangleGeometry(snapshot: DrawingSnapshot, converter: DrawingCoordinateConverter): readonly DrawingGeometry[] {
  const first = screenPoint(snapshot.points[0]!, converter);
  const second = screenPoint(snapshot.points[1]!, converter);
  const third = screenPoint(snapshot.points[2]!, converter);
  const offset = { x: third.x - first.x, y: third.y - first.y };
  return [{ kind: "polyline", closed: true, points: [first, second, { x: second.x + offset.x, y: second.y + offset.y }, { x: first.x + offset.x, y: first.y + offset.y }] }];
}

function createPolylineTool(type: string, minPoints: number, maxPoints: number, closed: boolean): DrawingToolDefinition {
  return {
    type,
    minPoints,
    maxPoints,
    validate: requireAtLeast(minPoints, maxPoints),
    getGeometry: (snapshot, converter) => [{ kind: "polyline", closed, points: snapshot.points.map((point) => screenPoint(point, converter)) }],
    hitTest: (snapshot, x, y, converter, _bounds, tolerance) => geometryHit(createPolylineToolGeometry(snapshot, converter, closed), x, y, tolerance) ? nearestPointIndex(snapshot, x, y, converter) : -1,
  };
}

function createPolylineToolGeometry(snapshot: DrawingSnapshot, converter: DrawingCoordinateConverter, closed: boolean): readonly DrawingGeometry[] {
  return [{ kind: "polyline", closed, points: snapshot.points.map((point) => screenPoint(point, converter)) }];
}

function createEllipseTool(type: "ellipse" | "circle", circle: boolean): DrawingToolDefinition {
  return {
    type,
    minPoints: 2,
    maxPoints: 2,
    validate: requirePoints(2),
    getGeometry: (snapshot, converter) => [ellipseGeometry(snapshot, converter, circle)],
    hitTest: (snapshot, x, y, converter, _bounds, tolerance) => geometryHit([ellipseGeometry(snapshot, converter, circle)], x, y, tolerance) ? nearestPointIndex(snapshot, x, y, converter) : -1,
  };
}

function ellipseGeometry(snapshot: DrawingSnapshot, converter: DrawingCoordinateConverter, circle: boolean): Extract<DrawingGeometry, { kind: "ellipse" }> {
  const first = screenPoint(snapshot.points[0]!, converter);
  const second = screenPoint(snapshot.points[1]!, converter);
  const rx = Math.abs(second.x - first.x) / 2;
  const ry = Math.abs(second.y - first.y) / 2;
  const radius = Math.max(rx, ry);
  return { kind: "ellipse", cx: (first.x + second.x) / 2, cy: (first.y + second.y) / 2, rx: circle ? radius : rx, ry: circle ? radius : ry };
}

function createArcTool(): DrawingToolDefinition {
  return {
    type: "arc",
    minPoints: 3,
    maxPoints: 3,
    validate: requirePoints(3),
    getGeometry: (snapshot, converter) => [arcGeometry(snapshot, converter)],
    hitTest: (snapshot, x, y, converter, _bounds, tolerance) => geometryHit([arcGeometry(snapshot, converter)], x, y, tolerance) ? nearestPointIndex(snapshot, x, y, converter) : -1,
  };
}

function arcGeometry(snapshot: DrawingSnapshot, converter: DrawingCoordinateConverter): Extract<DrawingGeometry, { kind: "arc" }> {
  const center = screenPoint(snapshot.points[0]!, converter);
  const start = screenPoint(snapshot.points[1]!, converter);
  const end = screenPoint(snapshot.points[2]!, converter);
  const startAngle = Math.atan2(start.y - center.y, start.x - center.x);
  let endAngle = Math.atan2(end.y - center.y, end.x - center.x);
  while (endAngle < startAngle) endAngle += Math.PI * 2;
  return { kind: "arc", cx: center.x, cy: center.y, radius: Math.max(1, Math.hypot(start.x - center.x, start.y - center.y)), startAngle, endAngle };
}

function createCurveTool(): DrawingToolDefinition {
  return {
    type: "curve",
    minPoints: 3,
    maxPoints: 3,
    validate: requirePoints(3),
    getGeometry: (snapshot, converter) => [{ kind: "polyline", points: sampleQuadratic(snapshot.points.map((point) => screenPoint(point, converter))) }],
    hitTest: (snapshot, x, y, converter, _bounds, tolerance) => geometryHit([{ kind: "polyline", points: sampleQuadratic(snapshot.points.map((point) => screenPoint(point, converter))) }], x, y, tolerance) ? nearestPointIndex(snapshot, x, y, converter) : -1,
  };
}

function sampleQuadratic(points: readonly ScreenPoint[]): readonly ScreenPoint[] {
  const first = points[0]!;
  const control = points[1]!;
  const last = points[2]!;
  return Array.from({ length: 17 }, (_, index) => {
    const t = index / 16;
    const inverse = 1 - t;
    return { x: inverse * inverse * first.x + 2 * inverse * t * control.x + t * t * last.x, y: inverse * inverse * first.y + 2 * inverse * t * control.y + t * t * last.y };
  });
}

function createFibonacciChannelTool(): DrawingToolDefinition {
  return {
    type: "fibonacci-channel",
    minPoints: 3,
    maxPoints: 3,
    validate: requirePoints(3),
    getGeometry: (snapshot, converter, bounds) => {
      const first = screenPoint(snapshot.points[0]!, converter);
      const second = screenPoint(snapshot.points[1]!, converter);
      const third = screenPoint(snapshot.points[2]!, converter);
      const dx = second.x - first.x;
      const dy = second.y - first.y;
      const length = Math.max(1, Math.hypot(dx, dy));
      const normal = { x: -dy / length, y: dx / length };
      const offset = (third.x - first.x) * normal.x + (third.y - first.y) * normal.y;
      const levels = fibonacciLevels(snapshot.style.levels);
      return levels.map((level) => {
        const start = { x: first.x + normal.x * offset * level, y: first.y + normal.y * offset * level };
        const end = { x: start.x + dx, y: start.y + dy };
        const line = clipLine(start, end, bounds, Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY);
        return line === null ? null : { kind: "line" as const, from: line.from, to: line.to, ...(snapshot.style.showLabels === false ? {} : { label: `${(level * 100).toFixed(1)}%` }) };
      }).filter((line): line is Extract<DrawingGeometry, { kind: "line" }> => line !== null);
    },
    hitTest: (snapshot, x, y, converter, bounds, tolerance) => geometryHit(fibonacciChannelTool.getGeometry(snapshot, converter, bounds), x, y, tolerance) ? 0 : -1,
  };
}

function createFibonacciTimeZonesTool(type: "fibonacci-time-zones" | "fibonacci-time-zone"): DrawingToolDefinition {
  return {
    type,
    minPoints: 2,
    maxPoints: 2,
    validate: requirePoints(2),
    getGeometry: (snapshot, converter, bounds) => {
      const first = snapshot.points[0]!;
      const delta = Math.max(1, Math.abs(snapshot.points[1]!.time - first.time));
      return [0, 1, 2, 3, 5, 8].map((level) => {
        const x = converter.xForTime(Math.max(0, Math.round(first.time + delta * level)));
        return { kind: "line" as const, from: { x, y: bounds.top }, to: { x, y: bounds.bottom }, ...(level === 0 || snapshot.style.showLabels === false ? {} : { label: `F${level}` }) };
      });
    },
    hitTest: (snapshot, x, y, converter, bounds, tolerance) => geometryHit(createFibonacciTimeZonesToolGeometry(snapshot, converter, bounds), x, y, tolerance) ? 0 : -1,
  };
}

function createFibonacciTimeZonesToolGeometry(snapshot: DrawingSnapshot, converter: DrawingCoordinateConverter, bounds: { left: number; right: number; top: number; bottom: number }): readonly DrawingGeometry[] {
  const first = snapshot.points[0]!;
  const delta = Math.max(1, Math.abs(snapshot.points[1]!.time - first.time));
  return [0, 1, 2, 3, 5, 8].map((level) => {
    const x = converter.xForTime(Math.max(0, Math.round(first.time + delta * level)));
    return { kind: "line" as const, from: { x, y: bounds.top }, to: { x, y: bounds.bottom } };
  });
}

function createFibonacciCirclesTool(): DrawingToolDefinition {
  return {
    type: "fibonacci-circles",
    minPoints: 2,
    maxPoints: 2,
    validate: requirePoints(2),
    getGeometry: (snapshot, converter) => {
      const first = screenPoint(snapshot.points[0]!, converter);
      const second = screenPoint(snapshot.points[1]!, converter);
      const rx = Math.max(1, Math.abs(second.x - first.x));
      const ry = Math.max(1, Math.abs(second.y - first.y));
      return fibonacciLevels(snapshot.style.levels).map((level) => ({ kind: "ellipse" as const, cx: first.x, cy: first.y, rx: rx * level, ry: ry * level }));
    },
    hitTest: (snapshot, x, y, converter, _bounds, tolerance) => geometryHit(fibonacciCirclesTool.getGeometry(snapshot, converter, { left: 0, right: 0, top: 0, bottom: 0 }), x, y, tolerance) ? 0 : -1,
  };
}

function createFibonacciArcsTool(): DrawingToolDefinition {
  return {
    type: "fibonacci-arcs",
    minPoints: 2,
    maxPoints: 2,
    validate: requirePoints(2),
    getGeometry: (snapshot, converter) => {
      const first = screenPoint(snapshot.points[0]!, converter);
      const second = screenPoint(snapshot.points[1]!, converter);
      const radius = Math.max(1, Math.hypot(second.x - first.x, second.y - first.y));
      return fibonacciLevels(snapshot.style.levels).map((level) => ({ kind: "arc" as const, cx: first.x, cy: first.y, radius: radius * level, startAngle: 0, endAngle: Math.PI }));
    },
    hitTest: (snapshot, x, y, converter, bounds, tolerance) => geometryHit(fibonacciArcsTool.getGeometry(snapshot, converter, bounds), x, y, tolerance) ? 0 : -1,
  };
}

function createFanTool(type: string, levels: readonly number[]): DrawingToolDefinition {
  return {
    type,
    minPoints: 2,
    maxPoints: 2,
    validate: requirePoints(2),
    getGeometry: (snapshot, converter, bounds) => {
      const first = screenPoint(snapshot.points[0]!, converter);
      const second = screenPoint(snapshot.points[1]!, converter);
      return levels.map((level) => {
        const endpoint = { x: second.x, y: first.y + (second.y - first.y) * level };
        const line = clipLine(first, endpoint, bounds, 0, Number.POSITIVE_INFINITY);
        return line === null ? null : { kind: "line" as const, from: line.from, to: line.to, ...(snapshot.style.showLabels === false ? {} : { label: `${level}×` }) };
      }).filter((line): line is Extract<DrawingGeometry, { kind: "line" }> => line !== null);
    },
    hitTest: (snapshot, x, y, converter, bounds, tolerance) => geometryHit(createFanToolGeometry(snapshot, converter, bounds, levels), x, y, tolerance) ? 0 : -1,
  };
}

function createFanToolGeometry(snapshot: DrawingSnapshot, converter: DrawingCoordinateConverter, bounds: { left: number; right: number; top: number; bottom: number }, levels: readonly number[]): readonly DrawingGeometry[] {
  const first = screenPoint(snapshot.points[0]!, converter);
  const second = screenPoint(snapshot.points[1]!, converter);
  return levels.map((level) => {
    const line = clipLine(first, { x: second.x, y: first.y + (second.y - first.y) * level }, bounds, 0, Number.POSITIVE_INFINITY);
    return line === null ? null : { kind: "line" as const, from: line.from, to: line.to };
  }).filter((line): line is Extract<DrawingGeometry, { kind: "line" }> => line !== null);
}

function createGannBoxTool(): DrawingToolDefinition {
  return {
    type: "gann-box",
    minPoints: 2,
    maxPoints: 2,
    validate: requirePoints(2),
    getGeometry: (snapshot, converter) => {
      const first = screenPoint(snapshot.points[0]!, converter);
      const second = screenPoint(snapshot.points[1]!, converter);
      const left = Math.min(first.x, second.x);
      const top = Math.min(first.y, second.y);
      const width = Math.abs(second.x - first.x);
      const height = Math.abs(second.y - first.y);
      return [
        { kind: "rectangle", left, top, width, height },
        { kind: "line", from: { x: left + width / 2, y: top }, to: { x: left + width / 2, y: top + height } },
        { kind: "line", from: { x: left, y: top + height / 2 }, to: { x: left + width, y: top + height / 2 } },
      ];
    },
    hitTest: (snapshot, x, y, converter, _bounds, tolerance) => geometryHit(gannBoxGeometry(snapshot, converter), x, y, tolerance) ? 0 : -1,
  };
}

function gannBoxGeometry(snapshot: DrawingSnapshot, converter: DrawingCoordinateConverter): readonly DrawingGeometry[] {
  const first = screenPoint(snapshot.points[0]!, converter);
  const second = screenPoint(snapshot.points[1]!, converter);
  const left = Math.min(first.x, second.x);
  const top = Math.min(first.y, second.y);
  const width = Math.abs(second.x - first.x);
  const height = Math.abs(second.y - first.y);
  return [
    { kind: "rectangle", left, top, width, height },
    { kind: "line", from: { x: left + width / 2, y: top }, to: { x: left + width / 2, y: top + height } },
    { kind: "line", from: { x: left, y: top + height / 2 }, to: { x: left + width, y: top + height / 2 } },
  ];
}

function createPatternTool(type: string, minPoints: number, maxPoints: number): DrawingToolDefinition {
  return {
    type,
    minPoints,
    maxPoints,
    validate: requireAtLeast(minPoints, maxPoints),
    getGeometry: (snapshot, converter) => createPatternToolGeometry(snapshot, converter, type, true),
    hitTest: (snapshot, x, y, converter, _bounds, tolerance) => geometryHit(createPatternToolGeometry(snapshot, converter, type), x, y, tolerance) ? nearestPointIndex(snapshot, x, y, converter) : -1,
  };
}

function patternAnchorLabels(type: string, count: number): ReadonlyArray<readonly [number, string]> {
  if (type === "head-and-shoulders" && count === 5) return [[0, "LS"], [2, "H"], [4, "RS"]];
  if (type === "elliott-wave-impulse" && count === 6) return [[1, "1"], [2, "2"], [3, "3"], [4, "4"], [5, "5"]];
  if (type === "elliott-wave-correction" && count === 4) return [[1, "A"], [2, "B"], [3, "C"]];
  if (type === "three-drives" && count === 6) return [[1, "Drive 1"], [3, "Drive 2"], [5, "Drive 3"]];
  const labels = type === "abcd" ? ["A", "B", "C", "D"]
    : type === "xabcd" || type === "cypher" ? ["X", "A", "B", "C", "D"]
      : [];
  return labels.slice(0, count).map((label, index) => [index, label] as const);
}

function createPatternToolGeometry(snapshot: DrawingSnapshot, converter: DrawingCoordinateConverter, type: string, labelNeckline = false): readonly DrawingGeometry[] {
  const points = snapshot.points.map((point) => screenPoint(point, converter));
  const geometry: DrawingGeometry[] = [{ kind: "polyline", points, ...(type === "triangle-pattern" ? { closed: true } : {}) }];
  if (type === "head-and-shoulders" && points.length === 5) geometry.push({ kind: "line", from: points[1]!, to: points[3]!, ...(labelNeckline ? { label: "Neckline" } : {}) });
  if (snapshot.style.showLabels !== false) {
    for (const [index, label] of patternAnchorLabels(type, points.length)) {
      const point = points[index];
      if (point !== undefined) geometry.push({ kind: "text", x: point.x + 5, y: point.y - 7, text: label });
    }
  }
  return geometry;
}

function createCyclicLinesTool(): DrawingToolDefinition {
  return createCyclicLinesToolWithType("cyclic-lines");
}

function createCyclicLinesToolWithType(type: string): DrawingToolDefinition {
  return {
    type,
    minPoints: 2,
    maxPoints: 2,
    validate: requirePoints(2),
    getGeometry: (snapshot, converter, bounds) => {
      const first = snapshot.points[0]!;
      const delta = Math.max(1, Math.abs(snapshot.points[1]!.time - first.time));
      return [1, 2, 3, 5, 8].map((level) => {
        const x = converter.xForTime(Math.max(0, Math.round(first.time + delta * level)));
        return { kind: "line" as const, from: { x, y: bounds.top }, to: { x, y: bounds.bottom }, label: `${level}` };
      });
    },
    hitTest: (snapshot, x, y, converter, bounds, tolerance) => geometryHit(cyclicLinesGeometry(snapshot, converter, bounds), x, y, tolerance) ? 0 : -1,
  };
}

function cyclicLinesGeometry(snapshot: DrawingSnapshot, converter: DrawingCoordinateConverter, bounds: { left: number; right: number; top: number; bottom: number }): readonly DrawingGeometry[] {
  const first = snapshot.points[0]!;
  const delta = Math.max(1, Math.abs(snapshot.points[1]!.time - first.time));
  return [1, 2, 3, 5, 8].map((level) => {
    const x = converter.xForTime(Math.max(0, Math.round(first.time + delta * level)));
    return { kind: "line" as const, from: { x, y: bounds.top }, to: { x, y: bounds.bottom } };
  });
}

function createDatePriceRangeTool(type: string): DrawingToolDefinition {
  return {
    type,
    minPoints: 2,
    maxPoints: 2,
    validate: requirePoints(2),
    getGeometry: (snapshot, converter) => {
      const first = screenPoint(snapshot.points[0]!, converter);
      const second = screenPoint(snapshot.points[1]!, converter);
      const duration = Math.abs(snapshot.points[1]!.time - snapshot.points[0]!.time);
      const priceDelta = snapshot.points[1]!.price - snapshot.points[0]!.price;
      const percent = snapshot.points[0]!.price === 0 ? "n/a" : `${(priceDelta / snapshot.points[0]!.price * 100).toFixed(2)}%`;
      const barCount = Math.max(1, Math.round(inputNumber(snapshot, "barCount", duration / 60_000)));
      const volume = inputNumber(snapshot, "volume", Number.NaN);
      const statistics = Number.isFinite(volume) ? ` · vol ${Math.round(volume).toLocaleString()}` : "";
      const rectangle = { kind: "rectangle" as const, left: Math.min(first.x, second.x), top: Math.min(first.y, second.y), width: Math.abs(second.x - first.x), height: Math.abs(second.y - first.y) };
      return snapshot.style.showStatistics === false
        ? [rectangle]
        : [rectangle, { kind: "text" as const, x: Math.min(first.x, second.x) + 4, y: Math.min(first.y, second.y) + 4, text: `${formatDuration(duration)} · ${barCount} bars · ${priceDelta >= 0 ? "+" : ""}${priceDelta.toFixed(2)} (${percent})${statistics}` }];
    },
    hitTest: (snapshot, x, y, converter, _bounds, tolerance) => rectangleHit(snapshot, x, y, converter, tolerance),
  };
}

function createForecastTool(): DrawingToolDefinition {
  return {
    type: "forecast-projection",
    minPoints: 3,
    maxPoints: 3,
    validate: requirePoints(3),
    getGeometry: (snapshot, converter) => {
      const first = screenPoint(snapshot.points[0]!, converter);
      const second = screenPoint(snapshot.points[1]!, converter);
      const target = screenPoint(snapshot.points[2]!, converter);
      const delta = { x: target.x - first.x, y: target.y - first.y };
      return [
        { kind: "line", from: first, to: second },
        { kind: "line", from: target, to: { x: target.x + (second.x - first.x), y: target.y + (second.y - first.y) } },
        { kind: "polyline", closed: true, points: [target, { x: target.x + (second.x - first.x), y: target.y + (second.y - first.y) }, { x: target.x + delta.x, y: target.y + delta.y }] },
      ];
    },
    hitTest: (snapshot, x, y, converter, _bounds, tolerance) => geometryHit(forecastGeometry(snapshot, converter), x, y, tolerance) ? nearestPointIndex(snapshot, x, y, converter) : -1,
  };
}

function forecastGeometry(snapshot: DrawingSnapshot, converter: DrawingCoordinateConverter): readonly DrawingGeometry[] {
  const first = screenPoint(snapshot.points[0]!, converter);
  const second = screenPoint(snapshot.points[1]!, converter);
  const target = screenPoint(snapshot.points[2]!, converter);
  const delta = { x: target.x - first.x, y: target.y - first.y };
  return [
    { kind: "line", from: first, to: second },
    { kind: "line", from: target, to: { x: target.x + (second.x - first.x), y: target.y + (second.y - first.y) } },
    { kind: "polyline", closed: true, points: [target, { x: target.x + (second.x - first.x), y: target.y + (second.y - first.y) }, { x: target.x + delta.x, y: target.y + delta.y }] },
  ];
}

function createAnchoredVwapTool(): DrawingToolDefinition {
  return {
    type: "anchored-vwap",
    minPoints: 1,
    maxPoints: 1,
    validate: requirePoints(1),
    getGeometry: (snapshot, converter, bounds) => {
      const point = screenPoint(snapshot.points[0]!, converter);
      const rows = anchoredVwapRows(snapshot).filter((row) => row.time >= snapshot.points[0]!.time);
      const cumulative: { x: number; y: number }[] = [];
      let weightedPrice = 0;
      let totalVolume = 0;
      for (const row of rows) {
        const volume = row.volume > 0 ? row.volume : 1;
        weightedPrice += row.price * volume;
        totalVolume += volume;
        cumulative.push({ x: converter.xForTime(row.time), y: converter.yForPrice(weightedPrice / totalVolume) });
      }
      return [
        { kind: "line", from: { x: point.x, y: bounds.top }, to: { x: point.x, y: bounds.bottom }, label: "AVWAP anchor" },
        ...(cumulative.length > 1 ? [{ kind: "polyline" as const, points: cumulative }] : []),
        ...(cumulative.length === 0 ? [{ kind: "line" as const, from: point, to: { x: bounds.right, y: point.y }, label: "Anchored VWAP" }] : []),
        { kind: "text", x: point.x + 4, y: bounds.top + 4, text: "Anchored VWAP" },
      ];
    },
    hitTest: (snapshot, x, y, converter, bounds, tolerance) => geometryHit(createAnchoredVwapTool().getGeometry(snapshot, converter, bounds), x, y, tolerance) ? 0 : -1,
  };
}

function anchoredVwapRows(snapshot: DrawingSnapshot): readonly { time: number; price: number; volume: number }[] {
  const value = snapshot.inputs?.rows;
  if (!Array.isArray(value)) return [];
  return value.flatMap((row) => {
    if (typeof row !== "object" || row === null || Array.isArray(row)) return [];
    const candidate = row as { readonly [key: string]: DrawingInputValue };
    const time = candidate.time;
    const close = candidate.close;
    const high = candidate.high;
    const low = candidate.low;
    const price = typeof close === "number" && Number.isFinite(close)
      ? close
      : typeof high === "number" && Number.isFinite(high) && typeof low === "number" && Number.isFinite(low)
        ? (high + low) / 2
        : undefined;
    const volume = candidate.volume;
    if (typeof time !== "number" || !Number.isInteger(time) || time < 0 || price === undefined) return [];
    return [{ time, price, volume: typeof volume === "number" && Number.isFinite(volume) && volume > 0 ? volume : 1 }];
  }).sort((left, right) => left.time - right.time);
}

function createAnnotationTool(type: string, minPoints: number, maxPoints: number, requiresText: boolean, orientation?: Orientation): DrawingToolDefinition {
  return {
    type,
    minPoints,
    maxPoints,
    validate: (snapshot) => {
      (minPoints === maxPoints ? requirePoints(minPoints) : requireAtLeast(minPoints))(snapshot);
      if (requiresText && (snapshot.text === undefined || snapshot.text.trim() === "")) throw new DrawingValidationError(`${type} requires non-empty text`);
    },
    getGeometry: (snapshot, converter, bounds) => {
      const point = screenPoint(snapshot.points[0]!, converter);
      const text = snapshot.text?.trim() || (type === "price-label" ? snapshot.points[0]!.price.toFixed(2) : type.replaceAll("-", " "));
      if (orientation === "vertical") return [{ kind: "line", from: { x: point.x, y: bounds.top }, to: { x: point.x, y: bounds.bottom }, label: text }];
      if (orientation === "horizontal") return [{ kind: "line", from: { x: bounds.left, y: point.y }, to: { x: bounds.right, y: point.y }, label: text }];
      if (type === "callout" && snapshot.points[1] !== undefined) {
        const box = screenPoint(snapshot.points[1], converter);
        return [
          { kind: "line", from: point, to: box },
          { kind: "rectangle", left: box.x, top: box.y - 22, width: Math.max(48, text.length * 7 + 12), height: 22 },
          { kind: "text", x: box.x + 6, y: box.y - 18, text },
        ];
      }
      return [{ kind: "text", x: point.x, y: point.y, text }];
    },
    hitTest: (snapshot, x, y, converter, bounds, tolerance) => geometryHit(createAnnotationToolGeometry(snapshot, converter, bounds, type, orientation), x, y, tolerance) ? nearestPointIndex(snapshot, x, y, converter) : -1,
  };
}

function createAnnotationToolGeometry(snapshot: DrawingSnapshot, converter: DrawingCoordinateConverter, bounds: { left: number; right: number; top: number; bottom: number }, type: string, orientation?: Orientation): readonly DrawingGeometry[] {
  const point = screenPoint(snapshot.points[0]!, converter);
  const text = snapshot.text?.trim() || (type === "price-label" ? snapshot.points[0]!.price.toFixed(2) : type.replaceAll("-", " "));
  if (orientation === "vertical") return [{ kind: "line", from: { x: point.x, y: bounds.top }, to: { x: point.x, y: bounds.bottom } }];
  if (orientation === "horizontal") return [{ kind: "line", from: { x: bounds.left, y: point.y }, to: { x: bounds.right, y: point.y } }];
  if (type === "callout" && snapshot.points[1] !== undefined) {
    const box = screenPoint(snapshot.points[1], converter);
    return [{ kind: "line", from: point, to: box }, { kind: "rectangle", left: box.x, top: box.y - 22, width: Math.max(48, text.length * 7 + 12), height: 22 }];
  }
  return [{ kind: "text", x: point.x, y: point.y, text }];
}

function createMarkerTool(type: string, marker: "arrow" | "flag"): DrawingToolDefinition {
  return {
    type,
    minPoints: 1,
    maxPoints: 1,
    validate: requirePoints(1),
    getGeometry: (snapshot, converter) => {
      const point = screenPoint(snapshot.points[0]!, converter);
      if (marker === "arrow") return [{ kind: "polyline", closed: true, points: [{ x: point.x, y: point.y - 10 }, { x: point.x - 7, y: point.y + 4 }, { x: point.x, y: point.y }, { x: point.x + 7, y: point.y + 4 }] }];
      return [{ kind: "line", from: point, to: { x: point.x, y: point.y + 18 } }, { kind: "polyline", closed: true, points: [point, { x: point.x + 18, y: point.y + 6 }, { x: point.x, y: point.y + 12 }] }];
    },
    hitTest: (snapshot, x, y, converter, _bounds, tolerance) => geometryHit(markerGeometry(snapshot, converter, marker), x, y, tolerance) ? 0 : -1,
  };
}

function markerGeometry(snapshot: DrawingSnapshot, converter: DrawingCoordinateConverter, marker: "arrow" | "flag"): readonly DrawingGeometry[] {
  const point = screenPoint(snapshot.points[0]!, converter);
  if (marker === "arrow") return [{ kind: "polyline", closed: true, points: [{ x: point.x, y: point.y - 10 }, { x: point.x - 7, y: point.y + 4 }, { x: point.x, y: point.y }, { x: point.x + 7, y: point.y + 4 }] }];
  return [{ kind: "line", from: point, to: { x: point.x, y: point.y + 18 } }, { kind: "polyline", closed: true, points: [point, { x: point.x + 18, y: point.y + 6 }, { x: point.x, y: point.y + 12 }] }];
}

function requireAtLeast(count: number, maximum?: number): (snapshot: DrawingSnapshot) => void {
  return (snapshot) => {
    if (snapshot.points.length < count) throw new DrawingValidationError(`${snapshot.type} requires at least ${count} point(s)`);
    if (maximum !== undefined && snapshot.points.length > maximum) throw new DrawingValidationError(`${snapshot.type} accepts at most ${maximum} point(s)`);
    for (const point of snapshot.points) validatePoint(point);
  };
}

function validatePoint(point: { time: number; price: number }): void {
  if (!Number.isInteger(point.time) || point.time < 0 || !Number.isFinite(point.price)) throw new DrawingValidationError("Drawing anchors require a valid time and finite price");
}

function fibonacciLevels(levels: readonly number[] | undefined): readonly number[] {
  const result = levels?.filter((level) => Number.isFinite(level) && level >= 0);
  return result === undefined || result.length === 0 ? [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1] : result;
}

type DrawingLevelGeometryStyle = Pick<DrawingLevelStyle, "name" | "enabled" | "color" | "opacity" | "lineWidth" | "lineStyle" | "showLabel">;

function resolveLevelStyle(snapshot: DrawingSnapshot, value: number, index: number): DrawingLevelGeometryStyle | undefined {
  const styles = snapshot.style.levelStyles;
  if (styles === undefined) return undefined;
  return styles.find((style) => Math.abs(style.value - value) < 1e-9) ?? styles[index];
}

function geometryHit(geometries: readonly DrawingGeometry[], x: number, y: number, tolerance: number): boolean {
  return geometries.some((geometry) => {
    if (geometry.kind === "line") return segmentDistance(x, y, geometry.from, geometry.to) <= tolerance;
    if (geometry.kind === "rectangle") return rectangleBorderDistance(x, y, geometry) <= tolerance;
    if (geometry.kind === "polyline") {
      return geometry.points.some((point, index) => {
        const next = geometry.points[index + 1];
        return next !== undefined && segmentDistance(x, y, point, next) <= tolerance;
      }) || (geometry.closed && geometry.points.length > 1 ? segmentDistance(x, y, geometry.points.at(-1)!, geometry.points[0]!) <= tolerance : false);
    }
    if (geometry.kind === "polygon") {
      return geometry.points.some((point, index) => {
        const next = geometry.points[(index + 1) % geometry.points.length];
        return next !== undefined && segmentDistance(x, y, point, next) <= tolerance;
      });
    }
    if (geometry.kind === "ellipse") {
      if (geometry.rx === 0 || geometry.ry === 0) return Math.hypot(x - geometry.cx, y - geometry.cy) <= tolerance;
      const normalized = Math.hypot((x - geometry.cx) / geometry.rx, (y - geometry.cy) / geometry.ry);
      return Math.abs(normalized - 1) * Math.min(geometry.rx, geometry.ry) <= tolerance;
    }
    if (geometry.kind === "arc") {
      return arcPoints(geometry).some((point, index, points) => points[index + 1] !== undefined && segmentDistance(x, y, point, points[index + 1]!) <= tolerance);
    }
    if (geometry.kind === "sector") {
      return arcPoints({ kind: "arc", cx: geometry.cx, cy: geometry.cy, radius: geometry.radius, startAngle: geometry.startAngle, endAngle: geometry.endAngle }).some((point, index, points) => points[index + 1] !== undefined && segmentDistance(x, y, point, points[index + 1]!) <= tolerance);
    }
    if (geometry.kind === "quadratic") return segmentDistance(x, y, geometry.from, geometry.to) <= tolerance || Math.min(...sampleQuadraticScreen(geometry).map((point, index, points) => points[index + 1] === undefined ? Number.POSITIVE_INFINITY : segmentDistance(x, y, point, points[index + 1]!))) <= tolerance;
    if (geometry.kind === "cubic") return segmentDistance(x, y, geometry.from, geometry.to) <= tolerance || Math.min(...sampleCubicScreen(geometry).map((point, index, points) => points[index + 1] === undefined ? Number.POSITIVE_INFINITY : segmentDistance(x, y, point, points[index + 1]!))) <= tolerance;
    if (geometry.kind === "histogram") return x >= geometry.x - tolerance && x <= geometry.x + geometry.width + tolerance && y >= geometry.y - tolerance && y <= geometry.y + geometry.height + tolerance;
    if (geometry.kind === "table") return x >= geometry.x - tolerance && x <= geometry.x + geometry.width + tolerance && y >= geometry.y - tolerance && y <= geometry.y + geometry.height + tolerance;
    if (geometry.kind === "image") return x >= geometry.x - tolerance && x <= geometry.x + geometry.width + tolerance && y >= geometry.y - tolerance && y <= geometry.y + geometry.height + tolerance;
    return Math.hypot(x - geometry.x, y - geometry.y) <= 32 + tolerance;
  });
}

function sampleQuadraticScreen(geometry: Extract<DrawingGeometry, { kind: "quadratic" }>): readonly ScreenPoint[] {
  return Array.from({ length: 17 }, (_, index) => {
    const t = index / 16;
    const inverse = 1 - t;
    return { x: inverse * inverse * geometry.from.x + 2 * inverse * t * geometry.control.x + t * t * geometry.to.x, y: inverse * inverse * geometry.from.y + 2 * inverse * t * geometry.control.y + t * t * geometry.to.y };
  });
}

function sampleCubicScreen(geometry: Extract<DrawingGeometry, { kind: "cubic" }>): readonly ScreenPoint[] {
  return Array.from({ length: 25 }, (_, index) => {
    const t = index / 24;
    const inverse = 1 - t;
    return {
      x: inverse ** 3 * geometry.from.x + 3 * inverse ** 2 * t * geometry.control1.x + 3 * inverse * t ** 2 * geometry.control2.x + t ** 3 * geometry.to.x,
      y: inverse ** 3 * geometry.from.y + 3 * inverse ** 2 * t * geometry.control1.y + 3 * inverse * t ** 2 * geometry.control2.y + t ** 3 * geometry.to.y,
    };
  });
}

function arcPoints(geometry: Extract<DrawingGeometry, { kind: "arc" }>): readonly ScreenPoint[] {
  const count = Math.max(8, Math.ceil(Math.abs(geometry.endAngle - geometry.startAngle) / (Math.PI / 12)));
  return Array.from({ length: count + 1 }, (_, index) => {
    const angle = geometry.startAngle + (geometry.endAngle - geometry.startAngle) * index / count;
    return { x: geometry.cx + Math.cos(angle) * geometry.radius, y: geometry.cy + Math.sin(angle) * geometry.radius };
  });
}
