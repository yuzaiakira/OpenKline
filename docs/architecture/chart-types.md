# Professional chart types

Phase 7 keeps one shared series store, viewport, time scale, pane layout,
price-scale contract, crosshair, and lifecycle for every chart type. Chart
types select a renderer and an input shape; they do not own navigation or
duplicate interaction math.

## Candle-based types

`candlestick`, `ohlc`, `hollow-candlestick`, and `heikin-ashi` accept validated
raw `Candle` OHLCV data. OHLC renders a high/low stem with left open and right
close ticks. Hollow candles outline up bars and fill down bars; `upColor`,
`downColor`, and optional `hollowUpColor` customize direction colors.

Heikin–Ashi is a display projection, not a replacement market-data series:

- `haClose = (open + high + low + close) / 4`
- the first `haOpen = (open + close) / 2`
- later `haOpen = (previousHaOpen + previousHaClose) / 2`
- `haHigh`/`haLow` are the maximum/minimum of raw high/low and derived
  open/close.

The raw candle store is retained. `SeriesApi.getData()`, workspace data,
`Chart.getData()`, and indicator input remain raw OHLCV. Visible renderer and
crosshair snapshots derive Heikin–Ashi from the complete raw history before
slicing a viewport, so panning does not change the first visible HA open.
Historical corrections recompute later display candles deterministically.

When a viewport contains more source candles than horizontal CSS pixels, the
Canvas2D renderer uses a display-only per-column envelope for candlestick, OHLC,
and hollow-candlestick commands. It preserves the first open, last close, and
high/low extrema for each column without changing the raw store, indicator
inputs, crosshair lookup, or tooltip source. Heikin–Ashi remains exact because
its open is recursively derived; volume and histogram points retain their own
point semantics.

## Baseline

`baseline` accepts `LinePoint` data and splits its line/fill around
`SeriesStyle.baseline` (default `0`). `aboveColor`, `belowColor`,
`aboveFillColor`, `belowFillColor`, `aboveFillOpacity`, and
`belowFillOpacity` control the two regions. The renderer clips regions to the
pane and includes a configured baseline in automatic scale range calculation.

## Persistence and extension boundary

All four types use existing dynamic add/remove, high-DPI Canvas, pan/zoom,
crosshair, style, workspace, and cleanup paths. Workspaces retain their raw
data and selected type. The `CandleSeriesType` union and shared candle-series
utilities provide an extension boundary for later candle-based types without
changing viewport or price-scale ownership.

## Experimental time-aligned chart styles

Time-aligned experimental presentation modes now use the shared Canvas2D and
WebGL2 renderers through the unpublished `openkline/experimental/chart-styles`
entry. The root `SeriesType` union and Workspace version remain unchanged. The
Workbench, Widget, Studio, Terminal, and Playground derive their style choices
from the shared experimental registry and selector. Canvas2D provides
their default geometry and the complete interaction fallback. Shared WebGL2
geometry covers Step Line, Line with Markers, High-Low, High-Low-Close, Price
Columns, and Equivolume when explicitly selected; text and supported overlays
remain composited.

- **Step Line** uses close points at original timestamps. The prior close is
  held horizontally until the next point. Autoscaling, crosshair lookup, gaps,
  and LOD continue to use source points.
- **Line with Markers** adds display-only point markers to the normal line.
- **High-Low** draws the source candle's high-to-low stem and omits open/close
  ticks. **High-Low-Close** adds a right-side close tick. Both keep raw OHLCV
  for crosshair and tooltip reads and use source high/low for autoscaling.
- **Price Columns** paints a filled high-to-low column with source direction
  coloring while retaining time alignment.
- **Equivolume** allocates cumulative horizontal positions from volume-derived
  element widths. Widths use source volume aggregated over each element's
  source range, remain fixed while navigating, and use the minimum width for
  zero or unavailable volume. Variable-width hit testing maps back to the
  matching source range. Canvas2D is the default; native WebGL2 submits its
  variable-width financial rectangles when that backend is explicitly selected.
  Axes, labels, tooltips, indicator overlays, and drawings remain composited.

LOD remains display-only and preserves each pixel column's close and high/low
envelope. Renderer modes stay outside public `SeriesStyle` values and clear
when a normal style is applied. These modes are not Core Workspace series
types. Workbench persists its view only in its own local example settings;
Playground stores experimental selections in its separate version-2 local
configuration. Standard Workspace documents do not yet serialize these styles.

## Experimental price-derived chart layer

`openkline/experimental/financial-transformations` provides deterministic
calculation and explicit source mappings for Renko, Kagi, Line Break, Point
and Figure, and Range Bars. Append uses per-algorithm state without copying the
full source. Latest replacement, insertion, and historical correction rebuild
from the nearest 256-observation checkpoint through the affected suffix.
Output caps throw instead of silently truncating. Public result snapshots
remain defensive copies. See
[Financial transformation rules](./financial-transformations.md).

`FinancialDisplayDomain` provides original-time, synthetic-index, and
variable-width coordinates with source-range and screen hit mapping.
`SyntheticFinancialChart` consumes the same transformation results for
Canvas2D and native WebGL2 financial geometry. The shared presentation adapter
binds replay to the Chart-owned source-bar cursor; it never uses synthetic
display indices as replay positions. A source prefix can create zero, one, or
many derived elements. Replay restore is paused and keyed by source timestamp
where the host persists the experimental extension.

The host integrations have different persistence boundaries. Widget and Studio
save validated, versioned application-level style state without changing
Workspace v1. The Playground has its own validated local configuration.
Workbench and Terminal expose replay controls but do not yet persist a replay
cursor across a workspace reload. Studio crosshair and visible-range sync use
source timestamps; replay position is still panel-local and is not a group
synchronization capability.

Source-based indicators retain their existing calculation results and are
projected into the selected display domain. When a source timestamp maps to
multiple synthetic elements, the output is placed by source-range mapping;
the same source output is not recalculated from synthetic prices. Original
drawing anchors remain stored in the Chart drawing document. An anchor that
cannot be projected in the current viewport/domain is preserved and can become
visible again after switching domains or changing the viewport.

The experimental rendering and overlay boundary does not change `SeriesType`
or Workspace v1. Derived financial prices are display values only and are not
fed into trading, paper execution, screening, alerts, or backtesting. Range
Bars constructed from OHLC candles remain a deterministic path approximation,
not exact tick-derived bars. For replay, only the available source prefix may
contribute to financial elements, indicators, readouts, and scaling; drawings
with future anchors are preserved but withheld from the replay view.

Original timestamps remain attached only as source metadata. Synthetic
positions use element ordinals; Equivolume uses cumulative variable-width
positions. Corrections replay the affected source suffix from an algorithm
checkpoint, while visual-only settings reuse the existing calculation.
