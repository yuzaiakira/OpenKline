# OpenKline — Phase 16.5.23

## NO-GO blocker resolution and private synchronization readiness

Review date: 2026-11-18 (Asia/Tehran)  
Evidence checkout: `a39342bd789ef6af2b21ae8c37a034674a2400e2`  
Branch: `work`  
Remote under review: `origin` → `https://github.com/yuzaiakira/OpenKline.git`  
Remote baseline observed: `origin/main` → `7afe51633625881155440a2ab5e8a3d08a4b5a54`  
API baseline: `4af4cc5e6d00bce7cde8a1666a95672947d5aa47`

## Decision

**NO-GO for publication, visibility change, npm publication, tagging, release, or
push.** Engineering preparation is complete enough for an owner-controlled
review, but source disclosure, legal, repository-administration, external-CI,
and release-authorization gates remain open. No push, merge, force-push, history
rewrite, visibility change, license activation, package metadata activation,
tag, release, or npm publication was performed in this phase.

`SOURCE DISCLOSURE BLOCKED` is a precautionary compound owner gate. It does not
mean that a credential was found. The current and local-object scans below found
no confirmed credential value, while several disclosure and chain-of-title
questions cannot be answered by repository engineering alone.

## Exact Git state and pending range

At the Phase 16.5.23 starting checkout:

| Check | Result |
| --- | --- |
| Branch and SHA | `work` at `a39342bd789ef6af2b21ae8c37a034674a2400e2` |
| Upstream | none (`git rev-parse @{u}` fails) |
| Visible remote refs | `origin/HEAD` and `origin/main` only; both at `7afe51633625881155440a2ab5e8a3d08a4b5a54` |
| Divergence | `0` behind / `46` ahead (`git rev-list --left-right --count 7afe51633625881155440a2ab5e8a3d08a4b5a54..HEAD`) |
| Pending range | 46 linear commits, first `1b7f1f4`, last `a39342b`; no merge commits |
| Full-range size | 122 files, 5,708 insertions, 867 deletions |
| Working tree at start | clean |

The 46 commits are the complete local Phase 16.5.15–16.5.22 range. The range
was inspected in chronological order, including source, tests, package files,
workflows, audits, and handoff documents. The Phase 16.5.23 changes are
documentation and evidence bookkeeping only; no runtime or package behavior was
changed.

### Safe owner-controlled synchronization procedure

The following procedure is intentionally non-force and must be run only by the
owner after confirming the canonical private repository and account:

```sh
git fetch origin --prune
git status --short
git rev-parse HEAD
git ls-remote origin HEAD refs/heads/main refs/heads/work
git branch --show-current
git push origin work
git ls-remote origin refs/heads/work
```

The owner must stop if the remote URL, account, default branch, or expected
private visibility is not exact. A push is safe only as a new remote `work`
branch with a fast-forward from the verified local `work` tip; use no `--force`
or history rewrite. Merge/rebase to `main` is a separate, reviewed owner action
after CI and legal gates pass. Repository rules, secret scanning, push
protection, artifact retention, and branch protection must be checked in the
hosting UI before any visibility or publication decision.

### Local unreachable Git objects

`git fsck --full --no-reflogs --unreachable` reports 274 unreachable commits, 5
unreachable trees, and 6 unreachable blobs (270 unique unreachable commit
trees). They are not referenced by the current `work` ref, and no object was
deleted, rewritten, or repointed. Targeted value-suppressing scans over the 270
unique unreachable commit trees found zero private-key assignments, AWS key
patterns, GitHub token/PAT patterns, long npm tokens, connection URLs, or long
secret assignments. Historical absolute executor/cache paths are present,
however, and still require owner disclosure review. An ordinary push transfers
the reachable branch history, not these unreachable objects; the owner must
decide whether to preserve, quarantine, or separately archive them before any
public transition. This report does not authorize garbage collection or
history surgery.

## Source-disclosure blockers and exit criteria

