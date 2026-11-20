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
- `removeDrawing(id)` removes one object.
- `setDrawingVisibility(id, visible)` and `setDrawingLocked(id, locked)`
  update object-tree presentation state without changing anchors.
- `setDrawingStyle(id, style)` merges a validated style patch into the object.
- `setDrawingZIndex(id, zIndex)` updates render and hit-test order. Locked
  drawings ignore the change.
- `registerDrawingTool(definition)` and `unregisterDrawingTool(type)` manage
  custom tools.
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
  `schiff-pitchfork`, and `modified-schiff-pitchfork`;
- Fibonacci/Gann: `fibonacci-retracement`, `fibonacci-extension`,
  `fibonacci-channel`, `fibonacci-time-zones`, `fibonacci-time-zone`,
  `fibonacci-circles`, `fibonacci-arcs`, `fibonacci-fan`, `fibonacci-wedge`,
  `gann-fan`, and `gann-box`;
- patterns and projections: `abcd`, `xabcd`, `head-and-shoulders`,
  `triangle-pattern`, `elliott-wave-impulse`, `elliott-wave-correction`,
  `cyclic-lines`, and `forecast-projection`;
- measurement and positions: `price-range`, `date-range`,
  `date-price-range`, `ruler`, `long-position`, `short-position`,
  `risk-reward`, and `anchored-vwap`;
- shapes and annotations: `rectangle`, `rotated-rectangle`, `ellipse`,
  `circle`, `triangle`, `polyline`, `path`, `brush`, `freehand`, `arc`,
  `curve`, `text`, `anchored-text`, `note`, `callout`, `price-label`, `dot`,
  `arrow-marker`, `flag-marker`, `vertical-annotation-label`, and
  `horizontal-annotation-label`.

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

`DrawingStyle` supports `color`, `fillColor`, `textColor`, `lineWidth`,
`visible`, `locked`, `levels`, and `showLabels`. Hidden objects are not
rendered or hit-tested. Locked objects can still be selected and serialized,
but pointer movement and point updates are ignored. Higher `zIndex` objects
are rendered and hit-tested later.

`DrawingApi` exposes `getSnapshot`, `setPoints`, `setStyle`, `setVisible`,
`setLocked`, `setText`, `setZIndex`, and `remove`. Pointer selection near an
anchor moves that anchor (resize/edit); selection on the geometry moves the
whole object. Snapshots are copied at the API boundary.

Interactive `Chart.startDrawing` accepts `snap: "none" | "visible-ohlc"`.
The latter maps each pointer anchor to the nearest visible candle timestamp
and nearest raw open/high/low/close value. Snapping is opt-in, uses raw data
coordinates, and does not modify stored candles or indicator values.

## Custom tools

Implement `DrawingToolDefinition` and register it before creating drawings. The
definition must validate its required anchors, return pure geometry, and return
either `-1` or an anchor index from `hitTest`. See
`docs/guides/custom-drawing-tools.md` for a complete example. Custom tools must
not call browser globals or mutate the snapshot.
