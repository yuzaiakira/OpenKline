# Phase 16.5.21 — Publication security, history, and provenance audit

Audit date: 2026-11-17 (UTC execution environment). The initial reviewed
checkout was `work` at `56d10e80acfbc2c1756beccc60a6e735d06d702c`; the final
reviewed checkout is `work` at `7dcce596bb7075a21c9cd49ab0d2f765596965bd`.
Protected API baseline: `4af4cc5e6d00bce7cde8a1666a95672947d5aa47`.

Status: **NO CONFIRMED SECRET FOUND; OWNER-CONTROLLED DISCLOSURE REVIEW STILL
REQUIRED.** The scan does not authorize public visibility. No history rewrite
was performed or is permitted by this phase.

## Current-tree and reachable-history checks

The audit covered tracked paths, reachable Git history (513 commits reachable
from the final checkout/ref; 509 existed before the Phase 16.5.21 commits), lockfiles, package manifests, ignored build and
test outputs, workflows, scripts, examples, documentation, and binary assets.
Pattern scans were performed without printing matched values for:

- AWS access-key signatures;
- GitHub token prefixes (`ghp_`, `gho_`, `ghu_`, `ghs_`, `ghr_`, and
  `github_pat_`);
- npm token prefixes;
- PEM/private-key headers;
- MongoDB, PostgreSQL, MySQL, and Redis connection URLs; and
- quoted API-key, access-token, client-secret, password, or secret assignments.

The result was zero credential **values** in the current tree and zero matching
secret diffs in reachable history. The final documentation intentionally names
GitHub-token prefixes in this audit, and the validator/test suite contains
regex literals for the same prefixes; these are pattern definitions, not token
values. The current tree contains no `.env`, credential, private-key, dump, or
customer-named tracked path. No credential was confirmed or exposed, so no
rotation/revocation action is triggered by this scan.

This is not a substitute for GitHub Secret Scanning, push protection, or an
owner-controlled historical scan after repository visibility is changed. If
those controls find a credential, treat it as compromised, revoke/rotate it,
remove it from active systems, and stop publication until the owner records
the incident response.

## Assets, generated output, and local paths

- Five tracked PNGs exist under `docs/reports/evidence/phase-16-4-4/`. They are
  historical visual-test evidence and are not in either npm archive. Owner
  review must confirm screenshot ownership, redaction, and any third-party
  branding before public visibility.
- No tracked fonts, audio, video, WASM, archives, or copied third-party source
  were identified. Ignored `dist/`, `test-dist/`, `artifacts/`, caches, and
  `node_modules/` are generated/local and must stay untracked.
- Historical evidence contains executor paths and the legacy host verification
  helper contains an old machine-path fallback. These are not credentials, but
  they are disclosure hygiene findings. The public-repository transition plan
  requires replacing machine-specific paths with repository-relative or
  documented placeholders before changing visibility; old evidence must remain
  labeled historical rather than silently rewritten.
- Git author metadata contains three identities (`Akira Yuzai`, `Akira`, and
  `Estanislao Falcón`) across 509 reachable commits. Git metadata is not proof
  of copyright, employment, assignment, or authority to license. Do not infer
  ownership from it; obtain chain-of-title and contributor review.

## Provenance and disclosure findings

No copied third-party source was found by the tracked-tree review, but absence
of a match is not a provenance warranty. Before publication, the owner/legal
review must confirm repository history, employer/contractor assignments,
contributor permissions, generated screenshots, data-provider examples, and
brand/trademark usage. External URLs and provider examples must be tested for
license/terms-of-use compatibility; no private endpoint or credential may be
included.

The 70-entry lockfile inventory is metadata evidence, not a legal conclusion:
14 root development entries, 54 Next/example entries, and two local workspace
rows. The Core and React archives contain no runtime or bundled dependencies.
Next/example dependencies include CC-BY-4.0 and LGPL-related rows; they remain
third-party and must not be relicensed under Apache-2.0. Review actual license
texts and notices before distributing the example tree.

## Owner gate

`SOURCE DISCLOSURE BLOCKED` is **not triggered by a confirmed secret in this
audit**, but public visibility remains unauthorized. The owner must complete
GitHub secret scanning/history review, path/screenshot redaction, provenance
and legal review, and the transition checklist before publishing the
repository.
