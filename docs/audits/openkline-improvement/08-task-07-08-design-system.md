# Task 07–08 — Design System and Chart Visual Redesign

## Delivery

Task 07–08 establishes a shared, typed OpenKline design system and applies it to
the chart, Widget, Chart Workbench, Studio, and Terminal surfaces. The public
chart configuration and package exports remain unchanged.

`src/design-system/tokens.ts` defines light and dark semantic tokens for
application surfaces, typography, borders, spacing, focus, motion, and chart
colors. `chartThemeForMode()` maps chart colors into the existing renderer
contract. `src/design-system/components.ts` provides shared buttons, panels,
menus, fields, dialogs, and drawers with native semantics, focus states, and
reduced-motion behavior.

The Chart Workbench now uses an OpenKline-authored geometric mark and icon set,
independent layout and styling, responsive controls, and deterministic formula
generated sample data. The Next example consumes the same tokens while keeping
its own Studio and Terminal layouts. Old demo, audit, and benchmark names were
replaced with OpenKline-specific names. Local stale browser captures and build
caches were moved to a private quarantine outside the repository before the
current build outputs were regenerated.

## Verification

| Check | Result |
| --- | --- |
| `npm run typecheck` | Pass; package build and TypeScript checks completed. |
| `npm test` | Pass; 498 passed, 0 failed, 0 skipped. |
| `npm run api:check` | Pass; unchanged from baseline `3cbdcef7da8c7682e1e88167831d3f58d634b8d0`. |
| `npm run package:portability` | Pass; no core or React runtime dependency was added. |
| `npm run package:smoke` | Pass; installed tarball ESM smoke check completed. |
| `npm run package:check` | Pass; dry run contained 570 files, 744.8 kB packed and 4.4 MB unpacked. |
| Next example production build | Pass with TypeScript. |
| Chart Workbench Chromium interaction suite | Pass; 20 of 20. |
| Chart Workbench Chromium visual suite | Pass; 10 of 10. |
| `git diff --check` | Pass. |

These browser checks cover the tested Chromium runs and viewports. They do not
establish physical-device support or accessibility conformance.

## Provenance and release status

No package dependency was added. Tokens, controls, icon geometry, and sample
data in this task were written for OpenKline. The prior fixture-shaped price
sequence and icon set were replaced with generated values and original SVG
geometry. No third-party font or icon package is bundled by these surfaces.

The dependency inventory and provenance evidence remain subject to owner/legal
review. In particular, the separately packaged Next example includes packages
whose metadata reports CC-BY-4.0 and LGPL-3.0-or-later terms. The repository has
no owner-adopted root license or notice policy. Commercial distribution is not
cleared by this implementation or by passing package checks.
