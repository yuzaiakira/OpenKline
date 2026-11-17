# OpenKline Phase 16.5.20
# Source-Available owner decision dossier

**PROPOSED — NOT AN EFFECTIVE LICENSE GRANT.** This dossier is an engineering
and program-management recommendation for owner and qualified-counsel review.
It is not legal advice, a final license, a copyright declaration, a patent
grant, a commercial offer, a NOTICE file, package metadata, or publication
authorization.

Phase 16.5.21 supersedes the custom Source-Available direction described here.
It is **SUPERSEDED, INACTIVE, AND NOT ADOPTED** and remains only as a historical
owner-review record. The current recommendation is Apache-2.0 (MIT alternative)
in [`phase-16-5-21-open-source-license-decision.md`](./phase-16-5-21-open-source-license-decision.md).

Reviewed source: `4bbff1c2fc5044b07024541d1dd41cf682b5f4e6`<br>
Previous milestone: `56d21db186d18931061db07f2f1accd66532f3bb`<br>
Protected API baseline: `4af4cc5e6d00bce7cde8a1666a95672947d5aa47`<br>
Candidate packages: `openkline` and `@openkline/react`, currently `0.1.0`<br>
Candidate preview version: **`0.1.0-alpha.1` (PROPOSED, NOT APPROVED)**

## Decision summary

| Status | Finding |
| --- | --- |
| **OWNER POLICY SELECTED** | The owner selected a custom Source-Available business direction for OpenKline. This selects a policy direction only. |
| **ENGINEERING COMPLETE** | The proposal, ambiguity audit, commercial framework, provenance checklist, package-scope notice manifest, API dossier, and alpha distribution model are prepared. Current technical gates remain valid. |
| **OWNER APPROVAL REQUIRED** | Copyright holder/signer, final Core/React scope, source-availability mechanism, API disposition, support limitations, package/version/registry, artifact hashes, and publication authorization remain open. |
| **LEGAL REVIEW REQUIRED** | Final wording, enforceability, compatibility, patent/trademark, warranty/liability, termination, jurisdiction, third-party notices, and commercial exceptions remain open. |
| **EXTERNAL VERIFICATION REQUIRED** | Physical devices, manual AT/WCAG, and stable external CI confirmation for the variable React/Studio WebKit lane remain open. |
| **RELEASE BLOCKED** | No effective license, NOTICE, package license metadata, npm publication, tag, GitHub release, or repository-visibility change is authorized. |

The canonical draft remains
[`openkline-source-available-license-proposal.md`](./openkline-source-available-license-proposal.md).
This dossier consolidates decisions around that draft; it deliberately does
not copy or silently amend the proposed legal text.

## 1. Consolidated community-use policy

The following is a **PROPOSED — NOT AN EFFECTIVE LICENSE GRANT** summary of the
owner-selected direction. It must be reconciled with the canonical proposal and
qualified-counsel drafting before adoption.

A qualifying Consumer Application would need all of the following:

1. Every end user receives the required functionality without monetary charge
   or required non-monetary consideration.
2. The complete source reasonably required to build, run, modify, and deploy
   the required application functionality is publicly available without an NDA,
   approval gate, or discriminatory access restriction.
3. Browser applications publish the human-maintained application source,
   build instructions, configuration templates, and required service source;
   minified browser output alone is insufficient.
4. Hosted applications publish required server-side code and reproducible
   deployment/configuration instructions; a public frontend alone is not enough
   when private service code is required for the user-facing functionality.
5. There are no paid features, premium capacity, paid access tiers,
   subscriptions, paid usage benefits, or paid removal of restrictions.
6. There is no advertising, sponsored placement, revenue-generating affiliate
   promotion, referral promotion, or equivalent consideration tied to the
   application.
7. Donations are allowed only when genuinely voluntary and provide no feature,
   quota, priority, support entitlement, early access, badge, vote, or other
   product advantage.
