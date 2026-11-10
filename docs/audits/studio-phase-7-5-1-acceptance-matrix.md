# Studio Phase 7.5.1 — Acceptance Matrix (Phases 16.5.11–16.5.15)

Internal engineering matrix. External AT/physical-device/WCAG and Public Widget API
remain OPEN and are not claimed here.

## Phase 16.5.18 addendum — automated Mobile Safari closure

The Phase 16.5.18 official managed Studio run passed **76 expected, 0 skipped,
0 unexpected, and 0 flaky** in the serial `studio-mobile-safari` project using
`mcr.microsoft.com/playwright:v1.64.1-jammy`, Playwright 1.64.1, and WebKit
27.2. This closes the automated emulation lane for the current 76-spec Studio
inventory. The previous 68-expected report is historical: its five unexpected
records and three serial-cascade records are included in the current inventory.

The managed Studio Chromium, Firefox, and Mobile Chrome projects also passed
**228/228**. The standalone portable managed matrix passed **256 expected, 44
conditional skips, 0 unexpected, and 0 flaky**. Evidence paths are
`artifacts/studio-browser-verification/2026-11-10T07-26-51-917Z/summary.json`,
`artifacts/studio-browser-verification/2026-11-10T07-13-35-928Z/summary.json`,
and `artifacts/browser-verification/2026-11-10T07-35-42-890Z/summary.json`.

The closure fixes cover Strict Mode synchronization disposal, hidden-panel UTC
crosshair publication, touch-aware drawing controls, controlled workspace input
focus, detached dialog trigger recovery, and serial Next/HMR stability. The
five original test identities, errors, diagnostics, and regression files are
recorded in
[`docs/reports/phase-16-5-18-studio-mobile-safari-closure.md`](../reports/phase-16-5-18-studio-mobile-safari-closure.md).

This remains **automated emulation evidence only**. Physical iPhone/iPad and
Android runs, VoiceOver/TalkBack/NVDA, keyboard-only and chart-alternative
review, reduced-motion/contrast checks, formal WCAG assessment, owner-approved
visual baselines, public API approval, legal/notices, and release authorization
remain **OPEN/BLOCKED**. No external acceptance or publication claim is made.

Phase 16.5.15 evidence: the official Playwright image
`mcr.microsoft.com/playwright:v1.64.1-jammy` completed the serial React/Studio
Mobile Safari project at **76 passed, 0 failed, 0 skipped, 0 not run**. The same
image completed the React/Studio Firefox and Mobile Chrome projects at **152
passed, 0 failed, 0 skipped**. These results close the automated emulation lane;
host-native WebKit dependencies and physical-device/manual AT review remain
separate gates.

| Requirement | Implementation | Evidence | Chromium | Firefox | WebKit | Mobile emulation | Status |
|---|---|---|---|---|---|---|---|
| Multi-chart layouts / panel ownership | Studio multi-chart client + mobile navigator | `multi-chart-studio.spec.ts` | PASS | PASS (subset) | PASS (official image) | PASS (managed Mobile Safari 76/76; active-panel contract) | IMPLEMENTED AND VERIFIED (Chromium/Firefox/Mobile Chrome/Mobile Safari emulation) |
| Chart synchronization | Sync prefs + controller | multi-chart + sync tests | PASS | PASS (official serial run) | PASS (official image) | PASS (managed Mobile Safari 76/76) | IMPLEMENTED AND VERIFIED in automated matrix |
| Drawing Toolbar | Professional toolbar | Drawing Toolbar E2E | PASS | PASS (desktop + serial run) | PASS (official image) | PASS (managed Mobile Safari 76/76) | IMPLEMENTED AND VERIFIED in automated matrix |
| Drawing Properties / Object Tree | Fill/text/layer + chart-first mobile | Advanced property + ownership E2E (16.5.15) | PASS | PASS (advanced + ownership) | PASS (official image) | PASS (managed Mobile Safari 76/76) | IMPLEMENTED AND VERIFIED in automated matrix |
| Indicator Explorer | Registry Explorer | Explorer E2E | PASS | PASS | PASS (official image) | PASS (managed Mobile Safari 76/76) | IMPLEMENTED AND VERIFIED in automated matrix |
| KlineScript My Scripts / Worker apply | KlineScript Studio helpers | KlineScript E2E | PASS | PASS (subset) | PASS (official image) | PASS (managed Mobile Safari 76/76) | IMPLEMENTED AND VERIFIED in automated matrix |
| Applied Script Inspector / reapply | Inspector + reapply helper | Inspector E2E | PASS | PASS | PASS (official image) | PASS (managed Mobile Safari 76/76) | IMPLEMENTED AND VERIFIED in automated matrix |
| Imported-script quarantine | `quarantineStudioImportedScripts` | Unit + E2E | PASS | PASS | PASS (official image) | PASS (managed Mobile Safari 76/76) | IMPLEMENTED AND VERIFIED in automated matrix |
| Workspace library / Import/Export | Studio workspace APIs | Library + import E2E | PASS | PASS (subset) | PASS (official image) | PASS (managed Mobile Safari 76/76) | IMPLEMENTED AND VERIFIED in automated matrix |
| Dirty-state / navigation guard | Fingerprints + guard | Dirty E2E | PASS | PASS | PASS (official image) | PASS (managed Mobile Safari 76/76) | IMPLEMENTED AND VERIFIED in automated matrix |
| Mobile active-panel UX | Navigator + resize recovery | Phase 16.5.15 E2E | PASS | PASS (navigator/ownership) | PASS (official image) | PASS (managed Mobile Safari 76/76) | IMPLEMENTED AND VERIFIED in automated matrix |
| Advanced drawing style / layer order | Capability-gated fill/text + zIndex | Phase 16.5.15 unit + E2E | PASS | PASS | PASS (official image) | PASS (managed Mobile Safari 76/76) | IMPLEMENTED AND VERIFIED in automated matrix |
| Lifecycle cleanup | Dispose / restore | Lifecycle E2E | PASS | PASS (serial run) | PASS (official image) | PASS (managed Mobile Safari 76/76) | IMPLEMENTED AND VERIFIED in automated matrix |
| Formal WCAG / physical AT | — | — | OPEN | OPEN | OPEN | OPEN | OPEN (external) |

## Environment blockers

- **Host-native WebKit:** `libicu74` / `libflite1` remain absent, so host-native
  WebKit is not claimed. The pinned official Playwright image supplied the
  managed WebKit/Mobile Safari evidence above.
- **Physical iOS/Android and NVDA/VoiceOver/TalkBack:** OPEN (external).
- **Public API owner review, legal/notices, visual approval, and release
  synchronization:** OPEN (external).

## Phase 7.5.1 overall

**OPEN** — the automated Chromium/Firefox/WebKit/Mobile Chrome/Mobile Safari
matrix is green for the recorded runs, while physical devices, manual AT/WCAG,
visual approval, public API owner review, legal/notices, and release gates remain
incomplete.
