# Changelog

All notable changes are recorded here. The project has not published a stable
release; entries below describe the current unreleased repository state.

## [Unreleased]

- Closed the Phase 16.5.15 managed React/Studio Mobile Safari compatibility
  lane with a supported touchscreen-control helper, settled/re-measured canvas
  geometry, active-panel assertions, and lifecycle-aware editor, replay, dialog,
  and workspace checks; the official serial run is 76/76 with no skipped or
  unrun tests.
- Made the React compatibility Chromium projects use the host executable only
  when present, allowing the official Playwright image's managed Chromium to
  verify Firefox and Mobile Chrome (152/152).
- Recovered the existing protected API baseline's historical source commit by
  fetching its exact approved SHA; diagnostics now pass with
  `PASS_ADDITIVE_REVIEW_REQUIRED`, while strict compatibility remains an owner
  review gate and the baseline file is unchanged.
- Added the Phase 16.5.15 verification report and synchronized the project
  handoff, roadmap, and Studio acceptance matrix with exact browser results and
  remaining external gates.
- Hardened API compatibility diagnostics to report a structured blocked result
  when the protected historical baseline is unavailable, with focused
  regression tests included in the Node suite.
- Stabilized RTL and Studio Mobile WebKit browser harnesses around the public
  zoom path, synthetic canvas wheel events, and reliable drawing pointer input;
  native desktop wheel coverage remains unchanged.
- Added the v0.1 KlineScript lexer, parser, semantic checker, immutable compile
  API, restricted interpreter, technical/math intrinsics, indicator and chart
  integration, workspace source references, and examples.
- Added compiler complexity limits, deterministic malformed-source regression
  cases, runtime operation/output/lookback limits, cooperative cancellation,
  numerical fixtures, and package/browser verification scripts.
- Hardened nested-expression parsing, actual window-work accounting, aggregate
  per-bar budgets, series/scalar arithmetic checking, and the public metadata
  boundary so internal AST expressions are not exposed.
- Added local release-readiness documentation and verification tooling.
