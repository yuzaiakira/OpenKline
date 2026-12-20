# OpenKline improvement baseline audit

## Audited baseline

- OpenKline: `e182daac3a48fbb4e3f2e35c4340fee12e057b9c` (`staging` at start of audit)
- Browser used for visual evidence and browser benchmarks: system Chromium `158.0.8127.36`, Playwright `1.64.1`, Linux x64; screenshots use DPR 1.
- Host: AMD Ryzen 9 7900X3D, 24 logical CPUs, 30.5 GiB RAM; Node `v24.22.1`, npm `11.19.1`.
- At start, `staging`, `origin/staging`, `main`, and `origin/main` all pointed to `e182daac3a48fbb4e3f2e35c4340fee12e057b9c`; the worktree was clean. Remote is `git@github.com:yuzaiakira/OpenKline.git`. No additional branch was created.

This audit records implementation evidence and actual browser captures. It does not redesign the chart or refactor architecture. The only implementation change is the file-backed output handling and regression test for the local browser diagnostic harness in `scripts/`.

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

The main technical risk is that `src/chart.ts` combines a 6,440-line public chart facade, interaction and lifecycle logic, and direct ownership of a concrete `CanvasRenderer`. The 1,091-line renderer also owns chart marks, axes, series, grid, drawings, crosshair, and tooltip painting. There is no renderer port or WebGL2 backend. High-scale observations show expensive Heikin-Ashi and volume/histogram drawing at 100k source points, and historical correction updates are much slower than chronological appends.

The main product risk is uneven maturity. Public core contracts have substantial tests and API/package checks, while several visible applications are explicitly experimental and depend on deterministic fixtures. In this run the React example's Load action showed a user-facing chart error, Studio put the primary chart below a long block of controls, and the local mobile browser project reported nine unexpected results/timeouts. The package is not release-authorized: existing repository docs state that no effective root license or notice has been adopted.

OpenKline's baseline priorities include defining a renderer seam, separating frame and coordinate inputs, retaining Canvas2D as the correctness path, and documenting stable versus experimental interfaces. Its built-in restricted KlineScript runtime and first-party research, replay, portfolio, paper-trading, and order-flow modules provide a broad feature base. Benchmark results need their own documented environment and do not support relative performance claims.

## Recommended next task

After the owner accepts this baseline, fix the React integration Load error (OK-002) as the next bounded implementation task, with a browser test for both panels. The next architectural task should be a review-only renderer-boundary proposal covering scene state, scheduling and Canvas2D painting. Do not start a WebGL2 implementation until the proposal names equivalence tests and performance targets.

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
