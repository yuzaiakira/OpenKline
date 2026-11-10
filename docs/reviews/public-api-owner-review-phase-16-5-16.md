# OpenKline Phase 16.5.16 — Public API owner review and Developer Preview scope

Status: **REQUIRES OWNER APPROVAL**

Reviewed source SHA: `b8b0981728a5a0da39e23c96e0a1ce4d25197a68`

Protected API baseline SHA: `4af4cc5e6d00bce7cde8a1666a95672947d5aa47`

Working branch: `work`

Previous milestone commits verified in this checkout:

- `505847435f0f623ce9bcbe720ad80c7e88b71d4e` — Mobile Safari compatibility
  closure.
- `b8b0981728a5a0da39e23c96e0a1ce4d25197a68` — Phase 16.5.15 verification
  handoff and baseline recovery.

This dossier reviews the public contract at the source SHA above. The generated
current inventory is tracked in
[`docs/audits/public-api-inventory.json`](../audits/public-api-inventory.json),
and its `generatedFrom` field is the reviewed SHA. The protected
[`docs/audits/public-api-baseline.json`](../audits/public-api-baseline.json)
was not rewritten. No package was published, no tag or release was created, and
no repository visibility or branch state was changed.

## Review disposition

The compatibility delta is additive in structure, but it is not automatically
approved for a public baseline. The 101 additive root exports all come from
private Studio helper modules and are currently re-exported from
`src/index.ts` through `./studio/index.js`. They are complete enough for the
private Next.js reference application and have focused tests, but they are not
framework-independent Core contracts. Their primary classification is
`INTERNAL_ONLY`; the required boundary action is `REMOVE_OR_REDESIGN` before a
package preview that promises a deliberate public surface.

`Chart.setDrawingZIndex` is a separate additive method. The implementation has
coherent engine semantics and existing indirect coverage, but the Chart-level
behavioral contract is not documented or directly regression-tested for all
error, lock, replay, event, and lifecycle cases. Its primary classification is
`DEFERRED` pending a written owner decision and the tests listed in the Chart
review below.

The primary, non-overlapping classifications for this review are:

| Classification | Count in the additive delta | Items | Meaning |
| --- | ---: | --- | --- |
| `PUBLIC_CANDIDATE` | 0 | None of the 101 Studio exports | No additive item is ready to be approved as a stable root contract solely from implementation evidence. |
| `INTERNAL_ONLY` | 101 | All additive Studio runtime and type exports | Private UI/application helpers; keep out of the deliberate Core preview surface. |
| `EXPERIMENTAL` | 0 | None as a root approval | Studio KlineScript helpers remain internal; the underlying KlineScript engine can be separately documented as experimental. |
| `DEFERRED` | 1 | `Chart.setDrawingZIndex` | Requires an explicit Chart contract decision and direct tests before baseline adoption. |
| `REMOVE_OR_REDESIGN` | 0 primary items | Action for the 101 `INTERNAL_ONLY` root leaks | This is the recommended boundary action, not a second count of the same exports. |

The existing seven `@openkline/react` exports are part of the protected
baseline, not this additive delta. They are preview candidates only after the
owner approves the React package contract and the peer/version metadata issues
described below.

## Inventory and compatibility evidence

The current and protected inventories contain the following surfaces:

| Package | Current runtime | Current types | Current total | Baseline runtime | Baseline types | Baseline total |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `openkline` | 381 | 768 | 1,149 | 317 | 731 | 1,048 |
| `@openkline/react` | 2 | 5 | 7 | 2 | 5 | 7 |
| **Total** | **383** | **773** | **1,156** | **319** | **736** | **1,055** |

The inventory comparison is 101 added root exports, zero removed exports, and
one changed strict signature hash (`openkline:runtime:Chart`). Structural
diagnostics explain that hash change as the additive method
`setDrawingZIndex`; `WorkspaceDocument` and `WorkspaceRestoreOptions` have no
member additions, removals, or changes in this revision. All 101 root additions
are `openkline` exports from `./studio/index.js`; the React package has no
additive entry in this delta.

## Complete additive inventory

Every name below is a separate additive export. Each group states the source
module, intended consumer, implementation and test evidence, documentation
coverage, dependencies, lifecycle and serialization implications, stability
risk, classification, and recommendation. The root re-export site for the
groups is `src/index.ts:727-857`; the implementation source is given in each
domain heading. A source export being tested or documented for the private
Studio does not make it a public Core commitment.

### Drawing ownership — `src/studio/drawing-ownership.ts:7-121`

