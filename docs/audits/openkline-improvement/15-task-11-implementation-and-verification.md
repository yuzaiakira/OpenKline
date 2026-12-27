# Task 11 — Implementation and Verification

Date: 2026-12-27
Branch: `staging`
Starting commit: `a05a5f5475b3973f4355afc094de49bb9f93c1ea`

Task 11 strengthens the existing plugin, Widget, synchronization, workspace,
and indicator architecture. It keeps the protected API baseline and workspace
version unchanged. Core remains framework-independent with zero runtime
dependencies, Canvas2D remains the default renderer, and WebGL2 remains
optional with Canvas2D fallback. No package was published and no release was
created.

## 1. Task 10 baseline

The recorded baseline was 29 built-in indicators, 96 canonical drawing tools,
9 implemented series types, and 2 internal experimental chart-style previews.
It had 523 passing unit and integration tests, the protected public API
baseline, and workspace schema version 1. The Task 10 compatibility findings
included the Mobile Chrome synchronization pending-destroy case, 17 Mobile
Safari-emulation Workbench failures, one React Mobile Safari-emulation volume
profile failure, 11 Firefox WebGL2 context-creation failures, and intermittent
host `ERR_NETWORK_CHANGED` navigation. The all-29, one-million-candle workload
had not completed within the approximately 4 GB Node heap budget.

## 2. Task 10 browser compatibility closure

| Finding | Task 11 investigation and result | Classification |
| --- | --- | --- |
| Mobile Chrome synchronization with pending work, layout changes, and same-ID replacement | Registration cleanup is generation-owned. The old unregister callback cannot remove a new chart with the same ID; pending work is cancelled on chart teardown. The exact regression passes in the full isolated Core compatibility matrix. | Confirmed lifecycle ownership defect; fixed and regression-tested. |
| Mobile Safari-emulation Workbench drawing, sidebar, viewport, RTL, and hit-region cases | The isolated full Core matrix now passes the recorded drawing, sidebar, viewport, RTL, volume-profile, and representative touch cases. The full-catalog touch workflow remains explicitly skipped for Mobile Safari emulation; it is not counted as coverage. | Recorded failures did not reproduce after the responsive and input fixes. Physical iOS Safari remains unverified. |
| React Mobile Safari-emulation volume-profile checkbox | It passes in the full isolated React matrix. The Task 10 failure did not reproduce, so its original cause is not claimed as resolved by a specific code change. | Historical failure not reproduced. |
| Firefox WebGL2 context creation | A direct canvas capability probe returns `null` before OpenKline initializes a renderer. Eleven real-WebGL-only browser checks are now reported as capability skips. Separate tests still exercise initialization failure, Canvas2D fallback, stable interaction ownership, and context-limited fallback. | Environment capability unavailable; WebGL2 rendering is not reported as passed in Firefox. |
| Host `ERR_NETWORK_CHANGED` | The host failure occurred at the initial loopback navigation, before application code or asset requests. Full runs in the pinned Playwright container completed without this navigation error. The Task 10 server shutdown fix addresses keep-alive shutdown, but does not establish the network error's root cause. | Intermittent host/harness/environment issue; root cause remains unconfirmed. |
| Vanilla initialization, Next loading shell, and KlineScript Worker reports | The standalone example, production Next integration, Worker execution, and alert-plus-paper-trading rerender scenario passed in isolated browser runs. The Worker status `-1` trace had no associated failed assertion. | No current reproducible product failure. Historical causes remain unconfirmed. |
| React drawing snap control on WebKit | In the full matrix, the control was usable before the active chart finished attaching, so a chart snapshot could restore the old mode. The control is now disabled until chart readiness, and both desktop WebKit and Mobile Safari-emulation cases pass. | Confirmed readiness/state race; fixed. |
| Terminal command shortcut startup race | One full React matrix run pressed Ctrl+K before the Terminal chart and its client listeners were ready. The test now waits for the real chart canvas; the exact shortcut workflow passes in Chromium, Firefox, WebKit, Mobile Chrome, and Mobile Safari emulation. | Test readiness defect; deterministic condition added. |

The current pinned-browser Core and React compatibility results are reported in
Section 10. WebKit and Mobile Safari entries are browser emulation in the
Linux Playwright container, not physical-device results.

## 3. Million-candle memory investigation

The Task 10 implementation's one-million-candle all-29 workload did not finish
under `--max-old-space-size=4096`. Task 11 traced the largest avoidable
duplication to each `CandleStore` independently copying the same validated
caller array and timestamp index for every indicator instance.

