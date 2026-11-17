# Phase 16.5.19 CI and browser-portability evidence

**Source under review:** `3c8d904f1014486e22999400243beb8368df6a98`  
**Starting revision:** `7624d4f28f1d360e997eee3e5daa04f3ceca41af`  
**Browser image:** `mcr.microsoft.com/playwright:v1.64.1-jammy`

## Defect and scope

The previous revision hard-coded `/usr/bin/chromium` in the three primary
Playwright configurations (`playwright.config.ts`, `playwright.react.config.ts`,
and `playwright.react.production.config.ts`) and in the standalone benchmark /
stress launchers. That path is a valid local diagnostic target but is not
present in the official Playwright image. The explicit path in
`scripts/browser-local-diagnostic.mjs` is intentionally retained and is not a
CI browser-selection path.

All other hard-coded Chromium launch dependencies were removed from the
benchmark and stress scripts. `scripts/playwright-browser-selection.mjs` now
uses this ordered policy:

1. a non-empty `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` override, failing clearly
   when the requested file is absent;
2. `/usr/bin/chromium` only when it exists on the local host; or
3. no `executablePath` in Playwright configs, allowing the requested managed
   browser to be selected by `browserName` (benchmark scripts pass the managed
   `chromium.executablePath()` when a direct launch API requires it).

The config metadata records `explicit-local-override`, `system-installed`, or
`playwright-managed` provenance. No browser implementation is substituted.

## Focused verification

`npm run test:browser-selection` passes **3/3** cases: existing override,
missing system path with managed fallback, and a clear missing-override error.
`npx playwright test --config playwright.config.ts --project=chromium --list`
and the React equivalent both load their full inventories.

Fresh pinned-image results at the source revision:

| Lane | Result | Provenance |
| --- | --- | --- |
| `npm run test:browser` | **56 passed, 4 conditional skips** | Playwright-managed Chromium 156.0.8078.80; no `/usr/bin/chromium` override |
| `npm run test:react:browser` | **78 passed** | Playwright-managed Chromium 156.0.8078.80 |
| `npm run test:browser:compat` | **200 passed, 40 conditional skips** | Firefox, WebKit, Mobile Chrome, Mobile Safari in the pinned image |
| Initial compat attempt | 199 passed, 40 skips, 1 Firefox timing failure | The failed zoom assertion passed in a targeted 3/3 repeat and on the clean full rerun |
| React/Studio compat attempts | 378 passed, 1 skip, 1 WebKit timing failure per full attempt | The failed scenarios passed in targeted 3/3 repeats; see the phase report. No deterministic source defect was reproduced. |

The clean Chromium lanes are the engineering portability gate. The React/Studio
compatibility observations remain recorded as environment-sensitive timing
evidence, not silently converted to PASS.

## Workflow review

`.github/workflows/webkit-compat.yml` uses the same pinned image and explicitly
sets `PLAYWRIGHT_BROWSERS_PATH=/ms-playwright`. It has `workflow_dispatch` and
pull-request triggers, but its historical push/PR path filters do not include
`playwright.react.config.ts`, `playwright.react.compat.config.ts`, or the new
selection utility. An owner should dispatch the workflow (or update path
filters in a separate CI change) when those files change. No GitHub account,
runner, or workflow run was altered here, and no local checkout can establish
an account-level failure.

## Remaining boundary

The local system diagnostic remains a separate non-portable diagnostic. A
passing managed-browser run does not establish physical-device Safari/Chrome
support, assistive-technology acceptance, or visual-baseline approval.
