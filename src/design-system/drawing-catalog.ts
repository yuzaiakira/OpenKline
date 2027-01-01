import { iconForTool } from "./icon-registry.js";
import type { DrawingCategory, DrawingToolDefinition } from "../drawings/types.js";

/** Stable presentation groups derived from canonical drawing metadata. */
export type DrawingToolGroup =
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

export interface DrawingToolCatalogEntry {
  readonly id: string;
  readonly type: string;
  readonly canonicalType: string;
  readonly label: string;
  readonly shortLabel: string;
  readonly group: DrawingToolGroup;
  readonly category: DrawingCategory | "cursor";
  readonly iconId: string;
  readonly minPoints: number;
  readonly maxPoints: number;
  readonly description: string;
}

export interface DrawingToolCatalogFilter {
  readonly group?: DrawingToolGroup | "all";
  readonly query?: string;
}

export interface DrawingToolCatalogOptions {
  readonly includeCursor?: boolean;
}

const groupOrder: readonly DrawingToolGroup[] = [
  "cursor", "trend", "channels", "fibonacci", "gann", "pitchfork", "shapes", "patterns", "forecast", "measurement", "position", "volume", "annotations",
];

const compactLabels: Readonly<Record<string, string>> = Object.freeze({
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

/** Build one UI catalog from registered drawing definitions. Aliases are omitted. */
export function buildDrawingToolCatalog(
  definitions: readonly Pick<DrawingToolDefinition, "type" | "canonicalType" | "aliasOf" | "name" | "category" | "minPoints" | "maxPoints">[],
  supportedTypes?: readonly string[],
  options: DrawingToolCatalogOptions = {},
): readonly DrawingToolCatalogEntry[] {
  const byType = new Map(definitions.map((definition) => [definition.type, definition]));
  const sourceTypes = supportedTypes ?? definitions.filter((definition) => definition.aliasOf === undefined).map((definition) => definition.type);
  const entries: DrawingToolCatalogEntry[] = [];
  const seen = new Set<string>();
  if (options.includeCursor === true) {
    entries.push({
      id: "cursor", type: "cursor", canonicalType: "cursor", label: "Cursor", group: "cursor", category: "cursor",
      shortLabel: "Cursor", iconId: "cursor", minPoints: 0, maxPoints: 0, description: "Select drawings and inspect chart values.",
    });
    seen.add("cursor");
  }
  for (const requestedType of sourceTypes) {
    const definition = byType.get(requestedType);
    if (definition === undefined || definition.aliasOf !== undefined) continue;
    const canonicalType = definition.canonicalType ?? definition.type;
    if (seen.has(canonicalType)) continue;
    seen.add(canonicalType);
    const label = definition.name ?? titleFromType(definition.type);
    const group = groupForTool(definition.type, definition.category ?? "trend");
    const anchors = definition.minPoints === definition.maxPoints
      ? `${definition.minPoints} anchor${definition.minPoints === 1 ? "" : "s"}`
      : `${definition.minPoints} to ${definition.maxPoints} anchors`;
    entries.push({
      id: canonicalType,
      type: canonicalType,
      canonicalType,
      label,
      shortLabel: compactLabels[canonicalType] ?? label,
      group,
      category: definition.category ?? "trend",
      iconId: iconForTool(definition.type),
      minPoints: definition.minPoints,
      maxPoints: definition.maxPoints,
      description: `${label} drawing · place ${anchors}.`,
    });
  }
  return Object.freeze(entries);
}

/** Case-insensitive filter across tool id, label, group, and help text. */
export function filterDrawingToolCatalog<T extends Pick<DrawingToolCatalogEntry, "type" | "label" | "group" | "description">>(
  catalog: readonly T[],
  filter: DrawingToolCatalogFilter = {},
): readonly T[] {
  const group = filter.group ?? "all";
  const query = normalizeQuery(filter.query ?? "");
  return catalog.filter((entry) => {
    if (group !== "all" && entry.group !== group) return false;
    if (query.length === 0) return true;
    return normalizeQuery([entry.type, entry.label, entry.group, entry.description].join(" ")).includes(query);
  });
}

export function listDrawingToolGroups(catalog: readonly Pick<DrawingToolCatalogEntry, "group">[]): readonly DrawingToolGroup[] {
  const present = new Set(catalog.map((entry) => entry.group));
  return groupOrder.filter((group) => present.has(group));
}

export function drawingToolGroupLabel(group: DrawingToolGroup): string {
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

function groupForTool(type: string, category: DrawingCategory): DrawingToolGroup {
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
