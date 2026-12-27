import assert from "node:assert/strict";
import test from "node:test";
import { OPENKLINE_HOST_VERSION, PluginRegistry, PluginValidationError, PluginCompatibilityError, type PluginHost, type OpenKlinePlugin } from "../src/index.js";

function hostWithLog(log: string[]): PluginHost {
  return {
    registerIndicator: () => () => log.push("indicator.dispose"),
    registerDrawingTool: () => () => log.push("drawing.dispose"),
    registerOverlay: () => () => log.push("overlay.dispose"),
    subscribe: () => () => log.push("event.dispose"),
  };
}

function plugin(overrides: Partial<OpenKlinePlugin> = {}): OpenKlinePlugin {
  return {
    metadata: {
      id: "example.core",
      name: "Example Core",
      version: "1.2.0",
      apiVersion: 1,
      description: "Plugin test fixture",
    },
    setup: () => undefined,
    ...overrides,
  };
}

test("PluginRegistry scopes resources, state, commands, and idempotent disposal", async () => {
  const log: string[] = [];
  const registry = new PluginRegistry(hostWithLog(log));
  const handle = registry.install(plugin({
    setup: (context) => {
      context.state.set("counter", { value: 2 });
      context.indicators.register({} as never);
      context.drawings.register({} as never);
      context.overlays.register({ id: "example.overlay", title: "Overlay", render: () => [] });
      context.events.on("crosshairMove", () => undefined);
      context.commands.register({ id: "example.refresh", title: "Refresh", execute: () => "ok" });
      return () => log.push("plugin.cleanup");
    },
  }));

  assert.equal(handle.metadata.id, "example.core");
  assert.deepEqual(handle.state.get("counter"), { value: 2 });
  assert.equal(await registry.executeCommand("example.refresh"), "ok");
  assert.deepEqual(registry.listCommands().map((command) => command.id), ["example.refresh"]);
  assert.equal(registry.get("example.core")?.active, true);
  handle.dispose();
  handle.dispose();
  assert.equal(registry.has("example.core"), false);
  assert.deepEqual(log, ["plugin.cleanup", "event.dispose", "overlay.dispose", "drawing.dispose", "indicator.dispose"]);
  assert.equal(handle.state.get("counter"), undefined);
  registry.dispose();
});

test("PluginRegistry rolls back resources when activation fails", () => {
  const log: string[] = [];
  const registry = new PluginRegistry(hostWithLog(log));
  assert.throws(() => registry.install(plugin({
    metadata: {
      id: "example.failing",
      name: "Failing Plugin",
      version: "1.0.0",
      apiVersion: 1,
    },
    setup: (context) => {
      context.overlays.register({ id: "example.failing-overlay", title: "Overlay", render: () => [] });
      throw new Error("setup failed");
    },
  })), /Plugin activation failed: example\.failing/);
  assert.equal(registry.has("example.failing"), false);
  assert.deepEqual(log, ["overlay.dispose"]);
});

test("PluginRegistry validates identifiers, dependencies, and compatibility", () => {
  const registry = new PluginRegistry(hostWithLog([]));
  assert.throws(() => registry.install(plugin({ metadata: { id: "Bad ID", name: "Bad", version: "1.0.0", apiVersion: 1 } })), PluginValidationError);
  assert.throws(() => registry.install(plugin({ metadata: { id: "example.dependent", name: "Dependent", version: "1.0.0", apiVersion: 1, dependencies: [{ id: "example.missing", version: "^1.0.0" }] } })), PluginCompatibilityError);
  assert.throws(() => registry.install(plugin({ metadata: { id: "example.incompatible", name: "Incompatible", version: "1.0.0", apiVersion: 1, hostVersionRange: "^2.0.0" } })), PluginCompatibilityError);
  registry.install(plugin());
  assert.throws(() => registry.install(plugin()), /Plugin already installed/);
  registry.dispose();
});

