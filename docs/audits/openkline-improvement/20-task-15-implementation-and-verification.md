# Task 15 — Advanced Financial Chart Engine, Rendering and Chart Types

> This first section records the historical Task 15 review. The Task 15.1 addendum at the end is the current implementation and verification record and supersedes the earlier open-gap status where evidence differs.

Status: **PARTIAL / NO-GO for broad chart-engine adoption.** Experimental time-aligned renderer modes and a deterministic calculation-only transformation layer are implemented. Synthetic chart interaction integration is not implemented. No stable Core API or Workspace schema changed.

## Baseline and compatibility

- Starting commit: `cd987f8047aa3310cb4c091183ad2c00eec03bab`; branch: existing `staging`.
- Protected main: `0c87e7e6fa851f475ee656dfd4a5f711262180f9`.
- Workspace remains v1. Core remains framework-independent with zero runtime dependencies. Canvas2D remains default; WebGL2 and fallback remain.
- `npm run api:check` passed against baseline `3cbdcef7da8c7682e1e88167831d3f58d634b8d0`: zero removed, changed or additive root exports.
- Task 12.1 compact-indicator memory and Task 13 package boundaries remain. Task 14's 32 docs routes and 35 integration examples remain; six style examples raise the gallery to 41.

## Architecture changes

`src/experimental/chart-styles.ts` provides an unpublished display-style catalog/controller on the existing Chart, source candle store, coordinate system and renderers. Private per-series mode metadata is separate from public `SeriesStyle` and removed from snapshots/serialization. Switching style removes inactive secondary projection series; disposal removes owned series and restores the original primary candle style.

`src/experimental/financial-transformations.ts` provides pure calculations for Renko, Kagi, Line Break, Point and Figure, and Range Bars. Outputs use stable ordinals and inclusive original source ranges, with no synthetic timestamps. Inputs and public results are defensive. Output caps throw. Append/replacement/insertion/correction/settings currently rebuild the full sequence; no incremental checkpoints exist.

These five derived outputs are **not** connected to Chart series, render geometry, crosshair/hit testing, visible ranges, drawings, replay, indicator inputs, Workspace, Widget, Studio or Terminal. They are not finished chart types.

## Completion matrix

`COMPLETE` below records the already-supported time-based type. `PARTIAL` is Task 15 candidate work. Not implemented means no end-to-end chart type.

| Type | Calculation / update / correction | Canvas2D | WebGL2 | Crosshair, tooltip, drawings, indicators, replay | Workspace / applications | Docs / tests |
| --- | --- | --- | --- | --- | --- | --- |
| Candlestick | COMPLETE: raw OHLCV | COMPLETE: established path plus DPR alignment | COMPLETE: established path | COMPLETE: existing time semantics | COMPLETE: existing v1 / apps | COMPLETE: prior tests plus DPR checks |
| Hollow Candlestick | COMPLETE: raw OHLCV | COMPLETE: established path plus DPR alignment | COMPLETE: established path | COMPLETE: existing semantics | COMPLETE: existing v1 / apps | COMPLETE: existing coverage |
| OHLC Bars | COMPLETE: raw OHLCV | COMPLETE: established path plus DPR alignment | COMPLETE: established path | COMPLETE: existing semantics | COMPLETE: existing v1 / apps | COMPLETE: existing coverage |
| Heikin-Ashi | COMPLETE: recursive display projection | COMPLETE: established path/LOD | COMPLETE: established path | COMPLETE: raw source semantics | COMPLETE: existing v1 / apps | COMPLETE: existing references |
| Line | COMPLETE: time/value | COMPLETE | COMPLETE | COMPLETE: existing semantics | COMPLETE: existing v1 / apps | COMPLETE: existing coverage |
| Area | COMPLETE: time/value | COMPLETE | COMPLETE | COMPLETE: existing semantics | COMPLETE: existing v1 / apps | COMPLETE: existing coverage |
| Baseline | COMPLETE: reference-price semantics | COMPLETE | COMPLETE | COMPLETE: existing semantics | COMPLETE: existing v1 / apps | COMPLETE: existing coverage |
| Volume | COMPLETE: volume semantics | COMPLETE | COMPLETE | COMPLETE: existing pane/time behavior | COMPLETE: existing v1 / apps | COMPLETE: existing coverage |
| Histogram | COMPLETE: point semantics | COMPLETE | COMPLETE | COMPLETE: existing semantics | COMPLETE: existing v1 / apps | COMPLETE: existing coverage |
| Step Line | PARTIAL: exact close points, raw unchanged | PARTIAL: Canvas2D, Workbench/docs | PARTIAL: geometry unit-tested; visual matrix absent | PARTIAL: time-aligned source lookup only | PARTIAL: Workbench/docs; no Widget/Studio/Terminal or workspace field | PARTIAL: unit/browser/docs |
| Line with Markers | PARTIAL: exact close points | PARTIAL: Canvas2D line/markers | PARTIAL: geometry unit-tested | PARTIAL: markers have no distinct hit test | PARTIAL: docs Playground only; no workspace field | PARTIAL: geometry/docs |
| High-Low | PARTIAL: raw extrema | PARTIAL: Workbench/docs | PARTIAL: geometry unit-tested | PARTIAL: original time mapping | PARTIAL: Workbench/docs; no workspace field | PARTIAL: unit/browser/docs |
| High-Low-Close | PARTIAL: raw high/low/close | PARTIAL: docs preview | PARTIAL: geometry unit-tested | PARTIAL: raw time mapping only | PARTIAL: docs only; no workspace field | PARTIAL: geometry/docs |
| Price Columns | PARTIAL: raw extrema/direction | PARTIAL: docs preview | PARTIAL: geometry unit-tested | PARTIAL: raw time mapping only | PARTIAL: docs only; no workspace field | PARTIAL: docs, limited direct tests |
| Equivolume | PARTIAL: width relative to visible mean defined volume | PARTIAL: time-aligned preview | PARTIAL: shared geometry, visual parity open | PARTIAL: time x-coordinate; variable-width hit testing absent | PARTIAL: docs preview only; not full volume-reflow behavior | PARTIAL: docs/limitations |
| Renko | PARTIAL: fixed/ATR math and source mapping; full rebuild | NOT IMPLEMENTED | NOT IMPLEMENTED | NOT IMPLEMENTED | NOT IMPLEMENTED | PARTIAL: independent/randomized tests |
| Kagi | PARTIAL: absolute/percent math and mapping; full rebuild | NOT IMPLEMENTED | NOT IMPLEMENTED | NOT IMPLEMENTED | NOT IMPLEMENTED | PARTIAL: independent/randomized tests |
| Line Break | PARTIAL: close-based rolling extrema | NOT IMPLEMENTED | NOT IMPLEMENTED | NOT IMPLEMENTED | NOT IMPLEMENTED | PARTIAL: large-window/reference/randomized tests |
| Point and Figure | PARTIAL: X/O boxes, reversal, decimal tick rounding | NOT IMPLEMENTED | NOT IMPLEMENTED | NOT IMPLEMENTED | NOT IMPLEMENTED | PARTIAL: decimal/reference/randomized tests |
| Range Bars | PARTIAL: OHLC path approximation and provisional output | NOT IMPLEMENTED | NOT IMPLEMENTED | NOT IMPLEMENTED | NOT IMPLEMENTED | PARTIAL: independent/numeric/randomized tests |