| ID | Concrete identifier and location | Evidence and risk | Current state and owner exit action |
| --- | --- | --- | --- |
| SD-01 | Unreachable local object database; `git fsck` output above | 274 commits/5 trees/6 blobs are outside refs. They may contain superseded source, evidence, or metadata that an owner could later expose accidentally. | No engineering deletion is justified. Owner reviews the objects in a private clone/archive and records explicit retain/exclude/quarantine disposition. Exit: signed owner decision plus a clean, intentional ref set. |
| SD-02 | Credential/history scanning of the canonical hosting account and all intended refs/artifacts | Phase 21 reachable-history audit found no confirmed credential; Phase 23 targeted scans of unreachable objects found zero targeted credential patterns. GitHub Secret Scanning/push protection and provider-side history/artifact scans were not run here. | Unknown external-history risk remains. Owner runs provider scans and rotates/revokes immediately if a hit appears. Exit: clean scan evidence or documented incident response and replacement. |
| SD-03 | Historical machine paths in tracked reports, handoffs, scripts, and evidence logs | Tracked documentation includes `/home/agent/...`, `/workspace/...`, `/tmp/...`, Playwright cache paths, and an old machine-path fallback. No credential was shown, but host/user/cache disclosure can reveal PII or infrastructure details. | Active docs may be normalized in an owner-approved follow-up; historical evidence must not be silently rewritten. Exit: owner-approved path/log/artifact redaction decision and review of retained history. |
| SD-04 | Five tracked PNGs under `docs/reports/evidence/phase-16-4-4/` | The files are tracked and not included in the npm archives, but ownership, personal-data redaction, branding, and permission to republish are not evidenced. | No code fix. Owner confirms each file’s provenance/redaction or removes it through a separately authorized change. Exit: path-level sign-off or explicit exclusion. |
| SD-05 | Copyright, contributor, employment/contractor, and AI/provenance chain of title | Reachable history contains the names Akira Yuzai, Akira, and Estanislao Falcón. Git metadata is not proof of assignment, employment, contributor permission, or source provenance. | Legal/owner action only. Review contributor records, assignments, generated-code provenance, provider examples, screenshots, and branding. Exit: chain-of-title record for the complete intended tree. |
| SD-06 | Third-party provenance and notices in the dependency/example surface | The license inventory has 70 entries (14 root development, 54 Next/example, 2 local); the Next/example inventory includes CC-BY-4.0 and LGPL-related rows. Exact license texts, notices, and source obligations are not approved for publication. | Owner/legal scope review. Exit: exact dependency scope, notices/source obligations, and approved redistribution record. |
| SD-07 | Effective project license, NOTICE, and package metadata | Only inactive `LICENSE-APACHE-2.0.PROPOSED` exists; there is no effective root `LICENSE`/`NOTICE`/`COPYING`, and package manifests do not declare a license. | Deliberately not activated. Owner/counsel chooses Apache-2.0 or MIT and authorizes a separate adoption commit. Exit: approved license text, notices, package scope, and recorded authority. |
| SD-08 | Canonical remote and history synchronization | Local `work` is 46 commits ahead, has no upstream, and no remote `work` ref is visible. The canonical private account/visibility was not independently verified by this run. | Owner verifies URL/account/private state and performs the non-force procedure above. Exit: remote `work` matches the approved SHA and hosting controls are recorded. |
| SD-09 | GitHub workflow and repository-administration controls | `.github/workflows/webkit-compat.yml` uses least-privilege `contents: read`, but action references are floating `actions/checkout@v4` and `actions/upload-artifact@v4`; branch rules, secret scanning, CodeQL, and artifact retention were not admin-verified. | Owner/admin review or a separately approved hardening change. Exit: documented branch protection, scanning, permissions, action pinning policy, and artifact-retention decision. |

There is no confirmed secret in the current tree or the targeted local-object
scan. That negative result does not clear provider-side history, artifacts,
screenshots, contributor rights, or third-party obligations.

## Engineering resolution boundary

No reproducible runtime, type, package, or test defect requiring a source fix was
found in this phase. The safe engineering changes are limited to:

- correcting stale Phase 16.5.22 synchronization counts in the handoff,
  roadmap, owner record, README, and launch-candidate report (the current
  starting state is 46 ahead);
- recording this blocker analysis and owner decision surface; and
- refreshing `docs/audits/public-api-inventory.json` so `generatedFrom` is the
  evidence checkout `a39342bd789ef6af2b21ae8c37a034674a2400e2`.

No history cleanup, object deletion, source rewrite, feature work, license
activation, NOTICE creation, package metadata change, or API baseline rewrite
is included. Those actions would require owner/legal authority and could erase
provenance.

## License approval record (not an adoption)

The technical recommendation is Apache-2.0 for the intended source-available
monorepo, with MIT as the viable alternative. This is a recommendation only;
neither license is selected or active. The owner approval record must identify:

1. the legal authority and copyright holder(s);
2. every contributor/employer/contractor assignment and any generated-code or
   provider-example provenance;
3. patent-grant and patent-termination expectations (Apache-2.0) or the MIT
   alternative;
4. trademark/branding boundaries;
5. required third-party notices and source offers;
6. whether examples/Next/Studio/Widget/Research are included or remain
   internal; and
7. the exact adoption commit and legal status.

Do not add an effective `LICENSE`, `NOTICE`, or manifest `license` field until
the owner makes and records that decision.

## API owner decision: `Chart.setDrawingZIndex(id, zIndex)`

