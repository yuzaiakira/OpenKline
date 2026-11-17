# OpenKline — Trading Terminal UX Completion & Git History Migration

Date: 2026-11-18 (UTC)

## Outcome

The Next.js terminal is now connected to the existing OpenKline engines rather than placeholder/demo controls. Single, two-panel, and four-panel layouts render real charts. KlineScript uses the restricted Worker-backed compiler/runtime, Strategy Tester uses the backtest Worker, Market Replay exposes the live `ReplayApi` state machine, and Paper Trading uses the existing simulated account/market-stream engine. The repository remained private and no package, tag, release, license, or API-baseline adoption was published.

## Terminal implementation

- Extracted deterministic terminal data fixtures into `terminal-data.ts` and added a reusable `TerminalMultiChart` using `ChartSynchronizationController` with crosshair and visible-range synchronization.
- Added active-panel selection and per-panel symbol/timeframe controls for 2-up and 4-up layouts, with lifecycle-safe chart registration and cleanup.
- Replaced the KlineScript preview notice with `KlineScriptStudioEditor` and `Chart.addScriptIndicatorAsync`; diagnostics, cancellation, applied-script removal, and Worker lifecycle are visible in the dock.
- Replaced hard-coded strategy metrics with `StrategyTester` and its existing backtest Worker/progress/markers/results path.
- Connected replay start/play/pause/step/seek/speed/exit to `ReplayApi`, including progress, ready/playing/paused/completed states, and restoration on exit.
- Replaced terminal arithmetic paper orders with `PaperTradingPanel`, backed by `createPaperTradingAccount` and the deterministic market stream. The UI reports cash/equity, realized and unrealized P&L, positions, order lifecycle, diagnostics, and local persistence; all actions remain simulated.
- Workspace persistence now stores versioned UI state (layout, active panel, symbol/timeframe, theme, sidebar/dock state, chart type, volume, indicators, editable watchlist, panel definitions) plus serialized single/multi-panel chart workspaces. Invalid or stale documents fail closed with a visible notice.
- Watchlist add/remove controls now mutate the saved symbol set instead of only opening a handoff/search notice.
- The selected instrument’s header, OHLC, details, and watchlist row derive the displayed current value from the same deterministic candle series; unrelated fixture quotes remain explicitly simulated.
- Expanded terminal browser coverage to 6 scenarios and a 320px screenshot. Final Chromium screenshots are under `artifacts/playwright-results-terminal-final2/` (dark/light desktop, tablet, 390px, and 320px).

No runtime or application dependency was added. Existing OpenKline/React/Next APIs and CSS were sufficient; icon, dialog, resizable-panel, and virtualization packages remain optional rather than required.

## Verification

The following gates passed before the metadata-only rewrite (the rewrite preserves the verified file trees) unless noted:

| Gate | Result |
| --- | --- |
| `npm run build` | PASS |
| `npm run typecheck` | PASS |
| `npm test` | PASS — 462/462 |
| `npm run studio:check` | PASS |
| `npm run api:inventory` | PASS; baseline not rewritten |
| `npm run api:diagnostics` | PASS_ADDITIVE_REVIEW_REQUIRED; only the pre-existing additive `Chart.setDrawingZIndex` review remains |
| `npm run package:smoke` | PASS |
| `npm run distribution:check` | PASS |
| `npm --prefix examples/nextjs-app-router run build` | PASS |
| `tests/react-browser/terminal.spec.ts` | PASS — 6/6 Chromium |
| Full `tests/react-browser` suite | PASS — 84/84 Chromium |

Chromium was available in the managed environment. WebKit/Mobile Safari was not available locally; the repository’s reproducible GitHub Actions WebKit workflow remains the required external gate. No uncaught terminal browser error was observed in the verified Chromium scenarios.

## Identity audit and rewrite evidence

Repository-local identity was configured as:

```text
user.name = Akira Yuzai
user.email = yuzai.akira@gmail.com
user.useConfigOnly = true
```

Before rewriting reachable `main` (tip `49028929be1676add2f1812db510818b3a9cbc37`):

