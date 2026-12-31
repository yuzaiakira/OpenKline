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
| `openkline/experimental/chart-styles` | `CHART_STYLE_REGISTRY`, `getChartStyleDefinition`, `validateChartStyleSettings`, `ChartStyleSelector`, `mountChartStyleSelector`, `financialSettingsForChartStyle`, `seriesStyleFromChartStyleSettings`, `createExperimentalChartWorkspaceState`, `parseExperimentalChartWorkspaceState`, `serializeExperimentalChartWorkspaceState`, `ExperimentalChartPresentation`, `getExperimentalChartStyleCatalog`, `ExperimentalChartStyleController`, `isSyntheticFinancialStyle`, `createExperimentalChartStyleController` | `ExperimentalChartStyleId`, `ExperimentalChartStyleDefinition`, `ChartStyleSelectorOptions`, `ChartStyleId`, `ChartStyleSettingValue`, `ExperimentalChartPresentationOptions`, `ExperimentalChartStyleControllerOptions`, `ExperimentalChartWorkspaceEntry`, `ExperimentalChartWorkspaceState`, `ExperimentalChartWorkspaceStateInput`, `ExperimentalReplayPosition` | Shared style catalog and selector; application presentation adapter and validated workspace extension over an existing Core `Chart` | Imports Core chart types, renderer style adapters, transformations, display domain, synthetic financial renderer (Canvas2D default, opt-in WebGL2), workspace-state validation, and selector DOM code. Bundle impact by individual export is not currently measured. |
| `openkline/experimental/financial-transformations` | `GeneratedOutputLimitError`, `FinancialTransformationEngine`, `transformFinancialData`, `derivedIndicesForSource`, `sourceRangeForDerived` | `TransformationSource`, `FinancialTransformationSettings`, `SourceRangeMapping`, `DerivedBar`, `KagiSegment`, `PointAndFigureColumn`, `DerivedFinancialElement`, `FinancialTransformationResult`, `FinancialTransformationDelta` | Calculation-only financial construction over validated source candles | Depends on Core candle types and internal appendable/checkpoint storage. It does not construct DOM or import a renderer. |
| `openkline/experimental/financial-display-domain` | `createTimeAlignedFinancialResult`, `FinancialDisplayDomain`, `equivolumeWidths` | `FinancialDisplayDomainMode`, `FinancialDisplayDomainElement`, `FinancialDisplayViewport`, `FinancialSourceMapping` | Source, synthetic-index, and variable-width coordinate mapping | Depends on transformation result contracts and source candles; does not implement a renderer. |
| `openkline/experimental/synthetic-financial-chart` | `SyntheticFinancialChart` | `SyntheticFinancialChartTheme`, `SyntheticFinancialIndicatorLine`, `SyntheticFinancialDrawing`, `SyntheticFinancialChartOptions`, `SyntheticFinancialSourceMutation` | Experimental first-party financial display surface consuming transformed elements and source mappings; Canvas2D default, opt-in WebGL2 financial geometry | Composes the display domain, shared RenderScheduler, shared WebGL2 renderer/context pool, shared Canvas annotation painter, and first-party GPU geometry writer. This experimental subpath does not change the protected root API. |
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
declarations. The final clean tarball consumer matrix imports all six
experimental paths from Node and a browser and type-checks the package under
NodeNext and Bundler resolution. This verifies the current experimental
subpaths without stabilizing their contracts.

## Task 15.3 rendering and overlay update — 2026-12-31

`SyntheticFinancialChart` keeps its own display-domain projection and pointer
policy, while using the shared `RenderScheduler`, `WebGl2Renderer`, WebGL
context pool, `WebGlGeometryWriter`, and `CanvasAnnotationPainter`. Renderer
invalidation is explicit (`data`, `viewport`, `layout`, `theme`, `drawing`,
`overlay`, `crosshair`, and `scene`). Canvas2D remains the default. The opt-in
WebGL2 backend submits native financial geometry for Renko, Kagi, Line Break,
Point and Figure, Range Bars, Equivolume, Step Line, Line with Markers,
High-Low, High-Low-Close, and Price Columns. Text, crosshair, tooltips,
indicators, and drawing annotations remain Canvas2D-composited. Diagnostics
report `webgl2`, `canvas2d`, or `canvas2d-fallback` from the backend that
actually owns the financial series.

