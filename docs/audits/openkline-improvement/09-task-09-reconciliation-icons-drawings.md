# Task 09 — Reconciliation, Icon System, and Drawing Experience

## Scope and release boundary

Task 09 restores shared `main`/`staging` ancestry through the authorized
historical provenance cleanup, then keeps product changes on `staging`. It adds
an OpenKline-owned icon registry and gallery, central icon adoption, shared
drawing snap calculation, a cached topmost drawing order for hit testing, and
responsive drawing-workflow fixes. Public exports and workspace schema remain
unchanged. No package was published and no release was created.

## Git history reconciliation

The verified starting remote refs were `main=e182daac3a48fbb4e3f2e35c4340fee12e057b9c`
and `staging=dc04c0fa51d01e2b2d10dff01b5e6dff0111f66b`. The preserved filter
map maps the original `main` commit to cleaned `main`
`0c87e7e6fa851f475ee656dfd4a5f711262180f9`. The verified cleaned tip is the
common ancestor and ancestor of the starting staging tip. `main` was changed
only by the authorized provenance cleanup: comparing the original and cleaned
main trees reports 26 changed paths, 5,188 removed lines, and 2 insertions;
the changes remove the reviewed external references/demo and update their
remaining mentions. No staging feature was merged into main.

The private complete recovery bundle is
`/home/akira/Projects/git-contribute/OpenKline-task09-private-evidence/pre-reconciliation-main-staging.bundle`;
`git bundle verify` passes, it contains the original `main` and `staging`
refs, and its SHA-256 is
`3c78aa05356ea705bf4bfd3f7f2ba757658345fc8da8cf098f76feb4a181b211`. The
verified old-to-new commit map is kept at
`/home/akira/.codex/private-audits/OpenKline/openkline-staging-commit-map-2026-12-22.tsv`.
Private audit patterns and scan outputs remain outside the repository. The
recorded scan of cleaned `main` and the starting `staging` history found zero
matching blobs or commit/tag text. This does not claim that forks, unrelated
clones, cached objects, or GitHub-managed refs were purged.

## Icon system and adoption

[`src/design-system/icon-registry.ts`](../../../src/design-system/icon-registry.ts)
defines original OpenKline UI, chart-style, and drawing icons without a third
party runtime dependency. Its drawing catalog comes from
`builtInDrawingTools`: 96 canonical drawing icons and three compatibility
aliases. Registry initialization rejects missing or stale specialist icons.
Aliases resolve to their canonical icon; unknown custom tools use a visibly
named missing icon and a development diagnostic instead of a generic category
fallback.

The 24×24 SVG geometry uses consistent 16, 20, and 24 pixel classes, stroke
weight, joins, current-color states, RTL direction metadata, and accessible
names. Registry shapes are validated against a static allowlist. DOM consumers
use DOM APIs; string markup escapes dynamic names and labels. Workbench,
vanilla chart surfaces, Widget, Studio, Terminal, and the Next example use the
shared registry. Shared design tokens and components are loaded/adopted in the
covered surfaces; existing research functionality was not redesigned.

The standalone icon gallery renders 166 entries (96 drawing, 63 general UI,
7 chart style) with names, identifiers, categories, 16/20/24 previews, four
states, and light/dark themes. Browser assertions cover the whole canonical
catalog. Icon architecture is documented in
[`docs/architecture/icon-system.md`](../../architecture/icon-system.md).

## Drawing behavior and coverage

The public drawing API and workspace schema remain stable. `Chart` delegates
snap calculation to `src/drawings/snapping.ts`. Weak, strong, visible-OHLC,
and indicator modes use 8, 24, 24, and 12 CSS-pixel tolerances respectively.
OHLC targets come from raw visible candles and indicator targets from visible
line-like main-pane series before renderer LOD. Missing or distant targets
preserve the pointer point. Crosshair feedback follows the resolved snap.

`DrawingEngine.hitTest` caches topmost-first drawing references between
mutations, while resolving each candidate against the current converter and
tool definition. This preserves current scale, pane, and custom-tool semantics.
Deterministic comparisons against the defensive snapshot reference matched
all 180 queries for distributed/offscreen and dense-overlap cases at 100,
1,000, and 5,000 drawings. The candidate scan remains linear; no geometry
cache or spatial index is claimed. The catalog matrix in
[`docs/audits/drawing-tool-coverage.md`](../drawing-tool-coverage.md) separates
canonical tool coverage from compatibility aliases and generic geometry
registration.

