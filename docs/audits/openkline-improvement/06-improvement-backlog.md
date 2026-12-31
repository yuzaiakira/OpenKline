# 06 — Improvement backlog

This backlog is ordered by priority. IDs are stable references for follow-up planning, not repository issue numbers. Acceptance criteria are intended to be observable in future tests, benchmark reports, or screenshots. The items record the Task 02 audit baseline; later Task 03 and Task 04 status changes are recorded below.

| ID | Priority | Affected modules | Dependencies | Measurable acceptance criteria |
| --- | --- | --- | --- | --- |
| OK-001 | P0 | `scripts/browser-local-diagnostic.mjs`, `scripts/spawn-to-files.mjs`, diagnostic tests | none | A report with at least 2 MB combined stdout/stderr is processed without `ENOBUFS`; summary includes full JSON-derived counts and stderr artifact hash; child exit status/signal/spawn error are preserved; a deliberately failing child causes a nonzero diagnostic exit. |
| OK-002 | P0 | `examples/nextjs-app-router/app/widget-integration/widget-client.tsx`, widget API, browser tests | None; do not alter core public API unless a compatible overload is already supported. | Load selected symbol in each visible chart without a chart error; selected symbol/timeframe matches visible data; browser test verifies both chart states and no error panel after Load. |
| OK-003 | P0 | `src/chart.ts`, `src/renderer/canvas-renderer.ts`, renderer tests | API boundary proposal; API owner review | Written renderer contract covers dimensions, DPR, scene/coordinates, panes/scales, overlays, crosshair, capabilities, lifecycle and frame invalidation; Canvas2D adapter passes renderer contract tests; root public API export snapshot is unchanged. |
| OK-004 | P1 | Studio client and CSS in `examples/nextjs-app-router/app/` | Product layout decision | At 1440×900, initial viewport shows at least one full chart pane and primary symbol/layout controls without scrolling; at 390×844, active chart plus a clear panel switcher is visible; screenshots are stable for both. |
| OK-005 | P1 | `src/chart.ts`, `src/renderer/canvas-renderer.ts`, display conversion paths | OK-003; baseline benchmark scenarios | On the documented benchmark host, 100k Heikin-Ashi fit and navigation each complete within one 16.7 ms budget after warmup, or a staged target is accepted; `fillRect`/stroke commands scale with viewport width rather than 100k points; exact source data remains intact. |
| OK-006 | P1 | `src/renderer/canvas-renderer.ts`, update/index paths | Baseline profiling and correctness fixtures | Five deterministic 100k historical corrections complete in ≤250 ms total (≤50 ms each); all corrections yield identical OHLCV and indicator outputs to full recomputation; chronological append remains ≤5 ms median per call. |
| OK-007 | P1 | `src/widget/`, Chart Workbench, Studio, Terminal, React app | Component boundaries and API owner review | Shared UI inventory defines theme tokens, button/menu/dialog/drawer semantics; same token values are used in each retained application; screenshots show no overlapping notices, menus or panel contents at 1440×900 and 390×844. |
| OK-008 | P1 | Playwright configuration, browser diagnostic suite | Provisioned browser binaries/CI runner | Chromium, Firefox, WebKit and mobile projects have reproducible CI artifacts; every test failure is retained; no project silently skips required cases; no unexpected result/timeouts in two consecutive clean runs. |
| OK-009 | P1 | `src/index.ts`, package exports, docs, API fixtures | Stable-vs-experimental API policy | Every supported public export maps to a guide or API entry; each package/subpath has a consumer import test; protected baseline changes require explicit review; no internal Studio/Widget module appears in stable entry points. |
| OK-010 | P1 | `src/widget/controller.ts`, Widget mobile shell and tests | OK-007 | At 390×844, choose/close watchlist or secondary chart without hiding all chart controls; touch targets measure ≥44 CSS px where applicable; pinch, pan and crosshair pass on one iOS and one Android physical browser. |
| OK-011 | P1 | `src/renderer/canvas-renderer.ts`, `src/drawings/` | UI tokens and source state model | Drawing selection, anchors, style dialog, object tree and notifications never cover price/time labels or each other at listed desktop/tablet/mobile sizes; keyboard focus returns to initiating control after close. |
| OK-012 | P1 | KlineScript, worker boundary, docs | Security review and explicit host contract | Documented untrusted-script example runs only behind a host-controlled Worker/process with hard timeout and memory limits; cancellation tests prove bounded shutdown; core synchronous execution remains clearly labeled. |
| OK-013 | P2 | `src/index.ts`, docs, `package.json` exports | Owner-approved API/stability policy and release gate | Stable public subpaths have declarations and installed consumer tests; importing a stable subpath does not pull private Studio modules; core root export snapshot remains backward compatible. |
| OK-014 | P2 | `src/indicators/`, docs, Studio indicator UI | Indicator calculation reference coverage | Catalog lists parameters, output/pane shape, source requirements and warmup behavior for all 17 definitions; reference tests cover each output and edge cases; missing studies are planned rather than implied. |
| OK-015 | P2 | `src/drawings/geometry.ts`, draw engine and UI | OK-003 scene coordinates | Geometry/projection/model behavior is separated into independently tested modules; every drawing definition has deterministic add/select/move/scale/serialize/restore coverage; 1,000 drawings maintain ≤16.7 ms p95 pan frame on baseline host. |
| OK-016 | P2 | Research, optimization, portfolio, alerts, replay workers | Common job lifecycle contract | All long-running research jobs expose progress, cancellation, terminal state, deterministic input provenance and worker cleanup; tests cover cancellation under large fixture and replay causality. |
| OK-017 | P2 | `src/trading-calendar.ts`, `src/corporate-actions.ts`, docs | Provider/data provenance review | Every sample vs authoritative data distinction is surfaced in APIs and UI; imported calendar/action fixtures include source, version, timezone, effective range and tests; no implicit adjustments alter raw bars. |
| OK-018 | P2 | Accessibility and localization across core/React/Widget/Studio/Terminal | UI structure stabilizes | Automated accessibility scan has zero serious/critical findings on representative desktop/mobile states; keyboard-only chart and dialogs are documented; one screen-reader review and RTL capture are recorded. |
| OK-019 | P2 | `examples/vanilla/`, theme and example styles | OK-007 | Vanilla example uses available height at all four requested viewports; each indicator pane has a discoverable title/color/value readout; screenshots show no clipping, axis collision or blank lower region. |
| OK-020 | P3 | benchmark scripts / evidence | Stable benchmark environment | Add repeated warm/cold runs, p50/p95 completed-paint metrics, full page/renderer memory teardown, dense indicator scenarios, and input traces; report the environment and measurement boundary with every result before making performance claims. |
| OK-021 | BLOCKED | Root license, `NOTICE`, provenance and release readiness docs | Owner/legal/policy decision | Owner explicitly adopts distribution terms and completes the existing provenance/NOTICE/security/release gates; only then may a preview/public package claim be reconsidered. No audit task changes licensing policy. |
| OK-022 | P1 | `src/indicators/`, `src/chart.ts`, `src/renderer/canvas-renderer.ts` | Stable dense-indicator benchmark and CPU/heap profiles | With the same 920×560 deterministic fixture, add all 17 built-ins over 100k bars/four panes within 1,000 ms total and flush the first completed render within 50 ms after calculation; output values match reference calculations and heap is bounded with explicit disposal. |

## Suggested sequencing

1. OK-001 was resolved with the Task 02 browser diagnostic harness fix. OK-002 is resolved and browser-verified by Task 03.
2. **OK-003 — RESOLVED in Task 04.** The internal renderer port and Canvas2D composition boundary are implemented and covered by focused unit/browser tests; the public API remains unchanged.
3. Fix the Studio/Widget presentation and mobile compatibility after the owner accepts the visual findings.
4. Address dense-series and correction-update performance against recorded baselines.
5. Treat package, license, CI and accessibility gates as explicit release decisions, not chart feature work.

## Task 03 status update

- **OK-002 — RESOLVED.** The Next.js example now creates the two-chart layout before loading each chart through the supported local `Datafeed` contract. The regression at `tests/react-browser/widget-integration.spec.ts` verifies actual per-chart candle counts and confirmed identities; Load, Enter, repeated requests, rapid symbol/timeframe changes, unsupported symbols, empty data, feed errors, recovery, active-chart selection, and Strict Mode cleanup pass in Chromium production. Historical screenshots and diagnostic output are retained in the private audit archive.
- No Widget or core public API was changed. A separate unrelated Studio browser-suite failure is recorded in the Task 03 delivery report and was not folded into this item.

## Task 04 status update

