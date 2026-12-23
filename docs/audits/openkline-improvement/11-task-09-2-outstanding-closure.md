# Task 09.2 — Outstanding Engineering Closure

## Decision

This delivery closes several implementation gaps from Tasks 06, 07–08 and 09,
including a shared virtualized object-list implementation, per-canonical
drawing lifecycle fixtures, Studio and Vanilla regressions, and WebGL2 pane
geometry reuse. It does **not** close every acceptance criterion. Historical
correction, dense HA frame latency, retained-heap attribution, some drawing
overlay collisions, and clean whole-matrix browser qualification remain open
or blocked. Task 10 should not start yet.

## Git and scope

Work remained on the existing `staging` branch. The starting remote SHAs were
verified as `origin/staging=078845b397d21ab7bea732bc70dfdf20821bd2b4` and
`origin/main=0c87e7e6fa851f475ee656dfd4a5f711262180f9`. `main` remains an
ancestor of `staging`. No main mutation, history rewrite, force push, feature
merge to main, release, or package publication was performed. Changes were
committed incrementally and are to be pushed with a normal staging push.

The recorded task sequence includes these local staging commits:

| Commit | Change |
| --- | --- |
| `fe89e2e` | Virtualized shared Object Tree list |
| `294c63d` | Per-canonical drawing lifecycle coverage |
| `19bb820` | Studio, Vanilla and layout corrections |
| `9400e41` | Historical correction and dense-series paths |
| `7a6c373` | Reuse unchanged WebGL pane geometry |
| `3df690f` | Studio responsive and drawing interaction regressions |
| `8fc4d3a` | Bound Studio state retention and mobile workspace controls |
| `519fc1f` | Keep point-store suffix helper internal to the public API |
| `a984967` | Keep Vanilla indicator legends lifecycle-safe |
| `dbb7098` | Stabilize mobile workspace focus and drawing checks |

The final staging HEAD, ordinary push result, and unchanged remote main SHA are
recorded in the delivery response after push verification.

## Closure matrix