8. A company is not disqualified by unrelated revenue alone; consideration or
   revenue tied to the Consumer Application remains within the restrictions.
9. Redistribution retains the applicable OpenKline terms, copyright and
   attribution notices, modification notices, and any verified third-party
   notices; modified source must be publicly available under the applicable
   conditions.
10. Uses outside these conditions require a separate written license from the
    authorized OpenKline copyright holder. No commercial exception is implied
    or offered by this dossier.

The proposal is source-available, not OSI-approved Open Source. No person may
rely on this summary before an authorized holder adopts counsel-reviewed final
terms in an effective distribution.

## 2. Ambiguity audit for owner and counsel

Every row is **LEGAL REVIEW REQUIRED**. Rows marked owner choice also require
an explicit business decision; an engineering recommendation is not an
approval.

| Topic and existing proposal language | Scenario / competing interpretation | Recommended drafting direction and consequence | Decision route |
| --- | --- | --- | --- |
| **Consumer Application**: software, website, hosted service, plugin, mobile/desktop app, or distributed product available to an end user | Internal tool, API-only service, library embedded in another library, or a batch job may or may not be a Consumer Application | Define whether “available to an end user” includes internal employees, API consumers, downstream developers, and automated agents; scope changes determine who must meet the conditions | Owner choice + counsel |
| **Free Application**: no monetary charge or other consideration for required functionality | Employer, school, sponsor, or partner pays for access; users pay for a token, account, or capacity | State whether third-party payment, institutional funding, non-cash access, or required registration is consideration; avoid a rule that can be evaded by relabeling the payer | Owner choice + counsel |
| **Required functionality** | A free tier exists, but paid indicators, data, rate limits, support, or export are needed for the advertised product | Define whether any paid enhancement disqualifies the whole application or only the OpenKline-enabled feature; affects mixed free/premium products | Owner choice + counsel |
| **Publicly Available Source Code** for browser apps | Source is public but generated artifacts, build tools, configuration, or required data adapters are private | Enumerate source, lockfiles, build/deploy scripts, replacement configuration, and reproducible commands; define acceptable exclusions for secrets and personal data | Counsel + owner |
| **Publicly Available Source Code** for hosted apps | Frontend is public but server, worker, data, auth, or deployment logic is private | Decide whether “required service components” includes managed infrastructure, operational scripts, data pipelines, moderation, and vendor configuration | Owner choice + counsel |
| **Private operational infrastructure** | A service depends on private monitoring, credentials, proprietary data, or cloud controls that cannot be published | Permit secrets/credentials exclusion only with documented replacement values and reproducible behavior, or expressly exclude the service from community permission | Owner choice + counsel |
| **Source timing and format** | Source is published months after a release, in a different repository, or only as a source archive on request | Require a public source revision corresponding no later than end-user availability; specify URL/archive, retention, version mapping, and access requirements | Owner choice + counsel |
| **Conditional modification rights** | User changes OpenKline but does not change the application, or changes only generated output | Define whether conditions attach to every use, a modified Work, a Derivative Work, or redistribution; ambiguity affects integration compatibility | Counsel; owner confirms policy goal |
| **Unmodified redistribution** | A package mirror or vendor republishes an unmodified tarball | Specify whether the recipient must receive source, notices, terms, and a modification statement even when bytes are unchanged | Counsel |
| **Modified redistribution** | A fork adds patches or bundles OpenKline into a larger application | Define modification identification, source location, notice placement, and whether the larger application inherits no-monetization/source conditions | Counsel |
| **Internal development** | A company evaluates OpenKline in a private prototype never exposed to end users | Decide whether internal use is outside “Consumer Application,” or requires a commercial evaluation license; avoid accidental prohibition of ordinary evaluation | Owner choice + counsel |
| **Commercial evaluation / proof of concept** | A paid consultancy builds a private demo for a prospective customer | State whether evaluation, paid implementation, and customer-specific pilots are reserved commercial uses | Owner choice; written exception authority |
| **Closed beta** | Invited users access a product behind an NDA, invite code, or paid partner program | Decide whether a closed beta fails public-source or free-access conditions, and whether a time-limited exception is possible | Owner choice + counsel |
| **Paid implementation, consulting, hosting, support, and data services** | Product UI is free, but a vendor charges for setup, managed hosting, data, support, or SLA | Distinguish unrelated services from consideration tied to OpenKline functionality; document when a separate commercial license is required | Owner choice + counsel |
| **Employer/institution-funded access** | Employer or school pays for users, capacity, or access while end users pay nothing | Specify whether payment by another party is monetary consideration for the Consumer Application | Owner choice + counsel |
| **Sponsorships, grants, and charitable fundraising** | Sponsor receives logo placement, public recognition, grant reporting, or influence | Define when sponsorship is Advertising or consideration and when a grant is a Voluntary Donation; do not assume tax or nonprofit status resolves it | Owner choice + counsel |
| **Voluntary donations** | Donors receive early access, priority support, badges, votes, increased limits, or ad-free mode | Enumerate prohibited benefits and treatment of acknowledgements, donor-only channels, and non-cash contributions | Owner choice + counsel |
| **Advertising, attribution, affiliates** | Required attribution is displayed next to a paid sponsor or affiliate link | Preserve neutral legal attribution while defining paid placement, referral revenue, tracking, and sponsor acknowledgements | Counsel |
| **Mixed free/premium functionality** | Free chart uses OpenKline; premium data, indicators, or limits monetize the same product | Choose whole-application prohibition versus feature-boundary test; record examples so downstream users can classify safely | Owner choice + counsel |
| **Integration with other licenses** | Consumer app is MIT/Apache, GPL/AGPL, LGPL, MPL, or uses a separate service | Keep the existing compatibility matrix non-binding; require case-specific aggregation/derivative-work analysis and additional-restriction review | Counsel |
| **Downstream recipient restrictions** | A recipient receives OpenKline inside an app whose own license permits paid or closed forks | Decide whether OpenKline conditions bind the whole downstream app, only the Work, or only a qualifying distribution | Counsel; owner confirms intended protection |
| **Cure, termination, reinstatement** | A previously qualifying app adds ads or paid access and later removes them | Specify automatic termination, notice, cure period, reinstatement evidence, and treatment of already distributed copies | Counsel |
| **Warranty and limitation of liability** | Financial chart software is used in consequential decisions or regulated contexts | Add counsel-approved disclaimer, liability cap, consumer-law carve-outs, and no-financial-advice language; do not invent enforceability | Counsel |
| **Indemnification** | A commercial customer asks who bears claims from data, integrations, or modifications | Decide whether community terms contain no indemnity and commercial agreements negotiate it separately | Owner choice + counsel |
| **Governing law and jurisdiction** | Users and deployments span multiple jurisdictions | Select a lawful governing-law/forum approach with consumer-law and enforceability review | Authorized holder + counsel |
| **Export restrictions** | Software or data integrations are used across borders or with restricted parties | Determine whether any export-control representation is needed; do not add broad claims without counsel | Counsel if relevant |
| **Patent rights** | Consumer combines OpenKline with patented chart/data technology or alleges patent exposure | Decide whether to grant, reserve, or condition patent rights and whether defensive termination is appropriate | Authorized holder + counsel |
| **Trademark/name use** | A downstream app uses “OpenKline,” logos, or endorsement language | Reserve trademark rights unless separately granted; create naming/branding guidance and approval path | Owner choice + counsel |
| **Commercial-exception authority** | A team member promises a paid exception or signs an email | Name the authorized holder/signatory, required written form, scope, duration, sublicensing, and record location; no prices are proposed here | Owner choice + counsel |

