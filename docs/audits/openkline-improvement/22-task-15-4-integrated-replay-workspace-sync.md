# Task 15.4 — Integrated replay, workspace, and synchronization closure

Date: 2026-12-31

Starting staging revision: `0aa5c30348c6faaea64c868771e4976b2cab30ef`  
Expected main revision: `0c87e7e6fa851f475ee656dfd4a5f711262180f9`
Implementation commit: `c1926d2604304d27dfd11eedd92680b6fda68229`

Task 15.4 reuses the Task 15.3 rendering and financial-domain foundation. It
does not add chart types or change Workspace v1. The experimental persistence
envelope is application-owned and versioned.

## Replay and source ownership

`ExperimentalChartPresentation.createReplay()` wraps the existing Chart replay
controller. Its cursor is a source-candle position. Synthetic financial
elements are derived only from the visible source prefix, including the case
where one source candle creates several elements or no element. Equivolume
uses the same source-prefix boundary. Forward and reverse single-step replay
advance the incremental transformation engine; seeking or changing a style
reconstructs from the requested prefix. Exiting replay restores the full
authoritative source series. Presentation disposal exits and disposes bound
replay controllers.

Workbench, Widget, Studio, Terminal, and the Documentation Playground expose
the existing replay controller through their host controls or host API. The
controls include source position, play/pause, forward/backward stepping,
restart/exit, and the supported speed range from 0.25x through 10x. Existing
source-price ownership is retained; synthetic display values do not become
execution, alert, screening, or backtest inputs.

Regression coverage compares the active output with a fresh prefix
reconstruction for Renko, Kagi, Line Break, Point and Figure, Range Bars, and
Equivolume. It checks element counts, values, confirmation state, source
mappings, and style changes while paused. Browser tests cover Workbench
controls, Widget restoration, Studio playback and persistence, Terminal
playback, and Playground replay. Replay behavior under every live correction,
provider reconnect, symbol-calendar mismatch, and host-specific failure mode
is not exhaustively covered.

## Experimental workspace state

`workspace-state.ts` provides a version-1 JSON envelope separate from
Workspace v1. It validates stable workspace/chart identifiers, known styles,
per-style configuration, source-visible ranges, replay timestamps and speed,
sync group identifiers, unknown keys, unsafe object keys, duplicate chart IDs,
chart count, and a one-million-character payload ceiling. Parsing and restore
are staged before application; saved replay state is paused and keyed by
source timestamp. Large derived output arrays are not serialized.

Widget and Studio consume the validated extension and preserve their legacy
style preferences on read. Studio saves a paused replay source timestamp and
the replay-position synchronization preference. Browser coverage exercises
reload, duplicate/save-as behavior, and identity validation; unit coverage
checks round-trip and invalid extension values. A complete quota-failure,
interrupted-restore, import/export, missing-datafeed, and corruption matrix
across every host is still incomplete. Workbench and Terminal do not yet use
this envelope for every experimental chart setting, so persistence is
**PARTIAL** rather than a claim of universal workspace closure.

## Mixed-domain synchronization

Studio replay synchronization uses the active panel as the source-time leader.
Each follower floors the source timestamp into its own source history by
binary search. It never copies a synthetic display index and never emits a
follower update back into the group. The opt-in setting is a top-level field
in the Studio experimental envelope, so enabling synchronization does not add
default chart entries or change workspace dirty state.

Browser coverage uses a four-panel workspace with standard candles, Renko,
Kagi, and Equivolume, including a different timeframe. It checks source-time
propagation, no future prefix leakage, style switching during paused replay,
replay exit, and persisted reload. Synchronization remains **PARTIAL**:
replay-position synchronization is implemented in Studio; all requested
symbol/timeframe/calendar group combinations and cross-host replay groups are
not implemented or qualified. No direct display-index synchronization is
used.

## Drawing and indicator lifecycle evidence

The drawing test iterates 96 canonical definitions through seven domains
(standard, Renko, Kagi, Line Break, Point and Figure, Range Bars, Equivolume):
**672 command-level combinations**. Every case creates the drawing, preserves
all anchors, selects, edits, hides/shows, locks/unlocks, removes, undoes,
redoes, switches styles, verifies restoration, and disposes. A separate real
pointer test covers representative multi-anchor, path, text, and shape tools
across synthetic domains. It does not exercise every property editor,
snapping mode, Object Tree action, or drawing family with pointer input in
every domain.

