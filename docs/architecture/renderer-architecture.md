# Renderer Architecture

Status: internal renderer boundary, shared scene/coordinates, WebGL2 hybrid backend and display/data-pipeline optimizations implemented on `staging` through Task 06. Canvas2D remains the public default; renderer mode selection is internal.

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

For Task 05, `src/chart.ts` remains 6,404 lines and has no direct concrete-backend dependency. `CanvasRenderer` grew from 768 to 786 lines to support shared full/backdrop/foreground modes; the new WebGL implementation is split between `hybrid-renderer.ts` (213 lines), `webgl2-renderer.ts` (367 lines), and `webgl2-series-geometry.ts` (345 lines). Chart orchestration still owns model mutation and interaction policy; backend composition, GPU resources, geometry projection, and fallback now live behind the renderer factory.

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

For indicator outputs, `Chart` projects non-null values into ordinary series
data and carries a private map of the first timestamp after each null run in
`RendererScene.seriesBreaks`. Canvas2D and WebGL2 split line and band geometry
at those times; this keeps warm-up gaps and missing-volume gaps from being
visually bridged. Point LOD preserves the break timestamp. The map is internal
scene metadata and does not change public point or workspace contracts. Pane
clipping, time/price transforms, scale inputs, and crosshair lookup continue to
use the same source timestamps and values in both renderers.

Pane layout reserves the main price pane before reducing secondary preferred
heights. It preserves configured secondary minimums while they fit, distributes
remaining height across their preferred-height extras, and gives a crowded main
pane up to 160 logical pixels when available. On compact viewports, the main
pane target stays within the upper 32 percent; when even pane minimums exceed
the available height, all minimums scale together to keep bounds within the
canvas. Canvas2D and WebGL2 consume these same pane bounds and clips.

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
| Heikin-Ashi | Derived candle snapshot, no extra financial recomputation | Shared display-only candle LOD preserves visible OHLC extrema. |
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

Crosshair-only updates stay on the Canvas2D foreground path; drawing-only invalidations repaint foreground annotations without rebuilding the GPU series batch. Pan/zoom and data changes rebuild projected geometry and upload the visible series batch; there is no incremental GPU data cache for unchanged visible data across viewport frames. One GPU draw call is issued per non-empty pane, so very large pane/series counts increase submissions. A WebGL1-only browser is not supported by this backend and falls back to Canvas2D. Firefox/WebKit/mobile coverage depends on installed browser binaries and WebGL drivers; software WebGL evidence must not be represented as physical GPU performance. Physical Android/iOS device behavior has not been verified by this desktop browser run.

## Task 06 data, indicator and display pipeline

The authoritative stores remain the source of truth. `CandleStore` and `PointStore` now expose internal readonly views and mutation revisions for renderer/calculation consumers, plus fixed-size range summaries used by time-range queries. Chronological append and latest-point replacement update the backing store and affected summary block in place; historical insertion/correction invalidates the affected summaries and preserves sorted, validated public semantics. The shared series time axis reuses its cached union for chronological appends/replacements that cannot change earlier ordering. Public getters still return defensive data where they did before; internal callers use the view seam to avoid a second full clone.

The built-in indicator engine keeps per-indicator input revision/configuration and incremental state for append and replacement of the latest candle. Rolling windows update their bounded state; recursive indicators carry the preceding accumulator. A correction at an earlier candle invalidates and recomputes the full affected recursive output rather than assuming that its effect ends after a fixed number of points. Indicator-configuration changes and custom/KlineScript calculations continue through the full reference calculation path. The outputs remain synchronous, and tests compare incremental appends/replacements and corrections with the reference full computation, including warm-up and sparse-value behavior.

`src/renderer/candle-lod.ts` supplies display-only pixel-bucket reduction to Canvas2D and WebGL2. Candle buckets retain open/close and high/low extrema in chronological order; line-like series keep first/last/minimum/maximum values and break at gaps; histogram/volume buckets retain per-style extrema so positive/negative values and color changes are not merged away; paired band inputs use matching bucket boundaries. The render projections do not alter store data, indicator arrays, timestamps, drawings, replay state or APIs. The viewport still determines the level of detail, so zooming back in returns to detailed points. Renderer geometry remains in the shared CSS-pixel coordinate system.

