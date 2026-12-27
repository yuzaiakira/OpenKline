import type { DrawingToolDefinition } from "../drawings/types.js";
import type { IndicatorDefinition } from "../indicators/types.js";
import type { ChartEventHandler, ChartEventName } from "../types.js";
import {
  OPENKLINE_PLUGIN_API_VERSION,
  PluginCompatibilityError,
  PluginLifecycleError,
  PluginValidationError,
  type Disposable,
  type JsonValue,
  type OpenKlinePlugin,
  type PluginCommand,
  type PluginCommandApi,
  type PluginCommandMetadata,
  type PluginContext,
  type PluginDrawingApi,
  type PluginEventApi,
  type PluginHandle,
  type PluginIndicatorApi,
  type PluginMetadata,
  type PluginOverlayApi,
  type PluginOverlayDefinition,
  type PluginStateStore,
  type InstalledPluginMetadata,
} from "./types.js";

export const OPENKLINE_HOST_VERSION = "0.1.0" as const;

export interface PluginHost {
  registerIndicator(definition: IndicatorDefinition): () => void;
  registerDrawingTool(definition: DrawingToolDefinition): () => void;
  registerOverlay(definition: PluginOverlayDefinition): () => void;
  subscribe<Name extends ChartEventName>(name: Name, handler: ChartEventHandler<Name>): () => void;
}

interface InstalledPlugin {
  readonly plugin: OpenKlinePlugin;
  readonly metadata: PluginMetadata;
  readonly state: MemoryPluginState;
  readonly resources: Disposable[];
  readonly cleanup: (() => void) | undefined;
  readonly generation: number;
  readonly scope: PluginScope;
}

interface PluginScope { active: boolean; }
interface RegisteredCommand { readonly ownerGeneration: number; readonly command: PluginCommand; }

export class PluginRegistry {
  private readonly plugins = new Map<string, InstalledPlugin>();
  private readonly installing = new Set<string>();
  private readonly commands = new Map<string, RegisteredCommand>();
  private readonly shortcuts = new Map<string, string>();
  private nextGeneration = 1;
  private disposed = false;

  public constructor(
    private readonly host: PluginHost,
    private readonly hostVersion = OPENKLINE_HOST_VERSION,
  ) {}

  public install(plugin: OpenKlinePlugin): PluginHandle {
    this.assertAlive();
    validatePlugin(plugin);
    const metadata = cloneMetadata(plugin.metadata);
    if (this.plugins.has(metadata.id) || this.installing.has(metadata.id)) {
      throw new PluginValidationError(`Plugin already installed: ${metadata.id}`);
    }
    validateHostCompatibility(metadata, this.hostVersion);
    validateDependencies(metadata, this.plugins);

    this.installing.add(metadata.id);
    const generation = this.nextGeneration++;
    const scope: PluginScope = { active: true };
    const state = new MemoryPluginState();
    const resources: Disposable[] = [];
    const track = <T extends Disposable>(resource: T): T => {
      resources.push(resource);
      return resource;
    };
    const context = this.createContext(metadata, state, scope, generation, track);
    let cleanup: (() => void) | undefined;
    try {
      const returned = plugin.setup(context);
      cleanup = typeof returned === "function" ? returned : undefined;
      this.assertAlive();
      this.plugins.set(metadata.id, { plugin, metadata, state, resources, cleanup, generation, scope });
    } catch (error) {
      scope.active = false;
      const cleanupErrors = disposeResources(resources, cleanup);
      state.close();
      const reason = error instanceof Error ? `: ${error.message}` : `: ${String(error)}`;
      throw new PluginLifecycleError(
        `Plugin activation failed: ${metadata.id}${reason}${cleanupErrors.length > 0 ? `; cleanup also failed (${cleanupErrors.length})` : ""}`,
        { cause: error },
      );
    } finally {
      this.installing.delete(metadata.id);
    }

    let disposed = false;
    return {
      metadata: cloneMetadata(metadata),
      state,
      dispose: () => {
        if (disposed) return;
        try {
          this.uninstallGeneration(metadata.id, generation);
          disposed = true;
        } catch (error) {
          // Dependency checks happen before removal. Preserve the handle so a
          // caller can remove dependents and retry. Cleanup errors happen
          // after removal, so that handle is finished even when surfaced.
          if (!this.isGenerationInstalled(metadata.id, generation)) disposed = true;
          throw error;
        }
      },
    };
  }

