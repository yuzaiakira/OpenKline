# Canonical drawing coverage matrix

The table is generated from registered builtInDrawingTools definitions (99 identifiers: 96 canonical tools and 3 aliases). Anchor bounds and category are source metadata. Every canonical definition is represented in the shared deterministic engine lifecycle fixture (anchor validation, geometry, selection, movement, style, preview cancellation/commit, serialization, visibility, lock, deletion, undo and redo). “Specialized + shared lifecycle” means separate domain geometry reference assertions exist. Browser coverage remains representative by interaction family; the catalog-wide engine fixture does not claim that all 96 tools have been physically pointer-driven in every browser, pane, scale, theme, DPR, RTL, and renderer combination.

| Canonical tool | Category | Required anchors | Shared UI catalog | Specialist icon | Geometry and lifecycle coverage |
| --- | --- | ---: | --- | --- | --- |
| horizontal-line | trend | 1–1 | yes | yes | specialized + shared lifecycle |
| vertical-line | trend | 1–1 | yes | yes | shared lifecycle + catalog |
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
| horizontal-ray | trend | 1–1 | yes | yes | shared lifecycle + catalog |
| cross-line | cursor | 1–1 | yes | yes | shared lifecycle + catalog |
| info-line | cursor | 2–2 | yes | yes | shared lifecycle + catalog |
| trend-angle | trend | 2–2 | yes | yes | shared lifecycle + catalog |
| arrow | trend | 2–2 | yes | yes | shared lifecycle + catalog |
| dot | cursor | 1–1 | yes | yes | shared lifecycle + catalog |
| regression-channel | channel | 3–3 | yes | yes | shared lifecycle + catalog |
| regression-trend | trend | 3–3 | yes | yes | shared lifecycle + catalog |
| flat-top-channel | channel | 3–3 | yes | yes | shared lifecycle + catalog |
| flat-bottom-channel | channel | 3–3 | yes | yes | shared lifecycle + catalog |
| pitchfork | pitchfork | 3–3 | yes | yes | shared lifecycle + catalog |
| inside-pitchfork | pitchfork | 3–3 | yes | yes | shared lifecycle + catalog |
| schiff-pitchfork | pitchfork | 3–3 | yes | yes | shared lifecycle + catalog |
| modified-schiff-pitchfork | pitchfork | 3–3 | yes | yes | shared lifecycle + catalog |
| rotated-rectangle | shape | 3–3 | yes | yes | shared lifecycle + catalog |
| ellipse | shape | 2–2 | yes | yes | shared lifecycle + catalog |
| circle | shape | 2–2 | yes | yes | shared lifecycle + catalog |
| triangle | shape | 3–3 | yes | yes | shared lifecycle + catalog |
| polyline | shape | 2–128 | yes | yes | shared lifecycle + catalog |
| path | shape | 2–256 | yes | yes | shared lifecycle + catalog |
| brush | shape | 2–512 | yes | yes | shared lifecycle + catalog |
| freehand | shape | 2–512 | yes | yes | shared lifecycle + catalog |
| highlighter | shape | 2–512 | yes | yes | shared lifecycle + catalog |
| arc | shape | 3–3 | yes | yes | shared lifecycle + catalog |
| curve | shape | 3–3 | yes | yes | shared lifecycle + catalog |
| fibonacci-channel | channel | 3–3 | yes | yes | shared lifecycle + catalog |
| fibonacci-time-zones | fibonacci | 2–2 | yes | yes | shared lifecycle + catalog |
| fibonacci-time-zone | fibonacci | 2–2 | yes | yes | shared lifecycle + catalog |
| fibonacci-circles | fibonacci | 2–2 | yes | yes | shared lifecycle + catalog |
| fibonacci-arcs | fibonacci | 2–2 | yes | yes | shared lifecycle + catalog |
| fibonacci-fan | fibonacci | 2–2 | yes | yes | shared lifecycle + catalog |
| fibonacci-wedge | fibonacci | 3–3 | yes | yes | shared lifecycle + catalog |
| gann-fan | gann | 2–2 | yes | yes | shared lifecycle + catalog |
| gann-box | gann | 2–2 | yes | yes | shared lifecycle + catalog |
| abcd | pattern | 4–4 | yes | yes | shared lifecycle + catalog |
| xabcd | pattern | 5–5 | yes | yes | shared lifecycle + catalog |
| head-and-shoulders | pattern | 5–5 | yes | yes | shared lifecycle + catalog |
| triangle-pattern | pattern | 3–3 | yes | yes | shared lifecycle + catalog |
| elliott-wave-impulse | pattern | 6–6 | yes | yes | shared lifecycle + catalog |
| elliott-wave-correction | pattern | 4–4 | yes | yes | shared lifecycle + catalog |
| cyclic-lines | cyclic | 2–2 | yes | yes | shared lifecycle + catalog |
| date-price-range | measurement | 2–2 | yes | yes | shared lifecycle + catalog |
| ruler | measurement | 2–2 | yes | yes | shared lifecycle + catalog |
| risk-reward | trend | 3–3 | yes | yes | shared lifecycle + catalog |
| forecast-projection | forecast | 3–3 | yes | yes | shared lifecycle + catalog |
| anchored-vwap | volume | 1–1 | yes | yes | specialized + shared lifecycle |
| anchored-text | annotation | 1–1 | yes | yes | shared lifecycle + catalog |
| note | annotation | 1–1 | yes | yes | shared lifecycle + catalog |
| callout | annotation | 2–2 | yes | yes | shared lifecycle + catalog |
| price-label | annotation | 1–1 | yes | yes | shared lifecycle + catalog |
| arrow-marker | annotation | 1–1 | yes | yes | shared lifecycle + catalog |
| flag-marker | annotation | 1–1 | yes | yes | shared lifecycle + catalog |
| vertical-annotation-label | annotation | 1–1 | yes | yes | shared lifecycle + catalog |
| horizontal-annotation-label | annotation | 1–1 | yes | yes | shared lifecycle + catalog |
| disjoint-channel | channel | 4–4 | yes | yes | specialized + shared lifecycle |
| double-curve | shape | 4–4 | yes | yes | specialized + shared lifecycle |
| fibonacci-trend-time | fibonacci | 3–3 | yes | yes | specialized + shared lifecycle |
| fibonacci-speed-resistance-fan | fibonacci | 2–2 | yes | yes | shared lifecycle + catalog |
| fibonacci-speed-resistance-arcs | fibonacci | 2–2 | yes | yes | specialized + shared lifecycle |
| fibonacci-spiral | fibonacci | 2–2 | yes | yes | specialized + shared lifecycle |
| pitchfan | pitchfork | 3–3 | yes | yes | shared lifecycle + catalog |
| gann-square | gann | 2–2 | yes | yes | shared lifecycle + catalog |
| gann-square-fixed | gann | 2–2 | yes | yes | specialized + shared lifecycle |
| cypher | pattern | 5–5 | yes | yes | shared lifecycle + catalog |
| three-drives | pattern | 6–6 | yes | yes | shared lifecycle + catalog |
| time-cycles | cyclic | 2–2 | yes | yes | shared lifecycle + catalog |
| sine-line | cyclic | 2–2 | yes | yes | shared lifecycle + catalog |
| measure | measurement | 2–2 | yes | yes | shared lifecycle + catalog |
| bars-pattern | forecast | 3–3 | yes | yes | shared lifecycle + catalog |
| ghost-feed | forecast | 2–2 | yes | yes | shared lifecycle + catalog |
| sector | shape | 3–3 | yes | yes | specialized + shared lifecycle |
| fixed-range-volume-profile | volume | 2–2 | yes | yes | specialized + shared lifecycle |
| anchored-volume-profile | volume | 1–2 | yes | yes | shared lifecycle + catalog |
| price-note | annotation | 1–1 | yes | yes | shared lifecycle + catalog |
| pin | annotation | 1–1 | yes | yes | shared lifecycle + catalog |
| table | annotation | 2–2 | yes | yes | specialized + shared lifecycle |
| comment | annotation | 1–1 | yes | yes | shared lifecycle + catalog |
| signpost | annotation | 2–2 | yes | yes | shared lifecycle + catalog |
| image | annotation | 2–2 | yes | yes | specialized + shared lifecycle |
| icon | annotation | 1–1 | yes | yes | shared lifecycle + catalog |
| sticker | annotation | 1–1 | yes | yes | shared lifecycle + catalog |
| arrow-marks | annotation | 2–128 | yes | yes | shared lifecycle + catalog |

