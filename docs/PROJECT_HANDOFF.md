# OpenKline Project Handoff

## Git identity and main-branch consolidation addendum

The canonical ongoing development branch is now `main`, tracking the private
`origin/main` repository branch. The terminal implementation from `work`
(`681e5360c4e35e672874c2824a4bf5c4b8085cdb`) was integrated losslessly by
fast-forward. The exact local Git identity for future commits is
`Akira Yuzai <yuzai.akira@gmail.com>` with `user.useConfigOnly=true`; see the
[canonical-main workflow](development/git-main-consolidation.md).

Before consolidation, a verified all-ref Git bundle was stored outside the
checkout. No history rewrite, force-push, API-baseline rewrite, visibility
change, license activation, package publication, tag, or release was performed.
The independent contributor and GitHub merge identities in reachable history
remain attributed; `.mailmap` only presents the verified `Akira` alias under the
canonical owner name.

## Phase 16.5.22 addendum — open-source launch candidate

Phase 16.5.22 is **ENGINEERING COMPLETE / NO-GO FOR PUBLICATION** for the
owner-gated launch candidate. The expected Phase 16.5.21 source
`fe6e5412253d9fb06219873cfa81ab2d58364323` is present on `work`. Read-only
remote verification sees only `origin/main` at
`7afe51633625881155440a2ab5e8a3d08a4b5a54`; `work` has no upstream or visible
remote counterpart and was 42 commits ahead at the initial Phase 16.5.22 sync
snapshot (44 commits ahead after the two local Phase 16.5.22 documentation
commits). At Phase 16.5.23 start, the current documentation-only closure is
46 commits ahead. No push, merge, force-push, or visibility change was
attempted.

The primary [Phase 16.5.23 blocker-resolution report](reports/phase-16-5-23-no-go-blocker-resolution.md)
records the 46-commit range review, unreachable-object disclosure gate,
owner/legal blocker identities, API and license decision surfaces, fresh
verification, and the post-commit `release:readiness` result. The two Phase
16.5.23 report commits are documentation-only; the final local tip remains
unsynchronized with `origin/main`.

The primary [Phase 16.5.22 launch-candidate report](reports/phase-16-5-22-open-source-launch-candidate.md)
contains the safe synchronization procedure, final Apache-v-MIT decision gate,
copyright/contributor checklist, targeted security go/no-go, API Option A/B,
candidate rehearsal, exact verification matrix, and Gates A–K. The intended
single public repository includes all project-owned Core, React, Studio/Next,
Widget, Research, tests, scripts, examples, and docs, while initial npm scope
remains Core + React only.

No root license, package metadata, publication, tag, release, or visibility
action is authorized. The local candidate remains provisional and must be
rebuilt after any approved license/NOTICE change.

## Phase 16.5.21 addendum — unified open-source monorepo readiness

Phase 16.5.21 is **ENGINEERING COMPLETE** for the repository-side public-source
preparation package. The reviewed checkout began at
`56d10e80acfbc2c1756beccc60a6e735d06d702c` on `work`; the protected API
baseline remains `4af4cc5e6d00bce7cde8a1666a95672947d5aa47`. The owner’s new
one-canonical-repository open-source policy supersedes the Phase 16.5.20 custom
Source-Available direction. That former proposal is now **SUPERSEDED,
INACTIVE, AND NOT ADOPTED**; its history is preserved and no restrictions from
it are active.

Apache-2.0 is recommended for project-authored work, with MIT documented as an
alternative. Neither is adopted. No root `LICENSE`/`NOTICE`, package `license`
metadata, npm publication, tag, release, visibility change, or API-baseline
rewrite was made. The initial npm scope remains `openkline` and
`@openkline/react`; Studio/Next, Widget, and Research Execution are classified
as public experimental/internal source without alpha npm packages.

