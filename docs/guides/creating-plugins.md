# Creating Plugins

1. Define a stable lowercase plugin ID and a `major.minor.patch` version.
2. Declare `apiVersion: 1` and any required host/dependency ranges.
3. Register indicators, drawing tools, overlays, events, and commands inside
   `setup`.
4. Return cleanup for resources created outside the registry, although every
   SDK registration is also disposed automatically.
5. Keep state JSON-compatible and deterministic so workspaces can be restored.
6. Test activation rollback, duplicate IDs, missing dependencies, rendering,
   command conflicts, disposal, and workspace state restoration.
7. Give every asynchronous task a plugin-owned cancellation handle and return
   cleanup that cancels it. The host can close its own callback registrations,
   but trusted in-process JavaScript is not forcibly sandboxed or stopped.

Plugins are trusted modules bundled by the host application. Do not load
unreviewed remote code, use `eval`, or assume the SDK provides isolation.
Custom visuals must use controlled overlay commands; custom analysis tools must
use the indicator/drawing contracts.

Runnable first-party reference factories and a two-chart install/remove manager
are in `examples/plugins/`. The internal fixture demonstrates a custom
indicator, custom drawing tool, overlay, command shortcut, persistent state,
explicit dependency, independent chart registries, activation rollback, and
workspace state restoration. Start it with the steps in
`examples/plugins/README.md`.