These helpers guard panel-local selection and route style or layer mutations to
the selected chart. They depend on the narrow `ScopedDrawingChart` shape and on
`Chart.setDrawingZIndex`/drawing style methods. The implementation is complete
for Studio and is covered by
`tests/studio-drawing-ownership.test.ts` and the scoped z-index cases in
`tests/studio-drawing-properties.test.ts`. Related behavior is described in
`docs/reports/phase-16-5-13-advanced-drawing-properties.md` and
`docs/guides/studio-multi-chart.md`, not as a package-level Core contract.
Mutations are chart-local; z-index eventually enters the version-1 drawing
document, while the ownership result itself is not serialized. The lifecycle
depends on an active panel and a live chart, and stale-panel or missing-chart
results are explicit. Exposing these UI policy helpers would freeze panel IDs,
selection policy, and error unions for unrelated hosts.

| Kind | Additive exports (each name is separate) | Classification | Recommendation |
| --- | --- | --- | --- |
| Runtime | `applyScopedDrawingStyle`, `applyScopedDrawingZIndex`, `clearScopedDrawingSelection` | `INTERNAL_ONLY` | `REMOVE_OR_REDESIGN` the root re-export; retain as a private Studio module or create a separately reviewed Studio subpath. |
| Type | `ApplyScopedDrawingStyleArgs`, `ApplyScopedDrawingZIndexArgs`, `ClearScopedDrawingSelectionArgs`, `ScopedDrawingChart`, `ScopedDrawingMutationFailure`, `ScopedDrawingMutationResult` | `INTERNAL_ONLY` | Do not add these panel/application contracts to the Core baseline. |

### Drawing properties — `src/studio/drawing-properties.ts:10-150`

These names compute Studio control capabilities, color normalization, labels,
and deterministic layer-action z-index values for the Object Tree. They consume
Core drawing snapshots and tool types but exist to shape a particular Studio
toolbar. Focused coverage is in
`tests/studio-drawing-properties.test.ts`; the implementation and z-index
policy are explained in the Phase 16.5.13 report. There is no package-level
documentation promising these labels or capability fields. The functions are
pure except for the eventual Chart mutation performed by the ownership layer;
their candidate arrays are transient and not a persisted contract. A future
public drawing-management package could redesign them around a host-neutral
command model.

| Kind | Additive exports (each name is separate) | Classification | Recommendation |
| --- | --- | --- | --- |
| Runtime | `isStudioDrawingColorValue`, `resolveStudioDrawingLayerZIndex`, `resolveStudioDrawingPropertyCapabilities`, `studioDrawingLayerActionLabel`, `studioDrawingSupportsStyleField`, `toStudioDrawingColorInput` | `INTERNAL_ONLY` | `REMOVE_OR_REDESIGN` the root exposure; keep UI labels and capability gates private to Studio. |
| Type | `StudioDrawingLayerAction`, `StudioDrawingLayerCandidate`, `StudioDrawingPropertyCapabilities`, `StudioDrawingStyleField` | `INTERNAL_ONLY` | Do not baseline Studio control vocabulary as Core API. |

### Workspace import — `src/studio/workspace-import.ts:8-145`

This domain owns Studio text import preparation, name normalization, bounded
input handling, and user-facing import errors. Its consumer is the private
workspace dialog; it depends on `parseStudioWorkspace` and the Studio document
shape. `STUDIO_WORKSPACE_IMPORT_MAX_BYTES` is 2,000,000 and
`STUDIO_WORKSPACE_NAME_MAX_LENGTH` is 80. Coverage is in
`tests/studio-workspace-import.test.ts`; the import and storage workflow is
described in `docs/reports/phase-16-5-2-workspace-import-storage-ux.md` and
`docs/guides/studio-workspaces.md`. Parsed output is a validated workspace
document and source metadata; the helper itself does not define a new Core
serialization version. Lifecycle is one import transaction, and the size/name
limits are Studio policy. Exporting them would make UI limits and error strings
an accidental compatibility promise.

| Kind | Additive exports (each name is separate) | Classification | Recommendation |
| --- | --- | --- | --- |
| Runtime | `STUDIO_WORKSPACE_IMPORT_MAX_BYTES`, `STUDIO_WORKSPACE_NAME_MAX_LENGTH`, `StudioWorkspaceImportError`, `allocateStudioWorkspaceImportId`, `describeStudioWorkspaceImportError`, `finalizeStudioWorkspaceImport`, `normalizeStudioWorkspaceName`, `parseStudioWorkspaceImportText`, `prepareStudioWorkspaceImport` | `INTERNAL_ONLY` | `REMOVE_OR_REDESIGN` the root exposure; keep bounded import policy in the host/reference application. |
| Type | `PreparedStudioWorkspaceImport`, `PrepareStudioWorkspaceImportOptions`, `StudioWorkspaceImportFailureReason` | `INTERNAL_ONLY` | Do not make Studio dialog error unions or source metadata part of Core API. |

