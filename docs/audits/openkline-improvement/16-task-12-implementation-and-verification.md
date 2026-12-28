# Task 12 — Implementation and Verification

Date: 2026-12-28
Branch: `staging`
Starting commit: `7dc029353b501a6acfe56a997ce2121185bb7ea0`

Task 12 strengthens the existing Studio and Terminal applications while
keeping Core framework-independent, keeping Canvas2D as the default renderer,
and retaining optional WebGL2 with fallback. It adds no public exports,
workspace schema changes, dependencies, packages, or releases. Studio and
Terminal continue to identify their deterministic fixture data as simulated.

## 1. Task 11 baseline and capability parity

Task 12 was asked to record the 523-test Task 10 baseline. The Task 11 final
report then records 542 passing unit/integration tests at the Task 12 starting
commit; Task 12's final unit/integration run has 546 passes. The inventory at
the start was 29 built-in indicators, 96 canonical drawing tools, 9
implemented series types, 2 experimental chart-style previews, the protected
API baseline, and chart workspace version 1. Task 11 compatibility recorded
420 Core passes with 64 skips and 439 React passes with one skip. The all-29
one-million calculation-only profile retained 3.617 GB JavaScript heap and
reached 4.140 GB peak process RSS. Its public-result and chart-projection
exclusions remain material.

Status key: **Full** = available in the application workflow; **Partial** =
available with narrower scope; **Missing UI** = engine capability exists but
the surface does not expose it; **Experimental** = internal preview; **Out** =
outside that application's purpose.

| Capability | Workbench | Studio | Terminal | Widget | React integration |
| --- | --- | --- | --- | --- | --- |
| Core chart and stable series API | Full | Full | Partial: stable chart styles | Full | Full chart component |
| 29 built-in indicators | Full | Partial: compact registry-backed picker | Full: searchable catalog and instance controls | Partial: embedded indicator workflow | Partial: chart API, no application catalog |
| Canonical drawing tools | Full | Full | Full | Partial: compact embedded workflow | Out: application controls |
| Object Tree | Full | Full | Full | Full | Out: application control surface |
| Watchlist and symbol search | Out | Full with deterministic fixtures | Partial: local synthetic catalog | Partial: host-owned integration | Out |
| Multi-chart state and synchronization | Out | Full | Full | Full controller composition | Partial: host composes charts |
| Workspace persistence | Full chart workspace | Full local Studio workspace | Full local Terminal preferences plus chart state | Full composition contract | Partial: chart-level API |
| Research and simulation panels | Out | Full for existing integrations | Partial: scripts, strategies, replay, paper trading, analytics | Out | Out |
| Plugin management UI | Partial: separate internal playground | Missing UI | Missing UI | Partial: host API | Out |
| Host market data integration | Partial: fixture/provider examples | Partial: deterministic sample | Partial: deterministic sample | Full host-owned adapter | Partial: adapter integration |
| Theme and RTL | Partial | Partial | Partial | Full configuration | Partial chart option |
| Step Line / High-Low Range previews | Experimental | Experimental/internal | Out | Out | Out |

The matrix describes user-facing workflows, not whether the underlying Core
contract exists. Studio and Terminal intentionally differ in research and
watchlist scope. Neither is a live market-data terminal.

## 2. Application architecture and UI changes

Terminal now derives its 29-entry catalog from
`createDefaultIndicatorRegistry().listMetadata()`. The new
`TerminalIndicatorExplorer` owns catalog search, category filtering,
favorites/recent ordering, parameter controls, pane placement, presets, and
active-instance actions. Instance IDs are unique per addition; they are not
the canonical indicator IDs. Indicator failures are surfaced in the panel,
and startup defaults report a visible notice if they fail. Chart results and
workspace restore still use the existing Core APIs.

Applied indicator instances appear in the Terminal Object Tree alongside
chart series and drawings. The list is virtualized, actions are scoped to the
active chart, and a locked drawing cannot be changed through a stale style
action. Studio's picker now uses registry metadata and categories while
remaining compact. No parallel calculation path was added.

