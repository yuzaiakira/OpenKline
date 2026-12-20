# 03 — OpenKline engineering requirements

This document records requirements derived from OpenKline's own source tree,
baseline browser evidence, package boundaries, and release policy. It describes
the audit baseline at commit `e182daac3a48fbb4e3f2e35c4340fee12e057b9c`.
Subsequent implementation status is recorded in the backlog and task reports.

## Architecture and implementation

| Area | OpenKline baseline evidence | Engineering requirement |
| --- | --- | --- |
| Core and application boundaries | Core APIs, React bindings, Widget, Studio, and Terminal have different support levels and runtime needs. | Keep calculations and stable chart contracts independent from application shells. Give each package an explicit support status and consumer test. |
| Renderer contract | `Chart` constructed a concrete Canvas2D renderer from the chart facade. | Define an internal renderer seam with shared coordinates, explicit scene inputs, capability checks, lifecycle handling, and visual/correctness tests. Keep Canvas2D as the default until another path passes the same behavioral contract. |
| Scene and invalidation | Chart state, frame scheduling, and canvas painting were closely connected. | Keep scene preparation, coordinate conversion, scheduling, and painting independently understandable. Add narrower invalidation only when a measured update needs it. |
| Data and calculations | Source stores own validated values, while rendering converts them for display. | Preserve source values and historical-correction semantics across rendering and performance work. Compare incremental outputs to full calculations. |
| Extensions | Trusted in-process extensions can provide indicators, drawings, overlays, events, and commands. They are not sandboxed. | Keep capability and trust boundaries explicit. Do not present an in-process extension contract as isolation for untrusted code. |
| Scripting | KlineScript has parsing, validation, budgets, and worker support, with synchronous core execution available. | State the execution boundary at every entry point. Use a host-controlled worker or process with cancellation and resource limits for untrusted programs. |

## Design and product experience

| Area | OpenKline baseline evidence | Engineering requirement |
| --- | --- | --- |
| Shared design tokens | Chart options and application CSS had grown separately across examples and internal applications. | Define semantic light and dark tokens for surfaces, text, borders, focus, spacing, typography, density, and motion. Keep chart data colors and application chrome tokens related but separately configurable. |
| Reusable controls | Similar menus, dialogs, toolbars, drawers, and form controls appeared in multiple surfaces. | Build a small first-party component layer with documented states, keyboard behavior, and clear theme inputs. Prefer shared primitives over forcing every application into one shell. |
| Chart identity | Existing examples needed a visual system and hierarchy owned by OpenKline. | Establish original layout, typography, spacing, color, icon, and interaction choices. Avoid distinctive third-party branding, artwork, iconography, and interface arrangements. |
| Mobile behavior | Responsive layouts and touch input existed, while the recorded mobile browser run still had failures. | Design mobile workflows as intentional layouts with visible chart access, usable touch targets, and direct browser coverage; do not infer device support from desktop emulation alone. |
| Accessibility and localization | Labels, RTL support, and automated checks existed, but formal conformance and assistive-technology review remained incomplete. | Include keyboard, focus, contrast, reduced-motion, localization, and RTL behavior in component requirements and record the coverage that was actually run. |

## Quality and release

- Keep benchmark scenarios deterministic and report the host, browser, renderer,
  dataset, measurement boundary, and p50/p95. A local run is not a general
  performance guarantee.
- Preserve API snapshots and add installed-consumer checks for supported entry
  points. Keep private application modules outside stable package exports.
- Track fonts, icons, source code, documentation, examples, datasets, and
  generated outputs with their source and permission status before redistribution.
- Treat the missing owner-approved root license and notice policy as a release
  blocker. Passing package checks does not grant distribution rights.

## Task 07–08 acceptance direction

1. A typed theme contract supplies light and dark semantic tokens to the chart
   and reusable application controls without adding runtime dependencies.
2. The public chart configuration and package exports remain compatible unless
   an owner-reviewed API change is required.
3. The redesigned chart example uses original OpenKline identity and responsive
   interaction patterns; it does not depend on third-party assets or branding.
4. Representative desktop and narrow viewport states cover menus, panels,
   selected tools, chart overlays, focus, and theme switching.
5. Distribution and licensing claims remain unchanged until the owner adopts
   project terms and completes the existing legal review.