Workbench drawing anchors in browser tests now derive from the live primary
pane and visible price-axis bounds. Mobile drawing flows work with responsive
sidebar access, and tool selection no longer adds a redundant toast over the
chart on mobile. At high DPR, the floating toolbar retains its tool name and
the horizontal scroll path to trailing controls is asserted. Studio and
Terminal retain shared definitions, categories, search, favorites/recents,
active states, and persisted snap modes.

Important requested scope remains open: the object tree is not virtualized;
not every registered drawing has specialized financial-semantic and
interaction tests; every preview, group/template, lock, overlap, pane/axis,
renderer, and snapping combination is not verified; and a spatial index was
not introduced. Review OK-011, OK-015, and OK-018 in the improvement backlog.

## Performance evidence

The deterministic hit-test benchmark ran on Node v24.22.1, with 180 queries
per case and a 5,000-drawing resource cap. This microbenchmark compares
`DrawingEngine.hitTest` to the prior defensive `getAll().reverse()` reference;
it is not a chart-frame measurement.

| Drawings / scenario | Cached p95 | Reference p95 | Equivalent |
| --- | ---: | ---: | --- |
| 100, distributed/offscreen | 0.0215 ms | 0.0362 ms | yes |
| 100, dense overlap | 0.0019 ms | 0.0319 ms | yes |
| 1,000, distributed/offscreen | 0.0247 ms | 0.1385 ms | yes |
| 1,000, dense overlap | 0.0255 ms | 0.1214 ms | yes |
| 5,000, distributed/offscreen | 0.0197 ms | 0.9074 ms | yes |
| 5,000, dense overlap | 0.0128 ms | 1.1381 ms | yes |

The 920×560 Canvas2D benchmark measured 1,000-drawing pan input-to-next-rAF
at 16.6 ms p50 and 16.8 ms p95. The 16.7 ms p95 objective is not met. The
separate software WebGL2 benchmark passed and measures action-to-next-rAF, not
GPU completion time; it is not a hardware-GPU claim.

## Verification results

| Check | Result |
| --- | --- |
| `npm run typecheck` | Pass. |
| `npm test` | 504 passed. |
| `npm run api:check` | Pass; baseline `3cbdcef7da8c7682e1e88167831d3f58d634b8d0` unchanged. |
| `npm run studio:check` | Pass; core remains framework-neutral. |
| `npm run test:browser` | Pass: 101 Chromium passed, 4 skipped. |
| `npm run test:react:browser` | Pass: 85 Chromium passed, including axe and contrast checks. |
| `npm run test:react:production` | Pass: Next production build and 2 Chromium production browser cases. |
| `npm run test:browser:compat` | 420 cases: 184 passed, 23 skipped, 213 failed. All 210 WebKit/Mobile Safari failures were launch failures because host `libicu74` and `libflite1` are missing. Three Mobile Chrome cases failed under the concurrent matrix from navigation/module-load timeouts or `ERR_NETWORK_CHANGED`; the separate current Mobile Chrome project passed 88 with 17 project skips. Firefox separately passed 99 with 6 skips. |
| `npm run test:react:compat` | 415 cases: 249 passed, 48 did not run, and 118 failed to launch in WebKit/Mobile Safari because the same host libraries are missing. Chromium, Firefox, and Mobile Chrome projects passed. |
| `npm run package:portability` | Pass; zero core and React runtime dependencies. |
| `npm run package:smoke` | Pass; local ESM tarball consumer only. |
| `npm run package:check` | Pass; pack dry run only. |
| `npm run benchmark:drawings` | Pass; deterministic hit-test equivalence and benchmark reports produced. |
| `npm run benchmark:webgl` | Pass on Chromium software WebGL; no GPU completion-time claim. |
| `git diff --check` | Pass after the final worktree review. |

Automated axe, contrast, keyboard focus, RTL, and responsive assertions ran in
the relevant Chromium and React compatibility tests. There was no physical
device or screen-reader review. WebKit and Mobile Safari could not run on this
host. Detailed current screenshot inspection and its limitations are recorded
in [`09-visual-audit.md`](09-visual-audit.md); PNGs and a hash manifest are
stored outside the repository in the private evidence directory.

## Commercial independence and final remote state

No third-party icon package was added. New icon drawings, shared UI changes,
documentation, and fixtures are OpenKline-authored. The root license and
release-authorization gates remain unchanged. No package was published and no
commercial redistribution clearance is declared.

The final staging commit and post-push remote refs are reported with the
completed Task 09 delivery. The evidence manifest and PNG checksum file are
stored together in the private screenshot directory; their verified hashes
are included with the delivery. The final history scan and common-ancestor
check were run after the feature commit.
