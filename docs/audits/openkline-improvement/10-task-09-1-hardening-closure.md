# Task 09.1 — Performance, Architecture and Quality Hardening

## Executive summary

This task used the verified `staging` start commit
`079da9a210db4728715840fd0c8abef82b908a7b` as the primary baseline. It improves
exact Heikin-Ashi mutation handling, built-in rolling extrema, built-in
historical-correction recomputation, trusted built-in result ownership, and
the benchmark instrumentation used to separate synchronous work from
next-animation-frame latency. Reference tests pass for the new paths.

The work reduces the matched 100k Heikin-Ashi append p50 from 10.7 ms to 3.4
ms, and cuts the 17-indicator 100k add workload from 1,127.0 ms to 750.7 ms in
Canvas2D and from 1,592.6 ms to 1,176.3 ms in the software-WebGL2 hybrid.
Five 100k historical corrections fell from 2,659.6 ms to 321.0 ms in the
browser-update fixture. That remains above the 250 ms target. Exact 100k
Heikin-Ashi fit/navigation remains about 33 ms in the dense harness, the
software-WebGL2 all-indicator workload remains above one second, and
object-tree virtualization, full drawing-tool semantic coverage, full
responsive layout closure, and browser/device accessibility work remain
unfinished or blocked.

Task 09.1 therefore does **not** close all actionable work from Tasks 06,
07–08 and 09. No Task 10 work was started.

## Git and scope

At start, local and remote refs matched:

| Ref | Expected and observed start SHA |
| --- | --- |
| `main` / `origin/main` | `0c87e7e6fa851f475ee656dfd4a5f711262180f9` |
| `staging` / `origin/staging` | `079da9a210db4728715840fd0c8abef82b908a7b` |

`main` was an ancestor of `staging`, and the worktree was clean. All source,
test, benchmark and documentation changes in this task are on `staging`. No
merge or reset of `main` was performed. The main SHA remains
`0c87e7e6fa851f475ee656dfd4a5f711262180f9`; a normal push of the completed
staging commit is the final repository step.

## Consolidated closure matrix

“Before” uses the Task 06, Task 07–08 and Task 09 reports. New measurements
are kept separate from those historical runs unless the two rows below name
the same controlled scenario.

