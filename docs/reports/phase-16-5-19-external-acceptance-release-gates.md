# OpenKline Phase 16.5.19
# External acceptance, CI portability, and release decision preparation

## Decision summary

| Required status | Phase 16.5.19 result |
| --- | --- |
| ENGINEERING COMPLETE | **YES** for reproducible repository-side portability, packaging, regression, and evidence work |
| TECHNICALLY READY | **YES, bounded** for Core/React engineering checks; browser/consumer scope is disclosed below |
| EXTERNAL VERIFICATION REQUIRED | **YES** — physical devices, manual assistive technology, and final WebKit/Studio CI confirmation |
| OWNER APPROVAL REQUIRED | **YES** — API baseline adoption, visual baselines, branch/channel/version, release authorization |
| LEGAL REVIEW REQUIRED | **YES** — effective license, NOTICE/attribution, patent/trademark, and commercial-use decisions |
| RELEASE BLOCKED | **YES** — no publication or exception was granted |

This report records evidence rather than approvals. It does not publish a
package, create a tag or GitHub release, merge into `main`, change visibility,
activate a license, or rewrite the protected API baseline.

## Revision identity and boundaries

- Previous Phase 16.5.18 ending revision verified: `7624d4f28f1d360e997eee3e5daa04f3ceca41af`.
- Engineering source revision for this phase: `3c8d904f1014486e22999400243beb8368df6a98` (`fix: make Chromium selection portable`).
- Starting branch: `work`; repository history was preserved.
- Protected API baseline: `4af4cc5e6d00bce7cde8a1666a95672947d5aa47`; unchanged.
- Core/React scope: 1,055 exports (Core 1,048; React 7). Studio, Widget, and Research Execution remain private or excluded from the preview package.

## Engineering change: browser selection portability

The previous revision had a reproducible defect: the primary Playwright
configs and many direct Chromium benchmark/stress launchers required
`/usr/bin/chromium`. That executable exists on the local Linux host but not in
the official Playwright image, so a managed-browser container could not run
the ordinary Chromium or React Chromium lanes.

The fix is centralized in `scripts/playwright-browser-selection.mjs` and
covered by `scripts/playwright-browser-selection.test.mjs`:

1. honor a non-empty `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` and fail clearly if
   the requested path is missing;
2. use `/usr/bin/chromium` only when it actually exists; otherwise
3. omit `executablePath` from Playwright configs so `browserName: "chromium"`
   uses the pinned managed browser. Direct-launch scripts pass the managed path
   returned by `chromium.executablePath()` when needed.

The system-only diagnostic in `scripts/browser-local-diagnostic.mjs` remains
explicit by design and reports its provenance as a non-managed diagnostic.
`rg` found no other hard-coded Chromium executable dependency outside that
diagnostic and the selector utility's documented default.

See the [CI/browser portability evidence](../evidence/phase-16-5-19-ci-browser-portability.md).

## Fresh technical verification

Commands were run after the source change on the pinned image where a managed
browser was required. Generated audit files and Next.js type files were
restored after verification; no generated output is part of the source change.

