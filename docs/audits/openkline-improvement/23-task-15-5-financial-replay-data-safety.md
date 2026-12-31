# Task 15.5 — Financial replay, data safety, and final acceptance

Date: 2027-01-01

Starting staging revision: `adb6e8b70b371df95cf64c65254fc7d1518abf44`
Expected main revision: `0c87e7e6fa851f475ee656dfd4a5f711262180f9`

Task 15.5 fixes the confirmed source-revision and replay ownership gaps and
adds stronger causal, indicator-mutation, and seek measurements. It preserves
the Task 15.4 replay and workspace architecture. No chart types or public Core
exports were added. The complete host-wide provider failure matrix, atomic
storage failure injection, and exact Studio heap retainer are still open.

## Replay source revision and ownership

`Chart` now tracks an internal revision for authoritative raw candle changes.
The reader is registered through a private WeakMap boundary, so no public API
or per-frame source comparison is added. The revision advances on source set,
update, restore, and market replay installation. Presentation-owned style
series changes run in the existing mutation boundary and do not masquerade as
source revisions.

`ExperimentalChartPresentation` uses this revision to adopt same-length
source replacements and corrections. It no longer treats equal array lengths
as evidence that data is unchanged. Presentation source mutations are rejected
while a replay binding is active; after exit, the latest Chart-owned source is
adopted. A replay binding whose captured presentation revision changes exits
instead of displaying a stale derived prefix. The Widget does not adopt
Chart-owned replay prefixes as provider history.

Regression coverage verifies that `setData` and `update` during replay leave
the source and derived prefix unchanged, then replaces the history with a
different same-length revision and checks a new replay prefix against a fresh
Renko reconstruction. A controlled datafeed fixture emits a stale realtime
callback during replay, exits replay, supplies corrected same-length history,
and verifies source and presentation equality plus two subscribe/two
unsubscribe calls. This covers the confirmed invalidation path without an
unconditional historical comparison.

## Live updates, reconnects, and causality

The tested datafeed behavior is: replay suspends the live feed; callbacks
received during replay do not alter its source prefix; exiting replay restores
the source chart and resumes history loading; corrected same-length history
then advances the source revision and rebuilds the presentation. Duplicate
delivery, provider disconnection/reconnection permutations, reordered delayed
responses, symbol/timeframe replacement races, and destruction during every
pending request are not covered by a single exhaustive fake-provider matrix.
Those cases remain **PARTIAL** rather than inferred from the one reconnect
fixture.

The independent-future test constructs two histories identical through source
index 25 and substantially different after it. For five target prefixes it
compares standard candles, fixed Renko, ATR Renko, Kagi, Line Break, Point and
Figure, Range Bars, and Equivolume: **40 style/prefix pairs**. The comparison
includes visible source candles, transformed elements, source and display
counts, EMA and MACD outputs, last price, visible range, price-scale state,
crosshair event, and tooltip text. All pairs are equal through the same source
prefix. Separate replay tests cover forward and reverse movement, seek,
style switching, and disposal. Range Bars continue to use the documented OHLC
approximation; no tick precision is claimed.

No Task 15.5 route was added from synthetic display values to fills, execution,
screening, alerts, or backtest input. Those systems retain source market data.

## Workspace restore safety

The Task 15.4 versioned extension envelope and staged restore remain in use;
Workspace v1 is unchanged. This task fixes malformed JSON handling in Studio:
native `SyntaxError` now uses the same specific “invalid JSON; workspace was
not changed” message as the typed import parser. Unit and browser assertions
cover the failure response and preservation of the current workspace.

This is not the full Task 15.5 failure-injection matrix. A browser test injects
`QuotaExceededError` into the single Workspace v1 collection write and proves
that the previously saved collection, including the embedded extension,
remains unchanged. Because both documents are serialized into one local
storage value, the tested save path has no separate “base succeeded, extension
failed” write. Disabled/read-failing storage, interrupted concurrent restores,
all-host import/export, unavailable symbols, and every malformed extension
field have not all been injected and verified. The extension remains
**PARTIAL** for failure recovery across every host. No destructive restoration
defect was reproduced in the available tests; the unexercised failures remain
a data-safety verification gap.

## Indicator correctness and mutation matrix

The indicator contract test iterates all **29 registered built-in
definitions** and every output returned by each definition. It exercises
initial input, append, latest replacement, early/middle/recent correction,
historical insertion, five replay-prefix lengths, and replay restoration.
At every stage it compares instance output against a fresh registry instance,
then projects each source-timestamped output through eight domains:
standard time-aligned, Equivolume, fixed Renko, ATR Renko, Kagi, Line Break,
Point and Figure, and Range Bars. It checks output IDs/kinds, timestamps,
finite/null values and source-to-display overlap. Coverage is 29 definitions
times at least eight projection domains, with multiple mutation and prefix
states per definition. Independent fixture-based financial assertions remain
in the existing indicator suite; the full mutation differential uses fresh
instances of the same registered calculator as its reference.