The required [readiness report](reports/phase-16-5-21-open-source-monorepo-readiness.md)
records the full-tree/history security and provenance audit, 70-entry
third-party inventory, architecture classification, API/package evidence,
GitHub security recommendations, exact visibility-transition plan, and owner/
legal gates. No credential was confirmed by the current-tree or reachable-
history pattern scan; GitHub Secret Scanning and owner-controlled history review
remain required before visibility. `SOURCE DISCLOSURE BLOCKED` is not triggered
by a confirmed secret, but publication is still unauthorized.

Fresh repository-side checks pass for typecheck, 462 Node tests, API inventory
and additive diagnostics, Studio separation, package audit/portability/smoke,
distribution, license-inventory validation, root/Next dependency audits, and
the applicable release-readiness gates. Strict `npm run api:check` remains an
expected owner gate for additive `Chart.setDrawingZIndex`; external CI,
physical-device, formal accessibility, approved visual baselines, legal
license/notices, branch synchronization, and release authorization remain
open. Historical Phase 16.5.19 browser evidence is reused only as historical
evidence because source behavior is unchanged; it is not a fresh Phase 16.5.21
browser run.

See the [license decision](legal/phase-16-5-21-open-source-license-decision.md),
[public surface](architecture/public-monorepo-surface.md),
[security/provenance audit](audits/phase-16-5-21-publication-security-and-provenance-audit.md),
and [transition plan](release/phase-16-5-21-public-repository-transition-plan.md).

## Phase 16.5.20 addendum — Source-Available governance, API dossier, and alpha preparation

Phase 16.5.20 is **ENGINEERING COMPLETE** for the governance and evidence
package. The owner selected a custom Source-Available direction, but that is
**OWNER POLICY SELECTED**, not an effective license grant or publication
authorization. The reviewed source is `4bbff1c2fc5044b07024541d1dd41cf682b5f4e6`;
the protected API baseline `4af4cc5e6d00bce7cde8a1666a95672947d5aa47` remains
unchanged.

The principal [owner decision dossier](legal/phase-16-5-20-source-available-owner-decision-dossier.md)
consolidates the policy summary, 29-item ambiguity audit, non-binding commercial
framework, provenance/chain-of-title gaps, API Option A/B decision, proposed
`0.1.0-alpha.1` distribution model, 14 required owner decisions, and Phase
16.5.21 prerequisites. The [proposed NOTICE manifest](legal/phase-16-5-20-proposed-notice-manifest.md)
is review evidence only and is **not** an effective `NOTICE`.

The current inventory has 70 rows (14 root-dev, 54 private Next/example, two
local workspace); Core and React archives contain no runtime or bundled
dependencies. No `LICENSE`, `NOTICE`, package `license` metadata, or source-
availability promise was activated. Core/React scope remains the smallest
honest preview proposal, while private Studio/Next, Widget, and Research
Execution remain excluded.

`Chart.setDrawingZIndex(id, zIndex)` remains **OWNER APPROVAL REQUIRED**; no
baseline rewrite was made. Physical devices, manual AT/WCAG, and stable external
React/Studio WebKit confirmation remain **EXTERNAL VERIFICATION REQUIRED**.
Effective legal wording, ownership, notices, patent/trademark, and commercial
exceptions remain **LEGAL REVIEW REQUIRED**. npm publication, tags, release,
visibility changes, and license activation remain **RELEASE BLOCKED**.

See the [Phase 16.5.20 governance report](reports/phase-16-5-20-license-and-release-governance.md)
for the exact verification table and readiness snapshot.

## Phase 16.5.19 addendum — external acceptance, CI portability, and release decision preparation

Phase 16.5.19 is **ENGINEERING COMPLETE** for the reproducible repository-side
portability work, while the overall release remains **BLOCKED**. The source
started at `7624d4f28f1d360e997eee3e5daa04f3ceca41af` and the engineering fix
was committed as `3c8d904f1014486e22999400243beb8368df6a98`. Playwright configs
and benchmark/stress launchers now select an existing explicit local Chromium,
an existing host `/usr/bin/chromium`, or Playwright-managed Chromium without a
hard-coded path. The explicit system diagnostic remains intentionally separate.
The focused selector test passes 3/3.