| Item | Before Task 09.1 | Task 09.1 result and evidence | Classification |
| --- | --- | --- | --- |
| OK-004 Studio initial layout | Open; responsive captures existed, but the initial-view chart-first acceptance was not established. | Re-inspected current Studio captures and responsive suites. This task made no Studio layout change; the specified initial viewport and chart/switcher requirements are still not asserted as a pair. | **Open** |
| OK-005 Dense-series performance | Partial; display-only LOD preserved detail, while 100k Heikin-Ashi fit/navigation remained around 33 ms. | Heikin-Ashi derived data now extends or recomputes its affected suffix on append, replacement and insertion; cached LOD blocks can be reused across new derived-array identities. In a matched 100k run append p50/p95 improved 10.7/24.8 → 3.4/9.4 ms and latest replacement 6.4/8.1 → 3.0/4.2 ms. Fit/navigation measured 28.9/33.5 ms before and 33.3/33.4 ms after in this harness; the 16.7 ms target is not met. | **Partially resolved** |
| OK-006 Historical corrections and append | Partial; full correct recomputation exceeded 250 ms for five corrections. | Trusted built-ins reuse a corrected prefix/checkpoint and replay the entire affected suffix. The chart-level 100k five-correction fixture fell 2,659.6 → 321.0 ms; five-correction target remains unmet. One-correction 100k p50/p95 changed 92.0/114.1 → 62.8/88.6 ms Canvas2D and 68.1/91.7 → 40.3/64.5 ms software WebGL2. A separate 100-append fixture averaged 3.046 ms/update after the change; its matched baseline average was 2.999 ms, and this is not a per-call median. | **Partially resolved** |
| OK-007 Shared design system | Partial; token/component/icon adoption varied by retained surface. | Re-reviewed shared tokens, components and registry use documented in Task 09. The task did not migrate additional UI modules. Existing Workbench, Widget, Studio, Terminal, vanilla and React checks pass in the available environments; complete same-component adoption and cross-surface state/overlay parity are not established. | **Partially resolved** |
| OK-008 Browser compatibility | Partial; three Mobile Chrome failures were recorded in one concurrent matrix; WebKit and Mobile Safari did not launch. | Two consecutive full available-browser core compatibility runs completed with 187 passed and 23 expected skips each for Firefox and Mobile Chrome. The full matrix still had 210 WebKit/Mobile Safari launch failures caused by missing host `libicu74` and `libflite1`; React compatibility had 249 passed, 48 not run, and 118 corresponding launch failures. No retries or assertions were weakened. | **Environment-blocked** |
| OK-010 Widget narrow-container behavior | Partial; browser emulation existed, but physical touch behavior remained unverified. | Existing Widget responsive, accessibility and touch-target assertions remain green. No Widget UI change was made. Physical iOS and Android verification was not available. | **Partially resolved; physical-device check environment-blocked** |
| OK-011 Drawing UI and overlays | Partial; mobile and desktop drawing controls were covered, with collision and object-tree gaps. | Re-inspected existing Workbench/Studio/Terminal drawing screenshots and current tests. The task changed no drawing UI. Complete overlay-collision coverage at the requested sizes, axes, themes, renderer modes and RTL remains absent; Object Tree is not virtualized. | **Partially resolved** |
| OK-015 Drawing geometry, interactions and performance | Partial; 96 canonical tools and 3 aliases were registered, with family-level geometry coverage and a linear hit-test scan. | Hit-test reference equivalence remains true for 100/1,000/5,000 drawings in distributed/offscreen, dense-overlap and guaranteed no-hit scenarios. At 1,000 no-hit queries p95 was 0.1258 ms versus 0.2578 ms for the prior defensive-snapshot reference. Chart pan p95 was 17.6 ms in the 1,000-drawing Canvas2D benchmark and 44.3 ms in the software-WebGL2 drawing-heavy sample. No spatial index or all-tool interaction matrix was added. | **Partially resolved** |
| OK-018 Accessibility and localization | Partial; automated contrast, axe, keyboard, responsive and RTL checks existed; no screen-reader/device review. | Current Chromium core and React suites, including axe, focus, contrast, reduced-motion, reflow and drawing-dialog checks, pass. No physical-device or screen-reader review was performed; WebKit is unavailable. Automated checks alone do not establish WCAG conformance. | **Partially resolved; manual checks environment-blocked** |
| OK-019 Vanilla layout and indicator legends | Open; the requested viewport matrix and all indicator pane labels were not established. | Existing example and browser captures were reviewed; this task made no example layout change and did not add the full viewport/legend assertions. | **Open** |
| OK-020 Benchmark and memory methodology | Partial; scripts reported useful frame and heap proxies but not completed paint or GPU time. | Added repeated p50/p95 synchronous correction/update reporting, dense HA mutation samples, deterministic offscreen no-hit cases, separated append/correction browser instrumentation, and a free-port/readiness check for lifecycle runs. No completed paint/GPU timing, representative hardware GPU run, heap snapshot retainer proof, or full 1/2/4-chart memory-retention matrix was obtained. | **Partially resolved** |
| OK-022 Indicator calculation/rendering | Partial; all 17 built-ins took 1,127.0 ms Canvas2D and 1,592.6 ms software WebGL2 in the baseline; reference behavior was tested. | Exact monotonic queues replaced repeated window scans for Stochastic %K, Williams %R and Donchian Channels. Internal built-in ownership avoids an unnecessary result clone while public `getResult()` remains defensive. All 17 built-ins measured 750.7 ms Canvas2D and 1,176.3 ms software WebGL2. Canvas2D met the 1,000 ms target in this run; software WebGL2 did not. First-indicator next-rAF was 16.2/16.5 ms. | **Partially resolved** |

