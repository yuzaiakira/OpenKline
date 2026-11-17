# OpenKline — Phase 16.5.21
# Unified Open-Source Monorepo Conversion & Pre-Publication Audit

Review date: 2026-11-17 (UTC execution environment; client timezone is
Asia/Tehran)<br>
Repository: `yuzaiakira/OpenKline`<br>
Working branch: `work`<br>
Starting source revision: `56d10e80acfbc2c1756beccc60a6e735d06d702c`<br>
Final engineering evidence revision: `ea1a1d5d4000842a5b82c412b1954cde4ed125c6`<br>
Protected API baseline: `4af4cc5e6d00bce7cde8a1666a95672947d5aa47`<br>
Reachable history reviewed: 513 commits (509 before the Phase 16.5.21 commits)<br>

## Executive status

| Status | Meaning in this phase |
| --- | --- |
| **ENGINEERING COMPLETE** | Repository-side audit, documentation, community templates, workflow read permission/path coverage, and transition plan are complete. |
| **READY FOR OWNER REVIEW** | The technical and disclosure package is ready for the owner to review; this is not publication authorization. |
| **LEGAL REVIEW REQUIRED** | Apache-2.0 is recommended over MIT for project-authored work, but chain of title, exact copyright statement, patent/trademark position, and third-party notices are unresolved. |
| **SOURCE DISCLOSURE BLOCKED** | **NO CONFIRMED CREDENTIAL FOUND in this audit.** Owner-controlled GitHub Secret Scanning/history review, screenshot/path redaction, and provenance review remain mandatory before visibility. |
| **OWNER APPROVAL REQUIRED** | License choice/adoption, additive API contract, public classifications, GitHub settings, package scope/version, and release authorization remain open. |
| **PUBLICATION NOT AUTHORIZED** | No visibility change, npm publish, tag, release, root license activation, package metadata change, or history rewrite was performed or authorized. |

The owner’s new policy requires one genuinely open-source canonical GitHub
repository. It supersedes the Phase 16.5.20 custom Source-Available direction.
That former proposal and its restrictions are **SUPERSEDED, INACTIVE, AND NOT
ADOPTED**; they remain only as historical records. Apache-2.0 is the current
recommendation, with MIT as a documented alternative. Neither is active.

## Scope and architecture decision

The complete source tree is prepared for one public repository, with explicit
classification rather than accidental package exposure:

- Core `src/` is the supported framework-independent chart/analysis engine and
  remains the `openkline` candidate. The protected contract is 1,048 Core
  exports.
- `packages/react/` is the supported adapter and remains the `@openkline/react`
  candidate with seven protected exports. The combined public inventory is
  1,055 exports (319 runtime, 736 type).
- `src/studio/`, `src/studio-entry.ts`, and `examples/nextjs-app-router/` are
  public experimental/internal Studio/Next application source. The 101 private
  Studio helpers remain out of the Core archive. No Studio alpha package is
  proposed.
- `src/widget/` and its examples/tests are public experimental embedded UI
  source, not a separate alpha package.
- `src/research-execution/`, optimization, paper-trading, and portfolio-
  backtesting surfaces are public experimental/research source. Paper trading
  is simulated; no broker, credentials, real-money execution, market-data
  entitlement, hosted service, or financial advice is supplied.
- `examples/`, `tests/`, `scripts/`, `docker/`, `.github/`, and `docs/` are
  public examples, engineering support, and documentation surfaces. They are
  not automatically runtime API or package contents.

The classification and boundary rules are in
[`docs/architecture/public-monorepo-surface.md`](../architecture/public-monorepo-surface.md).

## License recommendation and non-adoption

Apache-2.0 is recommended for project-authored source and documentation because
it is OSI-approved, SPDX-identifiable, permissive, and includes an express
patent license. MIT remains a valid permissive alternative with shorter text,
but no express patent grant. Both require notice preservation, do not grant
trademark rights, and do not solve ownership or third-party compatibility.

The adoption gate is intentionally incomplete:

- no root `LICENSE` or `NOTICE` was created or activated;
- `LICENSE-APACHE-2.0.PROPOSED` remains an unactivated historical draft;
- root and React package `license` fields remain absent;
- no copyright holder/date, patent/trademark statement, contributor agreement,
  or legal exception was invented;
