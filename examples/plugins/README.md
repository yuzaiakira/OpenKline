# Plugin references and playground

These are first-party examples for the existing `OpenKlinePlugin` capability
API. They are trusted, bundled JavaScript and are not loaded from a registry or
workspace document.

## Run the internal playground

From the repository root:

```sh
npm run build
node scripts/serve-example.mjs
```

Open `http://127.0.0.1:4173/examples/plugins/plugin-playground.html`. The page
uses the shared OpenKline design tokens and components, deterministic candles,
two separate Chart instances, and separate per-chart plugin registries.

The manager demonstrates plugin status, command metadata, an intentionally
failing activation, dependency-blocked removal, a custom indicator, a drawing
tool, a controlled overlay, persistent JSON state, and copying that state from
a serialized chart workspace to another chart where the plugin is installed.
Install and remove actions run against each chart independently.

## Example factories

`reference-plugins.js` exports factories for:

- `createCloseOffsetIndicatorPlugin`: validates a finite `offset` parameter,
  returns null for arithmetic overflow, and unregisters its active indicator
  instances when removed.
- `createMarkerDrawingPlugin`: registers a one-anchor annotation tool.
- `createGuideOverlayPlugin`: uses the pane-local coordinate and line-command
  model.
- `createPersistentCommandPlugin`: stores JSON settings and registers a
  keyboard shortcut.
- `createPaletteDependencyPlugin` and `createDependentCommandPlugin`: show an
  explicit required version range and reverse dependency removal behavior.
- `createFailingExamplePlugin`: deliberately fails after registering an
  overlay so activation rollback can be inspected.

Every factory returns a fresh plugin definition. Install it once per Chart;
the two examples do not share mutable state. A host should retain and display
installation errors, keep data and credentials in host-owned adapters, and
dispose its chart or plugin handles during teardown.

## Workspace behavior

Chart workspace documents contain plugin ID, exact plugin version, and a
validated JSON state snapshot. They do not contain executable code or package
locations. The host must install a compatible plugin before restoring its
state. The fixture's copy action follows that rule and calls the existing
`restorePluginState` method after checking the destination chart registration.

For API contracts and lifecycle details, see `docs/api/plugin-sdk.md`,
`docs/architecture/plugin-system.md`, and `docs/guides/plugin-lifecycle.md`.
