# Task 13 — Package Architecture, Framework Integrations & Developer Experience

Status: local package candidates and integrations implemented; release remains
out of scope. Verification results below distinguish completed checks from
transient and incomplete browser matrices.

## 1. Baseline and package structure

Starting staging revision: `ad4a097d8cd640d7fd90a2c13c11fe76086ce9ee`.
Task 12.1's accepted compact indicator ownership and memory architecture was
preserved. No indicator calculation or public root-export implementation was
changed in this task.

The repository remains a small monorepo rather than a migrated workspace:

| Package | Boundary after Task 13 | Runtime dependencies | Status |
| --- | --- | --- | --- |
| `openkline` | Existing root ESM and declaration entry; existing package allowlist plus Widget bridge files | None | Existing package, compatibility retained |
| `@openkline/react` | Existing ESM adapter and declarations | None; peer `openkline ^0.1.0`, `react >=18`, `@types/react >=18` | Existing adapter |
| `@openkline/widget` | New thin ESM/declaration facade and explicit CSS subpath | None; peer `openkline ^0.1.0` | Private, unpublished experimental candidate |

The Widget candidate forwards `createOpenKlineWidget` and types from the
existing controller through `openkline/experimental/widget`. It does not
bundle or reimplement Core. Studio, Terminal, tests, and scripts remain outside
the Core tarball allowlist. The allowlist includes only the Widget runtime and
declaration modules needed by the bridge; package exports expose only the
explicit experimental bridge. Core remains React-free and its root exports
remain unchanged. The additive package export is explicitly experimental and
does not change the protected source API baseline.

```mermaid
flowchart LR
  Host[Host application] --> Core[openkline]
  Host --> React[@openkline/react]
  Host --> Widget[@openkline/widget candidate]
  React -->|peer| Core
  Widget -->|peer| Core
  Widget --> CSS[explicit scoped style.css]
  Core --> Workers[relative module Worker assets]
```

The exact owner-reviewable Widget candidate declarations are emitted in
`packages/widget/dist/index.d.ts`: `createOpenKlineWidget(options)` returns
the existing `Widget` contract; the facade forwards `WidgetOptions`, chart and
composition documents, identity/status/snapshot types, labels and feature
visibility, synchronization and storage types, `WidgetEvent`, `WidgetDiagnostics`,
`WidgetLifecycleError`, and `WIDGET_CSS`. `getDiagnostics()` is included only
because it is part of the current implementation contract; its inclusion in a
future stable API needs owner review.

## 2. Core, React, and Widget portability

Core remains ESM-only; no CommonJS or UMD build was added. A Node consumer
successfully imported Core with no browser globals. The packaged Next consumer
server-rendered its shell, hydrated the chart in Chromium, toggled it off, and
observed canvas disposal without page errors. Chart construction still
requires a mounted browser container. Browser Workers are constructed only
when a Worker-backed operation is invoked.

The Widget stylesheet is exposed as `@openkline/widget/style.css` and marked
as a retained side effect. Rules are scoped below `[data-openkline-widget]`.
The package consumer checks host-class isolation, multiple Widgets, light/dark
and RTL Widget setup, Worker use, and chart disposal. Existing style injection
remains available, including the CSP nonce path; external CSS mode lets the
host own style loading. React and Widget use Core peers, avoiding an embedded
second Core engine.

Task 12.1 reported 548 unit/integration passes, 99 memory workload combinations,
and the accepted million-candle calculation workload. Task 13 did not change
indicator or candle storage and did not rerun the 99-case memory matrix. The
accepted values are therefore carried forward as baseline evidence, not
reported as new Task 13 measurements.

## 3. React and framework integration examples

The existing React package was retained. `@types/react >=18` is now an explicit
peer because its public declarations reference React types. Clean consumer
fixtures use React 18.3.1 and 19.3.1; the package does not claim support for
untested majors. React mounts after commit, updates callback refs, reconciles
chart objects by stable identity, and disposes on unmount.

