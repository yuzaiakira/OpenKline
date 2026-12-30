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
Workbench and Playground expose all six display styles. Canvas2D provides
their visible geometry and hit testing. Shared WebGL2 geometry covers Step
Line, Line with Markers, High-Low, High-Low-Close, and Price Columns;
Equivolume uses the explicit Canvas2D path.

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
  matching source range. Its custom Canvas2D surface does not claim native
  WebGL2 support.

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
`SyntheticFinancialChart` supplies first-party Canvas2D geometry and generic
crosshair, source tooltip, hit test, pan, zoom, fit, resize, theme, drawing, and
indicator interactions. The Workbench and Playground use this surface. It is
not native WebGL2 and does not change `SeriesType` or Workspace v1. Replay
state, ambiguous drawing anchors, and complete style restoration across the
other application shells remain partial. Derived display prices must not
become implicit indicator or execution inputs.

## Remaining synthetic-price adoption gaps

The experimental layer now implements source ranges, incremental mutations,
checkpoint reconstruction, synthetic and variable-width coordinates, and
Canvas2D interactions. The following product contracts remain open:

1. Widget, Studio, and Terminal do not use the synthetic renderer or shared
   style-selection experience. Workbench and the documentation Playground are
   the implemented application boundaries.
2. Drawing source anchors can be retained while temporarily unrepresentable,
   but complete remapping through corrections and style switches still needs
   an application-level identity contract.
3. Indicators in these examples calculate from original candles and overlay
   by source time. Duplicate timestamps and many-to-one output policies need
   an explicit adopted contract before broader application integration.
4. The engine can reconstruct replay prefixes causally, but the synthetic
   chart examples do not yet bind a replay controller to prefix updates.
5. Experimental chart settings use opt-in application state. Workspace v1 and
   the protected root TypeScript unions remain unchanged; persistent support
   needs an owner-reviewed versioned extension and migration policy.
6. Synthetic financial geometry uses Canvas2D. Native WebGL2 geometry and
   hardware-backed visual parity are not implemented for those styles.
7. Trading and research APIs continue to receive raw source candles. The
   synthetic renderer does not provide execution, alert, screening, or
   backtesting values.

Original timestamps remain attached only as source metadata. Synthetic
positions use element ordinals; Equivolume uses cumulative variable-width
positions. Corrections replay the affected source suffix from an algorithm
checkpoint, while visual-only settings reuse the existing calculation.