- third-party dependencies retain their own licenses and are not relicensed;
- the initial npm scope remains only `openkline` and `@openkline/react`.

The exact owner/counsel decisions are in
[`docs/legal/phase-16-5-21-open-source-license-decision.md`](../legal/phase-16-5-21-open-source-license-decision.md).

## Security, secrets, and disclosure audit

The current tree, lockfiles, manifests, ignored build/test output, workflows,
scripts, examples, docs, binary assets, and reachable Git history were reviewed
without printing matched values. Scans covered AWS access-key signatures,
GitHub/npm token prefixes, private-key headers, database connection URLs, and
quoted API-key/access-token/client-secret/password/secret assignments.

Results (with intentional pattern literals in this audit and the validator
classified separately from credential values):

- zero credential values in the current tree;
- zero matching secret diffs in reachable history;
- two GitHub-token-pattern history hits, both validator/test regex literals,
  not token values;
- no tracked `.env`, credential, private-key, dump, backup, or customer-named
  path;
- no confirmed credential requiring rotation or revocation from this audit.

This result is not a substitute for owner-controlled GitHub Secret Scanning,
push protection, and historical scanning after visibility changes. A confirmed
credential must be treated as compromised, revoked/rotated, removed from active
systems, and publication stopped until incident response is recorded.

The tracked asset scan found five PNG visual-evidence files under
`docs/reports/evidence/phase-16-4-4/`; no tracked fonts, audio, video, WASM,
archives, or copied third-party source were identified. Historical evidence
contains executor paths and one legacy host-verification helper previously
contained a machine-specific Git path. The helper now accepts an optional
`OPENKLINE_PRIMARY_GITDIR` value instead of embedding that path; historical
reports remain labeled evidence and must be redacted/replaced with approved
placeholders before visibility if the owner considers those paths sensitive.

Git history contains the identities `Akira Yuzai`, `Akira`, and `Estanislao
Falcón` across 509 reachable commits. Git metadata is not proof of copyright,
employment, assignment, or authority. Owner/legal chain-of-title review is
required; no ownership was inferred.

Full findings and scan limitations are in
[`docs/audits/phase-16-5-21-publication-security-and-provenance-audit.md`](../audits/phase-16-5-21-publication-security-and-provenance-audit.md).

## Third-party licensing and assets

`docs/audits/license-inventory.json` contains 70 lockfile/workspace rows:

- 14 root development/build/test entries;
- 54 Next.js example entries;
- two local workspace rows (`openkline` and `@openkline/react`) with pending
  project-license status.

The Core and React package archives contain no runtime or bundled dependencies.
The Next/example tree includes CC-BY-4.0 and LGPL-3.0-or-later metadata, along
with MIT, Apache-2.0, BSD-3-Clause, ISC, 0BSD, and other rows. These remain
third-party terms. Actual license texts, path-specific notices, screenshot
ownership, provider terms, and any future Studio redistribution require legal
review before distribution. The inventory validates successfully but is not a
legal conclusion.

## Public API contract

The current public inventory is 1,055 exports (Core 1,048; React 7; 319 runtime
and 736 type). `npm run api:inventory` reports the inventory without rewriting
the protected baseline, and `npm run api:diagnostics` reports an additive review
with no removals or incompatibilities. `Chart.setDrawingZIndex(id, zIndex)` is
fully covered for finite/invalid values, unknown and locked drawings,
ordering/hit testing, history, workspace/replay, events, rendering, and
disposal, but its additive adoption remains **OWNER APPROVAL REQUIRED**. The
baseline was not rewritten and the strict compatibility check is expected to
fail until the owner decides the additive contract.

## Community and GitHub readiness

This phase adds/updates `SUPPORT.md`, issue templates, a pull-request template,
README, CONTRIBUTING, SECURITY, CODE_OF_CONDUCT, architecture, legal, audit,
handoff, roadmap, and transition documents. The WebKit workflow now declares
`contents: read` and watches React/browser selector/config paths in addition to
its existing widget paths. It still uses version tags for actions; the owner
must pin action SHAs, enable required checks, Dependabot, secret scanning/push
protection, CodeQL, private vulnerability reporting, branch protection, and
least-privilege release environments in GitHub administration. No admin setting
or secret was changed here.

