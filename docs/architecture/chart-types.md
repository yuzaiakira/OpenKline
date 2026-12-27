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

## Proposed time-aligned chart styles (experimental preview only)

The Chart Workbench shows deterministic examples for Step Line and High-Low
Range in its settings dialog. They are previews, not selectable renderer series
types and are not serialized into workspaces.

- **Step Line** uses each input point's timestamp and value. Between source
  timestamps, the previous value is held horizontally; at the next timestamp,
  the path changes vertically. Autoscaling uses the original point values,
  crosshair lookup returns the original timestamp/value, and gaps must break
  the path. LOD may omit redundant screen-column vertices but must preserve a
  column's first/last value and every path break.
- **High-Low Range** uses one raw candle at each timestamp and paints its high
  to low range. Open and close do not affect the glyph. Autoscaling uses the
  candle high and low, crosshair reports the source OHLCV candle, and LOD must
  preserve each pixel column's high/low envelope.

The proposed additive API is `SeriesType` values `"step-line"` and
`"high-low-range"`, using `LinePoint[]` and `Candle[]` respectively. The
renderer capability declaration, public exports, workspace parser, workspace
round-trip tests and consumer declaration fixtures would all need the same
additive contract. This API has not been approved; the stable public union and
workspace version remain unchanged.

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