Fresh checks include Node **462/462**, typecheck, package/distribution/stress
gates, pinned managed Chromium **56/4** standalone and **78/78** React, a clean
pinned Firefox/WebKit/Mobile Chrome/Mobile Safari matrix of **200 passed and 40
conditional skips**, and online installed-package consumers across Vanilla ESM,
TypeScript, React SSR, Next App Router, and browser chart. The broad React/Studio
compatibility run had variable WebKit timing failures (targeted repeats passed),
so that lane remains **EXTERNAL TEST REQUIRED** rather than being silently
promoted to PASS. The pinned consumer smoke's offline preview-candidate mode is
cache-blocked; the network-enabled installed-package run passed.

Physical-device and assistive-technology kits are in
[`docs/release/phase-16-5-19-physical-device-acceptance-kit.md`](release/phase-16-5-19-physical-device-acceptance-kit.md)
and [`docs/release/phase-16-5-19-assistive-technology-acceptance-kit.md`](release/phase-16-5-19-assistive-technology-acceptance-kit.md);
their rows remain **NOT TESTED**. Visual candidates remain unapproved and the
library policy `STUDIO_VISUAL_NOT_REQUIRED_FOR_LIBRARY_PREVIEW` is preserved.
The API baseline `4af4cc5e6d00bce7cde8a1666a95672947d5aa47` is unchanged;
`Chart.setDrawingZIndex` remains **OWNER APPROVAL REQUIRED**. The 70-entry
license inventory is valid, but effective license/NOTICE activation remains
**LEGAL REVIEW REQUIRED**. No package, tag, release, merge, visibility change,
baseline rewrite, or license activation was performed.

See the complete [Phase 16.5.19 report](reports/phase-16-5-19-external-acceptance-release-gates.md),
[portability evidence](evidence/phase-16-5-19-ci-browser-portability.md), and
[gate matrix](release/phase-16-5-19-developer-preview-gate-matrix.md) for
commands, provenance, external procedures, and owner actions. The fresh local
readiness snapshot is
`artifacts/release-readiness/2026-11-17T17-35-11-522Z/summary.json` and is
`NOT READY` by design; it records the remaining owner, legal, external, and
branch-policy blockers without publishing anything. Its 70-entry
license-inventory gate passes.

## Phase 16.5.18 addendum — Studio Mobile Safari closure and release-gate reconciliation

Phase 16.5.18 is **ENGINEERING COMPLETE**. The official serial
`studio-mobile-safari` run in
`mcr.microsoft.com/playwright:v1.64.1-jammy` passed **76 expected, 0 skipped,
0 unexpected, and 0 flaky** on managed WebKit 27.2. The authoritative evidence
is [`docs/reports/phase-16-5-18-studio-mobile-safari-closure.md`](reports/phase-16-5-18-studio-mobile-safari-closure.md)
and `artifacts/studio-browser-verification/2026-11-10T07-26-51-917Z/summary.json`.
The prior five failures were reproduced from the Phase 16.5.17 artifact,
classified, fixed, and covered by touch/focus/lifecycle regressions; the old
68-expected inventory is reconciled as 76 current specs (five unexpected plus
three serial-cascade records in the old report).

The same managed Studio workflow passed **228/228** across Chromium, Firefox,
and Mobile Chrome. The standalone managed matrix passed **256 expected, 44
conditional skips, 0 unexpected, and 0 flaky**. The Core/React inventory is
unchanged at **1,055 exports** (Core 1,048; React 7), the 101 private Studio
helpers remain isolated, and the protected API baseline remains unchanged.
`Chart.setDrawingZIndex` is still **OWNER APPROVAL REQUIRED**.