## Financial conventions

- Renko anchors at first close. ATR uses arithmetic-mean seed then Wilder smoothing, sampling only previously completed candles; size freezes per source candle. Reversal defaults to two bricks; developing output is optional.
- Kagi uses absolute or percent reversal; active leg is provisional, completed legs end at the last extreme, and shoulder/waist thickness is recorded. A zero percent-reversal pivot has no direction threshold.
- Line Break uses closes and three completed lines by default; exact monotonic index queues make rolling extrema O(n).
- Point and Figure uses floor-aligned box indices, three-box reversal, X/O columns, close or documented OHLC path, and machine-precision-based tick-ratio rounding.
- Range Bars default to a developing final bar. OHLC path is an explicit approximation: bullish/equal open-low-high-close; bearish open-high-low-close. It is not tick-exact.
- Invalid order/OHLC/settings, unrepresentable price steps and output-limit overflow are rejected. Engine state replacement is atomic. Replacement preserves timestamp identity; insertion requires a valid explicit index.

## Rendering review

Canvas2D uses physical-pixel stroke/edge alignment without rounding financial prices. Shared WebGL2 geometry produces step, marker, range-stem and column primitives. Canvas2D stays default. Chromium checked DPR 1, 1.25, 1.5, 2 and 3. Shared renderer-lab, fallback, context-loss, restore and cleanup tests passed. New modes have WebGL geometry unit tests, but no dedicated real-GPU screenshot parity matrix. Hardware rasterization, physical mobile devices and screen readers were not verified.

Deterministic Step Line, High-Low and Equivolume gallery images and Workbench settings were inspected. Evidence is outside the repository at `/home/akira/.codex/evidence/openkline-task15/`; no large artifacts are committed.

## Performance measurements

`benchmark:financial-transformations` is a single-run calculation-only measurement at 1k, 10k, 100k and 1m. It is not a matched baseline or renderer benchmark. Source and output remain alive for sampled memory; process peak RSS is a high-water mark, not an additive component. Raw JSON reports heap, external, ArrayBuffer and RSS separately.

| One-million raw candles | Initial time | Derived count | JS heap sample | Process peak RSS |
| --- | ---: | ---: | ---: | ---: |
| Renko fixed 0.75 | 157.95 ms | 113,718 | 407 MB | 599 MB |
| Renko ATR(14) | 206.84 ms | 145,659 | 473 MB | 661 MB |
| Kagi absolute 1.5 | 157.79 ms | 71,297 | 462 MB | 653 MB |
| Line Break 3 | 159.21 ms | 458,617 | 510 MB | 671 MB |
| Point and Figure 0.5 | 167.12 ms | 104,913 | 531 MB | 707 MB |
| Range Bars 1.25 | 217.60 ms | 202,878 | 461 MB | 707 MB |

At 100k, three-sample p95 (maximum of three) for replacement/append/middle correction: Renko fixed 9.50/4.71/4.34 ms; ATR Renko 10.81/12.41/13.17; Kagi 12.33/9.43/10.80; Line Break 5.26/11.65/34.46; Point and Figure 8.65/9.62/30.03; Range Bars 9.22/11.60/18.50. Every operation rebuilds exact output from the entire source.

Task 14's 1m Playground observation was 1,298.2 ms action-to-screenshot / 1,220 ms long task. Task 15 measured 1,683.1 ms / 1,617 ms in the corresponding workflow: a slower observation, not an improvement. The interval includes generation, validation/ownership, indicator/volume work, projection, scheduling and screenshot capture; it is not completed paint. Fifty 1k/10k dataset switches were p50 82.5 / p95 99 ms; 20 indicator add/remove cycles p50 216.5 / p95 233.5 ms; 30 theme changes p50 83 ms to two animation-frame boundaries. Thirty open/close cycles peaked at one chart and ended with zero canvases; sampled Chromium JS heap was 27.6 MB. This does not establish zero leaks or a stable long-run heap slope.

The requested sub-50-ms preparation/cancellation/progress goal remains open. `Chart.setData` is synchronous. Worker-side generation alone cannot remove the large synchronous store mutation; an opt-in asynchronous/chunked data contract needs owner review. Task 12.1's 99-case all-29 memory acceptance was not rerun here. Prior Task 09 numerical objectives remain open and are not claimed achieved.

## Verification

| Gate | Result |
| --- | --- |
| `npm run typecheck` | Pass after the final Range Bars precision guard and browser import fix |
| `npm test` | 567 passed, 0 failed |
| `npm run api:check` | Pass against protected baseline; no root export changes |
| `npm run studio:check` | Pass |
| `npm run package:portability` | Pass; zero Core runtime dependencies |
| `npm run package:smoke` / `npm run package:check` | Pass; 887.5 kB tarball, 5.2 MB unpacked; clean ESM consumer import passed |
| `npm run docs:verify` | Pass: typecheck + production build, 32 routes, 157 reference documents, 41 examples, 1,155 public exports |
| `npm run docs:api:check` | Pass; protected API reference unchanged at 1,155 exports |
| `npm run docs:basepaths` | Pass at `/`, `/openkline/`, `/products/charts/openkline/`; direct refresh, lazy Playground, RTL and share URL round-trip passed |
| `npm run docs:examples:check` | Pass: 41 routes, seven framework templates parsed, four Worker examples, 10 viewports, zero serious axe findings and browser errors |
| `npm run docs:performance` | Harness passed; 1m responsiveness regressed to 1,683 ms action-to-screenshot / 1,617 ms long task and remains open |
| Chromium browser suite | 123 passed, 1 failed, 6 existing skips. The Workbench compact workspace-menu assertion intermittently found no menu. The exact test passed in a focused reproduction; cause is unresolved, so this suite is not classified clean. |
| Firefox browser project | 121 passed, 9 existing skips, 0 failures |
| Mobile Chrome browser project | 112 passed, 18 existing project-scoped skips, 0 failures |
| React Chromium production browser suite | 100 passed, 0 failed |
| React production integration | Next.js build passed; Widget and portfolio tests 2 passed |
| React compatibility shards | Chromium 98 passed, Firefox 98 passed, Mobile Chrome 98 passed. WebKit launch fails before page startup because the host lacks `libicu74` and `libflite1`. Mobile Safari was not run; it uses the unavailable host WebKit runtime. |

