# Internal Widget Foundation Architecture

Status: Phase 16.4.2–16.4.3 foundations plus Phase 16.4.4 cross-browser,
accessibility, visual, and CSP quality hardening are implemented and verified
in available Chromium/Firefox/Mobile-Chrome environments; WebKit/Mobile Safari
remain blocked on host libraries in this environment. Public Widget API and
package publication remain unapproved.

## Boundary

`src/widget/` is a browser-side, framework-independent controller over the
existing public `Chart` handle. It is intentionally absent from
`src/index.ts` and from the package export map. The root library remains the
single financial renderer and calculation owner:

```text
Host DOM container
  -> InternalWidgetController (controls, layout, sync, panels)
  -> ChartSlot[] (one Chart each: series, identity, replay, datafeed)
  -> Chart (series, panes, scales, crosshair, indicators, drawings, workspace)
  -> Canvas2D renderer and financial engines
```

The Widget does not import React, Next.js, Studio application code, provider
credentials, or a backend. It never reaches into `ChartModel`, renderer
internals, stores, or indicator/drawing engines.

## Module organization

| Module | Role |
| --- | --- |
| `controller.ts` | Lifecycle orchestration, toolbar, modal panels, composition |
| `chart-slot.ts` | Per-chart ownership and identity-safe data transitions |
| `composition.ts` | Internal versioned multi-chart composition schema |
| `styles.ts` | Scoped CSS + reference-counted stylesheet ownership |
| `focus.ts` | Modal focus trap / Escape / restoration |
| `defaults.ts` / `helpers.ts` / `dom.ts` / `errors.ts` / `types.ts` | Shared contracts |

Drawing cancellation uses `src/internal/drawing-cancellation.ts` rather than a
public Chart method or TypeScript cast into private members.

## Lifecycle ownership

Construction creates one responsive DOM shell, a content region with a chart
grid, and one or more Chart slots. `destroy()` is idempotent and:

1. closes open modals and aborts pending datafeed/storage requests;
2. unregisters synchronization and quote subscriptions;
3. destroys every Chart slot;
4. destroys the sync controller and comparison engine;
5. releases the reference-counted stylesheet and removes the Widget root.

Construction is transactional for owned DOM, Chart slots, plugins, and styles:
if an initial slot or plugin fails, created slots are destroyed, synchronization
registrations and stylesheet references are released, and the Widget root is
removed before the activation error is returned. Destruction attempts every
owned cleanup even when a plugin, quote-provider, event, or slot cleanup reports
an error. Late Chart and replay events are ignored after slot teardown.

The controller still owns UI orchestration and composition. `ChartSlot` is the
independently tested boundary for one Chart's plugin, datafeed request, replay,
presentation series, and destruction. This task did not split the controller
into more files because the existing units already own the distinct state and
cross-controller changes would only add indirection.

## Multi-chart layouts

Layouts: `single`, `two-horizontal`, `two-vertical`, `four-grid`. Each slot
keeps independent series, identity, indicators, drawings, replay, viewport
(when unsynchronized), and resource lifecycle. Active-chart selection directs
toolbar and panel actions. Layout changes archive/restore per-chart workspace
state without silently dropping drawings or indicators when charts return.

## Synchronization

Opt-in reuse of `ChartSynchronizationController` for crosshair and visible
UTC range only. Disabled by default. Price scales stay independent. Replay
cutoffs remain Chart-owned.

## Advanced panels

In addition to the Phase 16.4.1 surfaces (Indicator Explorer, Drawing Toolbar,
Object Tree, Drawing Properties, Chart Settings), Phase 16.4.2 adds:

- Synchronization controls
- Watchlist (host quotes / WatchlistModel)
- Comparison (ComparisonEngine + Chart line series)
- Replay (Chart ReplayApi)

Panels are accessible dialogs (`h2` titles, `aria-labelledby`). The modal layer
is scoped to content so the toolbar remains hit-testable. Drawing and Replay
keep the chart interactive and expose `aria-modal="false"` so AT semantics match
behavior. Chart slots use `role="img"`; status/error regions are live.

## Data identity ownership

Direct/offline candles are not implicitly relabeled. Confirmed vs requested
identity remains explicit. Watchlist selection never relabels candles before a
confirmed Datafeed/`setData` replacement.