- **OK-003 — RESOLVED.** `Chart` now depends on the internal `ChartRenderer` contract and the renderer factory composition boundary. Canvas2D remains the default. Shared coordinates, revisioned scene inputs, a per-chart scheduler, and a test renderer seam are covered by renderer unit/browser tests. API snapshot and package-consumer checks passed. Browser screenshots from the same deterministic Chromium states matched the starting baseline pixel-for-pixel at desktop and narrow viewport sizes.
- **OK-008 — PARTIAL.** The default Chromium suite now runs at four workers, based on the Task 03.1 finding of 12 startup/module-load failures at 12 workers and a clean desktop run at four. Task 04 Chromium verification passed 84 tests with four existing skips. Compatibility projects were attempted: Firefox, WebKit, and mobile Safari could not launch because their Playwright browser executables are absent on the host; mobile Chrome retained the nine Task 02 failures. No coverage was removed, no retries or timeouts were increased, and no new skips were added. Provisioned-browser compatibility and two clean multi-browser runs remain outstanding.
- OK-005, OK-006, and OK-022 remain separate performance backlog items. Task 04 recorded matched baseline/current renderer benchmark observations but did not change calculation, Heikin-Ashi, dense-indicator, or historical-correction algorithms.

## Task 05 status update

- **OK-003 — RESOLVED; WebGL2 composition implemented.** The internal renderer port now has an opt-in WebGL2 series layer, Canvas2D backdrop/foreground composition, same-host Canvas2D fallback, internal `canvas2d`/`webgl2`/`auto` selection, and diagnostics. Canvas2D remains the unchanged consumer default. `Chart` remains behind `ChartRenderer`; no public renderer API or protected API snapshot changed.
- **GPU coverage — IMPLEMENTED with documented boundaries.** Candlestick, hollow candlestick, OHLC, Heikin-Ashi, line, area, baseline, volume, histogram, and indicator bands have GPU geometry coverage. Text, indicator labels, axes, current-price labels, drawings, selection handles, plugin overlays, crosshair, and tooltips are composited by Canvas2D. Unsupported context, shader, color, or geometry combinations use full Canvas2D fallback. Focused Chromium tests cover all listed series and the hybrid layer order.
- **Failure lifecycle — VERIFIED in Chromium.** Browser tests trigger actual loss with `WEBGL_lose_context`, update and restore the latest scene, force shader recreation failure and fallback, destroy a lost chart, and exercise a four-context cap with independent charts. Context restoration and failed recovery preserve the interaction wrapper. Contexts beyond the cap fall back independently.
- **Performance — MEASURED with limits.** Repeated 10k/100k runs record p50/p95 action-to-next-rAF, not completed GPU time. Firefox 157 reported an AMD renderer class and the host GLX device is an accelerated AMD GPU; Chromium 158 headless ran SwiftShader. At 100k pan/zoom, the observed figures were 40/45 ms Canvas2D vs 18/23 ms WebGL2 on Firefox, and 34.2/36.0 vs 19.8/22.2 ms in Chromium software WebGL. The browsers are not comparable to each other. Crosshair stayed near one frame; historical corrections were mixed; WebGL's 1,000 drawing setup was slower in the Chromium software run. Chromium heap samples did not decrease after destroy and Firefox exposed no heap samples, so memory improvement is not claimed. One million candles were not tested. See `docs/architecture/renderer-architecture.md` and external artifacts under `/tmp/openkline-task05/`.
- **Visual evidence — CAPTURED.** Canvas2D/WebGL2 and fallback screenshots use the same fixture dimensions/data; 22 scenarios produced 43 captures, including chart styles, both themes, DPR 2, dense data, RTL, narrow layout, crosshair, context restoration, and unavailable-WebGL fallback. All paired dimensions matched. Pixel differences remained small and concentrated in rasterization/anti-aliasing; no missing layer or material alignment defect was found in the inspected scenarios.
- **OK-008 — STILL PARTIAL.** The four-worker Chromium configuration is unchanged. The focused GPU/lab browser suite passed 9/9 in Chromium, Firefox, and Mobile Chrome; the unit suite passed 483/483. Full Chromium passed 93 tests with four existing skips; Firefox passed 90 with six skips; the React Firefox compatibility project passed 83. The mobile-chrome full project passed 72, skipped 13, and failed 11 chart workbench visual/shell cases; Task 02 recorded nine mobile failures, so mobile compatibility remains separate and open. WebKit and mobile Safari could not launch because host `libicu74` and `libflite1` dependencies are missing; physical devices remain unverified. The renderer/React test servers accept `OPENKLINE_TEST_PORT` (default base 4173) to avoid shared-port collisions; the full desktop suite passed on a free port while other local workspaces owned the defaults.
- **OK-020 — PARTIAL.** A repeatable WebGL benchmark and screenshot evidence scripts now exist, with environment and metric caveats. Completed GPU-frame timing, stable memory teardown measures, one-million-candle runs, and representative physical-device runs remain outstanding. OK-005, OK-006, and OK-022 remain separate optimization work; no calculation or historical-correction optimization was folded into Task 05.

## Task 06 status update

Task 06 started from `90015a599e15de534c2df6c10695ea53debf53e3` on `staging`. It adds store revisions/range summaries, safe synchronous incremental built-in indicator calculation for append/latest replacement, full-recompute invalidation for historical corrections, and display-only LOD shared across Canvas2D and WebGL2. Detailed implementation and same-host performance measurements are in `docs/architecture/renderer-architecture.md` and `docs/audits/openkline-improvement/07-task-06-high-scale-performance.md`.

- **OK-005 — PARTIAL.** Candle, Heikin-Ashi, point, line-like, band, volume and histogram display paths now use pixel-bucket LOD. A 100k Canvas2D dense run reduced volume/histogram `fillRect` calls during navigation from about 99,001 to 3,394 while retaining extrema and style-specific values. 100k Heikin-Ashi fit/navigation remained about 33 ms in this headless harness, so the one-frame objective is not met. No source or analytical values are changed by LOD.
- **OK-006 — PARTIAL.** Append/latest replacement updates store blocks and built-in indicator state without cloning/recalculating the complete existing series. Historical corrections preserve full reference semantics. In the 1200×620 Chromium benchmark, five 100k chart-level corrections took 474.6 ms p50/489.3 ms p95 in Canvas2D and 357.3/371.0 ms in the software-WebGL hybrid, above 250 ms. Chart-level chronological append measured 32.4 ms Canvas2D / 12.5 ms software WebGL2 p50 with two built-in indicators present; this does not isolate store mutation and misses the 5 ms target.
- **OK-015 — PARTIAL.** Drawing-only invalidation now avoids GPU series geometry rebuild/upload. On the verified 1,000-drawing benchmark, Canvas2D pan was 16.6/17.1 ms p50/p95; software WebGL2 was 16.5/45.2 ms with a noisy p95. The p95 objective is not met consistently, and hit testing still scans drawing candidates without a spatial index.
- **OK-020 — PARTIAL, evidence extended.** Reproducible baseline/final scripts now cover 10k, 100k and 1m data, all 17 built-ins, drawing-heavy and four-chart scenarios, warmup, p50/p95, next-rAF and synchronous operation timings, renderer/context/canvas teardown counts, and visual evidence. The 1m dataset loaded and remained interactive, but pan exceeded a frame and the run reached about 1.8 GB process RSS. Browser `performance.memory` does not prove retained JS heap or GPU memory; completed GPU timing and physical-device results remain outstanding.
- **OK-022 — PARTIAL.** Reference-equivalence tests cover incremental append/replacement and full correction invalidation across built-ins. Adding all 17 indicators over 100k measured 1,248.0 ms Canvas2D and 1,679.4 ms software WebGL2, above the 1,000 ms target. First-indicator next-frame measurements were 15.9/16.7 ms, under the 50 ms target. Indicator calculation remains CPU-side.
- **Browser compatibility — unchanged from the Task 06 baseline.** At starting commit `90015a5`, the full four-worker Mobile Chrome project had 97 tests (75 passed, 13 skipped, 9 failed). The final project had 100 tests (78 passed, 13 skipped, the same 9 failed); the three additional Task 06 browser cases passed. The nine exact failures are the two Chart Workbench visual/shell cases plus seven drawing/shell/settings cases. The one-worker 20-case Workbench suite also reproduced the same seven common failures at both revisions. The full four-browser compatibility command reported 172 passed, 19 skipped and 209 failed: the nine Mobile Chrome failures plus 200 WebKit/Mobile Safari launch failures because host `libicu74` and `libflite1` are missing. Firefox and focused renderer cases passed. Task 05's historical count of 11 remains recorded above and is not recast as a Task 06 regression or resolution.
- **Lifecycle follow-up — FIXED AND TESTED.** Confirmed latest-theme fallback and latest-crosshair caching defects are covered by focused browser tests. Actual context restoration now replays one complete newest scene after narrow overlay updates, avoiding the duplicate hybrid/WebGL restore render. Drawing-only updates also avoid full GPU series preparation. The stable accessible interaction wrapper remains the same through fallback/recovery.

