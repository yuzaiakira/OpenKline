/**
 * Local-first Terminal preferences and workspace persistence.
 *
 * This module deliberately contains no React or browser dependencies.  It is
 * used by the example UI as a small, versioned boundary between user data and
 * presentation state so malformed/old localStorage values fail closed.
 */

export const TERMINAL_PREFERENCES_VERSION = 1 as const;
export const TERMINAL_PREFERENCES_KEY = "openkline-terminal-preferences-v1";
export const TERMINAL_LEGACY_WORKSPACE_KEY = "openkline-terminal-workspace-v2";

export type TerminalDensity = "compact" | "comfortable";

export interface TerminalWorkspaceRecord {
  readonly id: string;
  readonly name: string;
  readonly favorite: boolean;
  readonly isDefault: boolean;
  readonly updatedAt: number;
  /** The validated-by-host terminal envelope. Kept opaque at this layer. */
  readonly state: unknown;
}

export interface TerminalToolbarPreset {
  readonly order: readonly string[];
  readonly hidden: readonly string[];
  readonly favorite: readonly string[];
  readonly density: TerminalDensity;
}

export interface TerminalPreferencesDocument {
  readonly version: typeof TERMINAL_PREFERENCES_VERSION;
  readonly activeWorkspaceId: string;
  readonly density: TerminalDensity;
  readonly sidebarWidth: number;
  readonly dockHeight: number;
  readonly toolbarOrder: readonly string[];
  readonly hiddenToolbarTools: readonly string[];
  readonly favoriteToolbarTools: readonly string[];
  readonly toolbarPresets: Readonly<Record<string, TerminalToolbarPreset>>;
  readonly favoriteDrawingTools: readonly string[];
  readonly recentDrawingTools: readonly string[];
  readonly favoriteIndicators: readonly string[];
  readonly shortcutMap: Readonly<Record<string, string>>;
  readonly indicatorPresets: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
  readonly drawingStylePresets: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
  readonly workspaces: readonly TerminalWorkspaceRecord[];
}

export class TerminalPreferencesValidationError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "TerminalPreferencesValidationError";
  }
}

export const DEFAULT_TOOLBAR_ORDER = [
  "indicators",
  "volume",
  "settings",
  "alerts",
  "replay",
] as const;

export const DEFAULT_SHORTCUT_MAP = {
  commandPalette: "Mod+K",
  saveWorkspace: "Mod+S",
} as const;

export function createDefaultTerminalPreferences(state: unknown, now = Date.now()): TerminalPreferencesDocument {
  const workspace: TerminalWorkspaceRecord = {
    id: "workspace-default",
    name: "Default workspace",
    favorite: true,
    isDefault: true,
    updatedAt: now,
    state,
  };
  return {
    version: TERMINAL_PREFERENCES_VERSION,
    activeWorkspaceId: workspace.id,
    density: "comfortable",
    sidebarWidth: 316,
    dockHeight: 300,
    toolbarOrder: [...DEFAULT_TOOLBAR_ORDER],
    hiddenToolbarTools: [],
    favoriteToolbarTools: ["indicators", "replay"],
    toolbarPresets: {},
    favoriteDrawingTools: ["trend-line", "horizontal-line", "ray"],
    recentDrawingTools: [],
    favoriteIndicators: ["SMA", "RSI"],
    shortcutMap: { ...DEFAULT_SHORTCUT_MAP },
    indicatorPresets: {},
    drawingStylePresets: {},
    workspaces: [workspace],
  };
}

export function parseTerminalPreferences(value: unknown): TerminalPreferencesDocument {
  if (!isPlainObject(value) || value.version !== TERMINAL_PREFERENCES_VERSION) {
    throw new TerminalPreferencesValidationError(`Unsupported Terminal preferences version; expected ${TERMINAL_PREFERENCES_VERSION}`);
  }
  const activeWorkspaceId = nonEmptyString(value.activeWorkspaceId, "active workspace id");
  const density = value.density === "compact" || value.density === "comfortable" ? value.density : invalid("density");
  const sidebarWidth = boundedNumber(value.sidebarWidth, 240, 520, "sidebar width");
  const dockHeight = boundedNumber(value.dockHeight, 160, 680, "dock height");
  const toolbarOrder = stringList(value.toolbarOrder, "toolbar order");
  const hiddenToolbarTools = stringList(value.hiddenToolbarTools, "hidden toolbar tools");
  const favoriteToolbarTools = stringList(value.favoriteToolbarTools, "favorite toolbar tools");
  const toolbarPresets = value.toolbarPresets === undefined ? {} : toolbarPresetRecords(value.toolbarPresets);
  const favoriteDrawingTools = stringList(value.favoriteDrawingTools, "favorite drawing tools");
  const recentDrawingTools = stringList(value.recentDrawingTools, "recent drawing tools");
  const favoriteIndicators = stringList(value.favoriteIndicators, "favorite indicators");
  const shortcutMap = recordOfStrings(value.shortcutMap, "shortcut map");
  const indicatorPresets = recordOfRecords(value.indicatorPresets, "indicator presets");
  const drawingStylePresets = recordOfRecords(value.drawingStylePresets, "drawing style presets");
  if (!Array.isArray(value.workspaces) || value.workspaces.length === 0) {
    throw new TerminalPreferencesValidationError("At least one Terminal workspace is required");
  }
  const ids = new Set<string>();
  let defaultCount = 0;
  const workspaces = value.workspaces.map((raw, index) => {
    if (!isPlainObject(raw)) throw new TerminalPreferencesValidationError(`Invalid workspace at index ${index}`);
    const id = nonEmptyString(raw.id, `workspace ${index} id`);
    if (ids.has(id)) throw new TerminalPreferencesValidationError(`Duplicate workspace id: ${id}`);
    ids.add(id);
    if (typeof raw.favorite !== "boolean" || typeof raw.isDefault !== "boolean") throw new TerminalPreferencesValidationError(`Invalid flags for workspace ${id}`);
    if (raw.isDefault) defaultCount += 1;
    if (typeof raw.updatedAt !== "number" || !Number.isSafeInteger(raw.updatedAt) || raw.updatedAt < 0) throw new TerminalPreferencesValidationError(`Invalid update time for workspace ${id}`);
    if (!("state" in raw)) throw new TerminalPreferencesValidationError(`Workspace ${id} is missing its state`);
    return { id, name: nonEmptyString(raw.name, `workspace ${id} name`), favorite: raw.favorite, isDefault: raw.isDefault, updatedAt: raw.updatedAt, state: raw.state };
  });
  if (!ids.has(activeWorkspaceId)) throw new TerminalPreferencesValidationError(`Active workspace does not exist: ${activeWorkspaceId}`);
  if (defaultCount !== 1) throw new TerminalPreferencesValidationError("Exactly one default workspace is required");
  return {
    version: TERMINAL_PREFERENCES_VERSION,
    activeWorkspaceId,
    density,
    sidebarWidth,
    dockHeight,
    toolbarOrder,
    hiddenToolbarTools,
    favoriteToolbarTools,
    toolbarPresets,
    favoriteDrawingTools,
    recentDrawingTools,
    favoriteIndicators,
    shortcutMap,
    indicatorPresets,
    drawingStylePresets,
    workspaces,
  };
}