  public uninstall(id: string): boolean {
    this.assertAlive();
    const installed = this.plugins.get(id);
    if (installed === undefined) return false;
    return this.uninstallInstalled(id, installed);
  }

  private uninstallGeneration(id: string, generation: number): boolean {
    const installed = this.plugins.get(id);
    if (installed === undefined || installed.generation !== generation) return false;
    return this.uninstallInstalled(id, installed);
  }

  private uninstallInstalled(id: string, installed: InstalledPlugin): boolean {
    const dependents = [...this.plugins.values()]
      .filter((candidate) => candidate.metadata.dependencies?.some((dependency) => dependency.id === id && dependency.optional !== true))
      .map((candidate) => candidate.metadata.id);
    if (dependents.length > 0) {
      throw new PluginLifecycleError(`Cannot uninstall ${id}; active plugins depend on it: ${dependents.join(", ")}`);
    }
    installed.scope.active = false;
    this.plugins.delete(id);
    const errors = disposeResources(installed.resources, installed.cleanup);
    installed.state.close();
    if (errors.length > 0) {
      throw new PluginLifecycleError(`Plugin disposal failed: ${id}`, { cause: errors[0] });
    }
    return true;
  }

  public has(id: string): boolean {
    return this.plugins.has(id);
  }

  public get(id: string): InstalledPluginMetadata | undefined {
    const installed = this.plugins.get(id);
    return installed === undefined ? undefined : { ...cloneMetadata(installed.metadata), active: true };
  }

  public list(): InstalledPluginMetadata[] {
    return [...this.plugins.values()]
      .map((installed) => ({ ...cloneMetadata(installed.metadata), active: true }))
      .sort((left, right) => left.id.localeCompare(right.id));
  }

  public executeCommand(id: string, args?: unknown): unknown | Promise<unknown> {
    this.assertAlive();
    const entry = this.commands.get(id);
    if (entry === undefined) throw new Error(`Unknown plugin command: ${id}`);
    return entry.command.execute(args);
  }

  public executeShortcut(shortcut: string, args?: unknown): unknown | Promise<unknown> {
    this.assertAlive();
    const commandId = this.shortcuts.get(normalizeShortcut(shortcut));
    return commandId === undefined ? undefined : this.executeCommand(commandId, args);
  }

  public listCommands(): readonly PluginCommandMetadata[] {
    return [...this.commands.values()]
      .map(({ command }) => ({
        id: command.id,
        title: command.title,
        ...(command.description === undefined ? {} : { description: command.description }),
        ...(command.shortcut === undefined ? {} : { shortcut: command.shortcut }),
      }))
      .sort((left, right) => left.id.localeCompare(right.id));
  }

  public getStateSnapshot(id: string): Readonly<Record<string, JsonValue>> | undefined {
    return this.plugins.get(id)?.state.snapshot();
  }

  public restoreState(id: string, snapshot: unknown): boolean {
    const installed = this.plugins.get(id);
    if (installed === undefined) return false;
    installed.state.restore(snapshot);
    return true;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    const errors: unknown[] = [];
    // Dependencies must be removed after their dependents. Dependencies can
    // only be installed first, so reverse installation order is topological.
    for (const id of [...this.plugins.keys()].reverse()) {
      const installed = this.plugins.get(id);
      if (installed === undefined) continue;
      installed.scope.active = false;
      this.plugins.delete(id);
      errors.push(...disposeResources(installed.resources, installed.cleanup));
      installed.state.close();
    }
    this.installing.clear();
    this.commands.clear();
    this.shortcuts.clear();
    if (errors.length > 0) throw new PluginLifecycleError("One or more plugin disposals failed", { cause: errors[0] });
  }

