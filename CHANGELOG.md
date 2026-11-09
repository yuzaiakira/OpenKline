# Changelog

All notable changes are recorded here. The project has not published a stable
release; entries below describe the current unreleased repository state.

## [Unreleased]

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
