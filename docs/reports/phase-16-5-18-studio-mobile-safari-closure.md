# OpenKline — Phase 16.5.18 Studio Mobile Safari Closure & Release Gate Reconciliation

**Review date:** 2026-11-10  
**Branch:** `work`  
**Starting documentation SHA:** `853b9c8ad47fb5fa427423dc59eda8ef4260e9b6`  
**Runtime closure SHA:** `6905f66634f374315f712e4bf954394aaf325ab7`  
**Latest engineering/inventory SHA before this report:** `8f1784b3f9b6ada55d0e19c4b82546e8c5615a84`  
**Final readiness artifact:** `artifacts/release-readiness/2026-11-10T08-07-21-810Z/summary.json` (run on `a379132e5fd7d579022e8a265c2d79e5cdf88eff`)
**Protected API baseline:** `4af4cc5e6d00bce7cde8a1666a95672947d5aa47`  
**Official browser image:** `mcr.microsoft.com/playwright:v1.64.1-jammy`  

This focused increment closes the five private Studio Mobile Safari failures
reported by Phase 16.5.17, keeps the Core/React package boundary unchanged, and
reconciles the release-readiness result. It does not add product features,
rewrite the protected baseline, activate a license, publish a package, create a
tag or release, or merge into `main`.

## Outcome

The implementation is **ENGINEERING COMPLETE**. The official serial
`studio-mobile-safari` lane passed **76 expected, 0 skipped, 0 unexpected, and
0 flaky** on the managed WebKit 27.2 binary. The final suite contains 76 specs;
the previous “68 expected” inventory was the old expected count. In the
original serial report, the five unexpected failures and three serial-cascade
skip records account for the 76 records now exercised.

The authoritative final Studio artifact is
`artifacts/studio-browser-verification/2026-11-10T07-26-51-917Z/summary.json`.
It records commit `6905f66634f374315f712e4bf954394aaf325ab7`, Playwright 1.64.1,
the Playwright-managed WebKit executable
`/ms-playwright/webkit-2370/pw_run.sh`, and no page or console errors. This is
managed iPhone 13 emulation evidence, not physical iOS acceptance.

The same official Studio workflow passed **76/76** in each of
`studio-chromium`, `studio-firefox`, and `studio-mobile-chrome` (**228
expected, 0 skipped, 0 unexpected, 0 flaky** in aggregate). The standalone
portable matrix passed **256 expected,
44 conditional skips, 0 unexpected, 0 flaky** across Chromium, Firefox, WebKit,
Mobile Chrome, and Mobile Safari. Its artifact is
`artifacts/browser-verification/2026-11-10T07-35-42-890Z/summary.json` and its
managed browser versions are Chromium 156.0.8078.80, Firefox 157.0, and WebKit
27.2.

## Original failures and root causes

The original evidence is preserved at
`artifacts/studio-browser-verification/2026-11-10T03-09-06-900Z/`, including
`playwright-results.json`, WebKit diagnostics, and the per-test error contexts.
The five failures were:

| # | Exact test identity | Original error evidence | Classification and root cause | Correction and regression coverage |
|---|---|---|---|---|
| 1 | `tests/react-browser/multi-chart-studio.spec.ts:140` — **Studio synchronizes crosshair and visible UTC ranges across different timeframes** | `expect.poll(...data-crosshair-time).not.toBe("")` timed out after 10 s; the second panel stayed `""`. The diagnostic showed `chart-2` was `display:none` with a zero rectangle. | **Timing/lifecycle race plus application event-contract defect.** A React Strict Mode effect probe could dispose the synchronization controller before the second panel registered. A hidden target also had no drawable context, so the time event was dropped. | The Studio client now defers controller cleanup with a generation guard until registration stabilizes. `Chart.setCrosshairAtTime` resolves nearest time before context lookup and emits a UTC override even when the target canvas is hidden. `tests/browser/synchronization.spec.ts` adds a hidden-target regression. |
| 2 | `tests/react-browser/multi-chart-studio.spec.ts:522` — **Studio snaps drawing anchors to visible candle timestamps and preserves raw anchors across scale changes** | `locator.check` for `Snap drawings to visible OHLC` reported: “Clicking the checkbox did not change its state.” | **Browser-compatibility/test-assumption defect.** A direct mouse-style checkbox action was not a reliable state transition for the controlled Mobile WebKit touch tree. | `tapStudioControl` uses a real touch tap for mobile projects, verifies `aria-pressed`/control state, waits for the observable state, and retries with the matching modality. Drawing controls use the same path. The snap workflow remains a functional anchor/scale assertion. |
| 3 | `tests/react-browser/multi-chart-studio.spec.ts:821` — **Studio import validates names, rejects invalid files, and restores multi-panel drawings safely** | The expected imported name `Import Source Desk` was absent; the library contained only `Default workspace` and `Imported Multi Panel`. | **Timing/lifecycle and controlled-input focus defect.** Mobile WebKit filled a detached or unfocused dialog input, so the controlled save retained the default name. | Mobile fill/select helpers now resolve the live control, focus it through touch/keyboard actions, and verify the value before saving. Dialog trigger labels are retained and focus is restored after rerenders. Import invalid-file and multi-panel restore assertions remain unchanged. |
| 4 | `tests/react-browser/multi-chart-studio.spec.ts:994` — **Studio workspace library rename and delete preserve multi-panel content and identity** | `getByLabel('Workspace name')` remained `Default workspace` while the test expected `Library Primary` for 10 s. | **Timing/lifecycle and detached-dialog focus defect.** A rerender detached the trigger/input pair during Mobile WebKit’s touch-to-keyboard transition; the subsequent fill targeted a stale focus context. | `useLayoutEffect` restores focus to the current trigger/input and retries through the transition using the stored label/text. The mobile helper avoids unnecessary re-taps on an already focused controlled input and verifies the saved value. Rename/delete and identity assertions are unchanged. |
| 5 | `tests/react-browser/state-matrix-negative.spec.ts:82` — **Locking a selected drawing updates locked state while selection control remains named** | The 30 s test timeout was reached while waiting for `Select drawing-1`; the original diagnostic showed the drawing toolbar/control had not selected the object. | **Browser-compatibility/test-assumption defect.** Direct mouse drawing setup did not produce the touch selection sequence required by Mobile WebKit, so the lock assertion never reached a selected drawing. | Drawing setup and toolbar actions use touch taps in mobile projects, wait for drawing readiness, and verify selection/lock state. The negative matrix still checks the named selection control and locked-state behavior. |

The pre-fix reproduction on the then-current code failed three workflows (the
crosshair, import, and library cases) and left two drawing cases passing only
intermittently. The official original artifact above is the authoritative
five-unexpected result; no failure was disabled, skipped, weakened, or turned
into an expected failure.

## Implementation and test changes

The application changes are deliberately narrow:

- `examples/nextjs-app-router/app/multi-chart-studio-client.tsx` makes the
  synchronization controller Strict Mode safe and restores dialog focus after
  mobile rerenders, including detached trigger recovery and observable RAF
  retries.
- `src/chart.ts` preserves the hidden-panel lifecycle contract by publishing a
  resolved UTC crosshair time without requiring a visible drawing context.
- `tests/react-browser/studio-test.ts` centralizes touch-aware control taps,
  controlled-input focus, select verification, drawing readiness, and state
  checks. It does not use forced clicks or arbitrary sleeps.
- The affected Studio, accessibility, contrast, replay, state-matrix, and
  focus/resize tests use the helper. `tests/browser/synchronization.spec.ts`
  covers the hidden-target event regression.
- `playwright.studio.compat.config.ts` runs the Next development Studio lane
  serially (`workers: 1`) so webpack/HMR navigation cannot destroy a long
  mobile workflow execution context. It does not change the application’s
  active-panel ownership contract.

The implementation and verification commits, in order, are:

`5439eca`, `568c851`, `4243d2c`, `b1f9b8c`, `81597a6`, `a8a4dd1`, `e0b4b6f`,
`16e00f9`, `28d57e5`, `e79fb8b`, `982f52f`, `d37189a`, `132a1e8`, `e458075`,
`1583604`, `38046b7`, `6905f66`, `5201c21`, `b25bb88`, and `8f1784b`.
Their subjects are retained in `git log`; the first commit contains the runtime
lifecycle/event correction, the following commits harden touch/focus and
cross-browser regression coverage, and the final commits restore typecheck and
inventory/distribution evidence.

## Verification gates

