# OpenKline Project Handoff

**Milestone:** Phase 16.5.14 stabilization and release-readiness review  
**Review date:** 2026-11-09  
**Starting source revision:** `7afe51633625881155440a2ab5e8a3d08a4b5a54`  
**Working branch:** `work`  
**Release classification:** Developer Preview engineering handoff; Stable 1.0 and public release gates remain open.

## Purpose and product boundary

OpenKline is a framework-independent TypeScript financial chart engine. A host
application supplies market data and owns credentials, persistence, account
state, and execution. The repository does not provide brokerage execution,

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
| Private Studio workflows | Implemented; acceptance open | Core workflows pass in system Chromium. Official managed Studio Mobile Safari remains 58 passed, 9 failed, and 9 not run in the single-worker compatibility run. |
| Widget integration | Internal and covered | No public export or distribution claim. |
| Research execution/scenario comparison | Internal and covered | No root export, Studio integration, broker/live execution, or public release authorization. |
| Public API compatibility | Blocked for owner review | Protected baseline commit `4af4cc5e6d00bce7cde8a1666a95672947d5aa47` is absent from this checkout. The current strict inventory reports one changed protected `Chart` surface and 101 additive exports. |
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
| `npm run stress:ci` | PASS | 4,000 Node iterations, 311 rejected inputs, 40 rounds per replay/backtest/paper path; browser orphan counts are zero. Node median latency 0.2227 ms, p95 13.9572 ms, max 89.9486 ms. |
| `npm run test:browser` | PASS | System Chromium diagnostic: 54 passed, 4 skipped. This is not managed-browser certification. |
| `npm run test:react:browser` | PASS | System Chromium React/Studio suite: 78/78. |
| Official Playwright WebKit + Mobile Safari | PASS | Pinned image `mcr.microsoft.com/playwright:v1.64.1-jammy`; standalone lane 95 passed, 21 skipped after the Mobile WebKit wheel harness correction. |
| Official Playwright Firefox + Mobile Chrome | PASS | Pinned image with `playwright.portable.config.ts`; standalone lane 97 passed, 19 skipped. |
| Official managed React/Studio Mobile Safari | OPEN | Single-worker run after harness corrections: 58 passed, 9 failed, 9 not run. Remaining failures are documented below and are not promoted to product defects without a causal reproduction. |
| `npm run api:check` | BLOCKED/FAIL | The protected historical baseline is not available locally; do not rewrite the baseline file. |
| `npm run api:diagnostics` | BLOCKED | Now emits `BLOCKED_BASELINE_UNAVAILABLE` with the missing commit and source paths instead of crashing. Exit code is 2 until the owner supplies the exact baseline or approves adoption. |
| `npm run browser:verify` on the host | BLOCKED | Playwright-managed browser executables are absent. Direct execution in the pinned official image supplied the standalone evidence above. |
| `npm run release:readiness` | BLOCKED by repository state | The current branch is `work` without an upstream; the policy also requires clean synchronized `main`/`origin/main`. This is an external release-state gate, not a product pass. |

The official Docker image was available for direct mounted-checkout execution.
Building the repository Dockerfile stalled at its in-container `npm ci` network
step in this executor; that does not invalidate the direct pinned-image runs.
Use `playwright.portable.config.ts` in the official image because the default
root config intentionally points at the host system Chromium executable.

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
   consistently complete the chart gesture. These are harness corrections; the
   product chart input contract remains unchanged.

The remaining managed Studio failures are concentrated in Mobile Safari test
assumptions: some controls do not transition after the emulated click, some
assertions expect inactive panels to remain visible on a mobile-active-panel
layout, and a few long-running/replay/editor workflows time out. They require a
focused compatibility investigation or a trusted physical-device run before
being called product defects or declared fixed.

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
  adoption for the `Chart`, workspace, and calendar-resolver additive surface.
- Obtain qualified legal/counsel clearance, adopt an effective license and
  notices, and decide the exact Core/React distribution scope.
- Approve the supported browser/device matrix, accessibility and visual review,
  and any Mobile Safari exceptions.
- Explicitly authorize package publication, tags, GitHub release, and registry
  operations after all gates pass.

## Next milestone

The next bounded increment should be a Phase 16.5.14 follow-up: rerun the
managed React/Studio matrix with the current source, isolate the nine remaining
Mobile Safari failures (including active-panel visibility, editor/dialog state,
replay, and drawing-selection cases), and obtain owner decisions for the API
baseline and legal/distribution gates. Keep the private Studio and internal
research boundaries unchanged while that work proceeds.

## Instructions for the next agent

Use `npm ci --cache /workspace/.npm-cache --no-audit --no-fund`, preserve the
protected baseline and proposed-license boundary, and do not publish, tag, or
change repository visibility. Run production React tests serially when
diagnosing mobile state races; avoid concurrent Next builds because generated
`.next*` files can change `next-env.d.ts` and `tsconfig.json`. Restore tracked
generated files before committing. Run the portable Playwright config inside
the pinned official image, and keep system-Chromium results labelled as local
diagnostics.