## Task 09 status update

- **History reconciliation — VERIFIED.** The cleaned historical equivalent of the former `main` tip is `0c87e7e6fa851f475ee656dfd4a5f711262180f9`, and it is an ancestor of `staging`. Current reachable `main` and `staging` history was scanned with the prior private pattern set: 6,818 objects, zero matching blobs or commit/tag objects. Recovery bundle and checksum remain in the private Task 09 evidence directory.
- **OK-007 — PARTIAL, component reuse expanded.** Workbench and Next load shared tokens, component, and icon CSS; Widget uses the shared button factory and registry icons; Studio and Terminal drawing catalogs consume shared field/menu primitives and shared icons. Updated Chromium suites confirm these covered surfaces. Adoption and interaction coverage are not equivalent in every mode; WebKit and Mobile Safari remain unavailable on this host.
- **OK-011 — PARTIAL.** The drawing toolbar now exposes canonical categories, search, favorites/recents, and tool help in the retained drawing surfaces. Workbench has menu and selected-object screenshots at desktop, plus high-DPI mobile workflow coverage at 390×844 and viewport checks at 320×568. Mobile tool-selection feedback no longer adds a redundant toast over the chart, the floating toolbar retains its tool name, and its trailing controls are verified by horizontal scrolling. Object tree virtualization, complete overlay-collision validation, and every requested size/backend/RTL combination remain open.
- **OK-015 — PARTIAL.** A revision-invalidated topmost drawing-order cache removes repeated defensive cloning and sorting from hit tests. Deterministic reference comparison passed for distributed/offscreen and dense-overlap scenarios at 100, 1,000 and 5,000 drawings. At 1,000 drawings, hit-test p95 was 0.0395 ms versus 0.2377 ms on the previous snapshot path (distributed/offscreen), but real Canvas2D pan p95 measured 17.1 ms and remains above the 16.7 ms objective. Hit testing still scans candidates; geometry caching and a spatial index were not introduced.
- **OK-018 — PARTIAL.** Current Chromium suites passed 101 core browser cases (4 skips), 85 React cases, and 2 Next production cases. Full Firefox core passed 99 (6 skipped) and React Firefox passed 83. Mobile Chrome had 87 passes, 17 skips, and one local `ERR_NETWORK_CHANGED`; the exact failed Widget test passed alone, and focused drawing/responsive mobile cases passed. WebKit and Mobile Safari could not launch because host `libicu74` and `libflite1` are missing. Automated axe, keyboard/focus, contrast, RTL, and responsive checks ran; no physical-device or screen-reader review was done.
- **Drawing catalog — 96 canonical definitions, 3 aliases.** Shared menus and the icon gallery derive identity and anchor counts from built-in definitions. Focused geometry references cover representative families; the matrix does not claim specialized interaction coverage for every definition. See `docs/audits/drawing-tool-coverage.md` and `docs/architecture/drawing-engine.md`.
- **Commercial and release gates — unchanged.** No third-party icon runtime was added. This work does not adopt a root license or clear commercial redistribution; no package was published and no release was created.

## Task 09.1 status update

The detailed before/after matrix, fresh benchmark method, implementation
boundaries, screenshots and browser blockers are in
[`10-task-09-1-hardening-closure.md`](10-task-09-1-hardening-closure.md).
No relevant backlog item is marked resolved by Task 09.1.

- **OK-005 — PARTIAL.** Exact Heikin-Ashi derived cache updates reduced the
  matched 100k append p50/p95 from 10.7/24.8 ms to 3.4/9.4 ms and latest
  replacement from 6.4/8.1 ms to 3.0/4.2 ms. The same dense harness still
  measured fit/navigation at about 33 ms; the one-frame target remains open.
- **OK-006 — PARTIAL.** A built-in correction checkpoint and suffix replay
  reduced the 100k five-correction fixture from 2,659.6 ms to 321.0 ms, still
  above the 250 ms target. The separate single-correction p50 was 62.8 ms in
  Canvas2D and 40.3 ms in software WebGL2; Canvas2D remains above 50 ms.
- **OK-022 — PARTIAL.** Monotonic rolling extrema and removal of a redundant
  built-in output clone reduced all-17-indicator add time from 1,127.0 to
  750.7 ms in Canvas2D and from 1,592.6 to 1,176.3 ms in software WebGL2. The
  latter remains above the 1,000 ms target. Public result copies remain
  defensive and custom calculations retain their copy/reference path.
- **OK-020 — PARTIAL.** Correction p50/p95 instrumentation and a guaranteed
  no-hit drawing benchmark were added. Timer boundaries are synchronous or
  action-to-next-rAF, not completed paint or GPU time. Memory-retainer slopes
  remain suspicious and unproven; the one-million run shows no material
  browser heap-proxy change.
- **OK-015 — PARTIAL.** Reference-equivalent drawing hit tests cover distributed,
  overlapping and worst-case no-hit queries at 100, 1,000 and 5,000 drawings.
  The candidate scan is linear and the 1,000-drawing Canvas2D pan p95 remains
  above 16.7 ms. Per-tool drawing semantic and interaction coverage remains
  incomplete.
- **OK-004, OK-007, OK-010, OK-011, and OK-019 — OPEN/PARTIAL.** Existing
  screenshots and browser tests were re-reviewed, but no broader UI migration
  or layout redesign was performed. Complete exact-viewport acceptance for
  Studio and vanilla, all-surface component adoption, physical Widget devices,
  full overlay-collision states, and Object Tree scaling remain outstanding.
- **OK-008 and OK-018 — ENVIRONMENT-BLOCKED/PARTIAL.** Two consecutive
  Firefox/Mobile Chrome core compatibility runs passed with 187 passes and 23
  expected skips each. WebKit and Mobile Safari could not launch because the
  host lacks `libicu74` and `libflite1`; no physical-device or screen-reader
  verification was done. Automated axe/contrast/focus/keyboard checks passed
  in the available Chromium suites but do not establish WCAG conformance.

## Task 09.2 status update

The ordered implementation, closure matrix, measurements, browser failures and
remaining criteria are in
[`11-task-09-2-outstanding-closure.md`](11-task-09-2-outstanding-closure.md).
Task 09.2 did not start Task 10 and does not mark the broad backlog closed.

- **Object Tree — PARTIAL.** A shared framework-neutral `VirtualList` now
  powers Workbench, Studio and Widget object lists. Stable identity, bounded
  visible rows, selection reveal, focus, keyboard handling and scroll anchoring
  are implemented. The 100/1,000/5,000 synthetic drawing-row run used 14–19
  rows and 31 DOM descendants; full app-level 5,000-object and all cross-surface
  group/ownership interaction scenarios are not asserted in one browser test.
- **OK-015 — PARTIAL.** All 96 canonical definitions have an individual
  deterministic shared lifecycle case and all are created through the browser
  catalog workflow. Specialist formula/reference coverage and all backend,
  pane, scale, RTL and DPR combinations remain uneven. Drawing hit-test
  reference matches remain correct through 5,000 objects; linear no-hit p95
  was 0.0771 ms at 1,000 and 0.7698 ms at 5,000, so no spatial index was
  retained. Canvas2D 1,000-object pan p95 measured 16.7 ms in one run.
- **OK-004/007/010/011/019 — PARTIAL.** Studio chart-first desktop/mobile,
  Vanilla indicator labels/values, Widget narrow controls, shared list use and
  drawing focus behavior were corrected or verified. The Workbench toast can
  still overlap the lower time-axis region. Vanilla edge labels are now clamped
  inside the pane and adjacent duplicate date labels are suppressed; 390px
  keeps the three legend cards above the fold, while 320px preserves 460px of
  chart height and allows vertical scrolling. Widget physical-device input is
  not verified, and complete all-surface shared component/state parity remains
  open.
- **OK-005 — PARTIAL.** Current 100k HA synchronous preparation was about
  1.3–1.8 ms, but input-to-next-rAF p95 was 18.3 ms and second-rAF about
  33.4 ms. Immutable array copying and exact recursive suffix propagation
  remain. No structural-sharing representation was adopted because published
  snapshots must remain immutable and no measured implementation established a
  safe compatibility improvement.
