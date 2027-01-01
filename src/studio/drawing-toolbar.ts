import {
  buildDrawingToolCatalog,
  drawingToolGroupLabel,
  filterDrawingToolCatalog,
  listDrawingToolGroups,
  type DrawingToolCatalogFilter,
  type DrawingToolGroup,
} from "../design-system/drawing-catalog.js";
import { cancelInteractiveDrawing } from "../internal/drawing-cancellation.js";
import type { DrawingToolDefinition } from "../drawings/types.js";

/** Compatibility names retained for the Studio integration surface. */
export type StudioDrawingToolGroup = DrawingToolGroup;
export type StudioDrawingToolbarFilter = DrawingToolCatalogFilter;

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

/** Build the Studio catalog directly from canonical registered definitions. */
export function buildStudioDrawingToolbarCatalog(
  definitions: readonly Pick<DrawingToolDefinition, "type" | "canonicalType" | "aliasOf" | "name" | "category" | "minPoints" | "maxPoints">[],
  supportedTypes?: readonly string[],
): readonly StudioDrawingToolEntry[] {
  return buildDrawingToolCatalog(definitions, supportedTypes).map((entry) => {
    const anchors = entry.minPoints === entry.maxPoints
      ? `${entry.minPoints} anchor${entry.minPoints === 1 ? "" : "s"}`
      : `${entry.minPoints} to ${entry.maxPoints} anchors`;
    return {
      type: entry.type,
      canonicalType: entry.canonicalType,
      label: entry.shortLabel,
      group: entry.group,
      iconId: entry.iconId,
      minPoints: entry.minPoints,
      maxPoints: entry.maxPoints,
      description: `${entry.shortLabel} drawing · place ${anchors}.`,
    };
  });
}

/** Case-insensitive filter across type, label, group, and help text. */
export function filterStudioDrawingToolbarCatalog(
  catalog: readonly StudioDrawingToolEntry[],
  filter: StudioDrawingToolbarFilter = {},
): readonly StudioDrawingToolEntry[] {
  return filterDrawingToolCatalog(catalog, filter);
}

export function listStudioDrawingToolGroups(catalog: readonly StudioDrawingToolEntry[]): readonly StudioDrawingToolGroup[] {
  return listDrawingToolGroups(catalog);
}

export function studioDrawingToolGroupLabel(group: StudioDrawingToolGroup): string {
  return drawingToolGroupLabel(group);
}

/** Cancel a pending interactive drawing through the internal Chart bridge. */
export function cancelStudioInteractiveDrawing(chart: object): void {
  cancelInteractiveDrawing(chart);
}