test("PluginRegistry restores only JSON plugin state", () => {
  const registry = new PluginRegistry(hostWithLog([]));
  const handle = registry.install(plugin({ metadata: { id: "example.state", name: "State", version: "1.0.0", apiVersion: 1 } }));
  assert.equal(registry.restoreState("example.state", { theme: "dark", values: [1, true] }), true);
  assert.deepEqual(handle.state.snapshot(), { theme: "dark", values: [1, true] });
  assert.throws(() => registry.restoreState("example.state", { bad: new Date() }), PluginValidationError);
  assert.equal(registry.restoreState("example.unknown", {}), false);
  handle.dispose();
  registry.dispose();
});

test("PluginRegistry normalizes shortcuts and rejects conflicts", () => {
  const registry = new PluginRegistry(hostWithLog([]));
  let executed = 0;
  registry.install(plugin({
    metadata: { id: "example.shortcuts", name: "Shortcuts", version: "1.0.0", apiVersion: 1 },
    setup: (context) => {
      context.commands.register({ id: "example.shortcuts.run", title: "Run", shortcut: "Ctrl+Shift+r", execute: () => { executed += 1; } });
    },
  }));
  assert.equal(registry.executeShortcut("Ctrl+Shift+R"), undefined);
  assert.equal(executed, 1);
  assert.throws(() => registry.install(plugin({
    metadata: { id: "example.other", name: "Other", version: "1.0.0", apiVersion: 1 },
    setup: (context) => {
      context.commands.register({ id: "example.other.run", title: "Run", shortcut: "Control+Shift+R", execute: () => undefined });
    },
  })), /shortcut already registered/);
  registry.dispose();
});

test("a dependency-blocked handle can retry disposal after its dependent is removed", () => {
  const registry = new PluginRegistry(hostWithLog([]));
  const dependency = registry.install(plugin({ metadata: { id: "example.base", name: "Base", version: "1.0.0", apiVersion: 1 } }));
  const dependent = registry.install(plugin({
    metadata: {
      id: "example.child",
      name: "Child",
      version: "1.0.0",
      apiVersion: 1,
      dependencies: [{ id: "example.base", version: "^1.0.0" }],
    },
  }));

  assert.throws(() => dependency.dispose(), /active plugins depend on it/);
  assert.equal(registry.has("example.base"), true);
  dependent.dispose();
  dependency.dispose();
  assert.equal(registry.has("example.base"), false);
  registry.dispose();
});

test("disposing a handle from an older generation cannot uninstall a replacement", () => {
  const registry = new PluginRegistry(hostWithLog([]));
  const oldHandle = registry.install(plugin({ metadata: { id: "example.replace", name: "Replace", version: "1.0.0", apiVersion: 1 } }));
  registry.uninstall("example.replace");
  const replacement = registry.install(plugin({ metadata: { id: "example.replace", name: "Replacement", version: "2.0.0", apiVersion: 1 } }));

  oldHandle.dispose();
  assert.equal(registry.get("example.replace")?.version, "2.0.0");
  replacement.dispose();
  registry.dispose();
});

test("plugin context capabilities are closed after removal", () => {
  const registry = new PluginRegistry(hostWithLog([]));
  let retainedContext: Parameters<OpenKlinePlugin["setup"]>[0] | undefined;
  const handle = registry.install(plugin({ setup: (context) => { retainedContext = context; } }));
  handle.dispose();

  assert.throws(() => retainedContext!.state.set("late", true), /disposed|inactive|closed/i);
  assert.throws(() => retainedContext!.indicators.register({} as never), /disposed|inactive|closed/i);
  assert.throws(() => retainedContext!.commands.register({ id: "example.late", title: "Late", execute: () => undefined }), /disposed|inactive|closed/i);
  registry.dispose();
});

test("workspace state restore validates the full snapshot before replacing state", () => {
  const registry = new PluginRegistry(hostWithLog([]));
  const handle = registry.install(plugin({ metadata: { id: "example.atomic", name: "Atomic", version: "1.0.0", apiVersion: 1 } }));
  handle.state.set("keep", "before");

  assert.throws(() => handle.state.restore({ first: "valid", second: Number.POSITIVE_INFINITY }), PluginValidationError);
  assert.deepEqual(handle.state.snapshot(), { keep: "before" });
  handle.dispose();
  registry.dispose();
});