The code and installed-package consumers are **TECHNICALLY READY**, and the
Developer Preview is **CONDITIONALLY READY**. Publication remains **BLOCKED**:
`work` has no approved upstream synchronization, the legacy browser scripts
require unavailable `/usr/bin/chromium` in the pinned image, offline cache
metadata is incomplete, and physical-device, formal accessibility, visual,
legal/notices, API, and release-authorization gates remain open. No package,
tag, release, merge, visibility change, or license activation was performed.

The prepared physical-device and accessibility checklists are in the Phase
16.5.18 report. They must be executed on physical iPhone/iPad and Android
devices and with VoiceOver, TalkBack, NVDA, keyboard-only, chart alternatives,
reduced-motion, contrast, and WCAG review before a public release decision.

**Milestone:** Phase 16.5.17 Package surface hardening and Developer Preview rehearsal
**Review date:** 2026-11-10
**Starting source revision:** `5bd78565b981665230de61a53ded5789f0311c07`
**Engineering hardening commit:** `76b5769c5d10bb2784988179aad88ba7ced94448`
**Package verification report:** `docs/reports/phase-16-5-17-package-distribution-verification.md`
**License audit:** `docs/release/developer-preview-license-audit.md`
**Protected API baseline:** `4af4cc5e6d00bce7cde8a1666a95672947d5aa47`
**Working branch:** `work`  
**Release classification:** Developer Preview engineering handoff; package artifacts and local consumers are technically ready, while owner, legal, Studio compatibility, and publication gates remain open.

## Phase 16.5.17 outcome

This increment hardens the package boundary and rehearses real consumer
installations from the engineering source revision
`76b5769c5d10bb2784988179aad88ba7ced94448`. The protected inventory remains
**1,055 exports** (**319 runtime, 736 type**): Core `openkline` has 1,048
exports (317 runtime, 731 type), and `@openkline/react` retains its seven
baseline exports. The 101 accidental Studio helper exports identified in the
previous review (64 runtime, 37 type) now live behind the private Studio entry;
the root keeps only the 27 historical Studio compatibility names required by
the protected baseline. Root declarations and the Core tarball contain no
private Studio helper, Widget, Research Execution, or Studio-entry path.

Core packaging passed with 522 files, 617,989 bytes packed, 3,638,682 bytes
unpacked, and shasum
`fd25e5f0bbdd28aaed9102c100c55316d6be42d5`. The React archive passed with five
files, 6,521 bytes packed, and 29,359 bytes unpacked. Both packages have ESM
and declaration export maps, `sideEffects: false`, and no runtime dependencies;
React keeps peers `openkline: ^0.1.0` and `react: >=18`. The four baseline
Studio compatibility modules remain packable by design; private Studio
implementation remains excluded.

Node, typecheck, unit/integration, package, distribution, stress, system
Chromium, React Chromium, and five installed consumer rehearsals passed. The
official pinned WebKit/Mobile Safari standalone lane passed 97 expected tests
with 21 conditional skips and no unexpected results. The separate official
private Studio Mobile Safari lane is **BLOCKED** at 68 expected, 3 skipped, and
5 unexpected tests. `Chart.setDrawingZIndex` has direct Node and browser
coverage for ordering, errors, locking, history, workspace, replay, events,
rendering, and disposal, but its additive public adoption remains
**OWNER APPROVAL REQUIRED**; the protected baseline was not rewritten.

The current license inventory has 70 entries and validates successfully, but no
license or NOTICE was activated. The complete evidence matrix is in
[`docs/reports/phase-16-5-17-package-distribution-verification.md`](reports/phase-16-5-17-package-distribution-verification.md),
and the legal inventory and decisions are in
[`docs/release/developer-preview-license-audit.md`](release/developer-preview-license-audit.md).
The package rehearsal is **TECHNICALLY READY** for engineering review and
**CONDITIONALLY READY** as a Developer Preview candidate. Publication remains
**BLOCKED** by the private Studio lane, effective license/notices, branch and
release synchronization, physical devices, formal accessibility, and visual
approval; API, licensing, version/channel, and publication decisions are
**OWNER APPROVAL REQUIRED**. No package, tag, release, merge, or visibility
change was made.

