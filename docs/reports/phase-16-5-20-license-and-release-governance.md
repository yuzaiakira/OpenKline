# OpenKline Phase 16.5.20
# Source-Available license governance, API approval dossier, and alpha preparation

**PROPOSED — NOT AN EFFECTIVE LICENSE GRANT.** This report records engineering
evidence and owner/counsel decisions to prepare. It does not adopt a license,
create a NOTICE, change package metadata, publish packages, create tags, or
authorize a repository-visibility change.

## Decision status

| Status | Phase result |
| --- | --- |
| **OWNER POLICY SELECTED** | Custom Source-Available licensing direction selected by the owner; final wording and legal effect remain pending. |
| **ENGINEERING COMPLETE** | Governance dossier, ambiguity audit, commercial framework, provenance review, proposed notice manifest, API dossier, and alpha distribution model are committed. |
| **OWNER APPROVAL REQUIRED** | API, source mechanism, exact package scope/version, support limitations, artifact hashes, branch synchronization, and publication action. |
| **LEGAL REVIEW REQUIRED** | License text, ownership/chain of title, compatibility, patent/trademark, liability, termination, jurisdiction, and third-party notices. |
| **EXTERNAL VERIFICATION REQUIRED** | Physical devices, manual accessibility/WCAG, and stable external CI confirmation for variable WebKit timing. |
| **RELEASE BLOCKED** | Effective license/NOTICE/metadata and publication remain intentionally inactive. |

## Revision and boundaries

- Starting/previous milestone: `56d21db186d18931061db07f2f1accd66532f3bb`
- Technical review source: `4bbff1c2fc5044b07024541d1dd41cf682b5f4e6`
- Protected API baseline: `4af4cc5e6d00bce7cde8a1666a95672947d5aa47`
- Branch: `work`; no upstream is configured and no `origin/main` revision is
  available for synchronization.
- Candidate package proposal: `openkline` and `@openkline/react`,
  `0.1.0-alpha.1` (not approved).

## Licensing direction

The canonical draft is
[`docs/legal/openkline-source-available-license-proposal.md`](../legal/openkline-source-available-license-proposal.md).
The owner-selected direction permits only a qualifying free Consumer
Application with public required source, no paid features/subscriptions/paid
access, no advertising or revenue-generating affiliates, and only genuinely
voluntary donations that provide no product benefit. It preserves notices and
source obligations and reserves nonconforming uses for a separate written
commercial license.

That direction is policy selection, not legal adoption. The proposal is custom,
not OSI-approved Open Source, has no project-assigned SPDX identifier, and is
not an unconditional grant. No copyright holder, patent grant, trademark rule,
commercial exception, or final legal wording was invented.

## Governance deliverables

- [Owner decision dossier](../legal/phase-16-5-20-source-available-owner-decision-dossier.md)
  — consolidated policy, ambiguity audit, commercial framework, provenance,
  API choice, alpha model, 14-row owner decision table, and Phase 16.5.21
  prerequisites.
- [Proposed NOTICE manifest](../legal/phase-16-5-20-proposed-notice-manifest.md)
  — package-scope notice matrix and excluded dependency register. It is not an
  effective NOTICE.
- [Canonical proposal](../legal/openkline-source-available-license-proposal.md)
  — source text retained as the single draft authority.
- [Counsel review package](../legal/counsel-review-package.md) and
  [adoption procedure](../legal/license-adoption-procedure.md) — updated with
  current 70-entry/current-source evidence while preserving older snapshots.

## Technical verification at the reviewed source

Source code was unchanged in this phase. The following checks were run against
the current checkout or are the latest applicable pinned evidence from Phase
16.5.19; no historical result is represented as a new browser execution.