| Item | Original criterion | Task 09.2 production work and evidence | Status |
| --- | --- | --- | --- |
| Object Tree | Efficient 100/1,000/5,000 objects, bounded DOM, stable selection, search, focus, scroll and object ownership. | Added framework-neutral `VirtualList` and adopted it in Workbench, Studio and Widget object lists. Stable keys, five-row overscan, selected-row reveal, focus repair, scroll anchoring, keyboard navigation and disposal are covered. At 100/1,000/5,000 rows the measured list retained 14–19 visible rows and 31 total DOM descendants, with 14–19 rows rendered; initial, scroll, filter, selection and mutation samples were 0–1 ms. The performance fixture is a shared-list synthetic drawing catalog; it is not a full app-level 5,000-drawing browser scenario. Group, visibility, lock, delete and multi-chart ownership continue to use existing chart state and tests. | **Partially resolved** |
| OK-015 drawing catalog | Every one of 96 canonical tools represented in geometry/interaction coverage; specialized financial geometry verified. | A deterministic per-definition fixture checks declared anchor bounds, invalid anchors, non-empty geometry, probe hit, selection, first-anchor and whole-object movement, line styling, preview commit/cancel, undo/redo, hide/show, lock, serialization/restoration and deletion history. Browser catalog workflow creates all canonical tools. Domain reference assertions cover selected financial/geometric families. The matrix explicitly distinguishes shared lifecycle coverage from specialist formula references and browser combinations. | **Partially resolved** |
| OK-015 hit tests | Topmost deterministic hit results and improvement at 100/1,000/5,000, including no-hit/offscreen/overlap. | Cached topmost order remains; deterministic candidate results match the reference for distributed/offscreen, dense overlap and worst-case no-hit sets. No-hit p95 was 0.0771 ms at 1,000 and 0.7698 ms at 5,000. These costs are small compared with pan frames, so no spatial index was introduced. Current 1,000-drawing Canvas2D pan p95 was 16.7 ms in one run. | **Partially resolved** |
| OK-004 Studio | At 1440×900 show chart and primary controls without scrolling; at 390×844 show chart and panel switcher. | Studio initial layout, focus visibility and mobile active-panel controls were corrected and covered in React browser tests. Current desktop/mobile chart-first captures were inspected. The 390px top action strip remains horizontally scrollable and its trailing controls are not all visible at once. | **Partially resolved** |
| OK-019 Vanilla | Use available viewport, expose each indicator pane’s title/value and avoid axis clipping/empty space. | Fixed stale indicator legend subscriptions; shortened the chart at 390px so all three indicator title/value cards fit in the initial viewport, retained 460px chart height at 320px to avoid collapsing five panes, and clamped Canvas2D edge labels inside the pane while suppressing adjacent duplicate date labels. Chromium assertions cover 1440×900, 390×844 and 320×568; current captures were inspected at full resolution. Broader theme/RTL/DPR/backend combinations remain outside this focused example check. | **Partially resolved; reported clipping corrected** |
| OK-010 Widget | Responsive controls, touch targets, watchlist/secondary panel open/close and physical iOS/Android operation. | Shared virtual list adoption, responsive control tests and mobile width evidence remain green. A 320px two-chart layout keeps chart/panel controls present but compresses the second unbound chart. Physical touch verification was unavailable. | **Partially resolved; physical devices blocked** |
| OK-007 shared UI | Reuse shared primitives and styles across retained products. | The shared virtual-list implementation is now used by Workbench, Studio and Widget; shared icon/token/component adoption from Tasks 07–09 remains. This task did not build a universal app shell or migrate every control. | **Partially resolved** |
| OK-011 overlays | Keep dialogs, tree, handles, notifications, menus and axes from obscuring one another; restore focus. | Studio dialog placement and focus restore, responsive top controls, and drawing-menu handling received regression fixes. Captures confirm the centered properties dialog and selected drawing toolbar. A Workbench screenshot still shows a status toast over the chart’s lower time-axis region, so full collision handling is open. | **Partially resolved** |
| OK-005 dense series | Exact HA fit/navigation within one frame where practical, plus scalable dense draw work. | HA mutation paths remain exact and preserve prior snapshots; no structural-sharing change was made because the published array API is immutable and full recursive HA suffixes must propagate. Current 100k HA preparation p50/p95 is about 1.3/1.8 ms, while action-to-next-rAF is about 17.9/18.3 ms and second-rAF about 33.3/33.4 ms. The one-frame target remains unmet. | **Partially resolved** |
| OK-006 corrections | Five 100k historical corrections ≤250 ms; each ≤50 ms; append median ≤5 ms. | Existing exact checkpoint/suffix replay is retained. Current Canvas2D five-correction p50/p95 was 306.5/321.6 ms and individual correction 59.9/84.7 ms. Software WebGL2 was 200.5/216.0 ms for five and 35.9/57.7 ms individually. Chart-level append p50 was 31.9 ms Canvas2D and 12.0 ms WebGL2 in the 100k fixture. The work preserves recursive suffix propagation; repeated synchronous corrections and indicator/renderer invalidation remain the measured costs. | **Partially resolved** |
| OK-022 indicators | 17 built-ins over 100k/four panes ≤1,000 ms and first completed render ≤50 ms; reference correctness. | Canvas2D add total was 774.4 ms and software-WebGL2 hybrid 758.4 ms in the current run. First-indicator action-to-next-rAF was 15.3 ms; all-indicator next-rAF was 73.2/133.6 ms (Canvas2D/WebGL2). Current WebGL2 reported 24 pane geometry builds, 39 cache hits and 113,166,576 uploaded bytes. No completed paint/GPU timing was available. All 17 built-in reference tests and correction equivalence tests pass. | **Partially resolved; calculation target met in this run** |
| OK-020 benchmark/memory | Repeated comparable timing; lifecycle, memory and completed-render boundaries disclosed. | Benchmarks distinguish synchronous calls, action-to-next-rAF, second-rAF, heap proxy and process-level observations. The one-million run includes Long Task/TBT and source/display counts. Multi-chart lifecycle reports one/two/four charts and released/retained references. Studio after-New slope is 0.8882 MB/cycle and replacement-empty is 1.022 MB/cycle; idle control is 0.0029 MB/cycle. Ownership counts return to baseline, but the slope is unexplained and cannot be called a fixed leak. Completed GPU work and matched RSS remain unavailable. | **Partially resolved; memory attribution open** |
| OK-008 browser matrix | Two clean full available-browser runs and provisioned WebKit where supported. | Managed Playwright Chromium and Firefox were provisioned in user space; Firefox and Mobile Chrome compatibility assertions completed without failures. WebKit/Mobile Safari failed before tests because host `libicu74` and `libflite1` are unavailable. Final full core Chromium run at one worker passed 104 with 4 expected skips. The preceding four-worker run passed 100, skipped 4 and failed 4: two navigations reported `ERR_NETWORK_CHANGED`, and two example module mounts did not finish. All four exact cases passed in a one-worker isolation run. Full React Chromium was 85 passed and one `ERR_NETWORK_CHANGED`; the exact lifecycle case passed 1/1 in isolation. Available React compat run 4 was 251 passed/1 intermittent Worker test error; that case passed 3/3 when isolated. No test assertions or retries were weakened. | **Environment-blocked plus parallel-run harness/network contention** |
| OK-018 accessibility/localization | Serious/critical automation findings absent, keyboard/focus/contrast/reflow/RTL, screen-reader and device review. | Available Chromium runs exercise axe, contrast, keyboard focus, dialog management, reduced motion, RTL, zoom/reflow, labels, touch-emulation and Object Tree semantics. These tests passed in the last React Chromium run except for the navigation failure. No physical device or screen reader was available; automation is not WCAG conformance. | **Partially resolved; manual reviews blocked** |

