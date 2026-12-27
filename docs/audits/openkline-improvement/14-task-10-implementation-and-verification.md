# Task 10 — Implementation and Verification

Date: 2026-12-27
Branch: `staging`
Starting commit: `d20fa55f22023f626bd829d259cd0da10babe909`

Task 10 was implemented on the existing staging branch. The Task 09.3
development gate was satisfied before feature work. The protected public API
baseline and workspace version remain unchanged. No package was published and
no release was created.

## 1. Task 09.3 development gate

Two consecutive isolated verification sequences passed on the supported
Chromium, Firefox and Mobile Chrome environments, including React browser and
Next production integration. The exact React alert-form plus paper-trading
rerender scenario was independently rerun and passed. The previous intermittent
Vanilla initialization, Next loading shell, Worker execution and loopback
navigation failures did not recur in those two sequences. Their historical
root cause remains unconfirmed.

A later host Chromium full-suite rerun did produce one `ERR_NETWORK_CHANGED`
while navigating to `127.0.0.1:4173`, before the Workbench page loaded. The
same full Core Chromium suite passed in the pinned Playwright container with
109 passes and four expected skips. Inspection also found that the host test
server could stay alive while waiting for HTTP keep-alive connections after
Playwright exited. `scripts/serve-example.mjs` now closes those connections on
SIGTERM and SIGINT. This confirmed harness lifecycle defect does not establish
the cause of Chromium's network-change error.

The host run did not record an application exception or failed asset response
because navigation failed before page startup. Isolated full-browser runs
showed no 404s or JavaScript initialization errors. The two clean gate
sequences, production React checks, and exact alert/paper-trading test passed
without retries, weakened assertions, or added skips.

### Browser compatibility failures and limits

The separate compatibility matrix remains classified as follows:

| Suite | Result | Evidence and classification |
| --- | --- | --- |
| Core compatibility: Firefox, WebKit, Mobile Chrome, Mobile Safari emulation | 30 failed, 1 skipped | 11 Firefox cases could not create WebGL2 contexts; two Mobile Chrome cases failed, one Workbench mobile workflow was fixed and passed when focused, while a synchronization pending-destroy case remains; 17 WPE WebKit Mobile Safari-emulation cases expose existing Workbench drawing, sidebar, viewport and RTL assumptions. Desktop WebKit ran without failures. |
| React compatibility | 433 passed, 1 skipped, 1 failed | The remaining failure is the Studio Mobile Safari-emulation volume-profile checkbox workflow. Focused reruns reproduced it. |
| Real Mobile Safari, physical Android/iOS, screen reader | Not available | Desktop WebKit and Playwright's Mobile Safari emulation do not establish physical-device or screen-reader behavior. |

The exact historical React alert and paper-trading rerender case passed in
standalone Chromium and in both full gate sequences. Worker-backed KlineScript
passed in the final Core Chromium suite. Earlier trace records included a
Worker resource with status `-1` but no failure detail; it did not correspond to
a failed execution assertion.

## 2. Indicator architecture review and inventory

The starting registry contained 17 built-ins: SMA, EMA, RSI, MACD, Bollinger
Bands, ATR, Stochastic, VWAP, Anchored VWAP, ROC, CCI, Williams %R, OBV, MFI,
ADX, Donchian Channels and Keltner Channels. Reusable moving-average, Wilder,
true-range, rolling-extrema and alignment primitives remain in the existing
indicator engine. `IndicatorInstance`, correction checkpoints, chart output
series, panes, crosshair values, serialization, KlineScript and Widget continue
to use the established contracts.

Twelve missing definitions were added through the existing registry, bringing
the catalog to 29:

| Group | Indicators and defaults/formulas |
| --- | --- |
| Trend and averages | WMA(20), newest sample weighted most; RMA(14), SMA seed then Wilder recurrence; DEMA(20) and TEMA(20), cascaded SMA-seeded EMAs; HMA(20), WMA half/full difference smoothed with `floor(sqrt(period))`; Supertrend(10, 3), arithmetic-seeded ATR with Wilder recurrence; Aroon(25), current plus the preceding period and newest-tie extrema. |
| Momentum | Stochastic RSI(14, 14, 3, 3), Wilder RSI then rolling stochastic and SMA K/D; CMO(14), rolling gain/loss sums; TRIX(15), one-period rate of change of triple SMA-seeded EMA. |
| Volume and volatility | CMF(20), rolling money-flow volume divided by rolling volume; Bollinger Band Width(20, 2), population standard deviation divided by absolute SMA and expressed as percent. |

Every definition has a stable uppercase canonical ID, metadata/category,
parameter bounds/defaults, deterministic outputs, explicit overlay/pane
behavior, aligned warm-up nulls, and finite-output guards. Empty inputs produce
empty arrays. Missing volume never becomes an invented value: CMF is null for
a window with missing volume or zero total volume. A flat CMF candle adds zero
flow. Stochastic RSI maps a flat RSI window to 50, CMO maps a zero gain/loss
denominator to zero, and Band Width is null when its middle band is zero.
Invalid parameters fail validation; non-finite intermediate outputs become
null.

