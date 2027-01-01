import { useEffect, useMemo, useRef, useState, type CSSProperties, type JSX } from "react";
import { builtInDrawingTools, createDefaultIndicatorRegistry, createChart, type Candle, type Chart, type ChartIndicatorApi, type DrawingToolDefinition, type IndicatorMetadata, type ReplayApi, type ReplayStatus } from "openkline";
import { createExperimentalChartStyleController, getChartStyleDefinition, getExperimentalChartStyleCatalog, isSyntheticFinancialStyle, mountChartStyleSelector, validateChartStyleSettings, type ExperimentalChartStyleId, type ExperimentalChartStyleController, type ChartStyleSelector, type ChartStyleSettingValue } from "openkline/experimental/chart-styles";
import { FinancialTransformationEngine, type FinancialTransformationSettings } from "openkline/experimental/financial-transformations";
import { createTimeAlignedFinancialResult, equivolumeWidths } from "openkline/experimental/financial-display-domain";
import { SyntheticFinancialChart, type SyntheticFinancialIndicatorLine } from "openkline/experimental/synthetic-financial-chart";
import { installPreparedCandleData } from "openkline/experimental/prepared-chart-data";
import { buildDrawingToolCatalog, drawingToolGroupLabel, filterDrawingToolCatalog, listDrawingToolGroups } from "../../../src/design-system/drawing-catalog.js";
import { icon } from "../../../src/design-system/icon-registry.js";
import { getDesignTokens } from "../../../src/design-system/tokens.js";
import { fixtureCandles } from "./DemoChart";
import type { SiteLocale } from "./i18n";

type DataProfile = "trend" | "sideways" | "volatile" | "sparse" | "empty";
type CandleCount = 150 | 1_000 | 10_000 | 100_000 | 1_000_000;
type Framework = "javascript" | "typescript" | "react" | "next" | "vue" | "nuxt" | "angular" | "svelte";
interface IndicatorChoice { readonly instanceId: string; readonly id: string; readonly pane: "overlay" | "new"; readonly parameters: Readonly<Record<string, unknown>>; readonly color: string; readonly visible: boolean; }
interface FinancialSettingsV1 {
  readonly version: 2;
  readonly renko: { readonly brickSize: number; readonly sizeMode: "fixed" | "atr"; readonly atrPeriod: number; readonly reversalBricks: 1 | 2; readonly showDeveloping: boolean; };
  readonly kagi: { readonly reversal: number; readonly reversalMode: "absolute" | "percent"; };
  readonly lineBreak: { readonly lineCount: number; readonly showDeveloping: boolean; };
  readonly pointAndFigure: { readonly boxSize: number; readonly reversalBoxes: number; };
  readonly rangeBars: { readonly range: number; readonly showDeveloping: boolean; };
}
interface PlaygroundConfig {
  readonly schemaVersion: 2;
  readonly style: ExperimentalChartStyleId;
  readonly dataset: string;
  readonly profile: DataProfile;
  readonly timeframe: string;
  readonly candleCount: CandleCount;
  readonly autoSize: boolean;
  readonly chartWidth: number;
  readonly chartHeight: number;
  readonly priceScale: "linear" | "logarithmic" | "percentage" | "indexed";
  readonly direction: "ltr" | "rtl";
  readonly locale: string;
  readonly timeZone: string;
  readonly crosshair: boolean;
  readonly lineWidth: number;
  readonly volume: boolean;
  readonly colors: { readonly up: string; readonly down: string; readonly line: string; readonly background: string; readonly grid: string; };
  readonly indicators: readonly IndicatorChoice[];
  readonly drawings: { readonly version: 1; readonly drawings: readonly unknown[] };
  readonly experimentalFinancialSettings: FinancialSettingsV1;
  readonly styleSettings: Readonly<Partial<Record<ExperimentalChartStyleId, Readonly<Record<string, ChartStyleSettingValue>>>>>;
  readonly replay?: { readonly sourceTimestamp: number; readonly paused: true };
}
interface PreparedMillionData { readonly key: string; readonly data: Candle[]; }
interface LargeLoadState { readonly phase: "idle" | "generating" | "mapping" | "installing" | "ready" | "cancelled" | "failed"; readonly completed: number; readonly total: number; readonly detail: string; }
const styleCatalog = getExperimentalChartStyleCatalog();
const styles = styleCatalog.map((item) => item.id);
const registry = createDefaultIndicatorRegistry();
const catalog = registry.listMetadata();
const drawings = builtInDrawingTools.filter((tool) => (tool.canonicalType ?? tool.type) === tool.type);
const drawingPresentation = buildDrawingToolCatalog(builtInDrawingTools);
const drawingDefinitionByType = new Map(drawings.map((tool) => [tool.type, tool]));
const datasets = ["Equity fixture", "Crypto fixture", "FX fixture"];
const profiles: DataProfile[] = ["trend", "sideways", "volatile", "sparse", "empty"];
const frames = ["1m", "5m", "15m", "1h", "1d"];
const candleCounts: CandleCount[] = [150, 1_000, 10_000, 100_000, 1_000_000];
const palette = ["#4d9cfa", "#9a7ce8", "#e7a53d", "#27b897", "#e06786", "#d9dce6"];
const defaultFinancialSettings: FinancialSettingsV1 = { version: 2, renko: { brickSize: 0.75, sizeMode: "fixed", atrPeriod: 14, reversalBricks: 2, showDeveloping: true }, kagi: { reversal: 1.5, reversalMode: "absolute" }, lineBreak: { lineCount: 3, showDeveloping: true }, pointAndFigure: { boxSize: 0.5, reversalBoxes: 3 }, rangeBars: { range: 1.25, showDeveloping: true } };
function defaultConfig(theme: "light" | "dark", direction: "ltr" | "rtl", locale: SiteLocale): PlaygroundConfig {
  const { chart } = getDesignTokens(theme);
  return {
    schemaVersion: 2, style: "candlestick", dataset: datasets[0]!, profile: "trend", timeframe: "1h", candleCount: 150,
    autoSize: true, chartWidth: 960, chartHeight: 460, priceScale: "linear", direction, locale: locale === "fa" ? "fa-IR" : "en-US",
    timeZone: "UTC", crosshair: true, lineWidth: 2, volume: true,
    colors: { up: chart.up, down: chart.down, line: chart.band, background: chart.background, grid: chart.grid },
    indicators: [], drawings: { version: 1, drawings: [] }, experimentalFinancialSettings: defaultFinancialSettings, styleSettings: {},
  };
}

function financialSettingsFor(config: PlaygroundConfig): FinancialTransformationSettings | null {
  const settings = config.experimentalFinancialSettings;
  switch (config.style) {
    case "renko": return { kind: "renko", brickSize: settings.renko.sizeMode === "atr" ? "atr" : settings.renko.brickSize, atrPeriod: settings.renko.atrPeriod, reversalBricks: settings.renko.reversalBricks, showDeveloping: settings.renko.showDeveloping };
    case "kagi": return { kind: "kagi", ...settings.kagi };
    case "line-break": return { kind: "line-break", lineCount: settings.lineBreak.lineCount, showDeveloping: settings.lineBreak.showDeveloping };
    case "point-and-figure": return { kind: "point-and-figure", boxSize: settings.pointAndFigure.boxSize, reversalBoxes: settings.pointAndFigure.reversalBoxes };
    case "range-bars": return { kind: "range-bars", ...settings.rangeBars };
    default: return null;
  }
}
function usesSyntheticDisplay(config: PlaygroundConfig): boolean { return isSyntheticFinancialStyle(config.style) || config.style === "equivolume"; }
function timeAlignedFinancialData(source: readonly Candle[]) {
  const result = createTimeAlignedFinancialResult(source);
  return { result, widths: equivolumeWidths(result, source) };
}

function selectorSettingsFor(config: PlaygroundConfig, style: ExperimentalChartStyleId): Readonly<Record<string, ChartStyleSettingValue>> {
  const saved = config.styleSettings[style] ?? {};
  const common: Record<string, ChartStyleSettingValue> = { lineWidth: config.lineWidth, color: config.colors.line, upColor: config.colors.up, downColor: config.colors.down, fillColor: config.colors.line, fillOpacity: 0.2 };
  const financial = config.experimentalFinancialSettings;
  if (style === "renko") Object.assign(common, { brickSize: financial.renko.brickSize, sizeMode: financial.renko.sizeMode, atrPeriod: financial.renko.atrPeriod, reversalBricks: financial.renko.reversalBricks, showDeveloping: financial.renko.showDeveloping });
  else if (style === "kagi") Object.assign(common, { reversal: financial.kagi.reversal, reversalMode: financial.kagi.reversalMode });
  else if (style === "line-break") Object.assign(common, { lineCount: financial.lineBreak.lineCount, showDeveloping: financial.lineBreak.showDeveloping });
  else if (style === "point-and-figure") Object.assign(common, { boxSize: financial.pointAndFigure.boxSize, reversalBoxes: financial.pointAndFigure.reversalBoxes });
  else if (style === "range-bars") Object.assign(common, { range: financial.rangeBars.range, showDeveloping: financial.rangeBars.showDeveloping });
  const definition = getChartStyleDefinition(style);
  if (definition === null) return validateChartStyleSettings(style);
  const merged = { ...common, ...saved };
  return validateChartStyleSettings(style, Object.fromEntries(definition.settings.map((item) => [item.key, merged[item.key] ?? item.defaultValue])));
}

function configWithStyleSettings(config: PlaygroundConfig, style: ExperimentalChartStyleId, settings: Readonly<Record<string, ChartStyleSettingValue>>): PlaygroundConfig {
  const styleSettings = { ...config.styleSettings, [style]: settings };
  const next: PlaygroundConfig = { ...config, styleSettings };
  if (style === "renko") return { ...next, lineWidth: settings.lineWidth as number ?? config.lineWidth, colors: { ...config.colors, line: settings.color as string ?? config.colors.line, up: settings.upColor as string ?? config.colors.up, down: settings.downColor as string ?? config.colors.down }, experimentalFinancialSettings: { ...config.experimentalFinancialSettings, renko: { ...config.experimentalFinancialSettings.renko, brickSize: settings.brickSize as number ?? config.experimentalFinancialSettings.renko.brickSize, sizeMode: settings.sizeMode as "fixed" | "atr" ?? config.experimentalFinancialSettings.renko.sizeMode, atrPeriod: settings.atrPeriod as number ?? config.experimentalFinancialSettings.renko.atrPeriod, reversalBricks: settings.reversalBricks as 1 | 2 ?? config.experimentalFinancialSettings.renko.reversalBricks, showDeveloping: settings.showDeveloping as boolean ?? config.experimentalFinancialSettings.renko.showDeveloping } } };
  if (style === "kagi") return { ...next, experimentalFinancialSettings: { ...config.experimentalFinancialSettings, kagi: { reversal: settings.reversal as number ?? config.experimentalFinancialSettings.kagi.reversal, reversalMode: settings.reversalMode as "absolute" | "percent" ?? config.experimentalFinancialSettings.kagi.reversalMode } } };
  if (style === "line-break") return { ...next, experimentalFinancialSettings: { ...config.experimentalFinancialSettings, lineBreak: { lineCount: settings.lineCount as number ?? config.experimentalFinancialSettings.lineBreak.lineCount, showDeveloping: settings.showDeveloping as boolean ?? config.experimentalFinancialSettings.lineBreak.showDeveloping } } };
  if (style === "point-and-figure") return { ...next, experimentalFinancialSettings: { ...config.experimentalFinancialSettings, pointAndFigure: { boxSize: settings.boxSize as number ?? config.experimentalFinancialSettings.pointAndFigure.boxSize, reversalBoxes: settings.reversalBoxes as number ?? config.experimentalFinancialSettings.pointAndFigure.reversalBoxes } } };
  if (style === "range-bars") return { ...next, experimentalFinancialSettings: { ...config.experimentalFinancialSettings, rangeBars: { range: settings.range as number ?? config.experimentalFinancialSettings.rangeBars.range, showDeveloping: settings.showDeveloping as boolean ?? config.experimentalFinancialSettings.rangeBars.showDeveloping } } };
  return { ...next, lineWidth: settings.lineWidth as number ?? config.lineWidth, colors: { ...config.colors, line: settings.color as string ?? config.colors.line, up: settings.upColor as string ?? config.colors.up, down: settings.downColor as string ?? config.colors.down } };
}

