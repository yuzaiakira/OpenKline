import assert from "node:assert/strict";
import test from "node:test";
import {
  createDefaultTerminalPreferences,
  migrateLegacyTerminalWorkspace,
  parseTerminalPreferences,
  parseTerminalPreferencesText,
  serializeTerminalPreferences,
  TerminalPreferencesValidationError,
} from "../examples/nextjs-app-router/app/terminal/terminal-preferences.js";

const legacy = { version: 2, layout: "1", activePanelId: "chart-1", theme: "dark", sidebarOpen: true, sidebarTab: "watchlist", dockOpen: false, dockTab: "analytics", symbol: "BTC-USD", timeframe: "1h", chartType: "candles", volumeVisible: true, enabledIndicators: ["SMA"], watchlist: ["BTC-USD"], panels: [{ id: "chart-1", symbol: "BTC-USD", timeframe: "1h" }] };

test("terminal preferences round-trip and preserve opaque chart state", () => {
  const document = createDefaultTerminalPreferences(legacy, 100);
  const parsed = parseTerminalPreferencesText(serializeTerminalPreferences(document));
  assert.equal(parsed.activeWorkspaceId, "workspace-default");
  assert.deepEqual(parsed.workspaces[0]?.state, legacy);
});

test("legacy workspace migration creates one safe default workspace", () => {
  const migrated = migrateLegacyTerminalWorkspace(legacy, 200);
  assert.equal(migrated.workspaces.length, 1);
  assert.equal(migrated.workspaces[0]?.isDefault, true);
  assert.deepEqual(migrated.workspaces[0]?.state, legacy);
});

test("invalid preference documents fail closed", () => {
  assert.throws(() => parseTerminalPreferences({ version: 99 }), TerminalPreferencesValidationError);
  const document = createDefaultTerminalPreferences(legacy);
  assert.throws(() => parseTerminalPreferences({ ...document, workspaces: [] }), /At least one/);
  assert.throws(() => parseTerminalPreferencesText("{"), TerminalPreferencesValidationError);
});
