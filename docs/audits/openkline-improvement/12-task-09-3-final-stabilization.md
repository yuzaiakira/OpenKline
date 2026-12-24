# Task 09.3 — Final Stabilization & Development Gate

## Decision

Task 09.3 fixes the confirmed React Object Tree state-sync defect, resolves the
Workbench toast collision, fixes narrow embedded Widget layout, and removes the
large React-retaining closure found in Studio heap snapshots. Specialist
drawing references and application-level Object Tree fixtures were extended.
No serious financial calculation or drawing lifecycle defect was found in the
covered paths.

**Recommendation: NO-GO for Task 10 at this time.** The product defects fixed
here have focused coverage, but the latest full browser runs still lost
application mounts and one Worker result. The exact mount/Worker cases pass in
isolation, which points to runner or local asset-delivery reliability, but it
does not qualify the full suite. Require two clean full sequences on available
browsers, then obtain the owner's acceptance of documented performance
exceptions before Task 10. WebKit/Mobile Safari remain separately
environment-blocked. Small post-fix Studio heap slopes also remain under
observation.

This is not release authorization. No package or release was published.

## Git and scope

The verified starting references were `staging=afa4d2f228e97a688a97e9f29dd80cf397e0a977`
and `main=0c87e7e6fa851f475ee656dfd4a5f711262180f9`. `main` was an ancestor of
`staging`. Work remained on the existing `staging` branch; there was no branch
creation, history rewrite, force push, or `main` mutation. Final SHAs and remote
state are recorded below after the normal staging push.

Commercial-independence policy, provenance, existing license notices, and
root release gates remain unchanged. No unapproved third-party UI/icon runtime
or visual assets were added.

## Closure matrix

| Workstream | Original acceptance | Production change and regression evidence | Result |
| --- | --- | --- | --- |
| Object Tree | 100/1,000/5,000 actual drawings; bounded DOM; selection, search, groups, ownership, keyboard, persistence and updates | React adapter now reads current disabled/actions through refs; row signatures include disabled state and capabilities. Workbench, Studio and Widget tests create real registered drawings. Widget pointer-only events no longer rebuild the tree. | **Resolved for documented application workloads** |
| Workbench overlays | Toast must not cover chart, time axis, sidebar, or bottom navigation; showing it must not shift the workspace | Toast uses a reserved shell row. Browser geometry assertions detect the former real collision and assert no workspace shift. Desktop/mobile before/after captures were inspected. | **Resolved for tested 1440×900 and 390×844 states** |
| Widget narrow container | 320px embedded container must retain usable secondary chart and controls | CSS container query stacks chart slots based on Widget width. The narrow toolbar scrolls horizontally in one row; focused controls remain keyboard reachable and trigger focus is restored after Escape. | **Resolved for tested 320px embedded and mobile states** |
| Studio memory | Compare equivalent states after warmup, early/intermediate/final cycles and long idle; inspect retainers | Same-workspace 20-cycle snapshots at warmup/1/5/10/20 plus 30-second idle/forced GC revealed an `idFactory` closure retaining a React render scope. A narrow stable factory removes that retaining path. | **Partially resolved; residual small slope is not called zero-leak** |
| Drawing catalog | Individual lifecycle coverage for 96 canonical tools and specialist financial/geometric references | Existing per-canonical deterministic fixture remains. New independent assertions cover Fibonacci levels, Gann fan/box, channel offset, risk/reward semantics, measurement labels, fixed-range volume profile, and offscreen ray selection. Browser menu workflow still creates all 96 canonical tools. | **Partially resolved; documented representative formula coverage** |
| Drawing query performance | Reference-equivalent hit testing with worst-case no-hit and dense overlap; only add spatial index if worthwhile | Prior cached z-order implementation remains. Query benchmarks compare optimized/reference behavior across 100/1,000/5,000 tools. The measured query is much smaller than frame time; annotation geometry and Canvas submission remain the dominant observed drawing work. | **Resolved for current measured candidate path; no spatial index justified** |
| Build/test reliability | Isolated servers, safe ports, strict managed browsers, no retries or weakened checks | Strict Playwright-managed Chromium selection, one-worker default with explicit override, per-config ports, no server reuse, and serialized build/package mutation. Build-lock concurrency test passes. | **Partially resolved; host loopback navigation failures persist** |
| Performance | Preserve exact sync semantics and improve append/correction/HA/indicator/drawing workload | Current repeated benchmarks are recorded below. Indicator target remains met; append and Canvas2D correction targets remain unmet. | **Partially resolved; performance exceptions require owner acceptance** |
| Accessibility and device/browser coverage | Keyboard/focus/contrast/reflow/RTL plus WebKit, Mobile Safari, physical devices and screen reader | Automated available-browser checks cover names, focus restoration, responsive controls, RTL and contrast. WebKit/Mobile Safari dependencies are unavailable; no physical Android/iOS device or screen reader was available. | **Partially resolved; external checks blocked** |
| Commercial release readiness | Preserve provenance and release gates | No license or commercial redistribution clearance claimed; no publication or release. | **Owner-blocked by existing release authorization gates** |

