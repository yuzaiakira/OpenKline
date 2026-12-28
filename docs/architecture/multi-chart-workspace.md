# Multi-chart workspace architecture

Phase 7.4 keeps chart rendering and financial state in the existing public
`Chart` API. Multi-chart composition is an application-layer concern owned by
the Next.js Studio. Each panel has a stable `panelId`, its own
`FinancialChart` ref, and its own symbol, timeframe, Chart instance, replay,
alerts, drawings, indicators, and Worker-backed scripts. Panel array position
is never used as identity.

The initial Studio-level document is framework-neutral and versioned as
`OPENKLINE_STUDIO_WORKSPACE_VERSION = 1`. It contains a layout, panel records,
per-panel existing `WorkspaceDocument` values, synchronization preferences,
and a watchlist document. The chart-level schema remains version 1 and is not
replaced by a second chart serialization format.

Supported layout identifiers are `single`, `two-horizontal`, `two-vertical`,
and `four-grid`. Layout changes preserve existing panel records where possible;
new panels are created from an explicit deterministic fixture and temporarily
removed panels are archived in the current Studio session. A named save
persists only the panel set present at save time, so permanent removal is
explicitly represented by saving the reduced workspace.
The host owns the lifecycle of each `FinancialChart`; unmounting a panel
destroys only that Chart and its resources.

The framework-neutral parser validates layout cardinality, stable unique panel
IDs, symbol/timeframe metadata, every nested chart workspace through
`parseWorkspace`, synchronization flags, and the watchlist document before a
host mutates a live chart. Legacy single-chart documents are migrated into one
panel without overwriting the original storage value.

This layer deliberately does not import React, Next.js, Canvas internals, or
datafeed vendors. It can therefore be tested in Node and reused by another
host application without creating a second renderer or chart engine.

Terminal uses its own presentation envelope around the same chart-level
`WorkspaceDocument` values. Its stable panel IDs, active-panel selection, and
optional crosshair/range sync preferences are application state; indicator,
drawing, replay, and viewport state stay with their individual charts. The
Terminal wrapper does not merge chart financial state or claim that fixture
quotes are provider data. Its UI additions in Task 12 do not change either
workspace schema.