| Drawing classification | Count | Evidence |
| --- | ---: | --- |
| Fully verified for every required operation in all 672 combinations | 0 | Property, snapping, Object Tree, and pointer combinations remain incomplete |
| Partially supported canonical definitions | 96 | Shared source-anchor adapter plus 672 command-level lifecycle cases |
| Proven mathematically incompatible | 0 | No definition is excluded on mathematical grounds |
| Entirely unimplemented canonical definitions | 0 | All 96 project and round-trip in the deterministic fixtures |
| Command-level combinations exercised | 672 | All pass creation, edit, visibility, lock, undo/redo, round-trip, and disposal checks |
| Representative synthetic-domain pointer cases | 6 | Hit, selection, and anchor edit pass for one representative tool per nonstandard domain |

The indicator browser matrix covers all **29 definitions × 7 domains = 203
domain/indicator combinations**. It inspects each output ID, output kind,
pane, expected visible point count, missing-value gaps, and display mapping;
source outputs remain unchanged after switching domains and crosshair-only
updates keep projection caches stable. Existing independent indicator tests
remain the numerical calculation reference. The per-output projection matrix
does not execute append, replacement, historical correction, replay advance,
and rewind for every output in every domain.

| Indicator classification | Count | Evidence |
| --- | ---: | --- |
| Fully verified across calculation, each output, mutation, replay, and disposal | 0 | Full per-output mutation/replay matrix remains incomplete |
| Partially supported built-in definitions | 29 | Source-based results project through all seven domains |
| Proven mathematically incompatible | 0 | No indicator is excluded on mathematical grounds |
| Definitions without projection coverage | 0 | Each definition/output is inspected in every domain fixture |
| Individual output/domain cases exercised | 203 or more | Exact output ID, kind, pane, gaps, count, mapping, and unchanged source result assertions |
| All-output mutation/replay combinations fully verified | 0 | This is an open verification row |

## Studio memory and resource lifecycle

The private 30-cycle Studio probe observed post-GC growth of approximately
0.43 MiB per cycle for repeated create/restore and 0.60 MiB per cycle for
replace-empty, while the 12-cycle multi-panel slope was approximately 0.10
MiB per cycle. Canvas and owned-node counts returned to baseline after full
teardown (15.84 MiB to 1.07 MiB in the measured final teardown). The timer
instrumentation reported one active Studio timer after 31 creations and 30
clears; the heap-root path reaches the deterministic quote-provider callback
and its React closure context. These data establish a persistent post-GC
slope but do not identify the growing arrays or prove that the timer is the
cause. The Studio retaining path is **UNRESOLVED**; zero-leakage is not
claimed.

A follow-up production run captured Chromium heap snapshots after warmup and
cycles 1, 5, 10, and 15, plus after one second idle. The active strong-retainer
path for the surviving timer is `Window → DOMTimerCoordinator → DOMTimer →
ScheduledAction → V8Function → deterministic quote-provider callback → React
state dispatch/context`. There was one active interval at each one-panel
checkpoint, and full navigation to `about:blank` cleared it and returned the
measured heap to 1.074 MiB. An eight-cycle run with Studio diagnostics also
confirmed that mounted panel IDs, imperative-ref IDs, synchronization IDs, and
snapshot IDs matched at all 65 measured checkpoints. That rules out stale
entries in those owner maps as the cause. The snapshots still show growth in
generic object/runtime allocations and additional `ChartPanel`
imperative-handle closures; the exact strong owner of those closures has not
been isolated from React's current component context. The timer path is real
but not proven to cause the slope, so the memory blocker remains open.

Private evidence:

