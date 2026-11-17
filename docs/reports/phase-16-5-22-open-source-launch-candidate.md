# OpenKline — Phase 16.5.22
# Open-Source Launch Candidate & Owner-Gated Public-Repository Readiness

Review date: 2026-11-17 (UTC execution environment; client timezone Asia/Tehran)<br>
Expected prior milestone: `fe6e5412253d9fb06219873cfa81ab2d58364323`<br>
Starting checkout: `fe6e5412253d9fb06219873cfa81ab2d58364323`<br>
Evidence checkout before final handoff closure: `236a6a7db1aac6f1dfcea2329951ce5bac13430e`<br>
Working branch: `work`<br>
Protected API baseline: `4af4cc5e6d00bce7cde8a1666a95672947d5aa47`<br>
Remote: `https://github.com/yuzaiakira/OpenKline.git`

## Decision

**NO-GO for public visibility and publication.** The repository-side launch
candidate is technically prepared and owner-reviewable, but the canonical
remote is not synchronized with the local Codex work, license/copyright
clearance is incomplete, and owner-only GitHub, API, external-browser/device,
accessibility, and publication gates remain open.

This phase performs no push, merge, force-push, history rewrite, visibility
change, license activation, npm publication, tag, or GitHub Release.

Status labels: **ENGINEERING COMPLETE**; **READY FOR OWNER REVIEW**;
**LEGAL REVIEW REQUIRED**; **SOURCE DISCLOSURE BLOCKED**;
**OWNER APPROVAL REQUIRED**; **PUBLICATION NOT AUTHORIZED**.

## 1. Git synchronization and safe procedure

The expected Phase 16.5.21 revision is present exactly. The checkout was clean
on `work` with no upstream configured. Read-only `git ls-remote origin HEAD
refs/heads/main refs/heads/work` succeeded and returned only:

```text
7afe51633625881155440a2ab5e8a3d08a4b5a54  HEAD
7afe51633625881155440a2ab5e8a3d08a4b5a54  refs/heads/main
```

There is no remote `work` branch visible. Comparing the local branch with the
remote `main` object shows `work` is 42 commits ahead and 0 commits behind;
the local Phase 16.5.16–16.5.21 history exists only in this checkout from the
remote’s perspective. No push permission was inferred from successful read
access, and no push was attempted. The owner must verify the private repository
and intended canonical remote account before synchronization.

That 42-commit count is the synchronization snapshot before Phase 16.5.22
local documentation commits. The Phase 16.5.23 starting checkout
`a39342bd789ef6af2b21ae8c37a034674a2400e2` is now 46 commits ahead of the same
remote object and remains unsynchronized; the extra commits are local
documentation closure only.

Safe owner-run synchronization procedure:

1. Confirm the canonical private repository, target branch, authorized account,
   and that the local `work` commits are the intended history.
2. Create a protected remote `work` branch or otherwise establish the approved
   review target without force-push. Do not merge into `main` automatically.
3. From a trusted maintainer checkout, run `git fetch origin --prune`, verify
   the exact local and remote SHAs, then push only the approved range with
   `git push origin work` (or the exact owner-approved refspec).
4. Verify the remote with `git ls-remote origin refs/heads/work`, inspect the
   GitHub commit list, required checks, branch protection, and repository
   history, then separately request any merge into `main`.
5. If authentication or authorization fails, stop and have the owner configure
   GitHub access; do not request or paste a token in chat and do not use
   force-push or history rewriting as a workaround.

## 2. Final public scope

The intended canonical repository contains all project-owned source and
engineering material: Core, React, Studio/Next.js, Widget, Research Execution,
tests, scripts, examples, and documentation. Source visibility is not an API
stability promise.

The initial npm scope remains `openkline` and `@openkline/react`. Studio/Next,
Widget, and Research Execution remain explicitly experimental or unsupported
public interfaces and do not receive alpha npm packages. Package boundaries
remain enforced by the existing root `files` list, React package boundary,
Studio separation check, and distribution checks. Paper trading is simulated;
the project provides no broker, credentials, real-money execution, market-data
entitlement, hosted service, or financial advice.

## 3. License decision gate

The former custom Source-Available policy is superseded, inactive, and not
adopted. Apache-2.0 remains the recommendation for eligible project-authored
content; MIT is the alternative. Neither has been selected or activated.