  private createContext(
    metadata: PluginMetadata,
    state: MemoryPluginState,
    scope: PluginScope,
    generation: number,
    track: <T extends Disposable>(resource: T) => T,
  ): PluginContext {
    const assertScope = (): void => {
      if (!scope.active || this.disposed) throw new PluginLifecycleError(`Plugin context is inactive: ${metadata.id}`);
    };
    const register = (factory: () => () => void): Disposable => {
      assertScope();
      return track(disposable(factory()));
    };
    const indicators: PluginIndicatorApi = {
      register: (definition) => register(() => this.host.registerIndicator(definition)),
    };
    const drawings: PluginDrawingApi = {
      register: (definition) => register(() => this.host.registerDrawingTool(definition)),
    };
    const overlays: PluginOverlayApi = {
      register: (definition) => register(() => this.host.registerOverlay(definition)),
    };
    const events: PluginEventApi = {
      on: (name, handler) => register(() => this.host.subscribe(name, (event) => {
        if (scope.active && !this.disposed) handler(event);
      })),
    };
    const commands: PluginCommandApi = {
      register: (command) => {
        assertScope();
        validateCommand(command);
        if (this.commands.has(command.id)) throw new PluginValidationError(`Plugin command already registered: ${command.id}`);
        const normalizedShortcut = command.shortcut === undefined ? undefined : normalizeShortcut(command.shortcut);
        if (normalizedShortcut !== undefined && this.shortcuts.has(normalizedShortcut)) {
          throw new PluginValidationError(`Plugin command shortcut already registered: ${command.shortcut}`);
        }
        const entry: RegisteredCommand = {
          ownerGeneration: generation,
          command: { ...command, execute: (args) => {
            assertScope();
            return command.execute(args);
          } },
        };
        this.commands.set(command.id, entry);
        if (normalizedShortcut !== undefined) this.shortcuts.set(normalizedShortcut, command.id);
        return track(disposable(() => {
          if (this.commands.get(command.id) === entry) {
            this.commands.delete(command.id);
            if (normalizedShortcut !== undefined && this.shortcuts.get(normalizedShortcut) === command.id) {
              this.shortcuts.delete(normalizedShortcut);
            }
          }
        }));
      },
      execute: (id, args) => { assertScope(); return this.executeCommand(id, args); },
      list: () => { assertScope(); return this.listCommands(); },
    };
    return {
      apiVersion: OPENKLINE_PLUGIN_API_VERSION,
      plugin: cloneMetadata(metadata),
      indicators,
      drawings,
      overlays,
      events,
      commands,
      state,
    };
  }

  private assertAlive(): void {
    if (this.disposed) throw new PluginLifecycleError("Plugin registry has been disposed");
  }

  private isGenerationInstalled(id: string, generation: number): boolean {
    return this.plugins.get(id)?.generation === generation;
  }
}

class MemoryPluginState implements PluginStateStore {
  private readonly values = new Map<string, JsonValue>();
  private readonly costs = new Map<string, { nodes: number; stringUnits: number }>();
  private closed = false;

  public get<T extends JsonValue = JsonValue>(key: string): T | undefined {
    if (this.closed) return undefined;
    validateKey(key);
    const value = this.values.get(key);
    return value === undefined ? undefined : cloneJson(value) as T;
  }

  public set(key: string, value: JsonValue): void {
    this.assertOpen();
    validateKey(key);
    const cloned = cloneAndValidateJson(value, `Invalid plugin state at ${key}`);
    const previous = this.costs.get(key);
    const nodeTotal = this.totalNodes() - (previous?.nodes ?? 0) + cloned.nodes;
    const stringTotal = this.totalStringUnits() - (previous?.stringUnits ?? 0) + cloned.stringUnits + key.length;
    if (nodeTotal > MAX_PLUGIN_STATE_NODES || stringTotal > MAX_PLUGIN_STATE_STRING_UNITS) {
      throw new PluginValidationError("Plugin state exceeds the supported size limit");
    }
    if (!this.values.has(key) && this.values.size >= MAX_PLUGIN_STATE_KEYS) {
      throw new PluginValidationError("Plugin state has too many keys");
    }
    this.values.set(key, cloned.value);
    this.costs.set(key, { nodes: cloned.nodes, stringUnits: cloned.stringUnits + key.length });
  }

  public delete(key: string): boolean {
    if (this.closed) return false;
    validateKey(key);
    this.costs.delete(key);
    return this.values.delete(key);
  }

  public has(key: string): boolean {
    if (this.closed) return false;
    validateKey(key);
    return this.values.has(key);
  }

