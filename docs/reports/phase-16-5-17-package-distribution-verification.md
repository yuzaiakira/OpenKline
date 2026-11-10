# OpenKline Phase 16.5.17 — Package surface hardening and Developer Preview rehearsal

Status: **CONDITIONALLY READY for engineering review; publication remains
blocked and owner approval is required.**

Review date: 2026-11-10
Starting source SHA: `5bd78565b981665230de61a53ded5789f0311c07`
Engineering hardening SHA: `76b5769c5d10bb2784988179aad88ba7ced94448`
Protected API baseline: `4af4cc5e6d00bce7cde8a1666a95672947d5aa47`
Working branch: `work`

This phase rehearses the proposed Developer Preview package boundary and
consumer installation paths. It does not publish a package, create a tag or
release, activate a license, merge a branch, or rewrite the protected API
baseline. The starting tree was clean at the starting SHA. The final
documentation commit is intentionally recorded separately after the evidence
below; all product and generated audit evidence in this report was tested from
the engineering hardening SHA.

## Public surface and private boundary

The reviewed inventory is unchanged in size from the protected baseline after
the accidental Studio root re-exports were isolated:

| Package | Runtime | Type | Total | Protected baseline total |
| --- | ---: | ---: | ---: | ---: |
| `openkline` | 317 | 731 | 1,048 | 1,048 |
| `@openkline/react` | 2 | 5 | 7 | 7 |
| **Total** | **319** | **736** | **1,055** | **1,055** |

The previous review found 101 accidental root Studio exports: 64 runtime and
37 type names. `src/studio/internal.ts` retains the complete 128-name internal
barrel for the private Studio and its tests. `src/studio/index.ts` now exposes
only the 27 historical compatibility names (12 runtime and 15 type) required
by the protected baseline. The root `src/index.ts` no longer re-exports the
101 private helpers. The private Studio entry point is `src/studio-entry.ts`
and is used only by the private Next.js example and Studio tests.

The public-boundary regression test asserts all of the following: the 27-name
compatibility surface remains stable; all 101 reviewed helpers stay out of the
root inventory; the root declaration does not import `./studio/internal.js`;
and an npm dry run contains no `studio-entry`, private Studio helper,
Widget, or Research Execution path. This is a boundary hardening change, not
an approval of the private helpers as Core API.

The root package uses an explicit allowlist. Its archive retains the four
historical Studio compatibility modules (`studio/index`, `studio/synchronization`,
`studio/watchlist`, and `studio/workspace`) because removing approved baseline
exports would be a breaking change. The private Studio application and helper
implementation remain outside the archive. KlineScript and advanced analytics
remain experimental surfaces that require host trust and resource boundaries;
they are not represented as broker, hosted-service, or credential features.

## API compatibility and `Chart.setDrawingZIndex`

`npm run api:inventory` passed with `319` runtime and `736` type exports, with
`generatedFrom` set to `76b5769c5d10bb2784988179aad88ba7ced94448` and
`baselineWritten: false`. `npm run api:diagnostics` returned
`PASS_ADDITIVE_REVIEW_REQUIRED`: there are no removed exports, no root export
additions after the boundary fix, and one changed strict signature hash for
`openkline:runtime:Chart`. The strict `npm run api:check` reports `FAIL` for
that additive method (the wrapper exits successfully as an owner-gate report).
The protected baseline file remains byte-for-byte unchanged.

The Chart review added direct Node and browser coverage for
`setDrawingZIndex`: finite valid values, `NaN`/infinite rejection, unknown
IDs, locked drawings, deterministic render order, hit-test order, undo/redo,
workspace serialization and restore, replay mutation rejection, event
behavior, render output, and disposal. The focused Node target passed 8 tests;
the Chromium browser target passed 1 test. The implementation is therefore
**TECHNICALLY VALIDATED**, while the public method remains an additive owner
decision and is **OWNER APPROVAL REQUIRED** before baseline adoption.

## Package artifact verification

The package audits were run against the built artifacts and the local npm pack
output. Both manifests expose ESM and declaration entry points, set
`sideEffects: false`, declare no runtime dependencies, and have no effective
`license` field. The React package has exactly the existing peer contract:
`openkline: ^0.1.0` and `react: >=18`; React and React DOM are not bundled.

| Artifact | Result |
| --- | --- |
| Core `openkline@0.1.0` | 522 files; package size 617,989 bytes; unpacked size 3,638,682 bytes; shasum `fd25e5f0bbdd28aaed9102c100c55316d6be42d5` |
| React `@openkline/react@0.1.0` | 5 files; package size 6,521 bytes; unpacked size 29,359 bytes |
| Core ESM entry | `dist/src/index.js`, 10,225 bytes; provider-neutral import smoke passed |
| Core declarations | `dist/src/index.d.ts`, 29,609 bytes; no private Studio helper names |
| Worker artifacts | KlineScript worker 300 bytes; screener worker 217 bytes; present in the archive |
| React ESM/declarations | `packages/react/dist/index.js` 12,510 bytes; `index.d.ts` 2,119 bytes |

`npm run package:audit`, `npm run package:portability`,
`npm run distribution:check`, and `npm run package:smoke` passed. The checks
cover package metadata, ESM/declaration export maps, dependency and peer
metadata, tree-shaking flags, source maps, worker/runtime artifacts, provider
text, package paths, and installed ESM loading. The archive contains generated
JavaScript, declarations, maps, and package metadata; no private application
source, test, cache, development dependency, or unintended CSS/source tree is
included.

