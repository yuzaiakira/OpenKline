import { validateChartStyleSettings, type ChartStyleId, type ChartStyleSettingValue } from "./chart-style-registry.js";

const MAX_WORKSPACE_STATE_CHARS = 1_000_000;
const MAX_CHARTS = 32;
const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/;
const UNSAFE_KEYS = new Set(["__proto__", "prototype", "constructor"]);

export interface ExperimentalReplayPosition {
  /** Source-market timestamp; synthetic display indices are never persisted. */
  readonly sourceTimestamp: number;
  readonly paused: true;
  readonly speed: number;
}

export interface ExperimentalChartWorkspaceEntry {
  readonly chartId: string;
  readonly style: ChartStyleId;
  readonly settings: Readonly<Record<string, ChartStyleSettingValue>>;
  /** Validated per-style preferences retained when the user changes styles. */
  readonly styleSettings?: Readonly<Partial<Record<ChartStyleId, Readonly<Record<string, ChartStyleSettingValue>>>>>;
  readonly sourceVisibleRange?: { readonly from: number; readonly to: number };
  readonly replay?: ExperimentalReplayPosition;
  readonly syncGroup?: string;
}

/** Host-owned extension envelope. This type does not alter Workspace v1. */
export interface ExperimentalChartWorkspaceState {
  readonly version: 1;
  readonly workspaceId: string;
  readonly charts: readonly ExperimentalChartWorkspaceEntry[];
  /** Host-owned replay-position synchronization preference. */
  readonly replayPositionSync?: boolean;
}

export interface ExperimentalChartWorkspaceStateInput {
  readonly workspaceId: string;
  readonly replayPositionSync?: boolean;
  readonly charts: readonly {
    readonly chartId: string;
    readonly style: ChartStyleId;
    readonly settings?: Readonly<Record<string, unknown>>;
    readonly styleSettings?: Readonly<Partial<Record<ChartStyleId, Readonly<Record<string, unknown>>>>>;
    readonly sourceVisibleRange?: { readonly from: number; readonly to: number };
    readonly replay?: { readonly sourceTimestamp: number; readonly paused?: true; readonly speed?: number };
    readonly syncGroup?: string;
  }[];
}

/** Validates and defensively copies application-owned chart style state. */
export function createExperimentalChartWorkspaceState(input: ExperimentalChartWorkspaceStateInput): ExperimentalChartWorkspaceState {
  assertPlainRecord(input, "Experimental workspace state");
  assertId(input.workspaceId, "workspaceId");
  if (input.replayPositionSync !== undefined && typeof input.replayPositionSync !== "boolean") throw new TypeError("replayPositionSync must be a boolean");
  if (!Array.isArray(input.charts) || input.charts.length > MAX_CHARTS) throw new RangeError(`Experimental workspace state supports at most ${MAX_CHARTS} charts`);
  const ids = new Set<string>();
  const charts = input.charts.map((entry) => {
    assertPlainRecord(entry, "chart entry");
    assertId(entry.chartId, "chartId");
    if (ids.has(entry.chartId)) throw new TypeError(`Duplicate experimental chart id: ${entry.chartId}`);
    ids.add(entry.chartId);
    rejectUnknownKeys(entry, ["chartId", "style", "settings", "styleSettings", "sourceVisibleRange", "replay", "syncGroup"], "chart entry");
    if (entry.settings !== undefined) assertPlainRecord(entry.settings, "chart settings");
    const rawSettings = entry.settings ?? {};
    for (const [key, value] of Object.entries(rawSettings)) if (value === null) throw new TypeError(`Chart setting ${key} cannot be null`);
    const settings = validateChartStyleSettings(entry.style, rawSettings);
    let styleSettings: ExperimentalChartWorkspaceEntry["styleSettings"];
    if (entry.styleSettings !== undefined) {
      assertPlainRecord(entry.styleSettings, "styleSettings");
      const validated: Partial<Record<ChartStyleId, Readonly<Record<string, ChartStyleSettingValue>>>> = {};
      for (const [styleId, rawStyleSettings] of Object.entries(entry.styleSettings)) {
        assertPlainRecord(rawStyleSettings, `Settings for ${styleId}`);
        for (const [key, value] of Object.entries(rawStyleSettings)) if (value === null) throw new TypeError(`Chart setting ${styleId}.${key} cannot be null`);
        const style = styleId as ChartStyleId;
        validated[style] = validateChartStyleSettings(style, rawStyleSettings as Readonly<Record<string, unknown>>);
      }
      styleSettings = Object.freeze(validated);
    }
    let sourceVisibleRange: ExperimentalChartWorkspaceEntry["sourceVisibleRange"];
    if (entry.sourceVisibleRange !== undefined) {
      assertPlainRecord(entry.sourceVisibleRange, "sourceVisibleRange");
      rejectUnknownKeys(entry.sourceVisibleRange, ["from", "to"], "sourceVisibleRange");
      const { from, to } = entry.sourceVisibleRange;
      if (!Number.isSafeInteger(from) || from < 0 || !Number.isSafeInteger(to) || to < from) throw new RangeError("sourceVisibleRange must contain ordered non-negative integer timestamps");
      sourceVisibleRange = Object.freeze({ from, to });
    }
    let replay: ExperimentalReplayPosition | undefined;
    if (entry.replay !== undefined) {
      assertPlainRecord(entry.replay, "replay state");
      rejectUnknownKeys(entry.replay, ["sourceTimestamp", "paused", "speed"], "replay state");
      const speed = entry.replay.speed ?? 1;
      if (!Number.isSafeInteger(entry.replay.sourceTimestamp) || entry.replay.sourceTimestamp < 0 || (entry.replay.paused !== undefined && entry.replay.paused !== true) || !Number.isFinite(speed) || speed < 0.01 || speed > 100) throw new RangeError("Saved replay must be paused at a valid source timestamp and speed");
      replay = Object.freeze({ sourceTimestamp: entry.replay.sourceTimestamp, paused: true, speed });
    }
    let syncGroup: string | undefined;
    if (entry.syncGroup !== undefined) {
      if (typeof entry.syncGroup !== "string" || !SAFE_ID.test(entry.syncGroup)) throw new TypeError("syncGroup must be a short stable identifier");
      syncGroup = entry.syncGroup;
    }
    return Object.freeze({
      chartId: entry.chartId,
      style: entry.style,
      settings,
      ...(styleSettings === undefined ? {} : { styleSettings }),
      ...(sourceVisibleRange === undefined ? {} : { sourceVisibleRange }),
      ...(replay === undefined ? {} : { replay }),
      ...(syncGroup === undefined ? {} : { syncGroup }),
    });
  });
  return Object.freeze({ version: 1, workspaceId: input.workspaceId, charts: Object.freeze(charts), ...(input.replayPositionSync === undefined ? {} : { replayPositionSync: input.replayPositionSync }) });
}