  public snapshot(): Readonly<Record<string, JsonValue>> {
    if (this.closed) return {};
    return Object.fromEntries([...this.values.entries()].map(([key, value]) => [key, cloneJson(value)]));
  }

  public restore(snapshot: unknown): void {
    this.assertOpen();
    const next = new Map<string, JsonValue>();
    const nextCosts = new Map<string, { nodes: number; stringUnits: number }>();
    try {
      const entries = ownPlainDataEntries(snapshot, "Plugin state must be a JSON object");
      if (entries.length > MAX_PLUGIN_STATE_KEYS) throw new PluginValidationError("Plugin state has too many keys");
      let totalNodes = 0;
      let totalStringUnits = 0;
      for (const [key, value] of entries) {
        validateKey(key);
        const cloned = cloneAndValidateJson(value, `Invalid plugin state at ${key}`);
        totalNodes += cloned.nodes;
        totalStringUnits += cloned.stringUnits + key.length;
        if (totalNodes > MAX_PLUGIN_STATE_NODES || totalStringUnits > MAX_PLUGIN_STATE_STRING_UNITS) {
          throw new PluginValidationError("Plugin state exceeds the supported size limit");
        }
        next.set(key, cloned.value);
        nextCosts.set(key, { nodes: cloned.nodes, stringUnits: cloned.stringUnits + key.length });
      }
    } catch (error) {
      if (error instanceof PluginValidationError) throw error;
      throw new PluginValidationError("Plugin state contains an unreadable or hostile object shape");
    }
    this.values.clear();
    this.costs.clear();
    for (const [key, value] of next) this.values.set(key, value);
    for (const [key, cost] of nextCosts) this.costs.set(key, cost);
  }

  public clear(): void {
    if (this.closed) return;
    this.values.clear();
    this.costs.clear();
  }

  public close(): void {
    if (this.closed) return;
    this.clear();
    this.closed = true;
  }

  private assertOpen(): void {
    if (this.closed) throw new PluginLifecycleError("Plugin state has been disposed");
  }

  private totalNodes(): number {
    let total = 0;
    for (const cost of this.costs.values()) total += cost.nodes;
    return total;
  }

  private totalStringUnits(): number {
    let total = 0;
    for (const cost of this.costs.values()) total += cost.stringUnits;
    return total;
  }
}

const MAX_PLUGIN_STATE_DEPTH = 32;
const MAX_PLUGIN_STATE_NODES = 20_000;
const MAX_PLUGIN_STATE_KEYS = 4_096;
const MAX_PLUGIN_STATE_STRING_UNITS = 1_000_000;
const MAX_PLUGIN_STATE_ARRAY_LENGTH = 10_000;

function disposable(dispose: () => void): Disposable {
  let disposed = false;
  return {
    dispose: () => {
      if (disposed) return;
      disposed = true;
      dispose();
    },
  };
}

function disposeResources(resources: readonly Disposable[], cleanup: (() => void) | undefined): unknown[] {
  const errors: unknown[] = [];
  if (cleanup !== undefined) {
    try {
      cleanup();
    } catch (error) {
      errors.push(error);
    }
  }
  for (const resource of [...resources].reverse()) {
    try {
      resource.dispose();
    } catch (error) {
      errors.push(error);
    }
  }
  return errors;
}

function validatePlugin(plugin: OpenKlinePlugin): void {
  if (typeof plugin !== "object" || plugin === null) throw new PluginValidationError("Plugin must be an object");
  const metadata = plugin.metadata;
  if (typeof metadata !== "object" || metadata === null) throw new PluginValidationError("Plugin metadata is required");
  if (!isIdentifier(metadata.id)) throw new PluginValidationError("Plugin id must use lowercase names separated by dots or hyphens");
  if (typeof metadata.name !== "string" || metadata.name.trim().length === 0) throw new PluginValidationError(`Plugin name is required: ${metadata.id}`);
  if (!isSemver(metadata.version)) throw new PluginValidationError(`Invalid plugin version: ${metadata.version}`);
  if (metadata.apiVersion !== OPENKLINE_PLUGIN_API_VERSION) throw new PluginCompatibilityError(`Unsupported plugin API version: ${metadata.apiVersion}`);
  if (typeof plugin.setup !== "function") throw new PluginValidationError(`Plugin setup is not a function: ${metadata.id}`);
}