## Confirmed defects fixed

### React Object Tree synchronization

The React adapter's once-created virtual-list callback could retain stale
parent `disabled` state. The row signature omitted row-level disabled state,
and action/color control capability updates were not all represented. The
adapter now routes callbacks through the latest props ref and includes parent
and row disabled state, `canRemove`, color availability, selection, visibility,
lock and row content in update decisions. It remains memoized and does not
rebuild the list on every React render.

`tests/react-browser/object-tree-virtual-list.spec.ts` verifies parent/row
disable toggles, an offscreen disabled row, stable row identity on label
replacement, action/color capability changes, selection reveal, focus and
keyboard movement, filtering, unmount/remount, and React Strict Mode cleanup.

### Workbench toast and viewport capture

The toast's former fixed bottom position overlapped chart/time-axis/sidebar
content. It now occupies a shell row above the workspace. The test reproduces
the previous fixed overlay, checks actual rectangle intersections, then checks
that the corrected toast intersects none of the chart, axes, sidebar or bottom
toolbar. It also checks that the toast does not change the workspace's y
position. Screenshot capture waits for backing-store resize within a DPR-sized
pixel tolerance, avoiding false failures on fractional mobile device scales.

### Narrow embedded Widget

The earlier two-column collapse depended on the browser viewport media query,
so a 320px Widget embedded in a desktop page remained two columns. The Widget
now establishes an inline-size container. At narrow container widths it stacks
the secondary charts and presents the toolbar in a single horizontally
scrollable row with 44px controls and visually hidden labels that retain their
accessible names. Tab focus scrolls the focused control into view; Escape
closes the Watchlist and restores trigger focus.

The regression runs at a 320px Widget width inside a 1024px viewport, plus
managed Firefox and Mobile Chrome. Before/after screenshots show the old
wrapped controls overlapping two narrow charts and the fixed full-width stacked
chart slots below the compact toolbar.

A second mobile test exposed a follow-up defect at the end of the horizontally
scrollable panel-trigger row: flex-shrinking made the Chart settings and
Synchronization hit regions overlap, so a tap intended for Chart settings
opened Synchronization. Direct toolbar buttons now use `flex: 0 0 auto` at the
narrow container breakpoint. The 320px touch workflow opens all five exercised
panels, selects Chart settings, and captures both scroll states. The post-fix
workflow passed in Mobile Chrome.

## Studio memory-retention investigation

The old experiment took `heapBefore` after New and `heapAfter` after restoring
four charts, so its approximately 2.7MB/cycle difference mixed expected
four-panel creation with possible growth. The revised experiment compares the
same one-panel state after warmup and cycles 1, 5, 10 and 20, uses CDP forced
collection, and repeats after 30 seconds idle. It also includes idle-only,
replacement-empty, panel lifecycle, full teardown, and fresh-context cases.
Snapshots are analyzed for constructor counts, dominators and retaining paths;
instrumentation avoids installing an application-global closure because that
itself retains the React scope.

