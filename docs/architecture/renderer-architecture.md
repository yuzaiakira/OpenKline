# Renderer Architecture

Status: internal Canvas2D renderer boundary, shared scene/coordinates and WebGL2 hybrid backend implemented on `staging` in Task 05. Canvas2D remains the public default; renderer mode selection is internal.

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
  F[Internal renderer factory] --> B[CanvasRenderer default]
  F --> H[HybridRenderer internal modes]
  H --> CBG[Canvas2D backdrop]
  H --> W[WebGl2Renderer series layer]
  H --> CFG[Canvas2D foreground]
  H --> FC[Full Canvas2D fallback]
  B --> A[CanvasAnnotationPainter]
  CBG --> A
  CFG --> A
  B --> U[Canvas paint utilities and candle LOD]
  W --> WG[WebGL series geometry and buffers]
  G --> B
  G --> H
  M --> C
```

- `Chart` remains the public facade and owns model mutations, interaction policy, plugins, drawing state, and high-level scene preparation. It holds the `ChartRenderer` interface and an `HTMLElement` input surface. It does not import, construct, or read the Canvas2D implementation.
- `src/renderer/contract.ts` defines the internal `ChartRenderer`, factory, capability declaration, invalidation kinds, and scene/frame types.
- `src/renderer/renderer-factory.ts` is the composition root. The default is Canvas2D. A per-container weak override is available only to internal tests and does not change `createChart` or `Chart` construction.
- `src/core/chart-coordinates.ts` owns pane layout, scale domains, time/price transforms, inverses, and logical/device-pixel helpers. It has no Canvas2D dependency.
- `src/renderer/render-scheduler.ts` owns frame coalescing and cancellation.
- `src/renderer/canvas-renderer.ts` owns Canvas2D canvas resources, full-frame or backdrop/foreground painting, and the cached crosshair underlay.
- `src/renderer/hybrid-renderer.ts` owns the stable accessible interaction host and composes backdrop, GPU series and foreground layers. It switches to a full Canvas2D renderer in place on initialization, feature, runtime or recovery failure.
- `src/renderer/webgl/webgl2-renderer.ts` owns the WebGL2 canvas, context events, shader/program/VAO/VBO resources, pane scissor, reusable typed geometry storage, draw submission and renderer diagnostics.
- `src/renderer/webgl/webgl2-series-geometry.ts` projects all nine financial series types using the shared `TimeScale`/`PriceScale`, retains existing candle LOD behavior and emits batched triangle geometry in logical CSS pixels.
- `src/renderer/webgl/webgl-context-pool.ts` caps active page contexts at four and releases a slot on disposal/fallback.
- `src/renderer/canvas-annotation-painter.ts` paints drawing geometries, selection handles, and plugin overlay commands. It cancels retained image loads on disposal and ignores callbacks from stale scene revisions.
- `src/renderer/canvas-paint-utils.ts` shares Canvas2D line-width and alpha normalization. Existing candle LOD remains in `candle-lod.ts`.

At the Task 04 start (`f30502b`), `src/chart.ts` was 6,440 lines and `src/renderer/canvas-renderer.ts` was 1,091 lines. They are 6,404 and 768 lines after the extraction. The renderer reduction comes from moving shared pane/scale transforms, renderer contracts and scheduling, and drawing/plugin annotation painting into separate modules; `Chart` remains the existing broad facade because its public behavior and non-rendering responsibilities were kept in scope. `CanvasRenderer` still owns the established series, grid, axis, marker, crosshair, and tooltip paint algorithms.

For Task 05, `src/chart.ts` remains 6,404 lines and has no direct concrete-backend dependency. `CanvasRenderer` grew from 768 to 786 lines to support shared full/backdrop/foreground modes; the new WebGL implementation is split between `hybrid-renderer.ts` (213 lines), `webgl2-renderer.ts` (363 lines), and `webgl2-series-geometry.ts` (345 lines). Chart orchestration still owns model mutation and interaction policy; backend composition, GPU resources, geometry projection, and fallback now live behind the renderer factory.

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

Canvas2D remains the public default and complete fallback. Full Canvas2D preserves the original order: background; pane grid and price labels; clipped pane series; current-price marker; drawings and selection handles; plugin overlays; time labels; crosshair and tooltip. The same painter is used in three private modes: a full scene, a backdrop containing background/grid/axes, and a transparent foreground containing current-price markers/annotations/labels/crosshair. Algorithms are shared; the split does not create a second Canvas2D implementation.

CanvasRenderer creates and sizes each layer canvas. In hybrid mode the three canvases are stacked with `pointer-events:none`; Chart receives a stable wrapper `div` with the same role, accessible label, focusability, `touch-action`, cursor and event listeners throughout WebGL startup, loss, restoration and fallback. The wrapper is not replaced when a backend changes. Canvas2D annotation painting retains its existing image-load cancellation and scene-revision checks.

## WebGL2 backend and hybrid composition

`HybridRenderer` composes the order `Canvas2D backdrop → transparent WebGL2 series → Canvas2D foreground`. The GPU layer renders only series and bands. Text, axis labels, indicator labels, current-price markers, drawings, selection handles, plugin overlays, crosshair and tooltips remain Canvas2D. Pane scissor rectangles use the same `RendererScene.clipPanes` and CSS-pixel layout as the Canvas2D layers. The transparent WebGL canvas blends over the background; no pixel readback from WebGL is used.

`WebGl2Renderer` compiles a small position/color shader pair, links one program, and owns one VAO and reusable dynamic vertex buffer. CPU geometry is written into a growable interleaved typed array and uploaded with `bufferSubData`; the GPU buffer is allocated again only when capacity must grow. Geometry from all visible series in one pane is batched into one draw call, preserving pane and series order. The context is alpha-enabled, depth/stencil are disabled, blending uses source alpha, and pane scissor is applied in device pixels. No raw epoch timestamp or large price reaches a shader: `TimeScale` and `PriceScale` project inputs to local CSS pixels first. DPR affects only backing-store dimensions, viewport and scissor.

### GPU series coverage

| Series | WebGL2 geometry | Canvas2D composition/fallback notes |
| --- | --- | --- |
| Candlestick | Wick and body quads; shared candle LOD | Style colors are per direction; normal candle line width retains the Canvas2D fixed one-pixel behavior. |
| Hollow candlestick | Wick, outlined up body and filled down body | Uses the same candle LOD and style color precedence. |
| OHLC | Batched wick and open/close tick segments | Uses existing candle LOD and configured line width. |
| Heikin-Ashi | Derived candle snapshot, no extra financial recomputation | Existing no-aggregation display behavior is retained. |
| Line | Batched thick segments; pixel-bucket extrema reduction for dense data | Non-finite projections break segments. |
| Area | Segments plus translucent fill to the zero baseline | Canvas2D still supplies axis text/labels. |
| Baseline | Above/below fill, crossing split, line and baseline | Uses shared raw/display scale transformation. |
| Volume | Bars around zero with per-point override colors | Negative values are retained. |
| Histogram | Bars around zero with per-point/style colors | Negative values are retained. |
| Indicator bands | Filled paired upper/lower series quads | Text and values remain in Canvas2D. |

All nine series types and band fills are exercised in Chromium browser tests, including multiple panes, high-epoch times, large prices, negative histogram values and per-point color overrides. Unsupported CSS color syntax, a missing WebGL2 context, shader/link/resource failure, or runtime geometry failure transitions to a full Canvas2D frame with the latest Chart model and viewport. No unsupported primitive is silently omitted. GPU parity is raster-equivalent within browser anti-aliasing differences, not pixel-identical.

### Selection, fallback and diagnostics

`renderer-factory.ts` supports internal per-container `canvas2d`, `webgl2` and `auto` modes for tests and the Renderer Lab. Ordinary `createChart()` still chooses Canvas2D, and no public constructor option or export was added. `auto` attempts WebGL2 and falls back when context creation, the context budget, shader setup, supported color conversion, or rendering fails. The page-level WebGL context pool allows four contexts; excess charts fall back independently.

The hybrid diagnostics record requested mode, actual backend, all GPU series types, hybrid layer use, fallback reason, context state and scene revision. WebGL diagnostics also track render and draw calls, typed buffer allocations, cumulative bytes uploaded, resource sets/releases, and active/maximum context count. They omit exact GPU strings and are internal to the test/demo factory.

### Context loss and resource ownership

The WebGL canvas listens for `webglcontextlost` and `webglcontextrestored`. Loss is prevented from becoming an unhandled browser default, marks the context unavailable and stops draw submission while the hybrid continues to update Canvas2D layers and retain the latest frame. The `WEBGL_lose_context` control is captured before loss because browsers may no longer return the extension while lost. Restoration recompiles/relinks resources and replays the newest frame. Recovery has one browser restoration attempt and a five-second timeout; a failed compile, link, resource creation or timeout disposes the GPU layer and mounts Canvas2D inside the same interaction wrapper. Context events are removed before canvas disposal and the context budget slot is released on normal destruction and fallback.

### WebGL2 integration and limits

The WebGL2 backend consumes visible series references, the shared scales, pane clips, theme and presentation options. Canvas2D paints text and annotations in the same scene order. Capability negotiation is internal and per-chart; unsupported input or a failed GPU lifecycle transitions to the documented Canvas2D fallback. Context recovery rebuilds only GPU-owned resources from the latest scene. The chart model, datafeeds, drawings, viewport and synchronization state are not reconstructed. A future public renderer setting should be proposed separately after compatibility and performance evidence justify its stability contract.

#### Performance evidence

The final benchmark ran three warmups and 20 pan/zoom frame samples per scenario (10 correction samples), at 1200×620 CSS pixels and DPR 1. Firefox 157 headless reported an AMD renderer class, matching the host's accelerated AMD GLX device; Chromium 158 headless used SwiftShader and is software WebGL. Results across browsers are not a controlled comparison of hardware versus software. The metric is action-to-next-animation-frame, not completed GPU time: WebGL timer queries and readback are intentionally absent.

| Browser path | Scenario | Canvas2D p50/p95 ms | WebGL2 p50/p95 ms |
| --- | --- | ---: | ---: |
| Firefox headless (AMD driver-reported) | 10k pan/zoom | 16/18 | 16/18 |
| Firefox headless (AMD driver-reported) | 100k pan/zoom | 40/45 | 18/23 |
| Firefox headless (AMD driver-reported) | 100k append | 44/48 | 21/23 |
| Chromium headless (SwiftShader) | 10k pan/zoom | 16.5/17.2 | 16.7/17.3 |
| Chromium headless (SwiftShader) | 100k pan/zoom | 34.2/36.0 | 19.8/22.2 |
| Chromium headless (SwiftShader) | 100k append | 37.6/41.0 | 22.8/24.3 |

Crosshair-only updates stayed at roughly one browser frame in both modes and did not add WebGL scene draw calls. Historical corrections were mixed (Firefox 100k: Canvas2D 116/137 ms, WebGL2 104/122 ms; Chromium SwiftShader: 127.8/168.7 ms and 117.3/144 ms). A 1,000-drawing setup was slower in Chromium SwiftShader with WebGL2 (1,871.7 ms vs 1,598.8 ms); its subsequent pan samples were 16.6/16.9 ms versus 16.6/17.8 ms. In Firefox that setup was 3,050 ms with WebGL2 and 3,670 ms with Canvas2D; pan samples were 17/19 and 16/19 ms. At 100k, the WebGL renderer submitted two pane draws over 63 frames and allocated two GPU buffers; cumulative uploaded geometry was about 81.8 MB for the measured scene updates. These action-to-frame figures do not establish completed GPU time or a universal speedup. Chromium heap readings did not decrease after destroy and Firefox exposed no heap readings, so no memory improvement is claimed; repeated lifecycle tests did confirm zero page canvases and zero active pooled contexts after cleanup. The benchmark output files and screenshot manifest remain outside the repository at `/tmp/openkline-task05/`; the visual manifest covers 22 scenarios and 43 captures.

## Compatibility and current limits

There are no new public renderer exports, constructor arguments, mandatory framework dependencies, or protected API snapshot changes. Core remains framework-independent; React, Widget, Studio, Terminal and vanilla consumers continue to call the same `createChart` API. Existing Canvas2D is still the default.

Only crosshair has a separate invalidation path. Pan/zoom and data changes rebuild projected geometry and upload the visible series batch; there is no incremental GPU data cache for unchanged visible data across viewport frames. One GPU draw call is issued per non-empty pane, so very large pane/series counts increase submissions. A WebGL1-only browser is not supported by this backend and falls back to Canvas2D. Firefox/WebKit/mobile coverage depends on installed browser binaries and WebGL drivers; software WebGL evidence must not be represented as physical GPU performance. Physical Android/iOS device behavior has not been verified by this desktop browser run.