No item above is classified resolved. The table separates completed engineering
work from remaining owner or environment decisions.

## Bottlenecks measured and changes retained

### Storage, derived data and coordinate invalidation

The 100k Heikin-Ashi path previously regenerated the derived candle sequence
after each mutation. `SeriesCollection` now uses the store mutation revision
and index: append derives one new candle, while replace/insert recompute only
the affected derived suffix. It still copies the output array so consumers
holding an earlier renderer snapshot see immutable data; append therefore
retains O(n) array-copy cost. The renderer LOD cache now follows source
identity plus contiguous mutation revision rather than requiring output-array
identity, so it can update the affected display blocks.

Indicator updates also rebuilt the shared time union even when trusted
built-in output times are guaranteed to be a subset of primary candle times.
The chart now carries an internal-only coverage fact for built-in update
results. Custom indicators and normal public set-data operations retain the
previous validation and union path.

### Indicator calculations and historical corrections

Stochastic %K, Williams %R and Donchian Channels had repeated window extrema
work. A shared monotonic-index-queue helper computes exact rolling highs and
lows in linear time. Deterministic reference tests exercise periods 1, 2, 7,
17, 257 and greater than the input length.

Built-in calculation results are already internally owned by the trusted
built-in definitions; they no longer receive a second complete deep clone.
External `getResult()` still returns a defensive copy, and untrusted custom
definitions retain the defensive internal copy path. For a supported built-in
historical correction, the engine truncates the affected output prefix,
restarts from a single per-instance checkpoint where valid, and replays each
input candle from the checkpoint through the end. It never truncates recursive
propagation. Missing state paths, custom indicators and unsupported
calculators retain the full reference fallback. Tests compare every output of
all 17 built-ins across repeated corrections and a later append.

### Drawing and rendering

The drawing cache still sorts once by mutation revision and scans candidates
for each query. The new no-hit workload shows an advantage over repeatedly
cloning and sorting a defensive snapshot, but does not change the linear
candidate complexity. No spatial index was attempted in Task 09.1; the
worst-case scan and object-tree DOM path remain follow-up work, with the Object
Tree still without virtualization.

The renderer benchmark now reports synchronous update execution separately
from input-to-next-rAF. Neither metric is completed paint/presentation or GPU
completion. The current software-WebGL2 run did not use timer queries or
readback. Drawing-only invalidation, context restoration and permanent
Canvas2D fallback continue to use the established shared scene and annotation
layer.

## Controlled performance results

Primary environment: Node v24.22.1, Linux x64, AMD Ryzen 9 7900X3D (24 logical
CPUs), headless Chromium 158, DPR 1. The renderer workload used 1200×620 CSS
pixels, three warmups and 20 interaction samples; correction samples used 10
repetitions. Chromium reported software WebGL/SwiftShader. Dense HA used the
existing deterministic 10k/100k renderer fixture. A single run per committed
tree is retained for each comparison; these results are observations, not a
universal device claim.

