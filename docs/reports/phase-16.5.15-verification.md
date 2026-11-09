# Phase 16.5.15 Verification — Mobile Safari Closure and API Baseline Recovery

**Date:** 2026-11-09
**Branch:** `work`
**Starting implementation revision:** `1b7f1f4190e8c0b6574a1230f483f81e9ce804a4`
**Compatibility-fix commit:** `505847435f0f623ce9bcbe720ad80c7e88b71d4e`
**Official browser image:** `mcr.microsoft.com/playwright:v1.64.1-jammy`
**Managed browser revisions:** Chromium `1248`, Firefox `1555`, WebKit `2370`; local diagnostic Chromium `156.0.8078.79`
**Scope:** compatibility harness fixes, regression verification, protected API
baseline recovery, and documentation. No package publication, tag, merge,
license activation, or release operation was performed.

## Mobile Safari failure ledger

The previous handoff reported a single-worker managed React/Studio Mobile Safari
run with 58 passed, 9 failed, and 9 not run. The nine failure identities below
are preserved exactly by file and line. Each now passes in the final
`studio-mobile-safari` run.

| Previous identity | Classification | Root cause | Phase 16.5.15 correction | Final result |
|---|---|---|---|---|
| `tests/react-browser/axe-accessibility.spec.ts:55` — Object Tree lock/unlock axe cycle | Harness/input | Managed Mobile Safari completed the locator mouse sequence without the React control transition. | `tapStudioControl` scrolls the control into view and sends a trusted touchscreen tap for managed Mobile Safari. | PASS |
| `tests/react-browser/contrast-audit.spec.ts:67` — KlineScript line-number contrast | Harness/input | The KlineScript trigger did not mount the editor after the emulated mouse sequence. | The trigger uses the mobile tap helper and assertions wait for the editor lifecycle state. | PASS |
| `tests/react-browser/multi-chart-studio.spec.ts:1960` — advanced Drawing Properties | Harness/geometry | Canvas selection was measured before a responsive/crosshair reflow, so the pointer landed outside the intended drawing. | Drawing placement waits for RAF-published geometry, clamps to the visible primary pane, moves/re-measures after crosshair reflow, then clicks. | PASS |
| `tests/react-browser/multi-chart-studio.spec.ts:121` — synchronized crosshair/range settings | Harness/input | The checkbox mouse sequence did not complete the React state transition. | The checkbox uses the mobile tap helper and waits for the observable sync state. | PASS |
| `tests/react-browser/multi-chart-studio.spec.ts:1289` — Drawing Toolbar chart-2 visibility | Test contract | The assertion required an inactive chart to remain visible although Mobile Studio exposes only the active panel. | The test asserts the active-panel contract, then selects chart 2 before checking its controls. | PASS |
| `tests/react-browser/state-matrix-negative.spec.ts:37` — dialog cancel/focus | Harness/input | Rename dialog activation was lost during the emulated mouse sequence. | Dialog trigger and Cancel use the mobile tap helper; focus is checked after the dialog lifecycle settles. | PASS |
| `tests/react-browser/studio.spec.ts:175` — deterministic replay | Harness/lifecycle | Replay controls were queried before the mobile click had produced the ready state. | Replay activation uses the mobile tap helper and polls the replay-ready/cutoff state. | PASS |
| `tests/react-browser/studio.spec.ts:269` — KlineScript editor/Worker | Harness/input/lifecycle | The editor trigger did not complete its React transition before the editor assertion. | Mobile tap plus observable editor/Worker lifecycle assertions replace the unsupported click assumption. | PASS |
| `tests/react-browser/wcag-focus-resize-spacing.spec.ts:160` — dense spacing drawing point | Harness/geometry | A drawing point was outside the visible canvas after narrow-viewport scrolling/reflow. | The point helper validates hit testing, clamps to the visible pane, waits for layout, and re-measures before input. | PASS |

The pre-fix reproduction also produced four intermittent variants at
`axe-accessibility.spec.ts:26`, `contrast-audit.spec.ts:87`,
`multi-chart-studio.spec.ts:227`, and `multi-chart-studio.spec.ts:500` (dialog
state, lock state, comparison readiness, and management rename). They were
resolved by the same tap/lifecycle corrections. The final official run is
therefore the authoritative result: **76 passed, 0 failed, 0 skipped, 0 not
run**.

The prior artifact reported the nine unscheduled records only as a count; it did
not emit test IDs or names for those records. They are classified as
`UNRUN-01` through `UNRUN-09` (identity unavailable in the preserved artifact),
and are accounted for by the final 76-test list: every test in the
`studio-mobile-safari` project was scheduled and completed. No test was added
to a skip list and no failure was suppressed.

## Harness corrections

1. `tapStudioControl` uses the project-supported touchscreen path for managed
   Mobile Safari controls while retaining locator clicks for desktop and
   Chromium. This avoids a WebKit emulation sequence that can finish without a
   React click transition.