The recorded browser skips are existing project-scoped tests, not proofs of the skipped mobile or physical-device behavior. WebKit was not verified. The aggregate React compatibility command did not emit a complete summary after the host WebKit launch failures; the supported shards above were completed separately.

The first parallel docs build attempt raced the root package build while it refreshed `dist`; Vite and TypeScript could not resolve the local package during that overlap. The sequential `npm run docs:verify` then passed using the built local package. This was a build orchestration race, not a documentation source-path alias.

One full Chromium run had the intermittent workspace-menu failure above. A focused, isolated rerun of that exact test passed once; this is evidence of intermittency, not grounds to discard the full-run failure.

## Remaining blockers

1. Synthetic transforms do not render as charts; coordinate, hit-test, crosshair, axis, drawing-anchor, replay, indicator, and Workspace integration is absent.
2. Display styles remain experimental; Widget, Studio, Terminal, persistence, full settings/favorites, and owner-reviewed package contracts are incomplete.
3. Transformation updates are full synchronous reconstructions without checkpoints.
4. The 1m Playground long task is slower than Task 14 and above target.
5. Browser compatibility needs complete Firefox/WebKit/Mobile project shards.
6. Hardware GPU, physical-device, screen-reader and licensing/provenance checks remain environment/owner controlled.

## Proposed declarations and compatibility effect

Candidate subpaths: `openkline/experimental/chart-styles` and `openkline/experimental/financial-transformations`. They are additive package subpaths, not root exports or entries in the protected API baseline. The first declares `ExperimentalChartStyleId`, `ExperimentalChartStyleDefinition`, `ExperimentalChartStyleControllerOptions`, `ExperimentalChartStyleController`, and `createExperimentalChartStyleController(chart, candles, options?)`. The second declares `TransformationSource`, `FinancialTransformationSettings`, `SourceRangeMapping`, `DerivedBar`, `KagiSegment`, `PointAndFigureColumn`, `DerivedFinancialElement`, `FinancialTransformationResult`, `GeneratedOutputLimitError`, `FinancialTransformationEngine`, `transformFinancialData`, `derivedIndicesForSource`, and `sourceRangeForDerived`.

No `SeriesType`, `CandleSeriesType`, `SeriesStyle`, or Workspace v1 union was widened. Promotion requires owner-reviewed derived-coordinate, causality, renderer, persistence and TypeScript compatibility contracts.

## Changed files

- `src/experimental/chart-styles.ts`, `src/experimental/financial-transformations.ts`, `src/internal/experimental-series-style.ts`
- `src/core/series-store.ts`, `src/renderer/canvas-renderer.ts`, `src/renderer/webgl/webgl2-series-geometry.ts`
- `examples/chart-workbench/app.js`, `data.js`, `index.html`
- `examples/documentation/examples.json`, `src/App.tsx`, `src/DemoChart.tsx`, `src/Playground.tsx`, `src/example-code.ts`
- `scripts/documentation-examples-check.mjs`, `scripts/verify-documentation.mjs`, `scripts/financial-transformation-benchmark.mjs`, `package.json`
- `tests/financial-transformations.test.ts`, `tests/series.test.ts`, `tests/webgl-renderer.test.ts`, `tests/browser/chart-workbench.spec.ts`
- `docs/architecture/chart-types.md`, `docs/architecture/financial-transformations.md`, `docs/architecture/renderer-architecture.md`
- `docs/audits/openkline-improvement/06-improvement-backlog.md` and this report

## Recommendation

- **Advanced chart engine readiness: NO-GO.** Synthetic outputs need chart coordinate and interaction integration.
- **Visual rendering readiness: PARTIAL.** Existing renderer architecture remains; experimental visual parity coverage is incomplete.
- **Task 16 development readiness: NO-GO for broad synthetic chart work** until compatibility and large-load responsiveness have a bounded closure plan.
- **Public API adoption: NO-GO pending owner review.**
- **Package publication: NO-GO.**
- **Commercial redistribution: NOT DETERMINED.** This task makes no clearance claim.

## Local review commands

```sh
npm run docs:dev
```

Open `http://127.0.0.1:4210/` for the documentation home and `http://127.0.0.1:4210/playground` for the chart Playground. To validate the generated app and its examples, run `npm run docs:verify`, `npm run docs:basepaths`, and `npm run docs:examples:check`. The Chart Workbench can be reviewed with `npm run dev` at `http://127.0.0.1:4173/examples/chart-workbench/`.

Durable visual and benchmark evidence is stored outside the repository at `/home/akira/.codex/evidence/openkline-task15/`; its manifest is `/home/akira/.codex/evidence/openkline-task15/MANIFEST.md`.

## Task 15.1 closure and verification addendum

Date: 2026-12-30. Work started on the existing `staging` branch at `6ea6da3dfbb85bd6a53b2b9833a5154129f8b1de`. No branch was created and Task 16 was not started. The final implementation remains **PARTIAL** against the full Task 15.1 request: the Workbench and documentation Playground now use a shared experimental catalog and real synthetic chart engine, while Widget, Studio, Terminal, native WebGL2 for synthetic styles, and a public Workspace contract remain open.

### Implemented changes

- `FinancialTransformationEngine` now keeps appendable source/output storage and algorithm state. Append emits a delta without copying the complete source or derived arrays. Latest replacement and correction resume from the nearest 256-source checkpoint and rebuild the mathematically affected suffix. Insertion/prepending copy source once and rebuild from the preceding checkpoint. Replay seek, step, and rewind rebuild only from a safe checkpoint at or before the requested source prefix; later checkpoints are dropped while replay is active. Public result and source snapshots remain defensive.
- Renko, Kagi, Line Break, Point and Figure, and Range Bars have a private synthetic display domain with source-index/time ranges, display positions and widths, confirmation state, binary-search mappings, and correct provisional replacement. The first-party Canvas2D chart draws each type and provides price/time axes, crosshair, source tooltip, hit testing, pan, zoom, fit, resize, theme updates, drawing anchors, source-based indicator overlays, and disposal.
- Workbench live append, latest replacement, correction, and insertion consume transformation deltas. The opt-in million-candle Playground uses a dedicated preparation Worker, transferable typed columns, cancellable 25k-row main-thread mapping chunks, progress, stale-request suppression, retry, and ownership-aware chart data adoption.
- Step Line, Line with Markers, High-Low, High-Low-Close, and Price Columns use the existing Canvas2D renderer and shared WebGL geometry. Equivolume uses cumulative variable-width coordinates based on source-volume aggregation, a stable inverse hit map, and explicit minimum-width handling for zero or missing volume.
- The documentation gallery now has 46 routes: 35 existing examples and interactive routes for all eleven Task 15 chart types. Their generated snippets use named `openkline/experimental/*` package entries and do not import repository-private modules. Calculation rules and limitations are documented in the financial transformation guide.
- The API inventory scanner now ignores brace characters in comments and quoted declarations. Comparing the unchanged Task 15 source against the corrected scanner produced the same hashes for `Chart`, `RestDatafeedOptions`, and `TradingCalendarDefinition`; the three stale duplicated hashes in the protected snapshot were corrected without changing the baseline commit.