test("custom host compatibility uses the registry's configured host version", () => {
  const registry = new PluginRegistry(hostWithLog([]), "2.1.0" as typeof OPENKLINE_HOST_VERSION);
  const handle = registry.install(plugin({ metadata: {
    id: "example.host-range",
    name: "Host Range",
    version: "1.0.0",
    apiVersion: 1,
    hostVersionRange: "^2.0.0",
  } }));
  assert.equal(registry.has("example.host-range"), true);
  handle.dispose();
  registry.dispose();
});

test("caret ranges follow zero-major compatibility boundaries", () => {
  const registry = new PluginRegistry(hostWithLog([]));
  const base = registry.install(plugin({ metadata: { id: "example.zero", name: "Zero", version: "0.9.0", apiVersion: 1 } }));
  assert.throws(() => registry.install(plugin({ metadata: {
    id: "example.zero-child",
    name: "Zero Child",
    version: "1.0.0",
    apiVersion: 1,
    dependencies: [{ id: "example.zero", version: "^0.1.0" }],
  } })), /version mismatch/);
  base.dispose();
  registry.dispose();
});

test("reentrant installation of the same plugin is rejected and rolled back", () => {
  const log: string[] = [];
  const registry = new PluginRegistry(hostWithLog(log));
  const nested = plugin({ metadata: { id: "example.reentrant", name: "Reentrant", version: "1.0.0", apiVersion: 1 } });
  assert.throws(() => registry.install(plugin({
    metadata: nested.metadata,
    setup: (context) => {
      context.overlays.register({ id: "example.reentrant.overlay", title: "Overlay", render: () => [] });
      registry.install(nested);
    },
  })), /already being installed|already installed/i);
  assert.equal(registry.has("example.reentrant"), false);
  assert.deepEqual(log, ["overlay.dispose"]);
  registry.dispose();
});

test("cleanup failures still release every resource and leave the plugin id reinstallable", () => {
  const log: string[] = [];
  const registry = new PluginRegistry(hostWithLog(log));
  const handle = registry.install(plugin({
    metadata: { id: "example.cleanup-failure", name: "Cleanup Failure", version: "1.0.0", apiVersion: 1 },
    setup: (context) => {
      context.overlays.register({ id: "example.cleanup-failure.overlay", title: "Overlay", render: () => [] });
      return () => { log.push("cleanup.throw"); throw new Error("cleanup failed"); };
    },
  }));
  assert.throws(() => handle.dispose(), /Plugin disposal failed/);
  assert.equal(registry.has("example.cleanup-failure"), false);
  assert.deepEqual(log, ["cleanup.throw", "overlay.dispose"]);
  handle.dispose();
  const replacement = registry.install(plugin({ metadata: { id: "example.cleanup-failure", name: "Replacement", version: "2.0.0", apiVersion: 1 } }));
  replacement.dispose();
  registry.dispose();
});

test("registry disposal removes dependents before dependencies and survives repeated cycles", () => {
  const log: string[] = [];
  const registry = new PluginRegistry(hostWithLog([]));
  const base = registry.install(plugin({
    metadata: { id: "example.order-base", name: "Base", version: "1.0.0", apiVersion: 1 },
    setup: () => () => log.push("base"),
  }));
  const child = registry.install(plugin({
    metadata: { id: "example.order-child", name: "Child", version: "1.0.0", apiVersion: 1, dependencies: [{ id: "example.order-base", version: "^1.0.0" }] },
    setup: () => () => log.push("child"),
  }));
  registry.dispose();
  assert.deepEqual(log, ["child", "base"]);
  child.dispose();
  base.dispose();

  const cycles = new PluginRegistry(hostWithLog([]));
  for (let index = 0; index < 100; index += 1) {
    const handle = cycles.install(plugin({ metadata: { id: "example.cycle", name: "Cycle", version: "1.0.0", apiVersion: 1 } }));
    handle.dispose();
    assert.equal(cycles.has("example.cycle"), false);
  }
  cycles.dispose();
});