### Workspace library — `src/studio/workspace-library.ts:9-160`

These names implement the version-1 local Studio collection, Save As/Duplicate,
rename/delete, ID allocation, and selector labels. They are consumed by the
reference application's local persistence layer and depend on the Studio
workspace parser and normalized names. `tests/studio-workspace-library.test.ts`
cover round trips, invalid collections, and ID behavior; the workflow is
documented in `docs/reports/phase-16-5-5-studio-workspace-library-management.md`.
The collection is serializable as a Studio-local record, but it is not the
framework-independent `WorkspaceDocument` contract. Browser localStorage and
the Studio chart lifecycle are host concerns. Publicizing this shape would
couple Core consumers to one persistence product.

| Kind | Additive exports (each name is separate) | Classification | Recommendation |
| --- | --- | --- | --- |
| Runtime | `StudioWorkspaceLibraryError`, `allocateStudioWorkspaceId`, `deleteStudioWorkspaceRecord`, `duplicateStudioWorkspaceRecord`, `parseStudioWorkspaceCollection`, `renameStudioWorkspaceRecord`, `studioWorkspaceSelectorLabel` | `INTERNAL_ONLY` | `REMOVE_OR_REDESIGN` the root exposure; if a persistence API is desired, design a host-neutral adapter separately. |
| Type | `DeleteStudioWorkspaceResult`, `StudioWorkspaceCollection` | `INTERNAL_ONLY` | Keep the localStorage collection and result union outside the Core baseline. |

### Workspace dirty state — `src/studio/workspace-dirty.ts:4-105`

These names calculate deterministic JSON fingerprints, saved/unsaved status,
navigation-guard policy, and user-facing announcements for the Studio desk.
They are pure or value-oriented helpers over `StudioWorkspaceDocument`, with
focused coverage in `tests/studio-workspace-dirty.test.ts` and the workflow
report `docs/reports/phase-16-5-6-studio-dirty-state-safe-navigation.md`.
Fingerprints are derived metadata, not workspace serialization fields; the
baseline stores a library ID and last persisted fingerprint in the Studio host.
Their lifecycle is tied to a selected persistence record. The hashing and
announcement policy could change without changing Core workspace semantics, so
freezing it at the root would be premature.

| Kind | Additive exports (each name is separate) | Classification | Recommendation |
| --- | --- | --- | --- |
| Runtime | `createStudioWorkspaceBaseline`, `describeStudioWorkspaceSaveStatus`, `resolveStudioWorkspaceSaveStatus`, `stableStudioJsonFingerprint`, `studioWorkspaceContentFingerprint`, `studioWorkspaceNeedsNavigationGuard`, `studioWorkspaceSaveStatusAnnouncement` | `INTERNAL_ONLY` | `REMOVE_OR_REDESIGN` the root exposure; expose a host-neutral persistence protocol only after a separate contract review. |
| Type | `StudioWorkspaceBaseline`, `StudioWorkspaceSaveStatus` | `INTERNAL_ONLY` | Keep Studio save-state vocabulary out of Core API and serialized workspace documents. |

### Indicator Explorer — `src/studio/indicator-explorer.ts:5-100`

The catalog, filter, category, and default-pane names turn Core indicator
registry metadata into Studio discovery rows. The consumer is the private
Explorer UI; unknown IDs are skipped and order follows Studio-supported IDs.
Coverage is in `tests/studio-indicator-explorer.test.ts`, with the product
workflow in `docs/reports/phase-16-5-7-studio-indicator-explorer.md`. These
values are derived presentation data and are not serialized into a Core
workspace. They depend on the current registry metadata and would make labels,
search fields, and favorite semantics permanent if exported.

| Kind | Additive exports (each name is separate) | Classification | Recommendation |
| --- | --- | --- | --- |
| Runtime | `buildStudioIndicatorCatalog`, `filterStudioIndicatorCatalog`, `listStudioIndicatorCategories`, `studioIndicatorDefaultPane` | `INTERNAL_ONLY` | `REMOVE_OR_REDESIGN` the root exposure; retain registry metadata as the host-neutral boundary. |
| Type | `StudioIndicatorCatalogEntry`, `StudioIndicatorCatalogFilter` | `INTERNAL_ONLY` | Do not baseline presentation catalog fields as Core indicator API. |

### Professional drawing toolbar — `src/studio/drawing-toolbar.ts:5-120`