The engine now shares an immutable, validated internal candle/timestamp
representation for the same unchanged input revision. Store mutation uses
copy-on-write, and caller data is revalidated before adoption. Per-instance
calculation state remains isolated. Public result snapshots remain defensive;
custom definitions and KlineScript retain their existing contract path.

The measured final all-29 workload completed while all 29 instances remained
alive. At one million candles it retained 3,616,870,704 bytes of JavaScript
heap after forced collection (3.617 GB decimal), used 3.895 GB RSS at that
sample, and reached 4.140 GB peak process RSS. Initialization took 9.619 s
and retained 42 million output points. After instance disposal, with the
caller's source still retained, heap returned to about 169 MB; committed V8
pages mean this does not imply RSS immediately returned to that value.

Separate one-million-candle profiles retained about 2.548 GB for the original
17 definitions and 1.407 GB for the 12 Task 10 definitions. Their 3.955 GB
sum is about 338 MB above the combined shared-input profile. This comparison
attributes avoided duplicate input/timestamp ownership across isolated
workloads; it is not a single observed peak. Output point objects dominate the
remaining live heap. Public snapshots simultaneously materialized, extra
instances, and chart-side projections are outside this all-29 profile.

**Acceptance:** the simultaneous 29-instance one-million-candle calculation
now completes within the original Node heap limit. This does not close the
separate browser, chart-projection, public-snapshot, or RSS headroom work.

## 4. Large-window indicator calculations

WMA, HMA, Aroon, CMO, CMF, Bollinger Band Width, and Stochastic RSI use exact
rolling state for their initial/window passes rather than rescanning each
entire window per output. HMA preserves invalid intermediate WMA values as
null. Large-period reference cases include 1,000 and 10,000.

A large-window correction benchmark exposed quadratic behavior: a stateless
rolling definition was replayed from every suffix point, copying and scanning
the configured window each time. The engine now uses exact suffix replay only
when a definition provides the required recursive incremental state. Stateless
rolling definitions use their deterministic full calculation, which is
linear-time and reference-equivalent. Recursive definitions still propagate
through the full affected suffix.

For the 12 new indicators at 100,000 candles with period 10,000, correction
p50/p95 fell from approximately 27,050/28,463 ms to 394.6/520.5 ms (about a
98% reduction). Period 1,000 measured 397.0/476.2 ms. These are low-count
mutation samples, not service-level guarantees.

## 5. Plugin system

The existing `PluginRegistry`, `PluginContext`, `PluginHandle`,
`OpenKlinePlugin`, and legacy extension contract remain the only plugin
engine. Installation generations now own handles, state, commands, shortcuts,
events, indicators, drawings, and overlays. An old handle or callback cannot
remove or mutate a replacement installation with the same ID.

`PluginHandle.dispose()` only marks itself disposed after uninstall succeeds,
so dependency-blocked removal can be retried. Activation failure rolls back
partial registrations in reverse order. Cleanup attempts all owned resources
and reports collected cleanup errors after teardown. Chart destruction
continues even if plugin cleanup throws. Multiple charts can install the same
definition with independent state.

Dependency checks reject missing or duplicate dependencies and handle
reverse-order removal. The supported version-range subset is documented as
`*`, exact, caret, tilde, and one comparison operator; it is not full semver.
Caret behavior follows zero-major boundaries, and prereleases only match a
range that names the prerelease on the same core version. The configured host
version is used for compatibility checks.

Plugin state validates bounded finite JSON before replacing live state. It
rejects invalid keys, non-finite numbers, cycles, excess depth/size, unreadable
object shapes, and unsupported saved plugin versions. Returned metadata and
state are defensive snapshots. Workspace strings are never evaluated and
workspace data never loads plugin code.

First-party reference factories and a two-chart playground demonstrate custom
indicator, drawing tool, overlay, command/shortcut, persistent settings,
explicit dependency, activation rollback, and independent chart instances.
The playground shows metadata, status, commands, and installation/removal
errors and has a browser regression test. Trusted plugin JavaScript is
in-process: host-managed callbacks can be disabled and resources disposed, but
arbitrary plugin work cannot be forcibly sandboxed or cancelled.

## 6. Widget architecture and lifecycle

The Widget remains the framework-independent browser controller over the
existing Chart engine. `ChartSlot` owns one chart's datafeed generation,
subscriptions, replay, plugins, and teardown. The controller retains UI and
composition orchestration; further file splitting was not justified because
the existing modules already own distinct state boundaries.