function validateDependencies(metadata: PluginMetadata, installed: ReadonlyMap<string, InstalledPlugin>): void {
  const seen = new Set<string>();
  for (const dependency of metadata.dependencies ?? []) {
    if (!isIdentifier(dependency.id) || !isSemverRange(dependency.version)) {
      throw new PluginValidationError(`Invalid dependency in plugin ${metadata.id}: ${dependency.id}`);
    }
    if (seen.has(dependency.id)) throw new PluginValidationError(`Duplicate dependency in plugin ${metadata.id}: ${dependency.id}`);
    seen.add(dependency.id);
    const current = installed.get(dependency.id);
    if (current === undefined) {
      if (!dependency.optional) throw new PluginCompatibilityError(`Missing plugin dependency: ${metadata.id} requires ${dependency.id}`);
      continue;
    }
    if (!satisfiesRange(current.metadata.version, dependency.version)) {
      throw new PluginCompatibilityError(`Plugin dependency version mismatch: ${metadata.id} requires ${dependency.id}@${dependency.version}`);
    }
  }
}

function validateHostCompatibility(metadata: PluginMetadata, hostVersion: string): void {
  if (metadata.hostVersionRange !== undefined && !satisfiesRange(hostVersion, metadata.hostVersionRange)) {
    throw new PluginCompatibilityError(`Plugin ${metadata.id} requires host ${metadata.hostVersionRange}, current host is ${hostVersion}`);
  }
}

function validateCommand(command: PluginCommand): void {
  if (typeof command !== "object" || command === null || typeof command.id !== "string" || !isIdentifier(command.id.replaceAll("_", "-"))) {
    throw new PluginValidationError("Plugin command id must be a non-empty identifier");
  }
  if (typeof command.title !== "string" || command.title.trim().length === 0 || typeof command.execute !== "function") {
    throw new PluginValidationError(`Invalid plugin command: ${command.id}`);
  }
  if (command.shortcut !== undefined) normalizeShortcut(command.shortcut);
}

function normalizeShortcut(shortcut: string): string {
  if (typeof shortcut !== "string" || shortcut.trim().length === 0) {
    throw new PluginValidationError("Plugin command shortcut must not be empty");
  }
  const parts = shortcut.split("+").map((part) => part.trim()).filter((part) => part.length > 0);
  if (parts.length === 0) throw new PluginValidationError("Plugin command shortcut must not be empty");
  const key = parts.pop()!;
  const modifiers = new Set<string>();
  for (const part of parts) {
    const normalized = part.toLowerCase();
    const modifier = normalized === "control" || normalized === "ctrl"
      ? "Ctrl"
      : normalized === "command" || normalized === "cmd" || normalized === "meta"
        ? "Meta"
        : normalized === "option" || normalized === "alt"
          ? "Alt"
          : normalized === "shift" ? "Shift" : undefined;
    if (modifier === undefined) throw new PluginValidationError(`Unknown plugin command shortcut modifier: ${part}`);
    modifiers.add(modifier);
  }
  const normalizedKey = key.length === 1 ? key.toUpperCase() : key;
  if (!/^[A-Za-z0-9]+$/.test(normalizedKey) && !/^F(?:[1-9]|1[0-2])$/.test(normalizedKey) && !["Enter", "Escape", "Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Delete", "Backspace"].includes(normalizedKey)) {
    throw new PluginValidationError(`Invalid plugin command shortcut key: ${key}`);
  }
  return [...["Ctrl", "Meta", "Alt", "Shift"].filter((modifier) => modifiers.has(modifier)), normalizedKey].join("+");
}

function cloneMetadata(metadata: PluginMetadata): PluginMetadata {
  return {
    ...metadata,
    ...(metadata.description === undefined ? {} : { description: metadata.description }),
    ...(metadata.hostVersionRange === undefined ? {} : { hostVersionRange: metadata.hostVersionRange }),
    ...(metadata.dependencies === undefined ? {} : { dependencies: metadata.dependencies.map((dependency) => ({ ...dependency })) }),
  };
}

