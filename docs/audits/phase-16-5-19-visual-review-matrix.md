# Phase 16.5.19 visual review matrix

The existing harness is `tests/react-browser/visual-regression-review.spec.ts`.
It waits for the deterministic chart state and writes candidate PNGs plus
`image-difference.json`; it never approves or updates a baseline.

## Determinism contract

| Input | Controlled value |
| --- | --- |
| Desktop viewport | 1280×900 |
| Narrow viewport | 390×844 |
| Device scale factor | 1 |
| Locale / time zone | `en-US` / `UTC` |
| Reduced motion | `reduce` |
| Screenshot animation policy | Playwright animations disabled; condition-based chart/theme waits |
| Fixture | Private deterministic Studio demo; fixed quote clock |
| Required review metadata | Engine/version, OS/image, fonts, viewport, scale, locale, fixture commit |

## Approval matrix

| Candidate | Surface | State | Owner action |
| --- | --- | --- | --- |
| dark 1280×900 | Private Studio | Existing candidate generation; baseline unapproved | Review representative PNG and approve/store baseline if Studio is in scope |
| light 1280×900 | Private Studio | Existing candidate generation; baseline unapproved | Same; do not alter financial rendering to fit a screenshot |
| narrow 390×844 | Private Studio | Existing candidate generation; baseline unapproved | Review reflow and chart geometry on the chosen engine |
| Core/React library preview | Public package | No owner-approved screenshot set in this phase | Decide whether a host-owned visual set is required; preserve `STUDIO_VISUAL_NOT_REQUIRED_FOR_LIBRARY_PREVIEW` |
| Stable 1.0 | Public package and any committed UI | Required | Approve baselines with cross-engine policy, or record an explicit exception |

No baseline is marked approved here. Generated artifacts are review evidence,
not committed golden files. Visual approval remains `OWNER_APPROVAL_REQUIRED`;
Stable 1.0 additionally requires the adopted physical-browser and accessibility
criteria.