Pointer-rate crosshair values now use per-application `ChartCrosshairStore`
and a focused React hook, keeping hover updates out of unrelated Studio and
Terminal shell state. Terminal clears the readout on layout and instrument
changes. A confirmed touch regression in Chart retained a touch crosshair
after pointer leave; touch pointer-leave now preserves the last chart value,
with Core and browser regression coverage.

Terminal keeps the chart visible behind its settings and indicator popovers.
The object panel, watchlist, details, and alerts remain independently
selectable. Multi-chart panel identity, active selection, and chart-specific
financial state remain separate. The large Terminal client still owns several
unrelated shell workflows; this task extracts the indicator explorer and
crosshair state only, because a broader split needs a separate state-boundary
review.

### Browser failure classification

| Earlier finding | Task 12 result | Classification |
| --- | --- | --- |
| Mobile Chrome synchronization teardown with pending work and repeated chart IDs | Task 11's generation-safe cleanup regression remains passing in the pinned Core matrix; Task 12 did not change synchronization ownership. | Previously confirmed and fixed in Task 11. |
| Mobile Safari-emulation UI failures | The pinned WebKit-based React and Core matrices complete with their documented skips; physical iOS is unavailable. | Emulation passes where covered; physical behavior remains unverified. |
| Eleven Firefox WebGL2 context-creation cases | The pinned Firefox environment does not provide the required usable WebGL2 context; automatic Canvas2D fallback passes separately. | Capability/environment unavailable; not a successful WebGL2 rendering run. |
| `ERR_NETWORK_CHANGED` on loopback navigation | The host-network pinned full matrix recorded one navigation error and one matching failed Next loading shell. Both exact cases passed across all five projects in the container-bridge diagnostic; the complete bridge matrix then passed. | Evidence points to host-network test execution, but the network-change root cause is unconfirmed. No retry was added. |
| Intermittent Worker execution trace | Production build, integration, and the full bridge matrix passed; the previous Worker `-1` trace had no failed assertion. | No current reproducible application failure; original cause remains unconfirmed. |

No compatibility failure was suppressed, retried, or weakened to obtain the
results below.

## 3. Indicators, drawings, watchlist, and workspaces

All 29 built-ins are discoverable in Terminal. Metadata supplies names,
categories, descriptions, parameters, output names, default values, and
overlay placement. Numeric, Boolean, and enum inputs use typed controls;
validation failures remain visible. Multiple instances of one definition can
have independent parameters, placement, output colors, visibility, and
lifecycle. Multi-output latest values are shown per instance. Favorites,
recent selections, and per-indicator parameter presets are local preferences.

On a clean first run, Terminal creates and persists a default workspace after
the chart becomes ready. Existing preferences load first; malformed
preferences remain untouched and produce a visible diagnostic instead of
being replaced. Workspace restoration rebuilds indicator references from each chart's
serialized instance IDs. Existing chart WorkspaceDocument version 1 remains
unchanged; Terminal's preferences parser remains version 1 and its legacy
workspace envelope remains interpreted by the existing migration path.
Storage and import errors are reported to the user; no credentials, provider
connections, caches, or executable plugin packages are persisted.

The Terminal drawing rail continues to use the existing 96 canonical
definitions and first-party icon registry. The Object Tree provides stable
selection, visibility, lock, and remove actions for owned chart objects.
Specialist tool workflows remain limited to their existing engine coverage.
No drawing definition or calculation engine was duplicated.

The synthetic watchlist stress route supports 10,000 test-only instruments.
At 10,000 records, the list kept 30 virtual rows mounted, search measured
18.6 ms, 20 keyboard moves 8.5 ms, end-scroll 5.6 ms, selection 104.2 ms, and
workspace save/restore 83.3 ms in one production Chromium sample. Horizontal
overflow was 0 px. These are single-sample action timings, not p50/p95
service-level measurements. The recorded `quoteUpdateMs` waits for the next
one-second synthetic timer tick and is not an update-latency measurement.
Synthetic symbols are labeled and are not presented as markets.