| Experiment | Before fix | After fix | Change |
| --- | ---: | ---: | ---: |
| After-New equivalent-state slope | 0.8727 MB/cycle | 0.0499 MB/cycle | 94.3% lower |
| Replacement-empty slope | 1.0251 MB/cycle | 0.0779 MB/cycle | 92.4% lower |
| Idle-only slope | 0.0030 MB/cycle | 0.0028 MB/cycle | Near flat |
| Single-panel layout slope | 0.1828 MB/cycle | 0.1852 MB/cycle | No material change |
| Same-state heap after 30s idle + forced GC | 30.119 MB | 13.390 MB | 55.6% lower |

The baseline dominator chain passed through `WatchlistModel.idFactory` to a
closure and React render scope, retaining about 17MB in the sampled graph. The
ID factory was moved to a module-level constructor whose closure retains only
the counter ref; the matching `idFactory` scope path is absent from the
after-fix dominator output. DOM/listener/canvas counts return to stable expected
one- and four-panel levels. Full teardown sampled 14.376MB to 1.085MB heap,
3,702 DOM nodes to 4, 659 instrumented listeners to 0, and 5 canvases to 0.

These observations support a confirmed closure-retention fix and substantial
reduction. The remaining 0.05MB/cycle After-New and 0.078MB/cycle
replacement-empty slopes are small but nonzero; bounded cache warmup versus
continued retention has not been conclusively separated over longer duration.
The benchmark's `performance.memory` value is a browser JavaScript heap proxy,
not process RSS or GPU memory. Canvas/context counts alone are not used to
declare zero leakage. Raw snapshots and analysis remain outside the repository
at `/home/akira/.codex/private-audits/OpenKline/task-09.3/memory/` and
`memory-after-fix/`.

## Application Object Tree performance

The browser tests use actual registered drawing objects and workspace
serialization rather than only synthetic virtual rows.

| Surface | Dataset | Restore/update | Rendered rows and DOM | Covered operations |
| --- | ---: | ---: | --- | --- |
| Workbench | 100 / 1,000 / 5,000 | Latest Firefox compatibility run: restore 3 / 8 / 11ms; open/refresh 5 / 2 / 7ms | 13 rows, 443 tree DOM nodes at desktop; 15 rows, 511 nodes in mobile emulation | Nested groups, search by name/id, selection, visibility, lock, remove, undo/redo, serialization/restore, no pointer-only rebuild |
| Widget | 100 / 1,000 | Latest Chromium run: restore 2.8 / 8.2ms; open 4.5 / 0.0ms | 17 rows, 103 tree DOM nodes | Search, selection reveal, visibility/lock, remove, multi-chart ownership and pointer-only update stability |
| Studio | 100 / 1,000 | Latest full React Chromium run: restore+publish 2.9 / 5.0ms; action-to-second-rAF 20.9 / 27.3ms | 16 visible rows, 129 descendants in the measured state | Selection synchronization, scroll-to-selection, large workspace restoration |
| Shared virtual row window | 100 / 1,000 / 5,000 | Sub-millisecond list action observations in the fixture | 13–19 rows, 31 descendants | Scroll, filter, selection, row mutation and focus retention |

Workbench's 5,000-drawing serialized workspace was about 1.01MB with nested
groups. The renderer kept 13 rows and 443 Object Tree DOM nodes across the
100/1,000/5,000 cases; pointer-only chart updates caused zero Object Tree row
mutations. Widget and Studio cover 1,000 drawings in their actual adapters.
List input preparation and group flattening remain O(n) per relevant list
mutation, but this was not observed on pointer-only chart changes and did not
dominate the recorded application updates.

## Drawing correctness and performance

The catalog still has **96 canonical tools and 3 compatibility aliases**.
Every canonical tool retains its shared deterministic contract for anchor
bounds/validation, geometry output, selection, anchor and whole-object
movement, styling, preview cancel/commit, serialization/restoration,
visibility, lock, deletion and undo/redo. Browser coverage creates all
canonical tools through the rendered toolbar. The specialized references
listed in `docs/audits/drawing-tool-coverage.md` independently assert their
domain outputs; they do not imply that every tool was physically edited across
every backend/axis/pane combination.