The WebGL renderer continues to prepare geometry for viewport/data/style/layout changes, using retained typed-array capacity and batched pane uploads. This task did not add projected-geometry reuse across different viewport transforms; such reuse would require matching source revision, scales, pane bounds, DPR and styles. Drawing-only invalidations avoid WebGL series rebuild/upload, and crosshair-only updates retain the foreground-only path. Drawing projection and hit testing still scale with the drawing collection; no spatial index was added because measured pan frames are close to, but do not consistently meet, the 16.7 ms target.

### Task 06 benchmark evidence

Baseline and final WebGL benchmark runs used the same Linux x64 host (AMD Ryzen 9 7900X3D, 24 logical CPUs), Node v24.22.1, headless Chromium 158, 1200×620 CSS-pixel viewport, DPR 1, three warmups, 20 pan/zoom samples and 10 correction samples. Chromium reported software WebGL/SwiftShader. The metric is synchronous update duration or input-to-next-`requestAnimationFrame`; it is not completed GPU work. Baseline and final benchmark scripts include the same 10k/100k interaction scenarios; the final run adds 1m candles and separates synchronous mutation from next-frame latency. The historical Task 05 Firefox/AMD run is preserved above and is not mixed into this controlled same-browser comparison.

| Mode and scenario | Baseline p50/p95 | Task 06 p50/p95 | Notes |
| --- | ---: | ---: | --- |
| Canvas2D 100k create + first scene | 333.9 ms | 79.5 ms | Same deterministic candle fixture. |
| WebGL2 100k create + first scene | 276.2 ms | 91.8 ms | Software WebGL; geometry preparation still costs CPU time. |
| Canvas2D 100k pan/zoom → next frame | 35.1/37.2 ms | 30.0/33.5 ms | Improvement, still above one 16.7 ms frame. |
| WebGL2 100k pan/zoom → next frame | 19.6/21.2 ms | 16.9/18.2 ms | Near one frame; not completed GPU timing. |
| Canvas2D 100k all 17 indicators | 7,075.5 ms | 1,248.0 ms | Calculation plus render scheduling; the 1 s target is still missed. |
| WebGL2 100k all 17 indicators | 6,115.5 ms | 1,679.4 ms | Hybrid/software path; slower than Canvas2D in this run. |
| Canvas2D 100k first indicator frame | 25.5 ms | 15.9 ms | Next-frame metric after first calculation/add. |
| WebGL2 100k first indicator frame | 189.3 ms | 16.7 ms | Next-frame metric after first calculation/add. |
| Canvas2D 100k five historical corrections | not isolated in baseline | 474.6/489.3 ms | Final p50/p95 total, including recomputation and synchronous render; exceeds 250 ms. |
| WebGL2 100k five historical corrections | not isolated in baseline | 357.3/371.0 ms | Final p50/p95 total; still exceeds 250 ms. |
| Canvas2D 1m create + first scene | not measured | 996.4 ms | Dataset loaded and remained interactive. |
| WebGL2 1m create + first scene | not measured | 1,066.3 ms | Software WebGL; no hardware acceleration claim. |
| Canvas2D 1m pan/zoom → next frame | not measured | 56.1/59.4 ms | Exceeds one frame. |
| WebGL2 1m pan/zoom → next frame | not measured | 32.8/36.2 ms | Exceeds one frame. |

The 100k chart-level append medians were 32.4 ms Canvas2D and 12.5 ms WebGL2 for the benchmark chart, which includes EMA and RSI updates; this is not a standalone store-only append measurement and misses the 5 ms objective. The all-indicator run's last-add-to-frame measurements were 81.9 ms Canvas2D and 143.5 ms software WebGL2. The 100k dense Canvas2D benchmark reached roughly 33 ms fit/navigation for Heikin-Ashi and candle styles. Histogram/volume `fillRect` commands fell from approximately 99k to 3.4k during navigation while preserving per-color extrema, but this run remained bounded by its frame-wait instrumentation and does not establish a sub-16.7 ms frame. In the verified final run with 1,000 drawings, pan p50/p95 was 16.6/17.1 ms Canvas2D and 16.5/45.2 ms software WebGL2 (the latter had a noisy tail). Four-chart pan was 16.7/17.0 ms Canvas2D and 16.7/17.1 ms software WebGL2. These are measured observations, not a general GPU speed claim.