/** Parses a persisted JSON string or JSON-compatible value without partial restore. */
export function parseExperimentalChartWorkspaceState(value: string | unknown, expectedWorkspaceId?: string): ExperimentalChartWorkspaceState {
  let parsed: unknown = value;
  if (typeof value === "string") {
    if (value.length > MAX_WORKSPACE_STATE_CHARS) throw new RangeError("Experimental workspace state exceeds the size limit");
    try { parsed = JSON.parse(value) as unknown; }
    catch { throw new TypeError("Experimental workspace state is not valid JSON"); }
  }
  assertPlainRecord(parsed, "Experimental workspace state");
  rejectUnknownKeys(parsed, ["version", "workspaceId", "charts", "replayPositionSync"], "Experimental workspace state");
  if (parsed.version !== 1) throw new RangeError(`Unsupported experimental workspace state version: ${String(parsed.version)}`);
  if (expectedWorkspaceId !== undefined && parsed.workspaceId !== expectedWorkspaceId) throw new TypeError("Experimental workspace state belongs to another workspace");
  if (!Array.isArray(parsed.charts)) throw new TypeError("Experimental workspace charts must be an array");
  const state = createExperimentalChartWorkspaceState({ workspaceId: parsed.workspaceId as string, charts: parsed.charts as ExperimentalChartWorkspaceStateInput["charts"], ...(parsed.replayPositionSync === undefined ? {} : { replayPositionSync: parsed.replayPositionSync as boolean }) });
  if (JSON.stringify(state).length > MAX_WORKSPACE_STATE_CHARS) throw new RangeError("Experimental workspace state exceeds the size limit");
  return state;
}

export function serializeExperimentalChartWorkspaceState(input: ExperimentalChartWorkspaceStateInput | ExperimentalChartWorkspaceState): string {
  const state = createExperimentalChartWorkspaceState(input);
  const serialized = JSON.stringify(state);
  if (serialized.length > MAX_WORKSPACE_STATE_CHARS) throw new RangeError("Experimental workspace state exceeds the size limit");
  return serialized;
}

function assertPlainRecord(value: unknown, label: string): asserts value is Record<string, any> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new TypeError(`${label} must be an object`);
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) throw new TypeError(`${label} must be a plain object`);
  for (const key of Object.keys(value)) if (UNSAFE_KEYS.has(key)) throw new TypeError(`${label} contains an unsafe key`);
}

function rejectUnknownKeys(record: Record<string, unknown>, allowed: readonly string[], label: string): void {
  const keys = new Set(allowed);
  for (const key of Object.keys(record)) if (!keys.has(key)) throw new TypeError(`${label} contains an unknown field: ${key}`);
}

function assertId(value: unknown, name: string): asserts value is string {
  if (typeof value !== "string" || !SAFE_ID.test(value)) throw new TypeError(`${name} must be a short stable identifier`);
}
