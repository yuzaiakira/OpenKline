# Task 15.3 — Rendering and overlay engineering closure

Date: 2026-12-31

Starting staging revision: `9aec7210dfc09a8f855f079f559c4e2c99c77c80`
Scope: renderer composition, native synthetic WebGL2, drawing and indicator
projection, historical mutation allocation, and lifecycle/performance checks.

Task 15.3 did not begin Task 15.4 or Task 16. Core's protected API snapshot,
Workspace v1, framework boundary, and runtime dependency count are unchanged.

## Findings F-001 through F-005

| Finding | Baseline | Implementation and regression evidence | Status and remaining limitation |
| --- | --- | --- | --- |
| F-001 — backend coupling | `SyntheticFinancialChart.backend` was the literal `canvas2d`; its series rendering and scheduling were separate. | Backend now reports the instantiated `canvas2d`, `webgl2`, or `canvas2d-fallback` path. Opt-in GPU mode composes the shared `WebGl2Renderer`, page context pool, `RenderScheduler`, reusable `WebGlGeometryWriter`, and `CanvasAnnotationPainter`. WebGL browser tests check actual draw calls and uploaded bytes for every added style, fallback, context loss/restoration, and that crosshair/drawing-only frames do not upload financial geometry. | **PARTIAL** — shared renderer resources and invalidation are reused; the adapter still owns synthetic axis, price/time projection, pointer policy, and scene composition. Canvas2D remains default. |
| F-002 — drawing restrictions | Only trend, horizontal, and vertical lines were accepted, with anchors truncated to two. | `financial-drawing-adapter.ts` uses the canonical drawing catalog, retains all anchors and metadata, and delegates to existing geometry/hit-test functions. Contract tests exercise 96 definitions in seven domains, including multi-anchor paths and unavailable-anchor preservation. A browser test edits a trend-line anchor and verifies the same drawing survives standard/synthetic switches. | **PARTIAL** — 672/672 mapping contracts pass, with zero unavailable combinations in the deterministic fixture. Full create/edit/undo/visibility/lock flows for each definition in each domain are not covered. No mathematical incompatibility was established. |
| F-003 — indicator copies | Internal synchronization cloned every point on `setIndicators`; crosshair movement did not call it, but style and data synchronization could rematerialize all points. | Internal Chart integration now adopts read-only point arrays via a private bridge; public `setIndicators` remains defensive. Visible display-index maps and per-pane ranges are revision-aware cached. Browser coverage exercises all 29 built-ins over seven domains, verifies unchanged source results, and confirms crosshair movement does not rebuild projection or range caches. Lines, bands, histogram outputs, missing-value gaps, panes, and readouts are composited by Canvas2D. | **PARTIAL** — 203/203 projection cases pass. Full output-specific visual parity, every pane/update/correction combination, and all-indicator GPU parity remain unverified. Indicator calculations continue to use source OHLCV. |
| F-004 — insertion copies | Presentation insertion formed a spread of two slices; the transformation engine separately formed another concatenated array. | Each layer now creates one transactional candidate source array and inserts into it. Deterministic mutation benchmarks exercise append, replacement, corrections, insertions, and prepend. Historical edits still recompute the affected suffix for correctness. | **IMPROVED** — the avoidable slice/concat allocations are removed. Source insertion and early correction remain O(n) in the affected history; no constant-time claim is made. |
| F-005 — duplicated engine responsibilities | Synthetic rendering owned a separate Canvas2D series path and repeated render/lifecycle responsibilities. | Shared scheduling, renderer/context ownership, typed GPU writer, annotation painter, display-domain mapping, and read-only indicator cache mechanisms are reused. Architecture boundary tests keep financial calculation free of DOM/renderer/application dependencies. | **PARTIAL** — coordinate projection, input policy, axes, and scene composition remain domain adapters; this is not yet a single `RendererScene`/`ChartCoordinates` path. |

## Renderer and per-style evidence