| Gate | Result and evidence |
|---|---|
| `npm ci` | PASS with strict TLS and the managed environment CA mounted; no insecure registry flags. |
| `npm run build` | PASS |
| `npm run typecheck` | PASS |
| `npm test` | PASS — 462 passed, 0 failed |
| `npm run api:inventory` | PASS — 1,055 total exports; baseline not written |
| `npm run api:diagnostics` | PASS with additive review required; no removals |
| `npm run api:check` | Expected owner-gate failure: no removals, but the `Chart` signature hash changed for the additive `setDrawingZIndex` contract. The protected baseline was not changed. |
| `npm run studio:check` | PASS — Core and Studio boundary audit passed; Studio remains private. |
| `npm run package:smoke` | PASS — packed Core installed into an ESM consumer |
| `npm run package:audit` | PASS — Core 522 files; React 5 files; peer/runtime boundaries intact |
| `npm run package:portability` | PASS — zero runtime dependencies; worker artifacts present |
| `npm run distribution:check` | PASS — generated distribution audit committed; Core archive 522 files, 618,399 bytes packed, 3,640,937 bytes unpacked |
| `npm run stress:ci` | PASS — Node and browser stress, including zero orphan/worker/canvas leaks |
| `npm run test:browser` | BLOCKED by the script’s hard-coded `/usr/bin/chromium`, absent from the pinned image. The managed portable matrix is green; this is a harness/environment limitation, not a product failure. |
| `npm run test:react:browser` | BLOCKED for the same `/usr/bin/chromium` launch path in the pinned image. The official managed Studio Chromium/Firefox/Mobile Chrome lane is green. |
| `npm run preview:verify` | PASS after a CA-backed package install from the generated archives; Vanilla ESM, TypeScript, React SSR, Next App Router, and browser-chart consumers all passed. |
| `node scripts/consumer-preview-smoke.mjs` | PASS online with strict TLS and installed packages; the offline-only attempt correctly reported incomplete npm cache metadata. |
| `node scripts/validate-license-inventory.mjs` | PASS — 70 lockfile entries; no license activation or NOTICE change |
| `npm run release:readiness` | NOT READY by design; the reconciliation is recorded below. |

The installed-package preview used candidate version `0.1.0-alpha.1`, not source
aliases. The browser consumer used Playwright-managed Chromium 156 and verified
datafeed, indicators, drawings, plugins, KlineScript, and disposal. The Next
consumer built against the installed package.

## Package and API boundary reconciliation

The public inventory remains **1,055 exports**:

| Package | Runtime | Type | Total |
|---|---:|---:|---:|
| `openkline` Core | 317 | 731 | 1,048 |
| `@openkline/react` | 2 | 5 | 7 |
| **Combined** | **319** | **736** | **1,055** |

The 101 internal Studio helper exports remain isolated behind the private Studio
entry (64 runtime and 37 type exports), while the 27 historical compatibility
names remain because they are in the approved baseline. Generated root
declarations and the Core tarball contain no private Studio helper, Widget, or
Research Execution paths. `npm run api:inventory` reports `baselineWritten:
false`, and a byte comparison of `docs/audits/public-api-baseline.json` with the
starting checkout is unchanged.

`Chart.setDrawingZIndex` has behavioral Node/browser coverage and remains an
additive proposal requiring **OWNER APPROVAL REQUIRED**. `api:diagnostics` is
clean apart from that additive review; strict `api:check` remains a deliberate
owner gate. No API baseline rewrite occurred.

## Release-readiness reconciliation

The final readiness artifact is
`artifacts/release-readiness/2026-11-10T08-07-21-810Z/summary.json` (commit
`a379132e5fd7d579022e8a265c2d79e5cdf88eff`), with status **NOT READY**. It
records a clean checkout and passing typecheck, unit, package, distribution,
audit, Next production build, and managed-browser compatibility gates. Its
blockers are classified rather than hidden:

- **Repository synchronization — BLOCKED:** branch `work` has no approved
  upstream tracking in this checkout and is not a publish/release branch.
- **API compatibility — OWNER APPROVAL REQUIRED:** the additive Chart contract
  and its changed hash require owner acceptance; the baseline stays unchanged.
- **Browser script diagnostics — BLOCKED:** the two legacy npm scripts demand
  `/usr/bin/chromium`; the pinned image policy permits managed binaries only.
  The managed Studio and portable artifacts are green.
- **Offline consumer smoke — BLOCKED by environment cache:** the isolated
  offline cache lacked registry metadata; the CA-backed installed-package run
  passed online.