### Task 15.1 acceptance matrix

`COMPLETE` is limited to the exact capability named in a cell. Application coverage means Workbench, Widget, Studio, Terminal, and Playground in that order. `N/A` means the capability does not apply to the requested style.

| Chart type | Calculation and mutations | Source mapping and display coordinates | Canvas2D / native WebGL2 / fallback | Crosshair, tooltip, hit test, pan and zoom | Drawings, indicators and replay | Settings and persistence | Applications, docs and tests |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Renko | **COMPLETE**: fixed and ATR bricks, reversal, gaps, tick rounding, provisional output, append, replacement, correction, insertion, settings, reset, disposal | **COMPLETE**: source ranges/times and synthetic ordinal; multiple bricks per source | **COMPLETE** Canvas2D / **NOT IMPLEMENTED** native WebGL2 / **N/A** fallback because Canvas2D is the selected backend | **COMPLETE** in the synthetic chart | **PARTIAL**: supported drawing anchors and raw-source indicator overlay; replay engine is causal but chart UI is not bound to replay | **PARTIAL**: Workbench extension and Playground local config; no Workspace v1 field | **PARTIAL**: Workbench + Playground; Widget/Studio/Terminal absent; docs route and calculation tests complete; browser interaction test covers Renko |
| Kagi | **COMPLETE**: absolute/percentage reversal, shoulder/waist thickness, provisional leg, append and checkpoint suffix reconstruction | **COMPLETE**: source ranges/times and synthetic ordinal | **COMPLETE** Canvas2D / **NOT IMPLEMENTED** native WebGL2 / **N/A** direct Canvas2D backend | **COMPLETE** in the synthetic chart | **PARTIAL**: drawing/indicator adapter exists; no chart replay binding | **PARTIAL**: opt-in app state only | **PARTIAL**: Workbench + Playground; docs route and calculation tests; no dedicated browser interaction test |
| Line Break | **COMPLETE**: configurable line count, continuation, reversal, equal-price behavior, developing output, checkpoint reconstruction | **COMPLETE**: source ranges/times and synthetic ordinal | **COMPLETE** Canvas2D / **NOT IMPLEMENTED** native WebGL2 / **N/A** direct Canvas2D backend | **COMPLETE** in the synthetic chart | **PARTIAL**: drawing/indicator adapter exists; no chart replay binding | **PARTIAL**: opt-in app state only | **PARTIAL**: Workbench + Playground; docs route and calculation tests; no dedicated browser interaction test |
| Point and Figure | **COMPLETE**: X/O columns, box alignment, reversal count, multiple boxes and deterministic rounding | **COMPLETE**: source ranges/times and synthetic ordinal | **COMPLETE** Canvas2D / **NOT IMPLEMENTED** native WebGL2 / **N/A** direct Canvas2D backend | **COMPLETE** in the synthetic chart | **PARTIAL**: drawing/indicator adapter exists; no chart replay binding | **PARTIAL**: opt-in app state only | **PARTIAL**: Workbench + Playground; docs route and calculation tests; no dedicated browser interaction test |
| Range Bars | **COMPLETE** for the documented deterministic OHLC approximation; not exact tick-derived bars; supports gap policy and provisional output | **COMPLETE**: source ranges/times and synthetic ordinal | **COMPLETE** Canvas2D / **NOT IMPLEMENTED** native WebGL2 / **N/A** direct Canvas2D backend | **COMPLETE** in the synthetic chart | **PARTIAL**: drawing/indicator adapter exists; no chart replay binding | **PARTIAL**: opt-in app state only | **PARTIAL**: Workbench + Playground; docs route and calculation tests; no dedicated browser interaction test |
| Step Line | **N/A** financial transform; **COMPLETE** source-close display and data updates | **COMPLETE** original timestamp coordinates | **COMPLETE** Canvas2D / **PARTIAL** native WebGL2 geometry, real-device parity unverified / **COMPLETE** Canvas2D fallback | **COMPLETE** through the existing Chart interaction model | **PARTIAL** across app persistence/replay boundaries | **PARTIAL**: app-level state only | **PARTIAL**: Workbench + Playground; docs route; geometry tests, not a per-style browser matrix |
| Line with Markers | **N/A** financial transform; **COMPLETE** source-close display and data updates | **COMPLETE** original timestamp coordinates | **COMPLETE** Canvas2D / **PARTIAL** native WebGL2 geometry, real-device parity unverified / **COMPLETE** Canvas2D fallback | **PARTIAL**: chart hit testing works, marker-specific selection behavior needs a dedicated test | **PARTIAL** across app persistence/replay boundaries | **PARTIAL**: app-level state only | **PARTIAL**: Workbench + Playground; docs route; no marker-specific browser test |
| High-Low | **N/A** financial transform; **COMPLETE** source OHLC display and data updates | **COMPLETE** original timestamp coordinates | **COMPLETE** Canvas2D / **PARTIAL** native WebGL2 geometry, real-device parity unverified / **COMPLETE** Canvas2D fallback | **COMPLETE** through the existing Chart interaction model | **PARTIAL** across app persistence/replay boundaries | **PARTIAL**: app-level state only | **PARTIAL**: Workbench + Playground; docs route and renderer tests |
| High-Low-Close | **N/A** financial transform; **COMPLETE** source OHLC display and data updates | **COMPLETE** original timestamp coordinates | **COMPLETE** Canvas2D / **PARTIAL** native WebGL2 geometry, real-device parity unverified / **COMPLETE** Canvas2D fallback | **COMPLETE** through the existing Chart interaction model | **PARTIAL** across app persistence/replay boundaries | **PARTIAL**: app-level state only | **PARTIAL**: Workbench + Playground; docs route and renderer tests |
| Price Columns | **N/A** financial transform; **COMPLETE** source OHLC display and data updates | **COMPLETE** original timestamp coordinates | **COMPLETE** Canvas2D / **PARTIAL** native WebGL2 geometry, real-device parity unverified / **COMPLETE** Canvas2D fallback | **COMPLETE** through the existing Chart interaction model | **PARTIAL** across app persistence/replay boundaries | **PARTIAL**: app-level state only | **PARTIAL**: Workbench + Playground; docs route and renderer tests |
| Equivolume | **COMPLETE** volume-based widths, cumulative positions, zero/missing-volume minimum width; **PARTIAL** full volume reflow on updates is not separately benchmarked | **COMPLETE** variable-width source/display/screen mappings and inverse hit testing | **COMPLETE** Canvas2D / **NOT IMPLEMENTED** native WebGL2 / **N/A** direct Canvas2D backend | **COMPLETE** in the synthetic chart | **PARTIAL**: source-based indicator overlay; drawing and replay persistence not adopted | **PARTIAL**: opt-in app state only | **PARTIAL**: Workbench + Playground; docs route and mapping tests; no dedicated browser interaction test |

