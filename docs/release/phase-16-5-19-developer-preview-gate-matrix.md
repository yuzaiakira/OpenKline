# Phase 16.5.19 Developer Preview gate matrix

This matrix reconciles technical evidence with policy and external evidence.
It does not grant an exception or authorize publication.

| Gate | Classification | Current evidence / action |
| --- | --- | --- |
| Reproducible repository-side engineering defects | VERIFIED_COMPLETE | No unresolved defect was reproduced in the Chromium portability scope; no speculative UI change was made |
| Private Next.js dependency advisory | VERIFIED_COMPLETE | Next 16.4.6 is locked and `npm audit --include=dev` reports 0 vulnerabilities; the example production build passes |
| Chromium selection portability | VERIFIED_COMPLETE | Utility, 3 focused tests, pinned managed Chromium 56/4 and React 78 pass; explicit diagnostic remains separate |
| Build and TypeScript | VERIFIED_COMPLETE | `npm run typecheck` passed; build is exercised by all package/browser lanes |
| Node regression | VERIFIED_COMPLETE | `npm test`: 462 passed, 0 failed/skipped |
| Standalone Firefox/WebKit/Mobile Chrome/Mobile Safari | VERIFIED_COMPLETE with recorded flake | Clean pinned rerun 200 passed/40 conditional skips; first Firefox timing failure reproduced as 3/3 pass |
| React/Studio cross-browser | ENVIRONMENT_BLOCKED / EXTERNAL_TEST_REQUIRED | Two full 380-test runs each had one variable WebKit timeout/assertion; targeted failing cases passed 3/3. Keep external/CI confirmation open |
| Installed consumers | VERIFIED_COMPLETE (online) | Pinned managed Chromium consumer smoke passed Vanilla ESM, TypeScript, React SSR, Next App Router, and browser chart; offline preview candidate install is cache-blocked |
| Public API compatibility | OWNER_APPROVAL_REQUIRED | Baseline unchanged; additive `Chart.setDrawingZIndex` hash change remains strict-gate failure |
| Physical iPhone/iPad/Android | EXTERNAL_TEST_REQUIRED | Executable kit prepared; all physical rows are NOT TESTED |
| Assistive technology / manual WCAG | EXTERNAL_TEST_REQUIRED | NVDA, VoiceOver, TalkBack, keyboard, touch-target, reflow, contrast and reduced-motion kit prepared; no formal claim |
| Visual baselines | OWNER_APPROVAL_REQUIRED | Deterministic candidate generation exists; no baseline was approved; preserve library-preview exclusion policy |
| License/NOTICE/attribution | LEGAL_REVIEW_REQUIRED | 70-entry audit valid; no effective license or notices activated |
| Branch/upstream synchronization | OWNER_APPROVAL_REQUIRED | Work remains on task branch; no merge/push/upstream authorization assumed |
| GitHub WebKit workflow evidence | OWNER_APPROVAL_REQUIRED | Pinned workflow inspected; dispatch/path-filter action belongs to repository owner |
| Release/channel/version authorization | OWNER_APPROVAL_REQUIRED | No package publish, tag, release, or channel decision made |
| Stable 1.0 | RELEASE BLOCKED | Requires every external, legal, API, visual, physical, and owner gate above |

## Proposed smallest honest preview

Owner may consider a disclosed Core plus React Developer Preview only after
accepting the API/license decisions and explicitly documenting unsupported
physical devices, manual AT, and visual baseline status. This proposal is not
approved here. Stable 1.0 and any broad browser-support claim remain blocked.
