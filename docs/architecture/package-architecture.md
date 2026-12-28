# Package architecture and local distribution candidates

Status: Task 13 local package qualification. These are unpublished package
candidates. A clean local install is evidence about the archive and consumer
boundary; it is not release approval or a stable API declaration.

## Package graph

```mermaid
flowchart LR
  Core[openkline\nESM + declarations\nzero runtime dependencies]
  React[@openkline/react\nReact adapter]
  Widget[@openkline/widget\nexperimental candidate]
  React -->|peer: openkline| Core
  React -->|peer: react + @types/react| Host[Host application]
  Widget -->|peer: openkline| Core
  Host --> React
  Host --> Widget
  CSS[Widget style.css\nscoped, required side effect] --> Host
  Core -->|module Workers\nrelative to import.meta.url| WorkerAssets[Worker assets in Core tarball]
```

| Package | Runtime dependencies | Peer dependencies | Development-only ownership |
| --- | --- | --- | --- |
| `openkline` | None | None | TypeScript, Playwright, test and build tools |
| `@openkline/react` | None | `openkline ^0.1.0`, `react >=18`, `@types/react >=18` | React adapter compilation and tests |
| `@openkline/widget` | None | `openkline ^0.1.0` | Candidate facade/declaration build; CSS is emitted from the existing Widget source |

The React and Widget adapters depend on one installed Core package. Neither
adapter bundles another financial engine. Core does not import React or Studio
application code at runtime. The Widget candidate forwards the existing
controller and its shared private implementation through the single
`openkline/experimental/widget` package subpath. That bridge is an explicit
experimental API proposal. It is not a new export from `src/index.ts` and does
not alter the protected root export inventory.

Core's package `files` allowlist includes the Widget implementation needed by
that subpath. The Studio application entry and private Studio orchestration
remain excluded. The candidate package contains only its generated ESM entry,
declaration, CSS, and package manifest. Its stylesheet has a declared side
effect so bundlers retain `@openkline/widget/style.css`; the rules are scoped
under `[data-openkline-widget]`.

## Exports and browser assets

- `openkline` exports its existing root ESM/type entry.
- `openkline/experimental/widget` is the proposed internal bridge used by the
  unpublished Widget candidate. Do not use it as an established stable API.
- `@openkline/react` retains its existing root export.
- `@openkline/widget` and `@openkline/widget/style.css` are local candidates.
- KlineScript, backtest, portfolio-backtest, and screener Workers are emitted
  beside their runtime modules and are created with module-relative URLs.
- The Core ESM graph can be used by a modern browser import map. See the
  standalone Vanilla example; use a normal package-aware bundler for deployed
  applications and nested base paths.

No CommonJS or UMD output is proposed. Core imports are SSR-safe; chart
construction still requires a real browser container. Worker initialization
is deferred until a Worker-backed operation is requested.

## Candidate Widget contract for owner review

The declarations generated in `packages/widget/dist/index.d.ts` are the exact
candidate contract. They forward the existing `WidgetOptions` and Widget
methods; the facade does not reimplement behavior. The intended construction
shape is:

```ts
import { createOpenKlineWidget } from "@openkline/widget";
import "@openkline/widget/style.css";

const widget = createOpenKlineWidget({
  container,
  data: deterministicCandles,
  chartOptions: { theme: "dark", direction: "ltr" },
  layout: "single",
});

const stop = widget.subscribe((event) => {
  if (event.type === "error") console.error(event.error);
});

widget.addIndicator("SMA", { id: "primary-sma", parameters: { period: 20 } });
widget.startDrawing("trend-line");
const document = widget.exportComposition();
widget.importComposition(document);
widget.setSynchronization({ enabled: true, crosshair: true });
stop();
widget.destroy();
```

The candidate includes data/datafeed configuration, identity changes, themes,
direction, labels, feature visibility, layout and active-chart selection,
indicators, drawing tools, workspace and composition import/export,
synchronization, trusted plugin installation, subscription, and destruction.
It also exposes the existing `getDiagnostics()` snapshot. The owner should
review whether that diagnostic method belongs in a future stable contract.
`WidgetOptions.container` is host-owned; each Widget owns the DOM it appends
inside that container and its created charts. Hosts own provider credentials,
market data, and storage adapters.

The candidate does not add a remote loader, marketplace, package downloader,
or executable workspace content. `styles.mode: "external"` lets the host load
the CSS itself. `styles.mode: "inject"` remains available for existing
integrations and accepts a CSP nonce. The extracted stylesheet must stay in the
document while at least one injected Widget instance uses it.

## Candidate archive policy

`npm pack` is run locally for all three artifacts. Consumer verification
installs those `.tgz` files into temporary directories outside the source
tree; it does not use a TypeScript alias, source symlink, or direct `dist`
import. No tarball is uploaded to a registry. License/provenance review and
the existing owner-controlled licensing gate remain separate.
