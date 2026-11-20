# Chart viewport, price scales, and drawings

OpenKline keeps raw OHLC values in the chart model and applies viewport
transforms at render and interaction time. This is the contract used by the
Canvas renderer, crosshair, indicators, and drawings.

## Price-scale API

```ts
chart.setPriceScaleOptions({
  mode: "linear" | "logarithmic" | "percentage" | "indexed",
  autoScale: true,
  referencePrice?: number,
  invert?: boolean,
  scalePriceChartOnly?: boolean,
});

chart.setPriceScaleRange({ min, max });
chart.resetPriceScale();
chart.panPriceScale(deltaPixels);
chart.zoomPriceScale(scale, anchorRatio);
chart.getPriceScaleOptions();
chart.getPriceScaleState();
```

Percentage values use `((price / referencePrice) - 1) * 100`; indexed values
use `100 * price / referencePrice`. The reference is stable until the caller
changes it. Logarithmic scales accept strictly positive data and fall back to
linear mode with a diagnostic for invalid visible domains. `anchorRatio` is
measured from the bottom of the price pane (`0` bottom, `1` top). Manual range
operations preserve their exact transformed endpoints; `resetPriceScale()`
restores visible-data autoscaling without changing the selected display mode.

Axis gestures are enabled by default with `interaction.axisResize`. Dragging
the plot pans time and price together; dragging the price gutter scales the Y
domain; dragging below the last pane scales the time viewport. Double-clicking
the price gutter resets price autoscaling, while double-clicking the time axis
resets the time viewport. Two-finger touch gestures apply a shared pinch zoom.

## Drawing registry

`builtInDrawingTools` is a registry of tools implementing the same validation,
geometry, rendering, hit-testing, and serialization contract. Anchors are
stored as chart time/price values, never pixels, so viewport and price-scale
changes do not move the underlying drawing.

The built-in catalog includes line/channel tools, Fibonacci and Gann studies,
patterns, measurement and forecasting, positions, geometric shapes, and text
or marker annotations. `DrawingStyle.levels` customizes Fibonacci level values;
`showLabels` controls generated level labels. Tools with a variable number of
points (polyline, path, brush, and freehand) finish interactively with Enter or
a double click. `DrawingStartOptions.keepActive` repeats a tool after each
completed drawing.

The advanced studies are intentionally geometry-first: they provide stable
anchors, rendering, hit testing, styling, persistence, and undo/redo while
leaving domain-specific analytics such as a calculated anchored VWAP to the
chart's indicator/data model.
