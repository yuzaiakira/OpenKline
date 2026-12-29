# Task 15 — Advanced Financial Chart Engine, Rendering and Chart Types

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