| Check | Result | Notes |
| --- | --- | --- |
| `npm run test:browser-selection` | **PASS — 3/3** | Override, managed fallback, missing executable handling |
| `npm run typecheck` | **PASS** | Root and React TypeScript builds |
| `npm test` | **PASS — 462/462** | 0 failed, 0 skipped, 0 todo |
| `npm run api:inventory` | **PASS** | 1,055 exports; `baselineWritten: false` |
| `npm run api:diagnostics` | **PASS_ADDITIVE_REVIEW_REQUIRED** | Baseline present; no removals; additive Chart method |
| `npm run api:check` | **EXPECTED OWNER-GATE FAIL** | Only `openkline:runtime:Chart` hash changed for `setDrawingZIndex` |
| `npm run studio:check` | **PASS** | 160 Core files and 20 Studio files audited; private boundary intact |
| `npm run package:smoke` | **PASS** | Installed Core ESM smoke |
| `npm run package:audit` | **PASS** | Core 522 files; React 5 files; license status pending owner approval |
| `npm run package:portability` | **PASS** | Zero runtime dependencies; worker and export-map checks pass |
| `npm run distribution:check` | **PASS** | 522 files, 618,395 bytes packed, no problems |
| `npm run stress:ci` | **PASS** | Node 4,000 events/311 rejected; browser orphan/worker/canvas counts zero |
| Next example dependency audit | **PASS — 0 vulnerabilities** | Patched private example from Next 16.4.3 to 16.4.6 (GHSA-mfr8-8qww-v76) in `0ec0329` |
| pinned `npm run test:browser` | **PASS — 56/56, 4 skips** | Managed Chromium 156.0.8078.80 |
| pinned `npm run test:react:browser` | **PASS — 78/78** | Managed Chromium 156.0.8078.80 |
| pinned `npm run test:browser:compat` | **PASS — 200/200, 40 skips** | Firefox, WebKit, Mobile Chrome, Mobile Safari |
| pinned `npm run test:react:compat` | **NOT CLEAN** | Each full attempt: 378 pass, 1 conditional skip, 1 variable WebKit timing failure; targeted repeats 3/3 for each observed scenario |
| pinned `node scripts/consumer-preview-smoke.mjs` with `OPENKLINE_CONSUMER_PREVIEW_OFFLINE=0` | **PASS** | Vanilla ESM, TypeScript, React SSR, Next App Router, browser chart; managed Chromium; canvas cleanup 0 |
| pinned `npm run preview:verify` | **ENVIRONMENT BLOCKED** | The script's hard-coded offline install hit an ERESOLVE/cache metadata problem in the fresh container; no `--force` or peer bypass was used |

The fresh `npm run release:readiness` artifact after the dependency patch is
`artifacts/release-readiness/2026-11-17T17-23-43-199Z/summary.json` (HEAD
`0ec0329e5d5b0c45aa0d320c7a42da73c32e63f0`). It reports **NOT READY** with
typecheck, Node, Chromium diagnostic, React Chromium, Canvas benchmark,
package, distribution, root-audit, Next audit/build, trusted-evidence, and
other engineering checks passing. Its explicit blockers are the expected
work-branch/upstream policy, strict API owner gate, offline consumer cache,
managed-browser host absence, effective license,
third-party notices, formal accessibility, visual approval, physical devices,
and release authorization. This artifact is the authoritative local
readiness snapshot; it did not publish anything. The artifact captured the
license-inventory check before the post-patch inventory refresh; the refreshed
70-entry inventory separately passes `node scripts/validate-license-inventory.mjs`.

The variable WebKit failures were not reproducible as a single product defect:
the named comparison and screener scenarios each passed three targeted repeats,
and the clean standalone matrix passed. The full React/Studio lane remains open
for a stable CI/owner run rather than being reclassified as a pass.

## CI workflow finding

`.github/workflows/webkit-compat.yml` is structurally portable: it uses
`mcr.microsoft.com/playwright:v1.64.1-jammy`, `npm ci`, and
`PLAYWRIGHT_BROWSERS_PATH=/ms-playwright`. Its push/PR path filters include
`playwright.config.ts` but not the React config files or the new selector
utility. A repository owner should use `workflow_dispatch` for this phase (or
make a separate path-filter change) and attach the resulting run artifact.
No account-level setting or GitHub run result was invented or changed here.

## Physical-device acceptance

The executable matrix in
[`phase-16-5-19-physical-device-acceptance-kit.md`](../release/phase-16-5-19-physical-device-acceptance-kit.md)
covers physical iPhone Safari, iPad Safari when available, and Android Chrome
in portrait and landscape. It exercises chart creation, touch pan/pinch,
drawings and coordinate mapping, resizing, indicators, synchronization,
workspace import/export, replay, long-running responsiveness, and cleanup.
Every physical row is **NOT TESTED**; no emulator result is represented as a
device result. Private Studio is explicitly separated from the Core/React
preview and the policy `STUDIO_VISUAL_NOT_REQUIRED_FOR_LIBRARY_PREVIEW` is
preserved.

## Accessibility acceptance

The [AT kit](../release/phase-16-5-19-assistive-technology-acceptance-kit.md)
provides manual protocols for NVDA/Windows, VoiceOver/macOS Safari, VoiceOver
physical iOS, TalkBack/Android Chrome, keyboard-only navigation, focus order
and restoration, dialogs, control names, errors, chart alternatives, target
size, reflow, contrast, reduced motion, and Worker status.