These names group built-in drawing tools, build searchable toolbar entries, and
cancel an interactive drawing in the Studio UI. They depend on internal drawing
cancellation and Core `DrawingToolDefinition` values. Coverage is in
`tests/studio-drawing-toolbar.test.ts`; the private workflow is recorded in
`docs/reports/phase-16-5-8-professional-drawing-toolbar.md`. Catalog entries
and labels are transient; a cancellation call is valid only while a live chart
has an interactive drawing in progress. No new serialization contract is
introduced. Group names and labels are Studio product choices, not stable Core
tool identifiers.

| Kind | Additive exports (each name is separate) | Classification | Recommendation |
| --- | --- | --- | --- |
| Runtime | `buildStudioDrawingToolbarCatalog`, `cancelStudioInteractiveDrawing`, `filterStudioDrawingToolbarCatalog`, `listStudioDrawingToolGroups`, `studioDrawingToolGroupLabel` | `INTERNAL_ONLY` | `REMOVE_OR_REDESIGN` the root exposure; keep the generic drawing tool definitions in the Core surface. |
| Type | `StudioDrawingToolEntry`, `StudioDrawingToolGroup`, `StudioDrawingToolbarFilter` | `INTERNAL_ONLY` | Do not promise Studio grouping, labels, or filter vocabulary to package consumers. |

### Studio KlineScript integration — `src/studio/klinescript-studio.ts:7-300`

These names manage Studio user-script definitions, compile snapshots, input
discovery, indicator application, inspector rows, import quarantine, and
reapplication. They call the Core KlineScript compiler and workspace contracts
but are a UI/application orchestration layer. Coverage is in
`tests/studio-klinescript.test.ts`; user-facing behavior is documented in
`docs/reports/phase-16-5-9-klinescript-studio-integration.md`,
`docs/guides/klinescript-editor.md`, and `docs/api/klinescript.md`.
Imported source can be retained as a workspace reference, but a pending import
is never auto-executed; explicit activation and quarantine are required. The
compiler has bounded parsing/runtime behavior and no `eval`/`new Function`, but
it is not an OS sandbox and trusted plugins remain in-process. These helpers
also depend on live charts, indicator IDs, and Studio inspector state. The
underlying language can be an explicitly experimental Core capability; these
Studio orchestration names remain internal.

| Kind | Additive exports (each name is separate) | Classification | Recommendation |
| --- | --- | --- | --- |
| Runtime | `STUDIO_KLINESCRIPT_TEMPLATES`, `allocateStudioScriptInstanceId`, `allocateStudioUserScriptId`, `applyStudioKlineScriptIndicator`, `buildStudioAppliedScriptInspector`, `buildStudioUserScriptCatalog`, `compileStudioKlineScript`, `discoverStudioScriptInputs`, `dismissStudioPendingImportedScript`, `filterStudioUserScriptCatalog`, `gateStudioKlineScriptCompile`, `isStudioAppliedScriptIndicator`, `partitionStudioAppliedIndicators`, `quarantineStudioImportedScripts`, `reapplyStudioKlineScriptIndicator`, `resolveStudioScriptApplyTarget`, `validateStudioScriptParameters` | `INTERNAL_ONLY` | `REMOVE_OR_REDESIGN` the root exposure; if KlineScript is included in a future preview, expose only the separately reviewed compiler/runtime contract, not Studio orchestration. |
| Type | `StudioAppliedIndicatorRef`, `StudioAppliedScriptInspectorModel`, `StudioPendingImportedScript`, `StudioScriptApplyFailureReason`, `StudioScriptApplyTargetArgs`, `StudioScriptApplyTargetResult`, `StudioScriptCompileGateArgs`, `StudioScriptCompileGateResult`, `StudioScriptCompileRequest`, `StudioScriptCompileSnapshot`, `StudioScriptTargetChart`, `StudioUserScriptCatalogFilter`, `StudioUserScriptDefinition` | `INTERNAL_ONLY` | Keep inspector, catalog, and apply-target state private; preserve explicit source limits, cancellation, and quarantine in any future experimental contract. |

### Studio workspace pending-import document — `src/studio/workspace.ts:34-45`

`StudioPendingImportedScriptDocument` is the one additive type export from the
Studio workspace module. It represents a script awaiting explicit activation
inside a Studio document. Its consumer is the private workspace/editor flow;
coverage is included in `tests/studio-workspace.test.ts` and the KlineScript
Studio tests. It is serializable Studio state, not a new framework-independent
workspace version, and it carries the same trust and source-size implications
as the KlineScript integration domain.

