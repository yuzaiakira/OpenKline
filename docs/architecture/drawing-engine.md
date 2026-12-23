# Drawing Engine

OpenKline drawings are framework independent objects anchored in UTC time and
price. The chart owns pointer interaction and projection; the drawing engine
owns registered definitions, committed snapshots, preview transactions, group
and template state, selection order, history, and serialization. Both Canvas2D
and the WebGL2 hybrid renderer consume the same `DrawingRenderItem` geometry.

```text
Pointer / touch input
        |
        v
Chart interaction state ---- shared chart coordinates and pane bounds
        |                                      |
        v                                      v
DrawingEngine <--- registered definitions -> pure geometry + hit testing
        |                                      |
        +---------- committed render items ----+
                          |
                 Canvas2D annotation layer
```

## Catalog and definitions

`src/drawings/geometry.ts` registers 99 identifiers: 96 canonical tools and
three compatibility aliases (`fibonacci-trend-extension`, `zoom-in`, and
`position-forecast`). Catalog consumers should derive entries from
`builtInDrawingTools`, resolve `canonicalType`, and omit aliases from primary
menus. The shared icon registry applies the same identity rule and fails its
module validation if a canonical tool has no specialist icon.

Each definition supplies its point bounds, validator, geometry projection, and
pixel hit test. Definitions also carry names, categories, and optional
settings metadata. `DrawingEngine.registerTool` keeps custom tools on this same
contract. Definitions receive data-space anchors, a converter, current bounds,
and a tolerance; they do not depend on DOM, Canvas2D, or WebGL APIs.

The canonical inventory and declared anchor bounds are listed in
[`drawing-tool-coverage.md`](../audits/drawing-tool-coverage.md). That matrix
distinguishes registered tools from compatibility aliases and records where
the test suite has family-level or tool-specific reference assertions. A
registration and non-empty geometry check alone is not proof that a financial
formula is correct.

## Coordinates and rendering

Every stored anchor remains `{ time, price }`. The chart projects those values
through the active primary price scale and shared time scale. Logarithmic,
percentage, indexed, inverted, left-axis, right-axis, resize, and DPR changes
therefore affect projection without rewriting the anchors. The drawing
converter is shared by rendering, selection, snapping, and anchor editing.

`DrawingToolDefinition.getGeometry` returns framework-neutral primitives.
Canvas2D paints those primitives in the annotation layer above series and
below selection handles/crosshair. WebGL2 continues to render series only;
drawings use the same Canvas2D annotation consumer in both renderer modes.
Drawing-only invalidation does not rebuild or upload GPU series geometry.
Canvas2D remains the consumer default and the permanent fallback.

## Interaction lifecycle

`Chart` owns the transient interaction state. `startDrawing` arms a registered
tool. Pointer/touch anchors accumulate in a draft; fixed-bound tools complete
when their final required anchor is placed, while variable-length tools accept
Enter/double-click or their configured maximum. Freehand tools use pointer
capture and finish on pointer-up. Escape, pointer cancellation, a tool switch,
and chart destruction cancel unfinished drafts. Drafts are not included in the
serialized drawing document.

Selection is topmost-first by z-index. A pointer within the pixel tolerance of
an anchor selects that anchor; otherwise the definition hit test selects the
object. Dragging a handle edits that data-space anchor, and dragging the body
moves the whole object. Locked objects can be selected but cannot be changed.
Visibility and ancestor-group visibility exclude objects from rendering and
hit testing. Additive selection uses Shift/Ctrl/Meta; group operations and
z-order mutations are undoable.

The engine caches the topmost-first drawing reference order between committed
mutations. Preview snapshots are resolved at hit-test time, and the active
converter is still evaluated per query, so scale changes and custom tool
semantics stay current. History restoration invalidates the order cache. This
removes repeated defensive cloning and sorting, but hit testing still scans
candidate drawings; no spatial index is claimed. Offscreen anchors remain
selectable when an infinite ray or extended line intersects the viewport.

## Snapping

`none` leaves the pointer anchor unchanged. `weak` snaps to primary OHLC values
within 8 CSS pixels; `strong` uses a 24-pixel threshold. `visible-ohlc` keeps
its compatibility name and uses the strong OHLC threshold. `indicator` checks
visible line, area, baseline, and histogram values in the primary pane within
12 pixels. The nearest two raw time candidates are examined in either LTR or
RTL projection, then price distance is measured through the active shared
coordinate converter. The crosshair follows the resolved target while a tool
is armed, providing visible snap feedback. If no suitable target is visible or
within threshold, the unsnapped pointer anchor is retained. Candidate values
come from the raw visible model data before renderer LOD, not downsampled
display buckets.

## Preview, history, and persistence

Committed mutations create a bounded undo/redo entry. `preview` updates a
temporary snapshot without changing committed serialization or history;
`commitPreview` creates one mutation and `clearPreview` discards it. Studio and
Workbench properties dialogs use this transaction boundary for Apply/Cancel.
Workspace drawing state stores groups, templates, defaults, favorites, recent
tools, keep-drawing, and snap mode. The drawing document remains version 1;
workspace readers retain legacy compatibility. Recent-tool persistence is
deliberate chart workspace state and can mark a workspace dirty even when a
draft has not yet produced an object.

## Verification boundary

The unit suite represents every canonical definition in a deterministic
shared lifecycle case: anchor bounds/validation, non-empty geometry, a
positive hit on generated geometry, selection, first-anchor and whole-object
movement, common styling, preview cancel/commit, undo/redo, visibility, lock,
serialization/restoration, and deletion history. Separate reference cases
cover selected financial and geometric formulas. The shared case is not
per-tool proof of exact formula semantics, all variable-length anchors,
tool-specific inputs/styles, or every browser input sequence. A deterministic
randomized test compares cached hit testing with the defensive snapshot
reference after mutations and restoration. The Task 09.2 closure report
records browser, accessibility, and benchmark evidence and remaining gaps.

Task 09.1 kept the drawing implementation and registered inventory unchanged.
Its expanded deterministic hit-test workload compares distributed/offscreen,
dense-overlap and guaranteed no-hit queries at 100, 1,000 and 5,000 drawings.
The cached z-order scan matches the prior snapshot reference, but remains
linear in the number of candidates. The 1,000-drawing Canvas2D pan p95 was
17.6 ms, so the 16.7 ms objective remains unmet. No spatial index was
implemented because measured hit testing was already below 1 ms p95 at 5,000
objects while chart pan remained materially slower. The shared interaction
fixture now covers common engine semantics for all canonical definitions; the
exact financial formula and specialist input behavior remain family-level for
many tools. A populated registry and non-empty geometry do not prove those
specialist semantics.

## Task 09.2 Object Tree and lifecycle update

Workbench and Studio object lists, plus the retained Widget Object Tree
integration, use the framework-neutral `VirtualList`. Its fixed-height window
retains stable keyed row nodes with five rows of overscan, accessible listitem
semantics, focus tracking, selected-row reveal, and scroll anchoring. Search
filters model rows before updating the bounded DOM. The browser benchmark
exercises 100, 1,000 and 5,000 deterministic rows and records update/filter/
selection/mutation time and rendered node count. It measures the shared list
fixture rather than a fully populated live Studio or Workbench chart; that
integration boundary remains explicit.

Drawing render geometry continues to use one shared converter and one
Canvas2D annotation consumer in both Canvas2D and WebGL2 modes. The cached
topmost-order hit-test result remains reference-equivalent. Large annotation
geometry preparation and Canvas2D submission remain the relevant pan
bottleneck. See the Task 09.2 closure report for matched measurements.
