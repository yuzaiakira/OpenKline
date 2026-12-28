# Task 12.1 — Implementation and Verification

Date: 2026-12-28
Branch: `staging`
Starting commit: `464b15d830d89a4fb02e47bc2efc26a94997c482`

Task 12.1 reduces internal built-in indicator result memory without changing
the public result contract, integrates compact results directly into chart
projection, adds Persian application-shell direction, and completes selected
Studio/Terminal plugin workflows. Core remains framework-independent and has
no runtime dependency. Canvas2D remains the default renderer; WebGL2 remains
optional with fallback. No public exports, package, release, or workspace
schema were added.

## 1. Starting baseline

Task 12 ended with 546 unit/integration passes. Its compatibility comparison
recorded 422 Core passes and 66 skips, plus 474 React passes and one skip.
The protected API baseline was `3cbdcef7da8c7682e1e88167831d3f58d634b8d0`.
The all-29, one-million-candle calculation workload retained 42 million
object-based output points at about 3.617 GB JavaScript heap and reached
4.140 GB peak process RSS. All-instance mutation and live chart projection
were not included in that accepted baseline.

The workspace schema remains version 1. The built-in indicator inventory
remains 29; no indicator ID or formula contract was changed.

## 2. Mutation OOM investigation

The Task 12 all-instance mutation profile retained the result set from all 29
instances and terminated during latest-candle replacement. Its final
diagnostic sample was 3.683 GB heap and 4.166 GB RSS, after the MACD update
had entered incremental calculation. The same million-candle MACD replacement
completed in isolation. This did not identify a MACD formula or checkpoint
defect.

The dominant pressure was the retained object graph: 42 million JavaScript
point objects, with too little heap headroom for mutation, validation, and
temporary calculation work. The old object format also made full-result
copying expensive. Copy-on-write candle/timestamp ownership was not the main
retained cost. A separate verbose replacement profile completed in 526 ms at
2.080 GB peak RSS; its matched minimally instrumented run completed in
572 ms at 2.095 GB. The instrumentation difference therefore did not explain
the prior OOM. It did retain an extra final compact view after disposal, so
verbose disposal numbers are not used as the minimal-memory baseline.

The 4.082 GB number in the older backlog did not have a separate matching run
record. The Task 11 report and benchmark evidence record 4.140 GB for the
successful initial workload. The 4.082 GB entry was stale, not another
measurement.

## 3. Compact internal result architecture

Trusted built-in indicator instances now store outputs in private 16,384
point segments. Each segment has `Float64Array` UTC millisecond timestamps
and values plus a validity bitmap for null/warm-up points. Outputs aligned to
one validated candle revision share an immutable timestamp column through a
weakly owned map. Append and latest replacement reuse the final segment;
historical changes invalidate and recalculate the exact affected suffix.
Segments are owned by the instance and released with it. There is no
unbounded strong global result cache.

Internal result views preserve the array operations used by existing chart
and engine code. The built-in output representation is private. The chart
projects its own displayed points directly from compact time/value columns,
so it no longer allocates a second intermediate `IndicatorPoint` object per
stored result point. Custom, plugin, and KlineScript definitions keep their
existing object-result contract and defensive ownership path.

`getResult()` remains a defensive public snapshot. Previously returned
snapshots do not change after append, replacement, historical correction,
parameter changes, or disposal. Caller mutation cannot change internal
results. A public snapshot is materialized only when requested; hot internal
updates do not create full public snapshots.

## 4. Million-candle acceptance matrix

The captured matrix launched an isolated child process for each workload and
scenario with `--max-old-space-size=4096`. It covered 10k, 100k, and 1m
candles; original 17, new 12, and combined 29 indicators; and 11 scenarios
per combination. All 99 child processes exited successfully. Every scenario
kept its instances alive for the operation. The mixed case exercised a
continuous sequence on the same live instances.

| Combined 29 indicators, 1m candles | Result |
| --- | ---: |
| Initial calculation | 6.854 s; 42,000,000 output points |
| Latest-candle replacement | 572 ms |
| Repeated latest replacement | 842 ms |
| Chronological append | 67 ms |
| Repeated chronological append | 368 ms |
| Historical correction near end | 946 ms |
| Historical correction near middle | 20.177 s |
| Historical insertion | 20.257 s |
| Mixed append/replacement/correction sequence | 40.769 s |
| Parameter update | 6.191 s |
| One-at-a-time public result retrieval | 9.571 s total; 42m points materialized over the run |

The public-result scenario materialized one instance snapshot at a time. Its
largest sampled live-public-snapshot heap was 593.6 MB, and snapshot
materialization itself took 8.207 s. It does not show that retaining every
instance's full public snapshot simultaneously is inexpensive.