| Scenario | Baseline at `079da9a` | Task 09.1 worktree | Interpretation |
| --- | ---: | ---: | --- |
| 100k Heikin-Ashi append, synchronous call p50/p95 | 10.7/24.8 ms | 3.4/9.4 ms | Lower with incremental exact conversion. |
| 100k Heikin-Ashi latest replacement p50/p95 | 6.4/8.1 ms | 3.0/4.2 ms | Lower; suffix still propagates. |
| 100k Heikin-Ashi historical correction p50/p95 | 6.0/9.6 ms | 6.5/10.3 ms | No measured improvement in this small sample. |
| 100k Heikin-Ashi fit frame / navigation | 28.9/33.5 ms | 33.3/33.4 ms | Around two frame intervals in the harness; 16.7 ms target missed. |
| Five 100k chart-level historical corrections | 2,659.6 ms total | 321.0 ms total | Large reduction; 250 ms target missed. |
| 100k single correction, Canvas2D p50/p95 | 92.0/114.1 ms | 62.8/88.6 ms | Still above 50 ms p50 target. |
| 100k single correction, software WebGL2 p50/p95 | 68.1/91.7 ms | 40.3/64.5 ms | p50 meets 50 ms; p95 does not. |
| 17 built-ins, 100k candles / four panes, Canvas2D | 1,127.0 ms | 750.7 ms | 33% lower; under 1,000 ms in this run. |
| 17 built-ins, 100k candles / four panes, software WebGL2 hybrid | 1,592.6 ms | 1,176.3 ms | 26% lower; still above 1,000 ms. |
| First indicator to next-rAF, Canvas2D / software WebGL2 | 16.1/16.8 ms | 16.2/16.5 ms | Next-rAF only, not completed paint. |
| All indicator results to next-rAF, Canvas2D / software WebGL2 | 78.2/134.5 ms | 77.3/138.7 ms | Frame/presentation boundary; not GPU completion. |
| 100k updates, 100 calls, average synchronous update | 2.999 ms | 3.046 ms | Aggregate fixture; not a measured median and no improvement. |
| 1m candles, data preparation / load | 121.9/255.3 ms | 129.6/248.5 ms | Similar one-run results; not a material change. |
| 1m pan p50/p95, action-to-next-rAF | 16.5/17.6 ms | 16.5/17.0 ms | Slight p95 change; no consistent repeated-run claim. |
| 1m used-JS-heap proxy before/after destroy | 244.05/115.23 MB | 244.06/115.28 MB | No material memory reduction; not RSS or GPU memory. |
| 1,000-drawing worst-case no-hit p95 | Not separately measured | 0.1258 ms vs 0.2578 ms snapshot reference | Equivalent hit results; this is a hit-test microbenchmark, not frame time. |

The separate high-scale run covered 10k, 100k and 1m. It showed 100k load
30.3 ms after versus 25.2 ms baseline in that harness; single-run variation
means this task does not claim an initial-load improvement. In the dense
100k HA run, `fitFrameMs` did not improve. The current bottleneck is exact
recursive derived-data and geometry work at the visible/frame boundary after
large data or viewport changes. No approximate financial input or skipped
render path was introduced to mask it.

The earlier Task 06 values of 1,248.0/1,679.4 ms for indicator addition and
474.6/357.3 ms for correction totals remain in the historical Task 06 report.
They were not substituted for the newly measured `079da9a` baseline of
1,127.0/1,592.6 ms and 2,659.6 ms in the separate five-correction fixture.
The workloads and report timings are not silently merged.

## 10k, 100k and 1m data, memory and lifecycle

The high-scale harness kept exact source and displayed lengths equal at all
three sizes. At 1m, load was 248.5 ms after versus 255.3 ms baseline; p95 pan
was 17.0 versus 17.6 ms; the after run recorded one 428 ms long task and 378
ms total blocking time. Browser heap-proxy readings were approximately
244 MB before destruction and 115 MB after the object was destroyed. These
values do not represent process RSS and do not prove retention or release.
The historical 1.8 GB process-RSS observation belongs to the earlier Task 06
run and is not compared directly with these heap figures.

Ten lifecycle cycles at 1, 2 and 4 charts returned owned canvas counts and
internal registrations to zero. Disposal p95 was 6.4, 8.3 and 12.2 ms. Heap
readings were unchanged across each dispose sample; the harness did not prove
collection for an application-retained destroyed Chart object. The Studio
heap-retainer run found no confirmed application retainer path, but retained
an unexplained After-New slope of 2.567 MB/cycle and replacement-empty slope
of 2.853 MB/cycle. This remains suspicious and unproven. It is not marked as a
fixed memory leak. No browser GPU-memory measurement was available.

## Indicator and drawing correctness

The new rolling-extrema tests compare Stochastic %K, Williams %R and Donchian
outputs against a deterministic direct-window reference, including warm-up,
period one, sparse-size and oversized-window cases. The historical correction
test runs each of the 17 built-ins through repeated same-index corrections
and a subsequent append and compares all output points with a fresh instance.
The existing suite continues to cover append/latest replacement and custom
indicator behavior. This does not establish numerical reference cases for
every indicator parameter combination or every first/middle/last correction.