## Compatibility aliases

| Alias | Canonical identity | UI behavior |
| --- | --- | --- |
| fibonacci-trend-extension | fibonacci-extension | shared canonical icon; omitted from primary menus |
| zoom-in | rectangle | shared canonical icon; omitted from primary menus |
| position-forecast | forecast-projection | shared canonical icon; omitted from primary menus |

## Verification boundary

- The generic drawing catalog test creates every registered definition at its minimum anchor count and requires non-empty output geometry. Its permissive hit-test assertion only confirms that evaluation does not throw; it does not prove a meaningful positive hit for every tool.
- Focused geometry cases exercise anchor validation and representative output for lines/rays, a parallel channel, Fibonacci tools, ranges, positions, selected harmonic/time tools, Volume Profile, AVWAP, a sector, table, and image. Coverage is family-level for many other canonical tools.
- Shared icon tests verify one icon for each canonical definition, alias resolution, distinct chart styles and line families, safe SVG primitives, and every general icon. Gallery browser coverage checks the complete catalog and state/theme previews.
- Studio, Workbench, and Terminal derive their drawing menus from canonical definitions. Custom registered tools remain available to Workbench through the chart catalog; unknown custom tools trigger a development diagnostic and use the explicit missing icon.
- Indicator snapping targets raw visible main-pane series and uses a 12 CSS-pixel tolerance; Studio and Terminal now expose Off, Weak, Strong, Visible OHLC, and Indicator modes. Object-tree rendering is not virtualized, and hit testing still scans ordered candidates after its cached z-order pass.

A registration count is not a feature-completion count. See drawing-engine.md for architecture and scope notes.

## Task 09.1 re-audit

The canonical count remains 96 with 3 compatibility aliases. Task 09.1 added
no drawing definition or alias. It extended deterministic hit-test evidence to
worst-case no-hit queries at 100, 1,000 and 5,000 objects and retained exact
agreement with the prior snapshot reference. It did not add individual
specialized financial-geometry or complete interaction cases for each
canonical tool. Rows marked `shared lifecycle + catalog` remain registration/geometry
availability evidence and must not be read as full per-tool create, preview,
selection, anchor edit, object move, style, serialize/restore, lock/visibility
and history coverage. See
[`10-task-09-1-hardening-closure.md`](openkline-improvement/10-task-09-1-hardening-closure.md)
for measured hit-test and frame results.
