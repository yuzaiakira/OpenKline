# Drawings API

Drawings are optional analysis objects attached to a `Chart`. They use the
same time and price coordinates as the main chart pane.

```ts
const trend = chart.addDrawing("trend-line", {
  id: "support-trend",
  points: [
    { time: candles[10].time, price: candles[10].low },
    { time: candles[40].time, price: candles[40].high },
  ],
  style: { color: "#f59e0b", lineWidth: 2 },
});

chart.startDrawing("horizontal-line", {
  style: { color: "#38bdf8" },
});

const document = chart.serializeDrawings();
chart.restoreDrawings(document);
```

## Chart methods

- `addDrawing(type, options)` creates and selects a drawing.
- `startDrawing(type, options)` creates a drawing from the next required
  pointer clicks.
- `getDrawings()` returns defensive snapshots sorted by `zIndex`.
- `selectDrawing(id)` selects an object or clears selection with `null`.
- `getSelectedDrawingId()` returns the selected ID.
- `getSelectedDrawingIds()`, `selectDrawings(ids)`, and
  `clearDrawingSelection()` provide additive/multi-selection for object trees.
- `removeDrawing(id)` removes one object.
- `cloneDrawing(id)` and `cloneSelectedDrawings()` duplicate analysis objects.
- `setDrawingName`, `setDrawingInputs`, `setDrawingText`, `setDrawingPoints`, and
  `setDrawingVisibilityRules` update the corresponding property without
  replacing the rest of the snapshot.
- `setDrawingVisibility(id, visible)` and `setDrawingLocked(id, locked)`
  update object-tree presentation state without changing anchors.
- `setDrawingAlert(id, alert)` stores a typed local alert rule (or `null` to
  remove it); the rule is persisted with the drawing and does not imply a
  remote notification provider.
- `setDrawingVisibilityInterval(intervalMs)` evaluates interval visibility
  presets/ranges for rendering while leaving hidden objects in the Object Tree.
- `setDrawingCursorMode("cursor" | "crosshair" | "demonstration" | "magic" |
  "eraser")` changes the chart interaction mode. These are cursor modes, not
  serialized drawing objects; eraser respects locked drawings.
- `setDrawingStyle(id, style)` merges a validated style patch into the object.
- `previewDrawing(id, patch)` applies a validated, non-history draft used by
  settings editors; `clearDrawingPreview(id)` discards it and
  `commitDrawingPreview(id)` commits it as one undoable transaction. Uncommitted
  previews are excluded from workspace serialization.
- `setDrawingZIndex(id, zIndex)` updates render and hit-test order. Locked
  drawings ignore the change.
- `getDrawingTools()` exposes the typed tool catalog and settings schema;
  `getDrawingSettingsSchema(type)` returns the Inputs/Style/Text/Coordinates/
  Visibility/Alert property metadata.
- `createDrawingGroup`, `getDrawingGroups`, `renameDrawingGroup`,
  `setDrawingGroupVisibility`, `setDrawingGroupLocked`, `deleteDrawingGroup`,
  and `assignDrawingGroup` manage nested object-tree groups.
- `getDrawingTemplates`, `saveDrawingTemplate`, `setDefaultDrawingTemplate`,
  `renameDrawingTemplate`, `deleteDrawingTemplate`, and
  `applyDrawingTemplate` manage reusable, tool-specific styles.
- `setDrawingFavorites`, `setDrawingKeepActive`, `setDrawingSnapMode`,
  `getDrawingWorkspaceState`, and `restoreDrawingWorkspaceState` persist tool
  palette preferences independently of the version-1 drawing document.
- `registerDrawingTool(definition)` and `unregisterDrawingTool(type)` manage
  custom tools and emit `drawingToolCatalogChange`, so palettes can refresh
  without maintaining a second catalog.
- `undoDrawing()` and `redoDrawing()` return whether a state changed.
- `serializeDrawings()` and `restoreDrawings(document)` implement versioned
  persistence.

`Chart.setDrawingZIndex` is implemented for the internal Studio layer and has
focused Chart and DrawingEngine coverage. It remains an additive API under
owner review for the Developer Preview: finite values are required, unknown
IDs throw, locked drawings are unchanged, and drawing structure is read-only
while replay is active. The protected API baseline is intentionally unchanged.

## Built-in types and options

The built-in registry covers the following groups:

- lines and channels: `trend-line`, `ray`, `extended-line`,
  `horizontal-line`, `horizontal-ray`, `vertical-line`, `cross-line`, `arrow`,
  `info-line`, `trend-angle`, `parallel-channel`, `regression-channel`,
  `flat-top-channel`, `flat-bottom-channel`, `pitchfork`,
  `schiff-pitchfork`, `modified-schiff-pitchfork`, `disjoint-channel`, and
  `double-curve`;
- Fibonacci/Gann: `fibonacci-retracement`, `fibonacci-extension`,
  `fibonacci-channel`, `fibonacci-time-zones`, `fibonacci-time-zone`,
  `fibonacci-circles`, `fibonacci-arcs`, `fibonacci-fan`, `fibonacci-wedge`,
  `gann-fan`, `gann-box`, `gann-square`, and `gann-square-fixed`;
