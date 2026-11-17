# Phase 16.5.21 — Public repository transition plan

This plan prepares a single canonical public GitHub repository. It is an
owner-review plan only: it does not change repository visibility, publish npm
packages, create tags/releases, or activate a license.

## Ordered gates

1. Record the owner decision to replace the custom Source-Available direction
   with an OSI-approved project license; Apache-2.0 is recommended and MIT is
   the documented alternative.
2. Obtain counsel review of chain of title, contributor/employer assignments,
   patents, trademarks, privacy/data rights, export issues, and third-party
   notices. Preserve the old proposal as inactive historical material.
3. Complete the current-tree and reachable-history secret scan, then run
   GitHub Secret Scanning and push protection in the owner-controlled account.
   Revoke/rotate any confirmed credential before proceeding.
4. Review screenshots, examples, provider names/URLs, generated artifacts,
   machine paths, copied snippets, and all non-source assets. Remove or redact
   only with an owner-approved record; do not rewrite Git history silently.
5. Confirm the 70-entry lockfile inventory and actual license texts. Prepare
   path-specific attribution/NOTICE content for anything redistributed; do not
   relicense dependencies.
6. Approve the public monorepo classification in
   [`public-monorepo-surface.md`](../architecture/public-monorepo-surface.md).
   Keep `openkline` and `@openkline/react` as the initial npm scope; label
   Studio/Next, Widget, and Research Execution experimental/internal.
7. Approve the 1,055-export public API contract (Core 1,048, React 7), decide
   the additive `Chart.setDrawingZIndex` contract, and preserve the protected
   baseline unless the owner explicitly approves a versioned change.
8. Add the standard root `LICENSE` and any verified `NOTICE` only after steps
   1–5. Add matching SPDX/package metadata to both package manifests, then
   regenerate package and API evidence at the exact release commit.
9. Update README, CONTRIBUTING, SECURITY, SUPPORT, CODE_OF_CONDUCT, templates,
   architecture, setup, testing, release, and experimental-API documentation.
10. Configure the GitHub repository: default branch, branch protection, signed
    or verified commits if required, required status checks, Dependabot,
    secret scanning/push protection, CodeQL, private vulnerability reporting,
    and release permissions. These are owner/admin actions, not repository-file
    changes performed here.
11. Harden Actions for public untrusted PRs: least-privilege `permissions`,
    pinned action SHAs, no secrets in `pull_request` jobs, no
    `pull_request_target` checkout of untrusted code, dependency caching with
    safe keys, timeouts, and artifact retention. Review the existing WebKit
    workflow against this policy.
12. Enable npm trusted publishing/provenance for the approved packages, use a
    protected release environment, and record the exact package checksums.
13. Run the full engineering matrix: build/typecheck, 462 Node tests, API
    inventory/diagnostics, package audit/portability/smoke/distribution,
    consumer rehearsal, Studio separation, dependency audits, stress and
    release-readiness. Distinguish historical browser evidence from fresh
    runs.
14. Complete external CI WebKit/Studio confirmation, physical-device checks,
    formal accessibility/assistive-technology review, and approved visual
    baselines. A local system browser is diagnostic evidence only.
15. Have the owner sign the publication record: repository visibility,
    release commit, package names/versions, tag, GitHub release notes, npm
    scope/access, rollback/deprecation owner, and incident contact.
16. Change repository visibility in GitHub, verify branch protection and
    scanning, then perform a dry-run release from the exact approved commit.
17. Publish packages/releases only after the owner rechecks all gates. Record
    provenance attestations, checksums, notices, and rollback instructions.

## Current non-authorizations

No root `LICENSE` or `NOTICE` exists; package `license` fields remain absent;
the historical `LICENSE-APACHE-2.0.PROPOSED` is not active; no npm package,
tag, GitHub release, visibility change, or API baseline rewrite is authorized.