Chart-slot and Widget generations now guard delayed datafeed, replay, storage,
plugin, and layout work. Destroy and replacement cancel or ignore owned
results. Tests cover repeated mount/destroy, multiple Widgets, pending requests,
replay teardown, same-ID chart recreation, plugin cleanup, listener and style
ownership, and invalid workspace import preserving live chart state.

An unpublished local ESM consumer fixture imports the internal Widget entry
without React or Studio. The current Widget remains internal and is not
represented as a stable public API.

## 7. Synchronization and workspace architecture

Each synchronization registration now has an active generation. A stale
unsubscribe callback only closes the registration it created. Listener setup
rolls back on partial failure, cleanup attempts all owned unsubscriptions,
and propagation updates caches only after a live target accepts the update.
Per-channel reentrancy guards and last-value caches prevent feedback loops and
redundant render requests. Sync still covers only UTC crosshair and visible
range; it does not implicitly synchronize symbol, timeframe, price scales, or
financial state.

Single-chart workspace, Widget composition, Studio document, and host
persistence responsibilities are documented separately. Existing version-1
schemas remain intact. Workspace parsing validates identities, registrations,
chart layout, drawings, scripts, and plugin state before live mutation. Widget
parses before cancelling requests or clearing chart state. A failure during
application after mutation starts cannot roll back arbitrary host datafeed
effects; recovery is explicitly documented as best effort, and saved documents
remain available for retry.

## 8. Widget distribution proposal

Recommend a separate optional `@openkline/widget` package with the
framework-neutral controller and scoped CSS and a peer on the matching Core
package. It avoids bringing React/Studio into Core and keeps CSS as an explicit
side-effect import. The tradeoff is coordinated package versioning and a
second artifact; a Core subpath is simpler to install but couples Widget
declarations and CSS export conditions to Core packaging. SSR-safe module
imports must defer DOM access until construction. This is an owner-review
proposal only; no package export or protected API baseline changed.

## 9. Performance and lifecycle evidence

The original 17-indicator one-million workload measured about 5.545 s; the 12
Task 10 indicators about 2.019 s; and all 29 about 8.468 s. At 100,000 candles
with the fixed period-10,000 new-indicator workload, initial calculation was
about 353 ms, append p50/p95 95.4/180.7 ms, replacement 118.5/120.1 ms, and
correction 394.6/520.5 ms. Workloads of different indicator counts are not
compared as equivalent regressions.

Other measured local workloads include Widget 10-cycle mount/unmount p50/p95
of 2.8/3.8 ms, and zero owned canvas, listener, chart subscription, and
stylesheet counts after teardown. Multi-chart crosshair propagation measured
0.1/0.2 ms at one pane, 0.2/0.3 ms at two, and 0.4/0.5 ms at four; workspace
restore was 4.2/6.4/13.2 ms at one/two/four panes. These are synchronous
or event-to-frame observations; they do not represent completed GPU work.

The longer equivalent-state Studio observation ran 20 cycles. Forced-GC
After-New heap rose from 12.229 MB to 13.254 MB (about 0.0488 MB/cycle), then
plateaued around 13.288 MB after 30 seconds idle. Canvas/listener ownership
fell from 5 canvases and 676 listeners to zero; the cleared heap was about
1.073 MB. This indicates bounded cache/JIT growth with an idle plateau in this
sample, not proof of zero retention. The residual Studio heap objective stays
open.

The original Task 09 numerical objectives remain tracked with their original
targets and evidence: Canvas2D historical correction; Canvas2D/WebGL2
chronological append; drawing-heavy software-WebGL2 frame latency; dense and
million-candle chart optimization; and residual Studio heap growth. The
indicator calculation memory objective above is separate from those chart and
renderer objectives.

## 10. Verification results

| Gate | Result |
| --- | --- |
| `npm run typecheck` | Pass. |
| `npm test` | 542 passed. |
| `npm run api:check` | Pass against protected baseline `3cbdcef7da8c7682e1e88167831d3f58d634b8d0`; 0 removed, 0 changed, 0 additive root exports. |
| `npm run studio:check` | Pass; 177 Core files audited, React/Next Core runtime dependencies absent. |
| `npm run test:browser` | Pinned Chromium: 116 passed, 5 expected skips. |
| `npm run test:react:browser` | Pinned Chromium full suite passed after chart-readiness correction. |
| `npm run test:react:production` | 2 passed; production Next build and integration passed. |
| `npm run test:browser:compat` | Firefox, desktop WebKit, Mobile Chrome, Mobile Safari emulation: 420 passed, 64 explicit/environmental skips, 0 failures. Eleven skips are WebGL2-only checks unavailable in Firefox; separate fallback tests passed. |
| `npm run test:react:compat` | Full pinned-browser matrix: 439 passed, 1 expected skip, 0 failed. The exact startup-sensitive shortcut case also passed in all five projects. |
| `npm run package:portability` | Pass; zero Core runtime dependencies and `sideEffects=false`. |
| `npm run package:smoke` | Pass; isolated packed ESM consumer. No publish performed. |
| `npm run package:check` | Pass; dry-run package contents only. |
| Next.js production build | Pass in the isolated React compatibility server. |
| Widget local ESM consumer | Pass without React or Studio imports. |

