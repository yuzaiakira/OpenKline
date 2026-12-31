# Experimental chart package surfaces

These are the only package export-map paths dedicated to the experimental
chart and Widget work. They are opt-in, unpublished contracts. Their presence
in `package.json` does not stabilize them or widen the protected Core root
API. This inventory is derived from the export map and each referenced entry
module. Rebuild and print the current runtime/declaration export names and
entry-module byte sizes with `npm run experimental:surface:inventory`. Run
`npm run package:consumer` after changing one of these entries.

| Package path | Runtime exports | Type exports | Intended consumer and supported use | Internal dependencies and bundle notes |
| --- | --- | --- | --- | --- |
| `openkline/experimental/widget` | `createOpenKlineWidget`, `WidgetLifecycleError`, `WIDGET_CSS` | `InternalWidget`, `WidgetChartSnapshot`, `WidgetChartType`, `WidgetDataIdentity`, `WidgetDatafeedQuery`, `WidgetDiagnostics`, `WidgetEvent`, `WidgetFeatureVisibility`, `WidgetIdentityStatus`, `WidgetLabels`, `WidgetLayout`, `WidgetOptions`, `WidgetSnapshot`, `WidgetStatus`, `WidgetStorage`, `WidgetSyncOptions`, `WidgetChartComposition`, `WidgetComparisonComposition`, `WidgetCompositionDocument`, `WidgetSyncComposition` | Widget hosts using the existing experimental controller and explicit CSS entry | Forwards `src/widget`; uses Core and browser APIs at construction. CSS is scoped. This is a package bridge, not a second Widget implementation. |
| `openkline/experimental/chart-styles` | `CHART_STYLE_REGISTRY`, `getChartStyleDefinition`, `validateChartStyleSettings`, `ChartStyleSelector`, `mountChartStyleSelector`, `financialSettingsForChartStyle`, `seriesStyleFromChartStyleSettings`, `ExperimentalChartPresentation`, `getExperimentalChartStyleCatalog`, `ExperimentalChartStyleController`, `isSyntheticFinancialStyle`, `createExperimentalChartStyleController` | `ExperimentalChartStyleId`, `ExperimentalChartStyleDefinition`, `ChartStyleSelectorOptions`, `ChartStyleId`, `ChartStyleSettingValue`, `ExperimentalChartPresentationOptions`, `ExperimentalChartStyleControllerOptions` | Shared style catalog and selector; application presentation adapter over an existing Core `Chart` | Imports Core chart types, renderer style adapters, transformations, display domain, synthetic Canvas2D renderer and selector DOM code. Bundle impact by individual export is not currently measured. |
| `openkline/experimental/financial-transformations` | `GeneratedOutputLimitError`, `FinancialTransformationEngine`, `transformFinancialData`, `derivedIndicesForSource`, `sourceRangeForDerived` | `TransformationSource`, `FinancialTransformationSettings`, `SourceRangeMapping`, `DerivedBar`, `KagiSegment`, `PointAndFigureColumn`, `DerivedFinancialElement`, `FinancialTransformationResult`, `FinancialTransformationDelta` | Calculation-only financial construction over validated source candles | Depends on Core candle types and internal appendable/checkpoint storage. It does not construct DOM or import a renderer. |
| `openkline/experimental/financial-display-domain` | `createTimeAlignedFinancialResult`, `FinancialDisplayDomain`, `equivolumeWidths` | `FinancialDisplayDomainMode`, `FinancialDisplayDomainElement`, `FinancialDisplayViewport`, `FinancialSourceMapping` | Source, synthetic-index, and variable-width coordinate mapping | Depends on transformation result contracts and source candles; does not implement a renderer. |
| `openkline/experimental/synthetic-financial-chart` | `SyntheticFinancialChart` | `SyntheticFinancialChartTheme`, `SyntheticFinancialIndicatorLine`, `SyntheticFinancialDrawing`, `SyntheticFinancialChartOptions`, `SyntheticFinancialSourceMutation` | Experimental first-party Canvas2D surface consuming transformed elements and source mappings | Depends on the display domain and Core render scheduler. No native WebGL2 backend is exported. |
| `openkline/experimental/prepared-chart-data` | `installPreparedCandleData` | None | Internal application/Worker preparation adoption for an existing Core chart | Depends on the Core `Chart` and prepared columns. It is exported for the current Playground path; long-term ownership semantics require owner review. |

## Compatibility and adoption

All six entries are explicitly experimental. Existing package subpaths may
change before stabilization. Consumers should pin versions and keep imports
behind an application adapter. The protected root API snapshot remains
unchanged. No Workspace v1 field is added. Widget and chart-style preferences
are persisted through validated application-owned extensions where enabled.

The chart-style registry is the source for app catalog contents and selector
metadata. Widget, Studio, and Terminal use `ExperimentalChartPresentation`
to share the Core chart, financial engine, display-domain mapper, and Canvas2D
surface. Workbench and Playground still compose the same calculation, mapping,
and rendering classes directly to preserve their application-owned drawing
and replay flows. Their orchestration has not yet migrated to the shared
presentation adapter, so unified lifecycle ownership across all five hosts is
still partial. None of the hosts implements a financial transformation
algorithm of its own.

Installed-package consumer checks cover package archive imports and
declarations. Separate exhaustive NodeNext and Bundler fixtures for all six
experimental paths remain a release qualification item; the protected root
API check alone is not evidence for those subpaths.
