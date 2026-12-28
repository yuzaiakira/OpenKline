# Indicator Engine Architecture

The indicator engine is a framework-independent calculation layer under
`src/indicators`. It has no dependency on React, Next.js, the DOM, Canvas2D, or
chart layout.

```text
Candle[] -> IndicatorInstance -> IndicatorResult
              |                       |
        IndicatorDefinition      output series[]
              |
      IndicatorRegistry -> built-ins / custom TypeScript definitions
```

## Ownership and lifecycle

`IndicatorRegistry` owns immutable definitions by normalized ID. A definition
contains metadata, parameter validation, calculation, and an optional append
calculation. `IndicatorRegistry.create()` creates an independent
`IndicatorInstance`; instances own their calculation state, parameters, and
result. When several instances receive the same caller array, `CandleStore`
validates and owns one immutable candle/timestamp snapshot for that unchanged
source revision. Each store holds a read-only reference. A store mutation
copies its data before changing it, and every later adoption revalidates the
caller array so caller mutation cannot alter an existing instance. Different
source arrays and independently mutated instances remain isolated. Chart-owned
input views use a separate revision-checked timestamp index and are only used
by the chart's managed indicator path.

The public `CandleStore.getRangeByTimeView()` and `getTimesView()` names are
kept for declaration compatibility, but return defensive runtime snapshots.
The renderer and chart model use module-local internal adapters for borrowed
zero-copy ranges and timestamp arrays. Public `adoptData()` also protects the
store from later caller edits; only the chart-owned internal transfer path
avoids that defensive copy. Custom indicator callbacks receive cloned candle,
parameter, and result inputs, so a custom calculator cannot mutate another
instance's shared validated snapshot through a borrowed reference.

`setInput()` validates and replaces the full ordered candle input.
`update(candle)` replaces or inserts a timestamp. Append-only updates use a
definition's optional incremental path, including opaque state and a bounded
trailing input window where appropriate. Trusted built-in definitions that
provide an incremental calculator can also use an internal correction path:
it preserves outputs before the earliest affected time and recalculates every
subsequent candle. A single per-instance checkpoint can accelerate a later
correction at or after that index. Recursive state is allowed to propagate to
the end; it is never truncated to a guessed window. If a definition is custom,
lacks the required state path, or fails incremental validation, the engine
uses deterministic full recalculation. `dispose()` clears the input/result and
makes later operations fail predictably.

The chart-side series stores use the same distinction: strictly newer points
are appended, while equal timestamps and historical timestamps use the ordered
correction path. This keeps realtime updates cheap without weakening correction
semantics. The measurable browser evidence and the remaining full-recalculation
cost are recorded in the Phase 2.9 performance report.

## Result model

Every output is aligned to the input timestamps and uses `{ time, value }`,
where `value` is a number or explicit `null`. Warm-up periods therefore do not
silently shorten or shift a series. Multi-output indicators return multiple
named output series with a rendering kind (`line`, `histogram`, or `band`). Band
outputs can declare `bandRole: "upper" | "lower"`; Chart maps matching
boundaries to a clipped filled region while preserving the normal line outputs.

The registry now contains 29 built-ins. Built-ins use closing prices unless
their formula requires OHLCV:

- `SMA(period)` and `EMA(period)`;
- `RSI(period)` using Wilder smoothing;
- `MACD(fastPeriod, slowPeriod, signalPeriod)`;
- `BOLLINGER_BANDS(period, standardDeviations)`;
- `ATR(period)` using true range and Wilder smoothing;
- `STOCHASTIC(kPeriod, dPeriod)`;
- `VWAP(session)`.
- `ROC(period)`, `CCI(period, constant)`, and `WILLIAMS_R(period)`;
- `OBV`, `MFI(period)`, and `ADX(period)` with `adx`, `plusDi`, and `minusDi`
  outputs;
- `DONCHIAN_CHANNELS(period)` and `KELTNER_CHANNELS(period, multiplier)` as
  overlay band definitions.
- `WMA(period)`, `RMA(period)`, `DEMA(period)`, `TEMA(period)`, and
  `HMA(period)` as close-based overlay averages;
- `SUPERTREND(period, multiplier)` as an ATR-based overlay, and
  `AROON(period)` with Up and Down outputs;
- `STOCH_RSI(rsiPeriod, stochPeriod, kSmoothing, dPeriod)`, `CMO(period)`,
  and `TRIX(period)` as separate-pane momentum outputs;
- `CMF(period)` as a separate-pane volume ratio and
  `BOLLINGER_BAND_WIDTH(period, standardDeviations)` as a separate-pane
  volatility percentage.

## Extended formula and missing-data conventions

The extended definitions have these explicit defaults and variants:

| ID | Defaults | Formula and seed | First valid point |
| --- | --- | --- | --- |
| `WMA` | period 20 | Close weighted 1 through period, newest weight = period | period − 1 |
| `RMA` | period 14 | SMA seed over the first period closes, then Wilder recurrence `(prior × (period − 1) + close) / period` | period − 1 |
| `DEMA` | period 20 | `2 × EMA1 − EMA2`; each EMA is SMA-seeded from the first period valid values of its input | `2 × period − 2` |
| `TEMA` | period 20 | `3 × EMA1 − 3 × EMA2 + EMA3`; each EMA is SMA-seeded | `3 × period − 3` |
| `HMA` | period 20 | WMA of `2 × WMA(close, floor(period/2)) − WMA(close, period)`, final length `floor(sqrt(period))` | `period + floor(sqrt(period)) − 2` |
| `SUPERTREND` | period 10, multiplier 3 | True range includes first-bar high−low; ATR uses an arithmetic-mean seed and Wilder smoothing. Initial direction is close versus the first ATR-ready midpoint; final bands use the current basic band and prior final band/close. | period − 1 |
| `AROON` | period 25 | Current candle plus the prior period candles; `100 × (period − age) / period`; equal extrema choose the newest candle | period |
| `STOCH_RSI` | RSI 14, stochastic 14, K 3, D 3 | Wilder RSI, then `(RSI − rolling min) / (rolling max − rolling min) × 100`, followed by simple moving average K and D | K: `rsiPeriod + stochPeriod + kSmoothing − 2`; D adds `dPeriod − 1` |
| `CMO` | period 14 | `100 × (sum gains − sum losses) / (sum gains + sum losses)` over period close changes | period |
| `TRIX` | period 15 | One-period percentage change of the triple EMA; each EMA uses an SMA seed | `3 × period − 2` |
| `CMF` | period 20 | Period sum of money-flow volume divided by period volume; multiplier is `((close−low)−(high−close))/(high−low)` | period − 1 |
| `BOLLINGER_BAND_WIDTH` | period 20, standard deviations 2 | `100 × (2 × standardDeviations × populationStdDev) / abs(SMA)` | period − 1 |

All outputs stay aligned to candle timestamps. Empty input returns empty output
arrays; insufficient history is represented by `null`. Stochastic RSI maps a
flat RSI window to 50, CMO maps a zero gain-plus-loss denominator to 0, and a
flat CMF candle contributes zero flow. CMF returns `null` if any volume in its
window is missing or the window's total volume is zero. Band width returns
`null` when the middle band is zero. Other missing volume does not affect the
close-only calculations. Non-finite intermediate results are converted to
`null`; candle validation continues to reject non-finite source prices.

Parameter bounds are part of metadata and validation: integer periods are
1–100,000, and non-negative multipliers/standard-deviation inputs are finite
and at most 1,000,000. Updating parameters recalculates and re-seeds the
instance. Append and latest replacement use instance-local state; historical
corrections recalculate the exact affected suffix, including recursive
propagation. Equal timestamps replace the existing observation and out-of-
order timestamps follow the engine's ordered insertion/correction path. No
published result snapshot is mutated. HMA preserves nulls from invalid fast,
slow, or derived WMA windows; it does not fill them with artificial zeroes.
Initial WMA/HMA and the full Aroon, CMO, CMF, Band Width, and Stochastic RSI
passes use rolling or monotonic state rather than rescanning each complete
window. Some append paths still scan the configured trailing window, so their
per-append cost can be proportional to period. Large-window tests cover 1,000
and 10,000 periods; the maximum metadata bound is not a throughput guarantee.

Finite-window built-ins that already have an exact append calculation now
enable the same calculation for historical suffix replay with a stateless
initializer. This preserves the unaffected prefix and avoids rebuilding a
million-point output for a one-candle correction. Recursive indicators keep
their existing state and propagate corrections through the complete suffix.
Independent reference tests compare both paths with full recalculation.

## Million-candle memory profile

Task 11 profiles used Node 24 with `--max-old-space-size=4096` and retained all
instances and outputs until after the forced-GC sample. The pre-sharing Task 10
baseline did not complete its million-candle 17- and 29-indicator workloads
under that heap budget. The Task 11 all-29 workload now completes: 42 million
output points, 9.619 s initialization, 3,616,870,704 bytes of retained heap
(3.617 GB decimal) after forced collection, 3.895 GB RSS at that sample, and
4.140 GB peak process RSS. Disposal returns retained heap to about 169 MB
while the caller's source array remains alive; V8 keeps committed RSS pages.

In separate matched 1-million-candle profiles, the 17-indicator workload
retained about 2.548 GB and the 12-indicator workload about 1.407 GB. Their
sum is about 3.955 GB; the all-29 shared-input profile retains about 338 MB
less because immutable validated candle and timestamp representations are
shared while output streams and instance calculation state stay independent.
This sum is an attribution comparison across the two isolated workloads, not
a single observed peak. Output point objects are the largest remaining
measured category. Task 12 repeated the initial all-29 calculation with about
3.617 GB retained heap. Before Task 12.1, a separate matched run kept all 29 instances
alive during a latest-candle replacement. It completed SMA, EMA, and RSI, but
the Node process hit its `--max-old-space-size=4096` memory ceiling during the
MACD replacement before writing a per-instance completion record. The last
diagnostic sample, after MACD incremental calculation, was 3.683 GB heap and
4.166 GB RSS. MACD alone completed replacement at
one million candles (about 42 ms, 577 MB retained before and 624 MB after);
that isolated result does not establish combined headroom.