export function parseTerminalPreferencesText(text: string): TerminalPreferencesDocument {
  if (text.trim().length === 0) throw new TerminalPreferencesValidationError("Preferences JSON is empty");
  try {
    return parseTerminalPreferences(JSON.parse(text) as unknown);
  } catch (error) {
    if (error instanceof TerminalPreferencesValidationError) throw error;
    throw new TerminalPreferencesValidationError(`Preferences JSON is invalid: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export function serializeTerminalPreferences(document: TerminalPreferencesDocument): string {
  return JSON.stringify(parseTerminalPreferences(document));
}

/** Wrap the v2 terminal document without mutating it; used exactly once on migration. */
export function migrateLegacyTerminalWorkspace(state: unknown, now = Date.now()): TerminalPreferencesDocument {
  return createDefaultTerminalPreferences(state, now);
}

export function updateWorkspaceRecord(
  document: TerminalPreferencesDocument,
  id: string,
  patch: Partial<Pick<TerminalWorkspaceRecord, "name" | "favorite" | "isDefault" | "updatedAt" | "state">>,
): TerminalPreferencesDocument {
  if (!document.workspaces.some((workspace) => workspace.id === id)) throw new TerminalPreferencesValidationError(`Unknown workspace: ${id}`);
  const workspaces = document.workspaces.map((workspace) => workspace.id === id ? { ...workspace, ...patch } : workspace);
  const normalized = workspaces.map((workspace) => ({ ...workspace, isDefault: patch.isDefault === true ? workspace.id === id : workspace.isDefault }));
  return parseTerminalPreferences({ ...document, workspaces: normalized });
}

function nonEmptyString(value: unknown, label: string): string {
  if (typeof value !== "string" || value.trim().length === 0) throw new TerminalPreferencesValidationError(`${label} must be a non-empty string`);
  return value.trim();
}

function stringList(value: unknown, label: string): string[] {
  if (!Array.isArray(value) || !value.every((item) => typeof item === "string" && item.trim().length > 0)) throw new TerminalPreferencesValidationError(`${label} must be a string list`);
  return [...new Set(value.map((item) => (item as string).trim()))];
}

function boundedNumber(value: unknown, min: number, max: number, label: string): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) throw new TerminalPreferencesValidationError(`${label} must be between ${min} and ${max}`);
  return Math.round(value);
}

function recordOfStrings(value: unknown, label: string): Record<string, string> {
  if (!isPlainObject(value) || !Object.values(value).every((item) => typeof item === "string" && item.trim().length > 0)) throw new TerminalPreferencesValidationError(`${label} must contain strings`);
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, item as string]));
}

function recordOfRecords(value: unknown, label: string): Record<string, Record<string, unknown>> {
  if (!isPlainObject(value) || !Object.values(value).every((item) => isPlainObject(item))) throw new TerminalPreferencesValidationError(`${label} must contain objects`);
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, { ...(item as Record<string, unknown>) }]));
}

function toolbarPresetRecords(value: unknown): Record<string, TerminalToolbarPreset> {
  if (!isPlainObject(value)) throw new TerminalPreferencesValidationError("toolbar presets must contain objects");
  return Object.fromEntries(Object.entries(value).map(([name, raw]) => {
    if (!isPlainObject(raw)) throw new TerminalPreferencesValidationError(`Invalid toolbar preset: ${name}`);
    const density = raw.density === "compact" || raw.density === "comfortable" ? raw.density : invalid(`toolbar preset ${name} density`);
    return [name, {
      order: stringList(raw.order, `toolbar preset ${name} order`),
      hidden: stringList(raw.hidden, `toolbar preset ${name} hidden tools`),
      favorite: stringList(raw.favorite, `toolbar preset ${name} favorite tools`),
      density,
    }];
  }));
}

function invalid(label: string): never {
  throw new TerminalPreferencesValidationError(`Invalid ${label}`);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}
