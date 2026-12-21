# Renderer Architecture

Status: internal renderer boundary and Canvas2D migration implemented on `staging` in Task 04. WebGL2 is a future backend and is not implemented here.

## Previous structure

`Chart` created and owned an `HTMLCanvasElement`, assigned its backing-store dimensions, accessed the 2D context to save and restore crosshair pixels, and constructed `CanvasRenderer` directly. Chart interactions and the renderer each rebuilt pane bounds and scale transforms. Viewport redraws and crosshair redraws used separate scheduling and image state in `Chart`.

`CanvasRenderer` combined canvas lifetime with coordinate creation and painting for series, indicators, drawings, plugin overlays, grid, price/time labels, current-price labels, crosshair, and tooltip. The `ChartModel` already returned cached visible-data snapshots; the renderer did not need a full OHLCV copy, but Chart and CanvasRenderer could calculate different transform objects for the same frame.

## Current module boundaries

```mermaid
flowchart LR
  C[Chart facade and interaction] --> M[ChartModel snapshots]
  C --> G[Shared chart coordinates]
  C --> S[RenderScheduler]
  S --> P[ChartRenderer port]
  F[Internal renderer factory] --> P
  F --> B[CanvasRenderer]
  B --> A[CanvasAnnotationPainter]
  B --> U[Canvas paint utilities and candle LOD]
  G --> B
  M --> C
```

- `Chart` remains the public facade and owns model mutations, interaction policy, plugins, drawing state, and high-level scene preparation. It holds the `ChartRenderer` interface and an `HTMLElement` input surface. It does not import, construct, or read the Canvas2D implementation.
- `src/renderer/contract.ts` defines the internal `ChartRenderer`, factory, capability declaration, invalidation kinds, and scene/frame types.
- `src/renderer/renderer-factory.ts` is the composition root. The default is Canvas2D. A per-container weak override is available only to internal tests and does not change `createChart` or `Chart` construction.
- `src/core/chart-coordinates.ts` owns pane layout, scale domains, time/price transforms, inverses, and logical/device-pixel helpers. It has no Canvas2D dependency.
- `src/renderer/render-scheduler.ts` owns frame coalescing and cancellation.
- `src/renderer/canvas-renderer.ts` owns the canvas element, backing store, full-frame composition, and the cached crosshair underlay.
- `src/renderer/canvas-annotation-painter.ts` paints drawing geometries, selection handles, and plugin overlay commands. It cancels retained image loads on disposal and ignores callbacks from stale scene revisions.
- `src/renderer/canvas-paint-utils.ts` shares Canvas2D line-width and alpha normalization. Existing candle LOD remains in `candle-lod.ts`.

At the Task 04 start (`f30502b`), `src/chart.ts` was 6,440 lines and `src/renderer/canvas-renderer.ts` was 1,091 lines. They are 6,404 and 768 lines after the extraction. The renderer reduction comes from moving shared pane/scale transforms, renderer contracts and scheduling, and drawing/plugin annotation painting into separate modules; `Chart` remains the existing broad facade because its public behavior and non-rendering responsibilities were kept in scope. `CanvasRenderer` still owns the established series, grid, axis, marker, crosshair, and tooltip paint algorithms.

## Renderer port

The contract separates mounting and resource ownership from chart orchestration. It covers:

- Mounting an input surface, dimensions, and device-pixel ratio.
- Resize, theme and accessibility updates, cursor updates, and disposal.
- Full scene frames and transient overlay frames.
- Capability declaration for series types, panes, drawings, plugin overlays, crosshair, tooltips, and DPR.
- Revisioned render inputs and invalidation reasons (`scene`, `data`, `viewport`, `layout`, `theme`, `drawing`, `overlay`, and `crosshair`).

The contract is internal and is not re-exported from the package root. The browser test injects a fake renderer through the internal per-container factory seam. `createChart` still selects Canvas2D by default.

## Scene and ownership

`RendererScene` contains a revision, read-only references to model-owned visible series/pane/time arrays, one shared coordinate system, pane clip rectangles, theme and presentation options, drawing projections, selected drawing IDs, plugin overlay commands, and a projected current-price marker. Indicator outputs are ordinary series snapshots in their owning panes. Crosshair and tooltip inputs travel in the frame and are recomputed by the renderer from the same model snapshot and coordinate system.

