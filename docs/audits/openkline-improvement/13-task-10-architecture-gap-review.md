# Task 10 architecture gap review

Status: reviewed on `staging` after the Task 09.3 development gate. This is a
code-path inventory before feature changes; it is not a commercial clearance or
release assessment.

## Indicator engine

The registry contains 17 built-ins: SMA, EMA, RSI, MACD, Bollinger Bands, ATR,
Stochastic, VWAP, Anchored VWAP, ROC, CCI, Williams %R, OBV, MFI, ADX, Donchian
Channels, and Keltner Channels. WMA, RMA, DEMA, TEMA, HMA, Supertrend, Aroon,
Stochastic RSI, CMO, TRIX, CMF, and Bollinger Band Width are absent.

The reusable primitives are in `src/indicators/math.ts`: close extraction,
SMA/EMA/Wilder smoothing, true range, rolling OHLC extrema, and timestamp
alignment. `ManagedIndicator` owns instance state and validates outputs. Its
trusted built-in path supports chronological append, latest replacement,
historical suffix recomputation from correction checkpoints, parameter
recalculation, and disposal. Custom TypeScript definitions and KlineScript
continue to use the same registry/result route.

The engine already aligns values by candle time and represents warm-up as null.
However, several original definitions omit categories, defaults, or explicit
overlay metadata. The Workbench also has a separately maintained indicator
list. Parameter validation currently belongs to each definition, so new
definitions must expose usable defaults and bound values in metadata as well as
their validators.

Chart indicator management creates one managed instance and one series per
output. Indicators can be placed in the main pane or a new/existing pane,
serialize with instance ID, definition ID, parameters, pane, visibility, and
output styles, and feed the same crosshair and object-tree series model.
Several UI surfaces use metadata, but Workbench's catalog is hand-maintained
and Studio's settings controls only cover period, constant, and multiplier.
Widget's metadata-driven parameter control is the most reusable current form.
Live multi-output values are not consistently surfaced as a compact legend.

The chart filters null output values when projecting indicator results into
point series. This preserves autoscale and crosshair semantics but erases a
mid-series discontinuity, allowing Canvas2D and WebGL2 line geometry to join
points across missing values. The renderer scene currently has shared scales,
pane clips and time transforms, but no indicator-gap metadata. Indicator bands
are mapped by timestamp and output role; visibility is accounted for in normal
series snapshots.

Canvas2D is the default backend. The WebGL2 hybrid uses the same scene,
coordinates and pane clip rectangles and falls back to full Canvas2D. Both
renderers support all current nine series types and line, histogram and paired
band indicator outputs. Indicators remain ordinary series, so existing
crosshair, workspace and lifecycle paths apply.

## Chart styles

The protected public `SeriesType` union currently contains candlestick, hollow
candlestick, OHLC, Heikin-Ashi, line, area, baseline, volume and histogram.
The shared model/store, scale, crosshair and renderer contracts assume those
time-aligned input shapes. There is no step interpolation mode and no
high-low-range series type.

Step Line can be expressed as a line path whose intermediate vertices retain
the previous value until the next timestamp. High-Low Range requires OHLC
input and paints a per-timestamp high/low segment; it preserves candle time,
open, close, store contents, scales, crosshair and datafeed. Both are feasible
as private previews, but the stable public series union and workspace parser
must not be widened without an owner-reviewed additive API contract.

Renko, Kagi, Point and Figure, Range Bars and Line Break cannot be treated as
time-based render styles. They need a derived-bar engine with source ranges,
causal replay rules, correction rebuilds, explicit time/price scale semantics,
drawing anchor mapping, raw-versus-derived indicator policy and versioned
workspace/datafeed representation. Those types remain design work.

## Implementation priorities

1. Add the twelve missing definitions to the existing registry, with independent
   formula references and state-aware append/correction equivalence.
2. Carry gap boundaries through a private renderer-scene field so both
   backends split lines and bands at missing indicator values.
3. Generate UI parameter controls from metadata, use registry-derived catalog
   entries, and surface per-output current values while retaining a compact
   chart-first layout.
4. Add private deterministic Step Line and High-Low Range previews without
   changing public unions or workspace version-1 parsing.
5. Keep future synthetic-price types in architecture documentation only.
