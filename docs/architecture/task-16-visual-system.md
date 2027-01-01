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
| Strong control border | `#787B86` | `#858892` |
| Bullish | `#089981` | `#089981` |
| Bearish | `#F23645` | `#F23645` |
| Accent | `#2962FF` | `#2962FF` |

Secondary text is slightly stronger than the initial neutral gray to keep small
labels readable on both the canvas and adjacent surfaces. The selected neutral
text values exceed 4.5:1 against their primary and raised surfaces; primary
text exceeds 7:1. Strong control borders exceed 3:1 against canvas and surface
colors. Numeric chart readouts use tabular figures and the shared monospace
stack where alignment matters.

## Rendering and host boundaries

The existing Canvas2D default, WebGL2 fallback, public chart APIs, chart
calculations, and data ordering are unchanged. Interface overlays use
`pointer-events: none` unless the element provides a direct interaction. RTL
uses logical borders and insets for UI placement, while chart hosts explicitly
retain their own coordinate direction. Motion is limited to interface state
changes and is disabled by reduced-motion preferences.

## Host behavior

The framework-free Workbench and the React hosts consume the same generated
tokens. React synthetic chart overlays resolve their colors through the same
token module as the Canvas chart, including volume and default series colors.
Studio applies its selected theme to the complete host surface. Terminal keeps
its desktop resizable sidebar and changes to a dismissible bottom sheet on
small screens; its panel tabs support arrows, Home/End, and horizontal touch
swipes. Persian UI formatting localizes prices and quantities while isolating
symbols and financial identifiers as left-to-right text. Chart coordinates
and chronological data remain left-to-right, and Terminal labels its UTC chart
time zone explicitly.

## Acceptance evidence

Verification performed for the current host update:

- `npm test` passed 587/587, including the shared token contrast assertion.
- The Next.js production build completed successfully.
- The React Chromium suite passed 107/107 with one retry enabled. It covers
  Studio and Terminal desktop, light and dark themes, mobile layout, dense and
  multi-pane charts, drawing controls, accessibility, RTL, reduced motion, and
  the Terminal mobile sheet.
- Fifteen focused compatibility cases passed across Chromium, Firefox, and
  mobile Chromium. WebKit and mobile Safari could not launch because this
  environment lacks ICU74 and libflite1.
- Terminal mobile captures verify touch-sized controls and a DPR 2 chart
  canvas. Screenshot and trace output remains outside tracked Git files.

Earlier Workbench visual captures and the supported viewport matrix remain in
the existing Playwright coverage. The complete visual review matrix is kept
outside Git artifacts so implementation commits stay focused.
