# Plugin Lifecycle

```text
validate -> dependency check -> setup -> active
              |                    |
              +-- failure ---------+--> reverse-order rollback
active -> uninstall -> cleanup/resources -> inactive
chart.destroy -> all active plugins disposed
```

`PluginHandle.dispose()` is idempotent. A removal blocked by a required active
dependent leaves the handle usable; remove the dependent and retry. Each
installation has a generation, so a handle retained from an older install
cannot remove a later plugin that reuses the same ID.

An activation error disposes all registrations made before the failure and
leaves no partial plugin. Cleanup runs in reverse registration order. Cleanup
errors are surfaced after all registered resources have been attempted and
after the plugin has been removed. The same applies during chart destruction:
chart-owned listeners and renderer resources are still released before the
cleanup error is reported.

The host closes state and host-managed callbacks when the plugin is removed.
Already-started arbitrary JavaScript work is not forcibly cancelled. A plugin
that starts a request or task should retain its cancellation handle and return
cleanup that aborts it:

```ts
setup(context) {
  const controller = new AbortController();
  void loadPluginData({ signal: controller.signal }).catch((error: unknown) => {
    if (!controller.signal.aborted) reportPluginError(error);
  });
  context.events.on("dataUpdated", () => {
    if (!controller.signal.aborted) refreshPluginView();
  });
  return () => controller.abort();
}
```

This example shows cooperative cancellation. It does not sandbox plugin code.
Keep chart-specific state in `context.state`, which accepts bounded finite JSON
and is copied into the existing workspace plugin-state records. Restore only
after the host has installed the matching plugin ID and version.
