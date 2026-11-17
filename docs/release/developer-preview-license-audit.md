# Developer Preview license audit

Audit date: 2026-11-17
Status: **HISTORICAL / SUPERSEDED by Phase 16.5.21; no license was activated.**

The former custom Source-Available direction is **SUPERSEDED, INACTIVE, AND
NOT ADOPTED**. Use the [Phase 16.5.21 Apache-v-MIT decision](../legal/phase-16-5-21-open-source-license-decision.md)
for the current recommendation. This audit remains a historical package-scope
record and does not authorize distribution.

The previous Phase 16.5.19 audit was dated 2026-11-10. Phase 16.5.20 refresh:
the current owner/counsel dossier is
[`docs/legal/phase-16-5-20-source-available-owner-decision-dossier.md`](../legal/phase-16-5-20-source-available-owner-decision-dossier.md),
and the package-scope review is the [proposed NOTICE manifest](../legal/phase-16-5-20-proposed-notice-manifest.md).
Neither document is an effective license or notice.

This is a distribution and metadata review, not a legal opinion. It records the
lockfile evidence used for the Phase 16.5.17 package rehearsal. The machine
readable inventory is [`docs/audits/license-inventory.json`](../audits/license-inventory.json)
and is validated with `node scripts/validate-license-inventory.mjs`.

## Scope and dependency graph

The proposed preview has two packages: `openkline` and `@openkline/react`.
The Core package declares **zero runtime dependencies**. React declares peer
dependencies on `openkline: ^0.1.0` and `react: >=18`; it does not bundle React,
React DOM, or any other dependency. The root package tarball and the React
tarball contain no `node_modules` or bundled dependency archives.

The refreshed inventory contains **70 entries**:

| Scope | Entries | Interpretation |
| --- | ---: | --- |
| Root development lockfile | 14 | Eight direct development packages and their transitive entries; none ship in the Core tarball. |
| Next.js example lockfile | 54 | Private example/Studio consumer tree; none ship in either preview tarball. |
| Local workspace packages | 2 | `openkline` and `@openkline/react`; project license is pending. |

The previous review reported 68 entries. Two direct accessibility-test
packages were present in the current root lockfile but absent from that older
inventory: `@axe-core/playwright@4.10.2` and `axe-core@4.10.3`, both marked
`MPL-2.0`. Regenerating the inventory corrected the drift and the validator now
passes with 70 entries.

## License metadata findings

The current lockfile metadata includes MIT, Apache-2.0, MPL-2.0, BSD-3-Clause,
ISC, 0BSD, CC-BY-4.0, and LGPL-3.0-or-later identifiers. The root development
tree includes MIT, Apache-2.0, and MPL-2.0 metadata only. The Next.js example
tree includes the CC-BY-4.0 package and the `@img/sharp-libvips-*`
LGPL-3.0-or-later packages, plus platform-specific combined Apache/LGPL/MIT
metadata. Those packages are outside the selected tarballs, but their notices
and redistribution terms must be reviewed before the private example is ever
distributed.

The two local workspace entries have no license identifier and remain marked
`pending-project-license`. The repository has no effective root `LICENSE`,
`NOTICE`, `COPYING`, or `PATENTS` file. The former custom source-available terms
are superseded historical material, are not OSI-approved, have no assigned SPDX
identifier, and have not been activated in either package manifest. They must
not be used as permission to publish or redistribute the packages; use the
Phase 16.5.21 Apache-v-MIT decision instead.

## Distribution consequences

The package audits verified that no third-party code or dependency archive is
inside the Core or React tarball. Therefore the lockfile entries are not, by
themselves, shipped dependency notices for this preview. If a future build
bundles a dependency, or if the private Next.js example is redistributed, the
actual license text, attribution, and any copyleft or notice obligations must
be re-audited from the selected artifacts.

No package `license` field, `LICENSE`, or `NOTICE` file was added in this phase.
Adding one requires written owner approval and legal review of the proposed
terms, copyright provenance, contributor/assignment history, and third-party
notice set. Publication and redistribution remain unauthorized.

## Required owner decisions

1. Adopt or replace the proposed project license after qualified legal review.
2. Approve effective package metadata and the exact notices to distribute.
3. Confirm whether the private Next.js/Studio example will ever be distributed
   and, if so, complete its CC-BY/LGPL attribution review.
4. Re-run the inventory and package-content checks after those decisions and
   before any preview publication.
