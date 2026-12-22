# OpenKline Chart Workbench

Chart Workbench is a standalone, offline example built on the OpenKline Canvas
engine. It demonstrates chart controls, drawing workflows, workspace panels,
and theme switching using a first-party OpenKline interface.

## Run from the repository root

```bash
npm --prefix examples/chart-workbench run build
npm --prefix examples/chart-workbench run dev
```

Open <http://127.0.0.1:4173/examples/chart-workbench/index.html>. The local
server serves the `dist/` build produced by the first command. Stop it with
`Ctrl+C`.

## Included workflows

- Candlestick, OHLC, hollow candle, Heikin Ashi, line, area, and baseline
  presentations with a volume pane.
- Deterministic generated sample instruments and time intervals, with a small
  local update timer for exercising incremental chart updates.
- Symbol search, chart types, indicators, alerts, settings, save/load, image
  export, fullscreen, undo, and redo.
- Coordinate-anchored drawing tools, grouped menus, favorites, object settings,
  selection, serialization, keyboard interaction, and local history.
- Independent price and time scaling, wheel zoom, pointer panning, touch
  gestures, Auto, Fit, Reset, timezone selection, and a crosshair data panel.
- A versioned local workspace, a light/dark theme, responsive panels, and an
  opt-in diagnostics panel (`?diagnostics=1`).

The chart uses the reusable public OpenKline APIs. The 96 canonical drawing
tools are read from `Chart.getDrawingTools()`; the example does not keep a
separate fallback catalog.

## Data and assets

`data.js` generates deterministic synthetic OHLCV bars and watchlist values
without downloading or embedding market history. All values are presentation
fixtures and are not a live feed. A future local REST or WebSocket provider can
replace the generator while retaining the workspace integration.

Theme values come from `src/design-system/tokens.ts`. The favicon is the
OpenKline geometric mark, and `icons.js` defines the workspace's inline SVG
icon family. The example does not add a UI, font, or icon runtime dependency.

Workspace saves use the `openkline-chart-workbench-v1` browser storage key.
Earlier saves under the retired demo key are not migrated automatically.