Negative controls fail for a removed output, changed timestamp, corrupted
value, and an output exposed beyond the replay prefix. This matrix passes.
Per-output browser visual rendering and crosshair behavior for every
indicator/domain/mutation combination are not all exercised, so the
calculation and mapping contract is **COMPLETE** while the exhaustive
application overlay matrix remains **PARTIAL**.

## Mixed-domain synchronization

Task 15.4's Studio source-time leader/follower synchronization remains the
implemented boundary. Task 15.5 preserves the no-display-index rule and
exercises switching and replay-prefix behavior through the existing four
panel tests. It does not add cross-host groups or complete the requested
calendar/timeframe availability matrix. Different-timeframe final-candle
availability and all group membership races are not newly proven here.
Synchronization is **PARTIAL**; no claim of universal mixed-domain group
closure is made.

## Replay seek performance

Short forward seeks now feed intervening candles through incremental
indicator/session state when the distance is at most 16 bars and no
worker-backed indicator is attached. A repeated seek to the current cursor is
a no-op. Backward, long-distance, and worker-backed seeks retain full
source-prefix reconstruction to preserve exact causal state.

`npm run benchmark:replay-seek` was run with pinned Headless Chromium 156,
1200×520 viewport, DPR 1, EMA(14), RSI(14), and Bollinger(20,2), four warmup
seeks, and 30 measured targets per dataset. Results:

| Source candles | Overall p50 / p95 | Short forward p50 / p95 | Short backward p50 / p95 | Random p50 / p95 | Long forward |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 10,000 | 14.3 / 65.9 ms | 2.3 / 3.1 ms | 35.2 / 37.0 ms | 25.0 / 65.9 ms (10 targets) | 72.9 ms (1 target) |
| 100,000 | 177.4 / 833.1 ms | 6.2 / 8.8 ms | 439.0 / 461.1 ms | 317.1 / 833.1 ms (10 targets) | 942.1 ms (1 target) |

The 100k random-seek p95 goal below 250 ms is **MISSED**. The short-forward
and identical-cursor paths are responsive; random and backward seeks remain a
performance issue because exact indicator state is reconstructed from the
requested source prefix. Task 15.4's 829.9 ms p95 used four target positions,
so it is not a statistically matched before/after comparison with the
30-target run. Raw output is
`/home/akira/.local/share/openkline/task15-5/playwright/replay-seek-final.json`.

## Studio retained memory

The earlier run that enabled the global diagnostics hook is excluded because
that hook retained React scope and old panel snapshots. The corrected
production-like run disables it, uses CDP forced GC, compares equivalent
checkpoints, and captures warmup, cycle 10, cycle 30, and long-idle snapshots.
It still measures approximately **0.431 MiB/cycle** after repeated
new/restore, **0.607 MiB/cycle** on replace-empty, and **0.154 MiB/cycle** in
panel layout lifecycle; idle control is about **0.0004 MiB/cycle**. Canvas and
panel counts return to expected baselines, and timer instrumentation reports
one active timer with earlier timers cleared.

The corrected snapshots contain additional `getSnapshot` closures and generic
runtime objects, but traversal did not establish an application-owned strong
retainer path that explains the slope. The first path from the instrumented
run was harness-induced; the corrected run does not prove that a specific
React callback, timer, chart, or cache causes persistent growth. This remains
an **UNRESOLVED engineering risk**. No zero-leak claim is made and no
unconfirmed lifecycle change was introduced.

Private evidence:

- `/home/akira/.local/share/openkline/task15-5/playwright/heap-no-diagnostics/phase-16-5-4-heap-retainer-summary-latest.json`
- `/home/akira/.local/share/openkline/task15-5/playwright/heap-no-diagnostics/` (raw post-GC snapshots)
- `/home/akira/.local/share/openkline/task15-5/heap-instrumented-run/` (preserved instrumentation-contaminated run, excluded from production conclusions)

## Million-candle responsiveness

The final documentation performance gate measured one million source candles
at **1,081.7 ms action-to-screenshot**, **94 ms largest main-thread task**,
and 40 mapping chunks with p50 1.2 ms, p95 2.4 ms, and maximum 4.6 ms. The
matched Task 15.4 one-run observation was 1,076.1 ms and 96 ms. Total loading
was 5.6 ms slower and the largest task 2 ms lower. This remains below the
250 ms objective; it is a single startup observation, not a 30-sample
distribution. The same run reports `performance.memory` at 29.4 MB, CDP heap
used size of 274,994,208 bytes (about 262.3 MiB), 52.8 MB backing storage,
and sampled process RSS 870.5 MB. Full process memory decomposition is not
available from this gate.

## Verification