- `/home/akira/.local/share/openkline/task15-4/heap/phase-16-5-4-heap-retainer-summary-2026-12-31T14-55-15.019Z.json`
- `/home/akira/.local/share/openkline/task15-4/heap-timer/phase-16-5-4-heap-retainer-summary-2026-12-31T15-09-25.973Z.json`
- `/home/akira/.local/share/openkline/task15-4/heap-snapshots/phase-16-5-4-heap-retainer-summary-2026-12-31T17-46-31.376Z.json`
- `/home/akira/.local/share/openkline/task15-4/heap-snapshots/` (raw Chromium snapshots; warmup, cycles 1/5/10/15, and post-idle)
- `/home/akira/.local/share/openkline/task15-4/heap-ref-check/phase-16-5-4-heap-retainer-summary-2026-12-31T17-52-20.019Z.json`

## Performance and verification

Task 15.3's matched million-candle Playground observation was 1,073.9 ms
action-to-screenshot and a 99 ms largest main-thread task. The refreshed
single run measured 1,085.9 ms and 90 ms. This is 12.0 ms slower total and
9 ms lower for the largest task, and remains below the 250 ms ceiling. The
run reported 40 source-mapping chunks (p50 0.8 ms, p95 2.4 ms, max 4.5 ms),
1,000,000-candle page heap counter of 29.4 MB, CDP heap of about 276.0 MB,
CDP backing storage of about 52.8 MB, sampled process RSS of about 871.3 MB,
and zero browser errors. Separate browser external-memory and ArrayBuffer
totals were not exposed by this gate. It verified cancellation, retry
supersession, and preservation of the old chart when preparation is cancelled.
This is a one-run observation, not a 30-sample distribution. It does not
measure synthetic replay GPU completion time. Raw output is at
`/home/akira/.local/share/openkline/task15-4/docs-performance-final.log`.

The existing browser replay benchmark was also run in the pinned container.
At 100,000 candles with one indicator it measured replay start 194.8 ms,
forward-step p50/p95 4.1/5.9 ms, and seek p50/p95 96.6/192.7 ms. With three
indicators it measured start 611.1 ms, step 5.0/6.6 ms, seek 492.2/829.9 ms,
and exit 216.9 ms. Those 100k results have one start sample, ten step samples,
and four seek targets; the high multi-indicator seek latency is a **performance
issue** for random historical seeks. Sequential replay remains incremental.
This benchmark uses the standard Chart path, not synthetic GPU completion.
Raw output is at
`/home/akira/.local/share/openkline/task15-4/replay-benchmark-final.log`.

| Gate | Result |
| --- | --- |
| `npm run typecheck` | PASS |
| `npm test` | PASS — 584/584 |
| `npm run api:check` | PASS — protected root API baseline unchanged |
| `npm run studio:check` | PASS — Core remains framework-independent with zero React/Next runtime dependencies |
| `npm run test:experimental-workspace-state` | PASS — 4/4 |
| `npm run package:portability` | PASS — Core, React, and Widget runtime dependency counts are zero |
| `npm run package:smoke` | PASS — clean installed ESM tarball consumer |
| `npm run package:check` | PASS — dry run, 702 files, about 974.7 kB packed |
| Core browser compatibility | PASS — 661 passed, 74 existing project-specific skips, 0 failed across Chromium, Firefox, WebKit, Mobile Chrome, and Mobile Safari emulation (735 total) |
| React browser compatibility | PASS — 509 passed, 1 existing skip, 0 failed across Chromium, Firefox, WebKit, Mobile Chrome, and Mobile Safari emulation |
| Final Widget and Terminal replay-time readout checks | PASS — Widget 45/45 and Terminal replay case 5/5 across the five pinned browser projects |
| `npm run test:react:production` | PASS — 2/2 with private Playwright output path; the first wrapper attempt hit a permission-locked repository artifact directory |
| Documentation build and verification | PASS — 33 routes, 159 reference documents, 46 examples; API and base-path checks pass |
| Documentation example browser checks | PASS — 46 examples, 0 serious axe violations, 0 browser errors |
| Documentation performance | PASS — current single-run million-candle and cancellation figures above |

## Consolidated Task 15 additions matrix

Status describes the complete Task 15 acceptance row for the style, not the
existence of a registry entry. The accepted Task 15.3 native renderer and
financial engine evidence is in `21-task-15-3-rendering-closure.md`.

