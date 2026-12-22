# OpenKline improvement baseline audit

## Audited baseline

- OpenKline: `e182daac3a48fbb4e3f2e35c4340fee12e057b9c` (`staging` at start of audit)
- Browser used for visual evidence and browser benchmarks: system Chromium `158.0.8127.36`, Playwright `1.64.1`, Linux x64; screenshots use DPR 1.
- Host: AMD Ryzen 9 7900X3D, 24 logical CPUs, 30.5 GiB RAM; Node `v24.22.1`, npm `11.19.1`.
- At start, `staging`, `origin/staging`, `main`, and `origin/main` all pointed to `e182daac3a48fbb4e3f2e35c4340fee12e057b9c`; the worktree was clean. Remote is `git@github.com:yuzaiakira/OpenKline.git`. No additional branch was created.

This is the historical Task 02–06 baseline audit. Its screenshot names and observations describe the 2026-12-20 capture state; Task 07–08 updates to the product UI are recorded in [08 — Design System and Chart Visual Redesign](08-task-07-08-design-system.md). The only implementation change in the original audit was file-backed output handling and a regression test for the local browser diagnostic harness in `scripts/`.

## Findings

1. [Feature inventory](01-feature-inventory.md) records each requested capability and its current status.
2. [Architecture audit](02-architecture-audit.md) identifies concrete module boundaries, risks, and future changes.
3. [Independent engineering requirements](03-independent-engineering-requirements.md) records OpenKline-specific architecture, design-system, product, and release requirements.
4. [Visual quality audit](04-visual-quality-audit.md) ties findings to real browser screenshots and source locations.
5. [Performance baseline](05-performance-baseline.md) reports results and measurement limitations for existing browser benchmarks.
6. [Improvement backlog](06-improvement-backlog.md) gives stable issue IDs, priorities, dependencies, and acceptance criteria.
7. [Screenshot manifest](screenshot-manifest.md) maps each capture to its exact external path, state, viewport, browser, and audited commit.

## Executive summary

OpenKline is a substantial framework-independent TypeScript chart and research codebase. It has a broad public core API for series, chart navigation, indicators, drawings, datafeeds, replay, plugins, and workspace serialization, plus larger experimental Widget, Studio, Terminal, and research surfaces. The core Canvas2D chart is functional and its ordinary 100k-candle candlestick display is downsampled to the visible pixel columns. A 17-indicator, four-pane 100k run took 4.1 seconds to add the indicators and 1.57 seconds to flush the resulting rendering work. The system-Chromium desktop chart and examples render in the observed states.

At the original audit baseline, `src/chart.ts` combined a 6,440-line public chart facade, interaction and lifecycle logic, and direct ownership of a concrete `CanvasRenderer`. Tasks 04–06 later added an internal renderer contract and an optional hybrid WebGL2 series layer with Canvas2D fallback. High-scale observations still show dense drawing and historical corrections as separate performance limits; the renderer documentation records the current boundaries.

The main product risk is uneven maturity. Public core contracts have substantial tests and API/package checks, while several visible applications are explicitly experimental and depend on deterministic fixtures. The React example's Load issue was resolved in Task 03; the mobile browser project still has recorded unexpected results/timeouts, and Studio's chart-first layout remains a design-system concern. The package is not release-authorized: existing repository docs state that no effective root license or notice has been adopted.

OpenKline has since added an internal renderer boundary, an optional WebGL2 series layer with Canvas2D fallback, and renderer lifecycle coverage. The remaining product work is to give chart-facing applications a coherent first-party theme system and reusable controls while preserving independent renderer behavior, public API boundaries, and measured performance. OpenKline's built-in restricted KlineScript runtime and first-party research, replay, portfolio, paper-trading, and order-flow modules remain part of its broader feature set. Benchmarks in this audit are local observations and do not establish cross-device performance guarantees.

## Recommended next task

The next bounded product work is a shared OpenKline design system and a chart visual redesign. Use the independent requirements in [03](03-independent-engineering-requirements.md), retain the renderer and API constraints recorded here, and keep release authorization separate from implementation progress.

## Verification run

All six requested commands were run on the audited working tree after the harness change:

| Command | Result | Detail |
| --- | --- | --- |
| `npm run typecheck` | **PASS** | Build, core `tsc --noEmit`, and React `tsc --noEmit` completed successfully. |
| `npm test` | **PASS** | 476 passed, 0 failed, 0 skipped; includes the two new large-output/spawn-error harness regression tests. |
| `npm run api:check` | **PASS** | Baseline `3cbdcef7da8c7682e1e88167831d3f58d634b8d0`; no removed/changed/additive exports. |
| `npm run test:browser` | **PASS** | Chromium project: 83 passed, 4 skipped. Skips are mobile-project-specific tests excluded from this one-project command. |
| `npm run package:check` | **PASS** | `npm pack --dry-run --ignore-scripts`: 522 files, 685.7 kB packed / 4.1 MB unpacked. This does not publish and does not resolve the existing license gate. |
| `npm run release:check` | **FAIL (diagnostic failures exposed after fix)** | Typecheck and 476 unit/integration tests passed. The post-fix local diagnostic produced complete JSON (1,650,903 bytes) and correct exit code 1, then the release gate stopped at “local Chromium browser provenance” because of 9 mobile-Chrome unexpected results. |

The 9 mobile-Chrome results are 8 15-second timeouts in desktop-heavy Chart Workbench workflows (layout checks, drawing/object tree, compare/templates, sidebar resize, fit/reset, drawing/settings, draft apply, and draft reload) plus a desktop right-sidebar-resizer visibility assertion in mobile emulation. All 9 are in the private diagnostic report preserved with the original audit evidence. A prior post-fix standalone diagnostic also completed with the same 148 expected / 17 skipped / 9 unexpected result counts. The earlier baseline issue was `ENOBUFS` before a valid report was available; these are failures observed at the audited baseline after the harness became able to retain them. The original file-capture change did not touch mobile UI, test definitions, package APIs, or chart code.

### Failure attribution

- **Newly introduced by this audit:** no failures were observed in the harness regression tests, unit suite, API compatibility check, or Chromium-only browser suite. No chart or UI code changed.
- **Observed on the audited baseline:** nine unexpected cases appear in the system-Chromium Pixel 7 emulation project. The pre-fix `ENOBUFS` prevented a valid baseline report, so the exact pre-fix test result count is unknown. The corrected harness exposes the suite outcome without truncation.
- **Environment-limited:** the requested visual capture and successful browser suite ran in system Chromium. Firefox, WebKit, Mobile Safari and physical devices were not verified; local managed Playwright browser inventory lacks matching Firefox/WebKit binaries.
- **Owner-controlled blocker:** root licensing/NOTICE and release authorization remain open per existing repository release docs. No policy decision was made here.

### Blockers and limits

- The nine failures prevent the release gate from reaching its later stages. Required `api:check` and `package:check` were run separately and passed; the release gate itself does not report those stages as passed.
- Existing `README.md` and release handoff identify no effective root `LICENSE`/`NOTICE` and an owner-controlled release authorization gate. `npm pack --dry-run` passing is not license approval or publication permission.
- Browser screenshots and benchmark runs used system Chromium. Firefox/WebKit and physical-device/mobile-Safari behavior were not verified in this environment; the configured Playwright-managed browser inventory does not include matching Firefox/WebKit binaries.
- No changes were made to protected API baselines, chart/UI implementation, licensing, or publication policy. No package was published.