| Gate | Final result |
| --- | --- |
| `npm run typecheck` | PASS |
| `npm test` | PASS — 586/586 |
| `npm run api:check` | PASS — protected root API baseline unchanged |
| `npm run studio:check` | PASS — Core remains framework-independent with zero React/Next runtime dependencies |
| `npm run package:portability` | PASS — Core, React, and Widget runtime dependency counts are zero |
| `npm run package:smoke` | PASS — clean installed ESM tarball consumer; no publication |
| `npm run package:check` | PASS — tarball dry-run |
| Chromium Core browser suite | PASS — 147 passed, 6 existing skips |
| Chromium React browser suite | PASS — 105/105 |
| Pinned five-project React matrix | PASS — 514 passed, 1 existing skip |
| Pinned five-project Core matrix | 690 passed, 74 existing skips, 1 Firefox timeout under parallel load; focused rerun of the affected drawing lifecycle spec passed 2/2 |
| `test:react:production` | PASS — 2/2 using isolated build and Playwright output directories |
| `docs:build`, `docs:verify`, `docs:api:check`, `docs:examples:check`, `docs:basepaths` | PASS — 33 routes, 159 API reference documents, 46 examples; base paths `/`, `/openkline/`, and `/products/charts/openkline/` |
| `docs:performance` | PASS — one-million largest task 94 ms; one-run result above |

The pinned Core matrix retains its initial timeout alongside the successful
focused rerun; the matrix is not represented as an all-green uninterrupted
run. The first `docs:basepaths` attempt raced with a package rebuild and
failed to resolve a temporary `openkline` build; a sequential rerun passed.
The production gate's first attempt hit root-owned default build/test output
from previous containers; the supported isolated output-directory rerun
passed without changing assertions.

## Mandatory objective classification

| Objective | Status | Verified | Remaining risk |
| --- | --- | --- | --- |
| Replay source revision correctness | **COMPLETE for the confirmed stale-revision path** | Same-length source replacement; replay mutation rejection; corrected datafeed reconnect; exact prefix reconstruction | Full provider race matrix remains partial under the next row |
| Live provider/reconnect replay handling | **PARTIAL** | Suspended stale realtime callback, exit, corrected same-length bars, subscription cleanup | Disconnect/reconnect permutations, out-of-order requests, symbol/timeframe races, destroy during request |
| Replay causality and future isolation | **COMPLETE for tested chart/domain matrix** | 40 same-prefix/different-future comparisons plus forward/reverse/style tests | Broader randomized end-to-end host cases are not exhaustive |
| Transactional workspace restoration | **PARTIAL** | Staged existing restore path; malformed JSON leaves current workspace intact; injected quota failure preserves the single combined Workspace v1 plus extension storage value | Disabled/read-failing storage, interrupted/concurrent restore, unavailable symbol, and all-host extension validation matrix |
| Indicator mutation and replay correctness | **COMPLETE for registry calculation/projection contract** | 29 definitions, eight domains, mutation/replay prefixes, negative controls | Exhaustive per-output browser rendering/readout matrix |
| Mixed-domain synchronization | **PARTIAL** | Existing Studio source-time group behavior and four-panel tests | Cross-host groups, full timeframe/calendar semantics and race matrix |
| Replay seek performance | **MAJOR performance issue** | 30 targets per 10k/100k, short-forward and repeated-target paths measured | 100k overall p95 833.1 ms; 250 ms random-seek goal missed |
| Studio retained memory | **MAJOR unresolved engineering risk** | Corrected no-diagnostics post-GC run, idle/control slopes, snapshots and ownership counts | Exact retaining path and confirmed fix not established |

There is no known unresolved future-data exposure in the exercised replay
paths, no reproduced stale same-length source bug after the revision fix, and
no reproduced destructive workspace restore. The incomplete provider and
workspace failure matrices are still engineering verification gaps, not
proven safe behavior for every host failure mode.

## Recommendations

- **Task 15 engineering closure:** **PARTIAL / not closed.** Retention
  attribution and the host-wide workspace/provider failure matrices remain.
- **Financial correctness:** **GO for tested source-prefix calculations and
  indicator mutation contracts.** Maintain source-only analytical ownership.
- **Workspace and data safety:** **PARTIAL.** Keep the existing extension
  envelope; finish failure injection before claiming host-wide transactional
  restore.
- **Replay readiness:** **GO for deterministic prefix replay and short-step
  use; PARTIAL for provider edge cases and random-seek performance.**
- **Multi-chart readiness:** **PARTIAL**, limited to existing Studio source-time
  synchronization evidence.
- **Task 16:** **GO for independent professional interface design work.** Keep
  Task 15.5's correctness and persistence owners intact; do not represent the
  Task 15 engine as fully closed, and do not fold this work into a release
  claim.
- **Stable API and commercial redistribution:** remain separate owner
  decisions; this task did not promote exports or change licensing.

## Review commands and evidence

Run the final checks with:

```sh
npm run typecheck
npm test
npm run api:check
npm run studio:check
npm run package:portability
npm run package:smoke
npm run package:check
npm run test:browser
npm run test:react:browser
npm run test:react:production
npm run docs:build
npm run docs:verify
npm run docs:api:check
npm run docs:examples:check
npm run docs:basepaths
npm run docs:performance
npm run benchmark:replay-seek
```

The Task 15.4 visual review ZIP remains at
`/home/akira/.local/share/openkline/task15-4/openkline-task15-4-visual-review.zip`.
Task 15.5 changed no broad application appearance; the screenshot package is
preserved unchanged.