## 3. Non-binding commercial licensing framework

**PROPOSED — NOT A COMMERCIAL OFFER OR CONTRACT.** No prices, entity name,
signing authority, or commercial permission is invented. A future commercial
program could use the following decision dimensions:

| Dimension | Recommended owner decision to prepare | Consequence if selected | Status |
| --- | --- | --- | --- |
| Trigger | Closed source, paid SaaS, ads/affiliates, premium access, white-label redistribution, or another nonconforming use | Defines when a separate exception is required | OWNER APPROVAL REQUIRED |
| Unit of license | Per application/product, company, deployment, or a hybrid | Controls scope and reuse; avoid an implied blanket license | OWNER CHOICE + COUNSEL |
| SaaS treatment | Separate hosted-service terms or same commercial license with deployment limits | Determines source disclosure waiver and service-wide rights | OWNER CHOICE + COUNSEL |
| Redistribution | Permit or prohibit unmodified/modified redistribution; define sublicensing | Controls downstream obligations and notices | COUNSEL + OWNER |
| Source waiver | Decide whether commercial agreement may waive community source/publication conditions | Must be explicit and limited; never inferred from payment | COUNSEL + AUTHORIZED SIGNER |
| Term | Perpetual, fixed term, subscription, or renewal | Affects continued use, upgrades, and termination | OWNER CHOICE + COUNSEL |
| Support | None, separately purchased, or included by negotiated statement of work | Support must not be implied by license grant | OWNER CHOICE |
| Patent/trademark | Reserve or grant defined rights; brand use requires separate permission | Avoid accidental patent or endorsement promise | COUNSEL |
| Violation/termination | Notice, cure, immediate termination, reinstatement, and treatment of copies | Must align with final license and applicable law | COUNSEL |
| Signatory and record | Authorized copyright holder or delegated authority; signed record retained | Prevents informal exceptions and provenance gaps | OWNER APPROVAL REQUIRED |