- **OK-006 — PARTIAL.** Current five-correction p95 was 321.6 ms Canvas2D and
  216.0 ms software WebGL2. The Canvas2D target and chart-level append target
  remain open. Public correction calls remain synchronous and propagate exact
  recursive changes; a new batch API was not added.
- **OK-022 — PARTIAL; current workload target met.** Current all-17 calculation
  and add total was 774.4 ms Canvas2D and 758.4 ms software WebGL2. WebGL pane
  reuse avoids rebuilding unchanged panes. The current first-indicator
  next-rAF was 15.3 ms; all-indicator next-rAF was 73.2/133.6 ms. Completed
  paint and GPU completion were unavailable, and the Chromium versions differ
  from the Task 09.1 reference.
- **OK-020 — PARTIAL.** Dense and high-scale runs cover 10k/100k/1m, plus
  one/two/four charts and drawing-list sizes. One-million input-to-next-rAF
  p95 was about 17 ms, with a 385 ms long task and 335 ms TBT. Browser heap
  proxies are not RSS or GPU memory. Studio After-New and replacement-empty
  slopes measured 0.888 and 1.022 MB/cycle. Captured V8 snapshots showed the
  expected two/five canvas elements strongly rooted through active one/four
  panel DOM; no extra detached chart canvas appeared in these snapshots. The
  non-canvas heap slope remains unexplained and is not described as a fixed
  memory leak.
- **OK-008/018 — PARTIAL/ENVIRONMENT-BLOCKED.** Managed Chromium and Firefox
  user-space binaries were used. Available browser assertions passed apart
  from preserved `ERR_NETWORK_CHANGED` and an intermittent React Worker
  error; focused cases passed. Full WebKit/Mobile Safari execution is blocked
  before test startup by host `libicu74` and `libflite1`. Physical-device and
  screen-reader checks were not available. No retries, sleeps, skips or
  weakened assertions were added.
- **Release authorization — OWNER-BLOCKED, unchanged.** No new license or
  redistribution clearance was asserted, no package was published and no
  release was created.

## Task 09.3 status update

The focused stabilization work and development gate are recorded in
[`12-task-09-3-final-stabilization.md`](12-task-09-3-final-stabilization.md).
The current classification is:

- **Object Tree — RESOLVED for documented application workloads.** Stable
  React row actions and disabled state are covered; actual drawing collections
  are measured at 100/1,000/5,000 objects in Workbench and 100/1,000 in Widget
  and Studio. Workbench keeps 13 rows/443 Tree DOM nodes at 5,000 objects;
  pointer-only events do not rebuild the Tree.
- **OK-011/OK-019 — PARTIAL.** Workbench toast no longer collides with chart,
  time axis, sidebar or bottom toolbar. The Widget now uses container width for
  a 320px embedded layout, stacks both charts and provides a horizontally
  keyboard-scrollable toolbar. Narrow panel buttons no longer shrink into
  overlapping hit regions; the 320px touch workflow opens Chart settings after
  the preceding drawing panels. Studio mobile panel access remains covered by
  the Task 09.2 improvements. Other overlay/backend/RTL combinations remain
  representative, not exhaustive.
- **Studio memory — PARTIALLY RESOLVED.** Heap snapshots identified the
  `WatchlistModel.idFactory` closure retaining a broad React scope. After
  narrowing the closure, same-state forced-GC slope fell from 0.8727 to 0.0499
  MB/cycle and replacement-empty from 1.0251 to 0.0779 MB/cycle. A small
  residual slope is not declared zero leakage.
- **OK-015 — PARTIAL.** All 96 canonical lifecycle contracts remain covered;
  specialist independent cases now cover Fibonacci/Gann, channel, position,
  measurement, volume-profile and offscreen-ray geometry. No financial formula
  defect was found in the references. Hit-test reference equivalence remains
  intact; no spatial index is justified by current microbenchmarks.
- **OK-005 — PARTIAL.** 100k Heikin-Ashi fit/navigation synchronous work remains
  about 0.1–1.6ms, while input-to-next-rAF is 18.3–19.7ms and second-rAF is
  around 33.4ms. This is near the scheduling/presentation boundary; immutable
  source snapshots remain exact.
- **OK-006 — PARTIAL.** Five 100k corrections measured 316.7/332.1ms
  Canvas2D p50/p95 and 208.0/248.4ms software-WebGL2. Chart append measured
  33.4/37.6ms and 12.9/15.8ms p50/p95 respectively. Both append targets and
  the Canvas2D correction target remain unmet under synchronous API semantics.
- **OK-022 — TARGET MET for the recorded workload; broader item partial.** All
  17 built-ins over 100k/four panes measured 893ms Canvas2D and 818.7ms
  software-WebGL2. First-indicator next-rAF remained below 50ms; completed
  presentation/GPU timing is not claimed.
- **OK-020 — PARTIAL.** 10k/100k/1m high-scale observations include 8 padding
  timestamps beyond requested bars and separate JS heap proxy from RSS. The
  1m observation measured 118.5ms preparation, 260.8ms loading, 428ms longest
  task and 378ms blocking time. It does not establish a matched memory
  reduction or GPU release.
- **OK-008/OK-018 — PARTIAL / ENVIRONMENT-BLOCKED.** Managed Chromium,
  Firefox and Mobile Chrome are available, but full runs still show shell-only
  chart mounts and local navigation failures. After adding an explicit chart
  readiness wait, the latest full managed Chromium run passed 107 tests, had 4
  expected skips, and failed one navigation with `ERR_NETWORK_CHANGED`; the
  corrected OHLC test passed. The latest full React Chromium run passed 87 of
  88, with the remaining alert test opening a “This page couldn’t load” shell.
  The Worker test passed in that full run. The corrected OHLC, Widget
  contrast, and Worker cases have focused passes; the alert-plus-paper
  rerender case was not rerun alone. Two consecutive clean full
  available-browser sequences have not
  been established. WebKit/Mobile Safari cannot start
  without host `libicu74` and `libflite1`; physical-device and screen-reader
  reviews remain external.
- **Development gate — NO-GO.** Do not start Task 10 until full browser
  verification is reliable across two consecutive available-browser runs and
  the owner accepts the unmet synchronous append/correction and drawing-pan
  objectives. Existing commercial release gates remain owner-controlled and
  unchanged.

## Task 10 status update

The Task 09.3 development gate passed before Task 10 feature work. Two
consecutive isolated sequences passed the available supported Chromium,
Firefox and Mobile Chrome suites, including the exact React alert plus
paper-trading rerender scenario and production React coverage. The historical
intermittent failures did not reproduce in those gate runs, so their exact
past root cause is not claimed. A later host Chromium rerun did reproduce one
`ERR_NETWORK_CHANGED` at initial loopback navigation. The same full suite
passed in the pinned isolated Playwright container (109 passed, 4 expected
skips). The host run also left its HTTP server waiting on keep-alive sockets;
the test server now closes those connections on shutdown. The standalone
React alert and paper-trading rerender case and two consecutive full gate
sequences remain clean. WebKit/Mobile Safari, physical-device and
screen-reader coverage remain separately unavailable. The Task 09.3
synchronous correction/append, drawing-heavy frame, dense-data and residual
Studio heap objectives stay open with their original measured targets and
evidence; the owner authorized tracking those items without blocking Task 10.

The implementation and verification matrix is in
[`14-task-10-implementation-and-verification.md`](14-task-10-implementation-and-verification.md).
Task 10 retains an explicit distinction between passing regression gates and
the still-open numerical performance objectives. The new indicator catalog,
rendering-gap correction, pane-height allocation, and experimental style
previews do not close the broader accessibility, visual-surface, or lifecycle
backlog without the corresponding evidence. The compatibility matrix still
has environment/browser-specific failures documented in the Task 10 report.

## Task 11 status update

The implementation and verification matrix is in
[`15-task-11-implementation-and-verification.md`](15-task-11-implementation-and-verification.md).

- **Million-candle indicator memory — TARGET MET for the defined calculation
  workload.** The simultaneous all-29, one-million-candle profile completes
  within `--max-old-space-size=4096` with 3.617 GB retained heap and 4.140 GB
  peak process RSS, matching the Task 11 implementation report. The earlier
  4.082 GB backlog figure has no separate run evidence and was an inconsistent
  stale value, not a second measured run. Output point objects dominate the
  remaining heap. Public
  snapshot clones and chart-side projections were not included, so this is not
  a general chart memory guarantee.
- **Plugin and synchronization ownership — FIXED AND TESTED.** Installation
  generations protect plugin handles, callbacks, resources, and state. Chart
  synchronization registrations use the same stale-cleanup protection. The
  Mobile Chrome same-ID pending-destroy regression passes.
