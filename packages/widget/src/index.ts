/**
 * Experimental package candidate. The owner-reviewable API deliberately
 * forwards the existing Widget implementation instead of bundling another
 * chart engine or copying controller code.
 */
import { createOpenKlineWidget as createWidget } from "openkline/experimental/widget";
import type { InternalWidget, WidgetOptions } from "openkline/experimental/widget";

export { WidgetLifecycleError, WIDGET_CSS } from "openkline/experimental/widget";
export function createOpenKlineWidget(options: WidgetOptions): Widget {
  return createWidget(options);
}
export type {
  WidgetChartSnapshot,
  WidgetChartType,
  WidgetCompositionDocument,
  WidgetComparisonComposition,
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
  WidgetSyncComposition,
  WidgetSyncOptions,
  WidgetChartComposition,
} from "openkline/experimental/widget";

/** Candidate spelling for the existing Widget controller contract. */
export type Widget = InternalWidget;
