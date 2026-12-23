# Task 09 Visual Audit

## Surfaces inspected

The focused Chromium captures were inspected at full resolution after the
browser tests completed. They cover the complete light/dark icon gallery,
every canonical drawing category menu, the Fibonacci search result, a selected
trend line and floating toolbar, drawing properties, the selected object tree,
and the 390×844 mobile drawing workflow at the Mobile Chrome project’s device
pixel ratio. The capture manifest and PNGs are kept outside the repository in
the Task 09 private evidence directory.

The gallery contains 166 entries: 96 canonical drawing icons, 63 general UI
icons, and 7 chart-style icons. The two full-page captures show category
headers, canonical identifiers, sizes 16/20/24, and default/active/selected/
disabled previews against both themes. Category-menu captures show the actual
registered tools, not a separately maintained mock catalog.

The selected-object captures show the common registry icons in the floating
toolbar and the drawing properties dialog. The mobile capture confirms the
tool name remains visible at high DPR. A second mobile image shows the final
toolbar actions after horizontal scrolling. The drawing-specific mobile
selection toast was removed because it obscured chart content while the active
tool and floating toolbar already communicated state.

Studio and Terminal captures show their retained shared-token surfaces in dark
and light chart modes, and the Terminal at 1440×900 and 390×844. Full-page
Studio images include unrelated research panels; this audit inspected the
shared chart and drawing controls only and did not redesign those panels.

## Responsive and interaction evidence

Workbench browser assertions cover 1280×720, 768×1024, 390×844, and 320×568
layout states, plus the 390×844 selected-drawing workflow under Mobile Chrome
device emulation. The mobile toolbar’s horizontal-scroll end is asserted to
expose its delete control. Keyboard and desktop dialog flows are exercised by
the drawing properties and menu cases. Existing RTL checks exercise direction
handling; no new RTL screenshot was captured for Task 09.

## Limits

These are current-state screenshots, not before/after pairs. They do not prove
physical-device behavior, screen-reader use, WebKit rendering, all drawing
property overlays, every renderer/RTL/DPR combination, or hundreds-of-object
tree performance. WebKit and Mobile Safari did not launch on this host because
the Playwright runtime lacks `libicu74` and `libflite1`. The private manifest
records exact filenames, hashes, browser project, viewports, and capture tests.

## Task 09.1 re-inspection

The complete 166-entry gallery was re-opened in light and dark captures. Its
cards display the canonical tool identifier and category, with 16/20/24 pixel
previews and default/active/selected/disabled examples on both theme swatches.
The review inspected the top, middle and bottom of the full gallery capture,
including specialist annotation/trend icons and general UI icons. The 96
canonical drawing icon count matches the live registry. No missing icon or
catalog-count mismatch was found in the inspected browser artifacts.

Task 09.1 changed no toolbar, Studio, Terminal, Widget or drawing-overlay UI
source. Matched Task 09 baseline and Task 09.1 Chromium screenshots are
pixel-identical for the full gallery in both themes, Studio light/dark,
selected-drawing mobile Workbench, and Terminal mobile. The dedicated gallery
was recaptured with the same 1280×720 CSS viewport, Chromium project and DPR 1;
both 166-entry full-page images had zero differing pixels. This records no
visual regression, not a visual improvement. The current Workbench mobile
drawing selection screenshot and existing desktop selected-drawing,
properties and object-tree captures were inspected. Complete overlay collision
coverage, all requested container/theme/RTL/DPR/backend combinations, and
large Object Tree rendering remain open. The Task 09.1 report records the
updated browser and accessibility limitations.

## Task 09.2 responsive re-inspection

The React Studio viewport check covers widths 390, 412, 640, 800 and 1280.
It found that Firefox could leave the keyboard-focused Import action partly
outside the mobile workspace-action scroller. The focus handler now measures
the focused control on the next animation frame and scrolls the horizontal
container after the browser's native focus movement. The check polls the
actual focus-visible condition rather than assuming that a scroll has
finished in the same JavaScript turn. The responsive React suite also verifies
that the initial Studio chart and primary controls remain visible, and that
the mobile panel switcher remains obvious.

The vanilla indicator legend now removes disposed indicator handles on the
chart's `indicatorChange` event and ignores only the stale-handle lifecycle
error during a concurrent redraw. The complete serial Chromium browser run
passed the vanilla layout/legend and interaction cases. This fixes a real
console error seen when indicator removal and workspace restoration left a
disposed handle in the legend's local list.

Task 09.2 re-captured the Vanilla example at 1440×900, 390×844 and 320×568.
The 390px layout now shows the RSI, MACD and Stochastic title/value cards in
the initial viewport. At 320px the chart keeps 460px height so its five panes
remain readable and the legend cards follow in the page scroll. Canvas2D time
labels now shift inward at pane edges and adjacent duplicate date labels are
omitted. Before and after desktop/mobile captures were inspected at full
resolution; the previously clipped final date is fully visible. The 320px
capture was also inspected after the larger chart height was restored. Exact
paths and SHA-256 values are in the external Task 09.2 evidence manifest.

The prior 1440×900 Studio desktop and 390×844 mobile captures were inspected
at full resolution. The chart and primary controls are visible on desktop;
mobile shows the active chart and panel switcher, with workspace actions in a
horizontal scroller. The chart Object Tree still overlaps part of the chart
and axis in its current overlay position, so collision-free placement across
all viewport, axis, theme, RTL and renderer combinations remains partially
open. Widget narrow-container physical touch and WebKit/Mobile Safari visual
reviews remain environment-blocked. The current task adds focused responsive
browser evidence; it does not claim full overlay or device coverage.