The lifecycle run performed 20 repeated create/destroy cycles at one, two and four panels. Page canvases and active context registrations returned to zero after every final teardown; dispose p50/p95 was approximately 2.7/3.6 ms, 4.5/5.4 ms and 9.9/11.1 ms. JavaScript heap readings were equal before and after destruction in the collected records and are inconclusive about retained heap; WebGL memory is not exposed by these measurements. The million-candle run completed but temporarily used about 1.8 GB process RSS. The final verified WebGL benchmark log is `/tmp/openkline-task06-webgl-verified-final.log`; no explicit GPU timer-query result or physical-device measurement is claimed.

### Task 09.1 derived-data and indicator corrections

The Heikin-Ashi display series uses the raw candle store revision and mutation
index. A chronological append derives only the new final candle, while still
copying the current output array so an earlier renderer snapshot remains
unchanged. A replacement or historical insertion retains the valid derived
prefix and recalculates the recursive suffix. The candle LOD index can reuse
prior block summaries when source identity and mutation revisions are
contiguous, even if the derived array object is new. This avoids full
conversion work but does not remove the O(n) output-array copy on append.

The three built-in rolling-extrema calculations (Stochastic %K, Williams %R
and Donchian Channels) use shared monotonic index queues. Historical built-in
indicator corrections retain output points before the affected time and replay
from a per-instance correction checkpoint through the entire suffix. Custom
indicators keep the full reference calculation path. Trusted built-in output
series can signal that their timestamps are already covered by the primary
candle axis, avoiding a redundant shared-axis union rebuild during update.
That signal is internal to Chart and is not used for arbitrary public data.

Task 09.1's matched 100k results are in
[`10-task-09-1-hardening-closure.md`](../audits/openkline-improvement/10-task-09-1-hardening-closure.md).
The exact HA append p50/p95 fell from 10.7/24.8 ms to 3.4/9.4 ms, while
100k fit/navigation stayed about 33 ms in the dense harness. The one-million
pan p95 result moved from 17.6 ms to 17.0 ms in one run and the browser
used-heap proxy was unchanged. Five-correction and software-WebGL2
all-indicator targets remain above target. These timings do not measure
completed paint or GPU completion.

The paired visual evidence is outside the repository under `/tmp/openkline-task06/visuals-final/manifest.json` (22 scenarios, 43 captures). It includes every listed chart style in light/dark themes, DPR 2 with RTL/right-axis, narrow RTL multi-pane volume, unavailable-WebGL fallback and context restoration. Matching Canvas2D captures against the Task 05 deterministic set were pixel-identical; cross-backend WebGL raster output has expected antialiasing differences, with no missing layer or alignment defect in the reviewed captures. Browser evidence is Chromium plus Firefox; WebKit and Mobile Safari launch were blocked by missing `libicu74` and `libflite1`, and no physical Android/iOS device was tested.

### Remaining performance limits

- Five 100k historical corrections and adding all 17 indicators over 100k still miss their target. Correct historical updates invalidate recursive results to the end of the series. Follow-up work should profile batched correction APIs and shared intermediate indicator computations without changing synchronous semantics or indicator values.
- One-million-candle loading succeeds but costs about one second for Canvas2D and more for software WebGL2; 1m pan/zoom remains well over 16.7 ms. The current visible geometry builder still scans the visible source span and has no GPU-side LOD cache.
- A 1,000-drawing pan p95 is near or above the frame target and hit testing has no spatial candidate index. Indicator calculations remain CPU-side in both backends.
- Same-host software-WebGL results are useful for this implementation comparison, but they do not verify hardware GPU throughput. The browser compatibility suite retains known Mobile Chrome chart-workbench shell failures; the separate compatibility note records exact baseline comparisons and unavailable WebKit environments.

### Task 09.2 pane-geometry reuse and current dense measurements

