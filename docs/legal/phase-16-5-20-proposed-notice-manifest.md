# Phase 16.5.20 proposed NOTICE manifest

**PROPOSED — NOT AN EFFECTIVE NOTICE.** This is an owner/legal review
artifact, not a root `NOTICE`, package file, license grant, or redistribution
authorization. It must not be copied to `NOTICE` or packaged until the
copyright holder and qualified counsel approve the exact scope and texts.

Reviewed source: `4bbff1c2fc5044b07024541d1dd41cf682b5f4e6`<br>
Machine-readable component source:
[`docs/audits/license-inventory.json`](../audits/license-inventory.json),
validated with `node scripts/validate-license-inventory.mjs` (**70 entries**).

## Proposed Developer Preview package scope

The candidate scope is Core `openkline` plus the `@openkline/react` adapter.
The current dry-run archives contain no third-party dependency files, runtime
dependencies, bundled dependencies, `LICENSE`, `NOTICE`, or other copied
license text:

| Component | Exact version | Source/evidence | License identifier or evidence | Proposed distribution scope | Required attribution/notice | Verified license-text source | Review status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `openkline` project code | `0.1.0` | local workspace (`../..`); Core archive 522 files | `pending-project-license`; custom proposal v0.1 is not effective | Core package | Final OpenKline copyright holder, adopted license, and any approved project notice | No effective project text exists; [`openkline-source-available-license-proposal.md`](./openkline-source-available-license-proposal.md) is draft only | OWNER + LEGAL REVIEW REQUIRED |
| `@openkline/react` project code | `0.1.0` | local workspace (`../../packages/react`); React archive 5 files | `pending-project-license`; custom proposal v0.1 is not effective | React package | Same approved project notice and scope decision as Core | No effective project text exists; proposal is draft only | OWNER + LEGAL REVIEW REQUIRED |
| Core runtime dependency set | none | `package.json`, package audit, portability audit, npm pack dry-run | none shipped | Core package | No third-party runtime notice identified from the archive | Archive inspection; no dependency text present | VERIFIED TECHNICAL FACT; legal conclusion pending |
| React bundled runtime dependency set | none; `openkline` and `react` are peers | `packages/react/package.json`, package audit, npm pack dry-run | none bundled | React package | No bundled third-party notice identified from the archive; peer recipients retain their own obligations | Archive inspection; no dependency text present | VERIFIED TECHNICAL FACT; legal conclusion pending |

The exact archive evidence is **Core 522 files / 618,395 bytes packed** and
**React 5 files / 6,521 bytes packed**. The absence of bundled dependencies is
not a determination that a final project NOTICE is unnecessary; counsel and the
owner must decide project attribution and any notice required by the adopted
terms.

## Non-distributed inventory register

The following rows are in the validated lockfile inventory but are not copied
into the proposed Core/React archives. They are recorded so a future scope
change cannot silently omit review. Their `resolved` URL and integrity are the
exact values in the JSON inventory.

### Root development-only rows — excluded from both archives