The old all-29 initial run used 3.617 GB retained JavaScript heap and peaked
at 4.140 GB RSS. The matched compact initial run retained 338.4 MB JavaScript
heap, 356.3 MB external memory, and peaked at 2.086 GB RSS. This is about a
90.6% reduction in retained JS heap for that same initial workload. Across
the entire 99-case matrix, maximum peak RSS was 2.521 GB during parameter
replacement. RSS is a process-wide observation and is not added to heap or
external memory.

The 354.8 MB ArrayBuffer reading is included in the 356.3 MB external-memory
reading; it must not be added twice. The measured external-memory magnitude
is consistent with about 336 MB of 42 million Float64 value slots, shared
time columns, validity bits, and segment capacity. JavaScript heap still
contains the source candle objects, validated ownership/index structures,
calculation state, and result metadata; this task did not isolate exact byte
counts for each of those subcategories. Peak RSS remains materially above
the post-GC heap-plus-external sum because the process also contains committed
V8 pages, runtime/build state, and transient allocations.

After disposal, the initial all-29 case reported about 169 MB heap and
1.97 MB external memory while the source dataset remained live. V8 retained
committed process pages. This is lifecycle evidence, not a claim of zero
memory leaks. Calculation-only memory is separate from browser chart
projection and GPU memory.

## 5. Correctness and large-window calculation

All 29 built-ins were exercised through compact-result append, latest
replacement, historical correction, and historical insertion and compared
against fresh full calculations. Timestamp identity and null placement are
checked exactly; numeric values use the existing tight comparison helper.
Existing independent formula-reference tests cover indicator mathematics,
including the new rolling definitions. Snapshot stability, independent
instances, and custom calculator ownership have dedicated regression tests.
This equivalence suite does not claim that one implementation run compared
with itself is an independent mathematical oracle.

Large-window profiles completed for 1,000 and 10,000 periods. At 100k candles
and period 10,000, the new-12 workload initialized in about 498 ms; append
p50/p95 was 8.3/8.8 ms and latest replacement p50/p95 was 37.1/47.3 ms.
Historical correction p50/p95 was about 812/829 ms versus roughly
28.6–30.7 seconds in the prior repeated-window implementation, an observed
reduction of about 35x in that measured workload. The result preserves exact
suffix propagation and null warm-up values.

WMA now uses a rolling weighted sum; HMA composes the exact WMA stages and
preserves invalid intermediate values; Aroon uses monotonic extrema queues;
CMO and CMF keep rolling sums; Bollinger Band Width uses rolling stable
variance. The documented formula conventions remain unchanged.

## 6. Chart rendering integration and performance

The pipeline now reads compact built-in values directly for chart projection.
Autoscaling, crosshair values, pane clipping, null gaps, and band alignment
continue to use exact values. Display LOD remains display-only. The Node
memory matrix does not include chart-side projections, multiple chart copies,
or browser rendering memory.

The current Chromium renderer benchmark used a software WebGL2 context and
20 interaction samples (10 correction samples). These action-to-next-rAF
numbers are not completed paint or GPU execution measurements.

| Workload | Canvas2D | Software WebGL2 hybrid |
| --- | ---: | ---: |
| 100k candle append synchronous p50/p95 | 45.8/47.9 ms | 21.9/24.5 ms |
| 100k historical correction synchronous p50/p95 | 123.1/141.6 ms | 97.3/137.4 ms |
| Five 100k historical corrections p50/p95 | 612.1/641 ms | 509.4/547 ms |
| 100k pan/zoom input to next-rAF p50/p95 | 37.1/39.2 ms | 20.7/22.5 ms |
| 1k candles with 1k drawings, pan-to-next-rAF p50/p95 | 16.7/17.8 ms | 16.5/53.6 ms |

At 100k candles, the 17-indicator/four-pane addition workload in this
benchmark took 1.776 s in Canvas2D and 1.339 s in software WebGL2. That
additive harness is not directly comparable with the Task 09 1,000 ms
objective measurement; the original correction, append, drawing-heavy, and
dense-navigation objectives remain open with their original evidence.
Four-chart tests returned active GPU contexts to zero after destruction.
No renderer objective is marked achieved by next-rAF timing alone.

## 7. Studio, Terminal, and Workbench integration

Studio and Terminal now use the shared application locale boundary for
English and Persian shell labels. Persian direction changes application text
layout; the financial chart itself remains LTR and keeps chronological market
data order. Workbench exposes interface direction separately from chart
direction. RTL support uses logical CSS properties for shell rails, drawers,
controls, and alignment.

Studio exposes a compact registry-backed indicator picker. Terminal retains
the metadata-driven catalog and independent indicator instance settings.
Trusted host-bundled plugins can be installed and removed from the active
chart's lightweight Studio and Terminal management panels. The panels show
metadata, versions, status, registered commands, and errors; they do not load
remote or workspace-provided code.