- **Effective license and third-party notices — OWNER APPROVAL REQUIRED /
  BLOCKED:**
  the 70-entry inventory validates, but no license or NOTICE text was activated
  and legal review is still open.
- **Physical devices — BLOCKED:** no physical iPhone, iPad, or Android run was
  available in this cloud environment.
- **Formal accessibility — BLOCKED:** automated checks exist, but no manual AT
  or WCAG conformance assessment was executed.
- **Visual baselines — BLOCKED:** captures exist, but no owner-approved baseline
  set exists.
- **Release authorization — OWNER APPROVAL REQUIRED:** no version/channel,
  publication, tag, or GitHub release approval was provided.

Therefore the result is **TECHNICALLY READY** for code, package, automated
browser, and installed-consumer review; **CONDITIONALLY READY** as a Developer
Preview candidate; and **BLOCKED** for publication. No package, tag, release,
merge, visibility change, or license activation was performed.

## Manual physical-device acceptance checklist

These are prepared checks, not claims of execution. Each device run must record
OS/browser version, viewport/orientation, commit, video or trace, and pass/fail
notes.

| Device lane | Required checks | Status |
|---|---|---|
| Physical iPhone Safari | Open/close Studio; switch active panels; touch drawing select/place/drag; snap and lock; crosshair across hidden/inactive panel; import/export and library rename/delete; dialog focus/keyboard; replay controls; resize/orientation; pinch zoom; dispose/reopen. | NOT TESTED — BLOCKED |
| Physical iPad Safari | Repeat the iPhone flow at split-screen and portrait/landscape widths; verify multi-panel ownership, scrolling, pointer cancellation, and workspace restoration. | NOT TESTED — BLOCKED |
| Physical Android Chrome | Repeat touch drawing, snapping, locking, crosshair, dialogs, workspace restoration, replay, pinch zoom, resize, and disposal; record keyboard/IME transitions. | NOT TESTED — BLOCKED |

Acceptance requires no lost drawing selection, no stale dialog value, correct
UTC crosshair publication for an inactive panel, stable workspace identity after
restore, and zero page/console errors.

## Accessibility acceptance checklist

This matrix identifies the required review; it is not a formal conformance
claim.

| Area | Required verification | Status |
|---|---|---|
| Keyboard-only | Reach toolbar, chart alternatives, panel navigator, dialogs, editor, replay, import/export, and library actions without a pointer; visible focus and logical order. | NOT TESTED — BLOCKED |
| VoiceOver | iPhone/iPad rotor and announcements for controls, dialogs, selection/lock state, errors, and workspace names. | NOT TESTED — BLOCKED |
| TalkBack | Android focus traversal, state announcements, touch exploration, IME/dialog transitions, and chart alternatives. | NOT TESTED — BLOCKED |
| NVDA | Desktop Chromium/Firefox control names, table/list structure, dialog focus return, and validation errors. | NOT TESTED — BLOCKED |
| Focus management | Opening, closing, rerendering, and restoring watchlist/workspace/dialog focus; no focus loss after touch or resize. | Automated regression PASS; manual AT review OPEN |
| Chart alternatives | Non-canvas text/table/status alternatives expose time, symbol, value, selection, and error state. | NOT TESTED — BLOCKED |
| Reduced motion | `prefers-reduced-motion` removes nonessential transitions while preserving readiness and state. | NOT TESTED — BLOCKED |
| Contrast and target size | Text, focus indicators, disabled/locked states, touch targets, and error messaging meet the adopted WCAG target. | NOT TESTED — BLOCKED |
| WCAG assessment | Independent success-criteria review, evidence, exceptions, and owner sign-off. | NOT TESTED — BLOCKED |

## Final status

- **ENGINEERING COMPLETE:** all five original failures fixed; final managed
  Studio Mobile Safari is 76/76 with zero skips/unexpected/flaky results.
- **TECHNICALLY READY:** Core/React boundaries, package archives, installed
  consumers, Node suite, typecheck, stress, and managed browser evidence pass.
- **CONDITIONALLY READY:** Developer Preview scope remains Core plus React,
  pending owner/API, version/channel, legal, and release decisions.
- **BLOCKED:** publication, physical devices, formal AT/WCAG, visual approval,
  branch/upstream synchronization, and the two system-Chromium npm scripts.
- **OWNER APPROVAL REQUIRED:** `Chart.setDrawingZIndex`, effective license and
  third-party notices, release authorization, and any baseline or public-surface
  change.