Each `ChartSlot` reuses `Chart.setDatafeed()` for provider-neutral
`resolveSymbol` / `getBars` / `subscribeBars` lifecycle, AbortSignal
propagation, generation-aware pending diagnostics, and unsubscribe on
replacement, workspace import, and destroy. Archived layout slots restore
Workspace state only; hosts must re-inject Datafeed connectivity explicitly.

## Persistence

`exportWorkspace` / `importWorkspace` target the active chart through the
existing public workspace contracts. `exportComposition` / `importComposition`
serialize the internal multi-chart document (schema version 1) with canonical
`chart-1`…`chart-N` IDs, finite comparison numerics, allowlisted keys, and
prevalidated import with best-effort rollback on apply failure. Persistence
remains optional and host-injected. No mandatory localStorage/IndexedDB.
Comparison restores configuration only; asset candles remain host-owned.

An invalid workspace is parsed before the Widget cancels its request or changes
its slot state. Chart import validates structure, plugin versions, indicator
registrations, KlineScript references, and drawing data before it exits replay
or replaces live state. Apply-stage failures after mutation begins still have
the existing best-effort recovery boundary; they do not imply a transaction
across arbitrary host datafeed side effects.

## Developer integration surface (Phase 16.4.3)

Internal hosts may:

- Construct/destroy Widgets with validated options
- Subscribe to `ready` / `state` / `error` / `layout` / `activeChart` / `chart` / `destroyed`
- Choose `styles.mode = "external"` and load `WIDGET_CSS` under CSP `style-src 'self'`
- Use Vanilla (`examples/vanilla/widget-integration.html`) and Next.js
  (`/widget-integration`) fixtures that import the internal module path

Guide: `docs/guides/widget-developer-integration.md`.

## Public API decision boundary

The internal entry point remains `src/widget/index.ts`. No root export,
package subpath, npm metadata, or protected API baseline was changed.

### Distribution proposal for owner review

Recommend a separate optional `@openkline/widget` package. It can publish the
framework-neutral controller and scoped CSS while keeping the Core package's
existing root contract and zero runtime dependencies intact. Its only runtime
peer would be the matching `openkline` Core package; it would not depend on
React or Studio. The tradeoff is coordinated versioning and a second package
artifact, while an `openkline/widget` subpath would be simpler to install but
would place Widget declarations and CSS export conditions in the Core package.

Proposed contract sketch (not exported, stable, or approved):

```ts
import { createOpenKlineWidget } from "@openkline/widget";
import "@openkline/widget/style.css";

const widget = createOpenKlineWidget({
  container,
  datafeed: hostDatafeed,
  storage: hostWorkspaceStorage,
  direction: "rtl",
});
widget.destroy();
```

The ESM entry must remain safe to import during SSR and defer DOM access until
construction. The CSS should be an explicit side-effectful subpath; the JS
entry should remain tree-shakeable. A local ESM consumer check at
`examples/widget-consumer/` imports the current internal entry in Node without
React or Studio. This is a portability fixture, not a package distribution or
public API claim.

## Accessibility and embedding quality (Phase 16.4.4)

Widget CSS raises muted/danger contrast, honors `prefers-reduced-motion`, and
enforces ≥32px control targets (≥44px at ≤640px viewports). Hosts can keep
`examples/vanilla/widget-openkline.css` synchronized via
`scripts/sync-widget-host-css.mjs`. Quality gates live in
`tests/browser/widget-quality-gates.spec.ts` (layouts, RTL/theme, responsive
screenshots, enforced CSP, Mobile Chrome taps).

## Verification boundary

Chromium and Firefox desktop suites cover multi-chart layouts, sync, panels,
Datafeed/composition integrity, modal focus, RTL/theme, CSP enforcement, and
cleanup. Mobile Chrome emulation covers genuine touch hit-testing. WebKit,
Mobile Safari, physical-device, formal assistive-technology, universal CSP
certification, public API, legal, and release gates remain open. See
`docs/reports/phase-16-4-4-cross-browser-accessibility-quality.md`.

## Task 13 package boundary

The unpublished `@openkline/widget` candidate is a thin facade over this
controller. It consumes the existing implementation through the explicit
`openkline/experimental/widget` bridge, so the Widget package does not bundle
a second Core engine. Its `style.css` is an explicit side-effectful entry and
uses the existing Widget selectors scoped beneath `[data-openkline-widget]`.
The candidate is not a stable Widget API or package release. See
[`package-architecture.md`](package-architecture.md) for the exact proposed
declarations and archive boundary.