| Kind | Additive export | Classification | Recommendation |
| --- | --- | --- | --- |
| Type | `StudioPendingImportedScriptDocument` | `INTERNAL_ONLY` | `REMOVE_OR_REDESIGN` the root exposure; do not baseline a private pending-import state shape. |

### Mobile Studio panels — `src/studio/mobile-panels.ts:7-100`

These names format active-panel summaries and identify the 720px Studio mobile
breakpoint. The consumer is the private responsive layout; coverage is in
`tests/studio-mobile-panels.test.ts` and the managed browser evidence in the
Phase 16.5.15 verification report. The values are derived presentation data,
with no Core serialization or chart lifecycle contract. The breakpoint and
labels can change with the Studio CSS without changing Core behavior.

| Kind | Additive exports (each name is separate) | Classification | Recommendation |
| --- | --- | --- | --- |
| Runtime | `STUDIO_MOBILE_BREAKPOINT_PX`, `buildStudioMobilePanelSummaries`, `describeStudioMobileActivePanel`, `formatStudioMobilePanelDetail`, `formatStudioMobilePanelLabel`, `isStudioMobileViewportWidth` | `INTERNAL_ONLY` | `REMOVE_OR_REDESIGN` the root exposure; keep responsive presentation policy in Studio. |
| Type | `StudioMobilePanelSummary` | `INTERNAL_ONLY` | Do not make Studio panel labels, ordinals, or counts part of the Core API. |

The groups above account for all **101** additive exports: 64 runtime exports
and 37 type exports. No Widget or research-execution export is part of this
delta.

## Dedicated review: `Chart.setDrawingZIndex`

### Contract and implementation

The declaration and implementation in `src/chart.ts:1934-1941` are:

```ts
/** Update drawing render/hit-test order. Locked drawings ignore the change. */
public setDrawingZIndex(id: string, zIndex: number): void {
  this.assertAlive();
  this.assertReplayStructureMutationAllowed();
  this.drawingEngine.setZIndex(id, zIndex);
  this.emit("drawingSelection", { id: this.selectedDrawingId });
  this.render();
}
```

`DrawingEngine.setZIndex` in `src/drawings/engine.ts:136-142` checks that
`zIndex` is finite, resolves the ID (unknown IDs throw `Error("Unknown drawing:
…")`), treats a locked drawing as a no-op, and records a mutation for undo/redo
when it changes a drawing. A disposed engine throws its lifecycle error. The
existing `DrawingApi.setZIndex(zIndex: number)` already expresses the same
operation for a drawing handle, so the Chart method is a convenience for hosts
that operate by ID.

### Semantics and boundary checks

- `getAll()` sorts snapshots by ascending z-index. JavaScript's stable sort
  preserves insertion order for equal values. `getRenderItems()` renders in
  that order; `hitTest()` reverses it, so the highest layer receives the first
  hit.
- `Number.isFinite` rejects `NaN`, positive/negative infinity, and non-number
  inputs at the engine boundary. Unknown IDs fail closed with an error. A
  locked drawing ignores the mutation, as promised by the method comment.
- The Chart wrapper checks the chart lifecycle and replay structure-mutation
  policy before delegating. It emits `drawingSelection` and renders even when
  the engine reports a locked-drawing no-op; the wrapper does not report a
  changed z-index to the caller.
- `mutate()` records undo history, so a successful z-index change participates
  in `undo()`/`redo()`. The method does not change drawing ownership: IDs are
  chart-local, and Studio's `applyScopedDrawingZIndex` first checks active panel,
  chart presence, selection, and finite input.
- `DrawingSnapshot.zIndex` is required and finite in drawing documents. The
  DrawingEngine serializer and `src/workspace.ts:760-781` preserve and validate
  it during workspace restore. No new workspace version is introduced.

### Evidence, gaps, and recommendation

`tests/studio-drawing-properties.test.ts` covers engine ordering, locked/no-op
layer actions, serialization/restore, and panel-scoped calls through a mock
Chart. Browser coverage verifies that Studio save/restore preserves z-index.
There is no direct Chart-level regression test for each of the following:

1. non-finite input and unknown ID propagation through `Chart`;
2. locked no-op event/render behavior;
3. replay structure-mutation rejection;
4. disposed-chart behavior;
5. undo/redo and equal-z-index ordering through the public Chart path.

The method is useful for host-neutral drawing management and is not obviously
redundant with `DrawingApi`, but its event side effects and direct Chart error
contract need to be deliberate. Classification is **`DEFERRED`**. Before
owner approval, add the direct Chart tests above, document the error/lifecycle
and event behavior in `docs/api/chart.md` or the drawing API guide, and record
whether the event/render behavior for locked no-ops is intentional. Do not
change the signature or rewrite the baseline as part of this review.