Automated axe, focus, name, contrast, reflow, reduced-motion, and Worker tests
pass in the pinned Chromium React lane. No reproducible new accessibility
defect was identified in this environment, so no speculative UI change was
made. AT sessions and formal WCAG 2.2 AA conformance remain **NOT TESTED**.

## Visual review

The [visual matrix](../audits/phase-16-5-19-visual-review-matrix.md) confirms
deterministic dark/light 1280×900 and narrow 390×844 candidate generation,
with `en-US`, UTC, device scale 1, reduced motion, fixed fixture time, and
condition-based waits. Candidates are generated/unapproved; no owner baseline
was written. The library-preview policy excluding private Studio visual
approval is preserved, while Stable 1.0 still requires approved baselines.

## API owner decision

The [API package](../release/phase-16-5-19-api-owner-decision-package.md)
retains the protected baseline and records the exact additive contract for
`Chart.setDrawingZIndex`. Owner approval would commit the project to its
validation, ordering/hit testing, history, workspace, replay, event, render,
and lifecycle behavior. API approval is separate from publication approval;
the strict compatibility gate remains intentionally open.

## Legal handoff

The [legal handoff](../release/phase-16-5-19-legal-handoff.md) carries forward
the validated 70-entry inventory, source ownership/provenance questions,
proposed custom source-available terms, third-party notices, patent/trademark,
commercial-use, and Core/React-only decisions. The proposed license is not
effective or OSI-approved; no `LICENSE`, `NOTICE`, SPDX identifier, or package
metadata was activated.

## Release-gate reconciliation

The [Developer Preview gate matrix](../release/phase-16-5-19-developer-preview-gate-matrix.md)
classifies each open item as `ENGINEERING_DEFECT`, `ENVIRONMENT_BLOCKED`,
`EXTERNAL_TEST_REQUIRED`, `OWNER_APPROVAL_REQUIRED`, `LEGAL_REVIEW_REQUIRED`,
or `VERIFIED_COMPLETE`. The current engineering defect count is zero for the
reproducible portability scope. Remaining blockers are external evidence,
owner decisions, legal review, branch/upstream synchronization, and the
variable WebKit/Studio CI lane.

The smallest honest candidate is a disclosed Core plus React Developer Preview
only if the owner accepts the API/legal/version/channel decisions and records
the external limitations. This phase does not grant that exception. Stable
1.0 remains blocked.

## Files and commits

Engineering commit:

- `3c8d904` — `fix: make Chromium selection portable`
- `2cda9c8` — `docs: prepare Phase 16.5.19 release decision package`
- `0ec0329` — `fix: patch Next.js example advisory`

Documentation and handoff files added or updated in this phase are:

- `docs/reports/phase-16-5-19-external-acceptance-release-gates.md`
- `docs/evidence/phase-16-5-19-ci-browser-portability.md`
- `docs/release/phase-16-5-19-physical-device-acceptance-kit.md`
- `docs/release/phase-16-5-19-assistive-technology-acceptance-kit.md`
- `docs/release/phase-16-5-19-api-owner-decision-package.md`
- `docs/release/phase-16-5-19-legal-handoff.md`
- `docs/release/phase-16-5-19-developer-preview-gate-matrix.md`
- `docs/audits/phase-16-5-19-visual-review-matrix.md`
- `docs/PROJECT_HANDOFF.md`
- `docs/ROADMAP.md`

The final checkout SHA is reported in the phase handoff message after any
evidence-only follow-up commit. No source baseline, public export, license,
package, tag, release, or upstream branch was changed.

## Required next actions

1. Owner dispatches/reviews the WebKit workflow and records a stable React/Studio
   compatibility result.
2. Authorized reviewers execute the physical-device and AT kits and attach
   reproducible evidence.
3. Owner approves or defers the additive API contract and records the baseline
   decision without editing it ad hoc.
4. Counsel/owner decide the effective license, notices, patents, trademarks,
   commercial use, and distribution scope.
5. Owner reviews visual candidates, selects a baseline policy, and separately
   authorizes version/channel/publication if all gates are satisfied.