## Phase 16.5.16 outcome

This increment produces an owner-review dossier for the public contract at
`b8b0981728a5a0da39e23c96e0a1ce4d25197a68`. The current inventory contains
**1,156 exports** (**383 runtime, 773 type**), compared with **1,055** in the
protected baseline. The additive delta is **101 root exports** (**64 runtime,
37 type**), all from `./studio/index.js`; the React package has no additive
entry in this delta. Every one of those Studio exports is classified
`INTERNAL_ONLY`, with a recommended root-boundary `REMOVE_OR_REDESIGN` action.
`Chart.setDrawingZIndex` is reviewed separately and remains `DEFERRED` pending
direct Chart tests, documentation, and owner acceptance of its event, lock,
replay, and lifecycle behavior.

`npm run build` and `npm run api:inventory` pass. Inventory generation reports
`baselineWritten: false`. `npm run api:diagnostics` returns
`PASS_ADDITIVE_REVIEW_REQUIRED` with no removed exports and a structural
additive Chart method. `npm run api:check` remains an intentional owner-gate
failure because the strict Chart hash changed and 101 additive exports require
review. The protected baseline was not modified.

The proposed Developer Preview is a conditional, allowlisted Core plus React
scope. Studio, Widget, and Research Execution remain private or excluded;
KlineScript and advanced analytics require explicit experimental labeling and
host trust boundaries. The current ESM export maps, declarations, source maps,
tree-shaking metadata, lifecycle behavior, React peer range, and package
metadata are recorded in the dossier. Effective license/NOTICE adoption,
physical-device and manual accessibility review, GitHub Actions verification,
owner API approval, and publication authorization remain open. No package,
tag, release, merge, or visibility change is authorized by this phase.

## Phase 16.5.15 outcome

This increment closes the previously reported managed Mobile Safari Studio
compatibility lane. The official Playwright image
`mcr.microsoft.com/playwright:v1.64.1-jammy`, serial
`studio-mobile-safari` project completed **76 passed, 0 failed, 0 skipped, and
0 not run**. The nine failures from the prior 58-pass run and the nine records
that were not reached are accounted for in
`docs/reports/phase-16.5.15-verification.md`; a fresh pre-fix run also exposed
four intermittent variants, all resolved by the same interaction and lifecycle
corrections. This is managed emulation evidence and does not claim physical iOS
or manual assistive-technology acceptance.

The browser compatibility configuration now uses `/usr/bin/chromium` only when
that executable exists, otherwise allowing the official image's managed
Chromium to launch. With that correction, the official image completed the
React/Studio Firefox and Mobile Chrome projects at **152 passed, 0 failed, 0
skipped**. System Chromium completed the React/Studio suite at **78/78**.

The protected API baseline file is present in the checkout. Its historical
source commit was initially absent from the local object database and was
recovered without rewriting the baseline by fetching the exact approved SHA
`4af4cc5e6d00bce7cde8a1666a95672947d5aa47` from the configured remote. The
diagnostic result is `PASS_ADDITIVE_REVIEW_REQUIRED`; strict `api:check` remains
open because the current revision adds `Chart.setDrawingZIndex` and 101 root
exports that require owner review. No public API difference was silently
approved.

## Purpose and product boundary

OpenKline is a framework-independent TypeScript financial chart engine. A host
application supplies market data and owns credentials, persistence, account
state, and execution. The repository does not provide brokerage execution,
market data, telemetry, hosted services, or a drop-in compatible scripting
runtime for any external chart application.

The supported engineering surfaces are:

- the framework-independent Core chart, datafeed, indicator, drawing, replay,
  order-flow, corporate-action, backtesting, and workspace contracts;
- the optional `@openkline/react` adapter and the private Next.js Studio example;
- the internal, unexported research execution and scenario tools;
- the internal Widget integration used by the example application.

The private Studio and research surfaces are not distribution authorization.
The proposed source-available license remains inactive until the owner and
qualified counsel complete review. No package publication, tag, GitHub release,
or visibility change is part of this handoff.

## Architecture map

| Area | Location | Boundary and current state |
| --- | --- | --- |
| Public root API | `src/index.ts`, `src/chart.ts`, `src/workspace.ts` | Framework-independent typed API; additive changes require baseline owner review. |
| Chart model and rendering | `src/core/`, `src/chart.ts`, `src/rendering/` | Canvas2D chart lifecycle, viewport, series, panes, crosshair, scale, RTL, and cleanup. |
| Data and analysis | `src/datafeed/`, `src/indicators/`, `src/analysis/` | Deterministic fixtures and provider-neutral contracts; hosts supply real feeds. |
| Drawings and workspaces | `src/drawings/`, `src/workspace.ts`, `packages/react/` | Serialization, restore validation, panel-local ownership, styles, and React lifecycle. |
| Replay and order flow | `src/replay/`, `src/order-flow/`, `src/corporate-actions/` | Causal replay, trades, Level-2, CVD/footprint, and corporate-action boundaries. |
| Backtesting and research | `src/backtesting/`, `src/research/` | Deterministic bounded backtests; research execution remains internal and unexported. |
| KlineScript | `src/klinescript/` | Restricted synchronous compiler/runtime and Worker integration; not an OS sandbox. |
| React/Studio consumer | `examples/nextjs-app-router/app/`, `tests/react-browser/` | Private deterministic local fixture; no credentials or remote data service. |
| Package and release tooling | `scripts/`, `docs/audits/`, `package.json` | Local verification only; no publish or GitHub Actions workflow is authorized. |

## Current implementation status

| Capability | Status | Evidence and limit |
| --- | --- | --- |
| Core chart lifecycle, series, viewport, scales, RTL, and cleanup | Implemented and locally verified | Node, typecheck, standalone Chromium, package smoke, and stress gates pass. |
| Datafeeds, indicators, panes, drawings, replay, order flow, corporate actions, and backtesting | Implemented and locally verified | Covered by the Node suite and focused browser/Studio workflows. External provider behavior is outside this repository. |
| React adapter and Next.js production consumer | Implemented and locally verified | React browser suite passed 78/78 in system Chromium; production build is exercised by the suite. |
| Private Studio workflows | Implemented; automated Mobile Safari lane closed | Core workflows pass in system Chromium; official managed React/Studio Mobile Safari is 76/76 in the serial compatibility run. Physical devices, manual AT, and visual approval remain open. |
| Widget integration | Internal and covered | No public export or distribution claim. |
| Research execution/scenario comparison | Internal and covered | No root export, Studio integration, broker/live execution, or public release authorization. |
| Public API compatibility | Additive owner review required | Tracked baseline `docs/audits/public-api-baseline.json` is present. The exact historical commit `4af4cc5e6d00bce7cde8a1666a95672947d5aa47` was fetched from the configured remote; diagnostics pass with `PASS_ADDITIVE_REVIEW_REQUIRED`, while strict checking remains open for `Chart.setDrawingZIndex` and 101 additive root exports. |
| Distribution/legal boundary | Open | No effective `LICENSE`/`NOTICE` adoption; package publication remains unauthorized. |
| Physical devices, manual assistive technology, and visual approval | Not tested | A narrow viewport and automated accessibility checks do not replace device or manual review. |

## Verification matrix

The following commands were run against the starting revision and the bounded
stabilization changes in this handoff:

