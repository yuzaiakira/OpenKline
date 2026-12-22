# Drawing tool coverage matrix

This audit is generated from the registered OpenKline catalog (99 tools). “Tested” means the registry contract test creates the tool, validates its anchors, renders its declared geometry, and exercises hit testing; specialized geometry assertions live in tests/drawings.test.ts.

| Tool | Core registered | UI available | Correct geometry | Editable | Settings | Tested |
|---|---:|---:|---|---:|---:|---:|
| `horizontal-line` | ✓ | ✓ | line | ✓ | ✓ | ✓ |
| `vertical-line` | ✓ | ✓ | line | ✓ | ✓ | ✓ |
| `trend-line` | ✓ | ✓ | line | ✓ | ✓ | ✓ |
| `ray` | ✓ | ✓ | line | ✓ | ✓ | ✓ |
| `extended-line` | ✓ | ✓ | line | ✓ | ✓ | ✓ |
| `parallel-channel` | ✓ | ✓ | line | ✓ | ✓ | ✓ |
| `rectangle` | ✓ | ✓ | rectangle | ✓ | ✓ | ✓ |
| `fibonacci-retracement` | ✓ | ✓ | line | ✓ | ✓ | ✓ |
| `fibonacci-extension` | ✓ | ✓ | line | ✓ | ✓ | ✓ |
| `price-range` | ✓ | ✓ | rectangle, text | ✓ | ✓ | ✓ |
| `date-range` | ✓ | ✓ | rectangle, text | ✓ | ✓ | ✓ |
| `long-position` | ✓ | ✓ | rectangle, line | ✓ | ✓ | ✓ |
| `short-position` | ✓ | ✓ | rectangle, line | ✓ | ✓ | ✓ |
| `text` | ✓ | ✓ | text | ✓ | ✓ | ✓ |
| `horizontal-ray` | ✓ | ✓ | line | ✓ | ✓ | ✓ |
| `cross-line` | ✓ | ✓ | line | ✓ | ✓ | ✓ |
| `info-line` | ✓ | ✓ | line | ✓ | ✓ | ✓ |
| `trend-angle` | ✓ | ✓ | line | ✓ | ✓ | ✓ |
| `arrow` | ✓ | ✓ | line | ✓ | ✓ | ✓ |
| `dot` | ✓ | ✓ | ellipse | ✓ | ✓ | ✓ |
| `regression-channel` | ✓ | ✓ | line | ✓ | ✓ | ✓ |
| `regression-trend` | ✓ | ✓ | line | ✓ | ✓ | ✓ |
| `flat-top-channel` | ✓ | ✓ | line | ✓ | ✓ | ✓ |
| `flat-bottom-channel` | ✓ | ✓ | line | ✓ | ✓ | ✓ |
| `pitchfork` | ✓ | ✓ | line | ✓ | ✓ | ✓ |
| `inside-pitchfork` | ✓ | ✓ | line | ✓ | ✓ | ✓ |
| `schiff-pitchfork` | ✓ | ✓ | line | ✓ | ✓ | ✓ |
| `modified-schiff-pitchfork` | ✓ | ✓ | line | ✓ | ✓ | ✓ |
| `rotated-rectangle` | ✓ | ✓ | polyline | ✓ | ✓ | ✓ |
| `ellipse` | ✓ | ✓ | ellipse | ✓ | ✓ | ✓ |
| `circle` | ✓ | ✓ | ellipse | ✓ | ✓ | ✓ |
| `triangle` | ✓ | ✓ | polyline | ✓ | ✓ | ✓ |
| `polyline` | ✓ | ✓ | polyline | ✓ | ✓ | ✓ |
| `path` | ✓ | ✓ | polyline | ✓ | ✓ | ✓ |
| `brush` | ✓ | ✓ | polyline | ✓ | ✓ | ✓ |
| `freehand` | ✓ | ✓ | polyline | ✓ | ✓ | ✓ |
| `highlighter` | ✓ | ✓ | polyline | ✓ | ✓ | ✓ |
| `arc` | ✓ | ✓ | arc | ✓ | ✓ | ✓ |
| `curve` | ✓ | ✓ | polyline | ✓ | ✓ | ✓ |
| `fibonacci-channel` | ✓ | ✓ | line | ✓ | ✓ | ✓ |
| `fibonacci-time-zones` | ✓ | ✓ | line | ✓ | ✓ | ✓ |
| `fibonacci-time-zone` | ✓ | ✓ | line | ✓ | ✓ | ✓ |
| `fibonacci-circles` | ✓ | ✓ | ellipse | ✓ | ✓ | ✓ |
| `fibonacci-arcs` | ✓ | ✓ | arc | ✓ | ✓ | ✓ |
| `fibonacci-fan` | ✓ | ✓ | line | ✓ | ✓ | ✓ |
| `fibonacci-wedge` | ✓ | ✓ | polyline | ✓ | ✓ | ✓ |
| `gann-fan` | ✓ | ✓ | line | ✓ | ✓ | ✓ |
| `gann-box` | ✓ | ✓ | rectangle, line | ✓ | ✓ | ✓ |
| `abcd` | ✓ | ✓ | polyline | ✓ | ✓ | ✓ |
| `xabcd` | ✓ | ✓ | polyline | ✓ | ✓ | ✓ |
| `head-and-shoulders` | ✓ | ✓ | polyline | ✓ | ✓ | ✓ |
| `triangle-pattern` | ✓ | ✓ | polyline | ✓ | ✓ | ✓ |
| `elliott-wave-impulse` | ✓ | ✓ | polyline | ✓ | ✓ | ✓ |
| `elliott-wave-correction` | ✓ | ✓ | polyline | ✓ | ✓ | ✓ |
| `cyclic-lines` | ✓ | ✓ | line | ✓ | ✓ | ✓ |
| `date-price-range` | ✓ | ✓ | rectangle, text | ✓ | ✓ | ✓ |
| `ruler` | ✓ | ✓ | rectangle, text | ✓ | ✓ | ✓ |
| `risk-reward` | ✓ | ✓ | rectangle, line | ✓ | ✓ | ✓ |
| `forecast-projection` | ✓ | ✓ | line, polyline | ✓ | ✓ | ✓ |
| `anchored-vwap` | ✓ | ✓ | line, text | ✓ | ✓ | ✓ |
| `anchored-text` | ✓ | ✓ | text | ✓ | ✓ | ✓ |
| `note` | ✓ | ✓ | text | ✓ | ✓ | ✓ |
| `callout` | ✓ | ✓ | line, rectangle, text | ✓ | ✓ | ✓ |
| `price-label` | ✓ | ✓ | text | ✓ | ✓ | ✓ |
| `arrow-marker` | ✓ | ✓ | polyline | ✓ | ✓ | ✓ |
| `flag-marker` | ✓ | ✓ | line, polyline | ✓ | ✓ | ✓ |
| `vertical-annotation-label` | ✓ | ✓ | line | ✓ | ✓ | ✓ |
| `horizontal-annotation-label` | ✓ | ✓ | line | ✓ | ✓ | ✓ |
| `disjoint-channel` | ✓ | ✓ | line | ✓ | ✓ | ✓ |
| `double-curve` | ✓ | ✓ | quadratic | ✓ | ✓ | ✓ |
| `fibonacci-trend-extension` | ✓ | ✓ | line | ✓ | ✓ | ✓ |
| `fibonacci-trend-time` | ✓ | ✓ | line | ✓ | ✓ | ✓ |
| `fibonacci-speed-resistance-fan` | ✓ | ✓ | line | ✓ | ✓ | ✓ |
| `fibonacci-speed-resistance-arcs` | ✓ | ✓ | arc | ✓ | ✓ | ✓ |
| `fibonacci-spiral` | ✓ | ✓ | polyline | ✓ | ✓ | ✓ |
| `pitchfan` | ✓ | ✓ | line | ✓ | ✓ | ✓ |
| `gann-square` | ✓ | ✓ | rectangle, line | ✓ | ✓ | ✓ |
| `gann-square-fixed` | ✓ | ✓ | rectangle, line | ✓ | ✓ | ✓ |
| `cypher` | ✓ | ✓ | polyline | ✓ | ✓ | ✓ |
| `three-drives` | ✓ | ✓ | polyline | ✓ | ✓ | ✓ |
| `time-cycles` | ✓ | ✓ | line | ✓ | ✓ | ✓ |
| `sine-line` | ✓ | ✓ | polyline | ✓ | ✓ | ✓ |
| `measure` | ✓ | ✓ | rectangle, text | ✓ | ✓ | ✓ |
| `zoom-in` | ✓ | ✓ | rectangle | ✓ | ✓ | ✓ |
| `position-forecast` | ✓ | ✓ | line, polyline | ✓ | ✓ | ✓ |
| `bars-pattern` | ✓ | ✓ | polyline | ✓ | ✓ | ✓ |
| `ghost-feed` | ✓ | ✓ | polyline, line | ✓ | ✓ | ✓ |
| `sector` | ✓ | ✓ | sector | ✓ | ✓ | ✓ |
| `fixed-range-volume-profile` | ✓ | ✓ | histogram | ✓ | ✓ | ✓ |
| `anchored-volume-profile` | ✓ | ✓ | histogram | ✓ | ✓ | ✓ |
| `price-note` | ✓ | ✓ | text | ✓ | ✓ | ✓ |
| `pin` | ✓ | ✓ | line, ellipse | ✓ | ✓ | ✓ |
| `table` | ✓ | ✓ | table | ✓ | ✓ | ✓ |
| `comment` | ✓ | ✓ | text | ✓ | ✓ | ✓ |
| `signpost` | ✓ | ✓ | line, rectangle, text | ✓ | ✓ | ✓ |
| `image` | ✓ | ✓ | image | ✓ | ✓ | ✓ |
| `icon` | ✓ | ✓ | text | ✓ | ✓ | ✓ |
| `sticker` | ✓ | ✓ | text | ✓ | ✓ | ✓ |
| `arrow-marks` | ✓ | ✓ | line | ✓ | ✓ | ✓ |