- advanced Fibonacci: `fibonacci-trend-extension`, `fibonacci-trend-time`,
  `fibonacci-speed-resistance-fan`, `fibonacci-speed-resistance-arcs`,
  `fibonacci-spiral`, and `pitchfan`;
- patterns and projections: `abcd`, `xabcd`, `head-and-shoulders`,
  `triangle-pattern`, `elliott-wave-impulse`, `elliott-wave-correction`,
  `cypher`, `three-drives`, `cyclic-lines`, `time-cycles`, `sine-line`,
  `forecast-projection`, `position-forecast`, `bars-pattern`, and `ghost-feed`;
- measurement and positions: `price-range`, `date-range`,
  `date-price-range`, `ruler`, `long-position`, `short-position`,
  `risk-reward`, `measure`, `zoom-in`, and `anchored-vwap`;
- volume analytics: `fixed-range-volume-profile`,
  `anchored-volume-profile`, and `sector`;
- shapes and annotations: `rectangle`, `rotated-rectangle`, `ellipse`,
  `circle`, `triangle`, `polyline`, `path`, `brush`, `freehand`, `arc`,
  `curve`, `text`, `anchored-text`, `note`, `callout`, `price-label`, `dot`,
  `arrow-marker`, `flag-marker`, `vertical-annotation-label`, and
  `horizontal-annotation-label`, `price-note`, `pin`, `table`, `comment`,
  `signpost`, `image`, `icon`, `sticker`, and `arrow-marks`.

The complete registry and per-tool audit are maintained in
`docs/audits/drawing-tool-coverage.md` (99 registered tools). The catalog
includes regression/inside-pitchfork variants, advanced Fibonacci and Gann
tools, pattern/forecast tools, OHLCV-backed AVWAP and volume profiles, and
table/image/icon/sticker annotations.

A drawing point is `{ time: number, price: number }`. Text-bearing tools such
as `text`, `anchored-text`, `note`, and `callout` require a non-empty `text`
option. Variable-point paths accept up to their registered maximum and finish
interactively with Enter or a double click. `DrawingStartOptions.keepActive`
restarts a tool after each completed object.

The ray extends from its first anchor through its second anchor to the visible
pane edge. An extended line clips the infinite line in both directions. A
parallel channel uses two baseline anchors and a third point to define the
offset. Fibonacci extension uses a start, impulse end, and retracement anchor
with levels 0%, 61.8%, 100%, 127.2%, 161.8%, and 261.8%. Price range reports
absolute and percentage change; date range reports elapsed wall-clock time in
UTC milliseconds converted to a compact duration. Date range intentionally does
not infer trading sessions or bar counts from timestamps.

Long/short position drawings use three anchors in the order entry, stop,
target. They validate the required trading order and render risk/reward zones,
price labels, and a calculated R:R ratio. Position sizing and broker orders are
outside this drawing contract; these objects are analysis annotations only.

Anchored VWAP and both volume-profile tools consume OHLCV rows. When created
through `Chart.addDrawing` or `Chart.startDrawing`, OpenKline supplies rows from
the chart's candle store; callers may override them with `inputs.rows` for a
bounded or pre-aggregated dataset.

`DrawingStyle` supports `color`, `fillColor`, `textColor`, `lineWidth`,
`opacity`, `fillOpacity`, dashed/dotted line styles, border/extension flags,
text style, level-specific styles, precision and statistics labels, `visible`,
and `locked`. Hidden objects are not rendered or hit-tested. Locked objects can
still be selected and serialized, but pointer movement and point updates are
ignored. Higher `zIndex` objects are rendered and hit-tested later.

`DrawingDocument` remains version `1` for backwards-compatible drawing
serialization. Workspace serialization adds an optional `drawingState` object
containing groups, templates, favorites, recent tools, keep-drawing, and snap
preferences; old workspaces without that field restore normally.

`DrawingApi` exposes `getSnapshot`, `setName`, `setPoints`, `setInputs`,
`setVisibility`, `setAlert`, `setStyle`, `setVisible`, `setLocked`, `setText`, `setZIndex`,
and `remove`. Pointer selection near an
anchor moves that anchor (resize/edit); selection on the geometry moves the
whole object. Snapshots are copied at the API boundary.

Interactive `Chart.startDrawing` accepts `snap: "none" | "weak" | "strong" |
"visible-ohlc" | "indicator"`. `strong` (and the legacy `visible-ohlc` name)
maps each pointer anchor to the nearest visible candle timestamp and nearest
raw open/high/low/close value. `weak` applies that mapping only near the
nearest candle and OHLC range; `indicator` is reserved for an indicator-aware
anchor provider. Snapping is opt-in, uses raw data coordinates, and does not
modify stored candles or indicator values.

## Custom tools

Implement `DrawingToolDefinition` and register it before creating drawings. The
definition must validate its required anchors, return pure geometry, and return
either `-1` or an anchor index from `hitTest`. See
`docs/guides/custom-drawing-tools.md` for a complete example. Custom tools must
not call browser globals or mutate the snapshot.