For all eleven rows, `Widget`, `Studio`, and `Terminal` integration is **NOT IMPLEMENTED**. The shared catalog supplies style identity, categories, descriptions, icons, and experimental status, but the complete selector UI is not yet a single shared experience across all five applications. `WorkspaceDocument` v1 and the protected root `SeriesType` union remain unchanged.

### Financial correctness and performance

- `npm test` passed 572/572. The transformation suite includes independent hand-calculated fixtures, deterministic edge cases, and 1,000 mixed append/replacement/correction/insertion/replay operations per algorithm configuration. It checks full reconstruction equality, source anchors, replay prefix causality, transactional errors, and source-data immutability.
- `financial-transformations-final.json` contains 30 measured samples after three warmups. At one million source candles:

| Transformation | Derived elements | Initial p50 | Initial p95 |
| --- | ---: | ---: | ---: |
| Renko fixed | 113,718 | 97.90 ms | 108.91 ms |
| Renko ATR(14) | 145,659 | 149.28 ms | 178.29 ms |
| Kagi absolute | 71,297 | 120.71 ms | 137.96 ms |
| Line Break 3 | 458,617 | 126.03 ms | 139.17 ms |
| Point and Figure | 104,913 | 139.58 ms | 146.84 ms |
| Range Bars | 202,878 | 163.57 ms | 174.12 ms |

- At 100k, p95 early/middle/recent correction times were 6.33/6.33/0.03 ms for fixed Renko, 10.67/6.07/0.02 ms for ATR Renko, 9.52/6.00/0.02 ms for Kagi, 36.86/9.69/0.02 ms for Line Break, 10.17/4.81/0.02 ms for Point and Figure, and 13.56/6.10/0.02 ms for Range Bars. Five-correction p95 was 15.86–37.69 ms. Append and latest replacement were separately measured; append rounds to 0.00 ms at the benchmark's two-decimal precision. Defensive snapshots were measured separately. One-million historical correction and prepend benchmarks remain open.
- Matched million-candle Playground runs measured Task 14 at 1,381.4 ms action-to-screenshot / 1,264 ms largest main-thread task, Task 15 at 1,515.5 ms / 1,443 ms, and Task 15.1 at 1,108.4 ms / 129 ms. The original Task 14 report separately recorded a 1,220 ms long task; Task 15.1's 129 ms result is below both Task 14 observations. The current action-to-screenshot result is 19.8% faster than the matched Task 14 run and 26.9% faster than Task 15; it is not GPU completion time. Time to first useful chart was 1,006.9 ms and to fully interactive 1,010.3 ms. Worker preparation took 213 ms; 40 main-thread mapping chunks had p50 1.0 ms, p95 2.4 ms, max 4.1 ms. The 100k workflow's largest task was 150 ms.
- The final 1m browser sample recorded sampled process RSS of 871,452,672 bytes, CDP heap used of 273,964,636 bytes, backing storage of 52,324,412 bytes, and embedder heap of 2,728,520 bytes. CDP does not expose a separate external-memory field. The independent Node transformation benchmark reported final heap 197,444,136 bytes, external 1,683,596 bytes, ArrayBuffers 137,487 bytes, current RSS 629,977,088 bytes, and process high-water RSS 1,481,629,696 bytes across the benchmark run.
- Cancellation, retry after supersession, and keeping the previous chart on cancellation passed. Fifty dataset switches measured p50 81.3 ms / p95 97.1 ms; 20 indicator add/remove cycles p50 233.0 ms / p95 237.9 ms; 30 theme changes p50 83.0 ms / p95 83.3 ms. Thirty open/close cycles ended with zero canvases. Synthetic mapping lookup, dense pan/zoom, per-style rendering, 1m corrections, and long-run memory slope are not fully benchmarked.

### Final verification

| Verification | Result |
| --- | --- |
| `npm run typecheck` | Pass |
| `npm test` | 572 passed, 0 failed |
| `npm run api:check` | Pass; zero removed, changed, or additive root exports after correcting the declaration scanner/snapshot hashes |
| `npm run studio:check` | Pass; Core remains framework-independent |
| `npm run package:portability` | Pass; zero Core, React, and Widget runtime dependencies |
| `npm run package:smoke` / `npm run package:check` | Pass; clean ESM consumer install; 921.9 kB tarball, 5.5 MB unpacked |
| `npm run docs:verify` | Pass; 32 docs routes, 157 reference documents, 46 examples, 1,155 public root exports |
| `npm run docs:api:check` | Pass; 1,155 protected root exports |
| `npm run docs:basepaths` | Pass at `/`, `/openkline/`, and `/products/charts/openkline/`; no browser errors or severe axe violations |
| `npm run docs:examples:check` | Pass; 46 interactive examples, seven framework templates parsed, 10 viewport sizes, zero severe axe violations and browser errors |
| `npm run docs:performance` | Pass; 1m action-to-screenshot 1,108.4 ms and largest main-thread long task 129 ms |
| Core Chromium | Two consecutive full runs: 125 passed, 6 existing skips each |
| Core Firefox / WebKit / Mobile Chrome / Mobile Safari | 111/20 skips; 121/10; 113/18; 113/18 respectively. The first combined run exposed that mobile WebKit does not support Playwright `mouse.wheel`; the Renko mobile check now exercises keyboard zoom and the complete Mobile Safari rerun passed. |
| Renko interaction and workspace menu | 20 consecutive focused passes each; Renko also passed in the full Core and Mobile Safari runs |
| React compatibility Chromium / Firefox / WebKit / Mobile Chrome / Mobile Safari | 98; 98; 97 passed + 1 existing skip; 98; 98 passed |
| React Chromium browser suite | 100 passed |
| React production integration | Next.js build passed; Widget and portfolio production tests 2/2 passed |

### API proposal and remaining decisions

The current opt-in entries are `openkline/experimental/chart-styles`, `openkline/experimental/financial-transformations`, `openkline/experimental/financial-display-domain`, `openkline/experimental/synthetic-financial-chart`, and `openkline/experimental/prepared-chart-data`. The proposed owner-reviewed surface includes the existing `ExperimentalChartStyleController`, the five settings/result/mapping contracts and `FinancialTransformationEngine`, `FinancialDisplayDomain`, `SyntheticFinancialChart`, transformation delta types, and the prepared-data adoption adapter. These remain named experimental imports; no root `SeriesType`, `CandleSeriesType`, `SeriesStyle`, or Workspace v1 field is added.