Skipped cases remain reported as skipped, including exhaustive Mobile Safari
drawing-catalog input and actual Firefox WebGL2 execution. They are not
counted as successful feature verification.

## 11. Remaining limitations and blockers

- The host loopback `ERR_NETWORK_CHANGED` root cause remains unconfirmed; the
  pinned isolated browser runs do not reproduce it.
- Firefox WebGL2 execution is unavailable in this container. Automatic
  Canvas2D fallback passes, while dedicated WebGL rendering is not verified
  there.
- Mobile Safari is emulated in WebKit. Physical iOS/Android, screen-reader,
  and real device verification are unavailable.
- The completed all-29 memory profile leaves limited process RSS headroom and
  excludes simultaneous public snapshot clones and chart-side projections.
- Residual Studio heap slope needs longer observation and stays tracked.
- Numerical Canvas2D/WebGL2 append, correction, and drawing-heavy frame goals
  remain open with their original Task 09 evidence.
- Widget distribution, stable API status, and commercial/release gates remain
  owner-controlled. This report makes no distribution clearance claim.

## 12. Changed files

**Core and runtime ownership:** `src/core/candle-store.ts`,
`src/extensions/registry.ts`, `src/synchronization.ts`, `src/chart.ts`,
`src/indicators/engine.ts`, `src/indicators/extended.ts`,
`src/widget/chart-slot.ts`, `src/widget/controller.ts`.

**Documentation:** `docs/api/indicators.md`, `docs/api/plugin-sdk.md`,
`docs/api/workspaces.md`, `docs/architecture/chart-synchronization.md`,
`docs/architecture/indicator-engine.md`, `docs/architecture/plugin-system.md`,
`docs/architecture/widget-foundation.md`,
`docs/architecture/workspace-serialization.md`,
`docs/development/api-compatibility.md`, `docs/guides/creating-plugins.md`,
`docs/guides/plugin-lifecycle.md`,
`docs/guides/widget-developer-integration.md`,
`docs/audits/openkline-improvement/06-improvement-backlog.md`, and this report.

**Examples and benchmark tooling:** `examples/chart-workbench/styles.css`,
`examples/nextjs-app-router/app/multi-chart-studio-client.tsx`,
`examples/plugins/README.md`, `plugin-playground.css`,
`plugin-playground.html`, `plugin-playground.js`, `reference-plugins.js`,
`examples/widget-consumer/check.mjs`, `examples/widget-consumer/package.json`,
`scripts/indicator-catalog-benchmark.mjs`,
`scripts/indicator-catalog-memory-profile.mjs`,
`scripts/studio-heap-retainer-investigation.mjs`.

**Regression coverage:** `tests/browser/chart-workbench-visual.spec.ts`,
`tests/browser/chart-workbench.spec.ts`, `tests/browser/plugin-playground.spec.ts`,
`tests/browser/renderer-lab.spec.ts`, `tests/browser/rtl.spec.ts`,
`tests/browser/synchronization.spec.ts`, `tests/browser/webgl-renderer.spec.ts`,
`tests/browser/widget.spec.ts`, `tests/core.test.ts`,
`tests/indicators-extended-reference.test.ts`, `tests/plugins.test.ts`,
`tests/react-browser/accessibility.spec.ts`,
`tests/react-browser/multi-chart-studio.spec.ts`,
`tests/react-browser/terminal.spec.ts`, `tests/synchronization.test.ts`.

## 13. Recommendation

**GO for Task 12 development.** The final React compatibility matrix passed
439 cases with one expected skip and no failures. The synchronization, plugin
ownership, import validation, and indicator memory objectives have
deterministic coverage and no confirmed financial correctness or serious
lifecycle regression remains. Keep
unsupported Firefox WebGL2, host network instability, physical devices, the
remaining numerical performance objectives, residual Studio memory, and
owner-controlled release decisions visible as separate open items.

Do not infer release readiness from this development recommendation.