Canvas2D is the default and tested fallback. Native WebGL2 financial geometry is
opt-in and is reported only when a live WebGL2 renderer owns and submits it.
Browser tests confirmed a ready context, nonzero draw calls, and nonzero
uploaded bytes for each of the following styles; they also checked that
crosshair-only movement left uploaded bytes unchanged.

| Style | Native WebGL2 geometry | Canvas2D path/fallback | Visual/interaction qualification |
| --- | --- | --- | --- |
| Renko | **COMPLETE** — brick fill/border, direction, provisional opacity, optional wick input | **COMPLETE** | Representative browser interaction and GPU submission; full renderer/DPR matrix remains partial |
| Kagi | **COMPLETE** — connected vertical/horizontal segments and thickness transitions | **COMPLETE** | Representative GPU submission; dense corner and all-DPR comparison remains partial |
| Line Break | **COMPLETE** — rising/falling blocks and provisional state | **COMPLETE** | Representative GPU submission; full visual matrix remains partial |
| Point and Figure | **COMPLETE** — vector X and O marks with box placement | **COMPLETE** | GPU submission and screenshot; complete zoom/DPR parity remains partial |
| Range Bars | **COMPLETE** — OHLC stems/ticks and provisional state | **COMPLETE** | GPU submission; OHLC input remains a deterministic approximation, not tick-derived |
| Equivolume | **COMPLETE** — variable-width financial rectangles | **COMPLETE** | GPU submission; broad viewport parity and variable-width stress remain partial |
| Step Line | **COMPLETE** — stepped segments | **COMPLETE** | Added display-style GPU contract test |
| Line with Markers | **COMPLETE** — line and marker geometry | **COMPLETE** | Added display-style GPU contract test; full marker editing matrix remains partial |
| High-Low | **COMPLETE** — high/low stem | **COMPLETE** | Added display-style GPU contract test |
| High-Low-Close | **COMPLETE** — stem and close tick | **COMPLETE** | Added display-style GPU contract test |
| Price Columns | **COMPLETE** — directional price columns | **COMPLETE** | Added display-style GPU contract test |

Native submission tests use Chromium's available WebGL2 implementation. They
do not establish physical-GPU performance. GPU text and annotations are
Canvas2D-composited. Shader/resource failure, unavailable WebGL2, context
loss, restoration, and resource exhaustion preserve the accessible input host
and return to Canvas2D. Matched screenshot captures are under
`/home/akira/.local/share/openkline/task15-3/evidence/browser-results/`;
the Task 15.2 pre-change captures are under
`/home/akira/.local/share/openkline/task15-2/evidence/`.

## Drawing compatibility counts

The canonical catalog has 96 definitions. The deterministic contract matrix
contains 96 × 7 = **672 combinations** across standard time-aligned, Renko,
Kagi, Line Break, Point and Figure, Range Bars, and Equivolume domains.

| Classification | Count | Evidence |
| --- | ---: | --- |
| Full end-to-end drawing lifecycle support across all required combinations | 0 | Specialized tool interaction parity has not been demonstrated for every domain |
| Partially supported definitions | 96 | Shared geometry and mapping work for every canonical definition; representative browser edit/restore works |
| Proven mathematically incompatible | 0 | No definition was classified incompatible without evidence |
| Definitions lacking a domain projection implementation | 0 | All canonical tools resolved through the shared geometry adapter in the fixture |
| Projection/hit-test combinations tested | 672 | All passed anchor preservation, finite geometry, and a geometry hit candidate; zero unavailable cases |
| Complete lifecycle combinations tested | 0 | Creation/edit handles, lock/visibility, undo/redo, and restoration were not all exercised per definition/domain |
| Full lifecycle combinations not yet verified | 672 | Requires the interaction and ownership matrix above |

Unavailable original anchors stay in the source drawing and are reported;
the adapter does not move them to a nearby time. Multiple display elements
for one source time choose the last generated element deterministically and
retain the original source point. Source anchors and style/identity remain
owned by the original drawing document.

## Indicator compatibility counts

