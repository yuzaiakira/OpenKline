# Task 14 — Distribution Hardening, Documentation, Playground and Showcase

Status: implementation and local verification complete for the documented
surface. Package publication, hosted deployment, commercial redistribution,
and stable adoption of the experimental Widget candidate remain owner
decisions.

## 1. Git and baseline

- Starting staging revision: `3251d653bc93cfdff2dc7a1e763046d3adc6f1e4`.
- Protected main baseline: `0c87e7e6fa851f475ee656dfd4a5f711262180f9`.
- Final delivery commit: recorded in the delivery summary after commit and
  remote verification. The implementation and report are committed only to
  the existing `staging` branch.
- Core/React/Widget package candidates remain unpublished. No release, tag,
  npm publication, workflow, license policy, or public Core root export was
  changed.

The Task 13 monorepo structure was retained: `openkline` Core, the existing
`@openkline/react` adapter, and the thin, unpublished `@openkline/widget`
candidate. A separate local Vite documentation application was added under
`examples/documentation/`; documentation runtime dependencies do not enter the
Core, React, or Widget archives.

## 2. Task 13 gaps closed

### Packaged Workers

Clean consumers installed actual local Core, React, and Widget tarballs. The
browser consumer executed all four packaged Worker families:

| Worker | Result check | Repeat/error/cancel/disposal |
| --- | --- | --- |
| KlineScript | Exact close values and output count | Repeated run, compile error, cancel, dispose |
| Backtesting | Serialized Worker result equals the synchronous reference | Repeated run, invalid strategy, cancel, dispose |
| Portfolio backtesting | Serialized Worker result equals the synchronous reference | Repeated run, invalid input, cancel, dispose |
| Screening | Deterministic two-instrument rule results | Repeated stable snapshots, invalid rule, cancel, dispose |

Across the browser consumer, 12 Worker instances were observed starting and
all 12 terminated. There were no Worker errors or requests to repository-only
source paths. The packaged React/Vite consumer also ran KlineScript and
returned 12 points. Worker startup is exercised from the installed artifacts,
not inferred from files in the tarball.

Two production defects were fixed. Portfolio backtesting and screening held
`Worker` in a local constructor variable, preventing the production bundler
from recognizing the standard module-Worker expression. They now use direct
`new Worker(new URL(..., import.meta.url), { type: "module" })` construction.
The screener entry also passed the full browser `MessageEvent` to its runtime
instead of `event.data`; it now forwards the message payload. Packed Worker
operations, errors, repeat runs, and termination pass after these fixes.

### Nested deployment paths

The static documentation build passed at `/`, `/openkline/`, and
`/products/charts/openkline/`. Verification includes direct route navigation,
refresh, nested documentation pages, scripts, stylesheets, local content,
search, Playground state, light/dark theme, Persian RTL, and invalid local
configuration recovery.

The installed React/Vite tarball consumer ran its Worker under
`/products/charts/openkline/`. A separate installed Next.js App Router
consumer, configured with the same base path, rendered its server shell,
hydrated a chart, applied updates, and disposed the chart without browser
errors. Neither consumer resolved package code through repository source
paths.

## 3. Documentation application

`examples/documentation/` is a responsive static Vite/React application with
32 documentation routes. It includes local navigation, a desktop table of
contents, active section links, breadcrumbs, previous/next navigation, local
search and Ctrl/Cmd-K, copyable source, syntax highlighting, persistent
light/dark theme, English LTR and Persian RTL copy, and readable LTR code in
RTL pages. The home route mounts an actual OpenKline chart with clearly
labeled deterministic simulated data.

The site content is prepared from first-party repository documentation. API
reference data is generated from `src/index.ts` and TypeScript declarations;
`npm run docs:api:check` reports 1,155 exported names and detects stale output.
The browser reference includes declaration types, call signatures, public
members, documentation comments where present, deprecation tags, search, and
direct export anchors. Internal renderer modules are excluded.

The local review route is `http://127.0.0.1:4210/`; run `npm run docs:dev`.
Static build and validation commands are `npm run docs:build`,
`npm run docs:verify`, `npm run docs:basepaths`, and
`npm run docs:examples:check`. The build contains 32 documentation routes,
156 source reference documents, and 219 local search entries. These are
generated from repository-owned content and the public declaration index.

## 4. Playground and examples