The software-WebGL2 all-indicator workload now reuses unchanged per-pane
geometry when indicators are added to another pane. This reduces repeated
projection/build work without deferring synchronous API operations or changing
render events. In the current Chromium 156 SwiftShader run, all 17 indicators
over 100k candles and four panes took 758.4 ms total, with 24 geometry builds,
39 cache hits, and 113,166,576 uploaded bytes. Canvas2D measured 774.4 ms.
The same-workload Task 09.1 reference was 1,176.3 ms for software WebGL2 and
750.7 ms for Canvas2D, but the earlier run used Chromium 158, so the numbers
are retained as separate observations rather than a strict paired comparison.

The final 100k HA fit and navigation operations measured about 1.3–1.8 ms
synchronous preparation, but their action-to-next-rAF p95 was about 18.3 ms
and their second-rAF boundary was about 33.4 ms. This confirms that the
remaining wait is not HA conversion alone. Dense-series drawing still has
substantial visible geometry and Canvas2D submission work; next-rAF and
second-rAF are scheduling boundaries, not completed paint. An O(n) immutable
output-array copy remains on HA append to protect published snapshots.

At one million candles, the current high-scale run measured 102 ms data
preparation, 234 ms load, and 16.8–17.0 ms p95 fit/pan/zoom input-to-next-rAF.
Source and displayed lengths both remained 1,000,008 including range padding.
The browser heap proxy fell from 280.7 MB before destroy to 115.1 MB after;
this is not RSS or GPU memory. The run recorded a 385 ms long task and 335 ms
total blocking time. No claim is made that the historical 1.8 GB RSS
observation has been fixed because no matched RSS measurement was collected.

In the current 1,000-drawing Canvas2D benchmark, pan input-to-next-rAF p95 was
16.7 ms. Drawing hit testing remains a deterministic topmost linear scan;
worst-case no-hit p95 was 0.0771 ms at 1,000 and 0.7698 ms at 5,000 drawings.
The hit-test timings are much smaller than the chart frame time, so a spatial
index was not added. Annotation geometry and submission remain the more
plausible drawing-heavy frame bottleneck. Software-WebGL2 still requires a
matched current 1,000-drawing pan run before its earlier 44.3 ms p95 can be
replaced.

Current raw logs, hardware/browser details and hashes are retained outside
the product tree in the private Task 09.2 evidence directory. The scripts
measure synchronous work, action-to-next-rAF and available heap proxies
separately. No completed paint or GPU completion measurement was available;
the hybrid path did not expose a valid asynchronous timer-query sample in
this run.


## Compact indicator projection

Built-in indicator outputs use private segmented Float64 value storage, a null
bitmap, and a shared timestamp column for aligned revisions. The chart model
uses a private numeric iterator for full and suffix projection, avoiding a
throwaway JavaScript `IndicatorPoint` object for every calculation value. It
still owns its own exact series points and time index. Custom and plugin
indicators follow the existing object result path. Crosshair-only invalidation
does not project indicator series again; append and correction behavior remains
revision-driven. Projection does not change analytical outputs or renderer LOD.

The compact representation reduced the matched all-29 1m calculation and
mutation profile from about 3.617 GB retained JavaScript heap / 4.140 GB peak
RSS to about 338 MB heap / 2.521 GB maximum peak RSS across the captured
99-case matrix. Browser Canvas2D/WebGL2
projection, upload, and completed-presentation timings are still separate
measurements; this Node profile is not evidence of GPU memory or frame time.

## Task 15 high-DPI and experimental style geometry

Canvas2D candle and line strokes use physical-device-pixel alignment helpers.
Stroke thickness and rectangle edges are converted to backing-store pixels
before drawing; analytical prices and timestamps are not rounded. Browser
coverage checks backing-store dimensions at DPR 1, 1.25, 1.5, 2, and 3. This
checks coordinate scale and the chart shell, not every monitor's rasterizer.

Experimental time-aligned Step Line, Line with Markers, High-Low,
High-Low-Close, Price Columns, and Equivolume use private per-series renderer
mode metadata. Canvas2D and WebGL2 geometry consume the same source points or
raw OHLCV snapshots and the same mapped coordinates. The mode is held outside
the public style object and is absent from the protected SeriesType and
Workspace contracts. Workbench and the local Playground expose selected
styles. Full widget and Terminal style management, workspace persistence, and
visual parity approval remain open.