### Preliminary contract outline — NOT LEGALLY APPROVED

1. Parties, authority, and verified OpenKline work/scope.
2. Definitions and permitted commercial use.
3. Package/version, deployment and territory.
4. Rights to use, modify, host, distribute, and sublicense (if any).
5. Source-publication waiver or obligations, if any.
6. License term, renewal, upgrades, and support statement.
7. Notices, attribution, trademark and patent treatment.
8. Security, data, and third-party dependency responsibilities.
9. Warranty disclaimer, liability, indemnity, governing law, and export terms.
10. Violation notice, cure, termination, reinstatement, and signature record.

## 4. Copyright, provenance, and chain-of-title findings

This is a repository-evidence audit, not a chain-of-title opinion.

### Verified engineering evidence

- The reviewed commit has **507 commits** in history and shortlog identities
  `Akira Yuzai`, `Akira`, and `Estanislao Falcón`.
- No tracked CLA, DCO `Signed-off-by`, copyright assignment, contributor
  register, or employment/contractor rights record was found.
- Tracked source consists principally of TypeScript, TSX, JavaScript/HTML,
  Markdown, JSON, CSS, and tests. Five tracked PNGs are prior visual-test
  evidence under `docs/reports/evidence/phase-16-4-4/`; no tracked fonts,
  audio, video, WASM, or copied third-party source was identified.
- The proposed Core/React archives contain only project build output,
  manifests, and the Core README; they contain no dependency archives or
  bundled third-party code.
- The repository has no effective root `LICENSE`, `NOTICE`, `COPYING`,
  `PATENTS`, copyright-holder declaration, or package `license` field.

### Evidence gaps requiring owner/legal action

| Area | What is missing | Required record |
| --- | --- | --- |
| Copyright holder | Legal person(s) owning project code and documentation | Signed owner declaration identifying holder and scope |
| Contributor rights | Employee, contractor, prior-work, assignment, and contribution status | Written confirmations, assignments, or counsel-approved exception list |
| Identity normalization | Whether `Akira` and `Akira Yuzai` are one person and how `Estanislao Falcón` contributed | Owner-controlled contributor register and rights status |
| Generated/AI-assisted material | Provenance and permissions for generated code, fixtures, docs, and assets | Human authorship/provenance statement and counsel review where needed |
| Historical assets | Five PNG evidence files and any untracked/local assets | Confirm generated-only status or record source/permission; exclude from packages unless approved |
| Third-party source | Any copied snippets, vendored code, fonts, data, or future assets | Source-by-source attribution and license record |
| Signing authority | Person allowed to adopt terms and sign commercial exceptions | Written delegation/authority record |