The Playground uses the real Core chart. It includes chart configuration,
series style, price scale, direction, locale/timezone, colors, crosshair,
resizing, volume, deterministic dataset profiles, simulation controls,
append/replacement, historical correction, 29 registry-backed indicators,
multiple indicator instances, parameter settings, output styling, and the
96-definition drawing catalog with object controls. Its configuration uses a
separate versioned schema, rejects invalid/oversized imports, preserves
recovery from invalid local state, and creates bounded share URLs without
drawing contents or executable data. Framework code templates cover
JavaScript, TypeScript, React, Next.js, Vue, Nuxt, Angular, and Svelte and use
package-facing imports. A limitation is shown when a setting does not map to
a supported public option.

The searchable gallery contains 35 interactive example routes backed by
shared chart and code infrastructure. It covers series and panes, indicators,
custom indicators, drawings and persistence, synchronization, responsive and
simulated updates, datafeeds, themes, RTL, replay, plugins, all four Worker
families, Widget, and the eight integration styles. Only an opened example
mounts a preview; route changes dispose its chart.

## 5. Framework and package consumers

| Integration | Verification |
| --- | --- |
| Vanilla HTML/JavaScript | Chromium mount, indicator, drawing, theme, resize, update, and cleanup |
| TypeScript | Same browser workflow; declarations compiled in clean consumers |
| React | Strict Mode example plus packaged production Vite consumer |
| Next.js App Router | Clean tarball production build, SSR, hydration, base path, update, unmount |
| Vue 3 | Lifecycle-managed chart, updates, interaction, resize, cleanup |
| Nuxt | Client-mounted integration smoke, resize, and cleanup |
| Svelte | Native mount cleanup, updates, resize, and cleanup |
| Angular | Component lifecycle integration, updates, resize, and cleanup |
| Widget | Two installed independent Widget instances, scoped CSS, indicator, mobile sizing, destroy |

`npm run test:framework:examples` passed all seven standalone examples; Next
is separately covered by the installed production consumer and existing
React production tests. Local package consumers passed with Core only, Core
plus React, React 18, Core plus Widget, combined Core/React/Widget, Vite, and
Next. NodeNext and Bundler TypeScript checks passed with `skipLibCheck: false`
and a negative private Widget deep-import case. Installed graphs resolve one
Core version (`0.1.0`); Core, React, and Widget are not duplicated by the
combined consumers.

## 6. Package artifacts and size

Final local tarball measurements and SHA-256 values:

| Artifact | Packed | Unpacked | SHA-256 |
| --- | ---: | ---: | --- |
| `openkline-0.1.0.tgz` | 867,760 B | 5,134,977 B | `369be7527e5c308c922ec90c0f9c737b54ea7a1081bc5a8721e9ae152d9d05fa` |
| `openkline-react-0.1.0.tgz` | 6,529 B | 29,387 B | `184b8d91ae807e3c8ea6021af916931e825c87a246c9bca0e2057ea2116140bd` |
| `openkline-widget-0.1.0.tgz` | 4,224 B | 20,209 B | `2e918522b18df5ebd09428bf36fc2999b8471cd485497aca20f24755acf3a96a` |

Documentation static production chunks (raw / gzip / Brotli bytes):

Compressed sizes below were measured from the emitted files with Node's
`zlib.gzipSync` and `zlib.brotliCompressSync` using the default settings.

| Chunk | Raw | Gzip | Brotli |
| --- | ---: | ---: | ---: |
| App shell | 56,535 | 17,750 | 15,357 |
| React runtime | 217,571 | 67,286 | 57,778 |
| OpenKline engine | 654,652 | 156,937 | 128,429 |
| Playground | 39,153 | 11,656 | 10,361 |
| API reference | 4,326 | 1,508 | 1,302 |
| Example actions | 7,338 | 2,526 | 2,199 |
| CSS | 18,338 | 4,291 | 3,752 |
| Worker assets (4 chunks) | 50,136–126,407 | 14,327–32,552 | 12,810–28,549 |

The chart-first home loads the engine chunk; Vite reports it over its 500 kB
raw advisory. Existing root exports were preserved, and no speculative code
split or new stable subpath was introduced. Reducing the engine chunk through
owner-reviewed additive subpaths remains future work. This is an application
bundle measurement, not a universal consumer size guarantee.

## 7. Performance, lifecycle, and memory

