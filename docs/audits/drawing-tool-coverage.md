# Canonical drawing coverage matrix

The table is generated from registered builtInDrawingTools definitions (99 identifiers: 96 canonical tools and 3 aliases). Anchor bounds and category are source metadata. Every canonical definition is represented in the shared deterministic engine lifecycle fixture (anchor validation, geometry, selection, movement, style, preview cancellation/commit, serialization, visibility, lock, deletion, undo and redo). “Specialized + shared lifecycle” means separate domain geometry reference assertions exist. Browser coverage remains representative by interaction family; the catalog-wide engine fixture does not claim that all 96 tools have been physically pointer-driven in every browser, pane, scale, theme, DPR, RTL, and renderer combination.

| Canonical tool | Category | Required anchors | Shared UI catalog | Specialist icon | Geometry and lifecycle coverage |
| --- | --- | ---: | --- | --- | --- |
| horizontal-line | trend | 1–1 | yes | yes | specialized + shared lifecycle |
| vertical-line | trend | 1–1 | yes | yes | shared lifecycle |
| trend-line | trend | 2–2 | yes | yes | specialized + shared lifecycle |
| ray | trend | 2–2 | yes | yes | specialized + shared lifecycle |
| extended-line | trend | 2–2 | yes | yes | specialized + shared lifecycle |
| parallel-channel | channel | 3–3 | yes | yes | specialized + shared lifecycle |
| rectangle | shape | 2–2 | yes | yes | specialized + shared lifecycle |
| fibonacci-retracement | fibonacci | 2–2 | yes | yes | specialized + shared lifecycle |
| fibonacci-extension | fibonacci | 3–3 | yes | yes | specialized + shared lifecycle |
| price-range | measurement | 2–2 | yes | yes | specialized + shared lifecycle |
| date-range | measurement | 2–2 | yes | yes | specialized + shared lifecycle |
| long-position | trend | 3–3 | yes | yes | specialized + shared lifecycle |
| short-position | trend | 3–3 | yes | yes | specialized + shared lifecycle |
| text | annotation | 1–1 | yes | yes | specialized + shared lifecycle |
| horizontal-ray | trend | 1–1 | yes | yes | shared lifecycle |
| cross-line | cursor | 1–1 | yes | yes | shared lifecycle |
| info-line | cursor | 2–2 | yes | yes | shared lifecycle |
| trend-angle | trend | 2–2 | yes | yes | shared lifecycle |
| arrow | trend | 2–2 | yes | yes | shared lifecycle |
| dot | cursor | 1–1 | yes | yes | shared lifecycle |
| regression-channel | channel | 3–3 | yes | yes | shared lifecycle |
| regression-trend | trend | 3–3 | yes | yes | shared lifecycle |
| flat-top-channel | channel | 3–3 | yes | yes | shared lifecycle |
| flat-bottom-channel | channel | 3–3 | yes | yes | shared lifecycle |
| pitchfork | pitchfork | 3–3 | yes | yes | shared lifecycle |
| inside-pitchfork | pitchfork | 3–3 | yes | yes | shared lifecycle |
| schiff-pitchfork | pitchfork | 3–3 | yes | yes | shared lifecycle |
| modified-schiff-pitchfork | pitchfork | 3–3 | yes | yes | shared lifecycle |
| rotated-rectangle | shape | 3–3 | yes | yes | shared lifecycle |
| ellipse | shape | 2–2 | yes | yes | shared lifecycle |
| circle | shape | 2–2 | yes | yes | shared lifecycle |
| triangle | shape | 3–3 | yes | yes | shared lifecycle |
| polyline | shape | 2–128 | yes | yes | shared lifecycle |
| path | shape | 2–256 | yes | yes | shared lifecycle |
| brush | shape | 2–512 | yes | yes | shared lifecycle |
| freehand | shape | 2–512 | yes | yes | shared lifecycle |
| highlighter | shape | 2–512 | yes | yes | shared lifecycle |
| arc | shape | 3–3 | yes | yes | shared lifecycle |
| curve | shape | 3–3 | yes | yes | shared lifecycle |
| fibonacci-channel | channel | 3–3 | yes | yes | shared lifecycle |
| fibonacci-time-zones | fibonacci | 2–2 | yes | yes | shared lifecycle |
| fibonacci-time-zone | fibonacci | 2–2 | yes | yes | shared lifecycle |
| fibonacci-circles | fibonacci | 2–2 | yes | yes | shared lifecycle |
| fibonacci-arcs | fibonacci | 2–2 | yes | yes | shared lifecycle |
| fibonacci-fan | fibonacci | 2–2 | yes | yes | shared lifecycle |
| fibonacci-wedge | fibonacci | 3–3 | yes | yes | shared lifecycle |
| gann-fan | gann | 2–2 | yes | yes | shared lifecycle |
| gann-box | gann | 2–2 | yes | yes | shared lifecycle |
| abcd | pattern | 4–4 | yes | yes | shared lifecycle |
| xabcd | pattern | 5–5 | yes | yes | shared lifecycle |
| head-and-shoulders | pattern | 5–5 | yes | yes | shared lifecycle |
| triangle-pattern | pattern | 3–3 | yes | yes | shared lifecycle |
| elliott-wave-impulse | pattern | 6–6 | yes | yes | shared lifecycle |
| elliott-wave-correction | pattern | 4–4 | yes | yes | shared lifecycle |
| cyclic-lines | cyclic | 2–2 | yes | yes | shared lifecycle |
| date-price-range | measurement | 2–2 | yes | yes | shared lifecycle |
| ruler | measurement | 2–2 | yes | yes | shared lifecycle |
| risk-reward | trend | 3–3 | yes | yes | shared lifecycle |
| forecast-projection | forecast | 3–3 | yes | yes | shared lifecycle |
| anchored-vwap | volume | 1–1 | yes | yes | specialized + shared lifecycle |
| anchored-text | annotation | 1–1 | yes | yes | shared lifecycle |
| note | annotation | 1–1 | yes | yes | shared lifecycle |
| callout | annotation | 2–2 | yes | yes | shared lifecycle |
| price-label | annotation | 1–1 | yes | yes | shared lifecycle |
| arrow-marker | annotation | 1–1 | yes | yes | shared lifecycle |
| flag-marker | annotation | 1–1 | yes | yes | shared lifecycle |
| vertical-annotation-label | annotation | 1–1 | yes | yes | shared lifecycle |
| horizontal-annotation-label | annotation | 1–1 | yes | yes | shared lifecycle |
| disjoint-channel | channel | 4–4 | yes | yes | specialized + shared lifecycle |
| double-curve | shape | 4–4 | yes | yes | specialized + shared lifecycle |
| fibonacci-trend-time | fibonacci | 3–3 | yes | yes | specialized + shared lifecycle |
| fibonacci-speed-resistance-fan | fibonacci | 2–2 | yes | yes | shared lifecycle |
| fibonacci-speed-resistance-arcs | fibonacci | 2–2 | yes | yes | specialized + shared lifecycle |
| fibonacci-spiral | fibonacci | 2–2 | yes | yes | specialized + shared lifecycle |
| pitchfan | pitchfork | 3–3 | yes | yes | shared lifecycle |
| gann-square | gann | 2–2 | yes | yes | shared lifecycle |
| gann-square-fixed | gann | 2–2 | yes | yes | specialized + shared lifecycle |
| cypher | pattern | 5–5 | yes | yes | shared lifecycle |
| three-drives | pattern | 6–6 | yes | yes | shared lifecycle |
| time-cycles | cyclic | 2–2 | yes | yes | shared lifecycle |
| sine-line | cyclic | 2–2 | yes | yes | shared lifecycle |
| measure | measurement | 2–2 | yes | yes | shared lifecycle |
| bars-pattern | forecast | 3–3 | yes | yes | shared lifecycle |
| ghost-feed | forecast | 2–2 | yes | yes | shared lifecycle |
| sector | shape | 3–3 | yes | yes | specialized + shared lifecycle |
| fixed-range-volume-profile | volume | 2–2 | yes | yes | specialized + shared lifecycle |
| anchored-volume-profile | volume | 1–2 | yes | yes | shared lifecycle |
| price-note | annotation | 1–1 | yes | yes | shared lifecycle |
| pin | annotation | 1–1 | yes | yes | shared lifecycle |
| table | annotation | 2–2 | yes | yes | specialized + shared lifecycle |
| comment | annotation | 1–1 | yes | yes | shared lifecycle |
| signpost | annotation | 2–2 | yes | yes | shared lifecycle |
| image | annotation | 2–2 | yes | yes | specialized + shared lifecycle |
| icon | annotation | 1–1 | yes | yes | shared lifecycle |
| sticker | annotation | 1–1 | yes | yes | shared lifecycle |
| arrow-marks | annotation | 2–128 | yes | yes | shared lifecycle |

