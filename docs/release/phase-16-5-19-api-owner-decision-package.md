# Phase 16.5.19 API owner decision package

**Protected baseline:** `4af4cc5e6d00bce7cde8a1666a95672947d5aa47`  
**Reviewed source:** `3c8d904f1014486e22999400243beb8368df6a98`  
**Decision:** `OWNER_APPROVAL_REQUIRED`; no baseline rewrite was performed.

## Public surface

The current inventory is **1,055 exports**: Core `openkline` 1,048 (317
runtime, 731 type) and React 7 (2 runtime, 5 type). The 101 private Studio
helpers remain out of the root package; the 27 historical compatibility names
remain because they are in the protected baseline. Widget and Research
Execution stay private. `npm run api:inventory` reports `baselineWritten:
false`.

`npm run api:diagnostics` is `PASS_ADDITIVE_REVIEW_REQUIRED` with no removed
root exports. Strict `npm run api:check` remains a deliberate owner-gate
failure because the `Chart` declaration hash changes for the additive
`setDrawingZIndex(id: string, zIndex: number): void` method.

## Contract the owner would adopt

Approval would commit Core and React maintainers to support, document, and
test the method's finite-number validation, unknown/locked-drawing errors,
ordering and hit testing, undo/redo history, workspace serialization,
replay/restore, event publication, rendering, disposal, and behavior after
datafeed or panel changes. The existing Node and browser tests exercise these
behaviors, but technical coverage is not owner approval.

The owner must separately decide:

1. adopt this additive method and record a new baseline, or defer/remove it;
2. confirm the Core/React-only Developer Preview allowlist and the private
   Studio boundary; and
3. authorize a version/channel and publication action after legal review.

API compatibility approval is not publication authorization. Until a signed
decision is recorded, retain `OWNER_APPROVAL_REQUIRED` and do not edit
`docs/audits/public-api-baseline.json`.