The opt-in Chromium Playground run exercised 1,000, 10,000, 100,000, and
1,000,000 candles with no indicator instances on the million-candle case.
Metrics below include synchronous work and a screenshot request after the UI
reported the selected data size; they do not measure GPU completion.

| Dataset | Action to chart screenshot | Long task observed |
| ---: | ---: | ---: |
| 1,000 | 97.5 ms | none |
| 10,000 | 97.9 ms | none |
| 100,000 | 199.7 ms | 134 ms |
| 1,000,000 | 1,298.2 ms | 1,220 ms |

Additional results: 50 dataset switches had action-to-screenshot p50/p95/max
of 82.4/83.5/193.8 ms; 20 indicator add/remove cycles measured 216.5/232.1 ms
p50/p95; 30 theme switches measured 83/83.5 ms p50/p95 to two animation
frames; and 30 Playground open/close cycles kept one active chart and ended
with zero canvases after disposal. The one-million option remains behind an
explicit confirmation and is not the default.

Chromium's `performance.memory` reported 29.4 MB at each sampled state. This
browser API did not expose a useful changing value during the typed/columnar
chart-data workload and does not include external memory. It is not evidence
of total browser memory, process RSS, or a zero-leak result. Process RSS and
GPU allocation were not measured by this browser run. The one-million
workload produces a 1.22 second main-thread long task; asynchronous chart
correction or data calculation is not introduced under the existing
synchronous API contract.

## 8. Visual and accessibility evidence

Browser inspection and screenshots are outside the repository at
`/tmp/openkline-task14-visual/`:

- `documentation-home-dark-ltr-1440x900.png`
- `documentation-home-mobile-390x844.png`
- `playground-supertrend-dark-ltr-1440x900.png`
- `playground-supertrend-light-rtl-1440x900.png`
- `playground-mobile-390x844.png`
- `playground-indicator-settings-1440x900.png`
- `playground-drawing-catalog-1440x900.png`
- `playground-generated-typescript-mobile-390x844.png`
- `playground-invalid-import-recovery-390x844.png`
- `example-gallery-1440x900.png`
- `api-reference-1440x900.png`
- `example-replay-desktop.png`

The 35-example check covers 320×568, 375×667, 390×844, 430×932, 768×1024,
1024×768, 1280×720, 1440×900, 1920×1080, and 2560×1440. Base-path review
includes default desktop, mobile, English, Persian, light/dark, indicator,
code, and error-recovery states. Automated axe checks reported zero serious
or critical issues in the checked representative states. This does not claim
complete WCAG conformance, physical-device behavior, or screen-reader review.

## 9. Browser and quality gates

| Check | Result |
| --- | --- |
| `npm run typecheck` | Pass |
| `npm test` | 549 passed, 0 failed |
| `npm run api:check` | Pass; protected baseline `3cbdcef7da8c7682e1e88167831d3f58d634b8d0` unchanged |
| `npm run studio:check` | Pass; Core remains framework-independent |
| `npm run package:portability` | Pass; zero runtime dependencies in Core/React/Widget candidate |
| `npm run package:smoke` / `package:check` | Pass |
| `npm run package:audit` | Pass; licensing remains owner-controlled |
| `npm run distribution:check` | Pass; local archive allowlist |
| `npm run package:consumer` | Pass; seven package combinations, Workers, base paths, declarations, CSS and lifecycle |
| `npm run test:browser` | Combined run: 115 passed, 6 existing skips, 2 failures; exact provider and renderer-lab cases passed independently on fresh ports |
| `npm run test:react:browser` | Combined run: 99 passed and one `ERR_NETWORK_CHANGED`; exact failed touch-viewport case passed independently |
| `npm run test:react:production` | 2 passed |
| `npm run test:browser:compat` | Firefox and Mobile Chrome cases passed; WebKit/Mobile Safari launch blocked by host libraries |
| `npm run test:react:compat` | 292 passed; 50 did not run after WebKit/Mobile Safari launch failed; one Chromium lazy-chunk request failed once and passed in an exact fresh-port rerun |
| `npm run test:framework:examples` | 7/7 standalone examples passed in Chromium |
| `npm run docs:verify` / `docs:api:check` | Pass; 1,155 API exports |
| `npm run docs:basepaths` | Pass at root and both nested prefixes |
| `npm run docs:examples:check` | Pass; 35 routes, 8 framework templates, Worker examples, 10 viewport sizes, no serious/critical axe issues |
| `npm run docs:performance` | Pass; dataset, repeated interaction, and disposal measurements in section 7 |
| `git diff --check` | Pass |