The canonical drawing inventory remains **96 tools plus 3 aliases**. The
registered catalog, specialist icons and gallery each derive canonical
identity from the live definitions. Existing deterministic drawing tests and
the hit-test benchmark verify reference equivalence at 100, 1,000 and 5,000
objects. The drawing coverage matrix still marks many tools as family-level
catalog contracts; there is no new claim that every tool has a specialized
financial formula or full create/edit/undo/persist interaction test.

## Shared UI, visual and accessibility evidence

The existing standalone gallery contains **166 entries**: 96 canonical
drawing icons, 63 general UI icons and 7 chart-style icons. Browser tests
assert all 96 canonical drawing entries, all registered cards, and 16/20/24
previews with default, active, selected and disabled states in light and dark
themes. Full light/dark screenshots were inspected in top, middle and bottom
sections. The retained interface uses the original OpenKline registry and
does not add an icon runtime dependency.

Matched 1280×720 CSS-pixel Chromium captures from the Task 09 baseline and
Task 09.1 worktree were compared at the same browser project and DPR. Both
full 166-entry gallery images had zero differing pixels. Existing matched
Studio light/dark full-page, selected-drawing mobile Workbench, and Terminal
mobile images also had zero differing pixels. This confirms no visual
regression in the unchanged UI states; it does not demonstrate a visual
improvement. The selected-drawing desktop, properties and Object Tree states
remain available in the Task 09 baseline capture set and were re-inspected.

Shared token/component adoption across Workbench, Widget, vanilla, React,
Studio and Terminal remains as documented by Tasks 07–09. This task did not
redesign those surfaces. Responsive visual evidence exists for 1440×900,
1280×720, 768×1024, 390×844 and 320×568 in existing suites. The acceptance
matrix still lacks a full matched screenshot and overlay-collision pass for
each surface/container, theme, RTL, DPR and renderer combination.

Current Chromium and React browser suites include axe-core, focus management,
keyboard, contrast, RTL, touch-emulation and reduced-motion checks. No physical
device or screen reader was tested. Automated checks are not a WCAG
conformance claim.

## Browser compatibility and environment blockers

The full browser compatibility command retained raw failure output. Firefox
and Mobile Chrome completed in two consecutive core compatibility runs with
187 passes and 23 expected skips each. The full matrix’s 210 failures were
WebKit and Mobile Safari launch failures before test execution; the host lacks
`libicu74` and `libflite1`. The React compatibility command recorded 249
passes, 48 cases that did not run, and 118 corresponding WebKit/Mobile Safari
launch failures. The three concurrent Mobile Chrome failures recorded during
Task 09 did not recur in these sequential available-browser runs. No system
packages were installed.

Provisioned WebKit and Mobile Safari runs are still required. Physical-device
touch behavior and screen-reader navigation remain unverified. Exact setup
requirement is to run the same Playwright commands in a host/container with
the project’s installed WebKit runtime dependencies and capture its native
test output; no test is skipped to claim completion.

The stricter `scripts/browser-verification.mjs` workflow uses only
Playwright-managed binaries. Its full run produced a parseable report: 99
Firefox tests passed and 6 were skipped; all 105 Chromium and 105 Mobile
Chrome cases failed to launch because the managed Chromium binary is absent,
and all 105 WebKit and 105 Mobile Safari cases failed to launch because of the
missing host libraries. These are launch failures before application test
execution, not 420 product assertions. The harness now captures child output
directly to evidence files, avoiding the prior `ENOBUFS`, and emits a concise
console summary while retaining the complete report and hashes on disk.

## Verification

