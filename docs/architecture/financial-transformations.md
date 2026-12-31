# Experimental financial transformations

This document describes the experimental financial engine at
`openkline/experimental/financial-transformations` and its internal display
adapter. It transforms chronological raw OHLCV candles into financial
elements with explicit source mappings. The calculations remain separate from
market timestamps and trading inputs. The shared presentation adapter renders
these elements through a dedicated Canvas2D surface in Workbench, Widget,
Studio, Terminal, and the documentation Playground.

## Shared contracts

Each output has a stable zero-based `displayIndex`, an inclusive source index
range, the original start and end UTC millisecond timestamps, and a
`provisional` flag. One source candle may produce several elements. Source
candles that emit no complete element remain included in the next element's
source range. No synthetic timestamp is generated.

The default maximum is 1,000,000 output elements; callers can configure a cap
from 1 through 5,000,000. Reaching the cap throws with the transform kind and
limit. Invalid OHLC, non-ascending input, unsupported settings, numeric
overflow, and unrepresentable price steps fail before an invalid element is
published. Instance methods calculate a candidate first and then replace
source/settings/result together, so failed rebuilds leave the prior state
intact. Public results and raw-data reads are defensive snapshots.

`FinancialTransformationEngine` keeps algorithm state and checkpoints every
256 source observations. Ordinary append mutates the owned source tail and
derives only newly confirmed output plus the developing element; it does not
copy the complete source or derived arrays. Latest replacement, historical
correction, and insertion choose the preceding checkpoint and rebuild the
affected suffix. An early correction can therefore require replaying most of
the history. Candidate state is committed only after calculation succeeds.
`getResult()` and `getSourceData()` remain defensive linear snapshots; internal
consumers should use delta methods when they only need changed output.

Replay resumes from the latest checkpoint at or before the requested source
prefix and evaluates only that suffix. Checkpoints after the replay position
are discarded, so a later step can only use observations already admitted to
the replay. Rewind and seek match fresh prefix reconstruction. The Workbench
and Playground show interactive synthetic coordinates, source readouts, pan,
zoom, drawings, and source-based indicator overlays. Workbench live append,
latest replacement, and historical correction consume engine deltas and update
the display-domain suffix; full snapshots remain for explicit result reads and
settings changes. The 5 ms chart-level append target has not been separately
benchmarked and is not claimed.

## Renko

The first source close is the initial brick anchor; it does not itself create a
brick. Fixed-size Renko accepts a positive finite brick size. ATR mode defaults
to period 14, seeds with the arithmetic mean of true range, then uses Wilder
smoothing. A source candle's brick size is read from the ATR available before
that candle is observed, avoiding look-ahead. The same size is frozen for all
elements emitted by that source candle.

Close construction observes the close once per source candle. High/low mode
uses the documented deterministic OHLC path: bullish/equal candles visit
open, low, high, close; bearish candles visit open, high, low, close. This is
an OHLC approximation and is not an intrabar tape. The default reversal is two
bricks; one-brick reversal is supported. A reversal brick begins one brick
opposite the current close. Developing output is optional and appears only
after at least two source candles; it is marked provisional.

Historical correction, equal-time replacement, and insertion rebuild the
sequence from raw data. Large source gaps can emit multiple bricks. ATR values
that cannot be represented or brick sizes smaller than the price's numeric
resolution are rejected.

## Kagi

Kagi observes close by default and can use the same deterministic OHLC path.
The initial pivot is the first source close. A leg begins only when movement
from the pivot reaches the configured positive absolute or percentage
reversal. Percentage threshold is based on the absolute current extreme; a
zero extreme has no defined percentage threshold and does not create a
direction change.

An active leg is returned as provisional. When an opposite move reaches its
threshold, the previous extreme is finalized and a new leg begins at that
extreme. New highs update the prior-high shoulder; new lows update the
prior-low waist. Segment thickness is marked `yin` or `yang` from those
transitions. One leg may map to many source candles. The Canvas2D renderer
connects adjacent legs and changes line thickness at shoulder and waist
transitions.

## Line Break

Line Break uses closes only. The default lookback is three completed lines.
An up line is accepted only above the highest close in the selected recent
line window; a down line is accepted only below its lowest close. Equal closes
and closes inside the window emit no line. A reverse line must break the
opposite edge. Rolling monotonic extrema keep calculation time proportional to
input length rather than input length times the configured window.

## Point and Figure

Point and Figure defaults to a three-box reversal and uses `floor(price / box
size)` box alignment. Close-only input is the default; high/low mode uses the
documented deterministic OHLC path. An X column continues upward by increasing
its top box. It reverses into O after the configured count is crossed, with
the new column excluding the shared reversal box. O columns behave
symmetrically. A column's box count and inclusive price bounds are retained;
individual box glyphs are a renderer concern and are not expanded here.

## Range Bars

Range bars default to a developing final bar. The configured range is positive
and finite. OHLC input does not establish exact intrabar sequence, so the
engine approximates bullish/equal candles as open, low, high, close and
bearish candles as open, high, low, close. The bar closes once its active
high-to-low range reaches the configured size; remaining source movement can
create more bars. This output is not equivalent to exact tick-derived Range
Bars. It keeps original timestamps in source mappings only.

## Internal display and interaction boundary

`FinancialDisplayDomain` supports time-aligned, synthetic-index, and
variable-width elements without inventing timestamps. It keeps source ranges,
timestamps, display positions and widths, and confirmation state. Source and
display lookups use binary search. `SyntheticFinancialChart` draws Renko,
Kagi, Line Break, Point and Figure, Range Bars, and Equivolume with Canvas2D;
its reported backend is explicitly `canvas2d`. It supports crosshair/source
readouts, tooltip, hit testing, pan, zoom, fit, resize, theme updates, drawing
anchors, indicator overlays, and disposal. Native WebGL2 geometry for these
synthetic types is not implemented.

The experimental surface does not change the existing Chart time scale or
Workspace v1 schema. Studio and Terminal route source drawing anchors into the
synthetic domain and retain objects that cannot currently be represented;
Widget drawing synchronization and edit/undo parity remain incomplete.
Overlay indicators read the existing Chart-owned calculations and map raw
source-time points through the display domain. Non-overlay panes and replay
binding remain host-dependent. Synthetic display values remain presentation
data and are not inputs to fills, alerts, screening, backtests, or execution.
Settings persistence remains an opt-in application extension rather than a
Core workspace field.