New indicators use the existing full, append, latest-replacement, correction,
parameter-update and disposal paths. Recursive corrections propagate through
the full affected suffix; they are not truncated to a guessed lookback.
Equal-timestamp input replaces the existing candle, and supported out-of-order
input follows ordered insertion/correction. Independent instances keep their
own state and public snapshots remain immutable. Independent reference tests
cover formulas, warm-up, validation, missing data, constants, zero
denominators, full/incremental parity, corrections, ordering, snapshots and
disposal.

## 3. UI, rendering and chart-style work

Chart Workbench now presents a searchable metadata-driven indicator catalog,
categories/descriptions, validated settings, overlay or new-pane placement,
per-output color settings, independent instances, live output values, and
show/hide/remove actions in the Object Tree. Workspace save/restore retains
instance IDs, parameters, panes, visibility and output styles. Studio and
Widget workflows consume the existing metadata and instance model; indicator
series continue to use normal crosshair, pane and lifecycle paths.

Chart pane allocation now reserves a useful primary price region before
compressing secondary preferred heights. Secondary configured minimums are
preserved while they fit; on short viewports the main pane remains in the upper
32 percent. A dedicated crowded six-pane case exercises the minimum and bounds
behavior. Workbench axis density is eight ticks so the main price scale stays
legible alongside multiple panes.

`RendererScene.seriesBreaks` carries null-run boundaries internally. Canvas2D
and WebGL2 split indicator lines and bands at those boundaries and use the same
coordinates, clipping and source timestamps. Candle LOD preserves the breaks.
Canvas2D remains the default; WebGL2 context loss and automatic fallback remain
covered.

Step Line and High-Low Range are deterministic Workbench previews only. They
are not public `SeriesType` values and are not serialized. `chart-types.md`
contains the proposed additive contract. Renko, Kagi, Point and Figure, Range
Bars and Line Break remain architecture-only designs with explicit source
mapping, correction, replay, scale, drawing, crosshair, indicator and
workspace considerations.

Screenshots were captured and visually inspected for the indicator settings
dialog, multi-output and multi-pane Workbench, Object Tree, dark/light themes,
RTL, desktop/mobile layouts, Step Line and High-Low Range previews, and a
Canvas2D/WebGL2 comparison. Evidence is outside the repository at
`/tmp/openkline-task10-visual/`.

## 4. Performance comparison

The new catalog benchmark measures direct calculation workloads separately
from browser rendering. Values below are p50/p95 milliseconds on the same
Node v24.22.1 host for each row; expanded workloads are not compared as a
regression against the smaller 17-indicator workload.

| Candles and workload | Existing 17 | New 12 | Combined 29 |
| --- | ---: | ---: | ---: |
| 10k initial calculation | 65.2 / 105.5 | 35.5 / 38.0 | 87.2 / 93.5 |
| 100k initial calculation | 532.3 / 579.2 | 326.9 / 348.1 | 989.7 / 1,006.0 |
| 100k chronological append | 37.6 p95 | 15.2 p95 | 50.8 p95 |
| 100k latest replacement | 302.7 p95 | 177.4 p95 | 103.4 p95 |
| 100k historical correction | 384.8 p95 | 248.4 p95 | 586.9 p95 |

The 100k replacement and correction samples were low-count and variable; they
are reported as observations, not stable service-level guarantees. A confirmed
quadratic correction prefix in recursive/state-only definitions was removed by
declaring no trailing input requirement, leaving exact suffix propagation.

At one million candles, the new 12-indicator workload completed in 4.598 s.
The existing 17 and combined 29 one-million workloads reached the Node process
heap limit near 4 GB before completion. The new-12 post-disposal heap sample
was about 169.4 MB including the retained input baseline. The million-candle
all-29 objective is therefore unachieved.

The original browser integration workload of all 17 built-ins over 100k
candles and four panes measured 893 ms on Canvas2D and 818.7 ms on the
software-WebGL2 hybrid, meeting its 1,000 ms objective in that workload. These
figures are kept separate from direct calculator timings. Existing Task 09.3
Canvas2D correction, append and drawing-heavy p95 goals remain open; the owner
authorized tracking them, not marking them achieved.

The longer Task 09.3 Studio observation completed 40 equivalent-state cycles.
After-New heap rose from 12.098 MB at cycle 1 to 13.486 MB at cycle 40 (about
0.0282 MB/cycle); idle-only slope was approximately -0.0002 MB/cycle and
teardown dropped 14.299 MB to 1.073 MB. A small residual replacement-empty
slope of about 0.0761 MB/cycle remains. No new retaining dominator was
confirmed, but these samples do not establish a zero leak.

## 5. Public API and workspace compatibility