function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === "object" && value !== null && !Array.isArray(value); }
function safeTree(value: unknown, depth = 0, count = { value: 0 }): boolean {
  count.value += 1;
  if (depth > 16 || count.value > 30_000) return false;
  if (value === null || typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (typeof value === "string") return value.length <= 8_000;
  if (Array.isArray(value)) return value.length <= 10_000 && value.every((item) => safeTree(item, depth + 1, count));
  if (!isRecord(value)) return false;
  return Object.entries(value).every(([key, item]) => !["__proto__", "prototype", "constructor"].includes(key) && key.length <= 160 && safeTree(item, depth + 1, count));
}
function validateParameters(metadata: IndicatorMetadata, source: Readonly<Record<string, unknown>>): Readonly<Record<string, unknown>> {
  const allowed = new Set(metadata.parameters.map((item) => item.name));
  for (const key of Object.keys(source)) if (!allowed.has(key)) throw new Error("Unknown parameter “" + key + "” for " + metadata.name + ".");
  const output: Record<string, unknown> = {};
  for (const parameter of metadata.parameters) {
    const value = source[parameter.name] ?? parameter.defaultValue;
    if (value === undefined && parameter.required) throw new Error("Parameter “" + parameter.name + "” is required.");
    if (value === undefined) continue;
    if (parameter.type === "boolean" && typeof value !== "boolean") throw new Error(parameter.name + " must be Boolean.");
    if ((parameter.type === "integer" || parameter.type === "number") && (typeof value !== "number" || !Number.isFinite(value) || (parameter.type === "integer" && !Number.isInteger(value)) || (parameter.min !== undefined && value < parameter.min) || (parameter.max !== undefined && value > parameter.max))) throw new Error(parameter.name + " is outside its supported numeric range.");
    if ((parameter.type === "enum" || parameter.type === "string") && (typeof value !== "string" || (parameter.values !== undefined && !parameter.values.includes(value)))) throw new Error(parameter.name + " is not a supported selection.");
    output[parameter.name] = value;
  }
  return output;
}
function defaultParameters(metadata: IndicatorMetadata): Readonly<Record<string, unknown>> {
  const output: Record<string, unknown> = {};
  for (const parameter of metadata.parameters) {
    if (parameter.defaultValue !== undefined) output[parameter.name] = parameter.defaultValue;
    else if (parameter.type === "boolean") output[parameter.name] = false;
    else if (parameter.type === "integer" || parameter.type === "number") output[parameter.name] = Math.max(parameter.min ?? 1, 14);
    else output[parameter.name] = parameter.values?.[0] ?? "";
  }
  return output;
}
function parseConfig(text: string): PlaygroundConfig {
  if (text.length > 256_000) throw new Error("Configuration is larger than 256 KB.");
  const parsed: unknown = JSON.parse(text);
  if (!safeTree(parsed) || !isRecord(parsed) || (parsed.schemaVersion !== 1 && parsed.schemaVersion !== 2)) throw new Error("Unsupported or unsafe Playground configuration.");
  const value: Record<string, unknown> = { ...parsed, candleCount: parsed.candleCount ?? 150, autoSize: parsed.autoSize ?? true, chartWidth: parsed.chartWidth ?? 960, chartHeight: parsed.chartHeight ?? 460, timeZone: parsed.timeZone ?? "UTC", crosshair: parsed.crosshair ?? true, lineWidth: parsed.lineWidth ?? 2 };
  if (!styles.includes(value.style as ExperimentalChartStyleId) || typeof value.dataset !== "string" || !datasets.includes(value.dataset)) throw new Error("Series style or dataset is unsupported.");
  if (!profiles.includes(value.profile as DataProfile) || typeof value.timeframe !== "string" || !frames.includes(value.timeframe)) throw new Error("Market profile or timeframe is invalid.");
  if (typeof value.candleCount !== "number" || !candleCounts.includes(value.candleCount as CandleCount)) throw new Error("Dataset size is invalid.");
  if (typeof value.autoSize !== "boolean" || typeof value.chartWidth !== "number" || !Number.isInteger(value.chartWidth) || value.chartWidth < 320 || value.chartWidth > 1_920 || typeof value.chartHeight !== "number" || !Number.isInteger(value.chartHeight) || value.chartHeight < 240 || value.chartHeight > 900) throw new Error("Chart dimensions are outside the supported range.");
  if (!["linear", "logarithmic", "percentage", "indexed"].includes(String(value.priceScale))) throw new Error("Price scale is invalid.");
  if (typeof value.direction !== "string" || !["ltr", "rtl"].includes(value.direction) || typeof value.locale !== "string" || value.locale.length > 32 || typeof value.timeZone !== "string" || value.timeZone.length > 64 || typeof value.crosshair !== "boolean" || typeof value.lineWidth !== "number" || !Number.isFinite(value.lineWidth) || value.lineWidth < 1 || value.lineWidth > 6 || typeof value.volume !== "boolean") throw new Error("Presentation settings are invalid.");
  if (!isRecord(value.colors)) throw new Error("Color settings are invalid.");
  const colorRecord = value.colors;
  if (!["up", "down", "line", "background", "grid"].every((key) => typeof colorRecord[key] === "string" && /^#[0-9a-f]{6}$/i.test(colorRecord[key]))) throw new Error("Colors must be six-digit hexadecimal values.");
  if (!Array.isArray(value.indicators) || value.indicators.length > 100) throw new Error("Indicator configuration is too large.");
  const ids = new Set<string>();
  const chosen = value.indicators.map((item) => {
    if (!isRecord(item) || typeof item.instanceId !== "string" || item.instanceId.length > 100 || ids.has(item.instanceId) || typeof item.id !== "string" || !registry.has(item.id)) throw new Error("An indicator has unknown or duplicate identity.");
    ids.add(item.instanceId);
    if ((item.pane !== "overlay" && item.pane !== "new") || !isRecord(item.parameters) || typeof item.color !== "string" || !/^#[0-9a-f]{6}$/i.test(item.color) || typeof item.visible !== "boolean") throw new Error("Indicator settings are invalid.");
    const metadata = catalog.find((entry) => entry.id === item.id);
    if (metadata === undefined) throw new Error("Indicator metadata is unavailable.");
    return { instanceId: item.instanceId, id: item.id, pane: item.pane as IndicatorChoice["pane"], parameters: validateParameters(metadata, item.parameters), color: item.color, visible: item.visible };
  });
  if (!isRecord(value.drawings) || value.drawings.version !== 1 || !Array.isArray(value.drawings.drawings) || value.drawings.drawings.length > 500) throw new Error("Drawing document is invalid or too large.");
  const experimentalFinancialSettings = parseFinancialSettings(value.experimentalFinancialSettings);
  const styleSettings = parseStyleSettings(value.styleSettings);
  let replay: PlaygroundConfig["replay"];
  if (value.replay !== undefined) {
    if (!isRecord(value.replay) || Object.keys(value.replay).some((key) => key !== "sourceTimestamp" && key !== "paused") || typeof value.replay.sourceTimestamp !== "number" || !Number.isSafeInteger(value.replay.sourceTimestamp) || value.replay.sourceTimestamp < 0 || (value.replay.paused !== undefined && value.replay.paused !== true)) throw new Error("Saved replay state must contain a source timestamp and remain paused.");
    replay = { sourceTimestamp: Number(value.replay.sourceTimestamp), paused: true };
  }
  try { new Intl.DateTimeFormat(value.locale, { timeZone: value.timeZone }); } catch { throw new Error("Locale or time zone is not recognized by this browser."); }
  return { schemaVersion: 2, style: value.style as ExperimentalChartStyleId, dataset: value.dataset, profile: value.profile as DataProfile, timeframe: value.timeframe, candleCount: value.candleCount as CandleCount, autoSize: value.autoSize, chartWidth: value.chartWidth, chartHeight: value.chartHeight, priceScale: value.priceScale as PlaygroundConfig["priceScale"], direction: value.direction as "ltr" | "rtl", locale: value.locale, timeZone: value.timeZone, crosshair: value.crosshair, lineWidth: value.lineWidth, volume: value.volume, colors: value.colors as PlaygroundConfig["colors"], indicators: chosen, drawings: value.drawings as PlaygroundConfig["drawings"], experimentalFinancialSettings, styleSettings, ...(replay === undefined ? {} : { replay }) };
}

function parseStyleSettings(input: unknown): PlaygroundConfig["styleSettings"] {
  if (input === undefined) return {};
  if (!isRecord(input)) throw new Error("Chart style settings must be an object.");
  const output: Partial<Record<ExperimentalChartStyleId, Readonly<Record<string, ChartStyleSettingValue>>>> = {};
  for (const [style, value] of Object.entries(input)) {
    if (!styles.includes(style as ExperimentalChartStyleId) || !isRecord(value)) throw new Error("Chart style settings contain an unknown style or invalid object.");
    output[style as ExperimentalChartStyleId] = validateChartStyleSettings(style as ExperimentalChartStyleId, value);
  }
  return output;
}

function parseFinancialSettings(input: unknown): FinancialSettingsV1 {
  if (input === undefined) return defaultFinancialSettings;
  if (!isRecord(input) || (input.version !== 1 && input.version !== 2) || !isRecord(input.renko) || !isRecord(input.kagi) || !isRecord(input.lineBreak) || !isRecord(input.pointAndFigure) || !isRecord(input.rangeBars)) throw new Error("Experimental financial settings use an unsupported version or shape.");
  const renko = input.renko;
  const kagi = input.kagi;
  const lineBreak = input.lineBreak;
  const pointAndFigure = input.pointAndFigure;
  const rangeBars = input.rangeBars;
  const sizeMode = renko.sizeMode ?? "fixed";
  const atrPeriod = renko.atrPeriod ?? 14;
  if (typeof renko.brickSize !== "number" || !Number.isFinite(renko.brickSize) || renko.brickSize <= 0 || (sizeMode !== "fixed" && sizeMode !== "atr") || typeof atrPeriod !== "number" || !Number.isInteger(atrPeriod) || atrPeriod < 1 || atrPeriod > 500 || (renko.reversalBricks !== 1 && renko.reversalBricks !== 2) || typeof renko.showDeveloping !== "boolean") throw new Error("Renko settings are invalid.");
  if (typeof kagi.reversal !== "number" || !Number.isFinite(kagi.reversal) || kagi.reversal <= 0 || (kagi.reversalMode !== "absolute" && kagi.reversalMode !== "percent") || (kagi.reversalMode === "percent" && kagi.reversal > 100)) throw new Error("Kagi settings are invalid.");
  if (typeof lineBreak.lineCount !== "number" || !Number.isInteger(lineBreak.lineCount) || lineBreak.lineCount < 1 || lineBreak.lineCount > 10_000 || (lineBreak.showDeveloping !== undefined && typeof lineBreak.showDeveloping !== "boolean")) throw new Error("Line Break settings are invalid.");
  if (typeof pointAndFigure.boxSize !== "number" || !Number.isFinite(pointAndFigure.boxSize) || pointAndFigure.boxSize <= 0 || typeof pointAndFigure.reversalBoxes !== "number" || !Number.isInteger(pointAndFigure.reversalBoxes) || pointAndFigure.reversalBoxes < 1 || pointAndFigure.reversalBoxes > 100_000) throw new Error("Point and Figure settings are invalid.");
  if (typeof rangeBars.range !== "number" || !Number.isFinite(rangeBars.range) || rangeBars.range <= 0 || typeof rangeBars.showDeveloping !== "boolean") throw new Error("Range Bars settings are invalid.");
  return { version: 2, renko: { brickSize: renko.brickSize, sizeMode, atrPeriod, reversalBricks: renko.reversalBricks, showDeveloping: renko.showDeveloping }, kagi: { reversal: kagi.reversal, reversalMode: kagi.reversalMode }, lineBreak: { lineCount: lineBreak.lineCount, showDeveloping: typeof lineBreak.showDeveloping === "boolean" ? lineBreak.showDeveloping : true }, pointAndFigure: { boxSize: pointAndFigure.boxSize, reversalBoxes: pointAndFigure.reversalBoxes }, rangeBars: { range: rangeBars.range, showDeveloping: rangeBars.showDeveloping } };
}
function initialConfig(theme: "light" | "dark", direction: "ltr" | "rtl", locale: SiteLocale): { readonly value: PlaygroundConfig; readonly issue: string } {
  const fallback = defaultConfig(theme, direction, locale);
  if (typeof window === "undefined") return { value: fallback, issue: "" };
  try {
    const shared = new URLSearchParams(window.location.search).get("config");
    if (shared !== null) {
      if (shared.length > 5_500) throw new Error("Shared configuration exceeds the URL size limit.");
      const bytes = Uint8Array.from(atob(shared), (character) => character.charCodeAt(0));
      return { value: parseConfig(new TextDecoder().decode(bytes)), issue: "" };
    }
    const selectedStyle = new URLSearchParams(window.location.search).get("style");
    if (selectedStyle !== null && styles.includes(selectedStyle as ExperimentalChartStyleId)) return { value: { ...fallback, style: selectedStyle as ExperimentalChartStyleId }, issue: "" };
    const saved = window.localStorage.getItem("openkline-playground-config-v2") ?? window.localStorage.getItem("openkline-playground-config-v1");
    return saved === null ? { value: fallback, issue: "" } : { value: parseConfig(saved), issue: "" };
  } catch (reason) {
    const details = reason instanceof Error ? reason.message : String(reason);
    return { value: fallback, issue: "The saved or shared configuration was rejected. Your saved document was left untouched. " + details };
  }
}
function dataFor(config: PlaygroundConfig, count: number = config.candleCount): Candle[] {
  if (config.profile === "empty") return [];
  const base = fixtureCandles(config.dataset === datasets[1] ? 231 : config.dataset === datasets[2] ? 911 : 105, count, config.profile);
  const multiplier = config.dataset === datasets[1] ? 18.7 : config.dataset === datasets[2] ? 0.013 : 1;
  const duration: Record<string, number> = { "1m": 60_000, "5m": 300_000, "15m": 900_000, "1h": 3_600_000, "1d": 86_400_000 };
  return base.map((bar, index) => ({ ...bar, time: Date.UTC(2025, 0, 3) + index * (duration[config.timeframe] ?? 3_600_000) + (config.profile === "sparse" && index > 0 && index % 20 === 0 ? (duration[config.timeframe] ?? 3_600_000) * 2 : 0), open: bar.open * multiplier, high: bar.high * multiplier, low: bar.low * multiplier, close: bar.close * multiplier }));
}
function dataPreparationKey(config: PlaygroundConfig): string { return [config.candleCount, config.dataset, config.profile, config.timeframe].join("|"); }
function measureLargeDataStage<T>(name: string, action: () => T): T {
  const start = performance.now();
  try { return action(); }
  finally { performance.measure("openkline.largeData." + name, { start, duration: performance.now() - start }); }
}
function codeFor(config: PlaygroundConfig, framework: Framework): string {
  const options = JSON.stringify({ autoSize: config.autoSize, width: config.chartWidth, height: config.chartHeight, theme: { background: config.colors.background, grid: config.colors.grid }, direction: config.direction, locale: config.locale, timeZone: config.timeZone, interaction: { crosshair: config.crosshair }, priceScale: { mode: config.priceScale, axisPosition: config.direction === "rtl" ? "right" : "left" } }, null, 2);
  const experimental = styleCatalog.find((item) => item.id === config.style)?.experimental ?? false;
  const synthetic = usesSyntheticDisplay(config);
  const method = config.style === "hollow-candlestick" ? "addHollowCandlestickSeries" : config.style === "heikin-ashi" ? "addHeikinAshiSeries" : config.style === "ohlc" ? "addOhlcSeries" : "add" + config.style[0]!.toUpperCase() + config.style.slice(1) + "Series";
  const fixture = "const candles = " + JSON.stringify(dataFor(config, 150), null, 2) + ";";
  const imports = "import { createChart } from \"openkline\";" + (experimental && !synthetic ? "\nimport { createExperimentalChartStyleController } from \"openkline/experimental/chart-styles\";" : "") + (synthetic && config.style === "equivolume" ? "\nimport { createTimeAlignedFinancialResult, equivolumeWidths } from \"openkline/experimental/financial-display-domain\";\nimport { SyntheticFinancialChart } from \"openkline/experimental/synthetic-financial-chart\";" : synthetic ? "\nimport { FinancialTransformationEngine } from \"openkline/experimental/financial-transformations\";\nimport { SyntheticFinancialChart } from \"openkline/experimental/synthetic-financial-chart\";" : "");
  function chartLines(chart: string, host: string, indentation = "", creation = "const " + chart + " = createChart(" + host + ", " + options + ");", presentationTarget = "const presentation"): string[] {
    let lines: string[];
    if (synthetic) {
      const target = presentationTarget === "const presentation" ? "const syntheticView" : presentationTarget === "presentation" ? "syntheticView" : presentationTarget === "this.presentation" ? "this.syntheticView" : presentationTarget;
      const createData = config.style === "equivolume" ? "const result = createTimeAlignedFinancialResult(candles); const widths = equivolumeWidths(result, candles); display.setData(result, candles); display.setWidths(widths);" : "const transformation = new FinancialTransformationEngine(" + JSON.stringify(financialSettingsFor(config)) + "); transformation.setData(candles); display.setData(transformation.getResult(), candles);";
      const release = config.style === "equivolume" ? "display.destroy();" : "display.destroy(); transformation.dispose();";
      lines = [indentation + creation, indentation + target + " = (() => { " + (config.style === "equivolume" ? "const display = new SyntheticFinancialChart(" + host + ", { locale: " + JSON.stringify(config.locale) + ", timeZone: " + JSON.stringify(config.timeZone) + " }); " + createData : "const transformation = new FinancialTransformationEngine(" + JSON.stringify(financialSettingsFor(config)) + "); transformation.setData(candles); const display = new SyntheticFinancialChart(" + host + ", { locale: " + JSON.stringify(config.locale) + ", timeZone: " + JSON.stringify(config.timeZone) + " }); display.setData(transformation.getResult(), candles);") + " return { dispose() { " + release + " } }; })();"];
    } else if (experimental) {
      const presentationName = presentationTarget === "const presentation" ? "presentation" : presentationTarget;
      lines = [indentation + creation, indentation + presentationTarget + " = createExperimentalChartStyleController(" + chart + ", candles);", indentation + presentationName + ".setStyle(" + JSON.stringify(config.style) + ", { lineWidth: " + config.lineWidth + ", color: " + JSON.stringify(config.colors.line) + ", upColor: " + JSON.stringify(config.colors.up) + ", downColor: " + JSON.stringify(config.colors.down) + " });"];
    } else lines = [indentation + creation, indentation + "const series = " + chart + "." + method + "({ title: " + JSON.stringify(config.dataset + " · simulated") + ", style: { color: " + JSON.stringify(config.colors.line) + ", lineWidth: " + config.lineWidth + ", upColor: " + JSON.stringify(config.colors.up) + ", downColor: " + JSON.stringify(config.colors.down) + " } });", indentation + "series.setData(candles);"];
    if (config.volume && config.style !== "volume") lines.push(indentation + "const volume = " + chart + ".addVolumeSeries({ id: \"docs-volume\", title: \"Volume\" });", indentation + "volume.setData(candles.map((bar) => ({ time: bar.time, value: bar.volume ?? 0 }))); ");
    for (const item of config.indicators) lines.push(indentation + chart + ".addIndicator(" + JSON.stringify(item.id) + ", { id: " + JSON.stringify(item.instanceId) + ", pane: " + (item.pane === "new" ? "\"new\"" : "undefined") + ", parameters: " + JSON.stringify(item.parameters) + " });");
    if (config.drawings.drawings.length > 0) lines.push(indentation + chart + ".restoreDrawings(" + JSON.stringify(config.drawings) + ");");
    return lines;
  }
  const cleanup = synthetic ? " syntheticView.dispose();" : experimental ? " presentation.dispose();" : "";
  if (framework === "javascript" || framework === "typescript") return [imports, "", "// Add <div id=\"chart\" style=\"width:100%;height:420px\"></div> to your HTML.", fixture, "const host = document.querySelector(\"#chart\");", "if (!(host instanceof HTMLElement)) throw new Error(\"Chart host is missing\");", ...chartLines("chart", "host").map((line, index) => index === 0 && framework === "typescript" ? line.replace("const chart =", "const chart: ReturnType<typeof createChart> =") : line), "// Call " + (synthetic ? "display.destroy(); transformation.dispose(); and " : experimental ? "presentation.dispose(); then " : "") + "chart.destroy() when this view is removed."].join("\n");
  if (framework === "react") return ["\"use client\";", "import { useEffect, useRef } from \"react\";", imports, "", "export function ChartView() {", "  const host = useRef<HTMLDivElement>(null);", "  useEffect(() => {", "    if (!host.current) return;", "    " + fixture, ...chartLines("chart", "host.current", "    "), "    return () => {" + cleanup + " chart.destroy(); };", "  }, []);", "  return <div ref={host} style={{ width: \"100%\", height: 420 }} />;", "}"].join("\n");
  if (framework === "next") return ["\"use client\";", "import { useEffect, useRef } from \"react\";", imports, "export default function ChartClient() {", "  const host = useRef<HTMLDivElement>(null);", "  useEffect(() => { if (!host.current) return; " + fixture, ...chartLines("chart", "host.current", "    "), "    return () => {" + cleanup + " chart.destroy(); }; }, []);", "  return <div ref={host} style={{ width: \"100%\", height: 420 }} />;", "}", "// Keep this component client-side; render its surrounding page on the server."].join("\n");
  const vueImports = "import { onMounted, onBeforeUnmount, shallowRef } from \"vue\";";
  if (framework === "vue" || framework === "nuxt") return ["<script setup lang=\"ts\">", vueImports, imports, "const host = shallowRef<HTMLElement | null>(null);", "let chart: ReturnType<typeof createChart> | null = null;", ...(experimental && !synthetic ? ["let presentation: ReturnType<typeof createExperimentalChartStyleController> | null = null;"] : []), ...(synthetic ? ["let syntheticView: { dispose(): void } | null = null;"] : []), "onMounted(() => { if (!host.value) return; " + fixture, ...chartLines("instance", "host.value", "  ", "const instance = createChart(host.value, " + options + ");", "presentation"), "  chart = instance;", "});", "onBeforeUnmount(() => {" + (synthetic ? " syntheticView?.dispose(); syntheticView = null;" : experimental ? " presentation?.dispose();" : "") + " chart?.destroy(); chart = null; });", "</script>", "<template><div ref=\"host\" style=\"width:100%;height:420px\" /></template>", framework === "nuxt" ? "<!-- Use in a client-only component or wrap the host with ClientOnly. -->" : ""].join("\n");
  if (framework === "svelte") return ["<script lang=\"ts\">", "import { onMount } from \"svelte\";", imports, "let host: HTMLDivElement;", "onMount(() => { " + fixture, ...chartLines("chart", "host", "  "), "  return () => {" + cleanup + " chart.destroy(); };", "});", "</script>", "<div bind:this={host} style=\"width:100%;height:420px\"></div>"].join("\n");
  return ["import { AfterViewInit, Component, ElementRef, OnDestroy, ViewChild } from \"@angular/core\";", imports, "@Component({ selector: \"app-chart\", template: '<div #host style=\"width:100%;height:420px\"></div>' })", "export class ChartViewComponent implements AfterViewInit, OnDestroy {", "  @ViewChild(\"host\") host!: ElementRef<HTMLDivElement>;", "  private chart: ReturnType<typeof createChart> | null = null;", ...(experimental && !synthetic ? ["  private presentation: ReturnType<typeof createExperimentalChartStyleController> | null = null;"] : []), ...(synthetic ? ["  private syntheticView: { dispose(): void } | null = null;"] : []), "  ngAfterViewInit(): void { " + fixture, ...chartLines("instance", "this.host.nativeElement", "    ", "const instance = (this.chart = createChart(this.host.nativeElement, " + options + "));", "this.presentation"), "  }", "  ngOnDestroy(): void {" + (synthetic ? " this.syntheticView?.dispose(); this.syntheticView = null;" : experimental ? " this.presentation?.dispose();" : "") + " this.chart?.destroy(); this.chart = null; }", "}"].join("\n");
}

function Field({ label, value, options, onChange, optionLabel }: { readonly label: string; readonly value: string; readonly options: readonly string[]; readonly onChange: (value: string) => void; readonly optionLabel?: (value: string) => string }): JSX.Element {
  return <label className="control-field"><span>{label}</span><select value={value} onChange={(event) => onChange(event.target.value)}>{options.map((item) => <option key={item} value={item}>{optionLabel?.(item) ?? item}</option>)}</select></label>;
}

export default function Playground({ theme, direction, locale }: { readonly theme: "light" | "dark"; readonly direction: "ltr" | "rtl"; readonly locale: SiteLocale }): JSX.Element {
  const [initial] = useState(() => initialConfig(theme, direction, locale));
  const [config, setConfig] = useState<PlaygroundConfig>(initial.value);
  const latestConfigRef = useRef(config);
  latestConfigRef.current = config;
  const [persistReady, setPersistReady] = useState(initial.issue.length === 0);
  const [section, setSection] = useState<"chart" | "data" | "indicators" | "drawings">("chart");
  const [mobilePanel, setMobilePanel] = useState<"preview" | "settings" | "code">("settings");
  const [framework, setFramework] = useState<Framework>("typescript");
  const [indicatorSearch, setIndicatorSearch] = useState("");
  const [indicatorCategory, setIndicatorCategory] = useState("all");
  const [drawingSearch, setDrawingSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [favorites, setFavorites] = useState<string[]>(() => { try { const value: unknown = JSON.parse(localStorage.getItem("openkline-playground-favorites") ?? "[]"); return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && drawings.some((tool) => tool.type === item)).slice(0, 96) : []; } catch { return []; } });
  const [recent, setRecent] = useState<string[]>([]);
  const [snap, setSnap] = useState<"none" | "weak" | "strong" | "visible-ohlc" | "indicator">("none");
  const [error, setError] = useState(initial.issue);
  const [notice, setNotice] = useState("");
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [replaySpeed, setReplaySpeed] = useState(1);
  const [replayStatus, setReplayStatus] = useState<ReplayStatus>({ state: "idle", currentIndex: null, currentTimestamp: null, totalBars: 0, speed: 1 });
  const [revision, setRevision] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [clearConfirm, setClearConfirm] = useState(false);
  const [leftWidth, setLeftWidth] = useState(280);
  const [largeLoad, setLargeLoad] = useState<LargeLoadState>({ phase: "idle", completed: 0, total: 0, detail: "" });
  const [retryPreparation, setRetryPreparation] = useState(0);
  const [preparedMillion, setPreparedMillion] = useState<PreparedMillionData>(() => ({ key: initial.value.candleCount === 1_000_000 ? "" : dataPreparationKey(initial.value), data: dataFor({ ...initial.value, candleCount: Math.min(initial.value.candleCount, 100_000) as CandleCount }) }));
  const lastReadyDataRef = useRef(preparedMillion.data);
  const host = useRef<HTMLDivElement>(null);
  const styleSelectorHost = useRef<HTMLDivElement>(null);
  const styleSelectorRef = useRef<ChartStyleSelector | null>(null);
  const chartRef = useRef<Chart | null>(null);
  const replayRef = useRef<ReplayApi | null>(null);
  const replayUnsubscribeRef = useRef<(() => void) | null>(null);
  const styleRef = useRef<ExperimentalChartStyleController | null>(null);
  const syntheticChartRef = useRef<SyntheticFinancialChart | null>(null);
  const transformationEngineRef = useRef<FinancialTransformationEngine | null>(null);
  const transformationSettingsKey = useRef("");
  const syntheticDrawingTool = useRef<DrawingToolDefinition | null>(null);
  const syntheticDrawingPoints = useRef<Array<{ time: number; price: number }>>([]);
  const volumeRef = useRef<ReturnType<Chart["addVolumeSeries"]> | null>(null);
  const indicatorApis = useRef(new Map<string, ChartIndicatorApi>());
  const bars = useRef<Candle[]>([]);
  const timer = useRef<number | null>(null);
  const noticeTimer = useRef<number | null>(null);
  const tick = useRef(0);
  const instanceSequence = useRef(0);
  const importRef = useRef<HTMLInputElement>(null);
  const drawingSnapshotApplied = useRef("");
  const resizeStart = useRef<{ x: number; width: number } | null>(null);
  const requestId = useRef(0);
  const workerRef = useRef<Worker | null>(null);
  const cancelPreparationRef = useRef<(() => void) | null>(null);
  const preinstalledDataRef = useRef<Candle[] | null>(null);
  const preinstalledVolumeDataRef = useRef<Candle[] | null>(null);
  const preparationKey = dataPreparationKey(config);
  const smallData = useMemo(() => config.candleCount === 1_000_000 ? null : dataFor(config), [config.candleCount, config.dataset, config.profile, config.timeframe]);
  if (smallData !== null) lastReadyDataRef.current = smallData;
  const data = smallData ?? (preparedMillion.key === preparationKey ? preparedMillion.data : lastReadyDataRef.current);
  if (smallData === null && preparedMillion.key === preparationKey) lastReadyDataRef.current = preparedMillion.data;
  const generated = useMemo(() => codeFor(config, framework), [config, framework]);
  const indicatorCategories = useMemo(() => [...new Set(catalog.map((item) => item.category ?? "custom"))], []);
  const filteredIndicators = useMemo(() => catalog.filter((item) => (indicatorCategory === "all" || (item.category ?? "custom") === indicatorCategory) && (item.name + " " + item.id + " " + item.description + " " + item.category).toLocaleLowerCase().includes(indicatorSearch.toLocaleLowerCase())), [indicatorCategory, indicatorSearch]);
  const filteredTools = useMemo(() => filterDrawingToolCatalog(drawingPresentation, { group: category as "all" | (typeof drawingPresentation)[number]["group"], query: drawingSearch }), [category, drawingSearch]);
  const drawingRows = useMemo(() => { try { return chartRef.current?.getDrawings() ?? []; } catch { return []; } }, [revision]);
  const liveIndicatorOutputs = useMemo(() => {
    if (data.length > 10_000) return [];
    return config.indicators.flatMap((choice) => {
      try {
        const result = indicatorApis.current.get(choice.instanceId)?.getResult();
        const name = catalog.find((item) => item.id === choice.id)?.name ?? choice.id;
        return (result?.outputs ?? []).map((output) => ({ key: choice.instanceId + ":" + output.id, name, title: output.title, color: choice.color, value: output.points.at(-1)?.value ?? null }));
      } catch { return []; }
    });
  }, [config.indicators, data.length, revision]);
  function patch(value: Partial<PlaygroundConfig>): void { setPersistReady(true); setConfig((old) => ({ ...old, ...value })); setError(""); }
  function cancelLargePreparation(): void { cancelPreparationRef.current?.(); cancelPreparationRef.current = null; }
  function message(value: string): void { setNotice(value); if (noticeTimer.current !== null) clearTimeout(noticeTimer.current); noticeTimer.current = window.setTimeout(() => setNotice(""), 2400); }
  function applyReplayStatus(status: ReplayStatus): void {
    setReplayStatus(status);
    const active = status.state !== "idle" && status.state !== "disposed";
    const currentConfig = latestConfigRef.current;
    if (usesSyntheticDisplay(currentConfig) && syntheticChartRef.current !== null) {
      const sourceCount = active ? status.currentIndex === null ? 0 : status.currentIndex + 1 : bars.current.length;
      const source = active ? bars.current.slice(0, sourceCount) : bars.current;
      let result;
      if (currentConfig.style === "equivolume") result = timeAlignedFinancialData(source).result;
      else if (transformationEngineRef.current !== null) result = transformationEngineRef.current.setReplayPosition(sourceCount);
      if (result !== undefined) {
        syntheticChartRef.current.setData(result, source);
        if (currentConfig.style === "equivolume") syntheticChartRef.current.setWidths(timeAlignedFinancialData(source).widths);
        refreshSyntheticOverlays(active ? status.currentTimestamp ?? undefined : undefined);
      }
    }
    if (active && status.state !== "playing" && status.currentTimestamp !== null) {
      setPersistReady(true);
      setConfig((old) => ({ ...old, replay: { sourceTimestamp: status.currentTimestamp!, paused: true } }));
    } else if (status.state === "idle") {
      setPersistReady(true);
      setConfig((old) => { const { replay: _replay, ...next } = old; return next; });
    }
    setRevision((value) => value + 1);
  }
  function startReplay(index = Math.floor(Math.max(0, bars.current.length - 1) * 0.45)): void {
    const chart = chartRef.current;
    if (chart === null || bars.current.length === 0 || replayRef.current !== null) return;
    const source = bars.current;
    const position = Math.max(0, Math.min(source.length - 1, Math.floor(index)));
    try {
      const replay = chart.createReplay({ source, startAt: source[position]!.time, speed: replaySpeed });
      replayRef.current = replay;
      replayUnsubscribeRef.current = replay.subscribe((status) => { if (replayRef.current === replay) applyReplayStatus(status); });
      replay.start();
      message("Source-bar replay started in paused-ready state.");
    } catch (reason) { replayRef.current = null; setError("Replay could not start: " + (reason instanceof Error ? reason.message : String(reason))); }
  }
  function stopReplay(): void {
    const replay = replayRef.current;
    if (replay === null) return;
    try { replay.exit(); }
    catch (reason) { setError("Replay exit failed: " + (reason instanceof Error ? reason.message : String(reason))); }
    finally {
      replayUnsubscribeRef.current?.(); replayUnsubscribeRef.current = null;
      replay.dispose(); replayRef.current = null;
      setReplayStatus({ state: "idle", currentIndex: null, currentTimestamp: null, totalBars: bars.current.length, speed: replaySpeed });
      setPersistReady(true);
      setConfig((old) => { const { replay: _replay, ...next } = old; return next; });
    }
  }
  function replayCommand(command: "play" | "pause" | "back" | "forward" | "restart" | "exit"): void {
    try {
      if (command === "exit") { stopReplay(); return; }
      if (command === "restart") { if (replayRef.current === null) startReplay(0); else replayRef.current.reset(); return; }
      if (replayRef.current === null) startReplay();
      const replay = replayRef.current;
      if (replay === null) return;
      if (command === "back") replay.stepBackward();
      else if (command === "forward") replay.stepForward();
      else if (command === "pause") {
        if (replay.getStatus().state === "ready") replay.play();
        replay.pause();
      } else if (replay.getStatus().state === "paused") replay.resume();
      else replay.play();
    } catch (reason) { setError("Replay command failed: " + (reason instanceof Error ? reason.message : String(reason))); }
  }
  function refreshDrawings(): void {
    try { const value = chartRef.current?.serializeDrawings(); if (value !== undefined) { const json = JSON.stringify(value); if (json !== drawingSnapshotApplied.current) { drawingSnapshotApplied.current = json; setPersistReady(true); setConfig((old) => ({ ...old, drawings: value })); } } } catch { /* disposal can race a selection event */ }
    refreshSyntheticOverlays();
    setRevision((value) => value + 1);
  }
  function refreshSyntheticOverlays(visibleUntilTime?: number): void {
    const synthetic = syntheticChartRef.current;
    const chart = chartRef.current;
    if (synthetic === null || chart === null) return;
    const replayStatusNow = replayRef.current?.getStatus();
    const replayActive = replayStatusNow !== undefined && replayStatusNow.state !== "idle" && replayStatusNow.state !== "disposed";
    const cutoff = visibleUntilTime ?? (replayActive ? replayStatusNow.currentTimestamp ?? Number.NEGATIVE_INFINITY : undefined);
    const lines: SyntheticFinancialIndicatorLine[] = [];
    for (const choice of config.indicators) {
      if (!choice.visible) continue;
      try {
        const result = indicatorApis.current.get(choice.instanceId)?.getResult();
        for (const output of result?.outputs ?? []) lines.push({ id: choice.instanceId + ":" + output.id, title: output.title, color: choice.color, ...(cutoff === undefined ? {} : { visibleUntilTime: cutoff }), points: output.points.map((point) => ({ time: point.time, value: point.value })) });
      } catch { /* Core owns indicator validation and disposal */ }
    }
    synthetic.setIndicators(lines);
    try { synthetic.setDrawings(chart.getDrawings().filter((drawing) => cutoff === undefined || drawing.points.every((point) => point.time <= cutoff)).map((drawing) => ({ id: drawing.id, type: drawing.type, points: drawing.points, ...(drawing.style.color === undefined ? {} : { color: drawing.style.color }), ...(drawing.style.lineWidth === undefined ? {} : { lineWidth: drawing.style.lineWidth }), ...(drawing.style.visible === undefined ? {} : { visible: drawing.style.visible }) }))); } catch { /* disposal can race an overlay update */ }
  }
  function finishSyntheticDrawing(): void {
    const tool = syntheticDrawingTool.current;
    const chart = chartRef.current;
    if (tool === null || chart === null || syntheticDrawingPoints.current.length < tool.minPoints) return;
    try {
      chart.addDrawing(tool.type, { points: syntheticDrawingPoints.current, ...(tool.anchorCreation === "text" ? { text: "Note" } : {}) });
      syntheticDrawingPoints.current = [];
      refreshSyntheticOverlays();
      if (chart.getDrawingWorkspaceState().keepDrawing !== true) syntheticDrawingTool.current = null;
      message((tool.name ?? tool.type) + " added");
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
  }
  function syntheticDrawingAnchor(anchor: { readonly sourceIndex: number; readonly time: number; readonly price: number }): void {
    const tool = syntheticDrawingTool.current;
    if (tool === null) return;
    syntheticDrawingPoints.current.push({ time: anchor.time, price: anchor.price });
    if (syntheticDrawingPoints.current.length >= tool.maxPoints || tool.anchorCreation === "text") finishSyntheticDrawing();
  }
  function cancelSyntheticDrawing(): void { syntheticDrawingPoints.current = []; syntheticDrawingTool.current = null; }
  function syntheticChartOptions(nextConfig: PlaygroundConfig): ConstructorParameters<typeof SyntheticFinancialChart>[1] {
    return { locale: nextConfig.locale, timeZone: nextConfig.timeZone, theme: { background: nextConfig.colors.background, grid: nextConfig.colors.grid, text: theme === "dark" ? "#a9b5c3" : "#536171", upColor: nextConfig.colors.up, downColor: nextConfig.colors.down }, onDrawingSelect: (id) => chartRef.current?.selectDrawing(id), onDrawingAnchor: syntheticDrawingAnchor, onDrawingFinish: finishSyntheticDrawing, onDrawingCancel: cancelSyntheticDrawing };
  }
  function replacePriceSeries(nextData: readonly Candle[], nextConfig = config): void {
    const chart = chartRef.current;
    if (chart === null) return;
    if (styleRef.current === null) styleRef.current = createExperimentalChartStyleController(chart, nextData, { idPrefix: "docs-price" });
    else styleRef.current.setData(nextData);
    const settings = financialSettingsFor(nextConfig);
    if (usesSyntheticDisplay(nextConfig)) {
      styleRef.current.setStyle("candlestick", { lineWidth: nextConfig.lineWidth, color: nextConfig.colors.line, upColor: nextConfig.colors.up, downColor: nextConfig.colors.down });
      let result;
      if (settings !== null) {
        if (transformationEngineRef.current === null) transformationEngineRef.current = new FinancialTransformationEngine(settings);
        else transformationEngineRef.current.setSettings(settings);
        transformationSettingsKey.current = JSON.stringify(settings);
        result = transformationEngineRef.current.setData(nextData);
      } else {
        transformationEngineRef.current?.dispose(); transformationEngineRef.current = null; transformationSettingsKey.current = "";
        result = timeAlignedFinancialData(nextData).result;
      }
      if (syntheticChartRef.current === null && host.current !== null) syntheticChartRef.current = new SyntheticFinancialChart(host.current, syntheticChartOptions(nextConfig));
      syntheticChartRef.current?.setData(result, nextData);
      if (nextConfig.style === "equivolume") syntheticChartRef.current?.setWidths(timeAlignedFinancialData(nextData).widths);
      syntheticChartRef.current?.setDrawings(chart.getDrawings().map((drawing) => ({ id: drawing.id, type: drawing.type, points: drawing.points, ...(drawing.style.color === undefined ? {} : { color: drawing.style.color }), ...(drawing.style.lineWidth === undefined ? {} : { lineWidth: drawing.style.lineWidth }), ...(drawing.style.visible === undefined ? {} : { visible: drawing.style.visible }) })));
      host.current?.classList.add("synthetic-financial-active");
      return;
    }
    syntheticChartRef.current?.destroy(); syntheticChartRef.current = null;
    transformationEngineRef.current?.dispose(); transformationEngineRef.current = null;
    transformationSettingsKey.current = "";
    host.current?.classList.remove("synthetic-financial-active");
    styleRef.current.setStyle(nextConfig.style, { lineWidth: nextConfig.lineWidth, color: nextConfig.colors.line, upColor: nextConfig.colors.up, downColor: nextConfig.colors.down, hollowUpColor: nextConfig.colors.up, fillColor: nextConfig.colors.line, fillOpacity: 0.2 });
  }
  function addIndicator(meta: IndicatorMetadata): void {
    const choice: IndicatorChoice = { instanceId: "play-" + meta.id.toLowerCase() + "-" + (++instanceSequence.current).toString(36), id: meta.id, pane: meta.overlay ? "overlay" : "new", parameters: defaultParameters(meta), color: palette[config.indicators.length % palette.length] ?? "#4d9cfa", visible: true };
    patch({ indicators: [...config.indicators, choice] }); setEditing(choice.instanceId);
  }
  function updateIndicator(id: string, value: Partial<IndicatorChoice>): void { patch({ indicators: config.indicators.map((item) => item.instanceId === id ? { ...item, ...value } : item) }); }
  function pickDrawing(tool: DrawingToolDefinition): void { try { if (syntheticChartRef.current !== null) { syntheticDrawingTool.current = tool; syntheticDrawingPoints.current = []; } else chartRef.current?.startDrawing(tool.type, { snap, keepActive: false }); setRecent((old) => [tool.type, ...old.filter((item) => item !== tool.type)].slice(0, 5)); message((tool.name ?? tool.type) + " selected · place it on the chart"); } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); } }
  function exportConfig(): void { try { const value = { ...config, drawings: chartRef.current?.serializeDrawings() ?? config.drawings }; const blob = new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }); const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = "openkline-playground-v2.json"; link.click(); URL.revokeObjectURL(url); } catch (reason) { setError("Export failed: " + (reason instanceof Error ? reason.message : String(reason))); } }
  function importConfig(text: string): void { try { const value = parseConfig(text); if (replayRef.current !== null) stopReplay(); setPersistReady(true); setConfig(value); drawingSnapshotApplied.current = ""; setError(""); message("Configuration imported and validated."); } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); } }
  async function share(): Promise<void> { try { const text = JSON.stringify({ ...config, drawings: { version: 1, drawings: [] } }); const bytes = new TextEncoder().encode(text); if (bytes.length > 4_000) throw new Error("Configuration is too large for a share URL. Export JSON instead."); const encoded = btoa(String.fromCharCode(...bytes)); if (encoded.length > 5_500) throw new Error("Configuration is too large for a share URL. Export JSON instead."); const url = new URL(location.href); url.searchParams.set("config", encoded); history.replaceState(null, "", url); await navigator.clipboard.writeText(url.toString()); message("Share URL copied. Drawings are omitted from this bounded URL."); } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); } }
  async function copyCode(): Promise<void> { try { await navigator.clipboard.writeText(generated); message("Code copied."); } catch { setError("Clipboard unavailable. Select and copy the code manually."); } }
  function downloadCode(): void { const url = URL.createObjectURL(new Blob([generated], { type: "text/plain" })); const link = document.createElement("a"); link.href = url; link.download = "openkline-example." + (framework === "javascript" ? "js" : framework === "react" || framework === "next" ? "tsx" : "ts"); link.click(); URL.revokeObjectURL(url); }

  useEffect(() => {
    if (section !== "chart") return;
    const element = styleSelectorHost.current;
    if (element === null) return;
    const selector = mountChartStyleSelector(element, {
      value: latestConfigRef.current.style,
      settings: selectorSettingsFor(latestConfigRef.current, latestConfigRef.current.style),
      direction: latestConfigRef.current.direction,
      theme,
      storageKey: "openkline-playground-chart-style-preferences-v1",
      onSelect: (style, settings) => {
        setPersistReady(true);
        setError("");
        setConfig((old) => ({ ...configWithStyleSettings(old, style, settings), style }));
      },
      onSettingsChange: (style, settings) => {
        setPersistReady(true);
        setConfig((old) => configWithStyleSettings(old, style, settings));
      },
    });
    styleSelectorRef.current = selector;
    return () => { selector.destroy(); if (styleSelectorRef.current === selector) styleSelectorRef.current = null; };
  }, [section]);
  useEffect(() => {
    const selector = styleSelectorRef.current;
    if (selector === null) return;
    selector.setValue(config.style, selectorSettingsFor(config, config.style));
    selector.setDirection(config.direction);
    selector.setTheme(theme);
  }, [config.direction, config.lineWidth, config.colors, config.style, config.styleSettings, config.experimentalFinancialSettings, theme]);

  useEffect(() => {
    if (config.candleCount !== 1_000_000 || preparedMillion.key === preparationKey) return;
    if (config.profile === "empty") {
      setPreparedMillion({ key: preparationKey, data: [] });
      setLargeLoad({ phase: "ready", completed: 0, total: 0, detail: "Empty profile selected." });
      return;
    }
    const id = ++requestId.current;
    const total = 1_000_000;
    const workerStartedAt = performance.now();
    setLargeLoad({ phase: "generating", completed: 0, total, detail: "Generating deterministic columns in a Worker" });
    const worker = new Worker(new URL("./financial-preparation.worker.ts", import.meta.url), { type: "module" });
    workerRef.current = worker;
    let frame = 0;
    let cancelled = false;
    const cancel = (): void => {
      cancelled = true;
      requestId.current += 1;
      worker.terminate();
      if (frame !== 0) cancelAnimationFrame(frame);
      if (workerRef.current === worker) workerRef.current = null;
      setLargeLoad({ phase: "cancelled", completed: 0, total, detail: "Preparation cancelled. The previous chart data is still available." });
    };
    cancelPreparationRef.current = cancel;
    worker.onerror = (event): void => {
      if (cancelled || id !== requestId.current) return;
      worker.terminate(); workerRef.current = null; cancelPreparationRef.current = null;
      setLargeLoad({ phase: "failed", completed: 0, total, detail: event.message || "The preparation Worker failed." });
    };
    worker.onmessage = (event: MessageEvent<unknown>): void => {
      if (cancelled || id !== requestId.current || typeof event.data !== "object" || event.data === null) return;
      const message = event.data as { readonly id?: number; readonly type?: string; readonly completed?: number; readonly total?: number; readonly columns?: { readonly times: Float64Array; readonly opens: Float64Array; readonly highs: Float64Array; readonly lows: Float64Array; readonly closes: Float64Array; readonly volumes: Uint16Array } };
      if (message.id !== id) return;
      if (message.type === "progress") {
        setLargeLoad({ phase: "generating", completed: message.completed ?? 0, total: message.total ?? total, detail: "Generating deterministic columns in a Worker" });
        return;
      }
      const columns = message.columns;
      if (message.type !== "ready" || columns === undefined) return;
      performance.measure("openkline.largeData.workerPreparation", { start: workerStartedAt, duration: performance.now() - workerStartedAt });
      worker.terminate();
      worker.onmessage = null;
      if (workerRef.current === worker) workerRef.current = null;
      setLargeLoad({ phase: "mapping", completed: 0, total, detail: "Building chart-owned candle objects in responsive chunks" });
      const mappingStartedAt = performance.now();
      const output = new Array<Candle>(total);
      const times = new Array<number>(total);
      const volumePoints = config.volume && config.style !== "volume" ? new Array<{ time: number; value: number; color: string }>(total) : null;
      const volumeTransitions: number[] = [];
      let previousVolumeColor: string | undefined;
      let index = 0;
      const mapChunk = (): void => {
        if (cancelled || id !== requestId.current) return;
        const chunkStartedAt = performance.now();
        try {
          const end = Math.min(total, index + 25_000);
          for (; index < end; index += 1) {
            const time = columns.times[index]!;
            const open = columns.opens[index]!;
            const high = columns.highs[index]!;
            const low = columns.lows[index]!;
            const close = columns.closes[index]!;
            const volume = columns.volumes[index]!;
            if (!Number.isSafeInteger(time) || (index > 0 && time <= output[index - 1]!.time) || ![open, high, low, close].every(Number.isFinite) || high < Math.max(open, close) || low > Math.min(open, close) || high < low || !Number.isFinite(volume) || volume < 0) throw new Error("Worker output failed candle validation at index " + index + ".");
            output[index] = { time, open, high, low, close, volume };
            times[index] = time;
            if (volumePoints !== null) {
              const colors = latestConfigRef.current.colors;
              const color = close >= open ? colors.up : colors.down;
              if (previousVolumeColor !== undefined && color !== previousVolumeColor) volumeTransitions.push(index);
              volumePoints[index] = { time, value: volume, color };
              previousVolumeColor = color;
            }
          }
        } catch (reason) {
          cancelled = true;
          setLargeLoad({ phase: "failed", completed: index, total, detail: reason instanceof Error ? reason.message : String(reason) });
          return;
        }
        performance.measure("openkline.largeData.mappingChunk", { start: chunkStartedAt, duration: performance.now() - chunkStartedAt });
        setLargeLoad({ phase: "mapping", completed: index, total, detail: "Building chart-owned candle objects in responsive chunks" });
        if (index < total) frame = requestAnimationFrame(mapChunk);
        else {
          try {
            performance.measure("openkline.largeData.objectMappingWall", { start: mappingStartedAt, duration: performance.now() - mappingStartedAt });
            setLargeLoad({ phase: "installing", completed: total, total, detail: "Installing the prepared history in the chart" });
            const chart = chartRef.current;
            if (chart === null || styleRef.current === null) throw new Error("The chart was disposed before large history installation.");
            const alignedSeries = volumePoints === null || volumeRef.current === null ? [] : [{ id: volumeRef.current.id, data: volumePoints, styleTransitions: volumeTransitions }];
            measureLargeDataStage("chartOwnedAdoption", () => installPreparedCandleData(chart, output, times, alignedSeries));
            measureLargeDataStage("styleSourceAdoption", () => styleRef.current?.adoptPreparedData(output));
            bars.current = output;
            preinstalledDataRef.current = output;
            if (alignedSeries.length > 0) preinstalledVolumeDataRef.current = output;
            setPreparedMillion({ key: preparationKey, data: output });
            if (cancelPreparationRef.current === cancel) cancelPreparationRef.current = null;
            frame = requestAnimationFrame(() => {
              if (cancelled || id !== requestId.current) return;
              performance.measure("openkline.largeData.timeToFirstUsefulChart", { start: workerStartedAt, duration: performance.now() - workerStartedAt });
              frame = requestAnimationFrame(() => {
                if (cancelled || id !== requestId.current) return;
                performance.measure("openkline.largeData.timeToFullyInteractive", { start: workerStartedAt, duration: performance.now() - workerStartedAt });
                setLargeLoad({ phase: "ready", completed: total, total, detail: "One million candles are ready." });
              });
            });
          } catch (reason) {
            setLargeLoad({ phase: "failed", completed: total, total, detail: reason instanceof Error ? reason.message : String(reason) });
          }
        }
      };
      frame = requestAnimationFrame(mapChunk);
    };
    const seed = config.dataset === datasets[1] ? 231 : config.dataset === datasets[2] ? 911 : 105;
    const multiplier = config.dataset === datasets[1] ? 18.7 : config.dataset === datasets[2] ? 0.013 : 1;
    const interval: Record<string, number> = { "1m": 60_000, "5m": 300_000, "15m": 900_000, "1h": 3_600_000, "1d": 86_400_000 };
    worker.postMessage({ id, count: total, seed, profile: config.profile, multiplier, interval: interval[config.timeframe] ?? 3_600_000 });
    return () => {
      cancelled = true;
      requestId.current += 1;
      worker.terminate();
      if (frame !== 0) cancelAnimationFrame(frame);
      if (workerRef.current === worker) workerRef.current = null;
      if (cancelPreparationRef.current === cancel) cancelPreparationRef.current = null;
    };
  }, [config.candleCount, config.dataset, config.profile, config.style, config.timeframe, config.volume, preparationKey, retryPreparation]);

  useEffect(() => { if (!persistReady) return; try { localStorage.setItem("openkline-playground-config-v2", JSON.stringify(config)); } catch { setNotice("Storage is unavailable. Export JSON to keep this configuration."); } }, [config, persistReady]);
  useEffect(() => { try { localStorage.setItem("openkline-playground-favorites", JSON.stringify(favorites)); } catch { /* favorites are optional */ } }, [favorites]);
  useEffect(() => {
    if (host.current === null) return;
    const chart = createChart(host.current, { autoSize: false, width: host.current.clientWidth, height: host.current.clientHeight || config.chartHeight, theme: { background: config.colors.background, grid: config.colors.grid }, direction: config.direction, locale: config.locale, timeZone: config.timeZone, interaction: { crosshair: config.crosshair }, priceScale: { mode: config.priceScale, axisPosition: config.direction === "rtl" ? "right" : "left" } });
    chartRef.current = chart; bars.current = [...data]; styleRef.current = createExperimentalChartStyleController(chart, data, { idPrefix: "docs-price" }); styleRef.current.setStyle(usesSyntheticDisplay(config) ? "candlestick" : config.style, { lineWidth: config.lineWidth, color: config.colors.line, upColor: config.colors.up, downColor: config.colors.down, hollowUpColor: config.colors.up, fillColor: config.colors.line, fillOpacity: 0.2 });
    setRevision((value) => value + 1);
    const stopSelection = chart.subscribe("drawingSelection", refreshDrawings);
    const stopIndicators = chart.subscribe("indicatorChange", () => setRevision((old) => old + 1));
    if (config.drawings.drawings.length > 0) { try { chart.restoreDrawings(config.drawings); drawingSnapshotApplied.current = JSON.stringify(config.drawings); } catch (reason) { setError("Saved drawings could not be restored: " + (reason instanceof Error ? reason.message : String(reason))); } }
    else drawingSnapshotApplied.current = JSON.stringify(config.drawings);
    return () => { stopSelection(); stopIndicators(); if (timer.current !== null) clearInterval(timer.current); timer.current = null; replayUnsubscribeRef.current?.(); replayUnsubscribeRef.current = null; if (replayRef.current !== null) { try { replayRef.current.exit(); } catch { /* chart teardown still releases replay resources */ } replayRef.current.dispose(); replayRef.current = null; } for (const api of indicatorApis.current.values()) { try { api.remove(); } catch { /* chart teardown releases registered resources */ } } indicatorApis.current.clear(); syntheticChartRef.current?.destroy(); syntheticChartRef.current = null; transformationEngineRef.current?.dispose(); transformationEngineRef.current = null; styleRef.current?.dispose(); styleRef.current = null; chart.destroy(); chartRef.current = null; };
  // One Core chart owns all interactive state for the lifetime of this page instance.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const chart = chartRef.current;
    const element = host.current;
    if (chart === null || element === null) return;
    if (!config.autoSize) {
      chart.resize(config.chartWidth, config.chartHeight);
      return;
    }
    const resize = (): void => {
      const rect = element.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) chart.resize(rect.width, rect.height);
    };
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", resize);
      resize();
      return () => window.removeEventListener("resize", resize);
    }
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    resize();
    return () => observer.disconnect();
  }, [config.autoSize, config.chartHeight, config.chartWidth]);
  useEffect(() => {
    const chart = chartRef.current; if (chart === null) return;
    chart.setOptions({ theme: { background: config.colors.background, grid: config.colors.grid }, direction: config.direction, locale: config.locale, timeZone: config.timeZone, interaction: { crosshair: config.crosshair }, priceScale: { mode: config.priceScale, axisPosition: config.direction === "rtl" ? "right" : "left" } });
    chart.setPriceScaleOptions({ mode: config.priceScale, axisPosition: config.direction === "rtl" ? "right" : "left" });
  }, [config.colors.background, config.colors.grid, config.crosshair, config.direction, config.locale, config.priceScale, config.timeZone, theme]);
  useEffect(() => {
    if (chartRef.current === null) return;
    if (replayRef.current !== null && bars.current !== data) stopReplay();
    const alreadyInstalled = preinstalledDataRef.current === data;
    bars.current = data;
    if (alreadyInstalled) preinstalledDataRef.current = null;
    if (syntheticChartRef.current !== null) {
      if (transformationEngineRef.current !== null) syntheticChartRef.current.setData(transformationEngineRef.current.setData(data), data);
      else if (config.style === "equivolume") { const displayData = timeAlignedFinancialData(data); syntheticChartRef.current.setData(displayData.result, data); syntheticChartRef.current.setWidths(displayData.widths); }
      refreshSyntheticOverlays();
    } else if (!alreadyInstalled) measureLargeDataStage("seriesSetData", () => styleRef.current?.setData(data));
  }, [data, config.style]);
  useEffect(() => {
    const chart = chartRef.current; if (chart === null) return;
    const settings = financialSettingsFor(config);
    if (settings !== null) {
      styleRef.current?.setStyle("candlestick", { lineWidth: config.lineWidth, color: config.colors.line, upColor: config.colors.up, downColor: config.colors.down });
      const settingsKey = JSON.stringify(settings);
      if (transformationEngineRef.current === null) {
        transformationEngineRef.current = new FinancialTransformationEngine(settings);
        transformationEngineRef.current.setData(bars.current);
      } else if (transformationSettingsKey.current !== settingsKey) transformationEngineRef.current.setSettings(settings);
      transformationSettingsKey.current = settingsKey;
      if (syntheticChartRef.current === null && host.current !== null) syntheticChartRef.current = new SyntheticFinancialChart(host.current, syntheticChartOptions(config));
      syntheticChartRef.current?.setTheme({ background: config.colors.background, grid: config.colors.grid, text: theme === "dark" ? "#a9b5c3" : "#536171", upColor: config.colors.up, downColor: config.colors.down });
      if (transformationEngineRef.current !== null) syntheticChartRef.current?.setData(transformationEngineRef.current.getResult(), bars.current);
      host.current?.classList.add("synthetic-financial-active");
      refreshSyntheticOverlays();
    } else if (config.style === "equivolume") {
      styleRef.current?.setStyle("candlestick", { lineWidth: config.lineWidth, color: config.colors.line, upColor: config.colors.up, downColor: config.colors.down });
      transformationEngineRef.current?.dispose(); transformationEngineRef.current = null; transformationSettingsKey.current = "";
      if (syntheticChartRef.current === null && host.current !== null) syntheticChartRef.current = new SyntheticFinancialChart(host.current, syntheticChartOptions(config));
      syntheticChartRef.current?.setTheme({ background: config.colors.background, grid: config.colors.grid, text: theme === "dark" ? "#a9b5c3" : "#536171", upColor: config.colors.up, downColor: config.colors.down });
      const displayData = timeAlignedFinancialData(bars.current);
      syntheticChartRef.current?.setData(displayData.result, bars.current);
      syntheticChartRef.current?.setWidths(displayData.widths);
      host.current?.classList.add("synthetic-financial-active");
      refreshSyntheticOverlays();
    } else {
      cancelSyntheticDrawing();
      syntheticChartRef.current?.destroy(); syntheticChartRef.current = null;
      transformationEngineRef.current?.dispose(); transformationEngineRef.current = null;
      transformationSettingsKey.current = "";
      host.current?.classList.remove("synthetic-financial-active");
      styleRef.current?.setStyle(config.style, { lineWidth: config.lineWidth, color: config.colors.line, upColor: config.colors.up, downColor: config.colors.down, hollowUpColor: config.colors.up, fillColor: config.colors.line, fillOpacity: 0.2 });
    }
    if (replayRef.current !== null) applyReplayStatus(replayRef.current.getStatus());
  }, [config.experimentalFinancialSettings, config.style]);
  useEffect(() => {
    const chart = chartRef.current; if (chart === null) return;
    if (usesSyntheticDisplay(config)) syntheticChartRef.current?.setTheme({ background: config.colors.background, grid: config.colors.grid, text: theme === "dark" ? "#a9b5c3" : "#536171", upColor: config.colors.up, downColor: config.colors.down });
    else styleRef.current?.setStyle(config.style, { lineWidth: config.lineWidth, color: config.colors.line, upColor: config.colors.up, downColor: config.colors.down, hollowUpColor: config.colors.up, fillColor: config.colors.line, fillOpacity: 0.2 });
    const hasVolume = chart.getSeriesIds().includes("playground-volume");
    if (config.volume && config.style !== "volume" && !hasVolume) volumeRef.current = chart.addVolumeSeries({ id: "playground-volume", title: "Volume", style: { upColor: config.colors.up, downColor: config.colors.down } });
    else if ((!config.volume || config.style === "volume") && hasVolume) { chart.removeSeries("playground-volume"); volumeRef.current = null; }
    if (volumeRef.current !== null) {
      volumeRef.current.setStyle({ upColor: config.colors.up, downColor: config.colors.down });
      if (preinstalledVolumeDataRef.current === data) preinstalledVolumeDataRef.current = null;
      else measureLargeDataStage("volumeSeriesSetData", () => volumeRef.current?.setData(data.map((bar) => ({ time: bar.time, value: bar.volume ?? 0, color: bar.close >= bar.open ? config.colors.up : config.colors.down }))));
    }
  }, [config.colors, config.lineWidth, config.style, config.volume, data, theme]);
  useEffect(() => {
    const chart = chartRef.current; if (chart === null) return;
    const serialized = JSON.stringify(config.drawings);
    if (serialized === drawingSnapshotApplied.current) return;
    try { chart.restoreDrawings(config.drawings); drawingSnapshotApplied.current = serialized; setRevision((value) => value + 1); }
    catch (reason) { setError("Drawing configuration could not be restored: " + (reason instanceof Error ? reason.message : String(reason))); }
  }, [config.drawings]);
  useEffect(() => {
    const chart = chartRef.current; if (chart === null) return;
    const wanted = new Map(config.indicators.map((item) => [item.instanceId, item]));
    for (const [id, api] of indicatorApis.current) if (!wanted.has(id)) { try { api.remove(); } catch { /* chart already removed the instance */ } indicatorApis.current.delete(id); }
    for (const choice of config.indicators) {
      try {
        let api = indicatorApis.current.get(choice.instanceId);
        if (api === undefined) { api = chart.addIndicator(choice.id, { id: choice.instanceId, pane: choice.pane === "new" ? "new" : undefined, parameters: { ...choice.parameters } }); indicatorApis.current.set(choice.instanceId, api); }
        else api.setParameters({ ...choice.parameters });
        for (const output of api.getResult().outputs) api.setOutputStyle(output.id, { color: choice.color, visible: choice.visible, lineWidth: 1.8 });
      } catch (reason) { setError(choice.id + ": " + (reason instanceof Error ? reason.message : String(reason))); }
    }
  }, [config.indicators]);
  useEffect(() => {
    const savedReplay = config.replay;
    if (savedReplay === undefined || replayRef.current !== null || bars.current.length === 0) return;
    const index = bars.current.findIndex((candle) => candle.time >= savedReplay.sourceTimestamp);
    startReplay(index < 0 ? bars.current.length - 1 : index);
  }, [config.replay?.sourceTimestamp, data.length]);
  useEffect(() => { if (!running || chartRef.current === null) return; timer.current = window.setInterval(() => {
    const chart = chartRef.current; const last = bars.current.at(-1); if (chart === null || last === undefined) return;
    if (replayRef.current !== null) return;
    tick.current += 1;
    const append = tick.current % 4 !== 0; const delta: Record<string, number> = { "1m": 60_000, "5m": 300_000, "15m": 900_000, "1h": 3_600_000, "1d": 86_400_000 };
    const close = Math.max(0.0001, last.close + Math.sin(tick.current * 0.73) * last.close * 0.0005);
    const bar = { ...last, time: append ? last.time + (delta[config.timeframe] ?? 60_000) : last.time, open: append ? last.close : last.open, close, high: Math.max(last.high, close), low: Math.min(last.low, close), volume: (last.volume ?? 0) + 10 };
    if (append) bars.current.push(bar); else bars.current[bars.current.length - 1] = bar;
    styleRef.current?.update(bar); setRevision((old) => old + 1);
    if (syntheticChartRef.current !== null) {
      if (config.style === "equivolume") { const displayData = timeAlignedFinancialData(bars.current); syntheticChartRef.current.setData(displayData.result, bars.current); syntheticChartRef.current.setWidths(displayData.widths); }
      else if (transformationEngineRef.current !== null) {
        const delta = append ? transformationEngineRef.current.appendIncremental(bar) : transformationEngineRef.current.replaceLatestIncremental(bar);
        syntheticChartRef.current.applyDelta(delta, append ? { kind: "append", candle: bar } : { kind: "replace-latest", candle: bar });
      }
      refreshSyntheticOverlays();
    }
    volumeRef.current?.update({ time: bar.time, value: bar.volume ?? 0, color: bar.close >= bar.open ? config.colors.up : config.colors.down });
  }, Math.max(250, 1_000 / speed)); return () => { if (timer.current !== null) clearInterval(timer.current); timer.current = null; }; }, [config.colors, config.indicators, config.profile, config.style, config.timeframe, running, speed]);
  useEffect(() => () => { if (noticeTimer.current !== null) clearTimeout(noticeTimer.current); }, []);
  useEffect(() => { const move = (event: PointerEvent): void => { if (resizeStart.current !== null) setLeftWidth(Math.max(260, Math.min(500, resizeStart.current.width + event.clientX - resizeStart.current.x))); }; const up = (): void => { resizeStart.current = null; }; window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); return () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); }; }, []);

  const edit = config.indicators.find((item) => item.instanceId === editing);
  const editMeta = edit === undefined ? undefined : catalog.find((item) => item.id === edit.id);
  const categories = listDrawingToolGroups(drawingPresentation);
  return <section className={"playground " + (fullscreen ? "playground-fullscreen" : "")}>
    <div className="play-toolbar"><div className="play-toolbar-left"><span className="live-indicator"><i /> {chartRef.current === null ? "Chart starting" : "Chart ready"}</span><button className="control-button" onClick={() => setRunning(!running)}>{running ? "Ⅱ Pause fixture" : "▶ Simulate updates"}</button><label className="speed-control"><span>Speed</span><select value={speed} onChange={(event) => setSpeed(Number(event.target.value))}><option value="0.5">0.5×</option><option value="1">1×</option><option value="2">2×</option><option value="4">4×</option></select></label></div><div className="play-toolbar-right"><button className="control-button" onClick={exportConfig}>Export JSON</button><button className="control-button" onClick={() => importRef.current?.click()}>Import</button><input ref={importRef} type="file" accept=".json,application/json" hidden onChange={(event) => { const file = event.target.files?.[0]; if (!file) return; if (file.size > 256_000) setError("Import is limited to 256 KB."); else void file.text().then(importConfig).catch(() => setError("Could not read the selected file.")); event.target.value = ""; }} /><button className="control-button" onClick={share}>Share</button><button className="control-button" onClick={() => { setPersistReady(true); setConfig(defaultConfig(theme, direction, locale)); drawingSnapshotApplied.current = ""; setError(""); }}>Reset</button><button className="icon-button compact-icon" aria-label="Toggle fullscreen preview" onClick={() => setFullscreen(!fullscreen)}>{fullscreen ? "⤢" : "⛶"}</button></div></div>
    <section className="play-replay-controls" aria-label="Historical source-bar replay">
      <div className="play-replay-status" role="status" aria-live="polite">
        <strong>{replayStatus.state === "idle" ? "Replay ready" : `Replay ${replayStatus.state}`}</strong>
        <span>{replayStatus.currentIndex === null ? `${data.length} source bars` : `${replayStatus.currentIndex + 1} / ${replayStatus.totalBars} source bars`}</span>
        {replayStatus.currentTimestamp === null ? null : <time dateTime={new Date(replayStatus.currentTimestamp).toISOString()}>{new Date(replayStatus.currentTimestamp).toLocaleString(config.locale, { timeZone: config.timeZone })}</time>}
      </div>
      <div className="play-replay-actions">
        <button className="secondary-button small-button" disabled={chartRef.current === null || data.length < 2 || replayRef.current !== null} onClick={() => startReplay()}>Start</button>
        <button className="secondary-button small-button" disabled={replayRef.current === null || replayStatus.state === "completed"} onClick={() => replayCommand(replayStatus.state === "playing" ? "pause" : "play")}>{replayStatus.state === "playing" ? "Pause" : replayStatus.state === "paused" ? "Resume" : "Play"}</button>
        <button className="secondary-button small-button" aria-label="Replay previous source bar" disabled={replayRef.current === null} onClick={() => replayCommand("back")}>Step back</button>
        <button className="secondary-button small-button" aria-label="Replay next source bar" disabled={replayRef.current === null} onClick={() => replayCommand("forward")}>Step forward</button>
        <button className="secondary-button small-button" disabled={replayRef.current === null} onClick={() => replayCommand("restart")}>Restart</button>
        <button className="secondary-button small-button" disabled={replayRef.current === null} onClick={() => replayCommand("exit")}>Return to live</button>
      </div>
      <label className="play-replay-position"><span>Historical position</span><input aria-label="Replay source position" type="range" min="0" max={Math.max(0, replayRef.current === null ? data.length - 1 : replayStatus.totalBars - 1)} value={replayRef.current === null ? Math.floor(Math.max(0, data.length - 1) * 0.45) : replayStatus.currentIndex ?? 0} disabled={data.length < 2} onChange={(event) => { const index = Number(event.target.value); if (replayRef.current === null) startReplay(index); else { try { replayRef.current.seekToBar(index); } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); } } }} /></label>
      <label className="play-replay-speed"><span>Replay speed</span><select aria-label="Replay speed" value={replayRef.current === null ? replaySpeed : replayStatus.speed} onChange={(event) => { const next = Number(event.target.value); setReplaySpeed(next); replayRef.current?.setSpeed(next); }}><option value="0.25">0.25×</option><option value="0.5">0.5×</option><option value="1">1×</option><option value="2">2×</option><option value="5">5×</option><option value="10">10×</option></select></label>
      <small>Replay advances only through available source candles. Synthetic display elements do not define replay position.</small>
    </section>
    {error ? <div className="play-error" role="alert"><b>Configuration error</b><span>{error}</span><button aria-label="Dismiss error" onClick={() => setError("")}>×</button></div> : null}
    {notice ? <div className="play-notice" role="status">{notice}</div> : null}
    <div className="play-tabs" role="tablist" aria-label="Playground panels">{(["preview", "settings", "code"] as const).map((value) => <button key={value} role="tab" aria-selected={mobilePanel === value} onClick={() => setMobilePanel(value)}>{value === "preview" ? "Chart" : value === "settings" ? "Settings" : "Code"}</button>)}</div>
    <div className={"playground-body panel-" + mobilePanel} style={{ "--settings-width": leftWidth + "px" } as CSSProperties}>
      <aside className="play-settings"><div className="settings-scroll"><div className="setting-section-tabs">{(["chart", "data", "indicators", "drawings"] as const).map((value) => <button className={section === value ? "selected" : ""} key={value} onClick={() => setSection(value)}>{value === "chart" ? "Chart" : value === "data" ? "Data" : value === "indicators" ? "Indicators " + config.indicators.length : "Drawings"}</button>)}</div>
        {section === "chart" ? <div className="setting-group">
          <h3>Chart presentation</h3>
          <div className="shared-chart-style-selector" ref={styleSelectorHost} />
          {config.style === "range-bars" ? <p className="control-note">OHLC path order is deterministic and approximate; this is not tick-exact Range Bars.</p> : null}
          <Field label="Price scale" value={config.priceScale} options={["linear", "logarithmic", "percentage", "indexed"]} onChange={(value) => patch({ priceScale: value as PlaygroundConfig["priceScale"] })} />
          <label className="control-field"><span>Locale</span><input value={config.locale} onChange={(event) => { const value = event.target.value.slice(0, 32); try { new Intl.DateTimeFormat(value, { timeZone: config.timeZone }); patch({ locale: value }); } catch { setError("Enter a locale supported by this browser."); } }} /></label>
          <label className="control-field"><span>Time zone</span><input value={config.timeZone} onChange={(event) => { const value = event.target.value.slice(0, 64); try { new Intl.DateTimeFormat(config.locale, { timeZone: value }); patch({ timeZone: value }); } catch { setError("Enter a time zone supported by this browser."); } }} /></label>
          <Field label="Line width" value={String(config.lineWidth)} options={["1", "2", "3", "4", "5", "6"]} onChange={(value) => patch({ lineWidth: Number(value) })} />
          <label className="check-field"><input type="checkbox" checked={config.direction === "rtl"} onChange={(event) => patch({ direction: event.target.checked ? "rtl" : "ltr" })} /> RTL price axis direction</label>
          <label className="check-field"><input type="checkbox" checked={config.crosshair} onChange={(event) => patch({ crosshair: event.target.checked })} /> Crosshair</label>
          <label className="check-field"><input type="checkbox" checked={config.autoSize} onChange={(event) => patch({ autoSize: event.target.checked })} /> Resize with container</label>
          <Field label="Width (fixed mode)" value={String(config.chartWidth)} options={["320", "640", "960", "1280", "1920"]} onChange={(value) => patch({ chartWidth: Number(value) })} />
          <Field label="Chart height" value={String(config.chartHeight)} options={["300", "380", "460", "600", "800", "900"]} onChange={(value) => patch({ chartHeight: Number(value) })} />
          <label className="check-field"><input type="checkbox" checked={config.volume} onChange={(event) => patch({ volume: event.target.checked })} /> Volume pane</label>
          <div className="color-controls">{(["up", "down", "line", "background", "grid"] as const).map((key) => <label key={key}>{key}<input type="color" value={config.colors[key]} onChange={(event) => patch({ colors: { ...config.colors, [key]: event.target.value } })} /></label>)}</div>
          <p className="control-note">Price-line visibility, last-price marker, and time-axis visibility are not supported public options.</p>
        </div> : null}
        {section === "data" ? <div className="setting-group">
          <h3>Deterministic local data</h3>
          <Field label="Dataset" value={config.dataset} options={datasets} onChange={(value) => patch({ dataset: value })} />
          <Field label="Price behavior" value={config.profile} options={profiles} onChange={(value) => patch({ profile: value as DataProfile })} />
          <Field label="Timeframe" value={config.timeframe} options={frames} onChange={(value) => patch({ timeframe: value })} />
          <Field label="Candle count" value={String(config.candleCount)} options={candleCounts.map(String)} onChange={(value) => { const next = Number(value) as CandleCount; if (next === 1_000_000 && !window.confirm("Load one million candles in this browser? This is a local stress test and may use substantial memory.")) return; patch({ candleCount: next }); }} />
          <div className="data-summary"><span><b>{data.length.toLocaleString()}</b> bars</span><span>{config.dataset}</span><span>{config.timeframe}</span></div>
          {config.candleCount === 1_000_000 ? <div className="large-data-progress" role="status" aria-live="polite" data-large-data-state={largeLoad.phase}>
            <div><strong>{largeLoad.phase === "idle" ? "Large history not prepared" : largeLoad.phase === "generating" ? "Generating columns" : largeLoad.phase === "mapping" ? "Preparing chart data" : largeLoad.phase === "installing" ? "Installing history" : largeLoad.phase === "ready" ? "History ready" : largeLoad.phase === "cancelled" ? "Preparation cancelled" : "Preparation failed"}</strong><span>{largeLoad.detail || "The previous chart remains interactive while preparation runs."}</span></div>
            {largeLoad.phase === "generating" || largeLoad.phase === "mapping" ? <progress max={largeLoad.total || 1} value={largeLoad.completed} aria-label="Large history preparation progress" /> : null}
            {largeLoad.phase === "generating" || largeLoad.phase === "mapping" ? <button className="secondary-button small-button" onClick={cancelLargePreparation}>Cancel preparation</button> : null}
            {largeLoad.phase === "cancelled" || largeLoad.phase === "failed" ? <button className="secondary-button small-button" onClick={() => setRetryPreparation((value) => value + 1)}>Retry preparation</button> : null}
          </div> : null}
          <div className="button-row"><button className="secondary-button small-button" onClick={() => { const next = dataFor(config, data.length + 20); bars.current = next; replacePriceSeries(next); message("Loaded 20 earlier simulated bars."); }}>Load earlier history</button><button className="secondary-button small-button" onClick={() => { const next = [...bars.current]; const index = Math.max(0, next.length - 8); if (next[index]) next[index] = { ...next[index]!, close: next[index]!.close * 1.02, high: Math.max(next[index]!.high, next[index]!.close * 1.02) }; bars.current = next; replacePriceSeries(next); message("Corrected one historical bar."); }}>Historical correction</button></div>
          <p className="control-note">Live simulation uses deterministic appends and latest replacements. The one-million option is an explicit browser stress test.</p>
        </div> : null}
        {section === "indicators" ? <div className="setting-group"><h3>Indicator registry <small>{catalog.length} built-ins</small></h3><label className="search-field compact-search"><span>⌕</span><input value={indicatorSearch} onChange={(event) => setIndicatorSearch(event.target.value)} aria-label="Search indicator catalog" placeholder="Search by name or category" /></label><Field label="Category" value={indicatorCategory} options={["all", ...indicatorCategories]} onChange={setIndicatorCategory} /><div className="indicator-catalog">{filteredIndicators.map((meta) => <button className="indicator-catalog-item" key={meta.id} onClick={() => addIndicator(meta)}><b>+</b><span><strong>{meta.name}</strong><small>{meta.category ?? "custom"} · {meta.description}</small></span></button>)}</div><h3 className="subheading">Independent instances <small>{config.indicators.length}</small></h3>{config.indicators.map((choice) => <div className="indicator-instance" key={choice.instanceId}><div className="instance-top"><i style={{ background: choice.color }} /><b>{catalog.find((meta) => meta.id === choice.id)?.name ?? choice.id}</b><button aria-label="Edit indicator parameters" onClick={() => setEditing(choice.instanceId)}>⚙</button><button aria-label="Remove indicator" onClick={() => patch({ indicators: config.indicators.filter((item) => item.instanceId !== choice.instanceId) })}>×</button></div><div className="instance-bottom"><span>{choice.pane === "new" ? "Separate pane" : "Overlay"}</span><input type="color" aria-label="Indicator output color" value={choice.color} onChange={(event) => updateIndicator(choice.instanceId, { color: event.target.value })} /><label><input type="checkbox" checked={choice.visible} onChange={(event) => updateIndicator(choice.instanceId, { visible: event.target.checked })} /> Visible</label><button className="text-button" onClick={() => setEditing(choice.instanceId)}>Settings</button></div></div>)}</div> : null}
        {section === "drawings" ? <div className="setting-group">
          <h3>Drawing catalog <small>{drawings.length} canonical tools</small></h3>
          <label className="search-field compact-search"><span>⌕</span><input value={drawingSearch} onChange={(event) => setDrawingSearch(event.target.value)} aria-label="Search drawing tools" placeholder="Search drawings" /></label>
          <Field label="Category" value={category} options={["all", ...categories]} optionLabel={(value) => value === "all" ? "All categories" : drawingToolGroupLabel(value as (typeof drawingPresentation)[number]["group"])} onChange={setCategory} />
          <Field label="Snap mode" value={snap} options={["none", "weak", "strong", "visible-ohlc", "indicator"]} onChange={(value) => setSnap(value as typeof snap)} />
          <div className="tool-favorites">{favorites.map((type) => { const tool = drawingDefinitionByType.get(type); return tool ? <button className="secondary-button small-button" key={type} onClick={() => pickDrawing(tool)}>★ {tool.name ?? type}</button> : null; })}{recent.map((type) => { const tool = drawingDefinitionByType.get(type); return tool ? <button className="text-button" key={"recent-" + type} onClick={() => pickDrawing(tool)}>Recent: {tool.name ?? type}</button> : null; })}</div>
          <div className="drawing-tool-groups" aria-label="Drawing tools">
            {categories.filter((group) => category === "all" || category === group).map((group) => <section className="drawing-tool-section" key={group} data-drawing-tool-group={group}>
              <h4>{drawingToolGroupLabel(group)}</h4>
              <div className="drawing-tool-grid">{filteredTools.filter((tool) => tool.group === group).map((tool) => {
                const definition = drawingDefinitionByType.get(tool.type);
                if (definition === undefined) return null;
                return <div className="drawing-tool-row" key={tool.type}>
                  <button className="drawing-tool" onClick={() => pickDrawing(definition)} title={tool.description} aria-label={`${tool.label}. ${tool.description}`}>
                    <span className="drawing-tool-icon" aria-hidden="true" dangerouslySetInnerHTML={{ __html: icon(tool.iconId) }} />
                    <small>{tool.label}</small>
                  </button>
                  <button className="favorite-mini" aria-label={(favorites.includes(tool.type) ? "Remove " : "Add ") + tool.label + " favorite"} aria-pressed={favorites.includes(tool.type)} onClick={() => setFavorites((old) => old.includes(tool.type) ? old.filter((item) => item !== tool.type) : [...old, tool.type])}>{favorites.includes(tool.type) ? "★" : "☆"}</button>
                </div>;
              })}</div>
            </section>)}
            {filteredTools.length === 0 ? <div className="control-note">No drawing tools match this search.</div> : null}
          </div>
          <div className="button-row"><button className="secondary-button small-button" onClick={() => { chartRef.current?.undoDrawing(); refreshDrawings(); }}>Undo</button><button className="secondary-button small-button" onClick={() => { chartRef.current?.redoDrawing(); refreshDrawings(); }}>Redo</button><button className="danger-button small-button" onClick={() => setClearConfirm(true)}>Clear drawings</button></div>
          <h3 className="subheading">Object Tree <small>{drawingRows.length}</small></h3>
          {drawingRows.map((item) => <div className="object-row" key={item.id}><button className="object-title" onClick={() => chartRef.current?.selectDrawing(item.id)}>{item.name ?? item.type}</button><input type="color" aria-label="Drawing color" value={item.style.color ?? "#4d9cfa"} onChange={(event) => { chartRef.current?.setDrawingStyle(item.id, { color: event.target.value }); refreshDrawings(); }} /><label title="Visible"><input type="checkbox" checked={item.style.visible !== false} onChange={(event) => { chartRef.current?.setDrawingVisibility(item.id, event.target.checked); refreshDrawings(); }} /></label><label title="Locked"><input type="checkbox" checked={item.style.locked === true} onChange={(event) => { chartRef.current?.setDrawingLocked(item.id, event.target.checked); refreshDrawings(); }} /></label><button aria-label="Remove drawing" onClick={() => { chartRef.current?.removeDrawing(item.id); refreshDrawings(); }}>×</button></div>)}
          <p className="control-note">Tool placement is handled by the chart. Drawing styles and lock state use Core's drawing ownership rules.</p>
        </div> : null}
      </div></aside>
      <div className="panel-resizer" role="separator" aria-label="Resize settings panel" aria-orientation="vertical" aria-valuemin={260} aria-valuemax={500} aria-valuenow={leftWidth} tabIndex={0} onPointerDown={(event) => { resizeStart.current = { x: event.clientX, width: leftWidth }; event.currentTarget.setPointerCapture(event.pointerId); }} onKeyDown={(event) => { if (event.key === "ArrowLeft") setLeftWidth((old) => Math.max(260, old - 16)); if (event.key === "ArrowRight") setLeftWidth((old) => Math.min(500, old + 16)); }} />
      <main className="play-main"><div className="chart-toolbar"><div><b>{config.dataset.replace(" fixture", "").toUpperCase()}</b><span> / {config.timeframe} · {config.profile}</span></div><div className="toolbar-price"><span>Last</span><b>{data.at(-1)?.close.toLocaleString(config.locale, { maximumFractionDigits: 4 }) ?? "—"}</b><i>simulated</i></div></div><div ref={host} className="play-chart-host" style={{ width: config.autoSize ? "100%" : config.chartWidth + "px", ["--play-chart-height"]: config.chartHeight + "px" } as CSSProperties} aria-label="Interactive OpenKline chart" /><div className="play-chart-status"><span>Drag to pan · Wheel to zoom · {config.crosshair ? "Crosshair" : "Crosshair off"}</span><span>{config.direction.toUpperCase()} · {config.priceScale}</span></div><div className="play-output-legend">{data.length > 10_000 && config.indicators.length > 0 ? <span>Indicator snapshots are paused above 10,000 bars to avoid materializing full histories.</span> : liveIndicatorOutputs.map((item) => <span key={item.key}><i style={{ background: item.color }} />{item.name} · {item.title}: {item.value === null ? "—" : item.value.toLocaleString(config.locale, { maximumFractionDigits: 4 })}</span>)}</div><div className="mobile-chart-links"><button onClick={() => { setSection("indicators"); setMobilePanel("settings"); }}>Indicators ({config.indicators.length})</button><button onClick={() => { setSection("drawings"); setMobilePanel("settings"); }}>Drawings ({drawingRows.length})</button></div></main>
      <div className="panel-resizer code-resizer" role="separator" aria-label="Code panel boundary" aria-orientation="vertical" />
      <aside className="play-code"><div className="code-panel-heading"><div><b>Integration code</b><span>Public package imports</span></div><select aria-label="Generated framework" value={framework} onChange={(event) => setFramework(event.target.value as Framework)}>{(["javascript", "typescript", "react", "next", "vue", "nuxt", "angular", "svelte"] as const).map((value) => <option value={value} key={value}>{value === "next" ? "Next.js" : value[0]!.toUpperCase() + value.slice(1)}</option>)}</select></div><div className="code-actions"><button onClick={() => void copyCode()}>Copy</button><button onClick={downloadCode}>Download</button><button onClick={() => setFramework("typescript")}>Reset example</button></div><pre className="generated-code" dir="ltr" tabIndex={0} aria-label="Generated integration code"><code>{generated}</code></pre><div className="code-footnote"><span>Unpublished: npm install ./openkline-0.1.0.tgz</span><span>Add the selected framework to the host app</span></div></aside>
    </div>
    {edit !== undefined && editMeta !== undefined ? <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditing(null); }}><section className="indicator-modal" role="dialog" aria-modal="true" aria-labelledby="indicator-modal-title"><div className="modal-head"><div><span className="page-kicker">{editMeta.category} · parameters</span><h2 id="indicator-modal-title">{editMeta.name}</h2><p>{editMeta.description}</p></div><button className="icon-button" aria-label="Close settings" onClick={() => setEditing(null)}>×</button></div><div className="modal-fields">{editMeta.parameters.map((parameter) => <label className="control-field" key={parameter.name}><span>{parameter.name}<small>{parameter.type}{parameter.min === undefined ? "" : " · min " + parameter.min}{parameter.max === undefined ? "" : " · max " + parameter.max}</small></span>{parameter.type === "boolean" ? <input type="checkbox" checked={Boolean(edit.parameters[parameter.name])} onChange={(event) => updateIndicator(edit.instanceId, { parameters: { ...edit.parameters, [parameter.name]: event.target.checked } })} /> : parameter.type === "enum" && parameter.values ? <select value={String(edit.parameters[parameter.name] ?? parameter.defaultValue ?? "")} onChange={(event) => updateIndicator(edit.instanceId, { parameters: { ...edit.parameters, [parameter.name]: event.target.value } })}>{parameter.values.map((value) => <option value={value} key={value}>{value}</option>)}</select> : <input type={parameter.type === "integer" || parameter.type === "number" ? "number" : "text"} min={parameter.min} max={parameter.max} value={String(edit.parameters[parameter.name] ?? "")} onChange={(event) => updateIndicator(edit.instanceId, { parameters: { ...edit.parameters, [parameter.name]: parameter.type === "integer" ? Number.parseInt(event.target.value, 10) : parameter.type === "number" ? Number(event.target.value) : event.target.value } })} />}</label>)}</div><div className="form-row"><Field label="Placement" value={edit.pane} options={["overlay", "new"]} onChange={(value) => updateIndicator(edit.instanceId, { pane: value as IndicatorChoice["pane"] })} /><label className="control-field"><span>Output color</span><input type="color" value={edit.color} onChange={(event) => updateIndicator(edit.instanceId, { color: event.target.value })} /></label></div><div className="modal-footer"><span>Registry validation applies on save.</span><button className="primary-button" onClick={() => { try { validateParameters(editMeta, edit.parameters); const api = indicatorApis.current.get(edit.instanceId); api?.remove(); indicatorApis.current.delete(edit.instanceId); setError(""); setEditing(null); } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); } }}>Apply settings</button></div></section></div> : null}
    {clearConfirm ? <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setClearConfirm(false); }}><section className="confirm-modal" role="dialog" aria-modal="true"><h2>Clear all drawings?</h2><p>This removes {drawingRows.length} objects from the saved Playground configuration.</p><div className="button-row"><button className="secondary-button" onClick={() => setClearConfirm(false)}>Cancel</button><button className="danger-button" onClick={() => { chartRef.current?.restoreDrawings({ version: 1, drawings: [] }); setClearConfirm(false); refreshDrawings(); }}>Clear drawings</button></div></section></div> : null}
  </section>;
}