| Integration | Local example | Production build | Chromium workflow smoke |
| --- | --- | --- | --- |
| Vanilla HTML / JavaScript | `examples/integrations/vanilla/` | Direct browser ESM import-map server | Pass |
| TypeScript | `examples/integrations/typescript/` | `tsc` + Vite | Pass |
| React | `examples/integrations/react/` | `tsc` + Vite | Pass |
| Next.js App Router | `examples/nextjs-app-router/` and packed consumer | production Next build | Pass for packed consumer and existing production tests |
| Vue 3 | `examples/integrations/vue/` | `vue-tsc` + Vite | Pass |
| Nuxt | `examples/integrations/nuxt/` | production Nuxt build | Pass |
| Svelte | `examples/integrations/svelte/` | `svelte-check` + Vite | Pass |
| Angular | `examples/integrations/angular/` | production Angular build | Pass |

All examples use deterministic OHLCV data, local timed updates, an indicator,
drawing interaction, theme control, resize behavior, event subscription, and
cleanup. Each has an independent manifest and lockfile. Vue keeps the engine in
a shallow reference, Nuxt defers construction to mount, Svelte returns explicit
cleanup, and Angular performs high-frequency chart work outside its zone. No
separate Vue/Svelte/Angular adapter package is proposed: the examples exercise
their native lifecycle boundaries without a reusable contract that warrants
three more packages.

## 4. Local tarball consumer verification

`scripts/package-consumer-check.mjs` packs the actual Core, React, and Widget
artifacts, then installs their `.tgz` files into temporary clean consumers
outside the repository. It uses no source aliases, source symlinks, repository
`dist` imports, or root `node_modules` lookup. The matrix covers Core-only,
Core+React, React 18, React browser, Next, Core+Widget, and Core+React+Widget.
Consumer declarations compile under NodeNext and Bundler resolution with
`skipLibCheck: false`, including a negative Widget-layout type case.

The browser fixture loads the installed Core and Widget tarballs, creates a
standalone chart and two independent Widgets, adds indicator instances,
starts the packaged KlineScript module Worker, checks host CSS isolation, and
checks 36px desktop and 44px mobile control targets before destroying all
charts. The packed React fixture builds a Vite production app,
mounts and updates a packaged React chart, starts KlineScript, and checks
unmount cleanup. The packed Next fixture runs a clean production build/server,
checks SSR and hydration, and removes the chart. Exact final archive sizes and
SHA-256 values from the final run are:

| Archive | Packed bytes | Unpacked bytes | SHA-256 |
| --- | ---: | ---: | --- |
| `openkline-0.1.0.tgz` | 867,598 | 5,134,287 | `a57c6c4dfefd0194187703ecac68ea8f6ddd2818209859c59c0c07c7ddcd0335` |
| `openkline-react-0.1.0.tgz` | 6,529 | 29,387 | `184b8d91ae807e3c8ea6021af916931e825c87a246c9bca0e2057ea2116140bd` |
| `openkline-widget-0.1.0.tgz` | 4,224 | 20,209 | `2e918522b18df5ebd09428bf36fc2999b8471cd485497aca20f24755acf3a96a` |

All seven clean consumer combinations passed. The root Core version resolved
to 0.1.0 in each. NodeNext and Bundler declaration checks passed with library
checking enabled; private Widget deep imports were rejected by the package
export map.

## 5. Worker and bundle boundaries

The Core tarball allowlist and portability checks include module Worker files
for KlineScript, backtesting, portfolio backtesting, and screening. KlineScript
was started from an installed Core artifact in a browser consumer and returned
12 points. The other three Worker entry files are verified present in the
package artifacts. Their real operations were not individually exercised from
the installed browser fixture in this task; that remains a verification gap.
No remote executable loading was introduced.

No full Worker bundler abstraction or public package subpaths were added.
Direct browser ESM is demonstrated for local use; Vite and Next consumers
exercise package-aware production bundling. A nested deployment base-path
matrix was not completed. Worker file placement is module-relative, but a
host-specific bundler/base-path combination still requires its own test.