## 4. Mobile and accessibility verification

Terminal screenshots and browser checks cover 320×568, 360×800, 390×844,
430×932, 768×1024, 1024×768, 1280×720, 1440×900, and 1920×1080. The chart
remains visible at 320×568 and four-chart layout keeps all panels present at
desktop size. Pinned projects include Chromium, Firefox, desktop WebKit,
Mobile Chrome, and Mobile Safari emulation. Mobile Safari is emulated in
WebKit; no physical device was available.

The compatibility suite includes keyboard navigation, focus restoration,
accessible labels, axe checks, contrast and resize cases. This does not
establish complete WCAG conformance. Physical-device gesture behavior and
screen-reader review remain unavailable. Studio and Terminal do not expose a
complete localized RTL shell preference and no Task 12 RTL screenshot was
captured. Chart direction remains available through its existing chart option
and Widget host configuration; app-level RTL is partial.

## 5. Memory ownership and million-candle profile

The ownership review confirmed these boundaries in the current source:

- `CandleStore.setData()` validates and owns a snapshot, and revalidates the
  caller array on later adoption. Caller edits cannot modify an existing
  store.
- Public `getRangeByTimeView()`, `getTimesView()`, and `adoptData()` preserve
  their declarations and return/protect runtime ownership with defensive
  snapshots. Renderer/chart code uses module-local borrowed views.
- Multiple stores adopting an unchanged array share the validated snapshot.
  The same independent mutation can reuse one immutable copy-on-write
  revision; stores do not share mutable candle objects.
- Custom indicator callbacks receive defensive candle, parameter, and result
  inputs. Chart-owned adopted arrays remain on a separate internal transfer
  path with revision-checked timestamps.
- Append, equal-time replacement, historical correction, and previously
  returned public snapshots retain their existing exact semantics. Tests cover
  mutations through public views, custom callback inputs, independent stores,
  and public result immutability.

Task 11's baseline reports 4.140 GB peak process RSS for the successful
all-29 initial calculation. The 4.082 GB value in the older backlog line had
no separate matching benchmark record; it was stale, not a second run. The
backlog is corrected to the report's 4.140 GB figure. RSS is not JavaScript
heap.

The Task 12 matched mutation profile kept all 29 one-million instances alive
under `--max-old-space-size=4096`. Initial calculation reached 3,616,898,136
bytes retained heap. Latest replacement completed SMA, EMA, and RSI, then
terminated during MACD replacement before a per-instance completion record.
The last debug sample after incremental calculation was 3,682,953,976 bytes
heap and 4,165,636,096 bytes RSS. An isolated one-million MACD replacement
completed in 42.147 ms, from 576,987,896 to 624,074,000 bytes retained heap.
That isolated case does not establish all-29 mutation headroom.

The final profile confirms shared copy-on-write arrays rather than a separate
full candle-object clone for each instance. The dominant known live category
remains 42 million indicator point objects. A byte-exact category breakdown
was not available from this profile; public snapshots, simultaneous chart
projections, and browser rendering were not materialized. The earlier Task 12
append/replacement/correction timing claims in the architecture note did not
reproduce in this all-instance replacement run and are removed as accepted
evidence.

**Actionable architecture proposal:** introduce a private columnar result
store with shared immutable timestamps and typed value/null buffers, allow the
renderer to consume those columns, and materialize public point-object
snapshots lazily as immutable generations. Measure memory and throughput
against the current engine at 10k/100k/1m, including correction, held public
snapshots, and chart projections. This architecture is not implemented in
Task 12; the mutation objective remains open.

## 6. Performance and lifecycle evidence