## Compatibility aliases

| Alias | Canonical identity | UI behavior |
| --- | --- | --- |
| fibonacci-trend-extension | fibonacci-extension | shared canonical icon; omitted from primary menus |
| zoom-in | rectangle | shared canonical icon; omitted from primary menus |
| position-forecast | forecast-projection | shared canonical icon; omitted from primary menus |

## Verification boundary

- `tests/drawings.test.ts` represents all 96 canonical definitions in a deterministic shared lifecycle case. Each case checks minimum anchors, one fewer than minimum, non-finite first anchor, maximum anchors for fixed-bound tools, geometry output, a positive hit on a generated geometry probe, engine selection, first-anchor movement, whole-object movement, common line styling, preview cancel/commit, undo/redo, hide/show, lock, serialization/restoration, and deletion history.
- The shared fixture does not establish each tool's exact financial formula, all variable-length anchor counts, tool-specific inputs/styles, or pointer-driven editing for every definition. Specialist geometry assertions cover selected lines/rays, channels, Fibonacci, positions, patterns/waves, volume, and annotation tools; other formulas remain family-level and need explicit reference cases.
- `tests/browser/chart-workbench.spec.ts` also creates all canonical tools through the rendered toolbar workflow. It verifies discoverability and creation, while the 96-case unit fixture verifies shared editing/persistence semantics. The full specialized editing matrix is not run in every pane, scale, theme, DPR, RTL, and renderer combination.
- Shared icon tests verify one icon for each canonical definition, alias resolution, distinct chart styles and line families, safe SVG primitives, and every general icon. Gallery browser coverage checks the complete catalog and state/theme previews.
- Studio, Workbench, and Terminal derive their drawing menus from canonical definitions. Custom registered tools remain available to Workbench through the chart catalog; unknown custom tools trigger a development diagnostic and use the explicit missing icon.
- Indicator snapping targets raw visible main-pane series and uses a 12 CSS-pixel tolerance; Studio and Terminal expose Off, Weak, Strong, Visible OHLC, and Indicator modes. Workbench, Studio, and Widget use bounded virtual row windows with stable identities. Hit testing scans ordered candidates after its cached z-order pass; reference-equivalent query benchmarks do not currently justify a spatial index.