The owner should not sign the final adoption record until these gaps are
resolved or explicitly excluded by counsel.

## 5. Third-party inventory and notice scope

The refreshed inventory contains 70 rows: 14 root development rows, 54 private
Next/example rows, and two local workspace rows. It validates successfully.
The separate [proposed NOTICE manifest](./phase-16-5-20-proposed-notice-manifest.md)
maps package scope, exact archive evidence, root-dev exclusions, and the known
CC-BY/LGPL-sensitive Next example families.

Technical conclusions:

- Core declares no runtime dependencies and the Core archive contains no
  dependency files.
- React declares peer dependencies only and the React archive contains no
  bundled React or other dependency files.
- Root-dev MPL/Apache/MIT rows are not shipped in either proposed archive.
- The Next.js tree is private and excluded. `caniuse-lite` (CC-BY-4.0) and
  `@img/sharp-libvips-*` (LGPL-3.0-or-later), plus combined sharp metadata,
  require actual text/notice review before any example or Studio artifact is
  redistributed.
- Lockfile SPDX-like metadata is evidence, not a verified legal notice. No
  final `NOTICE` is created in this milestone.

## 6. API owner approval dossier

Current public inventory is **1,055 exports**: Core **1,048** and React **7**;
the 101 private Studio exports remain excluded. The protected baseline remains
unchanged. Strict `api:check` continues to fail only for the deliberate
additive `Chart.setDrawingZIndex(id: string, zIndex: number): void` contract.

### Contract evidence

- Implementation: `src/chart.ts` checks lifecycle and replay mutability,
  delegates to `drawingEngine.setZIndex`, emits `drawingSelection`, and
  re-renders.
- Engine behavior: `src/drawings/engine.ts` rejects non-finite values, rejects
  unknown IDs, leaves locked drawings unchanged, records undo/redo history, and
  updates render/hit-test order.
- Existing browser regression: `tests/browser/chart.spec.ts` covers ordering,
  rendering, finite-value validation, unknown IDs, lock behavior, undo/redo,
  workspace round-trip, replay read-only behavior, and disposed lifecycle.
- The method is part of the generated public `Chart` declaration; removing it
  or hiding it merely to green-light the strict gate would be an unapproved API
  change.

### Owner choices

| Option | Meaning | Compatibility consequence | Recommendation |
| --- | --- | --- | --- |
| **A — approve** | Treat `Chart.setDrawingZIndex` as supported public 0.x API after owner review | Future 0.x releases preserve the signature and documented finite-value/locked/replay behavior; additive baseline update is recorded only after approval | Recommended if the method is intended for Core consumers |
| **B — defer** | Keep the implementation for internal/Studio use but do not promise public support | Requires a backward-compatible boundary strategy and an explicit owner decision about declaration/export treatment; strict baseline remains pending | Valid only with a deliberate compatibility plan; do not silently remove it |

Neither option authorizes publication. The baseline must not be rewritten until
the owner records the selected option and its compatibility commitment.

## 7. Proposed Developer Preview distribution model

**PROPOSED — NOT AN APPROVED RELEASE.** Candidate packages are `openkline` and
`@openkline/react`, candidate version `0.1.0-alpha.1`, and the intended
distribution scope is Core plus React only. The following fields require owner
and legal decisions:

| Field | Proposed model | Open question / risk |
| --- | --- | --- |
| Registry | npm registry, exact authorized account/scope pending | Verify package ownership and 2FA/account authority immediately before publication |
| Names/version | `openkline@0.1.0-alpha.1`, `@openkline/react@0.1.0-alpha.1` | Candidate version is not approved; no tag or publish action is authorized |
| Source availability | Provide a corresponding public source revision or separately approved source archive to every recipient | Repository may remain private only if an approved mechanism makes required source genuinely public and accessible; do not claim public source while access is restricted |
| License discoverability | Include counsel-approved custom text and accurate package/README references only after adoption | Current packages intentionally have no effective license metadata or license file |
| Examples | Exclude private Next.js/Studio, Widget, and Research Execution from packages | If examples are distributed later, repeat CC-BY/LGPL/asset review and notice generation |
| Disclosures | State source-available/non-OSI status, 0.x API volatility, unsupported physical/AT gaps, browser matrix, security limitations, no financial advice, and no broker/real-money integration | Owner must approve exact support claims and limitation wording |
| Runtime/browser scope | ESM Core and React adapter; current evidence includes managed Chromium and online consumers; broad WebKit lane needs external confirmation | Emulation is not physical-device support; CommonJS and vendor execution remain out of scope |
| Support | Best-effort preview evaluation; no SLA or production certification | Do not imply commercial support or financial suitability |
| Upgrade/migration | Semver-like 0.x discipline with explicit release notes and migration guidance | Public API may change before 1.0; owner must choose deprecation/rollback process |
| Rollback | Registry deprecation/unpublish policy and communication owner to be named before authorization | npm/GitHub actions need a separate explicit instruction |

The minimum honest candidate is therefore a disclosed, owner-approved preview
only after license/API/source-availability decisions. It is not a public
release today.

## 8. Post-approval license adoption mechanics

This is a **PROPOSED implementation plan**, not an instruction to execute now:

1. Freeze the counsel-approved custom text, version, holder, scope, and hash.
2. Record authority, contributor/provenance clearance, patent/trademark
   position, and approved examples/package scope.
3. Add the effective root `LICENSE` and approved package license references.
   For a custom license without an SPDX identifier, evaluate npm's
   `SEE LICENSE IN <filename>` convention and verify that the referenced file
   is actually packed.
4. Add only verified copyright and third-party notice material; create a real
   `NOTICE` only after its contents are approved.
5. Update package README, source-availability instructions, compatibility and
   commercial-contact disclosures.
6. Rebuild Core/React archives, regenerate inventory and proposed/approved
   notices, inspect contents, and compute final hashes.
7. Run type, unit, API, package, consumer, audit, browser, accessibility, and
   release gates against the exact final commit.
8. Record review references, text hash, archive hashes, source mechanism, and
   all unresolved limitations.
9. Obtain a separate explicit publication decision covering registry/account,
   names/versions, tag, release notes, access, and rollback.

No step above is performed by Phase 16.5.20.

## 9. Required owner decision table

No row is approved by this dossier. “Recommended choice” is a proposal only.