| Workload | Task 12 measurement | Boundary |
| --- | --- | --- |
| Terminal synthetic watchlist, 10k rows | 30 mounted rows; search 18.6 ms; keyboard 8.5 ms; scroll 5.6 ms; selection 104.2 ms; save/restore 83.3 ms | One production Chromium run; synchronous/action timings, not p50/p95 |
| Studio layout transitions, 20 cycles | Single chart p50/p95 10.3/12.7 ms; two-horizontal 46.1/49.4 ms; four-grid 87.5/96.3 ms | Deterministic 120-bar seed, 8 indicators; event-time measurement, not GPU completion |
| Studio workspace save/restore, 10 each | Save p50/p95 49.3/51.2 ms; restore 184.7/194.8 ms | Existing multi-chart workspace, 4 panels, 8 indicators |
| Studio layout/dispose, 20 cycles | p50/p95 99.8/113.6 ms | One production browser run |
| Studio heap proxy | Before-restore samples 13.48→14.19 MB across cycles 1–10; after-restore 16.95→17.61 MB; final 19.57 MB | `performance.memory` after optional exposed GC; not a heap snapshot or proof of leak |
| 29 built-ins, 1m initial | 3.617 GB retained JS heap; 4.140 GB peak RSS | All instances and outputs remain alive; no chart projection or public clone |
| 29 built-ins, 1m latest replacement | OOM during MACD update; last sample 3.683 GB heap / 4.166 GB RSS | All instances alive; confirms insufficient mutation headroom |

No matched before/after application bundle-size or React Profiler render-count
dataset was produced. The package portability report's entry-file sizes are
not application bundle measurements. The isolated lifecycle run had no page
errors and stable active canvas ownership at the single, two, and four panel
states, but its small positive observational heap trend is not declared zero
retention.

Task 09 numerical objectives remain open with original targets and evidence:
Canvas2D historical correction; Canvas2D and WebGL2 chronological append;
drawing-heavy software-WebGL2 frame latency; dense and million-candle browser
workloads; and residual Studio heap growth. No Task 12 data closes those
objectives.

## 7. Visual evidence manifest

Deterministic screenshots were copied outside the repository to
`/home/akira/.cache/openkline-task12/visuals/` and inspected at their actual
sizes. The set contains the first-run Default workspace manager, Terminal
mobile 320×568 and 390×844, light/dark
1440×900, indicator settings, multiple indicator panes, four-chart layout,
Studio desktop and mobile, a 1,000-object Studio Tree, and a Widget regression
state. The chart remained visible in the Terminal mobile and settings images;
the four-chart image kept all four chart panels visible. The Studio Tree image
shows the Tree popover over part of the chart, as expected for that open-panel
state; no chart corruption was visible.

The full test artifact directory remains under the ignored `artifacts/`
folder. This report's external selection is a representative manifest, not a
complete visual audit of every menu, loading/error state, experimental style,
theme, direction, or research panel. RTL screenshots were unavailable.

## 8. Verification results

| Gate | Result |
| --- | --- |
| `npm run typecheck` | Pass after the final Core and React source edits. |
| `npm test` | **546 passed, 0 failed, 0 skipped.** |
| `npm run api:check` | Pass against protected baseline `3cbdcef7da8c7682e1e88167831d3f58d634b8d0`; 0 removed, 0 changed, 0 additive root exports. |
| `npm run studio:check` | Pass; 177 Core files audited, no React/Next Core runtime dependency. |
| `npm run test:browser` | Pinned Chromium: 116 passed, 6 explicit skips, 0 failed. |
| `npm run test:react:browser` | Pinned Chromium: 95 passed, 0 failed. |
| `npm run test:react:production` | 2 passed; production Next integration passed. |
| `npm run test:browser:compat` | 422 passed, 66 skipped, 0 failed across Firefox, WebKit, Mobile Chrome, and Mobile Safari emulation. Eleven WebGL2 capability checks were unavailable in Firefox; separate Canvas2D fallback tests passed. |
| `npm run test:react:compat` | Pinned Playwright 1.64.1 container-bridge full matrix: **474 passed, 1 expected WebKit-environment skip, 0 failed** across five projects. The host-network run had 472 passed, 2 navigation failures, 1 skip; both failing cases passed in the bridge diagnostic and the full bridge run. |
| Next.js production build | Pass with an app-local isolated `.next` output. |
| `npm run package:portability` | Pass; zero Core and React runtime dependencies; side-effect metadata remains false. |
| `npm run package:smoke` | Pass; local packed ESM consumer. |
| `npm run package:check` | Pass; dry-run only. |
| Widget local ESM consumer | Pass in Task 11 baseline without React or Studio imports; Task 12 did not change the internal Widget entry. |
| 10k Terminal stress and 20-cycle Studio lifecycle | Pass with values and measurement limits in Section 6. |