function isIdentifier(value: string): boolean {
  return typeof value === "string" && /^[a-z][a-z0-9]*(?:[.-][a-z0-9]+)*$/.test(value);
}

interface ParsedVersion {
  readonly major: number;
  readonly minor: number;
  readonly patch: number;
  readonly prerelease: readonly (number | string)[];
}

function isSemver(value: string): boolean {
  return parseVersion(value) !== undefined;
}

function isSemverRange(value: string): boolean {
  if (typeof value !== "string") return false;
  if (value === "*") return true;
  const version = value.replace(/^(\^|~|>=|<=|>|<)/, "");
  return parseVersion(version) !== undefined;
}

function satisfiesRange(version: string, range: string): boolean {
  const current = parseVersion(version);
  if (current === undefined || !isSemverRange(range)) return false;
  if (range === "*") return current.prerelease.length === 0;
  const operator = range.match(/^(\^|~|>=|<=|>|<)/)?.[1] ?? "=";
  const requested = parseVersion(range.replace(/^(\^|~|>=|<=|>|<)/, ""));
  if (requested === undefined) return false;
  // Like npm's simple range behavior, a prerelease is considered only when
  // the range explicitly names a prerelease on that same core version.
  if (current.prerelease.length > 0 && (requested.prerelease.length === 0 || !sameCoreVersion(current, requested))) return false;
  const comparison = compareVersion(current, requested);
  if (operator === "=") return comparison === 0;
  if (operator === ">") return comparison > 0;
  if (operator === ">=") return comparison >= 0;
  if (operator === "<") return comparison < 0;
  if (operator === "<=") return comparison <= 0;
  if (operator === "~") {
    const upper: ParsedVersion = { major: requested.major, minor: requested.minor + 1, patch: 0, prerelease: [] };
    return comparison >= 0 && compareVersion(current, upper) < 0;
  }
  const upper: ParsedVersion = requested.major > 0
    ? { major: requested.major + 1, minor: 0, patch: 0, prerelease: [] }
    : requested.minor > 0
      ? { major: 0, minor: requested.minor + 1, patch: 0, prerelease: [] }
      : { major: 0, minor: 0, patch: requested.patch + 1, prerelease: [] };
  return comparison >= 0 && compareVersion(current, upper) < 0;
}

function parseVersion(value: string): ParsedVersion | undefined {
  if (typeof value !== "string") return undefined;
  const match = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/.exec(value);
  if (match === null) return undefined;
  const prereleaseText = match[4];
  const prerelease = prereleaseText === undefined ? [] : prereleaseText.split(".").map((part) => {
    if (/^\d+$/.test(part)) {
      if (part.length > 1 && part.startsWith("0")) return Number.NaN;
      return Number(part);
    }
    return part;
  });
  if (prerelease.some((part) => typeof part === "number" && !Number.isFinite(part))) return undefined;
  return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]), prerelease };
}

function compareVersion(left: ParsedVersion, right: ParsedVersion): number {
  const coreComparison = left.major - right.major || left.minor - right.minor || left.patch - right.patch;
  if (coreComparison !== 0) return coreComparison;
  if (left.prerelease.length === 0 || right.prerelease.length === 0) {
    return left.prerelease.length === right.prerelease.length ? 0 : left.prerelease.length === 0 ? 1 : -1;
  }
  const commonLength = Math.min(left.prerelease.length, right.prerelease.length);
  for (let index = 0; index < commonLength; index += 1) {
    const l = left.prerelease[index]!;
    const r = right.prerelease[index]!;
    if (l === r) continue;
    if (typeof l === "number" && typeof r === "string") return -1;
    if (typeof l === "string" && typeof r === "number") return 1;
    return typeof l === "number" && typeof r === "number" ? l - r : String(l).localeCompare(String(r));
  }
  return left.prerelease.length - right.prerelease.length;
}

function sameCoreVersion(left: ParsedVersion, right: ParsedVersion): boolean {
  return left.major === right.major && left.minor === right.minor && left.patch === right.patch;
}

function validateKey(key: string): void {
  if (!/^[A-Za-z][A-Za-z0-9_.-]{0,63}$/.test(key)) throw new PluginValidationError(`Invalid plugin state key: ${key}`);
}