The Persian example covers primary navigation, common actions, indicator
settings, workspace operations, and errors. English remains the default.
Technical indicator names, Latin symbols, percentages, and signed numeric
values are kept readable inside RTL shell layout. No localization runtime
dependency or persistence schema was added.

## 8. Studio and Terminal lifecycle evidence

The Studio production lifecycle benchmark used eight indicators, a
deterministic approximately 120-candle seed, four-panel workspaces, and
forced Chromium collection between equivalent states. Across 10 layout
samples, single/two/four-panel transition medians were 11.7/47.4/91.8 ms;
four-panel p95 was 222.6 ms due one observed outlier. Across 50 saves and
restores, save p50/p95 was 49.4/51.9 ms and restore p50/p95 was
195.7/212.8 ms. These are one-browser observational timings.

The 50-cycle heap retainer diagnostic reported a 0.024 MB/cycle slope after
returning to one panel, a zero-slope idle control, and stable panel/canvas
counts. After one second idle and collection, the one-panel retained heap
remained about 14.13 MB versus about 12.0 MB after warmup. A separate
12-cycle panel lifecycle control had a 0.195 MB/cycle slope; a 12-cycle
workspace replacement control had a 0.079 MB/cycle slope. Full page teardown
reduced heap from 15.45 MB to 1.07 MB, DOM nodes from 4,001 to 4, and JS
event listeners from 679 to 0. These measurements support normal resource
cleanup and small persistent application/browser cache growth, but do not
prove the absence of all retained objects. The residual Studio heap objective
remains tracked.

Terminal production stress completed at 500, 1,000, 2,000, and 10,000
synthetic instruments plus a 2,000-row mobile case. The largest desktop list
kept 17 virtual rows in the DOM, search took 20.0 ms, no horizontal overflow
was observed, and workspace save/restore took 85.5 ms. The synthetic quote
tick measurement waits for the next fixture timer and is not a quote
processing latency claim.

The plugin microbenchmark ran 200 registry lifecycle iterations on a 100k
dataset: lifecycle median/p95 was 0.0039/0.0215 ms, indicator init
9.77/27.03 ms, and public workspace round trip 73.59/89.25 ms. This is a
microbenchmark, not a rendered chart comparison.

## 9. Visual evidence manifest

Screenshots are stored outside the repository and were inspected at their
actual viewport sizes. The deterministic React capture matrix covers
320×568, 360×800, 390×844, 430×932, 768×1024, 1024×768, 1280×720,
1440×900, and 1920×1080. Captured states include Studio/Terminal, English
and Persian, light and dark themes, single and multi-chart layouts, indicator
explorer/settings, drawing tools/properties, Object Tree, plugin management,
watchlist, workspace, research, replay, and error/loading states where
available.

| Evidence | Location |
| --- | --- |
| Before and after application review captures | `/tmp/openkline-task12.1-visual-final/` |
| Requested viewport matrix captures | `/tmp/openkline-task12.1-react-final/` |
| Final React compatibility traces and failure contexts | `/tmp/openkline-task12.1-react-compat-final/` |
| Isolated paper-trading loopback reproduction | `/tmp/openkline-task12.1-paper-isolated/` |
| 50-cycle Studio retainer summary | `/tmp/openkline-task12.1-studio-retainers/` |
| Terminal production stress JSON | `/tmp/openkline-task12.1-terminal-stress.json` |

Light/dark and Persian/English evidence is risk-based rather than a full
Cartesian product. Physical-device behavior and native screen-reader output
were not captured.

## 10. Verification results

| Check | Result |
| --- | --- |
| `npm run typecheck` | Pass |
| `npm test` | 548 passed, 0 failed, 0 skipped |
| `npm run api:check` | Pass; protected baseline unchanged, no added/removed/changed exports |
| `npm run studio:check` | Pass; Core remained framework-independent |
| `npm run test:react:browser` | 100/100 Chromium tests passed |
| `npm run test:react:production` | 2/2 production integration tests passed |
| Final React compatibility run (Chromium, Firefox, Mobile Chrome) | 293 passed; one Chromium paper-trading navigation failed with `ERR_NETWORK_CHANGED` |
| Exact Chromium paper-trading navigation case | Passed in isolated production run; suite-level network root cause remains unconfirmed |
| Core Chromium suite | 116 passed, 6 skipped, 1 renderer-lab mount-readiness timeout; exact renderer-lab test passed in isolation |
| Core Firefox suite | 114 passed, 9 skipped, 0 failed |
| Core Mobile Chrome suite | 105 passed, 18 project-scoped skipped, 0 failed |
| WebKit and Mobile Safari emulation | Unavailable: host lacks `libicu74` and `libflite1`; not counted as feature passes |
| `npm run package:portability` | Pass; Core runtime dependency check remains zero |
| `npm run package:smoke` | Pass; local tarball ESM consumer |
| `npm run package:check` | Pass; dry-run only, no publish |
| Next.js production build | Pass on isolated output directory |
| Widget local ESM consumer check | Pass through package smoke fixture |
| 99-case indicator mutation matrix | 99 passed, 0 failed under 4 GB heap limit |
| Large-window indicator profiles | Period 1,000 and 10,000 completed |
| Plugin lifecycle benchmark | 200 iterations completed |
| Multi-chart lifecycle benchmark | 1/2/4 charts; 10 recreate cycles; zero registrations and owned canvases after destroy |
| Studio lifecycle and heap-retainer benchmarks | 50 restore cycles and independent idle/panel/teardown controls completed |
| Terminal production stress | 500/1k/2k/10k desktop and 2k mobile fixture scenarios passed |
| Canvas2D/software-WebGL2 benchmark | Completed; numerical objectives remain open |