## Implementation and architecture notes

The object-list code is framework-neutral and owns the row window, stable
identity, keyboard handling, scroll anchoring and resize observation. Surface
adapters own their row markup and actions. Workbench’s update path is invoked
for object/group changes rather than chart pointer movement, so pointer hover
does not recreate list rows. Virtualization bounds rendered rows, but building
the input item array is still O(n) on a list mutation and group flattening is
not a persistent index. This is the simple measured choice; a tree index was
not added without evidence that list preparation is the current bottleneck.

The drawing test matrix now represents all canonical tools individually but
does not pretend a generic lifecycle contract proves every specialist
financial formula. The separate tool coverage matrix names specialized
assertions and remaining family gaps. Compatibility aliases resolve to
canonical types and are not counted as features.

WebGL2 reuse keys geometry by per-pane state so adding an indicator does not
reproject every unchanged pane. It does not defer renderer work past a
synchronous public mutation. Canvas2D is still the default and both backends
consume the same scene coordinates. The current benchmark uses Chromium 156
with SwiftShader; Task 09.1 used Chromium 158, so historic values are kept as
separate runs rather than presented as a fully matched pair.

No spatial index was retained. Reference-equivalent no-hit queries through
5,000 drawings stayed below 1 ms p95, while frame p95 is dominated by
annotation geometry and drawing submission. A safe index could add invalidation
and conservative-bound complexity without measurable user benefit at this
size. Infinite lines, rays, custom tools and offscreen-anchor candidates
continue through the reference geometry logic.

The O(n) immutable Heikin-Ashi output copy remains to protect renderer
snapshots; a persistent/chunked public representation would need a contract
change or an internal accessor with demonstrated compatibility. Recursive HA
correction still recalculates its suffix exactly. For indicator corrections,
each public call has synchronous calculation and rendering semantics; a new
batch API would be an API expansion and was not introduced. Current evidence
does not justify skipping intermediate mutations.

## Performance and memory evidence

Primary current renderer environment: Node v24.22.1, Linux x64, AMD Ryzen 9
7900X3D, headless managed Chromium 156, SwiftShader WebGL, DPR 1 and
1200×620 CSS-pixel renderer viewport. Renderer runs used three warmups and
20 pan samples; correction runs used ten repetitions. These are one-run
observations and should not be read as universal hardware performance.

| Workload | Task 09.1 reference | Task 09.2 current observation | Objective |
| --- | ---: | ---: | ---: |
| Five 100k corrections, Canvas2D p50/p95 | 321.0 ms total reported | 306.5/321.6 ms | ≤250 ms |
| Five 100k corrections, software WebGL2 p50/p95 | 216.0 ms p95 in prior run | 200.5/216.0 ms | ≤250 ms |
| 17 built-ins, 100k/four panes, Canvas2D | 750.7 ms | 774.4 ms | ≤1,000 ms |
| 17 built-ins, 100k/four panes, software WebGL2 | 1,176.3 ms | 758.4 ms | ≤1,000 ms |
| 100k HA append p50 | 3.4 ms | 1.4 ms | Preserve/improve |
| 100k HA fit/navigation action→next-rAF p95 | about 33 ms frame-boundary fixture | 18.3 ms | Approach 16.7 ms |
| 100k Canvas2D pan/zoom action→next-rAF p95 | 31.9 ms in earlier chart fixture | 31.9 ms in 100k indicator chart fixture | ≤16.7 ms where feasible |
| 1,000-drawing Canvas2D pan p95 | 17.6 ms | 16.7 ms | ≤16.7 ms |
| 1,000 drawing no-hit p95 | 0.1258 ms | 0.0771 ms | Reference equivalent/improve |

