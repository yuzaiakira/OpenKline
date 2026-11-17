# Phase 16.5.19 physical-device acceptance kit

This is an executable record sheet, not a simulated result. All rows are
**NOT TESTED** until a reviewer runs them on authorized physical devices.
Playwright emulation and the pinned WebKit/Mobile Chrome projects do not close
this gate.

## Device record (one copy per device)

| Field | Value |
| --- | --- |
| Device model / identifier |  |
| OS version |  |
| Browser and version | Safari / Chrome  |
| Orientation | Portrait / landscape  |
| Source commit |  |
| Host application / package version |  |
| Network and data mode | Fixture / approved provider; no credentials in evidence  |
| Reviewer and date |  |
| Evidence references | Screenshot/video/console log  |

For each test, record the test ID, exact steps, expected result, actual result,
`PASS`, `FAIL`, `BLOCKED`, or `NOT TESTED`, and a screenshot or recording
reference. Do not record an emulated run as a physical result.

## Core/React preview matrix

Run the same matrix in portrait and landscape on a physical iPhone Safari and
physical Android Chrome. Run the iPad Safari rows when an iPad is available.
Use the installed Core/React package and a host-owned deterministic fixture;
the private Studio application is a separate optional section below.

| ID | Workflow and expected evidence | iPhone Safari | iPad Safari | Android Chrome |
| --- | --- | --- | --- | --- |
| PD-01 | Create a chart from the host container; one canvas, non-empty data and accessible summary | NOT TESTED | NOT TESTED | NOT TESTED |
| PD-02 | Touch pan and pinch zoom change the visible range without jumps or scroll theft | NOT TESTED | NOT TESTED | NOT TESTED |
| PD-03 | Create, select, move, and delete a drawing; anchors remain on the intended candle | NOT TESTED | NOT TESTED | NOT TESTED |
| PD-04 | Canvas/client-coordinate mapping remains accurate after rotation, browser chrome changes, and resize | NOT TESTED | NOT TESTED | NOT TESTED |
| PD-05 | Add and render a built-in indicator and volume/histogram series | NOT TESTED | NOT TESTED | NOT TESTED |
| PD-06 | Synchronize two supported charts; crosshair and visible time stay UTC-consistent | NOT TESTED | NOT TESTED | NOT TESTED |
| PD-07 | Export, clear, import, and restore a workspace; no derived candle data is invented | NOT TESTED | NOT TESTED | NOT TESTED |
| PD-08 | Enter and exit replay; cursor, datafeed subscription, and drawings restore correctly | NOT TESTED | NOT TESTED | NOT TESTED |
| PD-09 | Keep the chart active for at least 30 minutes with repeated updates and gestures; no visible jank or runaway memory | NOT TESTED | NOT TESTED | NOT TESTED |
| PD-10 | Destroy and recreate the chart repeatedly; canvases, workers, listeners, and subscriptions are released | NOT TESTED | NOT TESTED | NOT TESTED |

The proposed Developer Preview may be limited to Core plus React when the owner
accepts the disclosed device scope. Stable 1.0 still requires evidence on the
required physical-browser policy.

## Private Studio (separate, non-blocking for library-only preview)

If Studio is reviewed, repeat PD-01–PD-10 through the Studio workflows for
Object Tree, dialogs, indicators, drawings, workspace library, replay, and
mobile panel selection. Record this as `STUDIO_EXTERNAL_ACCEPTANCE`; do not
turn Studio visual approval into a Core/React preview requirement while the
owner policy `STUDIO_VISUAL_NOT_REQUIRED_FOR_LIBRARY_PREVIEW` remains active.
