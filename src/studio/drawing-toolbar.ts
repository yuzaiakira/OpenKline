import { iconForTool } from "../design-system/icon-registry.js";
import { cancelInteractiveDrawing } from "../internal/drawing-cancellation.js";
import type { DrawingCategory, DrawingToolDefinition } from "../drawings/types.js";

/** Stable UI sections for the built-in drawing catalog. */
export type StudioDrawingToolGroup =
  | "cursor"
  | "trend"
  | "channels"
  | "fibonacci"
  | "gann"
  | "pitchfork"
  | "shapes"
  | "patterns"
  | "forecast"
  | "measurement"
  | "position"
  | "volume"
  | "annotations";

/** Catalog entry sourced from a canonical registered drawing definition. */
export interface StudioDrawingToolEntry {
  readonly type: string;
  readonly canonicalType: string;
  readonly label: string;
  readonly group: StudioDrawingToolGroup;
  readonly iconId: string;
  readonly minPoints: number;
  readonly maxPoints: number;
  readonly description: string;
}

export interface StudioDrawingToolbarFilter {
  readonly group?: StudioDrawingToolGroup | "all";
  readonly query?: string;
}

const GROUP_ORDER: readonly StudioDrawingToolGroup[] = [
  "cursor", "trend", "channels", "fibonacci", "gann", "pitchfork", "shapes", "patterns", "forecast", "measurement", "position", "volume", "annotations",
];
const COMPACT_TOOL_LABELS: Readonly<Record<string, string>> = Object.freeze({
  "trend-line": "Trend",
  "horizontal-line": "Horizontal",
  "vertical-line": "Vertical",
  "parallel-channel": "Channel",
  "fibonacci-retracement": "Fib retrace",
  "fibonacci-extension": "Fib extend",
  "price-range": "Price range",
  "date-range": "Date range",
  "long-position": "Long R:R",
  "short-position": "Short R:R",
});

/**
 * Build the Studio catalog directly from canonical registered definitions. An
 * optional type list preserves the original filtered API for integrations.
 */
export function buildStudioDrawingToolbarCatalog(
  definitions: readonly Pick<DrawingToolDefinition, "type" | "canonicalType" | "aliasOf" | "name" | "category" | "minPoints" | "maxPoints">[],
  supportedTypes?: readonly string[],
): readonly StudioDrawingToolEntry[] {
  const byType = new Map(definitions.map((definition) => [definition.type, definition]));
  const sourceTypes = supportedTypes ?? definitions.filter((definition) => definition.aliasOf === undefined).map((definition) => definition.type);
  const entries: StudioDrawingToolEntry[] = [];
  const seen = new Set<string>();
  for (const requestedType of sourceTypes) {
    const definition = byType.get(requestedType);
    if (definition === undefined || definition.aliasOf !== undefined) continue;
    const canonicalType = definition.canonicalType ?? definition.type;
    if (seen.has(canonicalType)) continue;
    seen.add(canonicalType);
    const label = COMPACT_TOOL_LABELS[canonicalType] ?? definition.name ?? titleFromType(definition.type);
    const group = groupForTool(definition.type, definition.category ?? "trend");
    const anchors = definition.minPoints === definition.maxPoints
      ? `${definition.minPoints} anchor${definition.minPoints === 1 ? "" : "s"}`
      : `${definition.minPoints} to ${definition.maxPoints} anchors`;
    entries.push({
      type: canonicalType,
      canonicalType,
      label,
      group,
      iconId: iconForTool(definition.type),
      minPoints: definition.minPoints,
      maxPoints: definition.maxPoints,
      description: `${label} drawing · place ${anchors}.`,
    });
  }
  return Object.freeze(entries);
}

/** Case-insensitive filter across type, label, category and help text. */
export function filterStudioDrawingToolbarCatalog(
  catalog: readonly StudioDrawingToolEntry[],
  filter: StudioDrawingToolbarFilter = {},
): readonly StudioDrawingToolEntry[] {
  const group = filter.group ?? "all";
  const query = normalizeQuery(filter.query ?? "");
  return catalog.filter((entry) => {
    if (group !== "all" && entry.group !== group) return false;
    if (query.length === 0) return true;
    return normalizeQuery([entry.type, entry.label, entry.group, entry.description].join(" ")).includes(query);
  });
}

export function listStudioDrawingToolGroups(
  catalog: readonly StudioDrawingToolEntry[],
): readonly StudioDrawingToolGroup[] {
  const present = new Set(catalog.map((entry) => entry.group));
  return GROUP_ORDER.filter((group) => present.has(group));
}

export function studioDrawingToolGroupLabel(group: StudioDrawingToolGroup): string {
  switch (group) {
    case "cursor": return "Cursor and navigation";
    case "trend": return "Trend lines";
    case "channels": return "Channels";
    case "fibonacci": return "Fibonacci";
    case "gann": return "Gann";
    case "pitchfork": return "Pitchfork";
    case "shapes": return "Geometric shapes";
    case "patterns": return "Patterns and waves";
    case "forecast": return "Forecasting";
    case "measurement": return "Measurement";
    case "position": return "Position and risk";
    case "volume": return "Volume analysis";
    case "annotations": return "Annotations";
  }
}

/** Cancel a pending interactive drawing through the internal Chart bridge. */
export function cancelStudioInteractiveDrawing(chart: object): void {
  cancelInteractiveDrawing(chart);
}

function groupForTool(type: string, category: DrawingCategory): StudioDrawingToolGroup {
  if (type === "long-position" || type === "short-position" || type === "risk-reward") return "position";
  switch (category) {
    case "cursor": return "cursor";
    case "trend": return "trend";
    case "channel": return "channels";
    case "fibonacci": return "fibonacci";
    case "gann": return "gann";
    case "pitchfork": return "pitchfork";
    case "pattern":
    case "cyclic": return "patterns";
    case "forecast": return "forecast";
    case "volume": return "volume";
    case "measurement": return "measurement";
    case "shape": return "shapes";
    case "annotation": return "annotations";
  }
}

function titleFromType(type: string): string {
  return type.split("-").map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(" ");
}

function normalizeQuery(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}
