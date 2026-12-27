# Plugin SDK API

Import `OpenKlinePlugin`, `PluginContext`, and `PluginHandle` from `openkline`.

```ts
import type { IndicatorDefinition, OpenKlinePlugin } from "openkline";

const plugin: OpenKlinePlugin = {
  metadata: {
    id: "example.double-close",
    name: "Double Close",
    version: "1.0.0",
    apiVersion: 1,
    hostVersionRange: "^0.1.0",
  },
  setup(context) {
    context.state.set("enabled", true);
    const removeIndicator = context.indicators.register(doubleClose as IndicatorDefinition);
    const removeEvent = context.events.on("dataUpdated", (event) => {
      context.state.set("lastUpdate", event.time);
    });
    context.commands.register({
      id: "example.double-close.reset",
      title: "Reset plugin state",
      shortcut: "Ctrl+Shift+D",
      execute: () => context.state.clear(),
    });
    return () => {
      removeEvent.dispose();
      removeIndicator.dispose();
    };
  },
};

const handle = chart.installPlugin(plugin);
handle.dispose(); // idempotent
```

`metadata.id` and command IDs use lowercase dotted/hyphenated identifiers.
Version ranges support `*`, exact versions, `^`, `~`, and one comparison
operator (`>`, `>=`, `<`, `<=`). This is a deliberately small range grammar,
not full npm semver range support. Caret ranges follow zero-major boundaries.
Prerelease versions match only a range that names a prerelease on the same
`major.minor.patch`; `*` excludes prereleases. Required dependencies must
already be installed; uninstalling a dependency with active required
dependents is rejected and may be retried after those dependents are removed.

The typed event surface includes chart lifecycle, data updates, viewport,
indicator, drawing selection, tool activation, theme, crosshair, and datafeed
errors. All registrations are chart-scoped and cleaned up with the plugin.
State values are finite JSON values only. `context.overlays` accepts only the
controlled line/rectangle/text command model; arbitrary Canvas2D access is not
part of the public API.

Each plugin install is a separate generation. A handle from a removed install
cannot uninstall a later one with the same ID. Plugin state uses bounded,
finite JSON and defensive snapshots; workspace restoration validates before
replacing the current state. The host disposes its registered callbacks and
resources, but arbitrary asynchronous work started by trusted plugin code
requires cooperative cancellation in the plugin's cleanup function. The API
does not sandbox in-process JavaScript.