WebGL2 currently builds native geometry for the experimental modes; the unit
suite exercises geometry semantics while browser renderer-lab tests cover the
shared renderer, fallback, context loss, and restoration. A dedicated real
WebGL2 visual matrix for each new mode has not been completed. Canvas2D is the
default and remains the verified visual path. Equivolume is a time-aligned
preview whose width is relative to visible defined volume, not a fully
volume-reflowed horizontal coordinate system.

Renko, Kagi, Line Break, Point and Figure, and Range Bars are calculation-only
experimental transformations with source-range mappings. Their derived
elements do not enter this renderer, the shared time/price coordinates,
crosshair, drawing anchors, replay, or Workspace. They must not be presented
as rendered chart types until those interaction and causality contracts exist.

## Task 15.3 financial-domain renderer and overlays

`SyntheticFinancialChart` remains an experimental adapter with Canvas2D as its
default. Its optional WebGL2 mode now mounts the same `WebGl2Renderer`, uses
the page context pool, the shared `RenderScheduler`, and the shared reusable
`WebGlGeometryWriter`. `synthetic-financial-geometry.ts` projects values from
`FinancialDisplayDomain`; it does not calculate financial transformations.
The host retains an accessible Canvas2D interaction surface and composes GPU
financial geometry below Canvas2D text, axes, crosshair, indicators, and
annotations. Context failure, loss, restoration, and resource exhaustion are
reported by the actual backend and return to Canvas2D.

Native WebGL2 geometry now covers the five synthetic types (Renko, Kagi, Line
Break, Point and Figure, and Range Bars), Equivolume, and the five added
time-aligned display styles (Step Line, Line with Markers, High-Low,
High-Low-Close, and Price Columns). The existing nine series modes remain
available through the common WebGL renderer. Financial source/result revisions
and visible geometry keys gate series buffer upload; crosshair and drawing-only
invalidations do not upload financial geometry. The hybrid fallback remains
complete for this surface. Canvas2D is still the default.

`financial-drawing-adapter.ts` resolves all 96 canonical drawing definitions
from the existing catalog. It preserves complete source snapshots and uses
each definition's existing validation, geometry, and hit-test functions.
Source timestamps are mapped by exact search; absent anchors stay stored and
are reported as temporarily unavailable. When one source observation maps to
multiple display elements, projection chooses the last generated element and
marks the drawing as ambiguous. Contract tests exercise 96 definitions across
seven domains (672 combinations) for finite projected geometry, source-anchor
preservation, and representative hit candidates. This is projection and
selection coverage; it does not establish every specialized tool's full
creation/editing workflow in every host or renderer.

The presentation adapter adopts read-only indicator output point arrays from
the owning Chart through an internal bridge. Public `setIndicators` remains a
defensive-copy boundary. Visible time-range mapping uses revision-aware typed
index caches; crosshair and drawing invalidations reuse the mapping. The
Canvas2D overlay preserves single lines, multi-output lines, bands, histogram
bars, null gaps, warmup gaps, pane placement, and replay visibility cutoffs.
An independent browser matrix covers all 29 built-in indicators in the seven
domains (203 combinations) and checks unchanged source results. Calculations
still use source OHLCV values. Detailed GPU parity for all indicator output
semantics and every pane/domain combination remains partial.

Historical insertion now materializes one candidate source array before
insertion rather than concatenating two source slices. It remains O(n) to
preserve transactional publication, and transformation suffix reconstruction
remains proportional to the affected financial history. Isolated million-row
measurements show no material append or correction regression against the
matched Task 15.2 engine baseline. See the Task 15.3 closure report for raw
timings and the limitation that million-row scenarios use five samples.

The synthetic adapter still owns domain-specific price/time projection,
synthetic viewport interaction, axes, and Canvas2D overlay composition. It
reuses renderer lifecycle, scheduling, GPU writer, context pool, and drawing
painter, but it is not yet a full implementation of the standard renderer
scene/coordinate contract. This is an explicit architectural boundary, not a
claim that the two interaction engines have been unified.