The public transition plan covers branch/default-branch protection, untrusted
PR handling, npm provenance/trusted publishing, release environments,
rollback, visibility sequencing, and owner signatures. No `CODEOWNERS` file was
invented because the authorized owners are not established by Git metadata.

## Engineering verification

Fresh repository-side checks for this phase (source behavior was unchanged)
include:

| Check | Result | Evidence/qualification |
| --- | --- | --- |
| `npm run typecheck` | PASS | Core and React TypeScript compile |
| `npm test` | PASS | 462/462 tests, no skipped/todo |
| `npm run api:inventory` | PASS | 1,055 exports; baseline not rewritten |
| `npm run api:diagnostics` | PASS | Additive review; no removals/incompatibilities |
| `npm run api:check` | EXPECTED OWNER-GATE FAIL | Additive `Chart.setDrawingZIndex` still awaits owner approval |
| `npm run studio:check` | PASS | 160 Core files; 20 Studio files; no React/Next leakage |
| `npm run package:audit` | PASS | Core 522 files/618,784 packed bytes; React 5/6,521; license pending |
| `npm run package:portability` | PASS | Package boundary and export portability |
| `npm run package:smoke` | PASS | Installed package smoke |
| `npm run distribution:check` | PASS | 522 files; SHA `26bcf1e4ecaea54d667b40305538529e04921adc` |
| `node scripts/validate-license-inventory.mjs` | PASS | 70 rows |
| root `npm audit --include=dev` | PASS | 0 vulnerabilities |
| Next example audit | PASS | 0 vulnerabilities; Next 16.4.6 |
| Next production build | PASS | Example build |
| `npm run release:readiness` | NOT READY | Branch/upstream, API owner, consumer offline cache, managed-browser, legal, external, and release gates remain |

The final readiness artifact was generated at the evidence revision above at
`artifacts/release-readiness/2026-11-17T19-16-37-822Z/summary.json` and reports
`NOT READY` as expected. Its old custom-license wording is superseded by this
report and the Phase 16.5.21 decision record. Historical Phase 16.5.19 browser evidence (standalone managed
Chromium 56/56 plus four conditional skips; React Chromium 78/78; standalone
compatibility 200/200 plus 40 skips; targeted React/Studio repeats 3/3) is
reused only because source behavior is unchanged. It is not a fresh browser or
physical-device run for Phase 16.5.21; external CI confirmation remains open.

## Remaining gates and exact owner actions

1. Approve Apache-2.0 or MIT after counsel/chain-of-title review; then add only
   standard, verified license/NOTICE text and matching package metadata.
2. Approve Core/React API scope and `Chart.setDrawingZIndex`, or explicitly
   defer it without rewriting the protected baseline.
3. Review and redact historical paths/screenshots/provider material as needed;
   preserve historical evidence and do not rewrite history.
4. Run owner-controlled GitHub Secret Scanning/push protection and review all
   reachable history; rotate/revoke any confirmed credential.
5. Verify actual third-party texts/notices, especially CC-BY/LGPL Next/example
   rows, and confirm which tree is redistributed.
6. Configure GitHub branch protection, Dependabot, CodeQL, private reporting,
   action SHA pinning, untrusted-PR permissions, and npm trusted publishing.
7. Complete external WebKit/Studio CI, physical Android/iOS, formal WCAG/
   assistive-technology, and owner-approved visual-baseline evidence.
8. Approve repository visibility, default branch/upstream synchronization,
   package versions/scopes, tag/release notes, rollback owner, and publication
   authorization. Only then perform the visibility transition and release.

## Final decision

Engineering preparation is complete and ready for review. The source is not
blocked by a confirmed credential from this audit, but public disclosure is
still gated by owner-controlled history scanning, provenance/legal approvals,
GitHub administration, external evidence, and explicit release authorization.
The repository remains private/unpublished in this task, with no effective
license and no publication permission.