- **Widget and workspace lifecycle — HARDENED.** Chart-slot generations ignore
  late requests and replay/storage results after replacement or destruction.
  Workspace structure is validated before live mutation; apply-stage rollback
  across arbitrary host side effects remains best effort.
- **OK-008/OK-018 — AVAILABLE BROWSER MATRIX PASSED WITH EXPLICIT LIMITS.** The
  pinned Core compatibility run passed 420 cases with 64 skipped and no
  failures. Eleven skips identify Firefox environments without WebGL2; actual
  Firefox WebGL2 rendering is not claimed. The React matrix passed 439 with
  one expected skip. Physical devices and screen readers remain unverified.
- **OK-005, OK-006, and OK-020 — STILL PARTIAL.** Task 09 Canvas2D correction,
  chronological append, software-WebGL drawing-heavy frame, broader dense
  chart, and Studio residual heap targets remain open with their original
  measurements. Completing indicator calculation under the Node heap limit
  does not close browser or renderer memory work.
- **Widget distribution — OWNER REVIEW.** A separate optional Widget package
  is proposed, but the Widget entry remains internal and absent from protected
  exports. No stable API or release claim is made.
- **Commercial and release gates — unchanged.** No package was published and
  no release or commercial redistribution clearance was asserted.

## Task 12 status update

The application work, compatibility matrix, measured limitations, and
visual-evidence manifest are in
[`16-task-12-implementation-and-verification.md`](16-task-12-implementation-and-verification.md).

- **29-indicator initial one-million workload — TARGET MET for the defined
  calculation-only case.** At `--max-old-space-size=4096`, the instances remain
  alive with 42 million points, about 3.617 GB retained JavaScript heap, and
  4.140 GB peak process RSS. The previous 4.082 GB backlog value had no
  separate recorded run and is reconciled as stale; 4.140 GB is the value in
  the Task 11 benchmark report.
- **One-million mutation headroom — OPEN.** With all 29 instances alive, a
  matched latest-replacement run completed SMA, EMA, and RSI, then exhausted
  the Node heap during MACD replacement. The final diagnostic sample was
  3.683 GB heap / 4.166 GB RSS after incremental calculation. The same
  replacement succeeds for MACD alone, so this does not indicate a MACD
  formula failure. The 42 million output-point objects dominate retained
  memory; the current shared copy-on-write revision copies candle-reference
  and timestamp arrays once for a common mutation. Public snapshots and chart
  projections were not materialized. A columnar internal result representation
  with lazy defensive public snapshots is the next measured architecture
  proposal; it has not been implemented.
- **Studio and Terminal application integration — PARTIAL.** Terminal now
  exposes the 29 built-ins through a searchable metadata-driven explorer,
  per-instance settings, output styling, Object Tree actions, and workspace
  restore. Studio keeps a compact registry-backed picker and existing advanced
  research workflows. The English application shells do not yet offer a
  complete RTL presentation control; Widget's direction option remains
  available through its host configuration.
- **Mobile and application lifecycle — VERIFIED WITH LIMITS.** Pinned
  Chromium, Firefox, WebKit, Mobile Chrome, and Mobile Safari emulation
  matrices passed with their recorded skips. A 10,000-symbol synthetic
  watchlist kept 30 rows in the DOM and reported no horizontal overflow.
  Physical mobile devices and screen readers were not available.
- **Task 13 pre-12.1 recommendation — SUPERSEDED.** The one-million mutation
  memory objective was resolved by Task 12.1's compact representation. See the
  Task 13 status below for package-specific verification and release limits.


## Task 12.1 status update

The implementation, controlled mutation matrix, browser results, and visual
evidence are recorded in
[`17-task-12-1-implementation-and-verification.md`](17-task-12-1-implementation-and-verification.md).

- **One-million all-29 mutation headroom — RESOLVED for the measured Node
  calculation and mutation scenarios.** The matched all-29 workload retains
  42 million output points at about 338 MB JS heap + 356 MB external memory;
  maximum peak RSS was 2.521 GB across the captured 99-case matrix, during
  parameter replacement.
  `arrayBuffers` is part of external memory, not an additional total. This
  result does not guarantee that retaining many full public snapshots or
  projecting every output into multiple chart instances fits the same budget.
- **Mutation OOM diagnosis — PREVIOUS FAILURE NOT REPRODUCED.** Minimally
  instrumented all-29 replacement, append, historical correction, insertion,
  and mixed scenarios completed. A matched verbose latest-replacement run
  completed in 526 ms with 2.080 GB peak RSS; its minimally instrumented run
  took 572 ms and reached 2.095 GB. Verbose output keeps the final instance's
  compact point views live through the disposal sample, leaving 18.1 MB
  external memory versus 2.0 MB in the minimally instrumented profile. This
  does not support blaming instrumentation for the old OOM. The failure came
  from the object-heavy retained result set leaving too little headroom for
  mutation allocations; current compact runs no longer reproduce it. The Task
  12 MACD-specific failure is not evidence of a MACD numerical defect. Raw
  final matrices are retained outside the repository at
  `/home/akira/.cache/openkline-task12.1/matrix-final-all.jsonl` and
  `/home/akira/.cache/openkline-task12.1/matrix-final-expanded29-1m-verbose-replacement.jsonl`.
- **Renderer integration — IMPROVED, broader render objectives OPEN.** Chart
  projection reads compact built-in columns without allocating an intermediate
  point object per stored result. Canvas2D correction/append, WebGL upload,
  drawing-heavy frame, and dense navigation objectives retain their original
  measurements and remain separately tracked.
- **Studio and Terminal lifecycle — VERIFIED WITH RESIDUAL OBSERVATION.** The
  50-cycle Studio retainer run reports a 0.024 MB/cycle post-restore heap
  slope, zero idle-control slope, and stable panel/canvas counts. Full page
  teardown returned 4,001 DOM nodes and 679 listeners to 4 nodes and 0
  listeners. A smaller positive panel-lifecycle slope remains tracked; this
  evidence is not a zero-leak claim. Terminal production stress passed for
  10,000 synthetic instruments with 17 mounted rows and no horizontal
  overflow.
- **Browser compatibility — PARTIAL, NO NEW PRODUCT FAILURE CONFIRMED.** The
  final React Chromium/Firefox/Mobile Chrome run had 293 passes and one
  Chromium loopback `ERR_NETWORK_CHANGED`; the exact paper-trading test passed
  in isolation. Core Chromium had one renderer-lab mount-readiness timeout;
  that case passed alone. Core Firefox and Mobile Chrome suites passed with
  their recorded skips. WebKit/Mobile Safari could not launch because host
  `libicu74` and `libflite1` are unavailable. A clean consecutive complete
  browser matrix is not claimed.
- **Studio, Terminal, and Workbench RTL / trusted plugin panels — IMPLEMENTED.**
  Persian changes Studio and Terminal application-shell direction and primary
  copy; Workbench separately configures interface and chart time direction.
  Chart direction remains independent from text direction. Plugin panels use
  only host-bundled first-party definitions and target the active chart. No
  workspace schema or public export changes are made.
- **Task 13 — GO for owner-reviewed distribution boundary work, not release.**
  The all-29 mutation OOM is closed for the measured matrix. Browser failures,
  compatibility skips, external device/screen-reader limits, and chart
  projection/rendering memory remain explicitly tracked. No package or
  commercial clearance claim is made.

## Task 13 status update

The candidate package boundaries, local framework examples, tarball consumer
verification, and compatibility results are recorded in
[`18-task-13-implementation-and-verification.md`](18-task-13-implementation-and-verification.md).

- **Core and React package compatibility — PRESERVED.** Core's protected root
  exports and zero runtime dependencies remain unchanged. The React adapter
  keeps its existing exports and now declares the React types peer required by
  its declarations. Core plus React and React 18/19 consumer checks use local
  tarballs.
- **Widget package — EXPERIMENTAL, OWNER REVIEW REQUIRED.** A thin unpublished
  `@openkline/widget` candidate forwards the existing controller through the
  additive `openkline/experimental/widget` bridge. Its CSS entry is explicit,
  scoped, and marked as a side effect. No stable API or registry namespace is
  claimed.
- **Framework integrations — IMPLEMENTED LOCALLY.** Vanilla, TypeScript,
  React, Next.js, Vue, Nuxt, Svelte, and Angular examples have independent
  manifests and lockfiles. Production builds and the deterministic Chromium
  lifecycle workflow passed. Separate Vue/Svelte/Angular adapter packages are
  not justified by these examples.
- **Worker portability — PARTIAL.** All four Worker files are packaged and
  KlineScript was executed from an installed tarball in a browser. Backtest,
  portfolio-backtest, and screener Worker operations from installed archives,
  plus nested-base-path behavior, still need direct consumer verification.
