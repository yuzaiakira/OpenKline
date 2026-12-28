/**
 * Narrow bridge for the unpublished Widget package candidate.
 *
 * The owner-facing experimental export exposes the existing controller and
 * configuration contract without publishing Widget test or normalization
 * helpers as package subpaths.
 */
export { createOpenKlineWidget, WidgetLifecycleError } from "./controller.js";
export { WIDGET_CSS } from "./styles.js";
export type {
  InternalWidget,
  WidgetChartSnapshot,
  WidgetChartType,
  WidgetDataIdentity,
  WidgetDatafeedQuery,
  WidgetDiagnostics,
  WidgetEvent,
  WidgetFeatureVisibility,
  WidgetIdentityStatus,
  WidgetLabels,
  WidgetLayout,
  WidgetOptions,
  WidgetSnapshot,
  WidgetStatus,
  WidgetStorage,
  WidgetSyncOptions,
} from "./types.js";
export type {
  WidgetChartComposition,
  WidgetComparisonComposition,
  WidgetCompositionDocument,
  WidgetSyncComposition,
} from "./composition.js";