| Topic | Apache-2.0 | MIT | Recommendation |
| --- | --- | --- | --- |
| Commercial use, redistribution, modifications | Permitted with license/notice and modification obligations | Permitted with copyright/permission notice | Both satisfy the open-source goal |
| Patent protection | Express contributor patent license and termination language | No express patent grant | Prefer Apache-2.0 |
| Attribution | Preserve copyright, license, and applicable NOTICE text | Preserve copyright and permission notice | Review all redistributed paths |
| Warranty/liability | Broad disclaimer; no warranty or liability grant | Broad disclaimer; no warranty or liability grant | Counsel must confirm jurisdictional wording |
| Contributor obligations | License/NOTICE preservation and patent terms; add DCO/CLA only if approved | Copyright/permission preservation; contributor terms still require policy | Obtain contributor/assignment clearance first |
| Package distribution | Suitable for Core/React after metadata and notice review | Also suitable after the same review | Do not relicense dependencies |

Before adoption, the owner/legal reviewer must confirm the copyright holder,
copyright line, chain of title, contributor terms, patent/trademark position,
third-party notices, and exact scope. Only then may a separate authorized
change add a standard root `LICENSE`, verified `NOTICE`, and package metadata.
`LICENSE-APACHE-2.0.PROPOSED` remains inactive historical material.

## 4. Copyright and contributor checklist

The Phase 16.5.21 audit found Git identities `Akira Yuzai`, `Akira`, and
`Estanislao Falcón`, but Git metadata does not establish ownership. The owner
must obtain and retain:

- identity and authority of the copyright holder;
- employment, contractor, employer-assignment, and prior-work clearance;
- contributor permission, DCO/CLA decision, and treatment of historical
  contributions;
- review of AI-assisted development records where relevant to the owner’s
  provenance policy;
- ownership/redaction approval for five tracked PNG visual-evidence files;
- confirmation that no copied third-party source, market data, provider asset,
  branding, or generated artifact has incompatible terms;
- a path-specific third-party attribution/NOTICE decision for any redistributed
  Next.js/Studio material.

Until these records exist, status remains **LEGAL REVIEW REQUIRED**.

## 5. Public-visibility security gate

The Phase 16.5.21 full audit remains applicable because no source behavior or
tracked history was changed after it. Targeted review of the Phase 16.5.22
delta found only `README.md` and `docs/**` changes. A value-suppressing scan of
the added lines found zero private-key headers, AWS keys, GitHub/npm tokens, or
secret-assignment values.
The prior scan found no AWS, GitHub, npm, private-key, database-URL, or quoted
secret-assignment values; intentional token-pattern literals in audit/tests are
not credentials. No secret value is reproduced here.

Before visibility, the owner must independently review:

- all reachable Git history, repository files, attachments, logs, and Actions
  artifacts for credentials, PII, confidential URLs, and proprietary data;
- GitHub Secret Scanning and push protection, including historical scanning;
- Dependabot alerts and updates, CodeQL, private vulnerability reporting, and
  security-advisory settings;
- branch protection/rulesets, signed/verified commit policy, required checks,
  deletion/force-push restrictions, and release-environment permissions;
- pull-request workflows for least-privilege permissions, no secrets in
  untrusted jobs, no unsafe `pull_request_target` checkout, pinned action SHAs,
  bounded timeouts, and safe artifact retention.

If any credential or confidential material is confirmed, mark
**PUBLIC VISIBILITY BLOCKED**, revoke/rotate it, record incident response, and
stop the launch. A local clean scan is not an owner security approval.

## 6. API decision gate

The current public inventory remains 1,055 exports: Core 1,048 (including the
existing protected surface), React 7, and 101 internal Studio helpers kept out
of root exports. The protected baseline remains unchanged.

The only remaining owner decision is `Chart.setDrawingZIndex(id, zIndex)`:

- **Option A — accept 0.x contract:** approve it as experimental/supported,
  document finite-number validation, unknown/locked-drawing behavior, z-order,
  events, rendering, history, workspace/replay, and disposal semantics, then
  record owner approval and update the compatibility baseline in a separate
  reviewable change.
- **Option B — defer public support:** keep the implementation covered by
  internal tests, remove or isolate its public declaration through a
  compatibility-safe versioned boundary plan, and leave the protected baseline
  unchanged.

This phase chooses neither option and does not weaken `npm run api:check`.

## 7. Unpublished launch candidate

The provisional candidate is `openkline@0.1.0-alpha.1` plus
`@openkline/react@0.1.0-alpha.1`. The candidate is a local review artifact,
not a legally distributable release. `npm run preview:prepare` writes ignored
archives and a manifest under `artifacts/developer-preview/0.1.0-alpha.1/`;
`npm run preview:verify` installs only those archives and exercises Vanilla ESM,
TypeScript declarations, React SSR, Next App Router, and a browser chart.

Any candidate produced before future license/NOTICE/metadata approval must be
discarded and rebuilt at the approved release commit.

## 8. Verification record

The executable evidence below was collected at review commit
`f5a7388cd99acd5ea35025bf4211e00ab288024c`. The final documentation/audit
closure commit may have a different SHA; no runtime or package source changed
after the evidence commit.

