# Experimental financial transformations

This document describes the unpublished calculation layer at
`openkline/experimental/financial-transformations`. It transforms a validated
copy of chronological raw OHLCV candles into financial elements with explicit
source mappings. It does not update chart geometry, market timestamps, replay,
indicators, drawings, backtests, or execution inputs.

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

Updates currently rebuild the complete derived sequence. This is exact for
historical correction and replay prefixes, but does not yet provide
checkpointed incremental speed. Large historical corrections can therefore be
expensive. The chart applications do not currently present these derived
elements as a time-axis series.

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
transitions. One leg may map to many source candles.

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

## Integration boundary

The existing Chart time scale expects unique chronological timestamps. A
single source candle can emit multiple derived elements, so those elements
cannot be inserted as fake millisecond timestamps. A future derived-series
integration needs a display-index coordinate domain, a source-range-aware
crosshair, completion-causal replay, hit testing, drawing-anchor affinity,
derived-indicator opt-in, history-load rebuild rules, and Workspace migration
design. Until then, raw source candles remain authoritative in every existing
chart, indicator, research, replay, and trading path.