Adoption review should decide stable names and whether these types/methods graduate from experimental entries; how duplicate source timestamps, many-to-one indicator mapping, drawing remapping, synthetic replay UI, and settings persistence are represented; whether prepared-data ownership transfer is acceptable; and whether Widget, Studio, and Terminal should expose the styles. Consumer migration is opt-in. The additional ESM subpaths add no Core runtime dependency; the local tarball grew to 921.9 kB. Commercial redistribution and licensing remain **NOT DETERMINED**.

### Recommendations

- **A. Task 15 engineering closure — PARTIAL.** The transformation engine, synthetic mapping, Canvas2D vertical slice, Worker preparation, and docs gallery are implemented. Cross-application selector adoption, native synthetic WebGL2, formal persistence, and complete interactions across all five applications remain open.
- **B. Advanced chart interaction readiness — PARTIAL.** Renko is verified end to end in Workbench and Playground; the other synthetic types share its Canvas2D interaction path. Drawing identity and app-level replay integration need adoption work.
- **C. Financial calculation readiness — COMPLETE for the documented experimental constructions.** Differential fixtures and randomized mutation sequences pass. Range Bars are explicitly OHLC-approximated rather than tick-exact. This is not a recommendation to use synthetic values for trading or research execution.
- **D. Visual rendering readiness — PARTIAL.** Canvas2D styles have real chart surfaces and inspected screenshots. Synthetic native WebGL2, hardware parity, complete DPR/viewport per-style matrix, and physical-device verification remain open.
- **E. Task 16 development — NO-GO for broad work in this closure.** Task 16 was not started. Revisit only after owner review of these remaining Task 15 contracts.
- **F. Public API adoption — OWNER REVIEW REQUIRED.** Experimental subpaths work without changing the protected root API baseline; do not promote them to root exports until the coordinate, replay, drawing, persistence, ownership, and app contracts are accepted.
- **G. Commercial redistribution — NOT DETERMINED.** No package was published and no release, tag, or commercial clearance was created.

### Local review

```sh
npm run dev
npm run docs:dev
```

Open the Workbench at `http://127.0.0.1:4173/examples/chart-workbench/`, the documentation home at `http://127.0.0.1:4210/`, and the Playground at `http://127.0.0.1:4210/playground`. Visual comparison pairs and raw browser/performance artifacts are indexed in `/home/akira/.codex/evidence/openkline-task15/MANIFEST.md`.

## Task 15.2 closure addendum — 2026-12-31

This addendum supersedes Task 15.1's application, replay, and renderer status
statements above. Work started on staging at
`c122cf41120d07a358d80946a19bdf93e947839e`. It records the additional
integration completed for Task 15.2 and keeps incomplete areas visible. Task
16 has not started.

### Unified engine and application boundary

- The authoritative registry is
  `src/experimental/chart-style-registry.ts`. It defines 20 styles, including
  the nine existing entries, six display additions, and five synthetic
  financial styles. Each entry describes its primary or auxiliary role,
  category, original SVG path, data needs, domain, settings and validation,
  drawing/indicator/replay compatibility, persistence boundary, backend
  claims, and experimental status.
- `ChartStyleSelector` in `src/experimental/chart-style-selector.ts` provides
  one framework-neutral selector with search, category filtering, current
  selection, favorites, recent styles, settings, reset, keyboard focus, and
  RTL/theme presentation. Workbench, Widget, Studio, Terminal, and Playground
  host this selector through framework-appropriate adapters. Selector tests
  cover the catalog and keyboard behavior; browser tests cover Workbench,
  Studio, and Terminal selection paths.
- `ExperimentalChartPresentation` composes the existing Core `Chart`, the
  existing style-series controller, the Task 15 financial engine, display
  domain, and the synthetic Canvas2D surface. Widget, Studio, and Terminal use
  this adapter. Workbench and Playground retain direct application adapters
  around the same calculation, mapping, and surface classes because their
  current replay and drawing ownership differs. There is still an orchestration
  boundary to unify in those two hosts.
- `Chart` gained two private, package-internal bridges, not public chart API.
  The indicator-output reader lets the presentation display Chart-owned
  raw-source overlays without adding a public method. The synchronous
  presentation-mutation boundary lets the adapter create or update only its
  derived display series during replay; ordinary source-data and chart
  structure mutations remain blocked. Both bridges unregister on disposal.
  `npm run studio:check`, architecture boundary tests, and `npm run api:check`
  pass. The protected root API snapshot remains unchanged, and Core retains
  zero runtime dependencies.
- `SyntheticFinancialChart` now uses Core's `RenderScheduler`, reports its
  actual `canvas2d` backend, synchronizes crosshairs and source-time viewports
  with its owning Chart, and exposes mapped source counts for integration
  verification. Terminal multi-chart replay now follows the active chart,
  advances the synthetic prefix from Chart replay data, and restores the full
  synthetic result on replay exit.
- Studio can switch time-aligned and synthetic styles while replay is active.
  Replay exit rebinds the selected display presentation after Chart restores
  its canonical workspace, so a presentation series created during replay is
  restored without changing the source workspace. The replay style-switch
  contract passed in Chromium, Firefox, WebKit, Mobile Chrome, and Mobile
  Safari emulation.
- Selector selection now closes and restores focus before calling its host.
  The repeated-switch test exposed and fixed an Equivolume-to-Renko domain
  carry-over: `setData` now resets to the configured default display domain
  when no widths are supplied, validates the replacement domain before
  committing state, and clears stale variable widths. Equivolume tooltip
  labels now identify the variable-width style instead of the generic source
  bar construction.

### Experimental package surfaces

No package subpaths were added. `npm run experimental:surface:inventory`
reports these six existing surfaces; every one remains explicitly
experimental. `npm run package:consumer` now imports all six from the packed
Core tarball in Node and a browser, and compiles their declarations in both
NodeNext and Bundler modes. The installed consumer also exercises SSR-safe
React/Next imports and the existing packaged Worker paths.

| Package subpath | Classification and intended consumer | Entry JavaScript bytes | Qualification |
| --- | --- | ---: | --- |
| `openkline/experimental/widget` | Experimental Widget bridge for Widget hosts | 419 | Tarball runtime and declaration checks; React/Widget consumer integration |
| `openkline/experimental/chart-styles` | Experimental registry, selector, and presentation adapter for application hosts | 12,482 | Tarball Node, browser, NodeNext, and Bundler checks |
| `openkline/experimental/financial-transformations` | Calculation-only financial engine for application adapters | 62,697 | Tarball checks plus independent calculation and mutation tests |
| `openkline/experimental/financial-display-domain` | Time-aligned, synthetic-index, and variable-width mappings | 14,927 | Tarball checks plus display mapping tests |
| `openkline/experimental/synthetic-financial-chart` | Canvas2D surface over transformed output | 41,914 | Tarball checks plus browser interaction tests; no GPU implementation claim |
| `openkline/experimental/prepared-chart-data` | Worker-prepared data adoption for the Playground | 622 | Tarball checks plus million-candle preparation verification |