No tool-specific financial formula defect was found in these new references.
The hit-test cache remains topmost-order deterministic and matches the legacy
reference for distributed/offscreen, dense-overlap and worst-case no-hit
queries. At 1,000 drawings, no-hit p95 was 0.0871ms versus 0.1968ms for the
legacy reference; at 5,000 it was 0.8712ms versus 1.8252ms. A spatial index was
not added because hit-query time is small relative to full pan/render time and
conservative indexing would add invalidation complexity for rays, offscreen
anchors, custom tools and large geometry.

In the matched 10-sample drawing-heavy benchmark, 1,000-drawing Canvas2D
pan input-to-next-rAF was p50/p95 16.7/17.1ms. Software-WebGL2 hybrid was
16.6/46.4ms; the p95 is a noisy maximum from ten samples and remains a material
performance exception. These are input-to-next-rAF measurements, not completed
paint or GPU timing. The measured hit query does not explain the WebGL frame
cost; annotation geometry preparation/submission and Canvas/WebGL interaction
remain the likely work to profile next.

## Controlled performance evidence

Current renderer benchmarks used Node v24.22.1, Linux x64, AMD Ryzen 9 7900X3D,
managed headless Chromium 156, SwiftShader WebGL2, DPR 1 and a 1200×620 CSS
renderer viewport. Renderer runs used three warmups and 20 interaction samples;
correction runs used ten repetitions. The separate dense OHLCV run used a
920×560 viewport and eight fit/navigation samples. Timer boundaries are shown
explicitly; none is presented as completed GPU work. Task 09.1/09.2 records
remain separate when browser or harness values differ.

| Workload | Prior reference | Task 09.3 observation | Objective | Status |
| --- | ---: | ---: | ---: | --- |
| Five 100k corrections, Canvas2D | Task 09.2 p95 321.6ms | p50/p95 316.7/332.1ms | ≤250ms | Miss |
| Five 100k corrections, software WebGL2 | Task 09.2 p95 216.0ms | p50/p95 208.0/248.4ms | ≤250ms | Met narrowly in this run |
| Individual 100k correction, Canvas2D | Task 09.2 around 59.9/84.7ms p50/p95 | synchronous 59.7/64.6ms | ≤50ms | Miss |
| Individual 100k correction, software WebGL2 | prior p50/p95 varies by run | synchronous 37.0/62.2ms | ≤50ms | p50 meets; p95 misses |
| 100k chart append, Canvas2D | Task 09.2 31.9ms p50 | synchronous 33.4/37.6ms | median ≤5ms | Miss |
| 100k chart append, software WebGL2 | Task 09.2 12.0ms p50 | synchronous 12.9/15.8ms | median ≤5ms | Miss |
| 100k Heikin-Ashi append | Task 09.2 p50 3.4ms | p50/p95 3.4/9.8ms (5 samples) | preserve/improve | Median preserved |
| 100k Heikin-Ashi fit | Task 09.2 next-rAF p95 18.3ms | sync p50/p95 1.5/1.6ms; next-rAF p50/p95 18.2/18.3ms | approach 16.7ms | Boundary slightly over |
| 100k Heikin-Ashi navigation | Task 09.2 next-rAF p95 19.7ms | sync 0.1/0.2ms; next-rAF 19.3/19.7ms; second-rAF about 33.3/33.4ms | approach 16.7ms | Scheduler/presentation boundary; no material CPU target remains |
| 17 built-ins, 100k/four panes, Canvas2D | Task 09.2 774.4ms | total add 893ms | ≤1,000ms | Met |
| 17 built-ins, 100k/four panes, software WebGL2 | Task 09.2 758.4ms | total add 818.7ms | ≤1,000ms | Met |
| First indicator next-rAF, Canvas2D/WebGL2 | — | 17.2/17.0ms | ≤50ms | Met; next-rAF only |
| All-indicator next-rAF, Canvas2D/WebGL2 | — | 74.8/143.8ms | report separately | Not completed paint/GPU |
| 1,000 drawing pan, Canvas2D | Task 09.2 p95 17.6ms | p50/p95 16.7/17.1ms | approach 16.7ms | Near frame boundary |
| 1,000 drawing pan, software WebGL2 | Task 09.2 p95 44.3ms | p50/p95 16.6/46.4ms (10 samples) | material reduction | Still noisy/high p95 |