Framework production output measurements from the matched local builds:

| Consumer | Largest emitted JS | Gzip | Notes |
| --- | ---: | ---: | --- |
| TypeScript/Vite | 633.25 kB | 153.99 kB | includes Core; Vite reports a large-chunk advisory |
| React/Vite | 857.02 kB | 223.42 kB | includes React and Core; large-chunk advisory |
| Vue/Vite | 696.62 kB | 178.48 kB | includes Vue and Core; large-chunk advisory |
| Nuxt | client 838.06 kB; server 74.52 kB | client 225.54 kB | Nitro output 1.10 MB |
| Svelte/Vite | initial 36.44 kB; lazy Core 631.12 kB | 14.62 / 153.05 kB | Worker 50.13 kB |
| Angular | 791.94 kB | 174.98 kB | includes Core |

The Worker bundle listed for standalone examples is approximately 50.13 kB.
CSS ranged from 54 B (Angular shell) to 0.56 kB (Svelte). These are example
build outputs, not a universal application budget. No code was removed to
improve size, and no library subpath exports were added to the protected API.

## 6. Browser verification and discrepancies

Task 12.1's exact paper-trading loopback error and renderer-lab mount-readiness
case both passed in isolated Chromium. Task 13's focused browser verification
found occasional `ERR_NETWORK_CHANGED` at initial loopback navigation. The
exact React lifecycle and Studio volume scenarios that were reported as
Chromium failures in a combined run passed together in an isolated Chromium
run (2/2). The original aggregate React compatibility command exceeded the
container execution window before writing a summary. All five configured
projects then ran as complete independent shards: 489 passed, one existing
WebKit-specific skip for advanced Drawing Properties, and zero failures.
Per-project totals were Chromium 98/98, Firefox 98/98, Mobile Chrome 98/98,
WebKit 97 passed/1 skipped, and Mobile Safari emulation 98/98. The same
independent-shard approach completed the full Core compatibility project set
with 426 passed, 66 existing project-specific skips, and zero failures:
Firefox 103/20, Mobile Chrome 105/18, WebKit 113/10, and Mobile Safari
emulation 105/18.

Two isolated environment issues were distinguished. A stale build-lock file
contained a container PID that had been reused by an unrelated host process;
the lock checks PID liveness without a PID-namespace identity. After
confirming no active build, the test container used the existing
`OPENKLINE_BUILD_LOCK_HELD=1` re-entrant override. Separately, Git's
safe-directory check made the build record an empty commit ID inside the
container, and the Workbench server rejected the manifest as stale. Build and
server Git lookups now pass a repository-scoped safe-directory argument. The
same Firefox browser suite then started and completed successfully. No system
packages were changed.

| Gate | Result | Classification |
| --- | --- | --- |
| `npm run typecheck` | Pass | container build and TS checks |
| `npm test` | 549 passed, 0 failed | unit/integration |
| `npm run api:check` | Pass; baseline `3cbdcef7da8c7682e1e88167831d3f58d634b8d0`; no source API changes | protected API |
| `npm run studio:check` | Pass | Core remains framework-independent |
| `npm run test:browser` | 117 passed, 6 skipped, 0 failed | isolated Chromium; existing project-scoped skips retained |
| `npm run test:react:browser` | 99 passed, 1 transient loopback failure in combined run | exact failing case passed isolated; production suite below passed |
| `npm run test:react:production` | 2 passed | production Next integration |
| `npm run test:browser:compat` | Aggregate run had 424 passed, 66 skipped, 2 transient failures; all 4 full project shards then completed 426 passed, 66 skipped, 0 failed | Firefox 103/20, Mobile Chrome 105/18, WebKit 113/10, Mobile Safari emulation 105/18 |
| `npm run test:react:compat` | Aggregate command exceeded the container window; 5 complete project shards, 489 passed / 1 existing skip / 0 failed | Chromium 98, Firefox 98, Mobile Chrome 98, WebKit 97 + 1 skip, Mobile Safari emulation 98 |
| `npm run package:portability` | Pass | ESM/types, peers, zero runtime dependencies, four Worker entries |
| `npm run package:smoke` / `package:check` | Pass | local Core archive: 642 files, 867.6 kB packed, 5.1 MB unpacked |
| `npm run package:audit` | Pass; licensing remains owner-controlled | archive allowlist and policy checks |
| `npm run distribution:check` | Pass | local archive and required artifact checks |
| `npm run test:framework:examples` | 7/7 pass | Chromium mount, update, indicator, drawing, theme, resize, cleanup |
| Framework builds | TypeScript, React, Vue, Nuxt, Svelte, Angular passed | local pinned examples |
| `git diff --check` | Pass | whitespace/conflict marker check |