| # | Decision | Recommended choice | Alternative | Consequence/evidence required | Approver/status/next action |
| ---: | --- | --- | --- | --- | --- |
| 1 | Community-use business policy | Adopt the ten conditions summarized above, subject to counsel wording | Narrow or broaden the conditions | Fixes the intended free/public-source/no-monetization boundary; review proposal text | Owner + counsel — **OWNER APPROVAL REQUIRED** |
| 2 | Commercial exception model | Written, case-specific exception with named authorized signer; no prices in this phase | No commercial program or a separate standard form | Controls paid/closed/SaaS/ads/white-label uses; prepare non-binding framework | Owner + counsel — **OWNER APPROVAL REQUIRED** |
| 3 | Copyright holder and signer | Identify legal holder(s), normalize contributors, and document authority | Exclude unresolved contributors/files until cleared | Required for adoption and exceptions; chain-of-title checklist | Owner + counsel — **LEGAL REVIEW REQUIRED** |
| 4 | Final Core/React license scope | Core + React only; exclude private Studio, Widget, Research, examples unless separately approved | Include selected examples with separate notice scope | Determines license text, source mechanism, and notices | Owner + counsel — **OWNER APPROVAL REQUIRED** |
| 5 | Examples/documentation distribution | Exclude private Next/Studio and optional examples from alpha archives | Include specific examples after fresh attribution review | Avoids CC-BY/LGPL and asset obligations in candidate packages | Owner + counsel — **OWNER APPROVAL REQUIRED** |
| 6 | Corresponding source mechanism | Public revision/archive mapped to exact package commit and retained for recipient access | Public repository, source archive service, or another counsel-approved mechanism | Must be genuinely accessible before end-user availability | Owner + counsel — **LEGAL REVIEW REQUIRED** |
| 7 | Patent/trademark policy | Reserve rights unless counsel-approved limited grants and brand rules are adopted | Explicit patent grant/defensive termination; separate trademark policy | Changes compatibility and downstream marketing risk | Owner + counsel — **LEGAL REVIEW REQUIRED** |
| 8 | Final legal wording | Counsel-approved revision of canonical v0.1 draft | Reject or replace proposal after a new owner decision | Requires final text hash and effective adoption record | Authorized holder + counsel — **LEGAL REVIEW REQUIRED** |
| 9 | Third-party notices | Approve only verified texts for selected package scope; keep example rows excluded | Expand scope and complete CC-BY/LGPL review | Requires rebuilt archives and notice manifest | Owner + legal reviewer — **LEGAL REVIEW REQUIRED** |
| 10 | `Chart.setDrawingZIndex` | Option A: approve supported public 0.x contract after review | Option B: defer with explicit boundary strategy | Determines baseline update and compatibility promise | API owner — **OWNER APPROVAL REQUIRED** |
| 11 | Preview support limitations | Explicitly accept ESM/Core+React, 0.x volatility, browser/AT/device gaps, no financial advice | Delay preview until gates close | Prevents unsupported claims; review current evidence and kits | Owner — **OWNER APPROVAL REQUIRED** |
| 12 | Package versions/destination | Evaluate `0.1.0-alpha.1` on npm under verified account/scope | Change version, registry, or private distribution | Requires package ownership, source mechanism, access, and rollback | Owner — **OWNER APPROVAL REQUIRED** |
| 13 | Exact release commit/hashes | Approve only after final rebuild and recorded SHA-256 manifest | Rebuild or reject candidate | Binds package contents to source and legal text | Owner + release approver — **OWNER APPROVAL REQUIRED** |
| 14 | Publication authorization | Separate explicit command-level approval after all gates | No publication | Authorizes npm/tag/GitHub action only for named artifacts | Owner — **RELEASE BLOCKED** |

## 10. Phase 16.5.21 prerequisites

Phase 16.5.21 should not begin as another documentation-only loop. Its entry
criteria are:

1. Written owner/counsel disposition for rows 1–9 and an identified copyright
   holder/signing authority.
2. A counsel-reviewed final license or an explicit decision to abandon/revise
   the custom policy; no guessed SPDX identifier.
3. A concrete source-availability mechanism that recipients can access, with
   exact package-to-source mapping.
4. API owner selection of Option A or B for `Chart.setDrawingZIndex`.
5. Decision on whether private examples remain excluded and completion of any
   CC-BY/LGPL/asset notice review required by a scope expansion.
6. External physical-device and manual AT/WCAG evidence, plus a stable CI run
   for the variable React/Studio WebKit lane, or an owner-approved disclosed
   preview exception that does not waive Stable 1.0 requirements.
7. Rebuilt packages, approved license/NOTICE files, final hashes, clean
   synchronized branch, and separate publication authorization before any
   release action.

Until these prerequisites exist, maintain **OWNER POLICY SELECTED**, **OWNER
APPROVAL REQUIRED**, **LEGAL REVIEW REQUIRED**, **EXTERNAL VERIFICATION
REQUIRED**, and **RELEASE BLOCKED** statuses.