WebGL indicator addition measured 24 geometry builds, 39 cache hits, 113.2MB
uploaded and five buffers for the all-indicator workload. Pane reuse remains
active. Drawing-only updates continue to avoid series geometry preparation
and uploads. GPU completion timing was not available; no blocking readback was
added.

| Requested candle count | Source/display rows (includes 8 padding timestamps) | Data prep | Load | Heap proxy before→after destroy |
| ---: | ---: | ---: | ---: | ---: |
| 10k | 10,008 / 10,008 | 2.4ms | 3.7ms | 15.3→15.3MB |
| 100k | 100,008 / 100,008 | 18.9ms | 30.1ms | 52.2→52.2MB |
| 1m | 1,000,008 / 1,000,008 | 118.5ms | 260.8ms | 280.6→115.0MB |

These are one-run high-scale observations, not a fully repeated latency
distribution. The 1m run recorded a 428ms longest task and 378ms total
blocking time. Browser heap proxy is not RSS. Process-monitor sampling summed
descendant RSS to a 1.68GB peak, but that sum double-counts shared Chromium
pages and must not be interpreted as unique physical memory or GPU memory.
There is no matched Task 09.2 memory result proving a material 1m memory
reduction. The O(n) immutable Heikin-Ashi output copy remains to preserve
published snapshot immutability; no approximate recursive calculation was
introduced.

## Visual evidence and accessibility

Screenshots were captured with matched deterministic fixtures, then inspected
at full resolution. The toast baseline is a same-run reproduction of the
previous fixed-bottom placement and original shell row sizing; the Widget
baseline is a same-run reproduction of the old viewport-based breakpoint and
wrapping toolbar. These are explicitly identified as reconstructed before
states, not screenshots from a different historical browser build.

Evidence and a SHA-256 manifest are stored outside the repository at
`/home/akira/.codex/private-audits/OpenKline/task-09.3/visual/`. Captures cover
Workbench toast at 1440×900 and 390×844, Widget 320px embedded before/after and
the narrow toolbar/settings flow, a 5,000-object Workbench Tree and a
1,000-object Studio Tree. Renderer screenshots and one-million data are
separate Task 09.1/09.2 evidence; this task did not claim new WebGL visual
equivalence beyond existing shared-coordinate/fallback tests.

Automated checks cover focus names, keyboard list movement, selected-row reveal,
Escape dismissal/focus restoration, contrast, RTL, reduced motion and responsive
reflow in available browser projects. No screen-reader or physical Android/iOS
verification was performed. Manual follow-up instructions: use a 320px and
390px Android Chrome and iPhone Safari viewport; test pan/zoom/crosshair,
chart-panel switching, Widget horizontal toolbar keyboard/touch scrolling and
drawing dialogs; use NVDA or VoiceOver to verify chart summaries, Tree row/group
announcements, dialog containment/restoration and status updates.

## Browser and regression verification

The managed Playwright Chromium path is strict: the suite does not silently
substitute `/usr/bin/chromium`. Firefox and Mobile Chrome are available. The
Playwright package caches do not provide a runnable WebKit on this host because
the runtime is missing `libicu74` and `libflite1`; system libraries were not
modified. Mobile Safari is blocked for the same reason.