Task 12.1 implemented private segmented output storage and lazy public
`IndicatorResult` materialization, described below. The earlier object-based
Task 12 measurement remains the matched baseline. Current all-29 mutation
profiles keep every instance alive; public snapshots are materialized one at
a time, and chart-side projections remain a separate browser workload. Exact
scripts are `scripts/indicator-catalog-memory-profile.mjs`,
`scripts/indicator-catalog-mutation-memory-profile.mjs`, and
`scripts/indicator-catalog-mutation-memory-matrix.mjs`.


VWAP requires an explicit `session` value: `none` for a continuous cumulative
calculation or `utc-day` for UTC calendar-day resets. The engine never infers a
trading session from a timestamp or exchange.

## Architectural decisions

1. Definitions are stateless and instances are stateful. This prevents one
   chart or consumer from changing another instance's calculation.
2. Full recalculation is the correction-safe default. Incremental calculation
   is opt-in per definition and only used for a strictly newer timestamp.
3. Warm-up values are aligned `null`s, not omitted points. Consumers can map
   outputs to chart series without timestamp reconstruction.
4. Parameter validation belongs to each definition, while lifecycle and input
   validation belong to the shared engine.
5. KlineScript can later call registered definitions through the same typed
   `IndicatorDefinition` contract; no dynamic code execution is used.

Append-only and correction checkpoint state is never shared between instances.
The public `getResult()` remains defensive. Internally, a trusted built-in
result can be adopted without a second deep clone because its calculator owns
the result and the public API still clones on read. Custom results retain the
defensive internal copy path. Chart-side synchronous renderer projection does
not mutate indicator results.

Stochastic %K, Williams %R, and Donchian Channels share exact rolling high/low
extrema calculated with monotonic index queues. Warm-up boundaries and numeric
formulas remain unchanged. Deterministic reference tests compare these outputs
against direct window calculations for short and oversized periods.

Task 09.1 measured all 17 built-ins on 100k candles/four panes at 750.7 ms in
Canvas2D and 1,176.3 ms in the software-WebGL2 hybrid. The Canvas2D run met the
1,000 ms objective; software WebGL2 did not. Historical correction p50/p95 was
62.8/88.6 ms in Canvas2D and 40.3/64.5 ms in software WebGL2 for the measured
single-correction workload. These are synchronous operation times. The
separate all-indicator next-rAF values are scheduling/frame-boundary evidence,
not completed paint or GPU timing. See the Task 09.1 hardening report for
matched baseline details and remaining targets.

Pane assignment and rendering are intentionally not part of this layer. The
multi-pane chart consumes `IndicatorResult.outputs` and owns pane layout without
duplicating formula or input alignment logic.

Primary definitions also expose a stable metadata category (`trend`,
`momentum`, `volatility`, `volume`, or `oscillator`) for Studio explorers and
future plugin UIs. Category metadata is descriptive; it does not alter
calculation, scale, or lifecycle behavior. A custom definition can use
`category: "custom"` and the same output/band contracts.

## Compact built-in result ownership

Trusted built-in instances store output points in private 16,384-point
segments. Each segment uses Float64 timestamps and values plus a validity
bitmap for explicit `null` values. Output arrays aligned to the same validated
candle revision share a WeakMap-owned timestamp column. Append and latest
replacement update the final segment; corrections truncate and replay the
exact affected suffix. Segments are released with the owning instance, and the
WeakMap does not keep input revisions alive.

The internal view preserves indexed access, `length`, iteration, `map`, and
`slice` behavior for existing engine consumers. Public `getResult()` still
materializes a defensive object snapshot on demand. Custom, plugin, and
KlineScript definitions retain their existing object-based result contract
and defensive ownership path. No typed-array representation is exported.

For chart projection, the renderer-side model reads built-in time/value pairs
directly from the compact view, creating only its own displayed series points;
it does not create an intermediate `IndicatorPoint` object per calculation
point. Crosshair lookup and scale extrema continue to use exact values, while
display LOD remains separate from indicator calculation.

On Node v24.22.1, the matched 1,000,000-candle, 29-instance workload retained
42,000,000 output points. Before compaction, the Task 12 run retained 3.617 GB
of JavaScript heap and reached 4.140 GB peak RSS. In the captured Task 12.1
99-case matrix, the initial all-29 sample retained 338.4 MB heap and 356.3 MB
external memory. Its 354.8 MB `arrayBuffers` reading is already included in
external memory. The matrix's maximum peak RSS was 2.521 GB during combined
parameter replacement; the maximum observed heap sample was 593.6 MB while one
public snapshot was alive. Public snapshots are materialized one instance at a
time, so this does not establish that retaining 29 full snapshots is cheap.
Browser projection and renderer measurements remain separate.
