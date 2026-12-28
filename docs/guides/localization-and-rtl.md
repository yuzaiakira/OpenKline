# Localization and RTL in the reference applications

Core chart calculations remain locale-independent. Studio and Terminal use a
small first-party application dictionary in
`examples/nextjs-app-router/app/application-locale.ts`; English is the default
and Persian (`fa-IR`) is the working RTL example. No localization package is
required. The Persian dictionary covers shell navigation, workspace actions,
indicator search and placement, common parameter names, visibility, and
settings labels; indicator identifiers and technical output names remain
English to keep scripts and financial terminology unambiguous.

The application root receives `lang` and `dir`. CSS mirrors the application
shell with logical flow and focused RTL rules for sidebars, the drawing rail,
popovers, and mobile drawers. Workbench exposes separate Interface direction
and Chart time direction settings. Chart surfaces retain their own direction
and chronological data ordering. Do not infer a chart's market-data order from
the shell's text direction.

Price, percent, timestamp, symbol, and technical indicator strings should use
isolated LTR runs where they contain mixed scripts. The current app keeps
numeric output in stable English digits, including signs and percentages, and
uses locale-aware chart labels through the existing chart `locale` option.

A host that embeds Widget or Chart should configure interface direction and
chart direction independently. Widget's existing direction option controls its
chart surface; application copy and shell direction remain host-owned.

Automated browser coverage checks the Persian Studio and Terminal shells, an
LTR chart surface, and the Workbench's independent direction settings.
It does not establish complete localization or screen-reader conformance.
Review long translated labels, keyboard focus, zoom, and a physical RTL device
before relying on a broader locale set.