## Public boundary review

| Boundary | Current evidence | Developer Preview decision |
| --- | --- | --- |
| Core | `src/index.ts`, `src/chart.ts`, `src/workspace.ts`, datafeed/indicator/drawing/replay modules. Framework-independent contracts are the intended library surface. The root currently also re-exports the 101 Studio additions. | Approve only an explicit Core allowlist after owner review. Remove or redesign the Studio root leak before representing the package map as deliberate. |
| React | `packages/react/src/index.tsx` and `packages/react/dist/index.d.ts` expose `FinancialChart`, `FinancialChartComponent`, `FinancialChartDrawing`, `FinancialChartHandle`, `FinancialChartIndicator`, `FinancialChartProps`, and `FinancialChartScriptIndicator`. | Candidate optional adapter. Existing seven exports are baseline items, not additive approval. Keep lifecycle and stable-ID rules documented; resolve peer/version metadata before a prerelease. |
| Studio | `src/studio/*`, `examples/nextjs-app-router`, and Studio guides form a private reference application. All 101 additive exports are Studio helpers. | Internal only. Do not publish as Core API or infer distribution authorization from implementation completeness. |
| Widget | `src/widget/*` and Widget tests are internal and not root-exported in this delta. | Excluded. No public Widget API or package publication is authorized. |
| Research execution | `src/research-execution/*` remains unexported from the root and has separate product/compatibility decisions. | Excluded. Do not promote research or execution APIs because they are implemented. |

The root entry point currently has only a `"."` export map. That makes the 101
Studio re-exports visible to every `openkline` consumer even though they are
not a supported boundary. A future private subpath is possible, but creating
one and selecting an allowlist are owner decisions; this phase does not edit
the source boundary.

## Proposed Developer Preview scope

The existing release proposal uses `0.1.0-alpha.1` for `openkline` and
`@openkline/react`, but it is a proposal rather than publication authorization.
The scope below separates implementation evidence from a support promise.

### `openkline`

| Status | Proposed capability scope |
| --- | --- |
| Implemented | ESM Core build, Canvas2D chart lifecycle, series and viewport operations, provider-neutral datafeed contracts, built-in indicators and panes, drawings with undo/redo and version-1 workspace serialization, plugin lifecycle contracts, and the existing deterministic analysis/replay contracts. Local build, Node, package, and browser evidence exists for the recorded phase. |
| Supported candidate | A written allowlist of framework-independent chart, datafeed, indicator, drawing, workspace, and plugin exports selected from the existing baseline. The initial preview should import from the ESM root and preserve old version-1 workspace documents. |
| Experimental | KlineScript compiler/runtime/Worker integration and advanced replay/order-flow/session/multi-timeframe/corporate-action/backtesting capabilities may be included only with explicit experimental labels, resource limits, cancellation/lifecycle documentation, and no production or financial-execution guarantee. KlineScript is restricted but not an OS sandbox. |
| Internal | All 101 Studio helpers in this dossier, the private Next.js Studio application, presentation catalogs, localStorage library policy, and Studio mobile/UI state. |
| Excluded | Widget public API, research execution/scenario APIs, broker/live execution, credentials, hosted data services, telemetry, and any package subpath that has not received a boundary review. |

The package is ESM (`"type": "module"`) with a root export map to
`dist/src/index.js` and declarations at `dist/src/index.d.ts`. It declares
`sideEffects: false`, which supports tree-shaking, but the broad root export
surface and Studio leak still require an allowlist decision. `files: ["dist"]`
keeps source out of the archive; the build currently emits JavaScript,
declarations, and source maps. There is no `main`, standalone `types`,
`engines`, `license`, or `repository` field in the root manifest. The release
process documents Node 20 or newer; browser chart use requires DOM and
Canvas2D, while importing the ESM module itself should remain usable in build
and SSR tooling when chart creation is deferred to a browser lifecycle.

### `@openkline/react`

The adapter is implemented as a `forwardRef` component. It creates the chart in
`useEffect`, reconciles candles, indicators, script indicators, drawings,
plugins, and workspace by stable IDs/signatures, unsubscribes the crosshair
handler, disposes managed resources, and destroys the chart on cleanup. Its
seven existing public exports are:

- Runtime: `FinancialChart`, `FinancialChartComponent`.
- Types: `FinancialChartDrawing`, `FinancialChartHandle`,
  `FinancialChartIndicator`, `FinancialChartProps`,
  `FinancialChartScriptIndicator`.