`npm run api:check` passed against protected baseline
`3cbdcef7da8c7682e1e88167831d3f58d634b8d0`: zero removed exports, zero changed
declarations and zero additive root exports. No built-in indicator was
re-exported, `SeriesType` was not widened, and workspace version 1 was not
changed. Core retains zero runtime dependencies and no React/Next runtime
dependency. Package portability and ESM consumer smoke passed.

## 6. Verification results

| Gate | Result |
| --- | --- |
| `npm run typecheck` | Pass after the final pane-layout and test changes. |
| `npm test` | 523 passed, 0 failed. Includes the 12 independent indicator references and crowded-pane layout regression. |
| `npm run api:check` | Pass; protected baseline unchanged. |
| `npm run studio:check` | Pass; Core remains framework-independent and has no React/Next runtime dependencies. |
| `npm run test:browser` | Isolated pinned Chromium: 109 passed, 4 expected skips. |
| `npm run test:react:browser` | 89 passed in the post-KlineScript-fix Chromium run; React production integration also passed. |
| `npm run test:react:production` | 2 passed. Next production build and integration completed. |
| `npm run test:browser:compat` | 30 failures and 1 skip across the compatibility matrix; exact categories are above. |
| `npm run test:react:compat` | 433 passed, 1 skipped, 1 Mobile Safari-emulation failure. |
| `npm run package:portability` | Pass; zero Core and React runtime dependencies. |
| `npm run package:smoke` | Pass; packed package imported by an isolated ESM consumer. No publish performed. |
| `npm run package:check` | Pass; dry-run package contents only. |
| Next.js production build | Pass as part of the production React gate. |

The focused post-pane-change Workbench flow passed on Chromium and Mobile
Chrome (2/2); the full Core Chromium run after the pane change also passed
109/4. The fuller non-Chromium compatibility matrix retains the stated
failures, so those results are not described as clean.

## 7. Remaining engineering and release blockers

- Mobile Safari emulation still has Workbench and Studio workflow failures;
  the synchronization pending-destroy case remains in Mobile Chrome.
- Firefox WebGL2 was unavailable in the compatibility container; software
  WebGL2 browser coverage and Canvas2D fallback checks passed in Chromium.
- One million candles with all 29 indicators did not complete under the
  available Node heap limit. Dense-data, chronological append, Canvas2D
  correction and drawing-heavy frame targets remain tracked work.
- Residual Studio heap growth is small but not classified as zero retention.
- Physical-device and screen-reader verification remain unavailable.
- Commercial redistribution clearance is not claimed. No release or package
  publication was authorized or performed.

## 8. Changed files

- **Architecture and audit docs:** `docs/architecture/chart-types.md`,
  `indicator-engine.md`, `public-api-stability.md`, `renderer-architecture.md`,
  `workspace-serialization.md`,
  `docs/audits/openkline-improvement/06-improvement-backlog.md`,
  `13-task-10-architecture-gap-review.md`, this report, and
  `docs/reviews/public-api-baseline-adoption-axis-visual-options.md`.
- **Indicator and rendering Core:** `src/indicators/extended.ts`,
  `advanced.ts`, `builtins.ts`, `src/chart.ts`,
  `src/core/chart-coordinates.ts`, `src/renderer/candle-lod.ts`,
  `canvas-renderer.ts`, `contract.ts`, `webgl/webgl2-renderer.ts`, and
  `webgl/webgl2-series-geometry.ts`.
- **User surfaces:** `examples/chart-workbench/app.js`, `index.html`,
  `styles.css`, and `examples/nextjs-app-router/app/multi-chart-studio-client.tsx`;
  `src/widget/controller.ts` and `helpers.ts`.
- **Reliability and benchmark tooling:** `scripts/serve-example.mjs`,
  `studio-heap-retainer-investigation.mjs`,
  `scripts/indicator-catalog-benchmark.mjs`, `package.json`, `.gitignore`,
  `examples/nextjs-app-router/tsconfig.json`,
  `playwright.react.config.ts` and `playwright.react.compat.config.ts`.
- **Regression coverage:** `tests/indicators-extended-reference.test.ts`,
  `tests/series.test.ts`, `tests/browser/chart-workbench.spec.ts`,
  `klinescript.spec.ts`, `renderer-lab.spec.ts`, `widget-professional.spec.ts`,
  `tests/react-browser/multi-chart-studio.spec.ts`, `studio.spec.ts`,
  `tests/studio-indicator-explorer.test.ts`, and
  `tests/webgl-renderer.test.ts`.

## 9. Recommendation

Keep the Task 09.3 numerical objectives tracked with their original evidence.
The next task should resolve the repeatable Mobile Safari-emulation and
Mobile Chrome synchronization failures, complete the million-candle expanded
catalog workload within a measured memory budget, and re-run the compatibility
matrix in an isolated supported environment. Do not infer release readiness
from this Task 10 implementation.