test("dependency validation rejects duplicates, keeps optional dependencies optional, and documents prerelease boundaries", () => {
  const registry = new PluginRegistry(hostWithLog([]));
  assert.throws(() => registry.install(plugin({ metadata: {
    id: "example.duplicate-dependency", name: "Duplicate", version: "1.0.0", apiVersion: 1,
    dependencies: [{ id: "example.missing", version: "*", optional: true }, { id: "example.missing", version: "*", optional: true }],
  } })), /Duplicate dependency/);
  const optional = registry.install(plugin({ metadata: {
    id: "example.optional", name: "Optional", version: "1.0.0", apiVersion: 1,
    dependencies: [{ id: "example.future", version: "^1.0.0", optional: true }],
  } }));
  optional.dispose();

  const prereleaseRegistry = new PluginRegistry(hostWithLog([]), "1.2.3-beta.2" as typeof OPENKLINE_HOST_VERSION);
  const prerelease = prereleaseRegistry.install(plugin({ metadata: {
    id: "example.prerelease", name: "Prerelease", version: "1.0.0", apiVersion: 1,
    hostVersionRange: "^1.2.3-beta.1",
  } }));
  prerelease.dispose();
  assert.throws(() => prereleaseRegistry.install(plugin({ metadata: {
    id: "example.stable-only", name: "Stable Only", version: "1.0.0", apiVersion: 1,
    hostVersionRange: "^1.2.3",
  } })), PluginCompatibilityError);
  prereleaseRegistry.dispose();
  registry.dispose();
});

test("state snapshots reject hostile shapes and remain defensive", () => {
  const registry = new PluginRegistry(hostWithLog([]));
  const handle = registry.install(plugin({ metadata: { id: "example.hostile-state", name: "Hostile State", version: "1.0.0", apiVersion: 1 } }));
  const cyclic: Record<string, unknown> = {};
  cyclic.self = cyclic;
  assert.throws(() => handle.state.set("cycle", cyclic as never), PluginValidationError);
  assert.throws(() => handle.state.set("bad-key", Number.NaN), PluginValidationError);
  assert.throws(() => handle.state.restore({ "bad key": true }), PluginValidationError);
  assert.throws(() => handle.state.restore(new Proxy({}, { ownKeys: () => { throw new Error("blocked"); } })), PluginValidationError);
  const source = { nested: { value: 1 } };
  handle.state.set("safe", source);
  const specialKeys = JSON.parse('{"__proto__":{"polluted":true},"constructor":"kept"}') as Record<string, unknown>;
  handle.state.set("special-keys", specialKeys as never);
  const restoredSpecialKeys = handle.state.get("special-keys") as Record<string, unknown>;
  assert.equal(Object.getPrototypeOf(restoredSpecialKeys), Object.prototype);
  assert.equal(Object.hasOwn(restoredSpecialKeys, "__proto__"), true);
  assert.deepEqual(restoredSpecialKeys["__proto__"], { polluted: true });
  assert.equal(({} as { polluted?: boolean }).polluted, undefined);
  const snapshot = handle.state.snapshot();
  (snapshot.safe as { nested: { value: number } }).nested.value = 9;
  assert.deepEqual(handle.state.get("safe"), { nested: { value: 1 } });
  handle.dispose();
  registry.dispose();
});

test("installed metadata snapshots do not expose mutable dependency arrays", () => {
  const registry = new PluginRegistry(hostWithLog([]));
  registry.install(plugin({ metadata: { id: "example.metadata-base", name: "Base", version: "1.0.0", apiVersion: 1 } }));
  registry.install(plugin({ metadata: {
    id: "example.metadata-child", name: "Child", version: "1.0.0", apiVersion: 1,
    dependencies: [{ id: "example.metadata-base", version: "^1.0.0" }],
  } }));
  const exposed = registry.get("example.metadata-child");
  assert.ok(exposed?.dependencies);
  (exposed.dependencies as Array<{ id: string; version: string }>)[0]!.id = "example.replaced";
  const listed = registry.list().find((item) => item.id === "example.metadata-child");
  assert.equal(listed?.dependencies?.[0]?.id, "example.metadata-base");
  assert.throws(() => registry.uninstall("example.metadata-base"), /active plugins depend on it/);
  registry.dispose();
});