These are **implemented** and a **supported candidate** for an optional
preview adapter after owner approval. `getChart()` is an imperative escape
hatch whose returned chart must not outlive the mounted component. The adapter
is not a Studio package and ships no CSS; it accepts `className` and inline
`style`, declares `sideEffects: false`, and exposes ESM plus declarations and
maps from `dist/index.*`.

The metadata needs review before an alpha archive:

- `react: ">=18"` is a peer dependency, and `react-dom` is not imported by the
  adapter, but consumer renderers and the Next example still need a compatible
  React DOM installation.
- `openkline: "^0.1.0"` is a peer range that does not normally admit a
  prerelease such as `0.1.0-alpha.1`; the owner must choose a prerelease-aware
  range or a coordinated version policy.
- The package has no `license`, `repository`, or `engines` metadata. Its
  `files: ["dist"]`, ESM export map, declarations, source maps, and
  `sideEffects: false` are present.

### Integration and migration expectations

The preview must publish an integration matrix for vanilla ESM, TypeScript,
React, and Next/SSR consumer smoke tests. It must state that chart creation
requires a browser container, that datafeed and plugin resources are host-owned,
that React props use stable declarative IDs, and that unmount destroys the
chart. Errors should remain typed/explicit at validation and lifecycle
boundaries; no network, broker, credential, or telemetry behavior is implied.

Version `0.x` should use a documented semver policy in which additive exports
are not baseline-approved without owner review, serialized document and Worker
protocol versions are explicit, and alpha consumers expect migration notes.
Legacy version-1 workspace documents remain readable in the current code, but
the owner must approve which Core fields and experimental modules are included
in the first preview. The stale README status still says Phase 16.5.14 and
needs a later documentation refresh before release notes are treated as
authoritative.

## API command results

These commands were run against the reviewed checkout. The inventory command
was allowed to update the generated current inventory; it reported
`baselineWritten: false`. The protected baseline file was not touched.

| Command | Result | Interpretation |
| --- | --- | --- |
| `npm run build` | **PASS** (exit 0) | TypeScript/build artifacts generated successfully. |
| `npm run api:inventory` | **PASS** (exit 0) | Current inventory generated from `b8b0981728a5a0da39e23c96e0a1ce4d25197a68`; 383 runtime and 773 type exports; `baselineWritten: false`. |
| `npm run api:diagnostics` | **PASS — `PASS_ADDITIVE_REVIEW_REQUIRED`** | Baseline `4af4cc5e6d00bce7cde8a1666a95672947d5aa47` is available; no removals; strict hash reports `Chart`, while structural diagnostics classify `setDrawingZIndex` as additive and non-breaking; 101 additive root exports require owner review. |
| `npm run api:check` | **FAIL** (exit 1) | Strict gate remains open because the current `Chart` hash differs and 101 additive exports are reported. There are no removed exports. This is the intentional owner gate, not evidence that the additions were approved. |

The strict hash difference is not silently relabeled as a breaking removal:
the diagnostics contract reports no removed or changed Chart members and marks
the new method `breaking: false`. A new baseline requires a written owner
adoption record, not a command-line override.

## Security and stability review

The following evidence is sufficient for engineering triage but does not turn
the preview into a security certification:

- KlineScript compilation and execution do not use `eval` or `new Function`.
  Parser, operation, output, lookback, and cancellation budgets exist. The
  runtime is restricted and synchronous, not an OS-level sandbox; untrusted
  user scripts require a Worker/process termination boundary supplied by the
  host.
- Worker-backed paths and async datafeed contracts need explicit cancellation,
  disposal, and late-result handling. The React adapter unsubscribes and
  destroys on unmount; Chart and DrawingEngine lifecycle checks reject use
  after disposal. Hosts still own network credentials and provider retries.
- Workspace and drawing restore validate versions, finite numeric fields,
  duplicate IDs, bounded script references, and drawing styles. Drawing reads
  are cloned, so callers do not receive mutable engine snapshots. Studio import
  has a 2 MB soft bound and bounded names. Imported scripts are quarantined and
  require explicit activation; derived research results are recomputed rather
  than injected.
- Event handlers and plugin handles require cleanup. Trusted plugins remain
  in-process and can consume host resources; they are not a sandbox boundary.
  The public preview must document this trust model and avoid implying broker
  or real-money execution.
- Deterministic sorting, serialization, replay, and analysis behavior is
  covered by the existing Node and browser evidence. Remaining stability risks
  are the accidental Studio root contract, the untested Chart wrapper behavior
  listed above, the prerelease React peer range, broad root surface, and
  missing release metadata.

## Licensing and release readiness