| Command or lane | Result | Notes |
| --- | --- | --- |
| `npm ci --cache /workspace/.npm-cache --no-audit --no-fund` | PASS | Uses the workspace cache because the default home cache is unavailable in this executor. |
| `npm run typecheck` | PASS | Strict TypeScript compilation. |
| `npm test` | PASS | 459 tests passed, 0 failed, 0 skipped, 0 todo; includes the API-baseline regression tests. |
| `npm run studio:check` | PASS | 158 core files and 20 Studio files audited; private Studio remains separated from Core. |
| `npm run package:smoke` | PASS | Installed ESM consumer smoke test. |
| `npm run distribution:check` | PASS | 634 files; package size about 780 KiB and unpacked size about 4.53 MiB in the recorded run. Generated audit output is restored before commit. |
| `npm run stress:ci` | PASS | 4,000 Node events, 311 rejected inputs, 40 rounds per replay/backtest/paper path; browser orphan/worker/canvas counts are zero. Node median latency 0.2304 ms, p95 14.4574 ms, max 76.2331 ms. |
| `npm run test:browser` | PASS | System Chromium diagnostic: 54 passed, 4 skipped. This is not managed-browser certification. |
| `npm run test:react:browser` | PASS | System Chromium React/Studio suite: 78/78. |
| Official Playwright standalone portable (Firefox/WebKit/Mobile Chrome/Mobile Safari) | PASS | Pinned image `mcr.microsoft.com/playwright:v1.64.1-jammy`, four selected projects: 192 passed, 40 expected conditional skips, 0 failed. |
| Official managed React/Studio Mobile Safari | PASS | `mcr.microsoft.com/playwright:v1.64.1-jammy`, `studio-mobile-safari`, workers=1: 76 passed, 0 failed, 0 skipped, 0 not run. |
| Official managed React/Studio Firefox + Mobile Chrome | PASS | Same pinned image and serial React/compat config: 152 passed, 0 failed, 0 skipped after the conditional Chromium executable-path fix. |
| `npm run api:check` | FAIL / owner gate | The tracked baseline and historical source commit are available. Strict compatibility fails only because the current revision adds `Chart.setDrawingZIndex` and 101 root exports; no removals or changed declarations were reported. |
| `npm run api:diagnostics` | PASS_ADDITIVE_REVIEW_REQUIRED | Baseline `4af4cc5e6d00bce7cde8a1666a95672947d5aa47` was recovered with an exact remote fetch. Diagnostics exit 0 and require owner review; the baseline was not rewritten. |
| `npm run api:inventory` | PASS | Current inventory is generated from `b8b0981728a5a0da39e23c96e0a1ce4d25197a68` with 383 runtime and 773 type exports; `baselineWritten: false`. |
| `npm run browser:verify` on the host | BLOCKED | Playwright-managed browser executables are absent. Direct execution in the pinned official image supplied the standalone evidence above. |
| `npm run release:readiness` | BLOCKED by repository state | The current branch is `work` without an upstream; the policy also requires clean synchronized `main`/`origin/main`. This is an external release-state gate, not a product pass. |

The official Docker image was available for direct mounted-checkout execution.
Building the repository Dockerfile stalled at its in-container `npm ci` network
step in this executor; that does not invalidate the direct pinned-image runs.
Use `playwright.portable.config.ts` for the standalone widget lane. The React
compatibility config now selects the host Chromium only when it exists and
otherwise uses the Playwright-managed browser supplied by the image.

## Stabilization changes in this increment

1. API compatibility diagnostics now check whether the protected Git baseline
   and each historical source file exist. A missing baseline produces a
   structured `BLOCKED_BASELINE_UNAVAILABLE` report and exit code 2. The helper
   and its missing/current-commit cases have focused Node tests and are included
   in `npm test`.
2. The standalone RTL browser regression uses the public logical zoom path for
   Mobile WebKit, where Playwright cannot issue `mouse.wheel`. Desktop projects
   continue to exercise the native wheel gesture.
