# Phase 16.5.19 assistive-technology acceptance kit

Automated axe and browser accessibility checks are useful regression evidence,
but they are not a WCAG 2.2 AA conformance claim. The external sessions below
are **NOT TESTED** in this environment and require a reviewer with the named
assistive technology.

## Session record

Record AT and version, OS/browser, source commit, test ID, steps, expected and
actual speech/focus behavior, result (`PASS`, `FAIL`, `BLOCKED`, or `NOT
TESTED`), evidence reference, reviewer, and date. Capture only approved
screenshots or recordings; do not include user data or credentials.

## Manual protocol

| ID | Environment and protocol | Expected result | Status |
| --- | --- | --- | --- |
| AT-01 | NVDA + supported Windows browser: load Core/React host, traverse landmarks and controls with Tab/Shift+Tab, operate chart summary and dialogs | Names, roles, state, errors, and live Worker status are announced in order; focus never disappears | NOT TESTED |
| AT-02 | VoiceOver + macOS Safari: rotor through headings/controls, open/close dialogs, inspect the chart alternative | Canvas has a useful summary; dialog focus is contained and restored; no unlabeled actionable control | NOT TESTED |
| AT-03 | VoiceOver + physical iOS Safari: repeat chart creation, pan/pinch, drawing, resize, workspace and replay rows | Touch gestures work without accidental page scroll; status and errors are discoverable | NOT TESTED |
| AT-04 | TalkBack + physical Android Chrome: repeat the same Core/React workflows in portrait and landscape | Explore-by-touch reaches controls and chart alternative; focus and announcements remain stable after rotation | NOT TESTED |
| AT-05 | Keyboard-only desktop: Tab, Shift+Tab, Enter, Space, Escape, arrow keys where documented | Visible focus, logical order, dialog trap/restoration, and no keyboard-only dead end | NOT TESTED |
| AT-06 | Dialog and error review: invalid rename/import, cancellation, Worker failure/cancel | Dialog has a name and description, invalid state is announced, and focus returns to the trigger | NOT TESTED |
| AT-07 | Chart alternative review: compare the accessible summary with the visible symbol, range, latest value, series, and pane state | Summary is understandable without interpreting pixels; host can provide a richer data table when required | NOT TESTED |
| AT-08 | 200% text scaling/reflow, narrow viewport, contrast and touch-target review | No clipped critical control, focus obstruction, or target below the adopted policy | NOT TESTED |
| AT-09 | `prefers-reduced-motion: reduce`: open Studio/host, stream updates, replay, and Worker progress | Decorative motion is removed while necessary status/progress remains available | NOT TESTED |

## Current engineering evidence

The pinned Playwright React/Studio Chromium lane passed 78/78, including axe,
focus, names, contrast, reduced-motion, reflow, and Worker-status regressions.
The full React compatibility runs exposed variable WebKit timing failures;
targeted repeats passed, so no deterministic accessibility defect was
identified and no speculative UI rewrite was made. These facts do not close
AT-01–AT-09 or authorize a formal WCAG claim.