Core compatibility included passing Firefox, WebKit, Mobile Chrome, and Mobile
Safari emulation cases. Firefox's native WebGL2 context-creation path remains
unsupported in the container; automatic Canvas2D fallback was verified
separately. Mobile Safari is emulation, not physical-device verification.
Physical devices and actual screen readers were unavailable.

Skip inventory: no skips were added. Core's 66 skips come from existing
project-specific guards: desktop-only Workbench and Widget interactions are
excluded from mobile projects, mobile touch workflows are excluded from
desktop projects, Widget subsets are restricted to their intended desktop or
mobile engines, and Firefox WebGL2/context-loss tests require a capability the
container lacks. The WebKit React shard's single skip is the existing advanced
Drawing Properties test's explicit environment-blocked condition. Other tests
for those projects passed.

Bounded application measurements from the completed browser projects include
5,000 actual Workbench drawings represented by 13 virtual rows and 443 DOM
nodes (7.1 ms restore, 6.5 ms open/refresh in Chromium), and 1,000 Studio
Object Tree items represented by 16 rows and 129 DOM nodes (about 4 ms restore
and 27.6 ms action-to-second-RAF in Chromium). The Terminal's 10,000-instrument
synthetic watchlist remains virtualized at 17 mounted rows. These are UI
preparation and DOM measurements; they do not represent GPU completion time or
general chart-rendering performance.

## 7. API, licensing, and remaining gaps

The protected source API baseline was not regenerated. Root source exports and
workspace version 1 remain unchanged. The only candidate contract additions
are the experimental package subpath and the separate Widget package entry;
both require owner review before becoming stable. Existing license and
provenance policy is unchanged. The package audit does not establish
commercial redistribution clearance.

The following remain open: actual packaged Worker operations for backtesting,
portfolio backtesting, and screening; a nested base-path Worker deployment;
package-level size/compression measurements separate from framework bundles;
and the stale cross-PID build-lock design. The `ERR_NETWORK_CHANGED` events
were not reproduced in the completed per-project browser shards, so their
network-level cause remains unconfirmed. Numerical indicator performance
exceptions and the residual Studio memory slope remain Task 12.1 engineering
objectives; this task did not change those paths.

## 8. Changed files

- `package.json`, `packages/react/package.json`, and new `packages/widget/`;
- package build, archive, consumer, portability, distribution, and server
  fingerprint scripts;
- `src/widget/styles.ts` and `tests/widget.test.ts` for scoped styles and
  responsive touch sizing;
- seven independent integration examples and lockfiles under
  `examples/integrations/`;
- package architecture, public API surface, Widget foundation, developer guide,
  backlog, and this report.

## 9. Recommendation

**NO-GO for package publication or stable adoption of the Widget contract.**
The local candidate boundary is usable. All configured React browser projects
completed as independent shards, although the aggregate command exceeded its
container window; some loopback failures were transient and did not recur in
the full project shards. Packaged backtesting, portfolio backtesting, and
screening Worker operations, nested-base-path deployment, and owner-controlled
API/licensing review remain material gates. Task 14 should close those gaps and
review candidate declarations before any release decision.

No package was published and no release was created.