| Component | Exact version | Source | License metadata | Distribution scope | Required notice if scope changes | Verified text source | Review status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `@axe-core/playwright` | 4.10.2 | npm registry tarball | MPL-2.0 | Root dev/test only | MPL-2.0 text and attribution if redistributed | Lockfile metadata; text not individually adopted | OUT OF SCOPE / REVIEW IF BUNDLED |
| `@playwright/test` | 1.64.1 | npm registry tarball | Apache-2.0 | Root dev/test only | Apache notice if redistributed | Lockfile metadata; text not individually adopted | OUT OF SCOPE |
| `@types/node` | 26.6.5 | npm registry tarball | MIT | Root dev only | MIT notice if redistributed | Lockfile metadata; text not individually adopted | OUT OF SCOPE |
| `@types/react` | 19.3.0 | npm registry tarball | MIT | Root dev only | MIT notice if redistributed | Lockfile metadata; text not individually adopted | OUT OF SCOPE |
| `@types/react-dom` | 19.3.0 | npm registry tarball | MIT | Root dev only | MIT notice if redistributed | Lockfile metadata; text not individually adopted | OUT OF SCOPE |
| `axe-core` | 4.10.3 | npm registry tarball | MPL-2.0 | Root dev/test only | MPL-2.0 text and attribution if redistributed | Lockfile metadata; text not individually adopted | OUT OF SCOPE / REVIEW IF BUNDLED |
| `csstype` | 3.2.3 | npm registry tarball | MIT | Root dev type support only | MIT notice if redistributed | Lockfile metadata; text not individually adopted | OUT OF SCOPE |
| `playwright` | 1.64.1 | npm registry tarball | Apache-2.0 | Root dev/test only | Apache notice if redistributed | Lockfile metadata; text not individually adopted | OUT OF SCOPE |
| `playwright-core` | 1.64.1 | npm registry tarball | Apache-2.0 | Root dev/test only | Apache notice if redistributed | Lockfile metadata; text not individually adopted | OUT OF SCOPE |
| `react` | 19.3.1 | npm registry tarball | MIT | Root dev/test only; React is a peer for the adapter | MIT notice if redistributed as part of an example | Lockfile metadata; text not individually adopted | OUT OF SCOPE |
| `react-dom` | 19.3.1 | npm registry tarball | MIT | Root dev/test only | MIT notice if redistributed as part of an example | Lockfile metadata; text not individually adopted | OUT OF SCOPE |
| `scheduler` | 0.28.0 | npm registry tarball | MIT | Root dev/example only | MIT notice if redistributed | Lockfile metadata; text not individually adopted | OUT OF SCOPE |
| `typescript` | 5.9.3 | npm registry tarball | Apache-2.0 | Build-time only | Apache notice if redistributed | Lockfile metadata; text not individually adopted | OUT OF SCOPE |
| `undici-types` | 8.9.0 | npm registry tarball | MIT | Root dev type support only | MIT notice if redistributed | Lockfile metadata; text not individually adopted | OUT OF SCOPE |

### Private Next.js/Studio example rows — excluded from proposed preview

The complete 54-row Next/example register is in the machine-readable inventory.
The rows below identify the known attribution-sensitive families that require a
fresh text review if the example or a built Studio artifact is ever added to a
release:

| Component | Exact version | Source | License metadata | Distribution scope | Required attribution/notice | Verified text source | Review status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `caniuse-lite` | 1.0.30001819 | npm registry tarball | CC-BY-4.0 | Private Next/example only | CC-BY attribution and license text if redistributed or embedded data is distributed | Installed example package `LICENSE` plus upstream package record; counsel must verify the exact notice | LEGAL REVIEW REQUIRED IF DISTRIBUTED |
| 10 `@img/sharp-libvips-*` platform rows | 1.3.4 | npm registry tarballs; exact platform names in inventory | LGPL-3.0-or-later | Private Next/example only | LGPL text, source/offer obligations, and platform-specific redistribution review if shipped | Installed example package license/COPYING material and upstream records; not yet approved as a notice set | LEGAL REVIEW REQUIRED IF DISTRIBUTED |
| 16 `@img/sharp-*` platform rows | 0.35.5 | npm registry tarballs; exact platform names in inventory | Apache-2.0, or combined Apache-2.0/LGPL-3.0-or-later/MIT for some rows | Private Next/example only | Component-specific notices and any libvips obligations if shipped | Installed example package license files and upstream records; not yet approved as a notice set | LEGAL REVIEW REQUIRED IF DISTRIBUTED |
| Remaining 27 Next/example rows | exact versions and URLs in inventory | npm registry tarballs | MIT, Apache-2.0, BSD-3-Clause, ISC, 0BSD, or combined metadata as recorded | Private Next/example only | Review each actual package text before any example redistribution | Lockfile metadata is not a substitute for text review | EXCLUDED / REVIEW IF SCOPE CHANGES |

No row above authorizes redistribution. A future scope expansion must regenerate
this manifest from the selected packed artifacts, verify actual license texts,
record hashes, and obtain owner/counsel approval before a `NOTICE` is created.
