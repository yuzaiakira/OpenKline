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
Workbench exposes Step Line and High-Low; the Playground catalog additionally
exposes Line with Markers, High-Low-Close, Price Columns, and Equivolume.

- **Step Line** uses close points at original timestamps. The prior close is
  held horizontally until the next point. Autoscaling, crosshair lookup, gaps,
  and LOD continue to use source points.
- **Line with Markers** adds display-only point markers to the normal line.
- **High-Low** draws the source candle's high-to-low stem and omits open/close
  ticks. **High-Low-Close** adds a right-side close tick. Both keep raw OHLCV
  for crosshair and tooltip reads and use source high/low for autoscaling.
- **Price Columns** paints a filled high-to-low column with source direction
  coloring while retaining time alignment.
- **Equivolume preview** scales width proportionally to source volume relative
  to the visible range's mean defined volume. Missing and zero volume produce
  no column. Horizontal position still follows time and its width scale is
  view-dependent, so it is a relative-volume preview rather than a fully
  volume-reflowed Equivolume axis. Variable-width hit testing and non-uniform
  navigation remain unimplemented.

LOD remains display-only and preserves each pixel column's close and high/low
envelope. Renderer modes stay outside public `SeriesStyle` values and clear
when a normal style is applied. These modes are not Core Workspace series
types. Workbench persists its view only in its own local example settings;
Playground stores experimental selections in its separate version-2 local
configuration. Standard Workspace documents do not yet serialize these styles.

## Experimental price-derived calculation layer

`openkline/experimental/financial-transformations` provides deterministic
calculation and explicit source mappings for Renko, Kagi, Line Break, Point
and Figure, and Range Bars. It is not a second renderer. Results use stable
ordinals and original source times; they do not mutate candles or invent
timestamps. Append, replacement, insertion, settings changes, and historical
correction currently rebuild from source history exactly. Output caps throw
instead of silently truncating. See
[Financial transformation rules](./financial-transformations.md).

These derived elements are not connected to the shared time/price coordinate
system, crosshair, drawing anchors, replay UI, Workspace schema, or chart
renderer. They remain experimental calculation outputs and must not become
implicit indicator or execution inputs.

## Future synthetic-price architecture

Renko, Kagi, Point and Figure, Range Bars and Line Break require a derived-bar
layer. A renderer-only transformation of regular candles would break their
event sequence and replay semantics. A future design must keep immutable raw
source candles and versioned derived bars with explicit source ranges:

1. A derived bar identifies its source start/end and the source revision used
   to build it. One source candle may close zero, one or several derived bars.
2. A correction invalidates the earliest affected source mapping and rebuilds
   all later stateful bars deterministically. Equal-time replacement has the
   same correction behavior; out-of-order insertion is ordered before rebuild.
3. Replay reveals only derived bars causally completed by the visible source
   candle. A bar created by later source data cannot appear in an earlier
   replay frame.
4. Time scale policy must say whether derived bars use completion time,
   source-range midpoint, or ordinal spacing. Price scale uses derived prices
   while raw OHLC remains available for source inspection.
5. Drawing anchors retain a source timestamp plus an explicit derived-bar
   affinity so rebuilds can remap them without guessing an array index.
6. Crosshair identifies the derived bar and its complete source range, and
   exposes the corresponding raw source candle separately.
7. Indicator configuration must declare whether calculation uses raw candles,
   derived bars, or both. The existing indicator engine remains unchanged;
   derived inputs use an explicit adapter and timestamp identity policy.
8. Datafeed contracts continue to deliver raw candles. Derived bars are a
   deterministic local projection unless a future versioned provider contract
   is explicitly added.
9. Workspace data stores the transform configuration and source references,
   not a trusted opaque cache of derived values. Restore validates the version
   and deterministically rebuilds the projection.
10. Renderer LOD operates on derived bars after causal derivation and cannot
    merge away reversal, box, or pattern boundaries.