The recorded byte size is the entry module, not a transitive bundle analysis.
Exports and their declaration shapes are not stabilized. No additional
internal subpaths were exposed. The final Core tarball measured 950,559 bytes
(5,624,264 unpacked). `npm run package:consumer` passed seven installed
consumer shapes, NodeNext and Bundler declarations, browser import, React
hydration, SSR evaluation, and Worker lifecycle checks with zero browser
errors. The production documentation build emitted the shared engine chunk at
746.47 kB minified (182.79 kB gzip) and Vite reported its 500 kB chunk warning;
this is a current bundle measurement, not a measured before/after regression.

### Task 15 additions — engineering status matrix

The repeated columns below are intentional: a calculation result or shared
Canvas2D surface does not by itself establish complete application adoption.

| Chart style | Construction and incremental/correction calculations | Source/display mapping | Canvas2D | Native WebGL2 | Crosshair, tooltip, hit test, pan, zoom | Drawings, indicators, replay | Persistence and five-host adoption | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Renko | **COMPLETE** fixed/ATR sizing, reversals, developing brick, append/replacement/correction/insertion and reconstruction checks | **COMPLETE** source ranges/times to synthetic indices and inverse lookup | **COMPLETE** | **NOT IMPLEMENTED** | **COMPLETE** in the shared surface; all eleven styles pass selector/surface/crosshair contract in five browser projects | **PARTIAL** source-based overlays, supported anchors, replay UI in Studio/Terminal; complete drawing catalog and every-host replay are not qualified | **PARTIAL** validated app extensions and selector in five hosts; workspace/restore matrix is incomplete | Independent calculation fixtures, mutation suite, all-eleven-style Workbench browser contract across Chromium, Firefox, WebKit, Mobile Chrome, and Mobile Safari; dedicated Renko Workbench/Studio/Terminal checks; five-project synthetic style change during replay |
| Kagi | **COMPLETE** absolute/percentage reversal, shoulder/waist transitions, provisional segment and incremental reconstruction | **COMPLETE** source ranges/times to synthetic indices and inverse lookup | **COMPLETE** | **NOT IMPLEMENTED** | **PARTIAL** shared surface is interactive; the five-project Workbench contract verifies the correct source tooltip and crosshair | **PARTIAL** adapter paths exist; Kagi style selection during Studio replay is verified, exhaustive drawing/indicator/replay cases are not qualified | **PARTIAL** | Independent calculation and mutation tests; all-eleven-style five-project browser contract; Terminal mixed Renko/Kagi source-time crosshair sync; five-project Studio replay transition |
| Line Break | **COMPLETE** configurable line count, continuation, reversal, equality, developing output, and correction reconstruction | **COMPLETE** source ranges/times to synthetic indices and inverse lookup | **COMPLETE** | **NOT IMPLEMENTED** | **PARTIAL** shared surface is interactive; the five-project Workbench contract verifies its correct source tooltip and crosshair | **PARTIAL** | **PARTIAL** | Hand-calculated developing-output fixture, deterministic mutation suite, and all-eleven-style five-project browser contract |
| Point and Figure | **COMPLETE** X/O columns, aligned boxes, reversals, multiple boxes and deterministic rounding | **COMPLETE** source ranges/times to synthetic indices and inverse lookup | **COMPLETE** | **NOT IMPLEMENTED** | **PARTIAL** shared surface is interactive; the five-project Workbench contract verifies its correct source tooltip and crosshair | **PARTIAL** | **PARTIAL** | Independent calculation and mutation suite; all-eleven-style five-project browser contract |
| Range Bars | **COMPLETE** documented OHLC-path approximation, gap policy, developing output, and incremental reconstruction; not tick-exact | **COMPLETE** source ranges/times to synthetic indices and inverse lookup | **COMPLETE** | **NOT IMPLEMENTED** | **PARTIAL** shared surface is interactive; the five-project Workbench contract verifies its correct source tooltip and crosshair | **PARTIAL** | **PARTIAL** | Independent calculation and mutation suite; all-eleven-style five-project browser contract; docs label the OHLC approximation |
| Step Line | **NOT APPLICABLE** synthetic financial calculation; source-close projection and data updates are implemented | **COMPLETE** time-aligned source mapping | **COMPLETE** | **PARTIAL** existing shared GPU geometry is advertised by the registry; per-style backend parity is not fully qualified | **COMPLETE** through the Core chart interaction model | **PARTIAL** app-level persistence and replay coverage; raw-source indicators remain | **PARTIAL** application extension state, selector in five hosts, incomplete all-host restoration qualification | Five-project browser contract verifies selection, source preservation, and crosshair; renderer and docs example checks |
| Line with Markers | **NOT APPLICABLE** synthetic financial calculation; source-close projection and data updates are implemented | **COMPLETE** time-aligned source mapping | **COMPLETE** | **PARTIAL** existing shared GPU geometry; per-style backend parity is not fully qualified | **PARTIAL** general hit testing works; marker-specific selection behavior lacks its own browser contract | **PARTIAL** | **PARTIAL** | Five-project browser contract verifies selection and source preservation; registry and renderer tests; marker-specific E2E is still needed |
| High-Low | **NOT APPLICABLE** synthetic financial calculation; source high/low projection and updates are implemented | **COMPLETE** time-aligned source mapping | **COMPLETE** | **PARTIAL** existing shared GPU geometry; per-style backend parity is not fully qualified | **COMPLETE** through Core chart interactions | **PARTIAL** | **PARTIAL** | Five-project visible-geometry interaction, renderer tests, docs example checks |
| High-Low-Close | **NOT APPLICABLE** synthetic financial calculation; source high/low/close projection and updates are implemented | **COMPLETE** time-aligned source mapping | **COMPLETE** | **PARTIAL** existing shared GPU geometry; per-style backend parity is not fully qualified | **COMPLETE** through Core chart interactions | **PARTIAL** | **PARTIAL** | Five-project browser contract verifies selection, source preservation, and crosshair; registry/renderer tests and docs example checks |
| Price Columns | **NOT APPLICABLE** synthetic financial calculation; source OHLC projection and updates are implemented | **COMPLETE** time-aligned source mapping | **COMPLETE** | **PARTIAL** existing shared GPU geometry; per-style backend parity is not fully qualified | **COMPLETE** through Core chart interactions | **PARTIAL** | **PARTIAL** | Five-project browser contract verifies selection, source preservation, and crosshair; registry/renderer tests and docs example checks |
| Equivolume | **COMPLETE** source-volume width allocation and deterministic minimum-width handling for zero/missing volume; update reflow p95 is not separately measured | **COMPLETE** cumulative variable-width position and inverse hit mapping | **COMPLETE** | **NOT IMPLEMENTED** | **COMPLETE** in the shared surface; five-project browser contract checks style tooltip and crosshair | **PARTIAL** raw-source indicator mapping; replay is currently unsupported and drawing behavior remains limited | **PARTIAL** | Variable-width mapping tests and all-eleven-style five-project browser contract; inspected screenshot confirms `equivolume` tooltip label |

