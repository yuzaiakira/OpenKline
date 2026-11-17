# OpenKline developer-preview owner approval

Status: **Decision required. This document records approvals; it grants none.**

## Phase 16.5.22 launch-candidate addendum

The launch candidate is **NO-GO** for public visibility or publication until
the exact Gates A–K in
[`phase-16-5-22-open-source-launch-candidate.md`](../reports/phase-16-5-22-open-source-launch-candidate.md)
are satisfied. The expected `work` revision is present locally, but read-only
remote verification sees only `origin/main` at `7afe51633625881155440a2ab5e8a3d08a4b5a54`;
the local branch was 42 commits ahead at the initial sync snapshot, has no
upstream, and no remote `work` branch is visible. The ending local
Phase 16.5.22 checkout is 44 commits ahead after two documentation commits. No
synchronization, visibility, license activation, npm publication, tag, or
release was performed. At Phase 16.5.23 start, the current documentation-only
closure is 46 commits ahead.

The [Phase 16.5.23 blocker-resolution report](../reports/phase-16-5-23-no-go-blocker-resolution.md)
is the current evidence record for the unreachable-object review, source
disclosure blockers, license/API decisions, synchronization procedure, and
`release:readiness` result. It grants no license, publication, visibility, or
push authorization.

The owner must separately approve: (1) the canonical remote synchronization,
(2) copyright/contributor/provenance clearance, (3) Apache-2.0 or MIT and its
notices, (4) the `Chart.setDrawingZIndex` Option A/B decision, (5) GitHub
security/ruleset settings and external acceptance evidence, (6) post-license
package rebuilds, and (7) repository visibility followed by any distinct npm,
tag, or GitHub Release action.

## Phase 16.5.21 supersession

The former custom Source-Available direction described below is **SUPERSEDED,
INACTIVE, AND NOT ADOPTED**. It is retained as historical evidence only. The
current owner decision is the open-source license review in
[`phase-16-5-21-open-source-license-decision.md`](../legal/phase-16-5-21-open-source-license-decision.md),
which recommends Apache-2.0 over MIT for project-authored work. No license,
NOTICE, package metadata, visibility change, or publication is authorized until
the owner and qualified counsel approve the replacement decision.

Candidate under review: `0.1.0-alpha.1` for `openkline` and
`@openkline/react`. It is a local review artifact only. No package, Git tag,
GitHub release, repository-visibility change, or onboarding publication is
authorized by this document.

The Phase 16.5.20 consolidated review is preserved as a historical [Source-
Available owner decision dossier](../legal/phase-16-5-20-source-available-owner-decision-dossier.md)
and [proposed NOTICE manifest](../legal/phase-16-5-20-proposed-notice-manifest.md).
Both are superseded and **PROPOSED — NOT AN EFFECTIVE LICENSE GRANT**.

## A. Historical license authorization (superseded)

The prior custom source-available restrictions are no longer the current owner
direction. They remain below only so that the historical decision trail is not
lost; they must not be enforced, advertised, or treated as a license grant.

Read the proposed terms, examples, compatibility analysis, and ownership
checklist in [`docs/legal/README.md`](../legal/README.md). The proposal is not
OSI-approved Open Source; its use of source-availability conditions can be
incompatible with some OSI-approved consumer-application licenses. Qualified
counsel must review the final wording and compatibility before adoption.
The Phase 5.4 [counsel review package](../legal/counsel-review-package.md)
identifies the exact scenario, ownership, and drafting decisions to record;
its [adoption procedure](../legal/license-adoption-procedure.md) is expressly
post-approval only.

Before recording approval, the authorized owner/legal reviewer must decide and
retain evidence for all of the following:

- authority to license all project-authored code, documentation, examples, and
  generated outputs within the chosen scope;
- contributor, employer, contractor, assignment, and historical-provenance
  rights, including the final patent/trademark position;
- whether the custom proposal covers both candidate packages and which examples or
  documentation are distributed with them;
- actual third-party license texts and required notices, particularly the
  private Next.js example's CC-BY-4.0 and LGPL-related metadata if that example
  will be redistributed;
- whether any untracked asset, vendored source, branding, data, or prior work
  needs attribution or is excluded.

Current Phase 16.5.20 evidence is recorded at source commit
`4bbff1c2fc5044b07024541d1dd41cf682b5f4e6`: the inventory has 70
lockfile/workspace entries (14 root-dev, 54 private Next/example, and two local
workspace rows), the Core and React archives have no runtime/bundled
dependencies, and five tracked PNGs are historical visual-test evidence rather
than package assets. Git author metadata is not proof of ownership. No effective
root `LICENSE`, `NOTICE`, SPDX/copyright statement, or package `license`
metadata exists.