| Check | Result | Evidence / interpretation |
| --- | --- | --- |
| `npm run typecheck` | PASS | Core and React TypeScript compile. |
| `npm test` | PASS | 462 passed, 0 failed, 0 skipped, 0 todo. |
| `npm run api:inventory` | PASS | 319 runtime + 736 type exports; baseline was not rewritten. |
| `npm run api:diagnostics` | PASS_ADDITIVE_REVIEW_REQUIRED | No removals/incompatible changes; `Chart.setDrawingZIndex(id, zIndex)` is the only changed exported declaration. |
| `npm run api:check` | FAIL (expected owner gate) | Baseline `4af4cc5e…`; no removals, but the Chart signature change requires Option A/B approval. |
| `npm run studio:check` | PASS | Studio/core boundary audited (160 core, 20 Studio files); Studio remains private. |
| `npm run package:smoke` | PASS | Installed root ESM tarball and imported it successfully. |
| `npm run package:portability` | PASS | Node v24.22.1/npm 11.9.0; zero Core/React runtime dependencies; workers present. |
| `npm run distribution:check` | PASS | 522 files; no problems; local checksum `eb02e96b…`. |
| `npm run stress:ci` | PASS | Node profile: 4,000 events, 40 advanced rounds, no timeout; browser profile: 16 interaction + 24 setDatafeed rounds, zero orphan/Canvas leaks. |
| `npm run preview:prepare` | PASS (local only) | Candidate manifest at `artifacts/developer-preview/0.1.0-alpha.1/`; Core SHA-256 `592d7e37…`, React SHA-256 `4e0a4267…`; license status remains pending owner approval. |
| `npm run preview:verify` | PASS with explicit local browser | Five lanes passed with `/usr/bin/chromium` 156.0.8078.79. The default managed-browser attempt was blocked by a missing Playwright executable. |
| `node scripts/consumer-preview-smoke.mjs` | BLOCKED then PASS with explicit browser | Managed-browser offline run was `BROWSER_UNAVAILABLE`; explicit system-Chromium offline and network-enabled retries passed all five lanes. |
| Relevant browser checks | PASS / historical-only boundaries | Local Chromium diagnostic: 103 expected, 17 skipped, 0 unexpected; React browser: 78 passed. Historical evidence is not reclassified as fresh; no physical-device, assistive-technology, or formal WCAG claim is made. |
| Root/Next `npm audit --json --include=dev` | PASS | Zero vulnerabilities in both audited trees. |
| `npm run release:readiness` | NOT READY | Summary at `artifacts/release-readiness/2026-11-17T19-50-22-194Z/summary.json`; repository/API, managed-browser, consumer-cache, legal, external, and authorization gates remain open. |

Historical managed-browser evidence is not fresh Phase 16.5.22 evidence. No
physical iOS/Android, NVDA, VoiceOver, TalkBack, or formal WCAG acceptance is
claimed here.

## 9. Exact launch sequence and stop gates

**Gate A** — `work` is synchronized and verified on the approved private remote.<br>
**Gate B** — owner accepts the repository disclosure/security review.<br>
**Gate C** — copyright, contributor, employment, generated-asset, and AI/provenance rights are cleared.<br>
**Gate D** — Apache-2.0 or another OSI-approved license is explicitly selected and legally cleared.<br>
**Gate E** — approved license, notices, and package metadata are adopted in a separate authorized change and packages are rebuilt.<br>
**Gate F** — the `Chart.setDrawingZIndex` contract decision is recorded and compatibility evidence reconciled.<br>
**Gate G** — current browser, accessibility, device, and preview limitations are accepted or resolved.<br>
**Gate H** — post-license package artifacts, checksums, consumers, and audits pass at the exact release commit.<br>
**Gate I** — the owner explicitly authorizes changing the existing canonical repository to public.<br>
**Gate J** — visibility changes in GitHub only after Gate I; verify security settings immediately afterward.<br>
**Gate K** — a separate owner authorization is required before npm publication, release tags, or GitHub Releases.

Any failed or missing prerequisite is a hard stop. This phase does not execute
any gated action.

## Owner action summary

1. Confirm the canonical remote and authorize a non-force `work` synchronization.
2. Complete security/provenance and legal/copyright review.
3. Select and legally adopt Apache-2.0 or MIT in a separate change.
4. Decide Option A or B for `Chart.setDrawingZIndex`.
5. Configure GitHub security/branch rules and obtain external browser,
   accessibility, device, and visual evidence.
6. Rebuild and reverify packages after approved metadata changes.
7. Explicitly authorize visibility, then separately authorize npm/tag/release
   actions.

**Recommendation: NO-GO.** Engineering is ready for owner review; public
visibility and publication are not authorized.