The new `financial-drawing-adapter.ts` resolves original source timestamps
through the active display domain and reuses the canonical drawing definitions
for geometry and hit testing. It accepts all anchor counts permitted by each
tool, preserves metadata and original anchors, and reports unavailable or
ambiguous projections without moving source points. Deterministic contract
tests cover 96 canonical definitions across seven domains (672 combinations),
with finite geometry and a hit target verified for every projected case.
Browser interaction coverage exercises drawing selection, anchor editing,
source-data preservation, and restoration across standard and synthetic
styles. Full creation/editing interaction parity for every drawing definition
is not established by that contract.

Indicator rendering keeps the existing source-based outputs and their output
semantics. A visible-range `Int32Array` maps each immutable indicator point
array to display indices and is cached by point-array identity and financial
revision. Per-pane visible value ranges are cached separately. Crosshair-only
frames therefore reuse both maps and range calculations; public
`setIndicators` still makes defensive point copies, while the internal Chart
adapter adopts read-only references. A browser contract exercises all 29
built-ins across seven domains and verifies source result equality, output
counts, visible projected values, multiple lower panes, and cache stability
under crosshair movement.

Renderer and overlay verification is recorded under the private evidence
directory `/home/akira/.local/share/openkline/task15-3/evidence/`. It includes
native WebGL2 submission and context-loss recovery, Canvas2D fallback,
six-style WebGL screenshots, the seven-domain drawing/indicator fixtures, and
the matched mutation runs. Synthetic coordinate projection and pointer
interaction remain domain-specific; this is an incremental composition over
the shared renderer infrastructure rather than a fully unified coordinate
and input engine.

## Task 15.4 replay, persistence, synchronization, and lifecycle update — 2026-12-31

The focused Task 15.4 changes keep replay ownership in Core `Chart` and bind
that source-bar cursor to the experimental presentation. The display adapter
advances or rewinds synthetic calculations incrementally and carries an
explicit source count into the synthetic surface. This avoids making a copied
source prefix for each replay callback. Workbench uses the same Chart-owned
source cursor and synthetic prefix boundary. Widget, Studio, Terminal,
Workbench, and Playground have replay controls, with host-specific differences
in state ownership and restore. Widget and Studio save an opt-in versioned
application-level extension; Playground saves a validated paused source
timestamp in its versioned local configuration. Workbench and Terminal do not
persist replay position.

Studio mixed-domain synchronization was exercised with four panels: standard
candles, Renko, Kagi, and Equivolume. Crosshair, visible ranges, and replay
positions map through source time. Display indices are not compared across
domains. The active panel is the replay leader; each recipient selects the
latest source candle at or before the leader timestamp. Missing earlier source
data leaves that recipient out of sync. Follower status does not echo back to
the leader.

The host integration now refreshes the synthetic drawing snapshot when the
owner Chart changes selection, and synthetic hit selection routes back to the
owner Chart. A command-level lifecycle contract covers all 96 canonical tools
across seven domains (672 combinations) for anchor edits, lock and visibility,
undo/redo, style round trips, and teardown. Browser pointer tests cover
representative line, channel, shape, Fibonacci, freehand, and text tools across
the six synthetic/variable-width domains. This is not exhaustive pointer
workflow coverage for every drawing definition, host, or backend.

An individual-output browser contract checks every registered indicator and
each output across seven domains, including kind, pane, warmup gaps, mapped
source values, and visible projected point counts. This supplements the
aggregate Task 15.3 matrix. Append/correction/replay lifecycle assertions for
every individual output and renderer/backend combinations remain incomplete.

Focused Chromium tests passed for source-prefix behavior across Renko, Kagi,
Line Break, Point and Figure, Range Bars, and Equivolume; Widget paused replay
restore; Workbench source-prefix replay and return to full history; Studio
paused replay restoration; four-chart source-time synchronization; Terminal
speed endpoints; and drawing pointer selection/movement. Task 15.4 adds a
versioned top-level Studio `replayPositionSync` preference without changing
Workspace v1. Cross-browser replay-sync and replay-control checks run in the
pinned Playwright container. The final status and remaining limits are in
[`22-task-15-4-integrated-replay-workspace-sync.md`](../audits/openkline-improvement/22-task-15-4-integrated-replay-workspace-sync.md).

All-96 pointer workflows, every-indicator mutation/replay lifecycle, fully
shared synthetic pointer/coordinate ownership, all-host replay-position
persistence, and the complete browser/backend/DPR visual matrix remain
partial.