| Chart style | Calculation / append / replacement / correction | Mapping | Canvas2D / native WebGL2 / fallback | Pan / zoom / crosshair / tooltip | Drawing lifecycle | Indicator lifecycle | Replay | Synchronization | Persistence | Workbench / Widget / Studio / Terminal / Playground | Documentation | Automated / performance / visual evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Renko | COMPLETE | COMPLETE | COMPLETE / COMPLETE / COMPLETE | COMPLETE | PARTIAL | PARTIAL | PARTIAL | PARTIAL | PARTIAL | COMPLETE | COMPLETE | PARTIAL |
| Kagi | COMPLETE | COMPLETE | COMPLETE / COMPLETE / COMPLETE | COMPLETE | PARTIAL | PARTIAL | PARTIAL | PARTIAL | PARTIAL | COMPLETE | COMPLETE | PARTIAL |
| Line Break | COMPLETE | COMPLETE | COMPLETE / COMPLETE / COMPLETE | COMPLETE | PARTIAL | PARTIAL | PARTIAL | PARTIAL | PARTIAL | COMPLETE | COMPLETE | PARTIAL |
| Point and Figure | COMPLETE | COMPLETE | COMPLETE / COMPLETE / COMPLETE | COMPLETE | PARTIAL | PARTIAL | PARTIAL | PARTIAL | PARTIAL | COMPLETE | COMPLETE | PARTIAL |
| Range Bars | COMPLETE — OHLC approximation is explicit | COMPLETE | COMPLETE / COMPLETE / COMPLETE | COMPLETE | PARTIAL | PARTIAL | PARTIAL | PARTIAL | PARTIAL | COMPLETE | COMPLETE | PARTIAL |
| Equivolume | COMPLETE — source-preserving volume width | COMPLETE | COMPLETE / COMPLETE / COMPLETE | COMPLETE | PARTIAL | PARTIAL | PARTIAL | PARTIAL | PARTIAL | COMPLETE | COMPLETE | PARTIAL |
| Step Line | NOT APPLICABLE — source OHLC is unchanged | COMPLETE | COMPLETE / COMPLETE / COMPLETE | COMPLETE | PARTIAL | PARTIAL | PARTIAL | PARTIAL | PARTIAL | COMPLETE | COMPLETE | PARTIAL |
| Line with Markers | NOT APPLICABLE — source OHLC is unchanged | COMPLETE | COMPLETE / COMPLETE / COMPLETE | COMPLETE | PARTIAL | PARTIAL | PARTIAL | PARTIAL | PARTIAL | COMPLETE | COMPLETE | PARTIAL |
| High-Low | NOT APPLICABLE — source OHLC is unchanged | COMPLETE | COMPLETE / COMPLETE / COMPLETE | COMPLETE | PARTIAL | PARTIAL | PARTIAL | PARTIAL | PARTIAL | COMPLETE | COMPLETE | PARTIAL |
| High-Low-Close | NOT APPLICABLE — source OHLC is unchanged | COMPLETE | COMPLETE / COMPLETE / COMPLETE | COMPLETE | PARTIAL | PARTIAL | PARTIAL | PARTIAL | PARTIAL | COMPLETE | COMPLETE | PARTIAL |
| Price Columns | NOT APPLICABLE — source OHLC is unchanged | COMPLETE | COMPLETE / COMPLETE / COMPLETE | COMPLETE | PARTIAL | PARTIAL | PARTIAL | PARTIAL | PARTIAL | COMPLETE | COMPLETE | PARTIAL |

For all rows, **PARTIAL** on drawing/indicator integration means that the
shared source-domain projections work and the stated matrices pass, while the
full all-output mutation/replay matrix and all interactive drawing property,
snapping, and pointer combinations are not complete. **PARTIAL** on
synchronization/persistence means the Studio source-time replay group and
versioned host extension work, but the complete host-wide settings/import/
export/quota and synchronization matrix is open. **PARTIAL** replay means
source-prefix binding and host control paths are implemented, but all live
correction, reconnect, timestamp selection, and host-by-host causal edge cases
are not exhausted. **PARTIAL** visual status
means the 20 real-app review screenshots and representative renderer tests
exist; the full DPR × viewport × theme × backend × overlay parity grid was not
captured. The private ZIP is
`/home/akira/.local/share/openkline/task15-4/openkline-task15-4-visual-review.zip`.

