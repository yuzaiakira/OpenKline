# Task 06 — High-Scale Performance, Memory and Rendering

## Scope and baseline

Task 06 started from `90015a599e15de534c2df6c10695ea53debf53e3` on the existing `staging` branch. `origin/staging` matched at the start; no branch was created. The baseline and final benchmark evidence was kept outside the product repository under `/tmp/openkline-task06/` and `/tmp/openkline-task06-*.json`.

Primary controlled browser comparison: Linux x64, AMD Ryzen 9 7900X3D (24 logical CPUs), Node v24.22.1, Chromium 158 headless, 1200×620 CSS pixels, DPR 1, 3 warmups, 20 pan/zoom samples, and 10 correction samples. Chromium used SwiftShader/software WebGL. The timing is JavaScript synchronous operation time or input-to-next-animation-frame, not completed GPU time. No synchronous readback or GPU timer query was used. The 1m run temporarily reached approximately 1.8 GB process RSS. The results do not represent physical GPU acceleration.

## Bottlenecks found

- Candle and point range summaries and shared time-axis unions were rebuilt or searched more often than their mutations required.
- Built-in indicator additions repeatedly cloned input data, recalculated full outputs, and triggered renderer preparation. Append/latest-candle updates did not carry reusable per-indicator state.
- Dense candle and point series still submitted work proportional to the full source domain in display paths. Volume/histogram canvas calls were especially high at 100k.
- WebGL projected visible geometry on scene renders and uploaded it again. That remains necessary after viewport/scale/style changes; drawing-only invalidation was needlessly reaching the series painter.
- Recursive indicator correctness means historical corrections invalidate all subsequent output. Treating those as a fixed local window would be wrong, so this remains a more expensive path.
- Drawing rendering/hit testing still scans the large drawing collection. The 1,000-object p95 goal is not consistently met.

## Implementation

- Added mutation revisions and fixed-size extrema blocks to `CandleStore` and `PointStore`. Chronological append and latest replacement update the backing data and affected block; historical insertion/correction invalidates range state. Internal readonly store views reduce repeated full-array cloning while public data ownership behavior stays defensive.
- Reused the sorted shared series time axis for append/replacement cases that cannot reorder earlier timestamps. Heikin-Ashi derived data and range summaries are revision-keyed and weakly held.
- Added synchronous incremental state for built-in indicator append/latest replacement. Historical corrections, input/configuration changes and unsupported/custom calculations use the full reference path. Correction propagation is not truncated. Tests compare updates to reference calculations and cover correction, warm-up and sparse points.
- Added display-only pixel-bucket LOD shared by Canvas2D and WebGL2. Candle buckets preserve chronological OHLC, including high/low extrema. Line-like buckets retain first/last/min/max and gaps. Histogram/volume buckets retain per-style extrema. Paired indicator bands use matching boundaries. Financial values, source bars, output arrays and drawing anchors remain unchanged.
- Drawing-only invalidation now paints annotations in the foreground without rebuilding or uploading series geometry. Crosshair-only rendering remains foreground-only. GPU projected geometry is not reused across different viewport/scale/layout/DPR/style revisions.
- Fixed confirmed hybrid lifecycle issues: permanent fallback now uses the latest theme, overlay-only frames update the cached crosshair, and restored WebGL replays one complete newest scene after narrower overlay changes. Browser tests exercise actual `WEBGL_lose_context`, failed resource recreation, context limits and destruction while lost.
- Expanded the existing WebGL benchmark and visual evidence scripts for 10k/100k/1m datasets, indicators, correction/append timings, four charts, 1,000 drawings, renderer diagnostics and deterministic output checks. Evidence remains external to the repository.

## Performance results

Values below use the matched baseline/final Chromium software-WebGL scenario described above. The historical baseline only had 10k/100k sizes; final Task 06 adds the 1m case.

| Scenario | Baseline | Final | Result |
| --- | ---: | ---: | --- |
| Canvas2D 100k create + first scene | 333.9 ms | 79.5 ms | Faster |
| Software WebGL2 100k create + first scene | 276.2 ms | 91.8 ms | Faster, but CPU geometry preparation remains |
| Canvas2D 100k pan/zoom next-frame p50/p95 | 35.1/37.2 ms | 30.0/33.5 ms | Faster, still over 16.7 ms |
| Software WebGL2 100k pan/zoom next-frame p50/p95 | 19.6/21.2 ms | 16.9/18.2 ms | Near one frame |
| Canvas2D all 17 indicators on 100k | 7,075.5 ms | 1,248.0 ms | About 5.7× faster, still above 1 s |
| Software WebGL2 all 17 indicators on 100k | 6,115.5 ms | 1,679.4 ms | About 3.6× faster, still above 1 s and slower than Canvas2D |
| First indicator frame after add, 100k | Canvas 25.5 ms / WebGL 189.3 ms | Canvas 15.9 ms / WebGL 16.7 ms | Both under 50 ms |
| Five 100k chart-level historical corrections p50/p95 | Not isolated in baseline | Canvas 474.6/489.3 ms; WebGL 357.3/371.0 ms | Above 250 ms target |
| 100k chart-level append synchronous p50 | Baseline measured next-frame only | Canvas 32.4 ms; WebGL 12.5 ms | Includes EMA/RSI; not store-only and above 5 ms target |
| 1m create + first scene | Not measured | Canvas 996.4 ms; WebGL 1,066.3 ms | Successful load; WebGL software path slower |
| 1m pan/zoom next-frame p50/p95 | Not measured | Canvas 56.1/59.4 ms; WebGL 32.8/36.2 ms | Usable but far from 16.7 ms |

