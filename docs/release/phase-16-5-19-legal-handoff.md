# Phase 16.5.19 legal and attribution handoff

**Status:** `LEGAL_REVIEW_REQUIRED`; no license, NOTICE, or package metadata
was activated.

## Ownership and proposed terms

Confirm copyright ownership, contributor/assignment history, source
provenance, and who may authorize a Developer Preview. The proposed custom
source-available terms remain a draft: they are not an effective license, are
not OSI-approved, and have no SPDX identifier. This document does not replace
them with MIT or Apache-2.0.

## Distribution review

The validated inventory contains **70 entries** across the root development
lockfile, the private Next.js example lockfile, and the two local workspace
packages. Core ships zero runtime dependencies; React ships no bundled
dependencies and retains peers `openkline: ^0.1.0` and `react: >=18`. The
archives currently contain no effective `LICENSE`, `NOTICE`, `COPYING`, or
`PATENTS` file, and package `license` metadata remains unset/pending.

Counsel/owner must decide:

- final project license text and effective package metadata;
- third-party license-text and NOTICE obligations if any dependency is bundled
  later;
- CC-BY/LGPL and other attribution obligations if the private Next.js/Studio
  example is ever redistributed;
- patent grant/defensive-termination language, if any;
- trademark/name and logo usage; and
- commercial-use, hosted-service, internal-use, and Core/React-only scope.

After a written decision, rerun the 70-entry inventory validator, package
content audit, and consumer checks against the exact proposed artifacts. Until
then, publication and redistribution remain unauthorized and the source
available draft must not be represented as an effective license.