2. `placeVisibleChartPoint` waits for chart layout publication across RAFs,
   verifies the canvas is the hit-test target, clamps coordinates to the visible
   primary price pane, and re-measures after the first pointer move can reveal a
   crosshair label and trigger reflow. Canvas drawing uses a trusted mouse
   sequence because the emulated touch canvas gesture did not complete
   consistently in managed WebKit; this is a test-input correction and leaves
   the product chart contract unchanged.
3. Mobile assertions now distinguish the visible active panel from mounted
   inactive chart state. Explorer, replay, dialog, editor, comparison, and
   workspace checks wait on their observable state rather than arbitrary
   sleeps.
4. `playwright.react.compat.config.ts` selects `/usr/bin/chromium` only when it
   exists (or when `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` is set), allowing the
   official image's managed Chromium to run Mobile Chrome and desktop Chromium.

## Verification results

| Command / lane | Result |
|---|---|
| `npm run typecheck` | PASS |
| `npm test` | **459 passed, 0 failed, 0 skipped, 0 todo** |
| `npm run studio:check` | PASS — 158 core files and 20 Studio files |
| `npm run package:smoke` | PASS — packed consumer ESM smoke; tarball SHA `ad326d7c9befdcdbfda04c7d5c0c13ab9ed93293` |
| `npm run distribution:check` | PASS — 634 files, package 780,920 bytes, unpacked 4,535,147 bytes, SHA `ad326d7c9befdcdbfda04c7d5c0c13ab9ed93293`, problems `[]` |
| `npm run stress:ci` | PASS — 4,000 Node events, 311 rejected; 40 replay/backtest/paper rounds; median 0.2304 ms, p95 14.4574 ms, max 76.2331 ms; browser orphan/worker/canvas counts 0/0/0 |
| `npm run test:browser` | PASS — system Chromium 54 passed, 4 skipped |
| `npm run test:react:browser` | PASS — system Chromium React/Studio 78 passed |
| Official React/Studio Mobile Safari (`studio-mobile-safari`, workers=1) | **PASS — 76 passed, 0 failed, 0 skipped, 0 not run** |
| Official React/Studio Firefox + Mobile Chrome (`studio-firefox`, `studio-mobile-chrome`, workers=1) | **PASS — 152 passed, 0 failed, 0 skipped** |
| Official standalone portable selected projects (`firefox`, `webkit`, `mobile-chrome`, `mobile-safari`) | PASS — 192 passed, 40 expected conditional skips |
| `npm run api:diagnostics` | PASS with status `PASS_ADDITIVE_REVIEW_REQUIRED`; exit 0 |
| `npm run api:check` | FAIL by design at the owner gate; no removed/changed declarations, but `Chart.setDrawingZIndex` and 101 additive root exports require review |
| `npm run release:readiness` | BLOCKED by repository state (`work` has no upstream and policy requires synchronized clean `main`) |

The official managed React runs used the pinned Playwright 1.64.1 Jammy image
with the repository mounted at `/work`, `PLAYWRIGHT_BROWSERS_PATH=/ms-playwright`,
`CI=true`, and one worker. The standalone portable command selected the four
projects above from `playwright.portable.config.ts`; its 40 skips are the
existing conditional browser tests, not failures. System Chromium results are
labelled local diagnostics and are not substituted for managed browser evidence.

## Protected API baseline recovery

The tracked file `docs/audits/public-api-baseline.json` was already the approved
Phase 16.4.5 baseline. The initial checkout lacked its historical Git object,
which caused the earlier `BLOCKED_BASELINE_UNAVAILABLE` result. Recovery used
the exact source revision from trusted repository history:

```text
git fetch origin 4af4cc5e6d00bce7cde8a1666a95672947d5aa47
```

The fetched commit is `docs(widget): correct phase 16.4.4 final tip SHA after
amend`. The baseline JSON was not regenerated or edited. Diagnostics at
compatibility-fix commit `505847435f0f623ce9bcbe720ad80c7e88b71d4e` compare the
current source with that baseline and report no removed or changed declarations;
the current additive inventory includes `Chart.setDrawingZIndex` and 101 root
exports, so strict `npm run api:check` correctly remains an owner-review gate.
This is an additive review requirement, not a silently approved public API
change.

## CI and remaining gates

`.github/workflows/webkit-compat.yml` was inspected. It uses
`ubuntu-22.04`, `mcr.microsoft.com/playwright:v1.64.1-jammy`, `npm ci`,
`npm run build`, desktop WebKit quality gates, Mobile Safari quality gates, and
artifact upload. No new GitHub Actions run was available from this executor, so
the workflow is configuration evidence only; CI success is not claimed.

Remaining gates are physical iOS/Android verification, manual
VoiceOver/TalkBack/NVDA review, visual approval, owner review of the additive
API inventory, legal/license/notices decisions, and a clean synchronized release
branch. The automated Mobile Safari closure is emulation evidence and does not
claim physical-device or Stable 1.0 readiness.
