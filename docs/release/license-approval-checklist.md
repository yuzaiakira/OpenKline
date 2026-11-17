# License approval checklist

Status: **Pending owner/legal approval.** The former custom Source-Available
proposal is **SUPERSEDED, INACTIVE, AND NOT ADOPTED**. This historical checklist
records decision evidence only. The current recommendation is the
[Phase 16.5.21 Apache-v-MIT decision](../legal/phase-16-5-21-open-source-license-decision.md);
it is not an effective license and does not authorize package metadata changes.

Use the [counsel review package](../legal/counsel-review-package.md) for the
scenario analysis and evidence limitations, then follow the
[post-approval adoption procedure](../legal/license-adoption-procedure.md)
only after the required written clearances exist.

## Owner/legal confirmation

- Confirm the legal owner has authority to license all project-authored files.
- Confirm every contributor has granted the needed rights and that employment,
  contractor, assignment, and historical contribution obligations are settled.
- Confirm no untracked or historical material carries incompatible terms.
- Confirm the desired scope: core package, React package, examples,
  documentation, and generated build output.
- Confirm that qualified counsel has approved the selected OSI license text,
  copyright statement, patent/trademark position, provenance, and attribution
  process. This is a legal decision, not a conclusion from this repository
  audit.
- Confirm how Consumer Applications using OSI-approved licenses may be
  described and which combinations require a separate written license. See
  `docs/legal/license-compatibility-analysis.md`.

## Third-party and attribution review

- Review actual license text and notice requirements for every dependency that
  will be redistributed, rather than relying only on package SPDX metadata.
- Determine whether the private Next.js example will be distributed. If so,
  review its CC-BY-4.0 and LGPL-related sharp/libvips metadata and required
  notices separately from the dependency-free root runtime package.
- Confirm no third-party fonts, icons, images, media, WASM, vendored source, or
  external code is missing from the inventory.
- Create `NOTICE` only after its contents are verified; do not fabricate one.

## Activation after written approval

1. Record the signed owner/counsel approval in
   `docs/legal/ownership-and-approval-checklist.md` or an owner-controlled
   record.
2. Add only the counsel-approved final license text at root `LICENSE`; do not
   activate the superseded `LICENSE-APACHE-2.0.PROPOSED` file.
3. Add package license metadata only with counsel-approved `Apache-2.0` or `MIT`
   values. Do not invent an SPDX identifier.
4. Add copyright/SPDX notices only as directed by the owner/legal reviewer.
5. Add verified notices, regenerate the inventory, run package/consumer checks,
   and review packed contents.
6. Record the written approval, commit SHA, release version, consumer-license
   disclosure, and reviewed notices in the release report before any
   publication request.

Until every item above is complete, the preview tarballs are local review
artifacts only and must not be represented as licensed public releases.