All 29 canonical indicators were calculated from original source candles and
projected through seven domains (29 × 7 = **203 combinations**). The browser
matrix confirmed nonempty visible projections, output counts, unchanged
indicator results, and stable projection/range caches under crosshair-only
updates.

| Classification | Count | Evidence |
| --- | ---: | --- |
| Full calculation, rendering, correction, replay and lifecycle integration for every combination | 0 | All such combinations were not exercised end to end |
| Partially supported indicator definitions | 29 | Source result projection is implemented for each registry entry; overlay Canvas2D supports lines, bands, histograms, gaps, and panes |
| Proven mathematically incompatible | 0 | No indicator was classified incompatible |
| Definitions lacking a domain projection implementation | 0 | Every registry definition produced output and projected points in all seven fixtures |
| Projection combinations tested | 203 | All seven domains and all 29 definitions passed the source-result/projection matrix |
| Full rendering/update/replay combinations tested | 0 | The matrix does not cover every output style × pane × correction × replay combination |
| Full combinations not yet verified | 203 | The complete end-to-end matrix remains open |

## Performance and memory

The matched million-candle Playground check had three successful final
observations: **1,073.7/97 ms**, **1,090.6/101 ms**, and **1,073.9/99 ms** for
action-to-screenshot/largest main-thread task. Their medians are **1,073.9
ms/99 ms**, compared with Task 15.2's 1,076.1 ms/96 ms. That is no material
loading regression and remains below the 250 ms task ceiling; it does not
claim every run stays below 100 ms. Time to first useful chart was 979 ms in
the latest two successful runs, time to fully interactive was 982.2–991.4 ms,
and Worker preparation was 215.4–216.9 ms. These are loading observations,
not synthetic renderer timings. Mapping chunk maximum was below 5 ms. One
repeat attempt timed out before the Playground canvas became visible; that
failure is preserved in the private logs and a fresh-port rerun passed.

The isolated financial transformation benchmark used three warmups and 30
measured samples for initial calculations. At one million source candles,
initial p50/p95 milliseconds were: fixed Renko **130.11/151.92**, ATR Renko
**190.91/210.12**, Kagi **158.01/167.78**, Line Break **156.62/172.00**, Point
and Figure **170.33/190.34**, and Range Bars **205.00/228.25**. The output
counts ranged from 71,297 Kagi segments to 458,617 Line Break blocks. The
benchmark process high-water RSS reached about 648 MiB for that initial-run
harness.

Separate child-process mutation runs retained the matched Task 15.2 workload:
1k and 10k use 30 samples, 100k uses 30, and 1m uses five samples after three
warmups. At 1m, fixed Renko append p50 was **1.625 ms** (baseline 1.529 ms),
early correction **63.127 ms** (baseline 62.232 ms), and early insertion
**72.246 ms** (baseline 73.852 ms). Across all five transformations/settings,
1m early-correction p50 ranged **63.1–161.6 ms** and early-insertion p50
**72.2–164.9 ms**. Five-sample tails are small-sample observations: the
largest observed p95 was about 307 ms for a Range Bars correction and 293 ms
for an insertion. 100k early-correction p50 ranged **8.1–15.2 ms** and
early-insertion p50 **9.6–15.9 ms** over 30 samples. Ordinary append avoids
full source copying and historical recalculation; corrections and insertions
rebuild the suffix they can affect.

Isolated million-candle mutation process peak RSS ranged about **1.67–2.68
GiB** under the existing 4 GiB Node heap ceiling. Post-GC JS heap was about
172–173 MiB, external memory about 2 MiB, and ArrayBuffer memory about 0.13
MiB. This is transformation-engine memory, not browser/GPU or full chart RSS.
The raw output separates snapshot extraction from mutation. High-volume
synthetic rendered GPU timings and 30-sample interaction latency are not
measured here.

At 5,000 drawings, 30 warmed samples measured projection p50 3.8–4.5 ms
across domains and hit-test p50 0.064–2.696 ms. That workload did not justify
adding a spatial index. A 30-cycle production Studio restore run measured a
0.0369 MiB/cycle after-New slope and 0.0003 MiB/cycle idle slope after forced
GC. Canvas counts returned to one-/four-panel baselines and full teardown
returned DOM listeners/canvases to zero. Retainer snapshots were not captured
in that run, so a small residual heap slope is not attributed to a specific
object and does not prove zero native/GPU retention.

