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
`IndicatorInstance`; instances own their input store, parameters, and result.
No calculation state is shared between instances.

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

Built-ins currently use closing prices unless their formula requires OHLCV:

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