## Remaining work and recommendations

| Gap | Classification | Status |
| --- | --- | --- |
| Studio post-GC retention slope and actual growing retainer | Engineering blocker | PARTIAL / unresolved |
| Full workspace failure/import/export matrix across hosts | Data-safety blocker | PARTIAL |
| Replay with every live correction, reconnect, symbol calendar, and all host-owned datafeed states | Financial correctness blocker | PARTIAL |
| Cross-host and all requested symbol/timeframe synchronization groups | Engineering blocker | PARTIAL |
| Exhaustive per-output indicator mutation and replay coverage | Financial correctness blocker | PARTIAL |
| Drawing property, snapping, Object Tree, and pointer coverage across every family/domain | Engineering blocker | PARTIAL |
| Full DPR/viewport/backend/theme visual parity grid | Visual quality issue | PARTIAL |
| Stable public adoption of experimental state types | Owner-controlled approval | No change made |
| Commercial redistribution conclusion | Owner-controlled approval | No licensing conclusion made |

Recommendations:

- **A. Task 15 engineering closure — PARTIAL.** The unified replay and source-time behavior is integrated, but the required lifecycle and cross-host matrices and the Studio retaining path remain open.
- **B. Financial correctness — ready for the implemented source-prefix paths, not a blanket claim.** Prefix reconstruction is differential-tested for all five transformations and Equivolume; exhaustive live correction and per-output replay behavior remains open.
- **C. Workspace and data safety — PARTIAL.** The validated envelope is atomic and Workspace v1 is unchanged; host-wide import/export and storage-failure coverage remains.
- **D. Replay readiness — PARTIAL.** All five host surfaces have replay controls/API paths and synthetic prefix binding, with the mixed-domain Studio replay group tested. Live-provider race cases and complete host-by-host control semantics remain.
- **E. Multi-chart readiness — PARTIAL.** Source-time synchronization works for the four-panel Studio fixture; cross-host/group/calendar coverage remains.
- **F. Task 16 development — do not start until this report's remaining Task 15 engineering blockers are reviewed.**
- **G. Stable public API adoption — owner review required.** Experimental subpaths remain experimental and the protected root baseline is unchanged.
- **H. Commercial redistribution — owner/legal decision required.** No licensing change or clearance is asserted.

## Reproduction

Run type and unit gates with `npm run typecheck`, `npm test`, `npm run api:check`,
and `npm run studio:check`. Run documentation gates with `npm run docs:build`,
`npm run docs:verify`, `npm run docs:api:check`,
`npm run docs:examples:check`, `npm run docs:basepaths`, and
`npm run docs:performance`. Run package checks with `npm run
package:portability`, `npm run package:smoke`, and `npm run package:check`.

The complete browser matrices used the pinned Playwright 1.64.1 Noble
container at `mcr.microsoft.com/playwright:v1.64.1-noble@sha256:47b510dd9230bf0b9bfc9b20102241e577ea7a99334ab4c3ca19f19770e9b8ea`, with separate
ports and private output under `/home/akira/.local/share/openkline/task15-4/`.
The final Core run used port 4650 and output directory
`/home/akira/.local/share/openkline/task15-4/container-core-final-task154-rerun`;
the final React run used port 4610 and output directory
`/home/akira/.local/share/openkline/task15-4/react-final-task154-rerun`.

Run the Studio memory/ref lifecycle probe with
`OPENKLINE_HEAP_SNAPSHOTS=1 OPENKLINE_HEAP_ARTIFACT_DIR=/absolute/private/path OPENKLINE_HEAP_RETAINER_CYCLES=15 OPENKLINE_HEAP_SNAPSHOT_CYCLES=1,5,10,15 OPENKLINE_HEAP_NEXT_DIST=.next-private node scripts/studio-heap-retainer-investigation.mjs`.
It asserts that mounted panel IDs match the live imperative-ref map at each
checkpoint and leaves snapshots outside the tracked repository.