The correction table separates total wall time from sampled individual
correction distributions; these are different harness summaries. Correction
values for the same backend are retained as recorded and not silently
substituted.

| Candles/charts | Data prep | Load | Interaction p50/p95 | Heap proxy before→after destroy |
| --- | ---: | ---: | ---: | ---: |
| 10k / one chart | 2.2 ms | 5.1 ms | see private raw log | not a comparable RSS value |
| 100k / one chart | 14.8 ms | 28.7 ms | pan 16.6/16.9 ms | 52.1 MB; sample did not fall before/after destroy |
| 250k / one chart | 27.2 ms | 52.8 ms | pan 16.6/17.0 ms | 86.6 MB |
| 500k / one chart | 49.5 ms | 149.7 ms | pan 16.6/17.1 ms | 224.9→61.0 MB |
| 1m / one chart | 102 ms | 234 ms | fit 11.2/16.8, pan 16.7/17.0, zoom 16.7/16.8 ms | 280.7→115.1 MB |
| 2 charts / 500k each | 151.7 ms | 211 ms | pan 16.5/16.9 ms | 238.0→104.8 MB |
| 4 charts / 250k each | 148.6 ms | 220.9 ms | pan 16.7/17.2, fit 11.2/22.2 ms | 253.8→104.8 MB |

Heap values are the browser’s available JavaScript heap proxy, not process RSS
or GPU memory. The 1m run recorded one 385 ms long task and 335 ms total
blocking time. Historical Task 06 process RSS around 1.8 GB is not compared
directly with these JavaScript heap samples.

The latest Studio cycle run used explicit CDP garbage collection. It measured
an After-New slope of 0.8882 MB/cycle, near-zero idle slope of 0.0029 MB/cycle,
0.195 MB/cycle single-panel layout slope, and 1.022 MB/cycle replacement-empty
slope. A separate full-page teardown reduced heap proxy from 14.335 MB to
1.085 MB and DOM nodes from 3,561 to 4; instrumented listeners fell 648 to 0 and owned
canvas count 5 to 0. These are not retained-object paths and do not resolve
the upward per-cycle slope. The complete raw output and snapshot material
remain in the private evidence archive; no claim of “no leaks” is made from
canvas/context counts.

For this run, heap snapshots were captured after the twentieth New operation
and after the twentieth four-panel restore. The snapshots contain 2,026,400 /
4,616,268 nodes/edges after New and 2,251,848 / 5,071,359 after restore. The
snapshot graph has two canvas elements in the one-panel state and five in the
four-panel state; all five canvas elements in the latter have a strong path to
the GC root through the current `Window` → `Document` → Studio panel DOM. This
matches the live one/four-panel ownership counts and shows no additional
detached chart canvas retained outside the active document in these samples.
It does not explain the separate heap slope, which may involve non-canvas
objects or browser allocations. The original snapshots, summary and analysis
log are kept at `/home/akira/Projects/git-contribute/OpenKline-task092-private-evidence/memory/`
and checksummed in its private manifest.

At one/two/four-chart lifecycle levels (10k bars and eight drawings per
panel), disposal p95 was 5.0/6.9/9.8 ms, registration leak cycles were zero,
and owned canvas counts returned to zero. Retaining destroyed chart objects
retained more heap than releasing their references; this is expected while
the application holds those objects and is not reported as an application
leak. Heap snapshots are required to attribute the Studio slopes precisely.

## Visual inspection and accessibility

Current captures were inspected at full resolution for Studio 1440×900 and
390×844, Vanilla 1440×900, 390×844 and 320×568, Widget 320px, selected drawing/Object
Tree, and drawing properties. Studio initially displays the chart and primary
layout/symbol controls. Vanilla exposes all three indicator names and values
at 390px, retains a readable 460px chart at 320px, and keeps time labels inside
the plot at the edges. Before/after Vanilla screenshots at 1440×900 and
390×844 plus the 320×568 final capture are listed in the external evidence
manifest. Widget’s narrow two-chart state exposes
its controls but compresses the second unbound chart. The Object Tree and
properties dialog remain legible; a transient Workbench toast can overlap the
lower chart/time-axis region, which remains an open overlay defect. The full
private manifest records exact screenshot path, browser, viewport, DPR,
scenario, commit and SHA-256 after evidence copy.