The final React compatibility error was `net::ERR_NETWORK_CHANGED` at initial
navigation to loopback port 4382. The same case passed in an isolated
Chromium production run; Firefox and Mobile Chrome passed it in the full
matrix. This supports a transient host-loopback/test execution failure but
does not establish its root cause. The Core Chromium renderer-lab test also
passed alone after its suite-level readiness timeout. No retries, weakened
assertions, or new skips were added.

WebKit launch failure is a host capability limitation. No system libraries
were installed. Firefox renderer execution in the Chromium benchmark used
software WebGL2; no Firefox-native WebGL2 availability is claimed. Physical
mobile devices and actual screen readers remain unverified.

## 11. Public API and workspace compatibility

`npm run api:check` passed against the protected baseline. No public export
was added, removed, or changed. Compact typed storage remains behind private
implementation boundaries. `getResult()` and `getInput()` retain defensive
snapshot semantics, custom indicators keep their prior contracts, and
KlineScript continues to use the existing indicator engine. No workspace
version or persistence schema changed. Persian shell choice and plugin
management do not serialize executable code or credentials.

## 12. Changed files

- Indicator storage, mutation, and chart projection: `src/indicators/compact-result.ts`, `src/indicators/initial-state.ts`, `src/indicators/engine.ts`, `src/indicators/extended.ts`, and `src/chart.ts`.
- Core regression coverage: `tests/indicators.test.ts`, browser readiness coverage in `tests/browser/chart.spec.ts`, and responsive/direction coverage under `tests/browser/` and `tests/react-browser/`.
- Studio, Terminal, Workbench, locale, and trusted plugin UI: `examples/chart-workbench/`, `examples/nextjs-app-router/app/`, plus `package.json` and `.gitignore` test/build-output handling.
- Benchmark tooling: `scripts/indicator-catalog-mutation-memory-profile.mjs`, `scripts/indicator-catalog-mutation-memory-matrix.mjs`, and `scripts/studio-lifecycle-benchmark.mjs`.
- Architecture and guides: `docs/architecture/indicator-engine.md`, `docs/architecture/renderer-architecture.md`, `docs/architecture/studio-architecture.md`, `docs/guides/studio.md`, `docs/guides/terminal.md`, and `docs/guides/localization-and-rtl.md`.
- Backlog and this report: `docs/audits/openkline-improvement/06-improvement-backlog.md` and `docs/audits/openkline-improvement/17-task-12-1-implementation-and-verification.md`.

Generated Next.js type references and `tsconfig.json` edits were restored
before delivery. Large screenshot, trace, and benchmark artifacts remain
outside the repository.

## 13. Remaining limitations and recommendation

- Browser suites still have one non-reproducing loopback navigation failure
  and one suite-level Core renderer-lab readiness timeout. Their exact cases
  pass in isolation; a clean consecutive full-browser sequence is not
  claimed.
- WebKit/Mobile Safari emulation cannot start on this host. Physical-device
  and screen-reader testing remains external.
- Chart-side projections are more direct, but the million-candle memory
  matrix did not retain multiple full chart projections or all public
  snapshots simultaneously.
- Middle-history correction and insertion remain proportional to the exact
  affected suffix and take about 20.2 s for 29 indicators at one million
  candles. No lookback truncation was introduced.
- The residual Studio panel lifecycle heap slope remains small but measurable;
  resource cleanup controls pass, and the longer observation did not confirm
  a runaway or unbounded application-owned resource. Continue tracking it.
- Task 09 renderer performance objectives remain open; the measurements here
  do not close them.
- Commercial redistribution clearance and release approval were not assessed.

**Recommendation: GO for Task 13's owner-reviewed, unpublished package
boundary and consumer-contract work. NO-GO for publishing, release, or stable
public API claims.** The all-29 mutation OOM is closed for the measured
matrix, while browser/environment limits and renderer objectives remain
visible engineering work.
