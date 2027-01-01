# Task 16.3 — Professional Chart Visual Engine and Workspace Acceptance

## Scope and disposition

Task 16.3 continues the visual and interaction work on the staging baseline `65ae7cbf3c5fd80fa9162258636570405d0828db`. The renderer refinement batch is `c9375bbfbca5f1c66eaaa899707f00677c86363c`.

**Overall status: PARTIAL.** Axis, grid, crosshair, tooltip, lookup, responsive popover, contrast, and verification work is implemented and tested. The requested full professional redesign of indicator legends, advanced panels, drawing-family interactions, all-host visual consistency, and the full device/browser/performance matrix is not complete. Shared drawing metadata alone is not counted as user-facing acceptance.

## Task 16.2 closure matrix

| Requirement | Status | Evidence and remaining work |
| --- | --- | --- |
| Shared controls and chart configuration | PARTIAL | Workbench symbol, timeframe, style, indicator, and settings flows are covered by existing browser scenarios. Host controls retain architecture-specific adapters; identical presentation and semantics have not been verified end to end in every host. |
| Drawing catalog and registry | COMPLETE | The shared catalog remains authoritative for all 96 canonical definitions and compatibility aliases. Existing contract tests remain in place. |
| Drawing toolbar interaction | PARTIAL | Catalog rendering, selection, search, category navigation, favorites, and recent tool behavior are present. Exhaustive pointer/touch interaction across every drawing family has not been executed. |
| Floating drawing toolbar | PARTIAL | Workbench visual captures and existing property-operation tests cover representative controls. Cross-viewport collision avoidance and the full capability matrix remain unverified. |
| Context menus and dialogs | PARTIAL | Chart, drawing, symbol, indicator, and settings scenarios exist. All actions and menu placements have not been audited across every host, direction, and viewport. |
| Responsive overflow | PARTIAL | Fixed the Terminal mobile drawing-tool favorite popover clipping, raised its touch target, and added an in-viewport assertion. A full five-host responsive acceptance matrix remains outstanding. |
| Keyboard behavior | PARTIAL | Existing keyboard tests pass; complete keyboard traversal and action coverage for every new menu and drawing family is outstanding. |
| Five-host consistency | PARTIAL | Workbench, Widget, Studio, Terminal, and Playground have shared catalog integration and screenshot coverage. A complete cross-host visual and interaction parity review remains outstanding. |

## Task 16.3 acceptance matrix

| Area | Status | Result |
| --- | --- | --- |
| Canvas2D chart grid and axis presentation | COMPLETE | Added major/minor grid hierarchy, aligned grid and crosshair strokes to device pixels, improved time-label placement, and added price/time crosshair scale labels. |
| Crosshair tooltip and lookup behavior | COMPLETE | Cached localized date formatting and changed nearest-time/point lookups to binary search while preserving tie and duplicate semantics. Crosshair-only frames remain on the existing transient overlay path. |
| Candlestick, hollow candle, OHLC, line, and area redesign | PARTIAL | Existing rendering semantics and renderers are preserved. This batch did not substantially redesign candle body proportions or the full Canvas2D/WebGL series presentation. |
| Current price, axis precision, multiple scales, log and percent scales | PARTIAL | Existing coordinate and formatting infrastructure is used by the new labels. Collision behavior for dense, multi-scale configurations has not had a complete visual audit. |
| Indicator legends and pane management | PARTIAL | Existing indicator outputs, panes, settings, and ownership behavior remain covered by tests. New dense legends, pane resizing/collapse, and collision management were not implemented in this batch. |
| Drawing preview, anchors, snapping and contextual controls | PARTIAL | Existing drawing lifecycle and toolbar are preserved. Full interaction coverage for every major drawing family and viewport-constrained floating controls remains outstanding. |
| Watchlist, Object Tree and Data Window | PARTIAL | Existing behavior and virtualization tests pass, including the established 5,000-object Workbench and 1,000-object host scenarios. No broad visual redesign of these panels was completed here. |
| Replay controls | PARTIAL | Existing replay behavior remains under the prior data-safety work. This task does not change replay calculations or source-time semantics. |
| Mobile and tablet | PARTIAL | Terminal favorite popover clipping was fixed and tested in mobile Chromium and Safari emulation. The complete listed viewport/orientation matrix was not run. |
| RTL and Persian | PARTIAL | Existing RTL scenarios pass and chart time ordering remains unchanged. A complete five-host typography, mixed-direction, and localized-number visual audit is outstanding. |
| Motion and reduced motion | NOT TESTED | No broad animation changes were made; a dedicated reduced-motion and interaction-timing acceptance run was not completed. |
| Browser compatibility | PARTIAL | Pinned React compatibility suite: 529 passed, 1 skipped, 0 failed across Chromium, Firefox, WebKit, Mobile Chromium, and Mobile Safari emulation, with retries disabled. The skip is the existing WebKit Studio advanced drawing-property case. The broader core compatibility suite recorded 552 passed, 68 skipped, 0 failed. |
| Accessibility | PARTIAL | Documentation Playground base-path/theme/RTL runs reported zero serious axe violations after improving muted text contrast. Existing browser accessibility checks passed. Full audit coverage for every host and interaction state is outstanding. |
| Performance | PARTIAL | Matched 10k/100k chart runs, drawing, multi-chart, Widget, and Studio lifecycle benchmarks were executed. Limitations and measured results are recorded below. No GPU-completion measurement or million-candle comparison was performed. |

## Implemented changes