| Check | Result |
| --- | --- |
| `npm run typecheck` | Pass after final Widget CSS and regression changes |
| `npm test` | 515 passed, 0 failed |
| `npm run api:check` | Pass; protected public API baseline unchanged |
| `npm run studio:check` | Pass; core remains framework-neutral |
| `npm run test:build-lock` | 1/1 pass; concurrent builds serialize |
| `npm run test:browser-selection` | 6/6 pass; managed Chromium takes precedence and missing paths fail clearly |
| Focused toast + 320px Widget regression | 6/6 across Chromium, Firefox and Mobile Chrome |
| Earlier full core Chromium | 107 passed, 4 expected skips, 1 RTL page-shell/no-canvas failure. The captured page had the Vanilla shell but no initialized chart module. Exact RTL and Renderer Lab cases passed in isolation; a focused run of both tests in Chromium and Mobile Chrome passed 4/4. Earlier full runs also preserved `ERR_NETWORK_CHANGED` and chart-mount failures. |
| Core compatibility (Firefox, WebKit, Mobile Chrome, Mobile Safari) | 198 passed, 25 expected skips, 225 failures. All 224 WebKit/Mobile Safari failures were browser launch failures from missing `libicu74`/`libflite1`. The one available Mobile Chrome suite failure was the Renderer Lab module remaining uninitialized; its exact isolated test passed. After the Widget fix, a full Mobile Chrome run was 93 passed, 18 skipped, and that same one module-mount failure. |
| Earlier full React Chromium | 82 passed, 4 did not run, 2 failures. One showed a shell-only “page couldn’t load” state; one KlineScript Worker returned an execution error. The exact Worker scenario passed in isolation. An earlier full React Chromium run on the prior Widget CSS was 88/88. |
| React compatibility (Chromium, Firefox, WebKit, Mobile Chrome, Mobile Safari) | 258 passed, 124 browser-launch failures, 48 did not run. Available Chromium, Firefox, and Mobile Chrome projects passed 86 cases each. WebKit/Mobile Safari could not launch. |
| React production build/browser | Production build passed; 2/2 production browser tests passed. |
| Focused Widget responsive checks | The 320px layout regression passed 6/6 across Chromium, Firefox and Mobile Chrome. The final touch workflow selecting Chart settings passed 1/1 in Mobile Chrome; two nonmobile instances correctly skip. |
| Package portability, smoke and dry-run check | Pass after the final Widget CSS change; no publication |
| `git diff --check` | Pass before the final test and report updates; rerun before commit |
| WebKit and Mobile Safari | Environment-blocked before test body by missing `libicu74` and `libflite1` |

After the chart-ready wait was added to the OHLC/hollow/Heikin-Ashi test, a
focused managed-Chromium run of that test and the previously failed Widget
contrast test passed 2/2. A subsequent complete managed Chromium run passed
107 tests and skipped 4 expected cases, but one unrelated test failed during
navigation with `net::ERR_NETWORK_CHANGED`; the server is a local Node HTTP
process on `127.0.0.1`, and the failure snapshot is Chromium's network error
page. The entire React Chromium rerun passed 87 of 88; the remaining alert
form test waited for a control on a Next shell saying “This page couldn’t
load.” The independent create-alert test passed earlier in the run; the
specific alert-plus-paper-rerender test was not rerun alone. The Worker test
passed in this full run and its earlier isolated run. These are preserved as
full-suite reliability failures, not reported as clean runs.

The final `release:check` reached its local-system-Chromium provenance stage
after typecheck and all 515 unit/integration tests passed. That 224-case
diagnostic had 200 expected, 22 skipped and 2 unexpected results: one OHLC
chart readiness access and one dynamically imported Widget module. The
readiness access was fixed with an explicit app initialization wait; both
diagnostic failures passed in the focused managed-Chromium run. The separate
full managed suites still show local navigation/app-shell load failures, so
the required two consecutive clean full available-browser sequences remain
unmet.

