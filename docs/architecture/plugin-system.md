# Plugin System Architecture

OpenKline exposes two extension contracts. `OpenKlineExtension` is retained
for Phase 2 source compatibility. The Phase 3 `OpenKlinePlugin` contract is
the supported platform boundary for new work.

```text
OpenKlinePlugin
      |
      v
PluginRegistry -- metadata/dependency/API validation
      |
      +-- indicators -> IndicatorRegistry -> ChartModel series
      +-- drawings  -> DrawingEngine -> controlled geometry
      +-- overlays  -> validated line/rectangle/text commands
      +-- events    -> typed Chart events
      +-- commands  -> deterministic IDs/shortcuts
      +-- state     -> JSON-only per-plugin store
```

Each chart owns one registry. Installing a plugin validates its identifier,
version, API version, host range, and required dependencies before calling
`setup`. The registry's configured host version is used for host-range checks.
The supported version-range subset is `*`, exact versions, `^`, `~`, and one
comparison operator (`>`, `>=`, `<`, `<=`). It is not a full package-manager
range grammar. Caret ranges follow zero-major boundaries (`^0.2.0` stays below
`0.3.0`, while `^0.0.2` stays below `0.0.3`). A prerelease matches only when
the range names a prerelease on that same core version; `*` excludes
prerelease hosts.

Every registration returns a tracked disposable resource. Activation failure
disposes all resources in reverse order and does not leave the plugin
installed. Each install receives a monotonically increasing generation.
Handles, command entries, state, and host-managed event callbacks belong to
that generation; a stale handle cannot remove a later installation with the
same ID. A dependency-blocked handle remains retryable. Registry disposal
walks reverse installation order so dependents are removed before their
dependencies. Cleanup errors are reported after all owned registrations have
been attempted.

Removal closes the plugin scope before resource cleanup. Retained plugin state
reads return an empty snapshot and writes fail after removal. Returned metadata
and state snapshots are defensive copies. Workspace state is validated as
bounded finite JSON before any replacement is applied. Imported workspace
strings are never evaluated and package locations are never loaded.

Chart adapters also remove active instances created from a plugin-owned custom
indicator and drawings that use a plugin-owned drawing type when the plugin is
removed. Commands, shortcuts, event subscriptions, overlays, and definitions
are disposed with the same installation scope. Chart destruction continues
through renderer and listener cleanup if a plugin cleanup callback throws,
then reports the collected cleanup error.

Plugins receive typed capabilities, not the raw chart, DOM, or Canvas2D
context. Overlay rendering is limited to validated line, rectangle, and text
commands and is clipped to the chart plot. Rendering failures are isolated to
the faulty overlay. Plugins are still in-process JavaScript and therefore are
trusted application code; this SDK is not a security sandbox or a remote-code
loader. Applications must review and bundle plugin code explicitly.

The host can gate its own callbacks and dispose registered resources, but it
cannot forcibly cancel arbitrary work started by trusted plugin JavaScript.
Plugins should own an `AbortController` or other task handle and return cleanup
that aborts or releases that work. A promise already running outside the host
contract remains the plugin author's responsibility.

The registry does not fetch packages, evaluate strings, or define a marketplace
policy. Applications own distribution, signature verification, permissions,
and user consent. A future sandbox can be added behind the same versioned
capability boundary.