3. React/Studio compatibility tests use a bubbling canvas `WheelEvent` for the
   same Mobile WebKit limitation and use mouse pointer input for managed Mobile
   Safari drawing coordinates, where the emulated touchscreen tap did not
consistently complete the chart gesture. Phase 16.5.15 additionally uses a
touchscreen tap for controls that need mobile input, waits for the chart's RAF
layout publication before measuring a drawing point, re-measures after the
crosshair can trigger a reflow, and scopes inactive-panel assertions to the
active-panel mobile contract. The explorer, replay, dialog, and editor checks
now wait on their observable lifecycle state instead of using arbitrary delays.
These are harness corrections; the product chart input contract remains
unchanged.

The nine historical Mobile Safari failures and nine previously unrun records
are now covered by the 76/76 run. The full classification, reproduction counts,
and diagnostic evidence are in `docs/reports/phase-16.5.15-verification.md`.

## Security and trust boundaries

- KlineScript compilation and execution do not use `eval` or `new Function`.
- The synchronous runtime has parser, operation, output, lookback, and
  cancellation limits, but it is not an OS-level sandbox. Hosts that accept
  untrusted user scripts need a Worker/process termination boundary.
- Worker-backed script execution, workspace import validation, drawing restore,
  research artifact reconstruction, and plugin contracts preserve explicit
  trust and quarantine boundaries. Imported derived results are recomputed.
- The project does not add credentials, network data sources, telemetry, or
  persistence outside the consuming application.

## Performance and memory interpretation

The CI stress profile is deterministic and useful for regression detection. It
is not a universal FPS or latency guarantee. The browser stress run reported
zero orphaned workers/canvases, and the Node profile recorded the latency values
above. Physical device memory, long-lived tab soak, screen-reader behavior, and
visual baselines remain unverified.

## Decisions still requiring an owner

- Restore the exact protected API baseline or approve a reviewed baseline
  adoption only after the Phase 16.5.16 dossier's exact inventory is accepted.
  All 101 additive Studio root exports are currently `INTERNAL_ONLY`; the
  `Chart.setDrawingZIndex` method is `DEFERRED` pending direct Chart evidence.
- Approve an exact framework-independent Core allowlist and the seven existing
  React adapter exports for a conditional Developer Preview; resolve the
  React prerelease peer range, lifecycle/SSR contract, and package metadata.
- Keep Widget and Research Execution excluded, and decide whether KlineScript
  and advanced analytics receive an explicitly experimental preview label.
- Obtain qualified legal/counsel clearance, adopt an effective license and
  notices, and complete the third-party attribution review.
- Approve the supported browser/device matrix, accessibility and visual review,
  and any Mobile Safari exceptions.
- Explicitly authorize package publication, tags, GitHub release, and registry
  operations after all gates pass.

## Next milestone

The next bounded increment should obtain owner disposition for the additive API
inventory, complete physical iOS/Android and manual VoiceOver/TalkBack/NVDA
review, and resolve the legal, notices, visual-approval, and release-state
gates. Keep the private Studio and internal research boundaries unchanged; do
not rewrite the recovered baseline or publish artifacts from this branch.

## Instructions for the next agent

Use `npm ci --cache /workspace/.npm-cache --no-audit --no-fund`, preserve the
protected baseline and proposed-license boundary, and do not publish, tag, or
change repository visibility. Run production React tests serially when
diagnosing mobile state races; avoid concurrent Next builds because generated
`.next*` files can change `next-env.d.ts` and `tsconfig.json`. Restore tracked
generated files before committing. Run the portable Playwright config inside
the pinned official image, and keep system-Chromium results labelled as local
diagnostics.

The pinned consumer smoke also passes after the private Next.js example was
patched to `16.4.6`; its audit is now zero vulnerabilities. The dependency fix
is committed separately as `0ec0329` and does not alter the Core/React public
surface.