The `ERR_NETWORK_CHANGED` failures appeared on loopback `127.0.0.1` under
one-worker runs on both default and alternate ports. The owning static server
remained live and returned HTTP 200 to local curl checks. The final full core
run also captured a Vanilla shell without its chart canvas; the equivalent RTL
test then passed alone. The React full run captured a shell-only load page and
a KlineScript Worker execution error; the exact Worker scenario passed alone.
The Mobile Chrome Renderer Lab failure captured its initial “Waiting for chart”
state and the exact test passed alone. These observations point to transient
browser/local asset-delivery or runner lifecycle failures rather than
repeatable assertions, but the available full matrix has not produced two
consecutive clean runs. No retries, arbitrary sleeps, weakened assertions or
silent skips were added.

## Exceptions and gate groups

### Development blockers

No incorrect financial/drawing formula or severe application-owned lifecycle
defect was confirmed in the covered workstreams. Full browser verification is
still unreliable: the final core Chromium and React Chromium sequences each
contained application-mount/Worker errors that passed in isolation. This is a
development blocker until two clean full available-browser sequences establish
that the failures do not recur under the supported runner.

### Performance objectives

Canvas2D append and five-correction targets remain unmet; software-WebGL2
append also remains above 5ms. The 1,000-drawing hybrid p95 remains noisy and
above one frame. These operations preserve public synchronous semantics and
exact recursive propagation. Further improvement must remove measured work
without suppressing intermediate rendering or changing the public contract.
Owner acceptance is required for these exceptions before Task 10.

### External verification blockers

WebKit/Mobile Safari host libraries, physical Android/iOS devices, and a
screen-reader environment are unavailable. These are separate from release
authorization. No host dependencies were installed.

### Owner-controlled release blockers

Commercial redistribution clearance, complete provenance/legal review, visual
approval and publication authorization remain governed by the unchanged root
release gates. They must not be bypassed by a development GO.

## Changed files

The final commit changes the following files:

- `docs/audits/drawing-tool-coverage.md`
- `docs/audits/openkline-improvement/06-improvement-backlog.md`
- `docs/audits/openkline-improvement/12-task-09-3-final-stabilization.md`
- `examples/chart-workbench/app.js`
- `examples/chart-workbench/index.html`
- `examples/chart-workbench/styles.css`
- `examples/nextjs-app-router/app/lifecycle-verification/object-tree-fixture.tsx`
- `examples/nextjs-app-router/app/lifecycle-verification/page.tsx`
- `examples/nextjs-app-router/app/multi-chart-studio-client.tsx`
- `examples/nextjs-app-router/app/object-tree-virtual-list.tsx`
- `package.json`
- `playwright.config.ts`
- `playwright.react.compat.config.ts`
- `playwright.react.config.ts`
- `playwright.react.production.config.ts`
- `scripts/playwright-browser-selection.mjs`
- `scripts/playwright-browser-selection.test.mjs`
- `scripts/studio-heap-retainer-investigation.mjs`
- `src/widget/controller.ts`
- `src/widget/styles.ts`
- `tests/browser/chart-workbench-helpers.ts`
- `tests/browser/chart-workbench-visual.spec.ts`
- `tests/browser/chart-workbench.spec.ts`
- `tests/browser/chart.spec.ts`
- `tests/browser/renderer-lab.spec.ts`
- `tests/browser/rtl.spec.ts`
- `tests/browser/widget-professional.spec.ts`
- `tests/browser/widget-quality-gates.spec.ts`
- `tests/drawings.test.ts`
- `tests/react-browser/lifecycle.spec.ts`
- `tests/react-browser/multi-chart-studio.spec.ts`
- `tests/react-browser/object-tree-virtual-list.spec.ts`
- `tests/react-browser/wcag-focus-resize-spacing.spec.ts`

No package runtime dependency or public API baseline changed.

## Final Git state

Starting references were verified as `staging=afa4d2f228e97a688a97e9f29dd80cf397e0a977`
and `main=0c87e7e6fa851f475ee656dfd4a5f711262180f9`. The Task 09.3
implementation and closure report were committed as
`1b980b57c74a2cea815a5f03b37c80962e406a8a` and pushed normally; fetch
confirmed `origin/staging` matched that commit while `origin/main` remained
unchanged. `main` remains an ancestor of staging. A final documentation-only
commit records the post-push state; its SHA is included in the delivery
summary.