Skips remain skips. Firefox WebGL2 rendering is not described as verified.
The automatic Canvas2D fallback is a separate passing check. Mobile Safari is
browser emulation. Physical iOS/Android, physical WebKit Safari, and
screen-reader checks were not available. The host-network run reproduced a
loopback navigation failure twice (once directly and once as the Next loading
shell); the exact cases and complete suite passed on container bridge
loopback. The original host-network cause remains unconfirmed.

## 9. Public API compatibility

The protected baseline remains `3cbdcef7da8c7682e1e88167831d3f58d634b8d0`.
`npm run api:check` reports zero removed, changed, or additive root exports.
Core remains framework-independent with zero runtime dependencies. Chart
workspace version 1, Terminal preferences version 1, and the existing
Widget/React entry boundaries are unchanged. No stable Widget package/API,
commercial redistribution clearance, release, or publication claim is made.

## 10. Changed files

**Core ownership and indicators:** `src/chart.ts`,
`src/core/candle-store.ts`, `src/core/series-store.ts`,
`src/indicators/advanced.ts`, `src/indicators/builtins.ts`,
`src/indicators/engine.ts`, `src/indicators/extended.ts`,
`src/indicators/types.ts`.

**Studio/Terminal application:**
`examples/nextjs-app-router/app/chart-crosshair-hook.ts`,
`examples/nextjs-app-router/app/chart-crosshair-store.ts`,
`examples/nextjs-app-router/app/object-tree-virtual-list.tsx`,
`examples/nextjs-app-router/app/studio-client.tsx`,
`examples/nextjs-app-router/app/terminal/terminal-client.tsx`,
`examples/nextjs-app-router/app/terminal/terminal-indicator-explorer.tsx`,
`examples/nextjs-app-router/app/terminal/terminal-multi-chart.tsx`,
`examples/nextjs-app-router/app/terminal/terminal.module.css`.

**Benchmarks and regression tests:**
`scripts/indicator-catalog-mutation-memory-profile.mjs`,
`scripts/studio-lifecycle-benchmark.mjs`,
`scripts/terminal-production-stress.mjs`, `tests/core.test.ts`,
`tests/indicators.test.ts`, `tests/browser/crosshair-touch.spec.ts`,
`tests/react-browser/state-matrix-negative.spec.ts`,
`tests/react-browser/studio-test.ts`, `tests/react-browser/studio.spec.ts`,
`tests/react-browser/terminal.spec.ts`,
`tests/react-browser/wcag-focus-resize-spacing.spec.ts`.

**Documentation:** `docs/architecture/indicator-engine.md`,
`docs/architecture/multi-chart-workspace.md`,
`docs/architecture/studio-architecture.md`,
`docs/audits/openkline-improvement/06-improvement-backlog.md`,
`docs/guides/studio.md`, `docs/guides/terminal.md`, and this report.

## 11. Remaining blockers and recommendation

The all-29 initial calculation remains within the original Node heap budget,
but first latest replacement does not complete with all 29 one-million
instances alive. The safe columnar-output/lazy-snapshot design is a measured
architecture proposal and the memory objective remains open. App-level RTL is
not complete; no physical-device or screen-reader verification is claimed.
The original Canvas/WebGL numerical performance exceptions remain tracked.

**NO-GO for broad Task 13 distribution work.** Keep the protected public
surface unchanged until the one-million mutation-memory path has a safe,
measured architecture and the owner has reviewed the remaining RTL and device
verification boundaries. No release or commercial readiness is inferred.