Record a written decision here or in an owner-controlled record:

| Required decision | Owner/legal record | Date | Reference |
| --- | --- | --- | --- |
| Authority and contributor/provenance review complete | Pending | — | — |
| Approved package distribution scope | **APPROVED: CORE_AND_REACT_ONLY** (scope only; not a license grant or publish auth) | 2026-10-29 | Owner ChatGPT instruction; `docs/reports/phase-8-8-21-distribution-scope-decision.md` |
| Approved project license (effective grant) | Pending | — | Phase 16.5.21 Apache-2.0 recommendation; no grant |
| Counsel-approved open-source terms and patent/trademark position | Pending | — | Apache-v-MIT review required |
| OSI-license compatibility and consumer disclosure approach | Pending | — | Phase 16.5.21 decision record |
| Third-party texts/notices reviewed for **approved package scope** | Pending review — example CC-BY/LGPL rows are out of approved package artifact scope if packs stay as verified | — | `docs/reports/phase-8-8-21-package-attribution-scope.md` |
| Verified notices and metadata approved | Pending | — | Do not activate NOTICE/license metadata yet |

Only after all applicable rows are approved may a maintainer replace
the pending state with counsel-approved final license text, add counsel-approved
matching manifest metadata, add only verified notices, regenerate the
candidate, and re-run its package checks. This task does not do that work.

## B. Developer-preview scope

The owner must explicitly decide whether the limited alpha scope is acceptable:

- browser evidence is verified only for a system-installed Chromium diagnostic
  and Pixel 7 browser emulation on this host;
- Firefox, WebKit, and Mobile Safari are **Blocked by environment** because
  Playwright-managed executables are unavailable; they are not verified;
- mobile emulation is not physical-device verification;
- KlineScript is a restricted synchronous interpreter, not an OS-level sandbox;
  plugins are trusted in-process modules; and no vendor authentication or
  hosted service is provided;
- the 0.x API is subject to change and this candidate is not production
  certified or financial advice.

The current applicable evidence is stronger than the older host-only snapshot:
the pinned Playwright image passed standalone Chromium **56/56** with four
conditional skips, React Chromium **78/78**, and the standalone Firefox/WebKit/
Mobile Chrome/Mobile Safari matrix **200/200** with 40 conditional skips.
The full React/Studio compatibility lane still has variable WebKit timing
failures and requires an external CI/owner confirmation; physical devices and
manual assistive-technology sessions remain untested. Approval of any narrow
preview scope must not waive the stable 1.0 browser, security, licensing, or
attribution gates. Record the decision:

The Phase 15.5.2 review confirms that this support boundary is source-scoped:
the current revision `dc8dad5a10e36ee975e63d000d9e3cf10e3b7914` has a blocked
managed-browser run in the Cloud environment, while the committed five-browser
packs describe earlier source revisions. See
[`docs/reviews/phase-15-5-2-browser-evidence-status.md`](../reviews/phase-15-5-2-browser-evidence-status.md).

| Required decision | Owner record | Date | Reference |
| --- | --- | --- | --- |
| Studio visual baselines required for library-only developer preview | **APPROVE POLICY: STUDIO_VISUAL_NOT_REQUIRED_FOR_LIBRARY_PREVIEW** — V1–V3 remain NOT REVIEWED; Stable 1.0 visual/device/a11y gates preserved | 2026-10-29 | `docs/reports/phase-8-8-22-owner-acceptance.md` |
| Alpha browser/support limitations accepted | Pending | — | — |
| Security and API-stability limitations accepted | Pending | — | — |
| Stable-release gates remain unchanged | **Affirmed preserved** for Stable 1.0 (physical-device, visual, accessibility) | 2026-10-29 | Same Phase 8.8.22 owner instruction |

## C. Publication authorization

After A and B are complete, the owner must separately authorize the exact
public action. Confirm all fields rather than inferring them from this plan:

| Publication decision | Required owner value |
| --- | --- |
| npm registry and authorized account/scope | Pending |
| `openkline` package name and `0.1.0-alpha.1` version | Pending |
| `@openkline/react` package name and `0.1.0-alpha.1` version | Pending |
| npm access level and destinations | Pending |
| Git tag name and annotated-tag approval | Pending |
| GitHub release approval and release-note text | Pending |
| Candidate commit and manifest SHA-256 values | Pending — regenerate after all approvals at the exact release commit; historical candidate values are not current evidence |
| Rollback/deprecation owner and communication path | Pending |

Until all three sections have an explicit owner decision, maintainers must not
run `npm publish`, create a tag or GitHub release, change repository
visibility, or distribute the candidate as a licensed public artifact.