- Authors: 468 `Akira Yuzai <yuzai.akira@gmail.com>`, 7 verified owner aliases `Akira <yuzai.akira@gmail.com>`, and 50 `Estanislao Falcón <estanislao_falcon8@techxtrend.org>`.
- Committers: 458 canonical owner, 13 verified owner aliases, 50 Estanislao, and 4 `GitHub <noreply@github.com>` automation commits.
- No tags and no signed commits were found. GitHub reported four historical merged PRs (#1–#4) and no open PRs.

Only the verified `Akira`/owner-email aliases were normalized. Estanislao and GitHub automation identities were preserved exactly. `git-filter-repo` 2.47.0 was installed only into `/tmp` and run in the fresh isolated clone `/tmp/openkline-history-rewrite-dryrun`.

- Mapping rows: 525 commits.
- Commit IDs changed: 324 (the metadata changes propagate to descendants); 0 tree, timestamp, message, or topology verification failures.
- Post-filter tip before the baseline-pointer commit: `a71ed5b61e3cad228ee429afab71de0a672db9f8`.
- Protected API baseline `4af4cc5e6d00bce7cde8a1666a95672947d5aa47` was a dangling fetched object with the same tree as reachable `b37c1414e42d8c70ce8b9a5ef1fb4c6da4ad2c62`; its equivalent rewritten baseline is `9df6d48127fb15dcd5b7b314b4c73577ac6c7732`. Only the `baselineCommit` pointer was remapped; the API surface/baseline content was not adopted or rewritten.
- After the pointer commit, the isolated migration tip was `95eedb22489160242df784d2d420024f0821c562`.

The old-to-new map is backed up at `/workspace/backups/openkline-history-normalization-commit-map-20261118T000000Z.txt` (SHA-256 `a8c000cd39ad7af087a58c6a10e6fedb079d470550110583b181904ae5c9365f`).

## Backup and recovery

Backups were made outside the repository before any shared-history update:

- `/workspace/backups/openkline-pre-history-normalization-with-api-baseline-20261118T000000Z.bundle` — SHA-256 `ab18e6b9ab26a0918c2bd1481f6ac983d0a336307647a7b9af4e768c645811cd`; verified with `git bundle verify`; includes `main`, `origin/main`, and the otherwise dangling API baseline object.
- `/workspace/backups/openkline-post-history-normalization-dryrun-20261118T000000Z.bundle` — SHA-256 `4ba941de56427ca79bd06b58011031092a8b44f3ac250f3246168b2eaca3bd17`; verified with `git bundle verify`.
- Earlier pre-consolidation backup retained: `/workspace/backups/openkline-pre-main-consolidation-20261117T215911Z.bundle` (SHA-256 `79eae3015e37e4818b31c61e1550391f7f8da852b609ed02aafed1f0207293b6`).

Recovery is a normal bundle clone, followed by explicit ref inspection, for example:

```bash
git clone /workspace/backups/openkline-pre-history-normalization-with-api-baseline-20261118T000000Z.bundle openkline-recovery
git -C openkline-recovery bundle verify /workspace/backups/openkline-pre-history-normalization-with-api-baseline-20261118T000000Z.bundle
git -C openkline-recovery show-ref
```

## References and remaining review

The rewrite invalidates old SHA literals used as historical citations: an audit found 1,512 distinct 40-character SHA references in tracked documentation. They were not blindly replaced because many are archival evidence; the mapping above is the authoritative translation. The protected machine-readable API baseline pointer was handled explicitly. The four merged PRs and any external links to pre-migration commit URLs will likewise resolve only through the backup/map after the migration; there were no open PRs, tags, or signatures to preserve.

Remaining owner review items are unchanged: approve the additive `Chart.setDrawingZIndex` API baseline decision, and complete the existing legal/source-available licensing and external WebKit acceptance reviews. No public-visibility, licensing, npm-publication, tag, release, or broker action was taken.

After the migration/report commit, the editable-watchlist completion was added as a normal canonical commit (`9a8c687cd8c40ff38cddc408547754d19a0b7940`) and verified with the 6/6 terminal suite plus the 84/84 React browser suite; the final remote tip is the subsequent report-update commit.