function cloneAndValidateJson(value: unknown, message: string): { value: JsonValue; nodes: number; stringUnits: number } {
  const budget = { nodes: 0, stringUnits: 0 };
  const ancestry = new WeakSet<object>();
  try {
    return { value: cloneJsonInput(value, 0, ancestry, budget, message), ...budget };
  } catch (error) {
    if (error instanceof PluginValidationError) throw error;
    throw new PluginValidationError(`${message}: unreadable or hostile object shape`);
  }
}

function cloneJsonInput(
  value: unknown,
  depth: number,
  ancestry: WeakSet<object>,
  budget: { nodes: number; stringUnits: number },
  message: string,
): JsonValue {
  budget.nodes += 1;
  if (depth > MAX_PLUGIN_STATE_DEPTH || budget.nodes > MAX_PLUGIN_STATE_NODES) {
    throw new PluginValidationError(`${message}: state is too deep or large`);
  }
  if (value === null || typeof value === "boolean") return value;
  if (typeof value === "string") {
    budget.stringUnits += value.length;
    if (value.length > 262_144 || budget.stringUnits > MAX_PLUGIN_STATE_STRING_UNITS) {
      throw new PluginValidationError(`${message}: state text exceeds the supported size limit`);
    }
    return value;
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new PluginValidationError(`${message}: numbers must be finite`);
    return value;
  }
  if (typeof value !== "object" || value === null) throw new PluginValidationError(message);
  if (ancestry.has(value)) throw new PluginValidationError(`${message}: cyclic values are not supported`);
  ancestry.add(value);
  try {
    if (Array.isArray(value)) {
      if (value.length > MAX_PLUGIN_STATE_ARRAY_LENGTH) throw new PluginValidationError(`${message}: array exceeds the supported size limit`);
      const keys = Reflect.ownKeys(value);
      if (keys.some((key) => key !== "length" && (typeof key !== "string" || !isArrayIndexKey(key, value.length)))) {
        throw new PluginValidationError(`${message}: arrays may only contain indexed values`);
      }
      const result: JsonValue[] = [];
      for (let index = 0; index < value.length; index += 1) {
        const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
        if (descriptor === undefined || !descriptor.enumerable || !("value" in descriptor)) {
          throw new PluginValidationError(`${message}: arrays must be dense data arrays without accessors`);
        }
        result.push(cloneJsonInput(descriptor.value, depth + 1, ancestry, budget, message));
      }
      return result;
    }
    const entries = ownPlainDataEntries(value, message);
    const result: Record<string, JsonValue> = {};
    for (const [key, nested] of entries) {
      if (key.length > 128 || key.startsWith("$")) throw new PluginValidationError(`${message}: invalid object key`);
      budget.stringUnits += key.length;
      if (budget.stringUnits > MAX_PLUGIN_STATE_STRING_UNITS) throw new PluginValidationError(`${message}: state text exceeds the supported size limit`);
      Object.defineProperty(result, key, {
        value: cloneJsonInput(nested, depth + 1, ancestry, budget, message),
        enumerable: true,
        configurable: true,
        writable: true,
      });
    }
    return result;
  } finally {
    ancestry.delete(value);
  }
}

function ownPlainDataEntries(value: unknown, message: string): Array<[string, unknown]> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new PluginValidationError(message);
  }
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) throw new PluginValidationError(`${message}: objects must be plain`);
  const keys = Reflect.ownKeys(value);
  if (keys.length > MAX_PLUGIN_STATE_KEYS) throw new PluginValidationError(`${message}: object has too many keys`);
  const entries: Array<[string, unknown]> = [];
  for (const key of keys) {
    if (typeof key !== "string") throw new PluginValidationError(`${message}: symbol keys are not supported`);
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (descriptor === undefined || !descriptor.enumerable || !("value" in descriptor)) {
      throw new PluginValidationError(`${message}: accessor and hidden properties are not supported`);
    }
    entries.push([key, descriptor.value]);
  }
  return entries;
}

function isArrayIndexKey(key: string, length: number): boolean {
  const index = Number(key);
  return Number.isInteger(index) && index >= 0 && index < length && String(index) === key;
}

function cloneJson<T extends JsonValue>(value: T): T {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((item) => cloneJson(item)) as unknown as T;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, cloneJson(item)])) as T;
}