Raw benchmark, heap, screenshot, and browser files are stored outside the
tracked repository at
`/home/akira/.local/share/openkline/task15-3/evidence/`.

## Verification

- `npm run typecheck` — passed.
- `npm test` — 584/584 passed.
- Focused drawing, WebGL, style registry, and architecture-boundary Node tests — 16/16 passed.
- Managed Core browser matrix on Playwright 1.64.1 pinned container — 621 passed, 74 existing project skips, 0 failed across Chromium, Firefox, WebKit, Mobile Chrome, and Mobile Safari emulation.
- Managed React browser matrix — 499 passed, 1 existing skip, 0 failed across the same browser families.
- `npm run test:react:production` — 2/2 passed.
- `npm run api:check` — protected snapshot unchanged; no removed, changed, or additive root exports.
- `npm run studio:check`, `npm run package:portability`, `npm run package:smoke`, and `npm run package:check` — passed; Core has zero runtime dependencies.
- Clean installed tarball consumer matrix — all six experimental subpaths imported in Node and browser consumers; NodeNext and Bundler type checks passed.
- Documentation gates — build, route verification, generated API, examples, basepaths, and performance passed. Performance reproduced the million-candle result above.
- Host WebKit compatibility was blocked by missing host `libicu74` and `libflite1`; the complete pinned container matrix passed. No host packages were changed.

The documentation build still emits its 500 kB chunk advisory for
`openkline-engine` (766.53 kB minified, 188.42 kB gzip). No matched prior
bundle measurement was captured, so this run does not attribute the size to
Task 15.3.

The exact browser logs and screenshots are in the private evidence directory.
No private artifact is tracked in this repository. A visual reference pair
uses the Task 15.2 Canvas2D captures in `task15-2/evidence/core-all-styles-
selector-diagnostics2/` and the Task 15.3 native captures named
`task15-3-webgl-*.png` in the final Core browser result directory. They are
representative captures; they do not establish all viewport/DPR/theme parity.

## Changed implementation areas

- `src/experimental/synthetic-financial-chart.ts`
- `src/experimental/synthetic-financial-geometry.ts`
- `src/experimental/financial-drawing-adapter.ts`
- `src/experimental/chart-presentation.ts`
- `src/experimental/financial-transformations.ts`
- `src/internal/chart-indicator-output-access.ts`
- `src/renderer/webgl/webgl2-renderer.ts`
- `src/experimental/chart-style-registry.ts`
- `tests/financial-drawing-adapter.test.ts`
- `tests/browser/chart-workbench.spec.ts`
- `tests/browser/webgl-renderer.spec.ts`
- `scripts/financial-drawing-benchmark.mjs`
- `scripts/financial-mutation-benchmark.mjs`
- `package.json`
- renderer/package-boundary architecture documents and the existing engineering backlog

## Remaining limitations and recommendation

Native GPU series submission is ready for opt-in engineering review; complete
cross-DPR visual parity and physical-GPU performance are not established.
Drawing and indicator adapters are functional and source-preserving, but their
full 96-tool/29-indicator interaction matrices remain partial. Historical
edits remain suffix-linear. Studio has a small unexplained retained-heap
residual; no zero-leak claim is made. Task 15.4's cross-application replay,
workspace persistence, and mixed-domain synchronization work remains outside
this scope.

Recommendations: (A) native rendering — opt-in ready, parity review open; (B)
drawing integration — projection ready, full lifecycle partial; (C) indicator
integration — source calculation/projection ready, full overlay/update matrix
partial; (D) performance/memory — matched engine and loading baselines held,
1m historical edits remain suffix-linear and chart/GPU timing is open; (E)
Task 15.4 — proceed only as its own scoped task after reviewing these explicit
integration gaps. No public API adoption or licensing decision is implied.