- **Browser compatibility — FULL PROJECT SHARDS PASS.** The complete React
  project matrix passed 489 with one existing WebKit-specific skip and no
  failures. Core compatibility project shards passed 426 with 66 existing
  capability/project-specific skips and no failures. The earlier combined
  runs recorded transient loopback failures. A repository-scoped Git safe
  directory fixed the build-manifest mismatch in the isolated container.
- **Task 14 — NO-GO for publication or stable Widget API adoption.** Close the
  remaining packaged Worker and nested-base-path checks, review candidate
  declarations and existing licensing gates, and collect any owner approvals
  before a release recommendation. Browser compatibility project shards are
  complete with the documented existing skips. No packages were published and
  no release was created.

## Task 14 status update

Task 14 evidence is recorded in
[`19-task-14-implementation-and-verification.md`](19-task-14-implementation-and-verification.md).

- **Local package boundaries — VERIFIED.** Clean tarball consumers executed all
  four packaged Worker families (KlineScript, backtesting, portfolio
  backtesting, screening), including repeated results, independent references,
  error propagation, cancellation where supported, and termination. The
  React/Vite Worker consumer and packaged Next consumer also mounted below
  `/products/charts/openkline/`. Archive SHA-256 values and sizes are in the
  Task 14 report. Artifacts remain local and unpublished.
- **Documentation app — COMPLETE for the local static candidate.** The app has
  32 documentation routes, an API index generated from 1,155 Core root
  exports, 35 interactive example routes, search, Persian RTL, and a real
  chart-first Playground. Root and two nested base paths, route refresh,
  static assets, generated templates, and browser/accessibility checks pass.
  `npm run docs:dev` is the local review command. Publication and hosted
  deployment remain separate decisions.
- **Framework examples — VERIFIED in Chromium.** Vanilla JavaScript,
  TypeScript, React, Vue, Nuxt, Svelte, and Angular all mounted a real chart,
  exercised indicator/drawing/theme controls, received a deterministic update,
  resized to a mobile viewport, and reported no browser errors. Vite, Nuxt,
  and Angular test caches are isolated outside the source examples.
- **API reference and generated code — VERIFIED within stated boundaries.**
  The generated API index covers the current protected root exports and
  declaration signatures. The eight framework templates compile syntactically
  in the example checks and use consumer-facing package imports. They do not
  establish package publication or support beyond the recorded local consumer
  matrix.
- **Browser compatibility — PARTIAL / HOST-BLOCKED.** The Core and React
  aggregate compatibility commands ran available Firefox and Mobile Chrome
  coverage. WebKit and Mobile Safari emulation could not start because this
  host lacks `libicu74` and `libflite1`; system packages were not changed. The
  React aggregate had one transient Next chunk request failure; the exact
  Indicator Explorer case passed by itself on a fresh isolated port. A fully
  clean five-project aggregate is not claimed. Physical-device and
  screen-reader verification remain unavailable.
- **Performance — PARTIAL.** Static docs chunk measurements and the 35-route,
  mobile viewport, lazy-preview, and disposal checks are recorded in the Task
  14 report. The main Core engine chunk remains large; no broad bundle split or
  unverified performance target is claimed. Existing synchronous correction,
  append, dense-navigation, and drawing-heavy objectives remain tracked.
- **Task 15 development — GO for independent development work.** This does not
  authorize publication, stable adoption of the experimental Widget API,
  commercial redistribution, or hosted deployment. Owner-controlled license,
  provenance, package release, and deployment decisions stay open.

## Task 15 status update

Implementation and verification details are recorded in
[`20-task-15-implementation-and-verification.md`](20-task-15-implementation-and-verification.md).

- **Time-aligned display styles — PARTIAL.** The private experimental renderer
  path supports Step Line, Line with Markers, High-Low, High-Low-Close, Price
  Columns, and a time-aligned relative-volume Equivolume preview. Canvas2D is
  the reviewed visual path; shared WebGL2 geometry is unit-tested. Workbench
  exposes Step Line and High-Low and the docs Playground exposes all six.
  Widget, Terminal, formal Workspace persistence, variable-width hit testing,
  and a dedicated WebGL2 visual matrix remain open.
- **Synthetic-price calculations — PARTIAL.** Renko, Kagi, Line Break, Point
  and Figure, and OHLC-approximated Range Bars have deterministic calculation
  outputs and explicit source-range mappings. Updates rebuild exactly from
  raw source history. They are not integrated with rendering, time/price
  coordinates, hit testing, drawing anchors, replay, indicator inputs, or
  workspace state; they are not complete chart types.
- **Rendering quality — PARTIAL.** Canvas2D physical-pixel alignment and the
  corresponding WebGL geometry styles were added. Chromium and Firefox
  backing-store checks covered DPR 1, 1.25, 1.5, 2, and 3. Native device
  rasterization and per-style real WebGL2 visual comparison remain unverified.
- **Large-load responsiveness — OPEN / REGRESSION SIGNAL.** The Task 14
  one-million-candle Playground observation recorded a 1.220-second long
  task. Task 15 recorded 1.617 seconds in the same documented action-to-
  screenshot workflow, with no completed-paint claim. The stress workload
  remains opt-in and does not have cancellable asynchronous preparation. A
  measured Core async data-preparation design is needed before the requested
  sub-50-ms preparation target is feasible.
- **Verification — PARTIAL.** The final full Chromium run had 123 passes, six
  existing skips, and one intermittent Workbench workspace-menu assertion;
  the exact isolated case passed once, but its cause is unresolved. Firefox
  completed with 121 passes and nine existing skips; Mobile Chrome completed
  with 112 passes and 18 existing project-scoped skips. React Chromium passed
  100 tests, and its Firefox and Mobile Chrome compatibility shards passed 98
  each. WebKit failed at launch because the host lacks `libicu74` and
  `libflite1`; Mobile Safari was not run on the same unavailable runtime.
  These completed shards do not produce a clean aggregate compatibility gate.
- **Task 16 — NO-GO for broad chart-engine work until synthetic integration,
  the compatibility matrix, and the million-candle responsiveness regression
  have an owner-reviewed closure plan.** No stable API, package, release,
  commercial clearance, or hosted deployment is implied.

## Task 15.1 status update

Current implementation and full per-style acceptance matrix are recorded in
[`20-task-15-implementation-and-verification.md`](20-task-15-implementation-and-verification.md).

- **Financial calculations — COMPLETE for the documented experimental
  constructions.** Renko, Kagi, Line Break, Point and Figure, and Range Bars
  now have stateful incremental updates, checkpoint suffix reconstruction,
  replay-prefix reconstruction, source mappings, and differential fixtures.
  Range Bars remain an explicit deterministic OHLC approximation.
- **Interactive synthetic chart slice — PARTIAL.** The Workbench and docs
  Playground use one Canvas2D synthetic chart surface with source timestamp
  readouts, hit testing, pan/zoom, drawings, theme updates, and source-based
  indicator overlays. Renko has a repeated browser interaction test. The other
  synthetic types have interactive docs routes but no dedicated interaction
  matrix.
- **Existing display styles — PARTIAL.** Step Line, Line with Markers,
  High-Low, High-Low-Close, Price Columns, and Equivolume have interactive
  Workbench/Playground and docs surfaces. Equivolume now uses cumulative
  volume-derived widths and inverse hit mapping. Native synthetic WebGL2,
  complete marker interaction, formal Workspace persistence, and one shared
  selector across all five applications remain open.
- **Large-load responsiveness — RECOVERED for the matched Playground
  workflow.** The 1m action-to-screenshot sample is 1,108.4 ms with a 129 ms
  largest main-thread task, compared with Task 14's 1,381.4/1,264 ms and Task
  15's 1,515.5/1,443 ms. The full timing boundary and memory data are in the
  Task 15.1 report and private evidence manifest.
- **Verification — PASS for the measured gates.** Core Chromium passed twice
  at 125 passed/6 existing skips. Core Firefox, WebKit, Mobile Chrome, and
  Mobile Safari passed in the pinned browser container; React compatibility
  passed 489 with one existing skip, its Chromium suite passed 100, and its
  production integration passed 2. Documentation verification passed with 46
  examples and no browser or severe axe errors.
- **Task 16 — NOT STARTED.** The Task 15.1 broad adoption gaps remain. Owner
  review is required for public API promotion, cross-app persistence and
  interaction contracts, commercial redistribution, and any stable adoption.

## Task 15.2 status update