The API diagnostic is additive and currently reports
`PASS_ADDITIVE_REVIEW_REQUIRED`; the compatibility gate intentionally remains
an owner gate. The source has direct browser coverage in
`tests/browser/chart.spec.ts` (around line 734), implementation at
`src/chart.ts` (around line 1935), and engine validation at
`src/drawings/engine.ts` (around line 136). The coverage exercises ordering,
render changes, events, finite-value errors, unknown drawings, undo/redo,
locked drawings, workspace restore, replay read-only behavior, and disposal.

- **Option A — approve/document the additive 0.x API (recommended):** owner
  formally approves the signature, contract, baseline update, and release-note
  wording. This changes the public compatibility record but does not require a
  runtime rewrite.
- **Option B — defer the API:** keep the method implementation and tests local
  while excluding it from the public baseline until a later owner decision.

This report recommends Option A technically, but does not select it or rewrite
the baseline. The owner must record exactly one option and its effective commit.

## Canonical package scope

There is one canonical repository. The initial public npm surface is Core plus
React only. Studio, Widget, and Research remain experimental/internal until a
separate owner decision. This scope is not a license adoption or publication
authorization.

## Verification evidence

Fresh checks were run from the evidence checkout before documentation changes;
the source/runtime tree was unchanged by those checks.

| Gate | Result |
| --- | --- |
| Typecheck | PASS (`npm run typecheck`) |
| Node tests | PASS — 462 passed, 0 failed/skipped/todo |
| API inventory | PASS — 319 runtime exports and 736 type exports; `baselineWritten: false` |
| API diagnostics | `PASS_ADDITIVE_REVIEW_REQUIRED`; only the `Chart` additive signature is reported |
| API compatibility check | Expected owner-gate FAIL for the additive `Chart` signature; no removal/incompatible change |
| Studio boundary | PASS — 160 core files and 20 Studio files; Studio remains private |
| Package smoke | PASS — installed ESM root tarball |
| Package portability | PASS — zero runtime dependencies; workers present |
| Distribution check | PASS — 522 files; archive SHA `3bc512a20b43eadfecb38433a845d5db7110b7e5`; no problems |
| License inventory | PASS — 70 inventory entries; project license still pending approval |
| Dependency audit | PASS — root and Next audits report zero vulnerabilities |
| Independent installed consumers | PASS offline and online with explicit `/usr/bin/chromium` 156.0.8078.79 across vanilla ESM, TypeScript, React SSR, Next App Router, and browser-chart lanes |
| Managed browser | BLOCKED — the default managed Playwright browser executable is unavailable |
| Physical devices, screen readers, WCAG, and visual baselines | Not claimed; no such evidence was available |

The browser evidence inherited from Phase 16.5.22 is source-equivalent because
Phase 16.5.23 made no runtime change. It does not remove the managed-browser
blocker or create physical-device/accessibility evidence.

The post-commit `npm run release:readiness` run at commit
`f69f4d45bbb21b8e601642754e34ef11d7caf377` completed with exit code 2 and
status **NOT READY**. Its complete machine-readable evidence is
`artifacts/release-readiness/2026-11-17T20-49-17-396Z/summary.json`. The
repository gate failed because the branch is `work`, has no upstream, and has
no local `origin/main`; the API compatibility gate failed only for the known
additive owner decision; typecheck, unit/integration (462), Chromium diagnostic,
React browser, Canvas benchmark, package portability, distribution, package
smoke, trusted-browser evidence, license inventory, root audit, Next audit, and
Next production build passed. Consumer smoke was blocked by the managed-browser
requirement, managed-browser compatibility failed because its executable is
unavailable, and effective-license, third-party notices, accessibility, visual
baselines, physical devices, and release authorization remain owner/legal or
external gates.

## Minimum owner actions before any GO decision

1. Verify the canonical private remote, account, default branch, and intended
   visibility; inspect and disposition unreachable local objects.
2. Run provider-side secret scanning/history/artifact checks and remediate any
   hit before synchronization.
3. Approve contributor/copyright/provenance chain of title, screenshots, paths,
   branding, and third-party notices.
4. Choose and explicitly adopt Apache-2.0 or MIT, including NOTICE/package
   scope, in a separately authorized change.
5. Record API Option A or B and the compatibility-baseline decision.
6. Verify branch protection, secret scanning, action pinning policy, CodeQL,
   artifact retention, external CI, and managed-browser/device gates.
7. Only after those actions, create the approved remote `work` branch with a
   non-force push; visibility, merge, tag, release, and npm publication remain
   separate owner decisions.

Until these actions are evidenced, the correct release status is **NO-GO** and
the engineering preparation stops here.