The dense Canvas2D 100k Heikin-Ashi fit/navigation samples remained about 33 ms because the harness includes frame waiting and layout/paint. Volume/histogram navigation fell from roughly 99,001 `fillRect` calls to 3,394. This is evidence that geometry work now tracks pixel buckets and per-style extrema; the frame-time result still misses the one-frame objective. In the verified final run, 1,000-drawing Canvas2D pan was 16.6/17.1 ms p50/p95; software WebGL was 16.5/45.2 ms. Four charts were 16.7/17.0 ms Canvas2D and 16.7/17.1 ms WebGL. The drawing p95 target is not met consistently.

Benchmark and lifecycle evidence also includes `/tmp/openkline-task06-dense-final.json`, `/tmp/openkline-task06-lifecycle-final.json`, `/tmp/openkline-task06-webgl-verified-final.log`, and the baseline files listed in `/tmp/openkline-task06-*.json`. Twenty repeated create/destroy cycles at 1/2/4 charts returned owned canvas and active pooled context counts to zero. Dispose p50/p95 was about 2.7/3.6 ms, 4.5/5.4 ms and 9.9/11.1 ms. Heap values were unchanged after destroy in the recorded samples and are inconclusive; JS heap is not GPU memory and is not proof of collection/retention.

## Correctness, visual and lifecycle evidence

- Unit suite compares incremental built-in indicator results with full reference calculations, including latest replacements and historical corrections. Custom/KlineScript indicator behavior remains full recomputation. No worker or asynchronous public behavior was introduced.
- Focused WebGL browser tests passed 11/11 in Chromium and cover batching, invalid projection handling, fallback, theme, latest crosshair after restoration, one complete restored scene, drawing-only invalidation, DPR and resource release. Full Chromium and Firefox compatibility runs exercised the renderer tests as well.
- Task 06 visual manifest: `/tmp/openkline-task06/visuals-final/manifest.json`, 22 scenarios and 43 captures. It includes all supported chart styles in both themes, dense DPR 2/RTL/right-axis, narrow RTL multi-pane volume, WebGL fallback and context restoration. Canvas2D captures matched the deterministic Task 05 evidence pixel-for-pixel; cross-backend raster differences are expected antialiasing and no material missing-layer/alignment issue was found.
- In the compatibility run, actual WebGL context loss/restoration remained covered by browser tests. WebKit and Mobile Safari could not launch because host `libicu74` and `libflite1` libraries are absent. Physical Android/iOS and hardware-accelerated WebGL were not verified.

## Mobile compatibility comparison

The full Mobile Chrome project was also run at the Task 06 starting commit and final worktree with four workers. Baseline: 97 tests, 75 passed, 13 skipped, 9 failed. Final: 100 tests, 78 passed, 13 skipped, 9 failed. The exact same nine Chart Workbench cases failed at both revisions: the two visual cases (dark desktop shell/menus/drawings and context-sensitive drawing editor values), plus coordinate-anchored drawing/object tree, comparison/templates/eraser, desktop sidebar resize under mobile emulation, Auto/Fit/Reset, professional drawing toolbar/multiselect, drawing-settings draft edits, and cancel/reload persistence. The three added Task 06 browser cases passed. The one-worker 20-case Workbench suite independently reproduced the same seven common shell/drawing failures at both revisions (13 passed each). The Task 05 historical full-project count of 11 is preserved; Task 06 did not introduce or resolve the nine failures present at its actual starting commit.

The full compatibility command produced 172 passes, 19 skips and 209 failures: 200 WebKit/Mobile Safari launch failures due to missing host libraries and nine Mobile Chrome shell failures. Firefox completed successfully. These environment-blocked launch attempts are not product failures and are not represented as successful verification.

## Verification status

| Check | Result |
| --- | --- |
| `npm run typecheck` | PASS |
| `npm test` | PASS, 495/495 |
| `npm run api:check` | PASS; no removed, changed or additive public exports |
| `npm run studio:check` | PASS |
| `npm run test:browser` | PASS, 96 passed / 4 existing skips |
| `npm run test:react:browser` | PASS, 85/85 |
| `npm run test:react:production` | PASS, 2/2 |
| `npm run test:browser:compat` | PARTIAL/environment-blocked as described above; Mobile Chrome known cases remain |
| `npm run package:portability` | PASS; 0 core/React runtime dependencies |
| `npm run package:smoke` | PASS; packed Core ESM consumer install/import |
| `npm run package:check` | PASS; package dry-run includes internal runtime modules and existing API files |
| `git diff --check` | PASS at final documentation/code diff review |

Core remains framework-independent; no dependencies or public renderer API were added. Canvas2D remains the default, and the protected API snapshot is unchanged. Current package and test checks are run independently of the unresolved Mobile Chrome shell failures. See the architecture document for module boundaries and the updated backlog for completion status.

## Task 09.1 matched follow-up

Task 09.1 retained the starting-`staging` baseline separately at
`079da9a210db4728715840fd0c8abef82b908a7b`; these readings do not replace the
historical Task 06 numbers above. Under the new same-host dense fixture, exact
100k Heikin-Ashi append p50/p95 changed from 10.7/24.8 ms to 3.4/9.4 ms, and
latest replacement from 6.4/8.1 ms to 3.0/4.2 ms. Fit/navigation remained
about 33 ms. The matched 17 built-in/100k/four-pane run changed from
1,127.0/1,592.6 ms to 750.7/1,176.3 ms (Canvas2D/software-WebGL2). The
five-correction browser-update fixture changed from 2,659.6 ms to 321.0 ms.
Full conditions, correction benchmark boundaries, 10k/100k/1m results,
memory limits and raw evidence file names are in
[`10-task-09-1-hardening-closure.md`](10-task-09-1-hardening-closure.md).
