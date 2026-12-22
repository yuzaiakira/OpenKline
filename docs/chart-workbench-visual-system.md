# Chart Workbench design system

The Chart Workbench is OpenKline's interactive example for chart display,
drawing, workspace controls, and local synthetic data. Its layout, tokens,
icons, and generated examples are maintained as first-party OpenKline work.

## Theme contract

`src/design-system/tokens.ts` defines typed light and dark values for application
surfaces, text, borders, focus, accent and status colors, chart colors, shape
radii, spacing, typography, and motion. `chartThemeForMode()` maps the chart
subset into the renderer's existing `ChartTheme` contract. Applications can
serialize those values into CSS variables with `designTokensToCss()` or apply
them to an element with `installDesignTheme()`.

`src/design-system/components.ts` contains the small shared control layer:
button variants, icon buttons, panels, menus, fields, dialogs, and drawers.
Buttons use native button semantics; dialogs use the browser's native dialog
element and keep its built-in focus and Escape behavior. Focus rings, disabled
states, theme variables, and reduced-motion behavior are included.

The core chart, public Widget, Next example shell, and Chart Workbench consume
the same token source. Individual applications keep their own layout and
interaction model instead of sharing one application shell.

## Visual language

The Workbench uses a calm green and graphite palette, a visible product label,
spacious rounded controls, restrained surface depth, and a chart-first center
canvas. The workbench keeps chart settings and data colors configurable. The
icon set uses one consistent line weight and OpenKline-authored geometry; the
drawing catalog maps tools into a small set of task and geometry families.

Desktop and narrow layouts retain the same chart, controls, and accessible
names. At narrow widths the right panel becomes an overlay, toolbar controls
wrap, and chart overlays contract while preserving direct access to chart and
theme controls.

## Sample data and assets

`examples/chart-workbench/data.js` generates deterministic offline OHLCV and
watchlist values from local formulas. It does not contain downloaded market
history or a live-feed claim. The sample uses recognizable instrument symbols
for API and formatting demonstrations; issuer names, venue names, and prices
are sample labels and generated values.

The favicon is the geometric OpenKline mark in `examples/chart-workbench/brand-mark.svg`.
Workspace icons are inline SVG definitions in `examples/chart-workbench/icons.js`.
The repository does not bundle an external font file or add a runtime UI/icon
dependency for these surfaces.

## Verification

Task 07–08 verification results are recorded in the delivery report after the
required type, unit, API, package, and browser checks have completed. Browser
screenshots are evidence for the tested browser and viewport only; they do not
establish physical-device or accessibility conformance.