The browser compatibility projects on this host could not launch WebKit or
Mobile Safari emulation because the host is missing `libicu74` and `libflite1`.
They fail in browser startup before application tests run. System packages
were not installed. This session did not expose the pinned container-bridge
runner referenced in the Task 12/13 evidence, so its earlier clean matrix is
not repeated or represented as a current Task 14 run. The combined Chromium
browser failures `ERR_NETWORK_CHANGED`, renderer-lab readiness, and lazy
chunk request were each isolated; exact requested cases passed when rerun on
fresh ports, but full aggregate runs were not clean. No assertions were
weakened, retries added, or tests skipped to produce these results.

## 10. Task 14 completion classification

| Workstream | Status | Evidence or boundary |
| --- | --- | --- |
| Packaged KlineScript, backtest, portfolio-backtest, and screening Workers | COMPLETE | Installed tarballs executed deterministic operations, error paths, repeat runs, cancellation, and termination |
| Static base paths and direct route refresh | COMPLETE | `/`, `/openkline/`, and `/products/charts/openkline/`; SSR integration separately passed at a nested base path |
| Package archive isolation and combined Core identity | COMPLETE | Clean tarball consumers, exact archive checksums, and seven consumer combinations |
| Documentation shell, 32 routes, local search, theme, Persian RTL | COMPLETE | Production build and three-base-path browser checks |
| Interactive Playground | COMPLETE | Actual Core chart, registry indicators, drawings, bounded import/share state, and eight generated framework templates |
| Interactive examples | COMPLETE | 35 routes with lazy previews, runnable operations, and 10 viewport checks |
| Generated public API reference | COMPLETE | 1,155 exported names from the current root declarations; stale-output check passes |
| Framework smoke matrix | COMPLETE | Seven standalone examples plus packaged Next/React consumer checks passed in Chromium |
| Full browser compatibility aggregate | PARTIAL | Chromium aggregate had two environment/readiness failures with exact isolated passes; WebKit/Mobile Safari could not launch on this host |
| Large-data responsiveness | PARTIAL | One-million-candle opt-in verified, with a measured 1.22 second main-thread long task |
| Hosted documentation operations, physical-device, screen-reader validation | NOT IMPLEMENTED | No host deployment, physical device, or screen-reader environment was available or authorized |
| Public package publication and commercial redistribution | BLOCKED | Owner-controlled package, provenance, licensing, namespace, and release decisions remain open |

## 11. Changed files

- `src/portfolio-backtesting/worker-runtime.ts`
- `src/screener/worker-runtime.ts`
- `src/screener/worker.ts`
- `scripts/package-consumer-check.mjs`
- `scripts/framework-example-smoke.mjs`
- `scripts/documentation-*.mjs` and `scripts/generate-documentation-api.mjs`
- `examples/documentation/` application, lockfile, site content inputs, and source
- `examples/integrations/nuxt/nuxt.config.ts`
- `package.json`, `.gitignore`, and generated distribution audit measurement
- `docs/architecture/public-monorepo-surface.md`
- `docs/architecture/documentation-application.md`
- `docs/audits/openkline-improvement/06-improvement-backlog.md`
- this Task 14 report

## 12. Remaining boundaries and recommendations

- The Core production chunk remains large, and large-data Playground settings
  can block the main thread. The explicit million-candle run measured the
  blocking boundary; it is not marketed as an interactive low-latency case.
- The documentation build's static base-path checks do not establish hosting
  operations, CDN behavior, or every third-party reverse-proxy configuration.
- WebKit, Mobile Safari, physical devices, actual assistive-technology
  sessions, browser process RSS, and GPU memory were unavailable here.
- Public package licensing, provenance, trademark/namespace, and release
  approvals remain owner-controlled. No commercial redistribution clearance
  is claimed.
- The Widget package and its candidate declarations remain experimental and
  require owner review before stable adoption. The protected Core API remains
  unchanged.

**Task 15 development: GO** for independent engineering work. **Documentation
deployment: PARTIAL** pending owner-controlled hosting review and the
unavailable browser/device checks. **Experimental package consumption: GO**
for local tarball evaluation only. **Public package publication: NO-GO** until
owner-controlled release and licensing gates are satisfied. **Commercial
redistribution: BLOCKED** pending owner/legal clearance.
