import { useEffect, useMemo, useRef, useState, type CSSProperties, type JSX } from "react";
import { builtInDrawingTools, createDefaultIndicatorRegistry, createChart, type Candle, type Chart, type ChartIndicatorApi, type DrawingToolDefinition, type IndicatorMetadata } from "openkline";
import { createExperimentalChartStyleController, getExperimentalChartStyleCatalog, type ExperimentalChartStyleId, type ExperimentalChartStyleController } from "openkline/experimental/chart-styles";
import { fixtureCandles } from "./DemoChart";
import type { SiteLocale } from "./i18n";

type DataProfile = "trend" | "sideways" | "volatile" | "sparse" | "empty";
type CandleCount = 150 | 1_000 | 10_000 | 100_000 | 1_000_000;
type Framework = "javascript" | "typescript" | "react" | "next" | "vue" | "nuxt" | "angular" | "svelte";
interface IndicatorChoice { readonly instanceId: string; readonly id: string; readonly pane: "overlay" | "new"; readonly parameters: Readonly<Record<string, unknown>>; readonly color: string; readonly visible: boolean; }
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
}
const styleCatalog = getExperimentalChartStyleCatalog();
const styles = styleCatalog.map((item) => item.id);
const registry = createDefaultIndicatorRegistry();
const catalog = registry.listMetadata();
const drawings = builtInDrawingTools.filter((tool) => (tool.canonicalType ?? tool.type) === tool.type);
const datasets = ["Equity fixture", "Crypto fixture", "FX fixture"];
const profiles: DataProfile[] = ["trend", "sideways", "volatile", "sparse", "empty"];
const frames = ["1m", "5m", "15m", "1h", "1d"];
const candleCounts: CandleCount[] = [150, 1_000, 10_000, 100_000, 1_000_000];
const palette = ["#4d9cfa", "#9a7ce8", "#e7a53d", "#27b897", "#e06786", "#d9dce6"];
const defaults: PlaygroundConfig = { schemaVersion: 2, style: "candlestick", dataset: datasets[0]!, profile: "trend", timeframe: "1h", candleCount: 150, autoSize: true, chartWidth: 960, chartHeight: 460, priceScale: "linear", direction: "ltr", locale: "en-US", timeZone: "UTC", crosshair: true, lineWidth: 2, volume: true, colors: { up: "#2cb78c", down: "#e45b6b", line: "#4d9cfa", background: "#111820", grid: "#27313b" }, indicators: [], drawings: { version: 1, drawings: [] } };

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
  try { new Intl.DateTimeFormat(value.locale, { timeZone: value.timeZone }); } catch { throw new Error("Locale or time zone is not recognized by this browser."); }
  return { schemaVersion: 2, style: value.style as ExperimentalChartStyleId, dataset: value.dataset, profile: value.profile as DataProfile, timeframe: value.timeframe, candleCount: value.candleCount as CandleCount, autoSize: value.autoSize, chartWidth: value.chartWidth, chartHeight: value.chartHeight, priceScale: value.priceScale as PlaygroundConfig["priceScale"], direction: value.direction as "ltr" | "rtl", locale: value.locale, timeZone: value.timeZone, crosshair: value.crosshair, lineWidth: value.lineWidth, volume: value.volume, colors: value.colors as PlaygroundConfig["colors"], indicators: chosen, drawings: value.drawings as PlaygroundConfig["drawings"] };
}
function initialConfig(direction: "ltr" | "rtl", locale: SiteLocale): { readonly value: PlaygroundConfig; readonly issue: string } {
  const fallback = { ...defaults, direction, locale: locale === "fa" ? "fa-IR" : "en-US" };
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
function codeFor(config: PlaygroundConfig, framework: Framework): string {
  const options = JSON.stringify({ autoSize: config.autoSize, width: config.chartWidth, height: config.chartHeight, theme: { background: config.colors.background, grid: config.colors.grid }, direction: config.direction, locale: config.locale, timeZone: config.timeZone, interaction: { crosshair: config.crosshair }, priceScale: { mode: config.priceScale, axisPosition: config.direction === "rtl" ? "right" : "left" } }, null, 2);
  const experimental = styleCatalog.find((item) => item.id === config.style)?.experimental ?? false;
  const method = config.style === "hollow-candlestick" ? "addHollowCandlestickSeries" : config.style === "heikin-ashi" ? "addHeikinAshiSeries" : config.style === "ohlc" ? "addOhlcSeries" : "add" + config.style[0]!.toUpperCase() + config.style.slice(1) + "Series";
  const fixture = "const candles = " + JSON.stringify(dataFor(config, 150), null, 2) + ";";
  const imports = "import { createChart } from \"openkline\";" + (experimental ? "\nimport { createExperimentalChartStyleController } from \"openkline/experimental/chart-styles\";" : "");
  function chartLines(chart: string, host: string, indentation = "", creation = "const " + chart + " = createChart(" + host + ", " + options + ");", presentationTarget = "const presentation"): string[] {
    let lines: string[];
    if (experimental) {
      const presentationName = presentationTarget === "const presentation" ? "presentation" : presentationTarget;
      lines = [indentation + creation, indentation + presentationTarget + " = createExperimentalChartStyleController(" + chart + ", candles);", indentation + presentationName + ".setStyle(" + JSON.stringify(config.style) + ", { lineWidth: " + config.lineWidth + ", color: " + JSON.stringify(config.colors.line) + ", upColor: " + JSON.stringify(config.colors.up) + ", downColor: " + JSON.stringify(config.colors.down) + " });"];
    } else lines = [indentation + creation, indentation + "const series = " + chart + "." + method + "({ title: " + JSON.stringify(config.dataset + " · simulated") + ", style: { color: " + JSON.stringify(config.colors.line) + ", lineWidth: " + config.lineWidth + ", upColor: " + JSON.stringify(config.colors.up) + ", downColor: " + JSON.stringify(config.colors.down) + " } });", indentation + "series.setData(candles);"];
    if (config.volume && config.style !== "volume") lines.push(indentation + "const volume = " + chart + ".addVolumeSeries({ id: \"docs-volume\", title: \"Volume\" });", indentation + "volume.setData(candles.map((bar) => ({ time: bar.time, value: bar.volume ?? 0 }))); ");
    for (const item of config.indicators) lines.push(indentation + chart + ".addIndicator(" + JSON.stringify(item.id) + ", { id: " + JSON.stringify(item.instanceId) + ", pane: " + (item.pane === "new" ? "\"new\"" : "undefined") + ", parameters: " + JSON.stringify(item.parameters) + " });");
    if (config.drawings.drawings.length > 0) lines.push(indentation + chart + ".restoreDrawings(" + JSON.stringify(config.drawings) + ");");
    return lines;
  }
  if (framework === "javascript" || framework === "typescript") return [imports, "", "// Add <div id=\"chart\" style=\"width:100%;height:420px\"></div> to your HTML.", fixture, "const host = document.querySelector(\"#chart\");", "if (!(host instanceof HTMLElement)) throw new Error(\"Chart host is missing\");", ...chartLines("chart", "host").map((line, index) => index === 0 && framework === "typescript" ? line.replace("const chart =", "const chart: ReturnType<typeof createChart> =") : line), "// Call " + (experimental ? "presentation.dispose(); then " : "") + "chart.destroy() when this view is removed."].join("\n");
  if (framework === "react") return ["\"use client\";", "import { useEffect, useRef } from \"react\";", imports, "", "export function ChartView() {", "  const host = useRef<HTMLDivElement>(null);", "  useEffect(() => {", "    if (!host.current) return;", "    " + fixture, ...chartLines("chart", "host.current", "    "), "    return () => {" + (experimental ? " presentation.dispose();" : "") + " chart.destroy(); };", "  }, []);", "  return <div ref={host} style={{ width: \"100%\", height: 420 }} />;", "}"].join("\n");
  if (framework === "next") return ["\"use client\";", "import { useEffect, useRef } from \"react\";", imports, "export default function ChartClient() {", "  const host = useRef<HTMLDivElement>(null);", "  useEffect(() => { if (!host.current) return; " + fixture, ...chartLines("chart", "host.current", "    "), "    return () => {" + (experimental ? " presentation.dispose();" : "") + " chart.destroy(); }; }, []);", "  return <div ref={host} style={{ width: \"100%\", height: 420 }} />;", "}", "// Keep this component client-side; render its surrounding page on the server."].join("\n");
  const vueImports = "import { onMounted, onBeforeUnmount, shallowRef } from \"vue\";";
  if (framework === "vue" || framework === "nuxt") return ["<script setup lang=\"ts\">", vueImports, imports, "const host = shallowRef<HTMLElement | null>(null);", "let chart: ReturnType<typeof createChart> | null = null;", ...(experimental ? ["let presentation: ReturnType<typeof createExperimentalChartStyleController> | null = null;"] : []), "onMounted(() => { if (!host.value) return; " + fixture, ...chartLines("instance", "host.value", "  ", "const instance = createChart(host.value, " + options + ");", "presentation"), "  chart = instance;", "});", "onBeforeUnmount(() => {" + (experimental ? " presentation?.dispose();" : "") + " chart?.destroy(); chart = null; });", "</script>", "<template><div ref=\"host\" style=\"width:100%;height:420px\" /></template>", framework === "nuxt" ? "<!-- Use in a client-only component or wrap the host with ClientOnly. -->" : ""].join("\n");
  if (framework === "svelte") return ["<script lang=\"ts\">", "import { onMount } from \"svelte\";", imports, "let host: HTMLDivElement;", "onMount(() => { " + fixture, ...chartLines("chart", "host", "  "), "  return () => {" + (experimental ? " presentation.dispose();" : "") + " chart.destroy(); };", "});", "</script>", "<div bind:this={host} style=\"width:100%;height:420px\"></div>"].join("\n");
  return ["import { AfterViewInit, Component, ElementRef, OnDestroy, ViewChild } from \"@angular/core\";", imports, "@Component({ selector: \"app-chart\", template: '<div #host style=\"width:100%;height:420px\"></div>' })", "export class ChartViewComponent implements AfterViewInit, OnDestroy {", "  @ViewChild(\"host\") host!: ElementRef<HTMLDivElement>;", "  private chart: ReturnType<typeof createChart> | null = null;", ...(experimental ? ["  private presentation: ReturnType<typeof createExperimentalChartStyleController> | null = null;"] : []), "  ngAfterViewInit(): void { " + fixture, ...chartLines("instance", "this.host.nativeElement", "    ", "const instance = (this.chart = createChart(this.host.nativeElement, " + options + "));", "this.presentation"), "  }", "  ngOnDestroy(): void {" + (experimental ? " this.presentation?.dispose();" : "") + " this.chart?.destroy(); this.chart = null; }", "}"].join("\n");
}

function Field({ label, value, options, onChange }: { readonly label: string; readonly value: string; readonly options: readonly string[]; readonly onChange: (value: string) => void }): JSX.Element {
  return <label className="control-field"><span>{label}</span><select value={value} onChange={(event) => onChange(event.target.value)}>{options.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>;
}

export default function Playground({ theme, direction, locale }: { readonly theme: "light" | "dark"; readonly direction: "ltr" | "rtl"; readonly locale: SiteLocale }): JSX.Element {
  const [initial] = useState(() => initialConfig(direction, locale));
  const [config, setConfig] = useState<PlaygroundConfig>(initial.value);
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
  const [revision, setRevision] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [clearConfirm, setClearConfirm] = useState(false);
  const [leftWidth, setLeftWidth] = useState(280);
  const host = useRef<HTMLDivElement>(null);
  const chartRef = useRef<Chart | null>(null);
  const styleRef = useRef<ExperimentalChartStyleController | null>(null);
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
  const data = useMemo(() => dataFor(config), [config.candleCount, config.dataset, config.profile, config.timeframe]);
  const generated = useMemo(() => codeFor(config, framework), [config, framework]);
  const indicatorCategories = useMemo(() => [...new Set(catalog.map((item) => item.category ?? "custom"))], []);
  const filteredIndicators = useMemo(() => catalog.filter((item) => (indicatorCategory === "all" || (item.category ?? "custom") === indicatorCategory) && (item.name + " " + item.id + " " + item.description + " " + item.category).toLocaleLowerCase().includes(indicatorSearch.toLocaleLowerCase())), [indicatorCategory, indicatorSearch]);
  const filteredTools = useMemo(() => drawings.filter((item) => (category === "all" || item.category === category) && (item.name + " " + item.type + " " + item.category).toLocaleLowerCase().includes(drawingSearch.toLocaleLowerCase())), [category, drawingSearch]);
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
  function message(value: string): void { setNotice(value); if (noticeTimer.current !== null) clearTimeout(noticeTimer.current); noticeTimer.current = window.setTimeout(() => setNotice(""), 2400); }
  function refreshDrawings(): void {
    try { const value = chartRef.current?.serializeDrawings(); if (value !== undefined) { const json = JSON.stringify(value); if (json !== drawingSnapshotApplied.current) { drawingSnapshotApplied.current = json; setPersistReady(true); setConfig((old) => ({ ...old, drawings: value })); } } } catch { /* disposal can race a selection event */ }
    setRevision((value) => value + 1);
  }
  function replacePriceSeries(nextData: readonly Candle[], nextConfig = config): void {
    const chart = chartRef.current;
    if (chart === null) return;
    if (styleRef.current === null) styleRef.current = createExperimentalChartStyleController(chart, nextData, { idPrefix: "docs-price" });
    else styleRef.current.setData(nextData);
    styleRef.current.setStyle(nextConfig.style, { lineWidth: nextConfig.lineWidth, color: nextConfig.colors.line, upColor: nextConfig.colors.up, downColor: nextConfig.colors.down, hollowUpColor: nextConfig.colors.up, fillColor: nextConfig.colors.line, fillOpacity: 0.2 });
  }
  function addIndicator(meta: IndicatorMetadata): void {
    const choice: IndicatorChoice = { instanceId: "play-" + meta.id.toLowerCase() + "-" + (++instanceSequence.current).toString(36), id: meta.id, pane: meta.overlay ? "overlay" : "new", parameters: defaultParameters(meta), color: palette[config.indicators.length % palette.length] ?? "#4d9cfa", visible: true };
    patch({ indicators: [...config.indicators, choice] }); setEditing(choice.instanceId);
  }
  function updateIndicator(id: string, value: Partial<IndicatorChoice>): void { patch({ indicators: config.indicators.map((item) => item.instanceId === id ? { ...item, ...value } : item) }); }
  function pickDrawing(tool: DrawingToolDefinition): void { try { chartRef.current?.startDrawing(tool.type, { snap, keepActive: false }); setRecent((old) => [tool.type, ...old.filter((item) => item !== tool.type)].slice(0, 5)); message((tool.name ?? tool.type) + " selected · place it on the chart"); } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); } }
  function exportConfig(): void { try { const value = { ...config, drawings: chartRef.current?.serializeDrawings() ?? config.drawings }; const blob = new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }); const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = "openkline-playground-v2.json"; link.click(); URL.revokeObjectURL(url); } catch (reason) { setError("Export failed: " + (reason instanceof Error ? reason.message : String(reason))); } }
  function importConfig(text: string): void { try { const value = parseConfig(text); setPersistReady(true); setConfig(value); drawingSnapshotApplied.current = ""; setError(""); message("Configuration imported and validated."); } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); } }
  async function share(): Promise<void> { try { const text = JSON.stringify({ ...config, drawings: { version: 1, drawings: [] } }); const bytes = new TextEncoder().encode(text); if (bytes.length > 4_000) throw new Error("Configuration is too large for a share URL. Export JSON instead."); const encoded = btoa(String.fromCharCode(...bytes)); if (encoded.length > 5_500) throw new Error("Configuration is too large for a share URL. Export JSON instead."); const url = new URL(location.href); url.searchParams.set("config", encoded); history.replaceState(null, "", url); await navigator.clipboard.writeText(url.toString()); message("Share URL copied. Drawings are omitted from this bounded URL."); } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); } }
  async function copyCode(): Promise<void> { try { await navigator.clipboard.writeText(generated); message("Code copied."); } catch { setError("Clipboard unavailable. Select and copy the code manually."); } }
  function downloadCode(): void { const url = URL.createObjectURL(new Blob([generated], { type: "text/plain" })); const link = document.createElement("a"); link.href = url; link.download = "openkline-example." + (framework === "javascript" ? "js" : framework === "react" || framework === "next" ? "tsx" : "ts"); link.click(); URL.revokeObjectURL(url); }

  useEffect(() => { if (!persistReady) return; try { localStorage.setItem("openkline-playground-config-v2", JSON.stringify(config)); } catch { setNotice("Storage is unavailable. Export JSON to keep this configuration."); } }, [config, persistReady]);
  useEffect(() => { try { localStorage.setItem("openkline-playground-favorites", JSON.stringify(favorites)); } catch { /* favorites are optional */ } }, [favorites]);
  useEffect(() => {
    if (host.current === null) return;
    const chart = createChart(host.current, { autoSize: false, width: host.current.clientWidth, height: host.current.clientHeight || config.chartHeight, theme: { background: config.colors.background, grid: config.colors.grid }, direction: config.direction, locale: config.locale, timeZone: config.timeZone, interaction: { crosshair: config.crosshair }, priceScale: { mode: config.priceScale, axisPosition: config.direction === "rtl" ? "right" : "left" } });
    chartRef.current = chart; bars.current = [...data]; styleRef.current = createExperimentalChartStyleController(chart, data, { idPrefix: "docs-price" }); styleRef.current.setStyle(config.style, { lineWidth: config.lineWidth, color: config.colors.line, upColor: config.colors.up, downColor: config.colors.down, hollowUpColor: config.colors.up, fillColor: config.colors.line, fillOpacity: 0.2 });
    setRevision((value) => value + 1);
    const stopSelection = chart.subscribe("drawingSelection", refreshDrawings);
    const stopIndicators = chart.subscribe("indicatorChange", () => setRevision((old) => old + 1));
    if (config.drawings.drawings.length > 0) { try { chart.restoreDrawings(config.drawings); drawingSnapshotApplied.current = JSON.stringify(config.drawings); } catch (reason) { setError("Saved drawings could not be restored: " + (reason instanceof Error ? reason.message : String(reason))); } }
    else drawingSnapshotApplied.current = JSON.stringify(config.drawings);
    return () => { stopSelection(); stopIndicators(); if (timer.current !== null) clearInterval(timer.current); timer.current = null; for (const api of indicatorApis.current.values()) { try { api.remove(); } catch { /* chart teardown releases registered resources */ } } indicatorApis.current.clear(); styleRef.current?.dispose(); styleRef.current = null; chart.destroy(); chartRef.current = null; };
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
    bars.current = [...data];
    styleRef.current?.setData(data);
  }, [data]);
  useEffect(() => {
    const chart = chartRef.current; if (chart === null) return;
    styleRef.current?.setStyle(config.style, { lineWidth: config.lineWidth, color: config.colors.line, upColor: config.colors.up, downColor: config.colors.down, hollowUpColor: config.colors.up, fillColor: config.colors.line, fillOpacity: 0.2 });
    const hasVolume = chart.getSeriesIds().includes("playground-volume");
    if (config.volume && config.style !== "volume" && !hasVolume) volumeRef.current = chart.addVolumeSeries({ id: "playground-volume", title: "Volume", style: { upColor: config.colors.up, downColor: config.colors.down } });
    else if ((!config.volume || config.style === "volume") && hasVolume) { chart.removeSeries("playground-volume"); volumeRef.current = null; }
    if (volumeRef.current !== null) {
      volumeRef.current.setStyle({ upColor: config.colors.up, downColor: config.colors.down });
      volumeRef.current.setData(data.map((bar) => ({ time: bar.time, value: bar.volume ?? 0, color: bar.close >= bar.open ? config.colors.up : config.colors.down })));
    }
  }, [config.colors, config.lineWidth, config.style, config.volume, data]);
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
  useEffect(() => { if (!running || chartRef.current === null) return; timer.current = window.setInterval(() => {
    const chart = chartRef.current; const last = bars.current.at(-1); if (chart === null || last === undefined) return;
    tick.current += 1;
    const append = tick.current % 4 !== 0; const delta: Record<string, number> = { "1m": 60_000, "5m": 300_000, "15m": 900_000, "1h": 3_600_000, "1d": 86_400_000 };
    const close = Math.max(0.0001, last.close + Math.sin(tick.current * 0.73) * last.close * 0.0005);
    const bar = { ...last, time: append ? last.time + (delta[config.timeframe] ?? 60_000) : last.time, open: append ? last.close : last.open, close, high: Math.max(last.high, close), low: Math.min(last.low, close), volume: (last.volume ?? 0) + 10 };
    if (append) bars.current.push(bar); else bars.current[bars.current.length - 1] = bar;
    styleRef.current?.update(bar); setRevision((old) => old + 1);
    volumeRef.current?.update({ time: bar.time, value: bar.volume ?? 0, color: bar.close >= bar.open ? config.colors.up : config.colors.down });
  }, Math.max(250, 1_000 / speed)); return () => { if (timer.current !== null) clearInterval(timer.current); timer.current = null; }; }, [config.colors, config.profile, config.style, config.timeframe, running, speed]);
  useEffect(() => () => { if (noticeTimer.current !== null) clearTimeout(noticeTimer.current); }, []);
  useEffect(() => { const move = (event: PointerEvent): void => { if (resizeStart.current !== null) setLeftWidth(Math.max(260, Math.min(500, resizeStart.current.width + event.clientX - resizeStart.current.x))); }; const up = (): void => { resizeStart.current = null; }; window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); return () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); }; }, []);

  const edit = config.indicators.find((item) => item.instanceId === editing);
  const editMeta = edit === undefined ? undefined : catalog.find((item) => item.id === edit.id);
  const categories = [...new Set(drawings.map((item) => item.category ?? "shape"))];
  return <section className={"playground " + (fullscreen ? "playground-fullscreen" : "")}>
    <div className="play-toolbar"><div className="play-toolbar-left"><span className="live-indicator"><i /> {chartRef.current === null ? "Chart starting" : "Chart ready"}</span><button className="control-button" onClick={() => setRunning(!running)}>{running ? "Ⅱ Pause fixture" : "▶ Simulate updates"}</button><label className="speed-control"><span>Speed</span><select value={speed} onChange={(event) => setSpeed(Number(event.target.value))}><option value="0.5">0.5×</option><option value="1">1×</option><option value="2">2×</option><option value="4">4×</option></select></label></div><div className="play-toolbar-right"><button className="control-button" onClick={exportConfig}>Export JSON</button><button className="control-button" onClick={() => importRef.current?.click()}>Import</button><input ref={importRef} type="file" accept=".json,application/json" hidden onChange={(event) => { const file = event.target.files?.[0]; if (!file) return; if (file.size > 256_000) setError("Import is limited to 256 KB."); else void file.text().then(importConfig).catch(() => setError("Could not read the selected file.")); event.target.value = ""; }} /><button className="control-button" onClick={share}>Share</button><button className="control-button" onClick={() => { setPersistReady(true); setConfig({ ...defaults, direction, locale: locale === "fa" ? "fa-IR" : "en-US" }); drawingSnapshotApplied.current = ""; setError(""); }}>Reset</button><button className="icon-button compact-icon" aria-label="Toggle fullscreen preview" onClick={() => setFullscreen(!fullscreen)}>{fullscreen ? "⤢" : "⛶"}</button></div></div>
    {error ? <div className="play-error" role="alert"><b>Configuration error</b><span>{error}</span><button aria-label="Dismiss error" onClick={() => setError("")}>×</button></div> : null}
    {notice ? <div className="play-notice" role="status">{notice}</div> : null}
    <div className="play-tabs" role="tablist" aria-label="Playground panels">{(["preview", "settings", "code"] as const).map((value) => <button key={value} role="tab" aria-selected={mobilePanel === value} onClick={() => setMobilePanel(value)}>{value === "preview" ? "Chart" : value === "settings" ? "Settings" : "Code"}</button>)}</div>
    <div className={"playground-body panel-" + mobilePanel} style={{ "--settings-width": leftWidth + "px" } as CSSProperties}>
      <aside className="play-settings"><div className="settings-scroll"><div className="setting-section-tabs">{(["chart", "data", "indicators", "drawings"] as const).map((value) => <button className={section === value ? "selected" : ""} key={value} onClick={() => setSection(value)}>{value === "chart" ? "Chart" : value === "data" ? "Data" : value === "indicators" ? "Indicators " + config.indicators.length : "Drawings"}</button>)}</div>
        {section === "chart" ? <div className="setting-group">
          <h3>Chart presentation</h3>
          <label className="control-field"><span>Chart style</span><select value={config.style} onChange={(event) => patch({ style: event.target.value as ExperimentalChartStyleId })}>{["candles", "lines", "range", "volume"].map((group) => <optgroup key={group} label={group[0]!.toUpperCase() + group.slice(1)}>{styleCatalog.filter((item) => item.category === group).map((item) => <option value={item.id} key={item.id}>{item.name}{item.experimental ? " · experimental" : ""}</option>)}</optgroup>)}</select></label>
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
          <div className="button-row"><button className="secondary-button small-button" onClick={() => { const next = dataFor(config, data.length + 20); bars.current = next; replacePriceSeries(next); message("Loaded 20 earlier simulated bars."); }}>Load earlier history</button><button className="secondary-button small-button" onClick={() => { const next = [...bars.current]; const index = Math.max(0, next.length - 8); if (next[index]) next[index] = { ...next[index]!, close: next[index]!.close * 1.02, high: Math.max(next[index]!.high, next[index]!.close * 1.02) }; bars.current = next; replacePriceSeries(next); message("Corrected one historical bar."); }}>Historical correction</button></div>
          <p className="control-note">Live simulation uses deterministic appends and latest replacements. The one-million option is an explicit browser stress test.</p>
        </div> : null}
        {section === "indicators" ? <div className="setting-group"><h3>Indicator registry <small>{catalog.length} built-ins</small></h3><label className="search-field compact-search"><span>⌕</span><input value={indicatorSearch} onChange={(event) => setIndicatorSearch(event.target.value)} aria-label="Search indicator catalog" placeholder="Search by name or category" /></label><Field label="Category" value={indicatorCategory} options={["all", ...indicatorCategories]} onChange={setIndicatorCategory} /><div className="indicator-catalog">{filteredIndicators.map((meta) => <button className="indicator-catalog-item" key={meta.id} onClick={() => addIndicator(meta)}><b>+</b><span><strong>{meta.name}</strong><small>{meta.category ?? "custom"} · {meta.description}</small></span></button>)}</div><h3 className="subheading">Independent instances <small>{config.indicators.length}</small></h3>{config.indicators.map((choice) => <div className="indicator-instance" key={choice.instanceId}><div className="instance-top"><i style={{ background: choice.color }} /><b>{catalog.find((meta) => meta.id === choice.id)?.name ?? choice.id}</b><button aria-label="Edit indicator parameters" onClick={() => setEditing(choice.instanceId)}>⚙</button><button aria-label="Remove indicator" onClick={() => patch({ indicators: config.indicators.filter((item) => item.instanceId !== choice.instanceId) })}>×</button></div><div className="instance-bottom"><span>{choice.pane === "new" ? "Separate pane" : "Overlay"}</span><input type="color" aria-label="Indicator output color" value={choice.color} onChange={(event) => updateIndicator(choice.instanceId, { color: event.target.value })} /><label><input type="checkbox" checked={choice.visible} onChange={(event) => updateIndicator(choice.instanceId, { visible: event.target.checked })} /> Visible</label><button className="text-button" onClick={() => setEditing(choice.instanceId)}>Settings</button></div></div>)}</div> : null}
        {section === "drawings" ? <div className="setting-group"><h3>Drawing catalog <small>{drawings.length} canonical tools</small></h3><label className="search-field compact-search"><span>⌕</span><input value={drawingSearch} onChange={(event) => setDrawingSearch(event.target.value)} aria-label="Search drawing tools" placeholder="Search drawings" /></label><Field label="Category" value={category} options={["all", ...categories]} onChange={setCategory} /><Field label="Snap mode" value={snap} options={["none", "weak", "strong", "visible-ohlc", "indicator"]} onChange={(value) => setSnap(value as typeof snap)} /><div className="tool-favorites">{favorites.map((type) => { const tool = drawings.find((item) => item.type === type); return tool ? <button className="secondary-button small-button" key={type} onClick={() => pickDrawing(tool)}>★ {tool.name ?? type}</button> : null; })}{recent.map((type) => { const tool = drawings.find((item) => item.type === type); return tool ? <button className="text-button" key={"recent-" + type} onClick={() => pickDrawing(tool)}>Recent: {tool.name ?? type}</button> : null; })}</div><div className="drawing-tool-grid">{filteredTools.map((tool) => <div className="drawing-tool-row" key={tool.type}><button className="drawing-tool" onClick={() => pickDrawing(tool)} title={tool.name}>{tool.icon ?? "◇"}<small>{tool.name ?? tool.type}</small></button><button className="favorite-mini" aria-label={(favorites.includes(tool.type) ? "Remove " : "Add ") + (tool.name ?? tool.type) + " favorite"} onClick={() => setFavorites((old) => old.includes(tool.type) ? old.filter((item) => item !== tool.type) : [...old, tool.type])}>{favorites.includes(tool.type) ? "★" : "☆"}</button></div>)}</div><div className="button-row"><button className="secondary-button small-button" onClick={() => { chartRef.current?.undoDrawing(); refreshDrawings(); }}>Undo</button><button className="secondary-button small-button" onClick={() => { chartRef.current?.redoDrawing(); refreshDrawings(); }}>Redo</button><button className="danger-button small-button" onClick={() => setClearConfirm(true)}>Clear drawings</button></div><h3 className="subheading">Object Tree <small>{drawingRows.length}</small></h3>{drawingRows.map((item) => <div className="object-row" key={item.id}><button className="object-title" onClick={() => chartRef.current?.selectDrawing(item.id)}>{item.name ?? item.type}</button><input type="color" aria-label="Drawing color" value={item.style.color ?? "#4d9cfa"} onChange={(event) => { chartRef.current?.setDrawingStyle(item.id, { color: event.target.value }); refreshDrawings(); }} /><label title="Visible"><input type="checkbox" checked={item.style.visible !== false} onChange={(event) => { chartRef.current?.setDrawingVisibility(item.id, event.target.checked); refreshDrawings(); }} /></label><label title="Locked"><input type="checkbox" checked={item.style.locked === true} onChange={(event) => { chartRef.current?.setDrawingLocked(item.id, event.target.checked); refreshDrawings(); }} /></label><button aria-label="Remove drawing" onClick={() => { chartRef.current?.removeDrawing(item.id); refreshDrawings(); }}>×</button></div>)}<p className="control-note">Tool placement is handled by the chart. Drawing styles and lock state use Core's drawing ownership rules.</p></div> : null}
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