Scene preparation does not clone complete OHLCV or indicator arrays. It creates small per-frame collections for visible drawings, selected IDs, and overlay commands where required by existing APIs. Analytical prices, indicator values, timestamps, drawing anchors, and raw candles remain unchanged by coordinate and paint operations.

The coordinate system is expressed in logical CSS pixels. It retains `TimeScale` and `PriceScale` instances for conversion in both directions. It uses the existing linear, logarithmic, percentage, indexed, inverted, manual-range, left/right axis, RTL, and multi-pane rules. DPR is applied by the backend to the canvas backing store; it does not change the logical values used by pointer events, drawing geometry, or plugin commands.

Chart caches the coordinate system for the current model snapshot, dimensions, DPR, direction, and resolved price-scale configuration. Rendering, drawing projection/hit testing, crosshair events, viewport interactions, and plugin render contexts read that same cached transform set.

## Scheduling and invalidation

Model changes stay synchronous. Explicit data, layout, theme, and drawing invalidations flush synchronously because existing public operations render before returning. High-frequency viewport changes coalesce into one animation-frame request. Crosshair-only updates restore the Canvas2D renderer's clean underlay and redraw only the crosshair and tooltip. If a scene frame is already queued, the latest crosshair joins that frame instead of causing a redundant synchronous paint.

Each Chart owns its scheduler. A synchronous scene request cancels a queued frame and flushes the latest model state; destroy cancels pending work and prevents later callbacks. Canvas2D paints full scenes for non-crosshair invalidations to preserve clipping, alpha blending, and painter order. Independent cached layers are deferred until measurement shows they help without changing semantics. The scheduler does not run continuously.

## Canvas2D rendering and lifecycle

Canvas2D remains the only production backend. It preserves the existing order: background; pane grid and price labels; clipped pane series; current-price marker; clipped drawings and selection handles; clipped plugin overlays; time labels; crosshair and tooltip. Existing series algorithms and drawing geometry are retained.

CanvasRenderer creates and appends the canvas during `mount`, sizes its backing store during `resize`, and owns its pixel underlay and render caches. Chart owns pointer/touch listeners on the returned surface and removes them before calling `dispose`. CanvasRenderer clears the backing store and removes the surface. The annotation painter clears pending image callbacks on disposal and checks scene revision before applying late image loads.

## WebGL2 integration plan

A future WebGL2 backend should consume the same scene revision, visible series references, pane clip geometry, scale instances, current-price marker, drawings, selection, overlays, theme, and presentation options. It must not rebuild financial calculations or invent a second coordinate model.

GPU-rendered series can coexist with Canvas2D or DOM labels and overlays if all layers use the shared logical coordinates and the compositor preserves the declared painter order, clip boundaries, alpha rules, and hit-test locations. A mixed backend must make ownership of each layer explicit and avoid drawing the same layer twice.

Before runtime selection is exposed or enabled, composition must compare requested features with `RendererCapabilities.seriesTypes` and feature flags, choose a backend only when it can fulfill the scene, and fall back to Canvas2D for unsupported feature combinations. Runtime selection remains internal until the contract and fallback have been exercised against the full suite.

The WebGL2 backend must scale its drawing buffer by DPR while keeping interaction coordinates logical, handle `webglcontextlost` by suspending submissions and retaining the newest scene revision, recreate programs/buffers/textures after restoration, reject stale async frames, and release all GPU resources on disposal. If context restoration fails, the composition root must dispose the failed backend and mount Canvas2D using the latest scene and dimensions.

## Compatibility and current limits

There are no new public renderer exports, constructor arguments, mandatory framework dependencies, or public API snapshot changes. Core remains framework-independent; React, Widget, Studio, Terminal, and vanilla consumers continue to use the same `createChart` API.

Only crosshair has a separate paint path today. Other scene invalidations still redraw Canvas2D in full. `getPluginRenderContext()` retains its existing defensive copying behavior for plugin callbacks, outside the backend-neutral renderer scene. WebGL2 selection, context recovery, GPU/Canvas layer composition, and physical-device verification remain future work.