The repository has no effective root `LICENSE`, `NOTICE`, `COPYING`, or
`PATENTS` file. The proposed custom source-available policy is pending owner
and qualified-counsel review, is not OSI-approved, and has no assigned SPDX
identifier. Both package manifests omit `license`, `repository`, and `engines`.
The root package has zero production dependencies; React uses peer dependencies;
the private Next example has its own dependency tree.

The tracked license inventory contains 68 entries: 12 root development entries,
54 Next example entries, and two local workspace entries. The root development
metadata is MIT/Apache-2.0; the private example metadata also includes
CC-BY-4.0 and LGPL-3.0-or-later records that need actual-text and notice review
if the example is ever redistributed. No notice is invented by this dossier.

Release blockers are therefore:

1. written copyright/ownership and counsel-approved license terms;
2. effective root `LICENSE`, verified `NOTICE`/attribution content, and package
   metadata after approval;
3. exact Core/React export allowlists and owner adoption of the reviewed API
   baseline;
4. React prerelease peer/version policy and clean consumer smoke tests;
5. the required browser/device, accessibility, visual, GitHub Actions, and
   synchronized-release checks from the existing release gates.

Local tarballs and preview verification remain review artifacts. `npm publish`,
tagging, GitHub release creation, repository visibility changes, and license
activation are outside this phase.

## Owner decision matrix

No approval is pre-populated. Each row requires a written owner decision tied
to the exact source and evidence above.

| Decision | Recommendation | Evidence | Owner approval |
| --- | --- | --- | --- |
| Core API additions | Approve only a written allowlist of framework-independent Core exports; keep the 101 Studio additions out of the Core preview and do not adopt the baseline yet. | Current inventory is 1,149 Core exports; all 101 additions are from `./studio/index.js`; diagnostics found no removals. | **Required** |
| React API additions | Treat the seven existing `@openkline/react` exports as a conditional preview candidate; fix the prerelease peer range and document lifecycle/SSR behavior. | `packages/react/dist/index.d.ts`, React lifecycle implementation, browser/consumer evidence; no React additive delta in this phase. | **Required** |
| Drawing zIndex API | Keep `Chart.setDrawingZIndex` deferred until direct Chart tests, docs, and locked/event/replay behavior are explicitly accepted. | `src/chart.ts:1934-1941`, DrawingEngine validation/order/serialization, indirect Studio tests, direct Chart coverage gap. | **Required** |
| Widget public API | Keep Widget internal and excluded from Developer Preview. | `src/widget/*` is not root-exported in this delta; architecture and release docs reserve the boundary. | **Required** |
| Research Execution API | Keep research execution/scenario APIs internal and excluded; require a separate product and compatibility review. | `src/research-execution/*` is not root-exported; implementation completeness is not distribution authorization. | **Required** |
| Developer Preview scope | Conditionally approve a narrow, allowlisted `openkline` Core surface plus optional React adapter; label KlineScript/advanced analytics experimental and exclude Studio, Widget, research, broker, and hosted services. | Package maps, declarations, sideEffects/tree-shaking metadata, existing preview plan, current Studio leak, and unresolved release gates. | **Required** |
| License and NOTICE | Keep publication blocked until owner/counsel approves effective terms, copyright authority, notices, and package metadata. | `docs/audits/license-inventory.md`, proposed license documents, absent effective LICENSE/NOTICE and manifest fields. | **Required** |
| Versioning policy | Adopt an explicit `0.x` alpha policy covering prerelease peers, additive API review, serialized/Worker protocol versions, migration notes, and baseline adoption. | `0.1.0` manifests, proposed `0.1.0-alpha.1`, strict API gate, and legacy workspace behavior. | **Required** |

## Approval checklist

- [ ] Owner signs off on the exact Core export allowlist and the treatment of
      the 101 Studio root re-exports.
- [ ] Owner decides whether `Chart.setDrawingZIndex` is public, redesigned,
      or kept internal after the direct Chart test/documentation work.
- [ ] Owner confirms the seven React exports, peer ranges, SSR/lifecycle
      contract, and package metadata for the preview.
- [ ] Owner records Widget and Research Execution as excluded from this
      preview.
- [ ] Owner adopts a `0.x` versioning and migration policy.
- [ ] Qualified counsel and the copyright owner approve the license, NOTICE,
      attribution, and package metadata.
- [ ] Release owner completes clean-install, package, consumer, browser/device,
      accessibility, visual, and synchronized-branch gates.
- [ ] Only after all decisions above are recorded may a maintainer prepare a
      new baseline adoption record or request publication authorization.

Until the checklist is complete, the correct API status remains
`PASS_ADDITIVE_REVIEW_REQUIRED`, the strict check remains an owner gate, and
the protected baseline must remain unchanged.
