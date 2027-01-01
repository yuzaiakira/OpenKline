# Task 16 visual system

## Independent design decisions

OpenKline uses a compact market workspace built around a neutral chart canvas,
clear price movement colors, compact tabular data, and restrained blue actions.
The system is implemented with OpenKline tokens, framework-neutral DOM helpers,
host CSS, and first-party icons. It adds no UI, font, or icon runtime dependency.

The chart remains the primary surface. Toolbars carry the most used actions,
while settings and object management stay in side panels or contextual dialogs.
Small screens keep the chart visible and move secondary controls into compact,
touch-sized controls and overlays. Host direction follows the selected locale;
chart direction remains independently configured so RTL interface text does not
reverse chronological data.

## Token contract

`src/design-system/tokens.ts` is the only source for shared theme values. It
defines interface and chart colors, typography, spacing, border widths, shadows,
radii, z-index layers, motion timing, and common component dimensions. The
Workbench, Studio, Terminal, and shared UI helpers consume the same generated
CSS variables. Chart presentation maps those tokens through the existing
`ChartTheme` contract.

| Token | Dark | Light |
| --- | --- | --- |
| Canvas | `#131722` | `#FFFFFF` |
| Surface | `#1E222D` | `#F0F3FA` |
| Raised surface | `#2A2E39` | `#F8F9FD` |
| Grid and border | `#363A45` | `#E0E3EB` |
| Primary text | `#D1D4DC` | `#131722` |
| Secondary text | `#9DA2AC` | `#686C76` |
| Bullish | `#089981` | `#089981` |
| Bearish | `#F23645` | `#F23645` |
| Accent | `#2962FF` | `#2962FF` |

Secondary text is slightly stronger than the initial neutral gray to keep small
labels readable on both the canvas and adjacent surfaces. The selected neutral
text values exceed 4.5:1 against their primary and raised surfaces; primary
text exceeds 7:1. Numeric chart readouts use tabular figures and the shared
monospace stack where alignment matters.

## Rendering and host boundaries

The existing Canvas2D default, WebGL2 fallback, public chart APIs, chart
calculations, and data ordering are unchanged. Interface overlays use
`pointer-events: none` unless the element provides a direct interaction. RTL
uses logical borders and insets for UI placement, while chart hosts explicitly
retain their own coordinate direction. Motion is limited to interface state
changes and is disabled by reduced-motion preferences.

## Acceptance evidence

Task 16 browser captures and verification results are recorded with the source
changes that produce them. Generated browser traces and screenshot artifacts
remain outside Git commits. The supported browser and viewport matrix is kept
in the existing Playwright configuration and visual review coverage.