| Gate | Result |
| --- | --- |
| `npm run typecheck` | Pass. |
| `npm test` | Pass, 508 tests. |
| `npm run api:check` | Pass; public API baseline unchanged. |
| `npm run studio:check` | Pass. |
| `npm run test:browser` | Pass, 101 passed / 4 existing skips. |
| `npm run test:react:browser` | Pass, 85 passed. |
| `npm run test:react:production` | Pass, production Next build and 2 browser cases. |
| `npm run test:browser:compat` | Firefox/Mobile Chrome passed; WebKit/Mobile Safari blocked by missing host libraries as described above. |
| `npm run test:react:compat` | Available Chromium/Firefox/Mobile Chrome projects passed; WebKit/Mobile Safari launch blocked. |
| Playwright-managed browser verification | Firefox: 99 passed / 6 skipped; the other four project launches were blocked by the absent managed Chromium binary or missing WebKit host libraries. Full JSON and launch logs are retained. |
| Next example dependency audit | The prior moderate `semver` advisory was fixed by updating the lockfile from 7.8.5 to 7.8.6; `npm audit --json` now reports 0 vulnerabilities. |
| `npm run package:portability` | Pass; no core/React runtime dependency added. |
| `npm run package:smoke` | Pass; local consumer smoke only, no publish. |
| `npm run package:check` | Pass; package dry-run only. |
| `npm run benchmark:webgl` | Pass; software-WebGL benchmark evidence. |
| `npm run benchmark:dense-ohlcv` | Pass; exact HA and dense-series observations. |
| `npm run benchmark:high-scale` | Pass; 10k, 100k, 1m and multi-chart observations. |
| `npm run benchmark:drawings` | Pass; deterministic reference-equivalent hit tests and pan samples. |
| Multi-chart lifecycle benchmark | Pass; 1/2/4 chart cycles with zero remaining owned canvas/registration counts. |
| Studio heap-retainer investigation | Completed; suspicious slopes remain unproven. |
| Next example production build | Pass via `test:react:production`; generated `next-env.d.ts` and `tsconfig.json` were restored to their starting tracked content. |
| Accessibility/contrast checks | Pass in the existing Chromium suites; manual device and screen-reader checks not run. |
| `git diff --check` | Pass after final source and documentation review. |

The existing release-readiness diagnostic reported `NOT READY`. Its
repository gate requires the approved `main` branch, while this task was
explicitly limited to `staging` and the worktree was being edited. The
broader offline consumer smoke also blocked: missing cached npm metadata
produced `react@undefined` / `ERESOLVE`; no force or legacy peer resolution was
used. The managed-browser gate is described above. The Next audit finding
from that diagnostic has since been remediated. The separate local
`package:smoke` gate passed. Owner-controlled effective-license,
third-party-notice, visual-baseline and release-authorization gates remain
open; physical-device and formal assistive-technology checks remain untested.
This is not a request or authorization to publish.

No release/package was published. Root licensing, release authorization and
commercial redistribution policy were not modified. Passing the local package
checks is not a commercial clearance decision.

## Private evidence and visual manifest

Large logs, benchmark JSON, browser output and screenshots are retained under
`/home/akira/Projects/git-contribute/OpenKline-task091-private-evidence/`.
The private manifest records the baseline SHA, final captured worktree, exact
benchmark names, browser and viewport, metric boundaries, screenshot paths,
and SHA-256 checksums. Audit patterns and remediation details stay outside
this repository. No claim is made that external clones, forks, caches or
GitHub-managed refs were purged.

## Remaining engineering work

Before Task 10, close or explicitly rescope the still-actionable items in the
matrix: bring 100k Heikin-Ashi frame work closer to one frame without
approximating recursive output; bring five corrections below 250 ms and
reduce Canvas2D per-correction p50 below 50 ms; reduce software-WebGL2
indicator add time below one second or measure a suitable GPU path; complete
specialized drawing and interaction coverage; virtualize or otherwise scale
the Object Tree; prove memory retention behavior for application-retained
destroyed charts and repeated Studio state changes; and complete the remaining
layout, WebKit, physical-device and screen-reader checks. These are existing
Task 06/07–09 closure items, not authorization for Task 10 feature work.