Task 15.2 replaces the Task 15.1 application-integration status below, but it
does not close the broad synthetic-renderer or application-feature matrix.
Implementation and current evidence are recorded in
[`20-task-15-implementation-and-verification.md`](20-task-15-implementation-and-verification.md).

- **Shared chart catalog and selector — PARTIAL.** One exported registry now
  describes the nine existing styles and eleven Task 15 additions. Workbench,
  Widget, Studio, Terminal, and Playground mount the same framework-neutral
  selector and derive available styles from the registry. Settings are
  validated by one schema. Keyboard, RTL, theme, search, favorites, recents,
  and selection behavior share one implementation. App-specific persistence
  and accessibility coverage remain uneven.
- **Presentation architecture — PARTIAL.** `ExperimentalChartPresentation`
  composes the existing Chart style controller, financial engine, display
  domain and synthetic Canvas2D surface. A private WeakMap bridge exposes
  Chart-owned overlay-indicator results to that adapter without widening the
  public Chart API. App components do not calculate synthetic financial
  algorithms. Core remains framework-independent and the root API snapshot is
  unchanged. Standard renderer selection, synthetic GPU geometry, full replay
  coordination and some lifecycle contracts remain separate/incomplete.
- **Application integration — PARTIAL.** All five applications derive style
  identity and selector behavior from the common catalog. Widget, Studio, and
  Terminal use the shared presentation adapter; Workbench and Playground
  directly compose the same calculation, display-domain, and Canvas2D
  rendering classes to preserve their application-owned drawing and replay
  flows. Studio and Terminal route source drawing anchors; Studio binds replay
  prefixes. Widget drawing/edit/replay parity and Terminal/Widget replay-prefix
  coordination remain open. Multi-chart synchronization is source-time based
  where wired; synthetic viewport synchronization and four-domain lifecycle
  stress were not requalified here.
- **Financial calculations — COMPLETE for the existing experimental rules.**
  No transformation algorithm changed in this slice. Task 15.1 differential
  fixtures and mutation benchmarks remain the calculation evidence. Range
  Bars remain an OHLC-path approximation, not tick-exact.
- **Renderer and visual quality — PARTIAL.** All five synthetic types still
  report Canvas2D ownership. Native WebGL2 geometry, GPU context recovery for
  synthetic surfaces, matched Canvas2D/WebGL2 captures, and the complete
  viewport/DPR/theme matrix remain open. One interactive Studio capture was
  inspected at `/home/akira/.local/share/openkline/task15-2/evidence/`.
- **Performance and memory — NOT REQUALIFIED.** The Task 15.1 matched million
  candle figures remain the accepted baseline (1,108.4 ms action-to-screenshot,
  129 ms largest main-thread task). The new selector and app adapters were not
  run through the matched benchmark or Studio retained-memory slope suite.
- **Task 16 — NOT STARTED.**

## Task 15.2 closure update — 2026-12-30

- **Unified chart surface — PARTIAL.** One 20-entry experimental registry and
  one framework-neutral selector now back all five application selectors.
  Widget, Studio, and Terminal compose `ExperimentalChartPresentation`;
  Workbench and Playground share the underlying engine/domain/surface but
  retain their own orchestration. Finish this migration after replay and
  drawing ownership have common contracts.
- **Synthetic replay — PARTIAL.** Studio and Terminal use the Chart replay
  controller and reconstruct causal source prefixes. Studio now supports
  changing standard or synthetic style during replay and restores the selected
  presentation after the canonical replay workspace returns; the Renko-to-Kagi
  transition passed in all five browser projects. Terminal multi-chart replay
  restores the synthetic presentation on exit. Workbench and the docs
  Playground do not yet provide the same all-style replay controls.
- **Rendering — PARTIAL.** Synthetic financial types use the actual Canvas2D
  renderer. Native WebGL2 geometry and synthetic context restoration remain
  unimplemented. Standard time-aligned styles continue through the existing
  Canvas2D/WebGL2 renderer selection; per-style parity qualification is
  incomplete.
- **App coverage — PARTIAL.** Style selection is available in all five hosts.
  Renko is the best-covered vertical slice. Kagi has mixed-domain Terminal
  coverage. Other synthetic styles still need per-style browser contracts for
  values, hit testing, settings, replay, drawings, indicators, persistence,
  and cleanup. The all-96-drawing and all-29-indicator synthetic compatibility
  matrices are still open.
- **Experimental package boundary — IMPROVED.** The six existing subpaths are
  inventoried and remain opt-in. The installed tarball consumer now imports
  all six in Node and a browser and type-checks them under NodeNext and
  Bundler. The root compatibility snapshot and Workspace v1 remain unchanged.
- **Large-data responsiveness — IMPROVED AGAINST MATCHED BASELINE.** The
  latest Documentation Playground million-candle action-to-screenshot is
  1,076.1 ms against 1,108.4 ms in Task 15.1; the largest task is 96 ms
  against 129 ms. The 100k case measured 232 ms with a 153 ms largest task.
  These are Playground loading figures, not synthetic correction
  measurements. Million-candle correction/insertion and Studio retained-heap
  slope still need a matched run.
- **Browser compatibility — React full project shards PASS; remaining Task 15
  matrices PARTIAL.** React Chromium passed 102/102. The pinned Playwright
  1.64.1 container completed Firefox 100/100, WebKit 99 passed/1 existing
  capability skip, Mobile Chrome 100/100, and Mobile Safari emulation 100/100.
  The combined React compatibility result is 399 passed, one skipped, zero
  failed. Core Chromium/Firefox/WebKit/Mobile project results and Task 15
  chart-specific interaction evidence remain separately recorded in the
  implementation report; they are not expanded into an exhaustive
  chart-style-by-feature matrix by these React host results.
- **Owner review — PENDING.** Keep experimental subpaths opt-in. Formal
  Workspace extension, stable API adoption, synthetic GPU scope, and any
  commercial redistribution conclusion remain owner decisions. Task 16 has
  not started.

## Task 15.2 final verification refresh — 2026-12-31

- **Core verification — PASS.** Final `npm run typecheck` and `npm test`
  passed; unit tests reported 580/580. The final full Core Chromium run
  reported 126 passed, six existing skips, and zero failures. This updates
  the earlier in-progress Core count in the Task 15.2 addendum.
- **Closure recommendation — PARTIAL.** The application and selector
  integrations are in place, but native synthetic WebGL2, comprehensive
  persistence and mixed-domain synchronization, exhaustive feature matrices,
  and the million-candle mutation matrix remain unimplemented or unqualified.
  Task 16 remains not started.

## Task 15.3 rendering and overlay update — 2026-12-31

The focused implementation and evidence are recorded in
[`21-task-15-3-rendering-closure.md`](21-task-15-3-rendering-closure.md).
Task 15.3 does not begin Task 15.4 or Task 16.

- **F-001 native synthetic WebGL2 — COMPLETE for opt-in series submission;
  PARTIAL for full shared scene architecture.** Synthetic financial geometry
  now uses `WebGl2Renderer`, the shared context pool, `RenderScheduler`, and
  `WebGlGeometryWriter`. Real Chromium tests submitted geometry for all six
  synthetic/variable-width styles and all five new time-aligned display styles.
  Canvas2D remains default and fallback. Domain-specific viewport, axes,
  coordinate projection, and input handling remain in the synthetic adapter.
- **F-002 drawing projection — COMPLETE; drawing lifecycle matrix — PARTIAL.**
  All 96 canonical definitions projected through seven domains with finite
  geometry, preserved anchors, and hit-test candidates: 672/672 tested,
  672 passed, zero unavailable. One real trend-line drag/select/switch/restore
  flow passed in Chromium. Specialized creation/edit/undo workflows for every
  tool and host/backend combination are not all covered; this is not evidence
  of full 96-tool workflow parity.
- **F-003 indicator copying — COMPLETE for internal live-render projection.**
  The internal adapter adopts read-only output point arrays and copies only
  small wrappers; the public setter remains defensive. Visible display-index
  mapping and per-pane range caches are revision-aware. A browser matrix
  exercised 29 indicators × 7 domains (203 combinations), checked unchanged
  source output, and verified line, band, histogram, pane and crosshair paths.
  GPU rendering remains for financial geometry; supported overlays are
  Canvas2D-composited.
- **F-004 historical insertion — IMPROVED, still linear by design.**
  Presentation and transformation insertion each build one transactional
  candidate array rather than combining two source slices. Affected financial
  suffixes are still recomputed to preserve exact results. At 100k candles,
  all styles used 30 measured samples: early-correction p50 ranged 8.1–15.2
  ms and early-insertion p50 9.6–15.9 ms. At 1m, five-sample p50 early
  correction ranged 63.1–161.6 ms and early insertion 72.2–164.9 ms; no
  constant-time historical-edit claim is made.