## Real consumer rehearsal

The preview rehearsal installed the packed archives rather than importing the
repository source. `npm run preview:verify` passed with candidate version
`0.1.0-alpha.1` for five consumers: Vanilla ESM, Vanilla TypeScript, React
SSR, Next.js App Router, and a browser chart. The explicit local Chromium
override was used because the managed Playwright Chromium executable was not
present on the host; the browser reported Chromium `156.0.8078.79` and
validated line, area, volume, and indicators 1 through 4.

The independent `consumer-preview-smoke.mjs` rehearsal also passed for
Vanilla ESM, TypeScript, React SSR, Next.js App Router, and browser chart using
installed `openkline`/`@openkline/react` archives. It used React and ReactDOM
`19.3.1`, TypeScript `5.9.3`, and the same explicit system Chromium. The
initial managed-browser-only attempt was correctly recorded as
`BROWSER_UNAVAILABLE`; it did not change the package result. The packed Core
archive was independently inspected at 522 files and had no private paths.

The official pinned image
`mcr.microsoft.com/playwright:v1.64.1-jammy` was then run against the mounted
checkout with managed browsers only. The standalone WebKit and Mobile Safari
run at artifact directory
`artifacts/browser-verification/2026-11-10T03-07-10-823Z` passed with WebKit
27.2: 97 expected, 21 conditional skips, 0 unexpected, and 0 flaky tests.

The separate private Studio Mobile Safari run at
`artifacts/studio-browser-verification/2026-11-10T03-09-06-900Z` remains
**BLOCKED**: 68 expected, 3 skipped, and 5 unexpected tests. The failures are
private Studio synchronization, drawing-anchor snapping/lock, import naming,
and workspace library rename/delete interactions. They do not invalidate the
Core package archive, but they prevent claiming a closed Studio compatibility
lane.

## Verification matrix

The following checks were run from the engineering hardening SHA unless a
different artifact is named:

| Check | Result |
| --- | --- |
| `npm run build` | PASS |
| `npm run typecheck` | PASS |
| `npm test` | PASS — 462 passed, 0 failed, 0 skipped, 0 todo |
| `npm run studio:check` | PASS — 160 core files and 20 Studio files audited |
| `npm run api:inventory` | PASS — 1,055 total exports |
| `npm run api:diagnostics` | `PASS_ADDITIVE_REVIEW_REQUIRED` |
| `npm run api:check` | FAIL/owner gate — only the additive Chart signature hash remains |
| `npm run package:smoke` | PASS — packed/installed ESM consumer |
| `npm run distribution:check` | PASS — 522-file Core archive |
| `npm run package:portability` | PASS |
| `npm run test:browser` | PASS — 59 tests, 55 passed, 4 expected skips |
| `npm run test:react:browser` | PASS — 78 tests, all passed |
| `npm run stress:ci` | PASS — Node 4,000 events; browser orphan/worker/canvas counts zero |
| `npm run preview:verify` | PASS with explicit system Chromium; all five consumer lanes passed |
| `node scripts/consumer-preview-smoke.mjs` | PASS with explicit system Chromium; all five consumer lanes passed |
| Official standalone WebKit/Mobile Safari Docker lane | PASS — 97 expected, 21 skipped, 0 unexpected |
| Official private Studio Mobile Safari Docker lane | BLOCKED — 5 unexpected tests |
| `node scripts/validate-license-inventory.mjs` | PASS — 70 lockfile entries |
| `npm run release:readiness` | NOT READY — repository, API owner, browser, legal, device, accessibility, visual, and release-authorization gates remain open |

The release-readiness artifact is
`artifacts/release-readiness/2026-11-10T03-14-19-067Z/summary.json`. Its
repository gate correctly reports branch `work` with no upstream instead of
pretending this workspace is an approved synchronized release branch. Some
subcommands in that aggregate run also hit `EACCES` while rebuilding a
Docker-owned ignored `dist` directory; the individual build, typecheck, test,
package, and browser commands above were rerun successfully outside that
permission collision. No release gate was bypassed.

## License and release decisions

[`docs/release/developer-preview-license-audit.md`](../release/developer-preview-license-audit.md)
records the current lockfile and package audit. The validated inventory has 70
entries: 14 root development entries, 54 private Next.js example entries, and
2 local workspace entries. It includes the two previously missing accessibility
packages (`@axe-core/playwright@4.10.2` and `axe-core@4.10.3`, both MPL-2.0).
The root and React archives ship zero dependency entries, but the repository
still has no effective `LICENSE`, `NOTICE`, `COPYING`, or `PATENTS` file and
the proposed source-available terms have no SPDX identity or legal approval.
No license was activated.

The package rehearsal is **TECHNICALLY READY** for code, boundary, artifact,
and local consumer review. It is **CONDITIONALLY READY** as a Developer Preview
candidate, subject to owner approval of the version/channel and the public
contract. It is **BLOCKED** for publication by the official private Studio
Mobile Safari failures, effective license and third-party notices, release
branch synchronization, physical-device evidence, formal accessibility, and
approved visual baselines. `Chart.setDrawingZIndex` adoption, effective
licensing, and any publication/tag/release decision are **OWNER APPROVAL
REQUIRED**.