Automated axe and contrast checks, keyboard/focus, dialog dismissal/restoration,
reduced motion, RTL and 200% zoom/reflow checks are present in core and React
browser suites. Android, iOS and screen-reader review were not possible. Manual
follow-up: use an Android Chrome device and iPhone Safari at 320/390 CSS-pixel
layouts, test touch pan/zoom/crosshair and every panel/drawing menu; then use
NVDA or VoiceOver to inspect chart summaries, icon names, tree row/group
announcements, dialog focus containment/restoration and live status updates.

## Browser and verification results

| Check | Result |
| --- | --- |
| `npm run typecheck` | Pass |
| `npm test` | 514 passed, 0 failed |
| `npm run api:check` | Pass; protected baseline has no removed/changed signatures or additive exports |
| `npm run studio:check` | Pass; core remains independent of React/Next runtime |
| `npm run package:portability` | Pass on isolated rerun; an earlier concurrent invocation raced a generated `dist/` build and failed to import one file |
| `npm run package:smoke` | Pass; ESM package install/import |
| `npm run package:check` | Pass; dry-run package content only, no publication |
| `npm run test:browser` | Final one-worker full run: 104 passed, 4 expected skips. Immediately preceding four-worker full run: 100 passed, 4 expected skips, 4 failed from two `ERR_NETWORK_CHANGED` navigations and two Vanilla module-mount timeouts. All four exact cases passed in a one-worker isolation run. |
| `npm run test:react:browser` | 85 passed, one `ERR_NETWORK_CHANGED` on reload; exact lifecycle case passed 1/1 in isolation |
| `npm run test:react:production` | Next production build and 2/2 Chromium production browser tests passed |
| Focused Vanilla layout browser case | 1/1 passed; widths 1440, 390 and 320; before/after 1440×900 and 390×844 images were manually inspected |
| Browser compat | Firefox and Mobile Chrome suites ran; no WebKit/Mobile Safari assertions executed because host libraries are missing. Full React available-browser run retained one intermittent Worker error that passed in three isolated repetitions. |
| Benchmark gates | `webgl`, `drawings`, `dense-ohlcv`, `high-scale`, multi-chart lifecycle and Studio heap-retainer ran; raw logs are external |
| `git diff --check` | Pass |

The four-worker core-browser failures above are preserved as failures; all
four cases passed in isolation and the complete serial suite passed, which
indicates parallel server/resource contention rather than a reproducible
product assertion. The React browser navigation failure likewise passed in
isolation. Compatibility runs were not two consecutive clean full matrices.
Strict WebKit/Mobile Safari remains environment-blocked by missing `libicu74`
and `libflite1`; no system packages were installed. Provisioned managed
Chromium/Firefox user-space executables were used. Physical Android, iOS and
screen-reader requirements are external environment blockers.

## Commercial independence and release gates

No third-party icon runtime or unapproved visual assets were added. Existing
license notices, root licensing state, provenance and release-authorization
gates remain intact. Accurate source attribution is preserved. No package was
published and no release was declared. Commercial redistribution clearance
remains an owner-controlled blocker and is separate from the engineering
items above.

## Changed files

The production, tests and docs are enumerated by the final `git show --stat`.
The principal work includes `src/design-system/virtual-list.ts`, Workbench,
Widget and Studio object-tree adapters, drawing lifecycle tests and coverage
docs, Studio/Vanilla browser tests and styles, WebGL pane geometry caching,
point-store API boundary, Vanilla indicator lifecycle handling, and responsive
focus/test fixture fixes. Detailed current files and hashes are captured in
the final report commit.

## Remaining work and Task 10 recommendation

Unmet engineering targets are five Canvas2D corrections ≤250 ms, individual
correction ≤50 ms, chart-level append ≤5 ms, 100k HA one-frame navigation,
matched software-WebGL2 drawing-heavy pan, explained Studio heap slope,
matched 1m RSS, completed paint/GPU timing, all overlay collision states,
specialized semantic references for remaining drawing definitions, and two
clean full available-browser compatibility runs. The WebKit/Mobile Safari
runtime dependency and physical-device/screen-reader checks are external
environment blockers. Release licensing/provenance authorization is owner
controlled.

**Recommendation: NO-GO for Task 10.** Close the remaining performance,
retention, overlay and browser-qualification acceptance criteria first. This
task did not begin Task 10.
