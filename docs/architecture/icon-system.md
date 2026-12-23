# OpenKline Icon System

OpenKline owns a framework-neutral icon registry in
`src/design-system/icon-registry.ts`. It has no runtime icon-package
dependency. General interface icons, chart-style icons, and financial drawing
icons share a 24×24 view box, 1.7-unit strokes, rounded joins, and the same
16, 20, and 24 pixel sizing classes.

## Registry contract

- `ICON_NAMES` is the canonical list of general and chart-style identifiers.
- `DRAWING_ICON_CATALOG` derives canonical tool metadata directly from
  `builtInDrawingTools`; compatibility aliases resolve to their canonical
  icon and are not listed as separate tools.
- `DRAWING_ICON_NAMES` follows that canonical catalog. Module initialization
  throws if an icon is missing for a registered canonical tool or if a stale
  drawing icon remains after the tool is removed.
- `iconForTool(type)` resolves built-ins and aliases. An unknown custom tool
  returns the explicit missing icon and emits one development diagnostic per
  tool identifier. It never substitutes a category glyph.
- `icon(name, ...)` builds the static SVG string used by DOM templates.
  `createIconElement(document, ...)` and `getIconShapes(name)` provide safe
  DOM/React-oriented construction from validated static SVG primitives.

Registry primitives allow only `path`, `circle`, `rect`, `ellipse`, and text
nodes with a narrow attribute allowlist. Dynamic labels and class tokens are
escaped in string output; DOM consumers use `createElementNS`, `setAttribute`,
and text nodes. Unknown identifiers and malformed markup fail visibly.

## States and accessibility

Icons inherit their color from `currentColor`. `.ui-icon--active` and
`.ui-icon--selected` use the shared accent token; `.ui-icon--disabled` lowers
opacity. Decorative icons receive `aria-hidden` and `focusable=false`; callers
can supply an accessible label for a standalone icon. Interactive controls
still need an accessible name on the control itself.

Directional chevrons, undo/redo, external-link, and compare marks declare
`data-rtl-flip`, and the registry CSS mirrors those icons under `:dir(rtl)`.
The system respects reduced-motion preferences.

## Adoption and gallery

The Chart Workbench, vanilla chart and Widget surfaces, Studio, Terminal, and
the Next example consume the same registry. The core chart engine remains
framework neutral; the registry is in the design-system layer.

The live gallery at `examples/chart-workbench/icon-gallery.html` renders the
entire registry with names, canonical drawing identifiers, categories, 16/20/24
pixel sizes, four states, and light/dark previews. The browser test checks all
96 canonical drawing icons and 166 total gallery entries: 63 general UI icons,
7 chart-style icons and 96 specialist drawing icons. Task 09.1 re-inspected
full light/dark captures and selected desktop/mobile drawing states. The
gallery screenshots and checksums remain outside the repository; they are
current-state captures and are not presented as before/after pairs.