## Scope notes

- The UI catalog is driven from Chart.getDrawingTools(), so registered custom tools are discoverable without maintaining a second hard-coded list.
- The current registry contains 99 identifiers, 96 canonical tools, and 96 UI menu entries. `fibonacci-trend-extension`, `zoom-in`, and `position-forecast` are explicit compatibility aliases; the UI keeps the canonical tools selectable without duplicate menu entries.
- All anchors are persisted in time/price space and use the shared chart converter for rendering and hit testing.
- Interactive freehand tools (`brush`, `freehand`, and `highlighter`) use pointer capture and complete on pointer-up or their maximum point count; fixed-point tools complete at their registered point bounds.
- Anchored VWAP rows are populated from the chart's OHLCV candles when created through Chart.addDrawing() or interactive drawing; callers can provide inputs.rows for an explicit analytical dataset.
- Visibility, groups, templates, favorites, recent tools, keep-drawing, and `none`/`weak`/`strong`/`indicator` magnet state are persisted in the versioned workspace drawingState while legacy `visible-ohlc` and DrawingDocument version 1 remain readable.
- Settings dialogs edit a draft through non-history Core previews; Apply commits one undoable transaction, Cancel discards the preview, and workspace serialization excludes uncommitted previews.

## OpenKline engineering basis

The catalog is defined by the OpenKline drawing registry, its public geometry
contracts, user-facing names, and the behavior exercised in the drawing test
suite. Tool families are organized for discoverability; coverage describes the
documented OpenKline catalog. New entries require independently implemented geometry, settings,
serialization, and interaction coverage.
