# OpenKline Terminal guide

Terminal is a private reference application in
`examples/nextjs-app-router`. Run it from the repository root:

```sh
npm run build
npm run dev --prefix examples/nextjs-app-router
```

Open `/terminal`. Its quote values and candles come from deterministic local
fixtures. The `DEMO` marker and data-source details identify them as simulated
examples; Terminal does not connect to a market-data provider or brokerage.

## Chart and indicators

The chart remains the main surface. Use the layout control for one, two, or
four charts, then select a panel before applying chart-specific actions. Each
chart retains its own indicators, drawings, viewport, and saved workspace.
Crosshair and visible-range synchronization are separate from symbol and
financial state.

Open **Indicators** to search the metadata-backed built-in catalog. Filter by
category, mark favorites, and add multiple independent instances of one
definition. The settings area uses each definition's parameters and defaults;
placement can target the price pane or a new pane. Applied indicators expose
their latest output values, parameter edits, supported output colors, show/hide,
remove, and saved parameter presets. Validation or chart errors are shown in
the panel. The active chart's indicator instances also appear in **Objects**.

The drawing rail selects tools for the active chart. The **Objects** tab can
select, show or hide, lock, and remove listed drawings; an indicator row has
visibility and removal actions. The chart engine owns drawing placement,
geometry, indicator calculation, rendering, and workspace serialization.

## Watchlist and workspaces

Use the Watchlist tab to search and select the deterministic fixture symbols.
The small synthetic catalog used by the stress URL is test data and is not a
list of real instruments. A symbol change replaces the fixture data and does
not rename existing candles before data replacement completes.

Terminal saves its presentation preferences locally in the current browser
profile. Chart and multi-chart state remains in the existing versioned
workspace documents. Use the workspace controls to save, restore, import, or
export; an import error leaves the saved file available for another attempt.
Browser storage can be unavailable or full, in which case the visible status
reports the failure. Credentials, provider connections, and executable plugin
packages are not stored.

On narrow screens, the chart remains available while the side panel and
research dock are accessed through compact controls. The same saved multi-chart
state is retained when switching the active chart. Browser emulation checks
cover the documented responsive viewports; physical-device and screen-reader
results are tracked separately in the Task 12 report.

For the application boundary, see
[`Studio architecture`](../architecture/studio-architecture.md),
[`multi-chart workspace`](../architecture/multi-chart-workspace.md), and the
existing [chart workspace guide](workspace-persistence.md).


## Persian interface direction and trusted plugins

Open the Details panel and choose Persian under Language and format to switch
the Terminal shell to RTL. The control is stored under a separate versioned
local preference key and does not rewrite Terminal workspace version 1 or the
chart's saved financial direction. Technical symbols, price values, times, and
percent changes remain isolated LTR runs.

The Details panel also contains a trusted plugin manager. It installs only
first-party definitions that the host already bundles, shows per-chart status
and commands, and reports installation/removal errors. In a multi-chart layout
the manager targets the active chart. Workspace documents store plugin state,
but imports do not load executable code.
