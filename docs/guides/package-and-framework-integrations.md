# Package and framework integration guide

The examples in `examples/integrations/` are local consumer projects. Their
`file:` dependencies make it possible to run them against the checked-out
package build without adding frameworks to the Core package. The Next.js
App Router example remains in `examples/nextjs-app-router/`.

`@openkline/widget` is an unpublished experimental candidate. Do not follow
these commands as instructions to install a registry version.

## Build and install local archives

From the repository root:

```sh
npm run build
npm pack --pack-destination /tmp/openkline-task13-packages
npm --prefix packages/react pack --pack-destination /tmp/openkline-task13-packages
npm --prefix packages/widget pack --pack-destination /tmp/openkline-task13-packages
```

Install the local files by their generated filenames in a clean consumer:

```sh
npm install /tmp/openkline-task13-packages/openkline-0.1.0.tgz
npm install /tmp/openkline-task13-packages/openkline-react-0.1.0.tgz
npm install /tmp/openkline-task13-packages/openkline-widget-0.1.0.tgz
```

The final two packages require the compatible Core peer. React TypeScript
projects also need `@types/react`; the React adapter declares it as a peer.
The test script `npm run package:consumer` performs the clean installation
matrix and deletes its temporary consumers after recording versions and
archive checksums.
Each integration project has its own lockfile and dependencies. Run its
production build from that example directory. The cross-framework Chromium
mount, interaction, local-update, resize, and error check is available as
`npm run test:framework:examples` from the repository root.

## Core JavaScript and browser ESM

```ts
import { createChart } from "openkline";

const chart = createChart(container, { autoSize: true, theme: "dark" });
chart.setData(candles);
chart.addIndicator("SMA", { id: "sma-20", parameters: { period: 20 } });
chart.startDrawing("trend-line");
const unsubscribe = chart.subscribe("crosshairMove", (event) => {
  console.log(event.time, event.price);
});
// on disposal
unsubscribe();
chart.destroy();
```

The direct HTML example uses an import map to resolve the package entry in
`node_modules`. For a deployed site with a nested base path, use a bundler that
understands package exports and Worker `new URL(..., import.meta.url)` assets.
The package does not promise a UMD or CommonJS entry.

## TypeScript

Core and adapter declarations were checked as an external consumer under both
`moduleResolution: "NodeNext"` and `"Bundler"`, with `skipLibCheck: false`.
The standalone typecheck fixture is part of `scripts/package-consumer-check.mjs`.
The `examples/integrations/typescript/` project is a Vite TypeScript consumer
with an explicit `Candle` and `Chart` type import.

## React

```tsx
import { useMemo, useRef } from "react";
import { FinancialChart, type FinancialChartHandle } from "@openkline/react";

export function PriceChart({ candles }: { candles: readonly Candle[] }) {
  const chart = useRef<FinancialChartHandle>(null);
  const indicators = useMemo(() => [{
    id: "sma-20",
    indicatorId: "SMA",
    options: { parameters: { period: 20 } },
  }], []);
  return <FinancialChart ref={chart} candles={candles} indicators={indicators}
    autoSize style={{ height: 480 }} />;
}
```

The adapter creates the chart after mount and disposes it on unmount. It keeps
callback refs current, reconciles declarative objects by stable IDs, and does
not recreate the chart for ordinary option changes. The local package consumer
was compiled, imported, and server-rendered with React 18.3.1 and React 19.3.1.
A separate clean Vite production consumer installs the Core and React tarballs,
mounts the adapter in Chromium, executes the packaged KlineScript Worker, and
checks chart disposal with React 19.3.1. The tested adapter peer range remains
`react >=18`; this is not a claim about untested future majors.

## Next.js App Router

Keep chart interaction in a client component. Importing Core does not touch
browser globals; create charts from a mounted container. `FinancialChart` can
be imported in a client component and owns its effect cleanup:

```tsx
"use client";
import { FinancialChart } from "@openkline/react";

export function ClientChart({ candles }: { candles: readonly Candle[] }) {
  return <FinancialChart candles={candles} autoSize style={{ height: 480 }} />;
}
```

The existing App Router application is under `examples/nextjs-app-router/`.
The package consumer check also installs Core and React tarballs into a clean
Next.js 16.4.6 project, runs a production build and server, checks the
server-rendered route and hydrated chart in Chromium, then toggles the chart
off to exercise adapter cleanup.

## Vue 3

`examples/integrations/vue/src/App.vue` creates a Chart in `onMounted`, keeps
it in a `shallowRef` rather than deeply proxying the engine, mutates one
deterministic candle at a time, and releases its timer, subscription, and Chart
in `onBeforeUnmount`.

## Nuxt

`examples/integrations/nuxt/app/app.vue` leaves a server-rendered shell and
loads `openkline` from `onMounted`. It creates no chart during SSR or module
evaluation and disposes the chart, timer, and subscription before unmount.
The project is checked with a production Nuxt build.

## Svelte

`examples/integrations/svelte/src/App.svelte` initializes on mount, guards a
pending dynamic import against a prior unmount, updates deterministic data,
and returns cleanup for its timer, event subscription, and Chart. Run the
production Vite build and `svelte-check` from that directory.

## Angular

`examples/integrations/angular/src/app.component.ts` creates the Chart after
view initialization. Chart rendering, streaming updates, and high-frequency
crosshair observation run outside Angular's zone; a bounded UI status update
re-enters the zone. `ngOnDestroy` clears the interval, unsubscribe callback,
and chart. The project is standalone, uses `OnPush`, and has a production
Angular build.

The framework examples deliberately use direct lifecycle integration. Separate
Vue, Svelte, and Angular adapter packages would duplicate a few lines without
providing shared semantics or enough reusable behavior, so no adapter package
is proposed in this task.

The integration projects pin their framework and build-tool versions in
individual manifests and lockfiles. Run their production checks with:

```sh
npm run build --prefix examples/integrations/typescript
npm run build --prefix examples/integrations/react
npm run build --prefix examples/integrations/vue
npm run build --prefix examples/integrations/nuxt
npm run build --prefix examples/integrations/svelte
npm run build --prefix examples/integrations/angular
```

The Vanilla JavaScript example is served directly from the installed Core ESM
files using a browser import map; run `npm start --prefix
examples/integrations/vanilla`. It exercises the package as browser ESM without
adding a UMD build.

## Widget stylesheet and CSP

The candidate stylesheet is an explicit package subpath:

```ts
import "@openkline/widget/style.css";
import { createOpenKlineWidget } from "@openkline/widget";
```

Bundlers must retain this CSS import. For a strict style policy, load the
stylesheet through the host's approved link or style pipeline and configure
`styles: { mode: "external" }`. The existing injected mode accepts
`styles: { mode: "inject", nonce: cspNonce }`. The CSS applies only beneath
`[data-openkline-widget]`; the tarball browser fixture verifies that a host
button with shared class names is not restyled.

## Worker assets and troubleshooting

KlineScript, backtest, portfolio backtest, and screener create module Workers
from URLs relative to their packaged runtime modules. Keep the emitted Worker
files alongside those modules, and let the production bundler preserve the
relative asset relationship. The local tarball test starts a KlineScript
Worker from the installed archive. In SSR, importing Core is safe; invoking a
Worker API without a Worker-capable runtime reports an explicit error. No
remote executable code is loaded.

When a bundler reports a missing package subpath, check that it honors the
package `exports` map and that the installed tarball contains the expected
declarations and Worker assets. Do not add a `paths` alias to `src/` as a
consumer workaround. `npm run package:consumer` is the artifact-level
reference check.