- **F-005 shared geometry, interaction and lifecycle — PARTIAL.** Shared
  scheduler, GPU writer, context pool, renderer, drawing painter, display
  domain, and output caches are reused. The synthetic adapter still has its
  own pane/price projection, axis paint, pointer policy, and scene composition.
  A full migration to the standard `RendererScene`/`ChartCoordinates` input
  contract remains outside the completed change.
- **Million-candle memory — BOUNDED IN ISOLATED ENGINE RUNS.** Per-transform
  child processes retained roughly 172–173 MiB JS heap after GC; peak RSS
  ranged from 1.67 GiB (Kagi) to 2.68 GiB (Line Break) under the established
  4096 MiB old-space ceiling. External memory was about 2 MiB and tracked
  ArrayBuffers about 0.13 MiB. These are engine snapshots, not chart/GPU
  memory. Five samples at 1m are small-sample observations.
- **Drawing interaction cost — MEASURED.** With 5,000 drawings and 30 warmed
  samples, projection p50 was 3.8–4.5 ms across seven domains. Hit-test p50
  ranged from 0.064 ms (Renko) to 2.696 ms (Point and Figure); no spatial
  index was added. Every style retained exact source anchors through mapping.
- **Studio retained heap — RECHECKED, SMALL RESIDUAL SLOPE.** The 30-cycle
  production restore run measured 0.0369 MiB/cycle after New and 0.0003
  MiB/cycle idle after forced GC. Panel and canvas counts returned to the
  one/four-panel baselines; full teardown returned DOM listeners and canvas
  counts to zero. The result does not prove zero native/GPU retention.
- **Final verification — PASS with documented partial scope.** `npm test`
  passed 584/584. The pinned-browser Core matrix passed 621 tests with 74
  existing project skips; React passed 499 with one existing skip. Typecheck,
  API, Studio, package, installed consumer, and documentation gates passed.
  The host WebKit attempt lacked two system libraries; the complete browser
  matrix passed in the pinned container. The detailed evidence and remaining
  drawing/indicator/renderer limits are in
  [`21-task-15-3-rendering-closure.md`](21-task-15-3-rendering-closure.md).

## Task 15.4 integrated replay and workspace update — 2026-12-31

The implementation and consolidated acceptance status are recorded in
[`22-task-15-4-integrated-replay-workspace-sync.md`](22-task-15-4-integrated-replay-workspace-sync.md).

- **Source-position replay — IMPLEMENTED.** The shared presentation binds
  Chart replay to source-candle prefixes for Renko, Kagi, Line Break, Point
  and Figure, Range Bars, and Equivolume. All five application hosts expose
  replay controls or an owned API path. Differential prefix, style-switch,
  disposal, and host tests pass.
- **Workspace extension — IMPLEMENTED, PARTIAL COVERAGE.** A validated
  versioned experimental envelope stores chart style state, source replay
  timestamps, and Studio replay-position synchronization without changing
  Workspace v1. All-host import/export, storage-quota, interrupted-restore,
  and every settings persistence path remain open.
- **Mixed-domain replay sync — IMPLEMENTED IN STUDIO.** The active panel
  publishes source timestamps and followers floor them into local source
  history without copying display indices or echoing changes. Four-panel
  standard/Renko/Kagi/Equivolume coverage passes. Cross-host and the complete
  symbol/timeframe/calendar matrix remain open.
- **Drawing and indicator matrices — PARTIAL.** 672 canonical drawing/domain
  command-level lifecycle cases pass; representative real pointer edits pass
  across nonstandard domains. All 29 built-in indicators are individually
  checked across seven domains (203+ output/domain assertions); exhaustive
  every-output mutation and replay coverage remains open.
- **Studio retaining path — UNRESOLVED.** The controlled 30-cycle probe
  retains a roughly 0.43 MiB/cycle post-GC slope on the new/restore path. The
  production heap snapshots show a strong path from `Window` through the
  active DOM timer and deterministic quote-provider callback into the React
  state closure. The one live timer is cleared on full teardown. A diagnostic
  probe verified matching panel, imperative-ref, synchronization, and snapshot
  IDs at 65 checkpoints, ruling out stale entries in those owner maps. Snapshot
  growth still includes generic object/runtime allocations and additional
  chart-handle closures; their exact owner is not isolated, and the timer is
  not proven to cause the slope. No zero-leakage claim is made.
- **Performance — BELOW THE MAIN-THREAD CEILING.** The refreshed one-run
  million-candle Playground measurement is 1,085.9 ms action-to-screenshot
  with a 90 ms largest task, versus Task 15.3's 1,073.9 ms / 99 ms. It is
  within the 250 ms ceiling, 12 ms slower overall, and 9 ms lower for the
  largest task. A separate 100k standard-chart replay sample measured
  multi-indicator random seek p95 at 829.9 ms (four seek targets); this is a
  measured performance issue outside the synthetic sequential-step path. It
  is not a 30-sample distribution.
- **Final gates — PASS.** Typecheck; 584/584 unit tests; API, Studio,
  portability, installed ESM tarball, package dry-run, documentation, and
  five-project pinned Core/React browser matrices pass. Core reported 661
  passed, 74 existing project-specific skips, and zero failures; React
  reported 509 passed, one existing skip, and zero failures. The final Widget
  source-time and Terminal UTC readout regression cases passed 45/45 and 5/5
  across the pinned browser projects. The full Task 15
  closure remains **PARTIAL** because retention, exhaustive overlay/pointer
  interactions, host-wide persistence/synchronization, and full visual parity
  are not all closed. Task 16 has not started.

## Task 15.5 financial replay and data safety — 2027-01-01

The focused implementation and acceptance record is
[`23-task-15-5-financial-replay-data-safety.md`](23-task-15-5-financial-replay-data-safety.md).

- **Source revisions — FIXED FOR THE CONFIRMED STALE-SAME-LENGTH PATH.** An
  internal Chart raw-candle revision now distinguishes authoritative source
  changes from style changes. Presentation sync adopts same-length revisions,
  blocks source mutation during replay, and Widget does not adopt replay
  prefixes as provider data. Controlled replacement/reconnect checks pass.
- **Replay causality — PASS FOR THE TESTED MATRIX.** Two histories with an
  identical prefix and divergent futures compare equal for eight display
  styles at five prefixes (40 cases), including source candles, synthetic
  elements, indicators, visible range, price scale, last price, crosshair,
  and tooltip values.
- **Indicator mutation — PASS FOR CALCULATION/PROJECTION CONTRACT.** The
  29-definition matrix checks all outputs through append, replacement,
  historical correction, insertion, replay prefixes, restore, and eight
  display domains. Negative controls catch missing output, changed timestamp,
  corrupted value, and future output. Full per-output browser rendering and
  crosshair coverage remains incomplete.
- **Workspace safety — PARTIAL.** Invalid JSON now preserves the active
  workspace and reports the specific error. An injected quota error preserves
  the prior single-key collection containing Workspace v1 and its extension.
  Disabled/read-failing storage, interrupted restore, and all-host recovery
  remain open.
- **Provider edge cases and synchronization — PARTIAL.** Replay suspension,
  stale callback suppression, corrected same-length reconnect data, and
  subscription cleanup pass. Out-of-order provider responses, every
  symbol/timeframe race, and cross-host synchronization groups remain
  unverified.
- **Replay seek — MAJOR performance issue.** A 30-target three-indicator
  benchmark measured 100k overall p50/p95 at 177.4/833.1 ms. Short forward
  seeks are 6.2/8.8 ms and repeated cursor requests are no-ops; 100k random
  seek p95 misses the 250 ms target. Task 15.4's four-target 829.9 ms p95 is
  not a sufficient statistical comparison.
- **Studio retained memory — UNRESOLVED.** The corrected no-diagnostics
  30-cycle probe retains about 0.431 MiB per new/restore cycle; idle control is
  flat and DOM ownership returns to baseline. Heap snapshots do not establish
  a concrete application retainer path. No zero-leak claim is made.
- **Performance and verification — PASS WITH RECORDED EXCEPTION.** The final
  million-candle measurement is 1,081.7 ms action-to-screenshot with a 94 ms
  largest task. Unit tests pass 586/586; React's pinned five-project matrix
  passes 514 plus one existing skip. Core reports 690 passes, 74 existing
  skips, and one Firefox timeout under parallel load; the affected spec passes
  2/2 when rerun by itself. Package, production React, and documentation gates
  pass. Task 15.5 is **PARTIAL** until the workspace/provider failure matrix
  and Studio retention attribution are addressed.