For all eleven additions, the shared style selector and definitions are
available in Workbench, Widget, Studio, Terminal, and Playground. This matrix
does not claim that every feature, backend, persistence operation, or
interaction is complete in every host. No style switches data ownership to
synthetic prices for trading, fills, alerts, screening, or backtesting.

### Matched million-candle responsiveness

The latest matched documentation Playground run improved on the Task 15.1
baseline: action-to-screenshot moved from 1,108.4 ms to 1,076.1 ms (about
2.9% lower), while the largest main-thread task fell from 129 ms to 96 ms
(about 25.6% lower). Preparation chunks remain below 50 ms: p50 0.8 ms, p95
2.4 ms, maximum 3.0 ms across 40 mapping chunks. Worker preparation measured
218.8 ms. Time to first useful chart measured 976.8 ms and fully interactive
chart measured 979.5 ms. At 100k, action-to-screenshot measured 232 ms and the
largest task measured 153 ms.

The million-candle run reports CDP heap used size of 274.5 MB, backing storage
of 52.6 MB, and sampled process RSS of 875.5 MB. `performance.memory` reported
31.2 MB in the same run; it is a separate browser metric and should not be
substituted for CDP heap. Repeated Playground lifecycle evidence shows 30
open/close cycles, zero canvases after disposal, and zero browser errors. The
raw JSON and screenshot are stored in
`/home/akira/.local/share/openkline/task15-2/evidence/docs-performance-task15-2-final/`.
The transform benchmark remains the Task 15.1 calculation baseline; a fresh
Task 15.2 million-candle correction/insertion matrix and Studio retained-heap
slope have not yet been measured.

### Browser and interaction results — 2026-12-31

- The final Core Chromium suite completed with 126 passed and six existing
  skips. The final `npm run typecheck` and `npm test` reruns passed; the unit
  suite reported 580 passed, zero failed.
- The full Core WebKit and Mobile Safari emulation shard completed with 234
  passed and 28 existing skips. Host WebKit could not launch because this host
  lacks `libicu74` and `libflite1`; the pinned Playwright 1.64.1 Noble
  container used for Core passed the WebKit shard.
- The host Core Firefox/Mobile Chrome compatibility run had 233 passed, 27
  existing skips, and two Mobile Chrome localhost failures. The two exact
  failures passed isolated reruns on fresh ports. The all-eleven-style
  interactive contract also passed in Chromium, Firefox, WebKit, Mobile Chrome,
  and Mobile Safari emulation after the final selector/domain fixes.
- The full React/Studio Chromium suite completed with 102 passed.
- The full React compatibility shards ran in the pinned Playwright 1.64.1
  Noble container: Firefox 100 passed, WebKit 99 passed and one existing
  capability-gated skip, Mobile Chrome 100 passed, and Mobile Safari emulation
  100 passed. Total: 399 passed, one skipped, zero failed. The complete output
  is stored at
  `/home/akira/.local/share/openkline/task15-2/evidence/react-compat-resume-final.log`;
  Playwright artifacts are under `evidence/react-compat-resume-final/`.
- The all-style interaction contract checks selected style and settings,
  closed selector state, unchanged raw source candles, the active Canvas2D
  synthetic surface, source tooltip label, and crosshair mapping. It does not
  exhaustively test drawings, indicator calculations, replay, persistence, or
  WebGL2 for every style. In addition, the Studio replay test now switches from
  Renko to Kagi while replay is active and verifies that the Kagi presentation
  remains after replay exit in all five browser projects.

### Remaining engineering gaps and owner decisions

- Synthetic native WebGL2 geometry and context-loss recovery are not
  implemented. Canvas2D is the actual synthetic backend and remains the
  fallback-free default.
- Exhaustive browser interaction coverage for Kagi, Line Break, Point and
  Figure, Range Bars, Equivolume, and all six display styles is incomplete.
  The current browser suite provides representative end-to-end tests, not the
  full requested Cartesian matrix.
- The 96-drawing and 29-indicator compatibility catalogs have not each been
  independently audited against all synthetic domains. Existing raw-source
  indicator calculation remains intact; unsupported drawing mappings must
  stay preserved and visible as limitations.
- Workbench and Playground still own adapter orchestration separately from
  `ExperimentalChartPresentation`. Widget feature parity, all-host replay,
  multi-chart mixed-domain synchronization, and every workspace extension
  lifecycle case remain partial.
- A formal Workspace API extension and any stable public API adoption require
  owner review. The current extensions are application-owned and opt-in;
  Workspace v1 and the protected Core root API remain unchanged.
- Commercial redistribution remains a separate legal and ownership decision.
  No licensing conclusion, publication, release, or tag was made here.

### Recommendations

- **A. Task 15 engineering closure — PARTIAL.** The unified registry, selector,
  financial engine integration, synthetic Canvas2D surface, and Worker-backed
  Playground preparation are implemented and verified. Synthetic WebGL2,
  broad lifecycle and persistence matrices, and full application feature
  parity remain open.
- **B. Synthetic chart readiness — PARTIAL.** The five calculations and shared
  Canvas2D interaction path are in place. Renko is the strongest vertical
  slice; all five pass the common selection, source-preservation, tooltip, and
  crosshair contract, but exhaustive per-style application behaviors remain.
- **C. Renderer architecture readiness — PARTIAL.** Core scheduling and
  standard renderer selection are reused. Synthetic geometry still owns a
  Canvas2D surface; native GPU geometry and context restoration are not
  implemented.
- **D. Application integration readiness — PARTIAL.** All five hosts use the
  common registry and selector. Widget/Workbench/Playground ownership,
  multi-chart mappings, replay, and workspace restoration are not yet at full
  parity.
- **E. Task 16 development — DO NOT START.** No Task 16 work began.
- **F. Stable public API adoption — OWNER REVIEW REQUIRED.** Experimental
  subpaths remain opt-in and the protected Core root API is unchanged.
- **G. Package publication — NOT AUTHORIZED OR PERFORMED.** The packed consumer
  tests pass; no package was published.
- **H. Commercial redistribution — NOT DETERMINED.** No licensing or
  redistribution clearance is asserted.

Visual screenshots, browser reports, and raw performance output for this
addendum are stored outside the repository under
`/home/akira/.local/share/openkline/task15-2/evidence/`.
