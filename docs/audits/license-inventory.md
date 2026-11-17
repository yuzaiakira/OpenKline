# Third-party license and attribution inventory

Audit date: 2026-11-17 (UTC execution environment)

Status: **Inventory generated and reviewed for metadata; project license
selection and legal review remain open.** Phase 16.5.21 supersedes the former
custom Source-Available direction and recommends Apache-2.0 for project-authored
work; no license is active. This inventory is evidence for review,
not a legal opinion and not a substitute for reviewing the license text and
notice obligations of each dependency.

The machine-readable source is
[`license-inventory.json`](./license-inventory.json). It is derived from the
tracked `package-lock.json` and
`examples/nextjs-app-router/package-lock.json` using
`node scripts/generate-license-inventory.mjs`.

## Repository-authored material

The repository contains TypeScript source, Markdown documentation, tests, and
plain HTML/JavaScript examples. The tracked asset scan found five PNG files
under `docs/reports/evidence/phase-16-4-4/`; these are generated visual-test
evidence and are not included in either candidate package. No tracked fonts,
icons, audio, video, WASM, or copied third-party source was identified. Git
history contains 509 reachable commits and the identities `Akira Yuzai`, `Akira`, and
`Estanislao Falcón`; identity normalization, copyright ownership, employment,
and assignment are not proven by Git metadata.

No root `LICENSE`, `NOTICE`, `COPYING`, or `PATENTS` file currently exists.
The former custom source-available policy is superseded and inactive; see
[`docs/legal/openkline-source-available-license-proposal.md`](../legal/openkline-source-available-license-proposal.md)
for historical context and the [Phase 16.5.21 Apache-v-MIT decision](../legal/phase-16-5-21-open-source-license-decision.md)
for the current recommendation. The old policy is not effective, is not
OSI-approved, and has no project-assigned SPDX identifier.
`LICENSE-APACHE-2.0.PROPOSED` is historical draft material, not an active
license. No effective package license has been asserted.

## Package scope

| Source | Entries | Role | Included in root `openkline` tarball |
| --- | ---: | --- | --- |
| `package-lock.json` | 14 | Root development/build/test tree | No; root package has no runtime dependencies |
| `examples/nextjs-app-router/package-lock.json` | 54 | Example consumer and Next.js production tree | No; example is private and separate |
| Root `package.json` | 0 production dependencies | Published core package candidate | The package itself is pending license approval |
| `packages/react/package.json` | Peer dependencies only | Separate React binding candidate | Not packed by root package; publication is not approved |

The root lockfile records SPDX-like metadata for all 14 entries:

- Apache-2.0: `@playwright/test`, `playwright`, `playwright-core`,
  `typescript`.
- MPL-2.0: `@axe-core/playwright`, `axe-core`.
- MIT: `@types/node`, `@types/react`, `@types/react-dom`, `csstype`, `react`,
  `react-dom`, `scheduler`, `undici-types`.

The previous Phase 16.5.16 review cited 68 entries. The current lockfiles
contain 70 entries: 14 root development entries, 54 external Next.js example
entries, and two local workspace entries. The inventory was regenerated for
this phase so the two direct accessibility test packages (`@axe-core/playwright`
and `axe-core`, both MPL-2.0) are recorded with their lockfile provenance.
The Next.js example lockfile includes MIT, Apache-2.0, BSD-3-Clause, ISC,
0BSD, CC-BY-4.0, and LGPL-3.0-or-later metadata. The LGPL entries are
`@img/sharp-libvips-*`; combined metadata also appears for platform-specific
`@img/sharp-*` packages. They are part of the private example dependency tree,
not the root package tarball, but their redistribution and notice obligations
must be reviewed if the example is distributed.

The local `openkline` and `@openkline/react` file dependencies have no license
metadata and are marked `pending-project-license` in the machine-readable
inventory. They are project components, not third-party code.

## Evidence and obligations

Every registry package entry has a resolved npm registry tarball URL and an
integrity hash in the lockfile. The inventory records both fields. The package
manifest `license` fields are not treated as sufficient legal evidence; the
actual license text and required notices should be checked before a public
preview.

The current `npm pack --dry-run` result contains 522 Core files (618,395
bytes packed; 3,641,028 bytes unpacked) and 5 React files (6,521 bytes packed;
29,359 bytes unpacked). The Core archive contains only `README.md`, `dist/`,
and `package.json`; the React archive contains only `dist/` and
`package.json`. Neither archive contains dependency tarballs, `node_modules`,
fonts, images, credentials, `LICENSE`, `NOTICE`, or other notice material. No
third-party notice is activated here because the project license and required
legal notice content remain unapproved.

## Phase 5.2 package recheck

`npm run package:audit` reproducibly checks both intended public package
archives. It verifies the root `openkline` archive contains only `dist/`,
`README.md`, and `package.json`; the React archive contains only `dist/` and
`package.json`; neither package has runtime or bundled dependencies; and both
root exports expose ESM plus declarations. It deliberately requires the
`license` manifest field to remain absent while owner approval is pending.

The local `0.1.0-alpha.1` candidate generator changes only staging-manifest
versions and the React peer range inside ignored review tarballs. It carries
the same pending-license status and is not evidence of a distributable
license. The generator records SHA-256 checksums and archive paths in its local
manifest, which must be reviewed again after legal approval.

## Open items

1. Obtain owner/legal confirmation of project copyright, counsel-approved final
   source-available terms, their OSI-license compatibility disclosures, and
   the commercial-exception process.
2. Verify historical contributions, employment/assignment obligations, and
   any source or asset provenance not visible in the current tracked tree.
3. Review the actual license texts and notices for all dependencies intended
   for redistribution, especially `CC-BY-4.0` and LGPL-3.0-or-later packages
   in the private Next.js example tree.
4. Add only verified notices and package license metadata after approval.
5. Re-run the inventory and clean package checks before publishing a preview.