A registration count is not a feature-completion count. See drawing-engine.md for architecture and scope notes.

## Task 09.2 re-audit

The canonical count remains 96 with 3 compatibility aliases. The shared lifecycle
fixture and browser catalog creation coverage are per-canonical; specialist
formula and input coverage is explicit below. The virtualized Object Tree is used
by Workbench, Studio, and Widget integration surfaces. Deterministic cache
benchmarks retain topmost-order equivalence for 100, 1,000 and 5,000 drawings,
including no-hit cases. Linear candidate scanning remains because measured hit
testing was below 1 ms p95 at 5,000 drawings and chart pan time was dominated by
annotation geometry/render work. See the Task 09.2 and Task 09.3 closure reports
for exact boundaries and measurements.

## Task 09.3 specialist references and application coverage

`tests/drawings.test.ts` now independently asserts Fibonacci retracement levels,
Gann fan slopes and viewport clipping, fixed Gann square geometry, parallel
channel offset and slope, short-position stop/target risk ratio and invalid
placement, price and date-price measurement text, fixed-range volume profile
histogram geometry, and selection of a ray whose first anchor is offscreen.
Existing deterministic references cover harmonic/pattern and wave geometry,
pitchfork, Fibonacci arcs/spiral/speed resistance, anchored VWAP, annotations,
and other channel/shape cases. The specialist tests supplement, rather than
replace, the per-canonical lifecycle cases above.

Application-level browser fixtures create actual registered drawings, including
nested groups and workspace restoration. Workbench covers 100, 1,000 and 5,000
objects; Widget and Studio cover 100 and 1,000. The measured virtual windows
remain bounded (13 Workbench rows / 443 tree DOM nodes at desktop; 17 Widget
rows / 103 object-tree DOM nodes; 16 Studio rows / 129 descendants in the
measured selection state). Browser suites cover filtering, selection, visibility,
locking, focus, group ownership, serialization, undo/redo where exposed, and
pointer-only chart updates. These are representative application tests, not a
Cartesian product across all panes, scales, themes, DPRs, RTL and renderer
backends. The managed WebKit and Mobile Safari projects remain blocked by host
runtime libraries; see the Task 09.3 closure report.