| Check | Result | Evidence |
| --- | --- | --- |
| `npm run typecheck` | PASS | Root and React TypeScript builds |
| `npm test` | PASS — 462/462 | No failed, skipped, or todo tests |
| `npm run api:inventory` | PASS | 319 runtime + 736 type exports = 1,055; baseline not written |
| `npm run api:diagnostics` | PASS additive-review result | No removals/incompatible changes; additive `Chart.setDrawingZIndex` remains owner decision |
| `npm run api:check` | EXPECTED OWNER-GATE FAIL | Strict compatibility gate remains pending for the additive Chart contract |
| `npm run studio:check` | PASS | 160 Core files, 20 Studio files; React/Next absent from Core runtime |
| `npm run package:smoke` | PASS | Installed Core ESM consumer |
| `npm run package:audit` | PASS | Core 522 files / 618,395 bytes; React 5 files / 6,521 bytes; no runtime/bundled dependencies; license pending owner |
| `npm run package:portability` | PASS | ESM/declarations, workers, export maps, and dependency boundary |
| `npm run distribution:check` | PASS | 522 files, 618,395 bytes packed, `sha` `8383c2ba34819f98b7ae67d90d813adccfdcb9f2`, no problems |
| `node scripts/validate-license-inventory.mjs` | PASS | 70 rows: 14 root-dev, 54 Next/example, 2 local workspace; project license pending |
| Root `npm audit --include=dev` | PASS | 0 vulnerabilities |
| Next example `npm audit --include=dev` | PASS | 0 vulnerabilities on Next 16.4.6 |
| `npm run release:readiness` | NOT READY | Clean-source snapshot at [`summary.json`](../../artifacts/release-readiness/2026-11-17T18-07-06-102Z/summary.json), HEAD `4bbff1c`; technical gates pass, policy/external gates remain open |

The readiness artifact recorded repository cleanliness at execution, but the
repository still fails its policy gate because `work` is not approved/synced to
`main`/`origin/main`. Host `browser:verify` remains environment-blocked by
missing Playwright-managed executables; the pinned official-image evidence from
Phase 16.5.19 remains the applicable trusted browser record. The offline
consumer preview-candidate cache is also blocked; the network-enabled installed
consumer smoke previously passed all five consumers.

## API approval

The current surface remains Core **1,048**, React **7**, total **1,055**; 101
private Studio exports remain excluded and the protected baseline is unchanged.
`Chart.setDrawingZIndex(id: string, zIndex: number): void` is implemented and
tested for finite values, unknown IDs, locked drawings, render/hit-test order,
undo/redo, workspace round-trip, replay read-only behavior, and disposal.

The owner must choose Option A (supported public 0.x contract) or Option B
(defer with an explicit backward-compatible boundary strategy). Neither choice
is automatic and neither authorizes publication.

## License, provenance, and notice findings

- No effective `LICENSE`, `NOTICE`, `COPYING`, `PATENTS`, or package `license`
  metadata exists.
- Git history contains 507 commits and multiple identities; no CLA, DCO,
  assignment, employment/contractor, or contributor register was found.
- Five tracked PNGs are visual-test evidence only; no tracked fonts, audio,
  video, WASM, or copied third-party source was identified.
- Core/React archives contain no third-party runtime or bundled dependencies;
  root development dependencies are excluded.
- The private Next tree contains CC-BY-4.0 `caniuse-lite`, LGPL-related
  `@img/sharp-libvips-*`, and combined sharp metadata. It remains excluded from
  the preview candidate until a separate text/notice review is complete.
- The proposed manifest is not a final NOTICE and must not be activated.

## Alpha distribution proposal

The smallest honest proposal is a disclosed Core + React Developer Preview only
after owner/legal approval of the custom terms, source-availability mechanism,
API status, support limitations, and exact artifact hashes. The repository may
remain private only if recipients receive a genuinely public, corresponding
source revision or an approved source archive. The proposal must disclose
source-available/non-OSI status, 0.x API volatility, unsupported physical/AT
gaps, browser limits, no financial advice, no broker/real-money execution, and
no production certification. Examples, private Studio, Widget, and Research
Execution remain excluded unless separately approved.

## Required decisions and blockers

1. Copyright holder, contributor/assignment clearance, and authorized signer.
2. Counsel-reviewed final license text and source-availability mechanics.
3. Patent, trademark, warranty, liability, indemnity, termination, jurisdiction,
   export, and compatibility wording.
4. Commercial-exception model and signing/record process.
5. Core/React-only scope versus any example distribution and notices.
6. API Option A or B for `Chart.setDrawingZIndex`.
7. Physical-device and manual AT/WCAG evidence; stable external WebKit CI.
8. Exact package versions, registry/account, release commit, hashes, rollback,
   and separate publication authorization.

## Recommendation

Mark Phase 16.5.20 **ENGINEERING COMPLETE** and **OWNER POLICY SELECTED**, but
keep **OWNER APPROVAL REQUIRED**, **LEGAL REVIEW REQUIRED**, **EXTERNAL
VERIFICATION REQUIRED**, and **RELEASE BLOCKED**. Phase 16.5.21 should begin
only after written owner/counsel dispositions exist and should implement an
approved final license/notice/source mechanism or record a deliberate change of
direction—not create another unapproved draft cycle.