- Refined Canvas2D price/time grid hierarchy and physical-pixel alignment.
- Added current crosshair price and time labels and improved tooltip placement and formatting.
- Used binary search for nearest chart-time and series-point lookup in existing coordinate data.
- Fixed a mobile Terminal popover placement/clipping issue and added a viewport-bound assertion.
- Raised mobile favorite-row touch target dimensions.
- Corrected light Playground muted/faint text tokens that failed contrast checks.
- Made browser, Widget, drawing, and visual-audit scripts honor `OPENKLINE_TEST_PORT` so the verification run did not disturb another local server.

## Test and browser evidence

| Check | Result |
| --- | --- |
| `npm run typecheck` | PASS |
| `npm test` | PASS — 587 passed, 0 failed |
| React browser compatibility, retries disabled | PASS — 529 passed, 1 skipped, 0 failed; skip is the existing WebKit Studio advanced drawing-property case |
| Core browser compatibility | PASS — 552 passed, 68 skipped, 0 failed |
| Focused crosshair compatibility | PASS — 15/15 |
| Workbench visual-focused browser suite | PASS — 12/12 |
| Docs base-path/theme/RTL accessibility checks | PASS — 3 base paths, zero serious axe violations |
| Documentation examples | PASS — 46 examples, seven framework templates, responsive viewport checks through 2560×1440, zero severe axe violations |
| Widget benchmark | PASS |
| Multi-chart lifecycle benchmark | PASS |
| Studio lifecycle benchmark | PASS; this does not resolve the separately tracked retained-heap trend |
| Exhaustive interaction over all drawing definitions | NOT TESTED |
| Physical mobile-device testing | NOT TESTED |
| Million-candle UI benchmark comparison | NOT TESTED |

The suite evidence is local and generated artifacts remain excluded from commits. The screenshots were inspected for Workbench, Widget, Studio, Terminal, and Playground. The inspected samples show clearer axes and crosshair labels, the expected chart-first panel layout, readable RTL chart content, and a stable mobile Terminal toolbar. These inspections do not substitute for the full visual matrix requested by the task.

## Performance comparison

The renderer lab used the same local Chromium executable, chart dataset generator, 1440×900 viewport, and DPR 1. Each interaction metric below has 20 input-to-next-animation-frame samples. This measures scheduling/next-frame latency, not completion of GPU work. First-scene timing is a single measurement per process; the baseline also has only one process run, so the comparisons are directional and sensitive to machine noise.

| Backend / bars | Baseline create + first scene | Final repeated runs | Baseline crosshair p50/p95 | Final crosshair p50/p95 |
| --- | ---: | ---: | ---: | ---: |
| Canvas2D / 10k | 21.1 ms | 21.5 ms median (21.5, 24.0, 21.4) | 16.7 / 16.7 ms | 16.7 / 16.7 ms |
| Canvas2D / 100k | 110.8 ms | 104.4 ms median (89.8, 104.4, 108.1) | 16.7 / 16.7 ms | 16.7 / 16.8 ms |
| WebGL2 / 10k | 28.7 ms | 29.0 ms median (28.6, 30.1, 29.0) | 16.7 / 16.7 ms | 16.7 / 16.8 ms |
| WebGL2 / 100k | 107.4 ms | 110.6 ms median (112.6, 110.6, 107.0) | 16.7 / 16.7 ms | 16.7 / 16.7 ms |

Pan/zoom input-to-next-frame run medians were Canvas2D 16.6/17.2 ms (p50/p95) at 10k and 18.1/19.2 ms at 100k; WebGL2 was 16.6/17.4 ms and 18.1/19.8 ms. The renderer-lab crosshair values sit at the 60 Hz frame interval, so this harness cannot resolve sub-frame latency differences.

The three-run renderer-lab medians remain below the provisional 10% first-scene threshold: Canvas2D +1.9% at 10k and −5.8% at 100k; WebGL2 +1.0% at 10k and +3.0% at 100k. The browser benchmark’s seven final runs showed 10k load median/p95 across runs of 45.5/57.5 ms and 100k of 473.5/515.8 ms. Its single baseline was 45.6 ms and 485.5 ms respectively. Crosshair operation p50/p95 medians across runs were 7.0/10.4 ms at 10k and 106.5/135.6 ms at 100k, compared with the single baseline 7.0/11.1 ms and 111.3/135.8 ms. One 10k run reached 14.7 ms p95; the run-level median remained 10.4 ms, so this was recorded as an outlier rather than hidden. These synchronous benchmark readings are separate from input-to-frame measurements.

Drawing-heavy navigation, four-chart interaction, and existing lifecycle benchmarks are available in local task evidence. The Studio retained-memory trend remains unresolved and is not claimed as an improvement. A million-candle comparison and GPU-fence completion timing were not run.

## Visual evidence and known limitations

Before/after screenshot sources were captured for Workbench, React hosts, Core browser scenarios, and Playground. Generated screenshots and benchmark artifacts are local review material and are not committed. Final delivery includes a separate private review archive outside the repository with its checksum.

Remaining acceptance gaps include a full dense indicator legend redesign, pane resizing/collapse polish, a comprehensive floating drawing toolbar placement/capability audit, larger host-wide responsive/RTL screenshot matrices, exhaustive drawing pointer interaction, reduced-motion verification, and repeated machine-controlled baseline performance runs for every required latency class.

## Repository and independence checks

No third-party reference assets, source, dependencies, screenshots, or branding were added. The tracked source and relevant Git history were scanned for prohibited reference identifiers before delivery; the scan must be repeated against the final commit set. This repository review is not a legal or commercial clearance opinion.
