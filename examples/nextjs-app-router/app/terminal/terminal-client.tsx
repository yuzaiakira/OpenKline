"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, PointerEvent as ReactPointerEvent, ReactNode } from "react";
import { FinancialChart } from "@openkline/react";
import type { AlertDefinition, Candle, Chart, ChartIndicatorApi, CrosshairMoveEvent, DrawingSnapshot, DrawingSnapMode, DrawingStyle, IndicatorMetadata, IndicatorResult, ReplayApi, ReplayStatus, SeriesStyle, StudioAppliedIndicatorRef, WorkspaceDocument, WorkspaceIndicator } from "openkline";
import { builtInDrawingTools, createDefaultIndicatorRegistry } from "openkline";
import { ExperimentalChartPresentation, validateChartStyleSettings, type ChartStyleId, type ChartStyleSettingValue } from "openkline/experimental/chart-styles";
import { buildDrawingToolCatalog, drawingToolGroupLabel, filterDrawingToolCatalog, listDrawingToolGroups } from "../../../../src/design-system/drawing-catalog.js";
import { OpenKlineIcon } from "../shared-icon";
import { StrategyTester } from "../strategy-tester";
import { PaperTradingPanel } from "../paper-trading-panel";
import { KlineScriptStudioEditor } from "../klinescript-studio-editor";
import { TerminalIndicatorExplorer } from "./terminal-indicator-explorer";
import { ObjectTreeVirtualList, type ObjectTreeVirtualRow } from "../object-tree-virtual-list";
import { ChartCrosshairStore } from "../chart-crosshair-store";
import { TrustedPluginPanel } from "../trusted-plugin-panel";
import { useChartCrosshair } from "../chart-crosshair-hook";
import styles from "./terminal.module.css";
import { chartPresentationTheme, chartSeriesPalette } from "../chart-presentation-theme";
import { TerminalMultiChart, type TerminalPanelConfig } from "./terminal-multi-chart";
import { ChartStyleSelectorHost } from "../chart-style-selector-host";
import { applicationDirection, applicationText, type ApplicationLocale } from "../application-locale";
import { buildCandles, DEFAULT_SYMBOL, DEFAULT_TIMEFRAME, financialSettingsFor, formatFinancialNumber, formatPrice, linePoints, quoteFor, registryChartStyle, seriesStyleFor, settingsForStyle, symbolInfo, SYMBOLS, terminalChartType, TIMEFRAMES, volumePoints, type ChartType, type Timeframe } from "./terminal-data";
import {
  DEFAULT_SHORTCUT_MAP,
  DEFAULT_TOOLBAR_ORDER,
  TERMINAL_LEGACY_WORKSPACE_KEY,
  TERMINAL_PREFERENCES_KEY,
  createDefaultTerminalPreferences,
  migrateLegacyTerminalWorkspace,
  parseTerminalPreferences,
  parseTerminalPreferencesText,
  serializeTerminalPreferences,
  type TerminalDensity,
  type TerminalPreferencesDocument,
  type TerminalToolbarPreset,
  type TerminalWorkspaceRecord,
} from "./terminal-preferences";

type ThemeName = "dark" | "light";
type DockTab = "script" | "strategy" | "replay" | "paper" | "analytics";
type SidebarTab = "watchlist" | "details" | "alerts" | "objects";
const SIDEBAR_TABS: readonly SidebarTab[] = ["watchlist", "details", "alerts", "objects"];
type MenuName = "symbol" | "indicators" | "layout" | null;

interface SeriesController {
  setData(data: readonly unknown[]): void;
}

interface TerminalSeries {
  price?: SeriesController;
  ohlc?: SeriesController;
  hollow?: SeriesController;
  heikin?: SeriesController;
  line?: SeriesController;
  area?: SeriesController;
  baseline?: SeriesController;
  volume?: SeriesController;
}

function TerminalOhlcReadout({ store, symbol, latestCandle, lastPrice, positive, locale }: {
  readonly store: ChartCrosshairStore;
  readonly symbol: string;
  readonly latestCandle: Candle | undefined;
  readonly lastPrice: number;
  readonly positive: boolean;
  readonly locale: ApplicationLocale;
}) {
  const crosshair = useChartCrosshair(store);
  const value = crosshair?.series.find((item) => item.id === "terminal-price")?.value;
  const candle = value !== null && value !== undefined && "open" in value ? value : undefined;
  return <div className={styles.ohlcLegend} aria-live="polite"><span>O <strong>{formatPrice(candle?.open ?? latestCandle?.open ?? lastPrice, symbol, locale)}</strong></span><span>H <strong>{formatPrice(candle?.high ?? latestCandle?.high ?? lastPrice, symbol, locale)}</strong></span><span>L <strong>{formatPrice(candle?.low ?? latestCandle?.low ?? lastPrice, symbol, locale)}</strong></span><span>C <strong className={positive ? styles.upText : styles.downText}>{formatPrice(crosshair?.price ?? lastPrice, symbol, locale)}</strong></span></div>;
}

function TerminalCrosshairTime({ store, locale }: { readonly store: ChartCrosshairStore; readonly locale: ApplicationLocale }) {
  const crosshair = useChartCrosshair(store);
  const chartTime = crosshair?.time === null || crosshair?.time === undefined
    ? "Live sample"
    : new Date(crosshair.time).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });
  return <span>{chartTime}</span>;
}

const STORAGE_KEY = TERMINAL_LEGACY_WORKSPACE_KEY;
const IDLE_REPLAY_STATUS: ReplayStatus = { state: "idle", currentIndex: null, currentTimestamp: null, totalBars: 0, speed: 1 };

interface TerminalWorkspaceEnvelope {
  readonly version: 2;
  readonly layout: "1" | "2" | "4";
  readonly activePanelId: string;
  readonly theme: ThemeName;
  readonly sidebarOpen: boolean;
  readonly sidebarTab: SidebarTab;
  readonly dockOpen: boolean;
  readonly dockTab: DockTab;
  readonly symbol: string;
  readonly timeframe: Timeframe;
  readonly chartType: ChartType;
  readonly volumeVisible: boolean;
  readonly enabledIndicators: readonly string[];
  readonly watchlist: readonly string[];
  readonly panels: readonly TerminalPanelConfig[];
  readonly chart?: WorkspaceDocument;
  readonly charts?: readonly { readonly panelId: string; readonly workspace: WorkspaceDocument }[];
}

interface TerminalPaletteCommand {
  readonly id: string;
  readonly label: string;
  readonly detail: string;
  readonly execute: () => void;
}

type TerminalDialogAction =
  | "create-workspace"
  | "rename-workspace"
  | "duplicate-workspace"
  | "delete-workspace"
  | "reset-workspace"
  | "toolbar-preset"
  | "drawing-style-preset";

interface TerminalDialogState {
  readonly action: TerminalDialogAction;
  readonly mode: "text" | "confirm";
  readonly title: string;
  readonly description: string;
  readonly label?: string;
  readonly targetId?: string;
  readonly defaultValue?: string;
  readonly value: string;
  readonly error: string | null;
}

function panelsFor(layout: "1" | "2" | "4", symbol: string, timeframe: Timeframe): TerminalPanelConfig[] {
  const defaults = [symbol, "ETH-USD", "AAPL", "EURUSD"];
  return defaults.slice(0, Number(layout)).map((panelSymbol, index) => ({
    id: `chart-${index + 1}`,
    symbol: index === 0 ? symbol : panelSymbol,
    timeframe: index === 0 ? timeframe : index === 1 ? "15m" : index === 2 ? "1h" : "4h",
  }));
}

function isTerminalWorkspaceEnvelope(value: unknown): value is TerminalWorkspaceEnvelope {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Partial<TerminalWorkspaceEnvelope>;
  if (candidate.version !== 2 || (candidate.layout !== "1" && candidate.layout !== "2" && candidate.layout !== "4")) return false;
  if (typeof candidate.symbol !== "string" || typeof candidate.timeframe !== "string" || typeof candidate.activePanelId !== "string" || !Array.isArray(candidate.watchlist) || !candidate.watchlist.every((item) => typeof item === "string")) return false;
  if (!Array.isArray(candidate.panels) || candidate.panels.length !== Number(candidate.layout)) return false;
  return candidate.panels.every((panel) => typeof panel === "object" && panel !== null && typeof panel.id === "string" && typeof panel.symbol === "string" && typeof panel.timeframe === "string");
}
const terminalIndicatorRegistry = createDefaultIndicatorRegistry();

function indicatorDefaultParameters(metadata: IndicatorMetadata): Record<string, unknown> {
  return Object.fromEntries(metadata.parameters.map((parameter) => {
    const fallback = parameter.name === "anchorTime"
      ? Date.UTC(2026, 1, 1)
      : parameter.values?.[0] ?? parameter.min ?? (parameter.type === "boolean" ? false : "");
    return [parameter.name, parameter.defaultValue ?? fallback];
  }));
}

const INDICATORS = terminalIndicatorRegistry.listMetadata().map((metadata) => {
  const parameters = indicatorDefaultParameters(metadata);
  const parameterSummary = Object.entries(parameters).map(([name, value]) => `${name} ${String(value)}`).join(" · ");
  return {
    id: metadata.id,
    label: metadata.name,
    short: metadata.outputs.map((output) => output.title).join(" / "),
    pane: metadata.overlay === true ? "main" as const : "new" as const,
    category: metadata.category ?? "custom",
    description: metadata.description,
    metadata,
    parameters,
    parameterSummary,
  };
});

const DRAWING_TOOLS = buildDrawingToolCatalog(builtInDrawingTools, undefined, { includeCursor: true });

const TOOLBAR_TOOL_IDS = ["indicators", "volume", "settings", "alerts", "replay"] as const;
type ToolbarToolId = (typeof TOOLBAR_TOOL_IDS)[number];

const TOOLBAR_TOOL_LABELS: Readonly<Record<ToolbarToolId, string>> = {
  indicators: "Indicators",
  volume: "Volume",
  settings: "Settings",
  alerts: "Alerts",
  replay: "Replay",
};

const DRAWING_STYLE_PRESETS: Readonly<Record<string, DrawingStyle>> = {
  default: { color: chartSeriesPalette("dark").accent, lineWidth: 2, visible: true, locked: false },
  support: { color: chartSeriesPalette("dark").up, lineWidth: 2, visible: true, locked: false },
  risk: { color: chartSeriesPalette("dark").down, lineWidth: 2, visible: true, locked: false },
};

const CHART_SERIES_IDS = ["terminal-price", "terminal-ohlc", "terminal-hollow", "terminal-heikin", "terminal-line", "terminal-area", "terminal-baseline"] as const;

function storedChartStyleSettings(): Partial<Record<ChartStyleId, Readonly<Record<string, ChartStyleSettingValue>>>> {
  if (typeof window === "undefined") return {};
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem("openkline-terminal-chart-style-settings-v1") ?? "null");
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return {};
    const result: Partial<Record<ChartStyleId, Readonly<Record<string, ChartStyleSettingValue>>>> = {};
    for (const [style, settings] of Object.entries(raw)) {
      try { result[style as ChartStyleId] = validateChartStyleSettings(style as ChartStyleId, settings as Record<string, unknown>); }
      catch { /* Invalid per-style settings fall back to registry defaults. */ }
    }
    return result;
  } catch { return {}; }
}

function syntheticDrawingSnapshot(chart: Chart): Array<{ id: string; type: string; points: Array<{ time: number; price: number }>; color?: string; lineWidth?: number; visible?: boolean }> {
  return chart.getDrawings().map((drawing) => ({
    id: drawing.id,
    type: drawing.type,
    points: drawing.points.map((point) => ({ time: point.time, price: point.price })),
    ...(drawing.style.color === undefined ? {} : { color: drawing.style.color }),
    ...(drawing.style.lineWidth === undefined ? {} : { lineWidth: drawing.style.lineWidth }),
    ...(drawing.style.visible === undefined ? {} : { visible: drawing.style.visible }),
  }));
}

function indicatorId(indicator: string): string {
  return `terminal-indicator-${indicator.toLowerCase()}`;
}

function indicatorDefinition(indicator: string) {
  return INDICATORS.find((item) => item.id === indicator);
}

interface StressInstrument {
  readonly symbol: string;
  readonly name: string;
  readonly price: number;
  readonly percent: number;
}

function buildStressCatalog(size: number): StressInstrument[] {
  return Array.from({ length: size }, (_, index) => ({
    symbol: `SYN${String(index).padStart(5, "0")}`,
    name: `Synthetic instrument ${index}`,
    price: 100 + (index % 500) / 10,
    percent: ((index % 37) - 18) / 10,
  }));
}

function TerminalStressWatchlist({ records, query, locale, onSelect }: { readonly records: readonly StressInstrument[]; readonly query: string; readonly locale: ApplicationLocale; readonly onSelect: (symbol: string) => void }): ReactNode {
  const [scrollTop, setScrollTop] = useState(0);
  const [activeIndex, setActiveIndex] = useState(0);
  const [quoteTick, setQuoteTick] = useState(0);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const rowHeight = 48;
  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return normalized === ""
      ? records
      : records.filter((record) => `${record.symbol} ${record.name}`.toLowerCase().includes(normalized));
  }, [query, records]);
  useEffect(() => {
    setActiveIndex(0);
    setScrollTop(0);
    viewportRef.current?.scrollTo({ top: 0 });
  }, [query, records]);
  useEffect(() => {
    const timer = window.setInterval(() => setQuoteTick((value) => value + 1), 1_000);
    return () => window.clearInterval(timer);
  }, []);
  const start = Math.max(0, Math.floor(scrollTop / rowHeight) - 6);
  const end = Math.min(filtered.length, start + 30);
  const visible = filtered.slice(start, end);
  const focusIndex = (nextIndex: number): void => {
    const next = Math.max(0, Math.min(filtered.length - 1, nextIndex));
    setActiveIndex(next);
    const nextTop = next * rowHeight;
    const viewport = viewportRef.current;
    if (viewport !== null) viewport.scrollTo({ top: nextTop, behavior: "auto" });
    window.requestAnimationFrame(() => viewportRef.current?.querySelector<HTMLButtonElement>(`[data-stress-index="${next}"]`)?.focus());
  };
  return <div ref={viewportRef} className={styles.watchlistRows} data-terminal-stress-watchlist data-stress-count={records.length} data-stress-quote-tick={quoteTick} style={{ maxHeight: "min(55vh, 560px)", overflowY: "auto" }} onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}>
    {filtered.length === 0 ? <div className={styles.emptyState}>No synthetic symbols match this search.</div> : <div style={{ position: "relative", height: `${filtered.length * rowHeight}px` }}>
      {visible.map((record, offset) => {
        const index = start + offset;
        const last = record.price + Math.sin((quoteTick + index) / 7) * 0.04;
        const percent = record.percent + Math.sin((quoteTick + index) / 11) * 0.01;
        const positive = percent >= 0;
        return <div className={styles.watchlistRowWrap} key={record.symbol} style={{ position: "absolute", insetInline: 0, top: index * rowHeight, height: rowHeight }}>
          <button type="button" data-stress-index={index} data-stress-symbol={record.symbol} aria-selected={activeIndex === index} className={`${styles.watchlistRow} ${activeIndex === index ? styles.watchlistSelected : ""}`} onClick={() => { setActiveIndex(index); onSelect(record.symbol); }} onKeyDown={(event) => { if (event.key === "ArrowDown") { event.preventDefault(); focusIndex(index + 1); } else if (event.key === "ArrowUp") { event.preventDefault(); focusIndex(index - 1); } else if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onSelect(record.symbol); } }}>
            <span className={styles.watchSymbol}><strong><bdi dir="ltr">{record.symbol}</bdi></strong><small>{record.name}</small></span>
            <span className={styles.watchLast}>{formatPrice(last, record.symbol, locale)}</span>
            <span className={positive ? styles.upText : styles.downText}>{positive ? "+" : ""}{formatFinancialNumber(percent, locale)}%</span>
          </button>
          <span aria-hidden="true" />
        </div>;
      })}
    </div>}
  </div>;
}

function syncMainPaneDiagnostics(target: Chart, root: HTMLElement | null): void {
  try {
    const canvas = root?.querySelector("canvas");
    const bounds = target.getPrimaryDrawingPaneBounds();
    if (!(canvas instanceof HTMLCanvasElement) || bounds === null || bounds.chartWidth <= 0 || bounds.chartHeight <= 0) return;
    canvas.dataset.openklineMainPane = JSON.stringify({
      topFraction: Number((bounds.top / bounds.chartHeight).toFixed(4)),
      bottomFraction: Number((bounds.bottom / bounds.chartHeight).toFixed(4)),
      leftFraction: Number((bounds.left / bounds.chartWidth).toFixed(4)),
      rightFraction: Number((bounds.right / bounds.chartWidth).toFixed(4)),
      chartWidth: bounds.chartWidth,
      chartHeight: bounds.chartHeight,
      paneCount: target.getPaneIds().length,
    });
  } catch {
    return;
  }
}

export default function TerminalClient() {
  const rootRef = useRef<HTMLDivElement>(null);
  const shellRenderCountRef = useRef(0);
  shellRenderCountRef.current += 1;
  const [renderMetricsEnabled, setRenderMetricsEnabled] = useState(false);
  const crosshairStoreRef = useRef<ChartCrosshairStore | null>(null);
  if (crosshairStoreRef.current === null) crosshairStoreRef.current = new ChartCrosshairStore();
  const crosshairStore = crosshairStoreRef.current;
  const publishCrosshair = useCallback((event: CrosshairMoveEvent | null): void => crosshairStore.publish(event), [crosshairStore]);
  const chartRef = useRef<Chart | null>(null);
  const chartPresentationRef = useRef<ExperimentalChartPresentation | null>(null);
  const singleChartHostRef = useRef<HTMLDivElement | null>(null);
  const sourceCandlesRef = useRef<Candle[]>([]);
  const syntheticDrawingPointsRef = useRef<Array<{ time: number; price: number }>>([]);
  const activeToolRef = useRef<string | null>(null);
  const symbolRef = useRef(DEFAULT_SYMBOL);
  const seriesRef = useRef<TerminalSeries>({});
  const replayRef = useRef<ReplayApi | null>(null);
  const panelWorkspacesRef = useRef(new Map<string, WorkspaceDocument>());
  const unsubscribeRef = useRef<(() => void)[]>([]);
  const [symbol, setSymbol] = useState(DEFAULT_SYMBOL);
  symbolRef.current = symbol;
  const [timeframe, setTimeframe] = useState<Timeframe>(DEFAULT_TIMEFRAME);
  const [chartType, setChartType] = useState<ChartType>("candles");
  const [chartStyleSettings, setChartStyleSettings] = useState(storedChartStyleSettings);
  useEffect(() => {
    try { window.localStorage.setItem("openkline-terminal-chart-style-settings-v1", JSON.stringify(chartStyleSettings)); }
    catch { setNotice("Style settings could not be saved in this browser session."); }
  }, [chartStyleSettings]);
  const [theme, setTheme] = useState<ThemeName>("dark");
  const [applicationLocale, setApplicationLocale] = useState<ApplicationLocale>("en-US");
  const text = (key: Parameters<typeof applicationText>[1]): string => applicationText(applicationLocale, key);
  const [menu, setMenu] = useState<MenuName>(null);
  const [symbolQuery, setSymbolQuery] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>("watchlist");
  const sidebarSwipeStartRef = useRef<{ readonly x: number; readonly y: number } | null>(null);
  const [watchlistQuery, setWatchlistQuery] = useState("");
  const [watchlist, setWatchlist] = useState<string[]>(() => SYMBOLS.map((item) => item.symbol));
  const [watchlistAddMode, setWatchlistAddMode] = useState(false);
  const [dockOpen, setDockOpen] = useState(false);
  const [dockTab, setDockTab] = useState<DockTab>("analytics");
  const [layout, setLayout] = useState<"1" | "2" | "4">("1");
  const [panels, setPanels] = useState<TerminalPanelConfig[]>(() => panelsFor("1", DEFAULT_SYMBOL, DEFAULT_TIMEFRAME));
  const [activePanelId, setActivePanelId] = useState("chart-1");
  const [drawingsExpanded, setDrawingsExpanded] = useState(false);
  const [drawingCatalogSearch, setDrawingCatalogSearch] = useState("");
  const [drawingCatalogCategory, setDrawingCatalogCategory] = useState("all");
  const [activeTool, setActiveTool] = useState<string | null>(null);
  activeToolRef.current = activeTool;
  symbolRef.current = symbol;
  const [drawingSnapMode, setDrawingSnapMode] = useState<DrawingSnapMode>("visible-ohlc");
  const [selectedDrawing, setSelectedDrawing] = useState<string | null>(null);
  const [enabledIndicators, setEnabledIndicators] = useState<string[]>(["SMA", "RSI"]);
  const [activeIndicatorInstances, setActiveIndicatorInstances] = useState<WorkspaceIndicator[]>([]);
  const [indicatorResults, setIndicatorResults] = useState<Record<string, IndicatorResult>>({});
  const [volumeVisible, setVolumeVisible] = useState(true);
  const [chartReady, setChartReady] = useState(false);
  const [chartEpoch, setChartEpoch] = useState(0);
  const [notice, setNotice] = useState("Simulated data · OpenKline engine ready");
  const [alerts, setAlerts] = useState<AlertDefinition[]>([]);
  const [alertThreshold, setAlertThreshold] = useState(0);
  const [script, setScript] = useState('indicator("Terminal EMA")\nplot(ta.ema(close, 21), title="EMA 21", color="#5b8cff")');
  const [scriptRevision, setScriptRevision] = useState(0);
  const [replayStatus, setReplayStatus] = useState<ReplayStatus>(IDLE_REPLAY_STATUS);
  const [replayStartIndex, setReplayStartIndex] = useState(0);
  const [analytics, setAnalytics] = useState("Chart analytics are derived from local OHLCV sample data.");
  const [restoredPanelWorkspaces, setRestoredPanelWorkspaces] = useState<Record<string, WorkspaceDocument>>({});
  const [density, setDensity] = useState<TerminalDensity>("comfortable");
  const [sidebarWidth, setSidebarWidth] = useState(316);
  const [dockHeight, setDockHeight] = useState(300);
  const [toolbarOrder, setToolbarOrder] = useState<string[]>(() => [...DEFAULT_TOOLBAR_ORDER]);
  const [hiddenToolbarTools, setHiddenToolbarTools] = useState<string[]>([]);
  const [favoriteToolbarTools, setFavoriteToolbarTools] = useState<string[]>(["indicators", "replay"]);
  const [toolbarPresets, setToolbarPresets] = useState<Record<string, TerminalToolbarPreset>>({});
  const [favoriteDrawingTools, setFavoriteDrawingTools] = useState<string[]>(["trend-line", "horizontal-line", "ray"]);
  const [recentDrawingTools, setRecentDrawingTools] = useState<string[]>([]);
  const [favoriteIndicators, setFavoriteIndicators] = useState<string[]>(["SMA", "RSI"]);
  const [indicatorParameters, setIndicatorParameters] = useState<Record<string, Record<string, unknown>>>(() => Object.fromEntries(INDICATORS.map((item) => [item.id, { ...item.parameters }])));
  const [recentIndicators, setRecentIndicators] = useState<string[]>([]);
  const [indicatorPresets, setIndicatorPresets] = useState<Record<string, Record<string, unknown>>>({});
  const [drawingStylePresets, setDrawingStylePresets] = useState<Record<string, DrawingStyle>>({ ...DRAWING_STYLE_PRESETS });
  const [drawingFavoritesOpen, setDrawingFavoritesOpen] = useState(false);
  const [drawingPropertiesOpen, setDrawingPropertiesOpen] = useState(false);
  const [toolbarCustomizerOpen, setToolbarCustomizerOpen] = useState(false);
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState("");
  const [commandIndex, setCommandIndex] = useState(0);
  const [workspaceRecords, setWorkspaceRecords] = useState<TerminalWorkspaceRecord[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState("workspace-default");
  const [workspaceLoadStatus, setWorkspaceLoadStatus] = useState<"loading" | "empty" | "loaded" | "invalid" | "initialized">("loading");
  const [workspaceNotice, setWorkspaceNotice] = useState<string | null>(null);
  const [drawingRevision, setDrawingRevision] = useState(0);
  const [selectedDrawingSnapshot, setSelectedDrawingSnapshot] = useState<DrawingSnapshot | null>(null);
  const [resizeMode, setResizeMode] = useState<"sidebar" | "dock" | null>(null);
  const [terminalDialog, setTerminalDialog] = useState<TerminalDialogState | null>(null);
  const [stressCatalogSize, setStressCatalogSize] = useState(0);
  const [stressSelectedSymbol, setStressSelectedSymbol] = useState<string | null>(null);
  const resizeStartRef = useRef<{ pointer: number; value: number } | null>(null);
  const indicatorRefsRef = useRef(new Map<string, ChartIndicatorApi>());
  const indicatorInstanceCounterRef = useRef(0);
  const preferencesRef = useRef<TerminalPreferencesDocument | null>(null);
  const workspaceImportInputRef = useRef<HTMLInputElement>(null);
  const terminalDialogRef = useRef<HTMLDivElement | null>(null);
  const terminalDialogInputRef = useRef<HTMLElement | null>(null);
  const terminalDialogRestoreFocusRef = useRef<HTMLElement | null>(null);
  const previousLayoutRef = useRef<"1" | "2" | "4">("1");

  const openTerminalDialog = useCallback((dialog: Omit<TerminalDialogState, "value" | "error">): void => {
    terminalDialogRestoreFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setTerminalDialog({ ...dialog, value: dialog.defaultValue ?? "", error: null });
  }, []);

  const closeTerminalDialog = useCallback((): void => {
    setTerminalDialog(null);
  }, []);

  useEffect(() => {
    setRenderMetricsEnabled(new URLSearchParams(window.location.search).get("renderMetrics") === "1");
    try {
      const storedLocale = window.localStorage.getItem("openkline-terminal-locale-v1");
      if (storedLocale === "en-US" || storedLocale === "fa-IR") setApplicationLocale(storedLocale);
    } catch { /* The in-memory language control still works when storage is unavailable. */ }
    const requested = Number(new URLSearchParams(window.location.search).get("stressSymbols") ?? 0);
    if (requested === 500 || requested === 1_000 || requested === 2_000 || requested === 10_000) setStressCatalogSize(requested);
  }, []);

  useEffect(() => {
    try { window.localStorage.setItem("openkline-terminal-locale-v1", applicationLocale); }
    catch { /* Keep the selected locale for this page when storage is unavailable. */ }
  }, [applicationLocale]);

  useEffect(() => {
    if (terminalDialog !== null) {
      const frame = window.requestAnimationFrame(() => terminalDialogInputRef.current?.focus());
      return () => window.cancelAnimationFrame(frame);
    }
    const restore = terminalDialogRestoreFocusRef.current;
    if (restore !== null) {
      const frame = window.requestAnimationFrame(() => restore.focus());
      terminalDialogRestoreFocusRef.current = null;
      return () => window.cancelAnimationFrame(frame);
    }
    return undefined;
  }, [terminalDialog]);

  const info = symbolInfo(symbol);
  const quote = quoteFor(symbol);
  const candles = useMemo(() => buildCandles(symbol, timeframe), [symbol, timeframe]);
  const stressCatalog = useMemo(() => buildStressCatalog(stressCatalogSize), [stressCatalogSize]);
  const stressMode = stressCatalogSize > 0;
  const latestCandle = candles.at(-1);
  const previousCandle = candles.at(-2);
  const displayLast = latestCandle?.close ?? quote.last;
  const displayChange = latestCandle !== undefined && previousCandle !== undefined ? latestCandle.close - previousCandle.close : quote.change;
  const displayPercent = previousCandle !== undefined && previousCandle.close !== 0 ? (displayChange / previousCandle.close) * 100 : quote.percent;
  const activeChartId = layout === "1" ? "terminal" : activePanelId;
  const filteredSymbols = useMemo(() => {
    const query = symbolQuery.trim().toLowerCase();
    return SYMBOLS.filter((item) => query === "" || `${item.symbol} ${item.name} ${item.exchange}`.toLowerCase().includes(query));
  }, [symbolQuery]);
  const watchlistSymbols = useMemo(() => {
    const query = watchlistQuery.trim().toLowerCase();
    return SYMBOLS.filter((item) => watchlist.includes(item.symbol) && (query === "" || `${item.symbol} ${item.name}`.toLowerCase().includes(query)));
  }, [watchlist, watchlistQuery]);
  const drawingCategories = useMemo(() => listDrawingToolGroups(DRAWING_TOOLS), []);
  const filteredDrawingCatalog = useMemo(() => {
    return filterDrawingToolCatalog(DRAWING_TOOLS, { group: drawingCatalogCategory as "all" | (typeof DRAWING_TOOLS)[number]["group"], query: drawingCatalogSearch });
  }, [drawingCatalogCategory, drawingCatalogSearch]);
  const drawingToolsForRail = useMemo(() => {
    const favorite = favoriteDrawingTools.map((id) => DRAWING_TOOLS.find((tool) => tool.id === id)).filter((tool): tool is (typeof DRAWING_TOOLS)[number] => tool !== undefined);
    const recent = recentDrawingTools.map((id) => DRAWING_TOOLS.find((tool) => tool.id === id)).filter((tool): tool is (typeof DRAWING_TOOLS)[number] => tool !== undefined && !favoriteDrawingTools.includes(tool.id));
    const fallback = DRAWING_TOOLS.filter((tool) => !favoriteDrawingTools.includes(tool.id) && !recentDrawingTools.includes(tool.id));
    return [...favorite, ...recent, ...fallback];
  }, [favoriteDrawingTools, recentDrawingTools]);
  const watchlistRows = useMemo(() => watchlistSymbols.map((item) => {
    const itemQuote = quoteFor(item.symbol);
    const itemCandles = buildCandles(item.symbol, timeframe);
    const itemLast = item.symbol === symbol ? displayLast : itemCandles.at(-1)?.close ?? itemQuote.last;
    const itemPrevious = itemCandles.at(-2)?.close ?? itemLast;
    const itemChange = item.symbol === symbol ? displayChange : itemLast - itemPrevious;
    const itemPercent = itemPrevious === 0 ? itemQuote.percent : item.symbol === symbol ? displayPercent : (itemChange / itemPrevious) * 100;
    return { item, itemLast, itemPercent, positive: itemChange >= 0 };
  }), [displayChange, displayLast, displayPercent, symbol, timeframe, watchlistSymbols]);
  const objectRows = useMemo<ObjectTreeVirtualRow[]>(() => {
    const chart = chartRef.current;
    const drawings = chart?.getDrawings() ?? [];
    return [
      ...drawings.map((drawing) => ({
        key: `drawing:${drawing.id}`,
        id: drawing.id,
        label: drawing.id,
        detail: drawing.type,
        kind: "drawing" as const,
        selected: drawing.id === selectedDrawing,
        visible: drawing.style.visible !== false,
        locked: drawing.style.locked === true,
        ...(typeof drawing.style.color === "string" ? { color: drawing.style.color } : {}),
      })),
      ...activeIndicatorInstances.map((instance) => {
        const definition = indicatorDefinition(instance.indicatorId);
        const output = definition?.metadata.outputs[0];
        const outputStyle = output === undefined ? undefined : instance.outputStyles[output.id];
        return {
          key: `indicator:${instance.id}`,
          id: instance.id,
          label: definition?.label ?? instance.indicatorId,
          detail: `${instance.indicatorId} · ${instance.paneId}`,
          kind: "indicator" as const,
          visible: definition?.metadata.outputs.some((item) => instance.outputStyles[item.id]?.visible !== false) ?? true,
          ...(typeof outputStyle?.color === "string" ? { color: outputStyle.color } : {}),
        };
      }),
    ];
  }, [activeIndicatorInstances, drawingRevision, selectedDrawing]);

  const selectSymbol = useCallback((nextSymbol: string): void => {
    setSymbol(nextSymbol);
    setPanels((current) => current.map((panel, index) => index === 0 ? { ...panel, symbol: nextSymbol } : panel));
  }, []);

  const selectTimeframe = useCallback((nextTimeframe: Timeframe): void => {
    setTimeframe(nextTimeframe);
    setPanels((current) => current.map((panel, index) => index === 0 ? { ...panel, timeframe: nextTimeframe } : panel));
  }, []);

  const handleSidebarPointerDown = useCallback((event: ReactPointerEvent<HTMLElement>): void => {
    sidebarSwipeStartRef.current = event.pointerType === "touch" ? { x: event.clientX, y: event.clientY } : null;
  }, []);
  const handleSidebarPointerUp = useCallback((event: ReactPointerEvent<HTMLElement>): void => {
    const start = sidebarSwipeStartRef.current;
    sidebarSwipeStartRef.current = null;
    if (start === null) return;
    const deltaX = event.clientX - start.x;
    const deltaY = event.clientY - start.y;
    if (Math.abs(deltaX) < 64 || Math.abs(deltaY) > 54) return;
    const rtl = applicationDirection(applicationLocale) === "rtl";
    const direction = (deltaX < 0) !== rtl ? 1 : -1;
    setSidebarTab((current) => {
      const index = SIDEBAR_TABS.indexOf(current);
      return SIDEBAR_TABS[(index + direction + SIDEBAR_TABS.length) % SIDEBAR_TABS.length] ?? current;
    });
  }, [applicationLocale]);

  const beginResize = useCallback((mode: "sidebar" | "dock", event: ReactPointerEvent<HTMLButtonElement>): void => {
    event.preventDefault();
    resizeStartRef.current = { pointer: mode === "sidebar" ? event.clientX : event.clientY, value: mode === "sidebar" ? sidebarWidth : dockHeight };
    setResizeMode(mode);
  }, [dockHeight, sidebarWidth]);

  const exitReplay = useCallback((): void => {
    const replay = replayRef.current;
    if (replay === null) return;
    try { replay.exit(); } catch { /* The controller may already be idle. */ }
    replay.dispose();
    replayRef.current = null;
    setReplayStatus(IDLE_REPLAY_STATUS);
  }, []);

  const refreshAlerts = useCallback((chart: Chart | null = chartRef.current): void => {
    if (chart === null) return;
    setAlerts(chart.getAlerts());
  }, []);

  const refreshIndicatorState = useCallback((chart: Chart | null = chartRef.current): void => {
    if (chart === null) return;
    const instances = chart.serializeWorkspace().indicators.filter((item) => item.script === undefined);
    const values: Record<string, IndicatorResult> = {};
    for (const instance of instances) {
      const api = indicatorRefsRef.current.get(instance.id);
      if (api !== undefined) {
        try { values[instance.id] = api.getResult(); }
        catch (error) { console.error(`Could not read indicator result for ${instance.id}`, error); }
      }
    }
    setActiveIndicatorInstances(instances);
    setEnabledIndicators([...new Set(instances.map((item) => item.indicatorId))]);
    setIndicatorResults(values);
  }, []);

  const refreshDrawingSelection = useCallback((chart: Chart | null = chartRef.current): void => {
    if (chart === null) {
      setSelectedDrawingSnapshot(null);
      return;
    }
    const selected = chart.getSelectedDrawingId();
    setSelectedDrawingSnapshot(selected === null ? null : chart.getDrawings().find((drawing) => drawing.id === selected) ?? null);
    setDrawingRevision((current) => current + 1);
  }, []);

  const initializeChart = useCallback((chart: Chart): void => {
    chartRef.current = chart;
    syncMainPaneDiagnostics(chart, rootRef.current);
    chart.setDrawingSnapMode(drawingSnapMode);
    setActivePanelId("chart-1");
    setChartEpoch((current) => current + 1);
    const palette = chartSeriesPalette(theme);
    const price = chart.addCandlestickSeries({ id: "terminal-price", title: "BTC-USD", style: { upColor: palette.up, downColor: palette.down } });
    const ohlc = chart.addOhlcSeries({ id: "terminal-ohlc", title: "OHLC", style: { upColor: palette.up, downColor: palette.down, visible: false } });
    const hollow = chart.addHollowCandlestickSeries({ id: "terminal-hollow", title: "Hollow candles", style: { upColor: palette.up, downColor: palette.down, hollowUpColor: palette.up, visible: false } });
    const heikin = chart.addHeikinAshiSeries({ id: "terminal-heikin", title: "Heikin-Ashi", style: { upColor: palette.up, downColor: palette.down, visible: false } });
    const line = chart.addLineSeries({ id: "terminal-line", title: "Close", style: { color: palette.accent, lineWidth: 2, visible: false } });
    const area = chart.addAreaSeries({ id: "terminal-area", title: "Close area", style: { color: palette.accent, fillColor: palette.accent, fillOpacity: 0.18, visible: false } });
    const baseline = chart.addBaselineSeries({ id: "terminal-baseline", title: "Baseline", style: { baseline: buildCandles(DEFAULT_SYMBOL, DEFAULT_TIMEFRAME)[0]?.close ?? 0, aboveColor: palette.up, belowColor: palette.down, visible: false } });
    const volume = chart.addVolumeSeries({ id: "terminal-volume", title: "Volume" });
    seriesRef.current = {
      price: price as unknown as SeriesController,
      ohlc: ohlc as unknown as SeriesController,
      hollow: hollow as unknown as SeriesController,
      heikin: heikin as unknown as SeriesController,
      line: line as unknown as SeriesController,
      area: area as unknown as SeriesController,
      baseline: baseline as unknown as SeriesController,
      volume: volume as unknown as SeriesController,
    };
    const initialData = buildCandles(DEFAULT_SYMBOL, DEFAULT_TIMEFRAME);
    sourceCandlesRef.current = initialData;
    seriesRef.current.price?.setData(initialData);
    seriesRef.current.ohlc?.setData(initialData);
    seriesRef.current.hollow?.setData(initialData);
    seriesRef.current.heikin?.setData(initialData);
    seriesRef.current.line?.setData(linePoints(initialData));
    seriesRef.current.area?.setData(linePoints(initialData));
    seriesRef.current.baseline?.setData(linePoints(initialData));
    seriesRef.current.volume?.setData(volumePoints(initialData));
    const presentationHost = singleChartHostRef.current;
    if (presentationHost !== null) {
      chartPresentationRef.current?.dispose();
      chartPresentationRef.current = new ExperimentalChartPresentation(chart, presentationHost, initialData, {
        idPrefix: "terminal-presentation",
        style: "candlestick",
        synthetic: {
          theme: chartPresentationTheme(theme),
          onCrosshair: (mapping) => {
            const source = mapping === null ? undefined : sourceCandlesRef.current[mapping.sourceIndex];
            if (source === undefined) { crosshairStore.publish(null); return; }
            crosshairStore.publish({ time: source.time, price: source.close, formattedPrice: formatPrice(source.close, symbolRef.current, applicationLocale), x: 0, y: 0, series: [{ id: "terminal-price", type: "candlestick", title: "Source OHLC", value: source }] });
          },
          onDrawingSelect: (id) => chart.selectDrawing(id),
          onDrawingAnchor: (anchor) => {
            const active = activeToolRef.current;
            if (active === null) return;
            syntheticDrawingPointsRef.current.push({ time: anchor.time, price: anchor.price });
            const definition = builtInDrawingTools.find((tool) => (tool.canonicalType ?? tool.type) === active);
            if (definition !== undefined && syntheticDrawingPointsRef.current.length >= definition.maxPoints) {
              chart.addDrawing(active, { points: syntheticDrawingPointsRef.current });
              syntheticDrawingPointsRef.current = [];
              chartPresentationRef.current?.setDrawings(syntheticDrawingSnapshot(chart));
              refreshDrawingSelection(chart);
            }
          },
          onDrawingFinish: () => {
            const active = activeToolRef.current;
            if (active === null) return;
            const definition = builtInDrawingTools.find((tool) => (tool.canonicalType ?? tool.type) === active);
            if (definition !== undefined && syntheticDrawingPointsRef.current.length >= definition.minPoints) {
              chart.addDrawing(active, { points: syntheticDrawingPointsRef.current });
              chartPresentationRef.current?.setDrawings(syntheticDrawingSnapshot(chart));
            }
            syntheticDrawingPointsRef.current = [];
            setActiveTool(null);
          },
          onDrawingCancel: () => { syntheticDrawingPointsRef.current = []; setActiveTool(null); },
        },
      });
    }
    for (const definition of INDICATORS.filter((item) => item.id === "SMA" || item.id === "RSI")) {
      try {
        const api = chart.addIndicator(definition.id, { id: indicatorId(definition.id), pane: definition.pane, parameters: { ...definition.parameters } });
        indicatorRefsRef.current.set(api.id, api);
      } catch (error) {
        setNotice(`Optional startup indicator ${definition.id} failed: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    refreshIndicatorState(chart);
    const cleanup = [
      chart.subscribe("toolActivation", (event) => setActiveTool(event.active ? event.type : null)),
      chart.subscribe("drawingSelection", (event) => { setSelectedDrawing(event.id); refreshDrawingSelection(chart); }),
      chart.subscribe("indicatorChange", () => refreshIndicatorState(chart)),
      chart.subscribe("dataUpdated", () => { setChartReady(true); refreshIndicatorState(chart); }),
    ];
    unsubscribeRef.current = cleanup;
    refreshAlerts(chart);
    refreshDrawingSelection(chart);
    setChartReady(true);
  }, [applicationLocale, drawingSnapMode, refreshAlerts, refreshDrawingSelection, refreshIndicatorState]);

  useEffect(() => {
    const root = rootRef.current;
    if (root === null || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(() => {
      const chart = chartRef.current;
      if (chart !== null) syncMainPaneDiagnostics(chart, root);
    });
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  useEffect(() => () => {
    for (const unsubscribe of unsubscribeRef.current) unsubscribe();
    unsubscribeRef.current = [];
    chartPresentationRef.current?.dispose();
    chartPresentationRef.current = null;
    replayRef.current?.dispose();
    replayRef.current = null;
    indicatorRefsRef.current.clear();
  }, []);

  useEffect(() => {
    if (previousLayoutRef.current === layout) return;
    previousLayoutRef.current = layout;
    for (const unsubscribe of unsubscribeRef.current) unsubscribe();
    unsubscribeRef.current = [];
    exitReplay();
    chartPresentationRef.current?.dispose();
    chartPresentationRef.current = null;
    chartRef.current = null;
    seriesRef.current = {};
    indicatorRefsRef.current.clear();
    setChartReady(false);
    crosshairStore.publish(null);
  }, [crosshairStore, exitReplay, layout]);

  useEffect(() => {
    if (window.innerWidth <= 820) setSidebarOpen(false);
  }, []);

  useEffect(() => {
    const onPointerMove = (event: PointerEvent): void => {
      const start = resizeStartRef.current;
      if (resizeMode === null || start === null) return;
      if (resizeMode === "sidebar") setSidebarWidth(Math.max(240, Math.min(520, start.value - (event.clientX - start.pointer))));
      else setDockHeight(Math.max(160, Math.min(680, start.value - (event.clientY - start.pointer))));
    };
    const onPointerUp = (): void => {
      resizeStartRef.current = null;
      setResizeMode(null);
    };
    if (resizeMode !== null) {
      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", onPointerUp, { once: true });
    }
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, [resizeMode]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(TERMINAL_PREFERENCES_KEY);
      const legacy = window.localStorage.getItem(STORAGE_KEY);
      const parsed = raw === null ? (legacy === null ? null : migrateLegacyTerminalWorkspace(JSON.parse(legacy))) : parseTerminalPreferences(JSON.parse(raw));
      if (parsed === null) {
        setWorkspaceLoadStatus("empty");
        return;
      }
      preferencesRef.current = parsed;
      setDensity(parsed.density);
      setSidebarWidth(parsed.sidebarWidth);
      setDockHeight(parsed.dockHeight);
      setToolbarOrder([...parsed.toolbarOrder]);
      setHiddenToolbarTools([...parsed.hiddenToolbarTools]);
      setFavoriteToolbarTools([...parsed.favoriteToolbarTools]);
      setToolbarPresets(Object.fromEntries(Object.entries(parsed.toolbarPresets).map(([name, preset]) => [name, { order: [...preset.order], hidden: [...preset.hidden], favorite: [...preset.favorite], density: preset.density }])));
      setFavoriteDrawingTools([...parsed.favoriteDrawingTools]);
      setRecentDrawingTools([...parsed.recentDrawingTools]);
      setFavoriteIndicators([...parsed.favoriteIndicators]);
      setIndicatorPresets(Object.fromEntries(Object.entries(parsed.indicatorPresets).map(([key, value]) => [key, { ...value }])));
      setDrawingStylePresets(Object.fromEntries(Object.entries(parsed.drawingStylePresets).map(([key, value]) => [key, { ...value }])) as Record<string, DrawingStyle>);
      setWorkspaceRecords([...parsed.workspaces]);
      setActiveWorkspaceId(parsed.activeWorkspaceId);
      if (raw === null) window.localStorage.setItem(TERMINAL_PREFERENCES_KEY, serializeTerminalPreferences(parsed));
      setWorkspaceLoadStatus("loaded");
    } catch (error) {
      setWorkspaceNotice(`Saved preferences were ignored: ${error instanceof Error ? error.message : String(error)}`);
      setWorkspaceLoadStatus("invalid");
    }
  }, []);

  useEffect(() => {
    const chart = chartRef.current;
    if (layout !== "1" || !chartReady || chart === null) return;
    const next = buildCandles(symbol, timeframe);
    sourceCandlesRef.current = next;
    seriesRef.current.price?.setData(next);
    seriesRef.current.ohlc?.setData(next);
    seriesRef.current.hollow?.setData(next);
    seriesRef.current.heikin?.setData(next);
    seriesRef.current.line?.setData(linePoints(next));
    seriesRef.current.area?.setData(linePoints(next));
    seriesRef.current.baseline?.setData(linePoints(next));
    seriesRef.current.volume?.setData(volumePoints(next));
    chartPresentationRef.current?.setData(next);
    chart.setSeriesStyle("terminal-baseline", { baseline: next[0]?.close ?? 0 });
    chart.resetView();
    chart.setPriceScaleOptions({ autoScale: true });
    crosshairStore.publish(null);
    setNotice(`${symbol} · ${timeframe} · deterministic sample data`);
  }, [chartReady, crosshairStore, layout, symbol, timeframe]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chartReady || chart === null) return;
    if (layout === "1" && chartPresentationRef.current !== null) {
      const style = registryChartStyle(chartType);
      const settings = settingsForStyle(style, chartStyleSettings);
      chartPresentationRef.current.setStyle(style, financialSettingsFor(style, settings), seriesStyleFor(settings));
      chartPresentationRef.current.setTheme(chartPresentationTheme(theme, { upColor: typeof settings.upColor === "string" ? settings.upColor : undefined, downColor: typeof settings.downColor === "string" ? settings.downColor : undefined }));
      chartPresentationRef.current.setDrawings(syntheticDrawingSnapshot(chart));
      const volumeVisibleForStyle = volumeVisible && style !== "volume" && style !== "histogram";
      chart.setSeriesStyle("terminal-volume", { visible: volumeVisibleForStyle });
      setNotice(style + " view enabled");
      return;
    }
    const prefix = layout === "1" ? "terminal" : activePanelId;
    const ids = layout === "1" ? CHART_SERIES_IDS : ["price", "ohlc", "hollow", "heikin", "line", "area", "baseline"].map((suffix) => `${prefix}-${suffix}`);
    const visibility: Record<string, boolean> = {
      price: chartType === "candles",
      ohlc: chartType === "ohlc",
      hollow: chartType === "hollow",
      heikin: chartType === "heikin",
      line: chartType === "line",
      area: chartType === "area",
      baseline: chartType === "baseline",
    };
    for (const [index, key] of ["price", "ohlc", "hollow", "heikin", "line", "area", "baseline"].entries()) chart.setSeriesStyle(ids[index]!, { visible: visibility[key]! });
    setNotice(`${chartType === "candles" ? "Candlesticks" : chartType} view enabled`);
  }, [activePanelId, chartStyleSettings, chartReady, chartType, layout, theme, volumeVisible]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chartReady || chart === null) return;
    chart.setSeriesStyle(`${layout === "1" ? "terminal" : activePanelId}-volume`, { visible: volumeVisible });
  }, [activePanelId, chartReady, layout, volumeVisible]);

  const buildWorkspaceEnvelope = useCallback((): TerminalWorkspaceEnvelope => {
    const chart = chartRef.current;
    return {
      version: 2,
      layout,
      activePanelId,
      theme,
      sidebarOpen,
      sidebarTab,
      dockOpen,
      dockTab,
      symbol,
      timeframe,
      chartType,
      volumeVisible,
      enabledIndicators,
      watchlist,
      panels,
      ...(chart === null || layout !== "1" ? {} : { chart: chart.serializeWorkspace({ symbol, timeframe }) }),
      ...(layout === "1" || panelWorkspacesRef.current.size === 0 ? {} : { charts: [...panelWorkspacesRef.current.entries()].map(([panelId, workspace]) => ({ panelId, workspace })) }),
    };
  }, [activePanelId, chartType, dockOpen, dockTab, enabledIndicators, layout, panels, sidebarOpen, sidebarTab, symbol, timeframe, volumeVisible, watchlist]);

  const persistPreferences = useCallback((records: readonly TerminalWorkspaceRecord[], activeId: string): boolean => {
    try {
      const defaultId = records.find((workspace) => workspace.isDefault)?.id ?? records[0]?.id;
      if (defaultId === undefined) throw new Error("At least one workspace is required");
      const normalizedRecords = records.map((workspace) => ({ ...workspace, isDefault: workspace.id === defaultId }));
      const current = parseTerminalPreferences({
        version: 1,
        activeWorkspaceId: activeId,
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
        shortcutMap: DEFAULT_SHORTCUT_MAP,
        indicatorPresets,
        drawingStylePresets,
        workspaces: normalizedRecords,
      });
      window.localStorage.setItem(TERMINAL_PREFERENCES_KEY, serializeTerminalPreferences(current));
      preferencesRef.current = current;
      setWorkspaceRecords([...current.workspaces]);
      setActiveWorkspaceId(current.activeWorkspaceId);
      return true;
    } catch (error) {
      setWorkspaceNotice(`Preferences could not be saved: ${error instanceof Error ? error.message : String(error)}`);
      return false;
    }
  }, [density, dockHeight, drawingStylePresets, favoriteDrawingTools, favoriteIndicators, favoriteToolbarTools, hiddenToolbarTools, indicatorPresets, recentDrawingTools, sidebarWidth, toolbarOrder, toolbarPresets]);

  useEffect(() => {
    if (!chartReady || workspaceLoadStatus !== "empty") return;
    const defaults = createDefaultTerminalPreferences(buildWorkspaceEnvelope());
    setWorkspaceLoadStatus("initialized");
    setWorkspaceRecords([...defaults.workspaces]);
    setActiveWorkspaceId(defaults.activeWorkspaceId);
    persistPreferences(defaults.workspaces, defaults.activeWorkspaceId);
  }, [buildWorkspaceEnvelope, chartReady, persistPreferences, workspaceLoadStatus]);

  useEffect(() => {
    const current = preferencesRef.current;
    if (current === null || workspaceRecords.length === 0) return;
    try {
      const next = parseTerminalPreferences({
        ...current,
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
        indicatorPresets,
        drawingStylePresets,
        workspaces: workspaceRecords,
      });
      preferencesRef.current = next;
      window.localStorage.setItem(TERMINAL_PREFERENCES_KEY, serializeTerminalPreferences(next));
    } catch (error) {
      setWorkspaceNotice(`Preferences could not be autosaved: ${error instanceof Error ? error.message : String(error)}`);
    }
  }, [density, dockHeight, drawingStylePresets, favoriteDrawingTools, favoriteIndicators, favoriteToolbarTools, hiddenToolbarTools, indicatorPresets, recentDrawingTools, sidebarWidth, toolbarOrder, toolbarPresets, workspaceRecords]);

  const applyWorkspaceEnvelope = useCallback((parsed: TerminalWorkspaceEnvelope): void => {
    setLayout(parsed.layout);
    setPanels(parsed.panels.map((panel) => ({ ...panel })));
    setActivePanelId(parsed.activePanelId);
    setSymbol(parsed.symbol);
    setTimeframe(parsed.timeframe as Timeframe);
    setTheme(parsed.theme);
    setSidebarOpen(parsed.sidebarOpen);
    setSidebarTab(parsed.sidebarTab);
    setDockOpen(parsed.dockOpen);
    setDockTab(parsed.dockTab);
    setChartType(parsed.chartType);
    setVolumeVisible(parsed.volumeVisible);
    setEnabledIndicators([...parsed.enabledIndicators]);
    setWatchlist([...parsed.watchlist]);
    const restored = Object.fromEntries((parsed.charts ?? []).map((item) => [item.panelId, item.workspace]));
    setRestoredPanelWorkspaces(restored);
    panelWorkspacesRef.current = new Map(Object.entries(restored));
    const chart = chartRef.current;
    if (chart !== null && parsed.layout === "1" && parsed.chart !== undefined) {
      try {
        chart.restoreWorkspace(parsed.chart);
        indicatorRefsRef.current.clear();
        setDrawingSnapMode(chart.getDrawingWorkspaceState().snapMode);
        refreshAlerts(chart);
        refreshDrawingSelection(chart);
        refreshIndicatorState(chart);
      }
      catch (error) { setNotice(`Saved chart state was not restored; current chart data was preserved: ${error instanceof Error ? error.message : String(error)}`); }
    }
  }, [refreshAlerts, refreshDrawingSelection, refreshIndicatorState]);

  const saveWorkspace = useCallback((): void => {
    try {
      const envelope = buildWorkspaceEnvelope();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(envelope));
      const existing = workspaceRecords.length > 0 ? workspaceRecords : [createDefaultTerminalPreferences(envelope).workspaces[0]!];
      const records = existing.map((workspace) => workspace.id === activeWorkspaceId ? { ...workspace, state: envelope, updatedAt: Date.now() } : workspace);
      persistPreferences(records, activeWorkspaceId);
      setNotice("Workspace saved locally · Ctrl/Cmd+S");
    } catch (error) {
      setNotice(`Workspace save unavailable: ${error instanceof Error ? error.message : String(error)}`);
    }
  }, [activeWorkspaceId, buildWorkspaceEnvelope, persistPreferences, workspaceRecords]);

  const restoreWorkspace = useCallback((): void => {
    try {
      const active = workspaceRecords.find((workspace) => workspace.id === activeWorkspaceId);
      const raw = active?.state === undefined ? window.localStorage.getItem(STORAGE_KEY) : null;
      if (active?.state === undefined && raw === null) {
        setNotice("No saved terminal workspace found");
        return;
      }
      const candidate: unknown = active?.state ?? JSON.parse(raw!);
      if (!isTerminalWorkspaceEnvelope(candidate)) throw new Error("Saved workspace is stale or has an unsupported version");
      applyWorkspaceEnvelope(candidate);
      setNotice(`Workspace restored · ${active?.name ?? "legacy workspace"}`);
    } catch (error) {
      setNotice(`Could not restore workspace: ${error instanceof Error ? error.message : String(error)}`);
    }
  }, [activeWorkspaceId, applyWorkspaceEnvelope, workspaceRecords]);

  const createWorkspaceWithName = useCallback((name: string): void => {
    const envelope = buildWorkspaceEnvelope();
    const existing = workspaceRecords.length > 0 ? workspaceRecords : [createDefaultTerminalPreferences(envelope).workspaces[0]!];
    const id = `workspace-${Date.now()}`;
    const record: TerminalWorkspaceRecord = { id, name, favorite: false, isDefault: false, updatedAt: Date.now(), state: envelope };
    persistPreferences([...existing, record], id);
    setWorkspaceMenuOpen(false);
    setNotice(`${name} created and selected`);
  }, [buildWorkspaceEnvelope, persistPreferences, workspaceRecords]);

  const createWorkspace = useCallback((): void => {
    openTerminalDialog({
      action: "create-workspace",
      mode: "text",
      title: "Create workspace",
      description: "Save the current terminal layout as a new local workspace.",
      label: "Workspace name",
      defaultValue: `Workspace ${workspaceRecords.length + 1}`,
    });
  }, [openTerminalDialog, workspaceRecords.length]);

  const switchWorkspace = useCallback((id: string): void => {
    const record = workspaceRecords.find((workspace) => workspace.id === id);
    if (record === undefined || !isTerminalWorkspaceEnvelope(record.state)) return;
    applyWorkspaceEnvelope(record.state);
    persistPreferences(workspaceRecords, id);
    setWorkspaceMenuOpen(false);
    setNotice(`${record.name} selected`);
  }, [applyWorkspaceEnvelope, persistPreferences, workspaceRecords]);

  const renameWorkspaceWithName = useCallback((record: TerminalWorkspaceRecord, name: string): void => {
    if (name === record.name) return;
    persistPreferences(workspaceRecords.map((item) => item.id === record.id ? { ...item, name } : item), activeWorkspaceId);
    setNotice(`Workspace renamed to ${name}`);
  }, [activeWorkspaceId, persistPreferences, workspaceRecords]);

  const renameWorkspace = useCallback((record: TerminalWorkspaceRecord): void => {
    openTerminalDialog({
      action: "rename-workspace",
      mode: "text",
      title: "Rename workspace",
      description: "Choose a clear name; the saved chart state stays unchanged.",
      label: "Workspace name",
      targetId: record.id,
      defaultValue: record.name,
    });
  }, [openTerminalDialog]);

  const toggleWorkspaceFavorite = useCallback((record: TerminalWorkspaceRecord): void => {
    persistPreferences(workspaceRecords.map((item) => item.id === record.id ? { ...item, favorite: !item.favorite } : item), activeWorkspaceId);
  }, [activeWorkspaceId, persistPreferences, workspaceRecords]);

  const duplicateWorkspaceWithName = useCallback((record: TerminalWorkspaceRecord, name: string): void => {
    const id = `workspace-${Date.now()}`;
    const copy: TerminalWorkspaceRecord = { ...record, id, name, favorite: false, isDefault: false, updatedAt: Date.now() };
    persistPreferences([...workspaceRecords, copy], id);
    if (isTerminalWorkspaceEnvelope(copy.state)) applyWorkspaceEnvelope(copy.state);
    setNotice(`${name} duplicated and selected`);
  }, [applyWorkspaceEnvelope, persistPreferences, workspaceRecords]);

  const duplicateWorkspace = useCallback((record: TerminalWorkspaceRecord): void => {
    openTerminalDialog({
      action: "duplicate-workspace",
      mode: "text",
      title: "Duplicate workspace",
      description: "Create an independent local copy of this workspace.",
      label: "New workspace name",
      targetId: record.id,
      defaultValue: `${record.name} copy`,
    });
  }, [openTerminalDialog]);

  const deleteWorkspaceNow = useCallback((record: TerminalWorkspaceRecord): void => {
    if (record.isDefault || workspaceRecords.length <= 1) {
      setNotice("The default workspace cannot be deleted");
      return;
    }
    const next = workspaceRecords.filter((item) => item.id !== record.id);
    const nextId = record.id === activeWorkspaceId ? next[0]!.id : activeWorkspaceId;
    persistPreferences(next, nextId);
    if (record.id === activeWorkspaceId && isTerminalWorkspaceEnvelope(next[0]?.state)) applyWorkspaceEnvelope(next[0]!.state);
    setNotice(`${record.name} deleted`);
  }, [activeWorkspaceId, applyWorkspaceEnvelope, persistPreferences, workspaceRecords]);

  const deleteWorkspace = useCallback((record: TerminalWorkspaceRecord): void => {
    if (record.isDefault || workspaceRecords.length <= 1) {
      setNotice("The default workspace cannot be deleted");
      return;
    }
    openTerminalDialog({
      action: "delete-workspace",
      mode: "confirm",
      title: "Delete workspace?",
      description: `${record.name} will be removed from this browser only. This cannot be undone.`,
      targetId: record.id,
    });
  }, [openTerminalDialog, workspaceRecords.length]);

  const resetWorkspaceNow = useCallback((): void => {
    const chart = chartRef.current;
    const cleanChart = chart === null ? undefined : {
      ...chart.serializeWorkspace({ symbol: DEFAULT_SYMBOL, timeframe: DEFAULT_TIMEFRAME }),
      indicators: [],
      drawings: { version: 1 as const, drawings: [] },
      alerts: undefined,
      replay: undefined,
    };
    const envelope: TerminalWorkspaceEnvelope = {
      version: 2,
      layout: "1",
      activePanelId: "chart-1",
      theme: "dark",
      sidebarOpen: true,
      sidebarTab: "watchlist",
      dockOpen: false,
      dockTab: "analytics",
      symbol: DEFAULT_SYMBOL,
      timeframe: DEFAULT_TIMEFRAME,
      chartType: "candles",
      volumeVisible: true,
      enabledIndicators: [],
      watchlist: SYMBOLS.map((item) => item.symbol),
      panels: panelsFor("1", DEFAULT_SYMBOL, DEFAULT_TIMEFRAME),
      ...(cleanChart === undefined ? {} : { chart: cleanChart }),
    };
    setDensity("comfortable");
    setSidebarWidth(316);
    setDockHeight(300);
    setToolbarOrder([...DEFAULT_TOOLBAR_ORDER]);
    setHiddenToolbarTools([]);
    setFavoriteToolbarTools(["indicators", "replay"]);
    setWorkspaceMenuOpen(false);
    applyWorkspaceEnvelope(envelope);
    const records = workspaceRecords.length > 0
      ? workspaceRecords.map((record) => record.id === activeWorkspaceId ? { ...record, state: envelope, updatedAt: Date.now() } : record)
      : [{ id: "workspace-default", name: "Default workspace", favorite: true, isDefault: true, updatedAt: Date.now(), state: envelope }];
    persistPreferences(records, activeWorkspaceId === "workspace-default" || workspaceRecords.some((record) => record.id === activeWorkspaceId) ? activeWorkspaceId : records[0]!.id);
    setNotice("Active workspace reset to terminal defaults");
  }, [activeWorkspaceId, applyWorkspaceEnvelope, persistPreferences, workspaceRecords]);

  const resetWorkspace = useCallback((): void => {
    openTerminalDialog({
      action: "reset-workspace",
      mode: "confirm",
      title: "Reset active workspace?",
      description: "The active workspace will return to terminal defaults. Saved chart drawings and layout changes will be replaced.",
    });
  }, [openTerminalDialog]);

  const exportPreferences = useCallback((): void => {
    try {
      const preferences = preferencesRef.current ?? parseTerminalPreferences({
        version: 1,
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
        shortcutMap: DEFAULT_SHORTCUT_MAP,
        indicatorPresets,
        drawingStylePresets,
        workspaces: workspaceRecords.length > 0 ? workspaceRecords : [createDefaultTerminalPreferences(buildWorkspaceEnvelope()).workspaces[0]!],
      });
      const blob = new Blob([serializeTerminalPreferences(preferences)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${preferences.activeWorkspaceId}-openkline-terminal.json`;
      anchor.click();
      URL.revokeObjectURL(url);
      setNotice("Workspace preferences exported as JSON");
    } catch (error) {
      setNotice(`Workspace export failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }, [activeWorkspaceId, buildWorkspaceEnvelope, density, dockHeight, drawingStylePresets, favoriteDrawingTools, favoriteIndicators, favoriteToolbarTools, hiddenToolbarTools, indicatorPresets, recentDrawingTools, sidebarWidth, toolbarOrder, toolbarPresets, workspaceRecords]);

  const importPreferencesFile = useCallback(async (file: File): Promise<void> => {
    try {
      const imported = parseTerminalPreferencesText(await file.text());
      preferencesRef.current = imported;
      window.localStorage.setItem(TERMINAL_PREFERENCES_KEY, serializeTerminalPreferences(imported));
      setWorkspaceRecords([...imported.workspaces]);
      setActiveWorkspaceId(imported.activeWorkspaceId);
      setDensity(imported.density);
      setSidebarWidth(imported.sidebarWidth);
      setDockHeight(imported.dockHeight);
      setToolbarOrder([...imported.toolbarOrder]);
      setHiddenToolbarTools([...imported.hiddenToolbarTools]);
      setFavoriteToolbarTools([...imported.favoriteToolbarTools]);
      setToolbarPresets(Object.fromEntries(Object.entries(imported.toolbarPresets).map(([name, preset]) => [name, { order: [...preset.order], hidden: [...preset.hidden], favorite: [...preset.favorite], density: preset.density }])));
      setFavoriteDrawingTools([...imported.favoriteDrawingTools]);
      setRecentDrawingTools([...imported.recentDrawingTools]);
      setFavoriteIndicators([...imported.favoriteIndicators]);
      setIndicatorPresets(Object.fromEntries(Object.entries(imported.indicatorPresets).map(([key, value]) => [key, { ...value }])));
      setDrawingStylePresets(Object.fromEntries(Object.entries(imported.drawingStylePresets).map(([key, value]) => [key, { ...value }])) as Record<string, DrawingStyle>);
      const active = imported.workspaces.find((workspace) => workspace.id === imported.activeWorkspaceId);
      if (active !== undefined && isTerminalWorkspaceEnvelope(active.state)) applyWorkspaceEnvelope(active.state);
      setNotice("Workspace preferences imported and validated");
    } catch (error) {
      setNotice(`Workspace import rejected; current data was preserved: ${error instanceof Error ? error.message : String(error)}`);
    }
  }, [applyWorkspaceEnvelope]);

  const addIndicator = useCallback((indicator: string, parameters: Record<string, unknown>, pane: string | "new"): string | undefined => {
    const chart = chartRef.current;
    const definition = indicatorDefinition(indicator);
    if (chart === null) return "The active chart is not ready.";
    if (definition === undefined) return `Indicator is not registered: ${indicator}`;
    indicatorInstanceCounterRef.current += 1;
    const id = `${activePanelId}-indicator-${indicator.toLowerCase()}-${indicatorInstanceCounterRef.current}`;
    try {
      const api = chart.addIndicator(definition.id, { id, pane, parameters: { ...parameters } });
      indicatorRefsRef.current.set(id, api);
      setRecentIndicators((current) => [indicator, ...current.filter((item) => item !== indicator)].slice(0, 5));
      refreshIndicatorState(chart);
      setNotice(`${definition.label} added to ${pane === "main" ? "price pane" : "a separate pane"}`);
      return undefined;
    } catch (error) {
      return `${definition.label} could not be added: ${error instanceof Error ? error.message : String(error)}`;
    }
  }, [activePanelId, refreshIndicatorState]);

  const toggleIndicator = useCallback((indicator: string): void => {
    const definition = indicatorDefinition(indicator);
    if (definition === undefined) return;
    const error = addIndicator(indicator, { ...(indicatorParameters[indicator] ?? definition.parameters) }, definition.pane);
    if (error !== undefined) setNotice(error);
  }, [addIndicator, indicatorParameters]);

  const updateIndicatorParameters = useCallback((indicator: string, parameters: Record<string, unknown>): void => {
    setIndicatorParameters((current) => ({ ...current, [indicator]: { ...parameters } }));
  }, []);

  const removeIndicatorInstance = useCallback((instanceId: string): void => {
    const chart = chartRef.current;
    if (chart === null) return;
    try {
      chart.removeIndicator(instanceId);
      indicatorRefsRef.current.delete(instanceId);
      refreshIndicatorState(chart);
      setNotice(`${instanceId} removed from ${activePanelId}`);
    } catch (error) {
      setNotice(`Could not remove indicator: ${error instanceof Error ? error.message : String(error)}`);
    }
  }, [activePanelId, refreshIndicatorState]);

  const setIndicatorInstanceParameters = useCallback((instanceId: string, parameters: Record<string, unknown>): string | undefined => {
    const chart = chartRef.current;
    if (chart === null) return "The active chart is not ready.";
    try {
      const api = indicatorRefsRef.current.get(instanceId);
      if (api !== undefined) {
        api.setParameters(parameters);
      } else {
        const current = chart.serializeWorkspace();
        const target = current.indicators.find((item) => item.id === instanceId);
        if (target === undefined) return `Indicator instance is no longer present: ${instanceId}`;
        const next = {
          ...current,
          indicators: current.indicators.map((item) => item.id === instanceId ? { ...item, parameters } : item),
        };
        chart.restoreWorkspace(next);
        indicatorRefsRef.current.clear();
      }
      refreshIndicatorState(chart);
      return undefined;
    } catch (error) {
      return `Indicator settings were rejected: ${error instanceof Error ? error.message : String(error)}`;
    }
  }, [refreshIndicatorState]);

  const setIndicatorInstanceVisible = useCallback((instanceId: string, visible: boolean): boolean => {
    const chart = chartRef.current;
    const instance = activeIndicatorInstances.find((item) => item.id === instanceId);
    if (chart === null || instance === undefined) return false;
    const definition = indicatorDefinition(instance.indicatorId);
    if (definition === undefined) return false;
    try {
      for (const output of definition.metadata.outputs) {
        chart.setSeriesStyle(`${instanceId}:${output.id}`, { visible });
      }
      refreshIndicatorState(chart);
      return true;
    } catch (error) {
      setNotice(`Could not update indicator visibility: ${error instanceof Error ? error.message : String(error)}`);
      return false;
    }
  }, [activeIndicatorInstances, refreshIndicatorState]);

  const setIndicatorInstanceOutputStyle = useCallback((instanceId: string, outputId: string, style: SeriesStyle): void => {
    const chart = chartRef.current;
    if (chart === null) return;
    try {
      chart.setSeriesStyle(`${instanceId}:${outputId}`, style);
      refreshIndicatorState(chart);
    } catch (error) {
      setNotice(`Could not update indicator style: ${error instanceof Error ? error.message : String(error)}`);
    }
  }, [refreshIndicatorState]);

  const handleObjectAction = useCallback((action: "select" | "toggle-visibility" | "toggle-lock" | "set-color" | "remove", row: ObjectTreeVirtualRow): void => {
    const chart = chartRef.current;
    if (chart === null) return;
    try {
      if (row.kind === "indicator") {
        if (action === "toggle-visibility") setIndicatorInstanceVisible(row.id, row.visible === false);
        else if (action === "remove") removeIndicatorInstance(row.id);
        return;
      }
      const current = chart.getDrawings().find((drawing) => drawing.id === row.id);
      if (current === undefined) {
        refreshDrawingSelection(chart);
        return;
      }
      if (action === "select") chart.selectDrawing(row.id);
      else if (action === "remove") chart.removeDrawing(row.id);
      else if (action === "toggle-visibility") chart.setDrawingStyle(row.id, { visible: current.style.visible === false });
      else if (action === "toggle-lock") chart.setDrawingStyle(row.id, { locked: current.style.locked !== true });
      else if (action === "set-color" && row.color !== undefined && current.style.locked !== true) chart.setDrawingStyle(row.id, { color: row.color });
      refreshDrawingSelection(chart);
    } catch (error) {
      setNotice(`Could not update chart object: ${error instanceof Error ? error.message : String(error)}`);
    }
  }, [refreshDrawingSelection, removeIndicatorInstance, setIndicatorInstanceVisible]);

  const saveIndicatorPreset = useCallback((indicator: string, parameters: Record<string, unknown>): void => {
    setIndicatorPresets((current) => ({ ...current, [indicator]: { ...parameters } }));
    setNotice(`${indicator} parameter preset saved locally`);
  }, []);

  const applyIndicatorPreset = useCallback((indicator: string): void => {
    const parameters = indicatorPresets[indicator];
    if (parameters === undefined) return;
    setIndicatorParameters((current) => ({ ...current, [indicator]: { ...parameters } }));
    setNotice(`${indicator} parameter preset applied`);
  }, [indicatorPresets]);

  const activateDrawing = useCallback((tool: string): void => {
    const chart = chartRef.current;
    if (chart === null) return;
    if (tool === "cursor") {
      setActiveTool(null);
      setNotice("Cursor active · wheel zoom and pointer pan remain enabled");
      return;
    }
    try {
      chart.startDrawing(tool, { snap: drawingSnapMode });
      setRecentDrawingTools((current) => [tool, ...current.filter((item) => item !== tool)].slice(0, 4));
      setNotice(`${DRAWING_TOOLS.find((item) => item.id === tool)?.label ?? tool} active · click the chart to place anchors`);
    } catch (error) {
      setNotice(`Drawing tool unavailable: ${error instanceof Error ? error.message : String(error)}`);
    }
  }, [drawingSnapMode]);

  const removeSelectedDrawing = useCallback((): void => {
    const chart = chartRef.current;
    const selected = chart?.getSelectedDrawingId();
    if (chart === null || chart === undefined || selected === null || selected === undefined) {
      setNotice("Select a drawing before deleting it");
      return;
    }
    chart.removeDrawing(selected);
    setNotice("Selected drawing deleted");
    refreshDrawingSelection(chart);
  }, [refreshDrawingSelection]);

  const applySelectedDrawingStyle = useCallback((style: DrawingStyle): void => {
    const chart = chartRef.current;
    const selected = chart?.getSelectedDrawingId();
    if (chart === null || chart === undefined || selected === null || selected === undefined) {
      setNotice("Select a drawing before changing its style");
      return;
    }
    try {
      chart.setDrawingStyle(selected, style);
      refreshDrawingSelection(chart);
      setNotice("Drawing style updated");
    } catch (error) {
      setNotice(`Drawing style update failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }, [refreshDrawingSelection]);

  const saveDrawingStylePreset = useCallback((name: string): void => {
    if (selectedDrawingSnapshot === null) return;
    const trimmed = name.trim();
    if (trimmed.length === 0) return;
    setDrawingStylePresets((current) => ({ ...current, [trimmed]: { ...selectedDrawingSnapshot.style } }));
    setNotice(`${trimmed} drawing style preset saved locally`);
  }, [selectedDrawingSnapshot]);

  const saveToolbarPreset = useCallback((name: string): void => {
    const trimmed = name.trim();
    if (trimmed.length === 0) return;
    setToolbarPresets((current) => ({
      ...current,
      [trimmed]: {
        order: [...toolbarOrder],
        hidden: [...hiddenToolbarTools],
        favorite: [...favoriteToolbarTools],
        density,
      },
    }));
    setNotice(`${trimmed} toolbar preset saved locally`);
  }, [density, favoriteToolbarTools, hiddenToolbarTools, toolbarOrder]);

  const applyToolbarPreset = useCallback((name: string): void => {
    const preset = toolbarPresets[name];
    if (preset === undefined) return;
    setToolbarOrder([...preset.order]);
    setHiddenToolbarTools([...preset.hidden]);
    setFavoriteToolbarTools([...preset.favorite]);
    setDensity(preset.density);
    setNotice(`${name} toolbar preset applied`);
  }, [toolbarPresets]);

  const requestToolbarPreset = useCallback((): void => {
    openTerminalDialog({
      action: "toolbar-preset",
      mode: "text",
      title: "Save toolbar preset",
      description: "Store the current order, visibility, favorites, and density locally.",
      label: "Preset name",
      defaultValue: "my-toolbar",
    });
  }, [openTerminalDialog]);

  const requestDrawingStylePreset = useCallback((): void => {
    openTerminalDialog({
      action: "drawing-style-preset",
      mode: "text",
      title: "Save drawing style",
      description: "Save the selected drawing style as a reusable local preset.",
      label: "Preset name",
      defaultValue: "my-style",
    });
  }, [openTerminalDialog]);

  const submitTerminalDialog = useCallback((): void => {
    const dialog = terminalDialog;
    if (dialog === null) return;
    if (dialog.mode === "confirm") {
      if (dialog.action === "delete-workspace" && dialog.targetId !== undefined) {
        const record = workspaceRecords.find((item) => item.id === dialog.targetId);
        if (record !== undefined) deleteWorkspaceNow(record);
      } else if (dialog.action === "reset-workspace") {
        resetWorkspaceNow();
      }
      closeTerminalDialog();
      return;
    }
    const value = dialog.value.trim();
    if (value.length === 0) {
      setTerminalDialog((current) => current === null ? current : { ...current, error: `${current.label ?? "Name"} is required.` });
      return;
    }
    if ((dialog.action === "create-workspace" || dialog.action === "rename-workspace" || dialog.action === "duplicate-workspace") && workspaceRecords.some((record) => record.id !== dialog.targetId && record.name.toLowerCase() === value.toLowerCase())) {
      setTerminalDialog((current) => current === null ? current : { ...current, error: "A workspace with this name already exists." });
      return;
    }
    if (dialog.action === "toolbar-preset" || dialog.action === "drawing-style-preset") {
      if (dialog.action === "toolbar-preset") saveToolbarPreset(value);
      else saveDrawingStylePreset(value);
    } else if (dialog.action === "create-workspace") {
      createWorkspaceWithName(value);
    } else if (dialog.action === "rename-workspace" && dialog.targetId !== undefined) {
      const record = workspaceRecords.find((item) => item.id === dialog.targetId);
      if (record !== undefined) renameWorkspaceWithName(record, value);
    } else if (dialog.action === "duplicate-workspace" && dialog.targetId !== undefined) {
      const record = workspaceRecords.find((item) => item.id === dialog.targetId);
      if (record !== undefined) duplicateWorkspaceWithName(record, value);
    }
    closeTerminalDialog();
  }, [closeTerminalDialog, createWorkspaceWithName, deleteWorkspaceNow, duplicateWorkspaceWithName, renameWorkspaceWithName, resetWorkspaceNow, saveDrawingStylePreset, saveToolbarPreset, terminalDialog, workspaceRecords]);

  const toggleReplay = useCallback((): void => {
    const chart = chartRef.current;
    if (chart === null) return;
    const existing = replayRef.current;
    if (existing !== null) {
      exitReplay();
      setNotice("Replay exited · full sample history restored");
      return;
    }
    try {
      const source = chart.getData();
      const startIndex = Math.max(0, Math.min(source.length - 1, Math.floor(source.length * 0.45)));
      const replay = chartPresentationRef.current?.createReplay({ startAt: source[startIndex]!.time, speed: 2 })
        ?? chart.createReplay({ source, startAt: source[startIndex]!.time, speed: 2 });
      replayRef.current = replay;
      setReplayStartIndex(startIndex);
      replay.subscribe((status) => setReplayStatus(status));
      replay.start();
      replay.play();
      setDockTab("replay");
      setDockOpen(true);
      setNotice("Replay running · simulated historical playback");
    } catch (error) {
      setNotice(`Replay unavailable: ${error instanceof Error ? error.message : String(error)}`);
    }
  }, [exitReplay]);

  const runReplayCommand = useCallback((command: (replay: ReplayApi) => void): void => {
    const replay = replayRef.current;
    if (replay === null) {
      setNotice("Start replay before using playback controls");
      return;
    }
    try { command(replay); } catch (error) { setNotice(`Replay command failed: ${error instanceof Error ? error.message : String(error)}`); }
  }, []);

  const createAlert = useCallback((): void => {
    const chart = chartRef.current;
    const value = alertThreshold > 0 ? alertThreshold : quote.last * 1.015;
    if (chart === null) return;
    const definition: AlertDefinition = {
      id: `terminal-alert-${Date.now()}`,
      name: `${symbol} above ${formatPrice(value, symbol, applicationLocale)}`,
      condition: { type: "price-above", value, field: "close" },
      frequency: "once-per-bar",
      symbol,
      timeframe,
    };
    try {
      chart.addAlert(definition);
      refreshAlerts(chart);
      setSidebarTab("alerts");
      setSidebarOpen(true);
      setNotice("Local simulated alert created · no broker connection");
    } catch (error) {
      setNotice(`Could not create alert: ${error instanceof Error ? error.message : String(error)}`);
    }
  }, [alertThreshold, applicationLocale, quote.last, refreshAlerts, symbol, timeframe]);

  const toggleAlert = useCallback((id: string): void => {
    const chart = chartRef.current;
    if (chart === null) return;
    const alert = chart.getAlert(id);
    alert.setEnabled(!alert.getDefinition().enabled);
    refreshAlerts(chart);
  }, [refreshAlerts]);

  const deleteAlert = useCallback((id: string): void => {
    const chart = chartRef.current;
    if (chart === null) return;
    chart.removeAlert(id);
    refreshAlerts(chart);
  }, [refreshAlerts]);

  const changeLayout = useCallback((nextLayout: "1" | "2" | "4"): void => {
    exitReplay();
    const nextPanels = panelsFor(nextLayout, symbol, timeframe);
    setLayout(nextLayout);
    setPanels(nextPanels);
    setActivePanelId(nextPanels[0]?.id ?? "chart-1");
    setMenu(null);
    setNotice(`${nextLayout === "1" ? "Single" : `${nextLayout}-up`} chart layout active · crosshair and viewport sync enabled`);
  }, [exitReplay, symbol, timeframe]);

  const activatePanel = useCallback((panelId: string): void => {
    setActivePanelId(panelId);
    setPanels((current) => current);
    setChartEpoch((current) => current + 1);
  }, []);

  const updatePanel = useCallback((panelId: string, patch: Partial<Pick<TerminalPanelConfig, "symbol" | "timeframe">>): void => {
    setPanels((current) => current.map((panel) => panel.id === panelId ? { ...panel, ...patch } : panel));
    if (panelId === "chart-1") {
      if (patch.symbol !== undefined) setSymbol(patch.symbol);
      if (patch.timeframe !== undefined) setTimeframe(patch.timeframe);
    }
  }, []);

  const updatePanelStyle = useCallback((panelId: string, nextStyle: ChartType, style: ChartStyleId, settings: Readonly<Record<string, ChartStyleSettingValue>>): void => {
    setPanels((current) => current.map((panel) => panel.id === panelId ? { ...panel, chartType: nextStyle } : panel));
    setChartStyleSettings((current) => ({ ...current, [style]: settings }));
    setNotice(`${panelId} · ${nextStyle} view enabled`);
  }, []);

  const updateStyleSettings = useCallback((style: ChartStyleId, settings: Readonly<Record<string, ChartStyleSettingValue>>): void => {
    setChartStyleSettings((current) => ({ ...current, [style]: settings }));
  }, []);

  const handleActiveChart = useCallback((chart: Chart, panelId: string): void => {
    chartRef.current = chart;
    setDrawingSnapMode(chart.getDrawingWorkspaceState().snapMode);
    setActivePanelId(panelId);
    setChartReady(true);
    setChartEpoch((current) => current + 1);
    refreshAlerts(chart);
    refreshIndicatorState(chart);
  }, [refreshAlerts, refreshIndicatorState]);

  const savePanelWorkspace = useCallback((panelId: string, workspace: WorkspaceDocument): void => {
    panelWorkspacesRef.current.set(panelId, workspace);
  }, []);

  const addScript = useCallback(async (source: string, signal: AbortSignal): Promise<void> => {
    const chart = chartRef.current;
    if (chart === null) throw new Error("The active chart is not ready.");
    exitReplay();
    await chart.addScriptIndicatorAsync(source, { id: `${activeChartId}-script-${Date.now()}`, pane: "new", signal });
    setScriptRevision((current) => current + 1);
    setNotice(`${activeChartId}: Worker-backed KlineScript applied successfully`);
  }, [activeChartId, exitReplay]);

  const removeAppliedScript = useCallback((instanceId: string): void => {
    const chart = chartRef.current;
    if (chart === null) return;
    try {
      chart.removeIndicator(instanceId);
      setScriptRevision((current) => current + 1);
      setNotice(`${instanceId} removed from ${activeChartId}`);
    } catch (error) {
      setNotice(`Could not remove script: ${error instanceof Error ? error.message : String(error)}`);
    }
  }, [activeChartId]);

  const appliedScripts = useMemo<StudioAppliedIndicatorRef[]>(() => {
    if (chartRef.current === null || layout === "1" && !chartReady) return [];
    return chartRef.current.serializeWorkspace().indicators
      .filter((indicator) => indicator.script !== undefined)
      .map((indicator) => ({ id: indicator.id, indicatorId: indicator.indicatorId, paneId: indicator.paneId, parameters: indicator.parameters, script: indicator.script }));
  }, [activeChartId, chartEpoch, chartReady, layout, scriptRevision]);

  const paletteCommands = useMemo<TerminalPaletteCommand[]>(() => {
    const commands: TerminalPaletteCommand[] = [
      { id: "action-save", label: "Save current workspace", detail: "Workspace", execute: saveWorkspace },
      { id: "action-restore", label: "Restore active workspace", detail: "Workspace", execute: restoreWorkspace },
      { id: "action-reset", label: "Reset active workspace", detail: "Workspace · confirmation required", execute: resetWorkspace },
      { id: "action-layout-1", label: "Use single chart layout", detail: "Layout", execute: () => changeLayout("1") },
      { id: "action-layout-2", label: "Use two-chart layout", detail: "Layout", execute: () => changeLayout("2") },
      { id: "action-layout-4", label: "Use four-chart layout", detail: "Layout", execute: () => changeLayout("4") },
      { id: "action-theme", label: "Toggle dark/light theme", detail: "Settings", execute: () => setTheme((current) => current === "dark" ? "light" : "dark") },
      { id: "action-volume", label: "Toggle volume pane", detail: "Chart", execute: () => setVolumeVisible((current) => !current) },
      ...TIMEFRAMES.map(([value, label]) => ({ id: `timeframe-${value}`, label: `Switch timeframe to ${value}`, detail: label, execute: () => selectTimeframe(value) })),
      ...(["candles", "ohlc", "hollow", "heikin", "line", "area", "baseline"] as const).map((value) => ({ id: `chart-${value}`, label: `Use ${value} chart`, detail: "Chart style", execute: () => setChartType(value) })),
      ...INDICATORS.map((item) => ({ id: `indicator-add-${item.id}`, label: `${enabledIndicators.includes(item.id) ? "Add another" : "Add"} ${item.label}`, detail: `${item.category} · ${item.short}`, execute: () => toggleIndicator(item.id) })),
      ...activeIndicatorInstances.map((item) => ({ id: `indicator-remove-${item.id}`, label: `Remove ${indicatorDefinition(item.indicatorId)?.label ?? item.indicatorId}`, detail: `Indicator instance · ${item.id}`, execute: () => removeIndicatorInstance(item.id) })),
      ...DRAWING_TOOLS.filter((item) => item.id !== "cursor").map((item) => ({ id: `drawing-${item.id}`, label: `Activate ${item.label}`, detail: "Drawing tool", execute: () => activateDrawing(item.id) })),
      ...workspaceRecords.map((workspace) => ({ id: `workspace-${workspace.id}`, label: `Switch to ${workspace.name}`, detail: "Workspace", execute: () => switchWorkspace(workspace.id) })),
      ...SYMBOLS.map((item) => ({ id: `symbol-${item.symbol}`, label: `Open ${item.symbol}`, detail: `${item.name} · ${item.exchange}`, execute: () => selectSymbol(item.symbol) })),
    ];
    const query = commandQuery.trim().toLowerCase();
    return query.length === 0 ? commands : commands.filter((command) => `${command.label} ${command.detail}`.toLowerCase().includes(query));
  }, [activateDrawing, activeIndicatorInstances, changeLayout, commandQuery, enabledIndicators, removeIndicatorInstance, resetWorkspace, restoreWorkspace, saveWorkspace, selectSymbol, selectTimeframe, switchWorkspace, toggleIndicator, workspaceRecords]);

  const executePaletteCommand = useCallback((command: TerminalPaletteCommand | undefined): void => {
    if (command === undefined) return;
    command.execute();
    setCommandPaletteOpen(false);
    setCommandQuery("");
    setCommandIndex(0);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (terminalDialog !== null) {
        if (event.key === "Escape") {
          event.preventDefault();
          closeTerminalDialog();
        } else if (event.key === "Tab") {
          const dialog = terminalDialogRef.current;
          const focusable = dialog === null
            ? []
            : [...dialog.querySelectorAll<HTMLElement>("button, input, select, textarea, [href], [tabindex]:not([tabindex='-1'])")].filter((element) => !element.hasAttribute("disabled") && element.getAttribute("aria-hidden") !== "true");
          const first = focusable[0];
          const last = focusable.at(-1);
          if (first !== undefined && last !== undefined) {
            if (event.shiftKey && (document.activeElement === first || dialog?.contains(document.activeElement) !== true)) {
              event.preventDefault();
              last.focus();
            } else if (!event.shiftKey && (document.activeElement === last || dialog?.contains(document.activeElement) !== true)) {
              event.preventDefault();
              first.focus();
            }
          }
        }
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandPaletteOpen(true);
        setCommandIndex(0);
        return;
      }
      if (commandPaletteOpen && event.key === "ArrowDown") {
        event.preventDefault();
        setCommandIndex((current) => paletteCommands.length === 0 ? 0 : (current + 1) % paletteCommands.length);
        return;
      }
      if (commandPaletteOpen && event.key === "ArrowUp") {
        event.preventDefault();
        setCommandIndex((current) => paletteCommands.length === 0 ? 0 : (current - 1 + paletteCommands.length) % paletteCommands.length);
        return;
      }
      if (commandPaletteOpen && event.key === "Enter") {
        event.preventDefault();
        executePaletteCommand(paletteCommands[commandIndex]);
        return;
      }
      if (event.key === "Escape") {
        setMenu(null);
        setDrawingsExpanded(false);
        setCommandPaletteOpen(false);
        setDrawingFavoritesOpen(false);
        setDrawingPropertiesOpen(false);
        setToolbarCustomizerOpen(false);
        setWorkspaceMenuOpen(false);
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        saveWorkspace();
      }
    };
    const onPointerDown = (event: PointerEvent): void => {
      if (rootRef.current !== null && !rootRef.current.contains(event.target as Node)) setMenu(null);
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [closeTerminalDialog, commandIndex, commandPaletteOpen, executePaletteCommand, paletteCommands, saveWorkspace, terminalDialog]);

  const toggleFullscreen = useCallback((): void => {
    const element = rootRef.current;
    if (element === null) return;
    if (document.fullscreenElement !== null) void document.exitFullscreen();
    else if (element.requestFullscreen !== undefined) void element.requestFullscreen();
    else setNotice("Fullscreen is unavailable in this browser");
  }, []);

  const renderToolbarTool = (toolId: string): ReactNode => {
    switch (toolId as ToolbarToolId) {
      case "indicators":
        return <div className={styles.menuAnchor} key={toolId}>
          <button type="button" className={styles.toolbarButton} aria-label="Indicators" aria-expanded={menu === "indicators"} onClick={() => setMenu(menu === "indicators" ? null : "indicators")}><OpenKlineIcon name="data" size={20} /><span>Indicators</span></button>
          {menu === "indicators" ? <div className={`${styles.popover} ${styles.indicatorPopover}`} role="dialog" aria-label="Indicators menu">
            <TerminalIndicatorExplorer
              locale={applicationLocale}
              catalog={INDICATORS}
              instances={activeIndicatorInstances}
              results={indicatorResults}
              parameters={indicatorParameters}
              favorites={favoriteIndicators}
              recent={recentIndicators}
              presets={indicatorPresets}
              onFavorite={(id) => setFavoriteIndicators((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id])}
              onParametersChange={updateIndicatorParameters}
              onAdd={addIndicator}
              onRemove={removeIndicatorInstance}
              onSetParameters={setIndicatorInstanceParameters}
              onSetVisible={setIndicatorInstanceVisible}
              onSetOutputStyle={setIndicatorInstanceOutputStyle}
              onSavePreset={saveIndicatorPreset}
              onApplyPreset={applyIndicatorPreset}
            />
          </div> : null}
        </div>;
      case "volume":
        return <button type="button" key={toolId} className={`${styles.toolbarButton} ${volumeVisible ? styles.activeButton : ""}`} aria-label="Toggle volume" aria-pressed={volumeVisible} onClick={() => { setVolumeVisible((current) => !current); setNotice(`Volume pane ${volumeVisible ? "hidden" : "visible"}`); }}><OpenKlineIcon name="chartBars" size={20} state={volumeVisible ? "active" : "default"} /><span>{text("volume")}</span></button>;
      case "settings":
        return <button type="button" key={toolId} className={styles.toolbarButton} aria-label="Chart settings" onClick={() => { setSidebarTab("details"); setSidebarOpen(true); }}><OpenKlineIcon name="settings" size={20} /><span>Settings</span></button>;
      case "alerts":
        return <button type="button" key={toolId} className={styles.toolbarButton} aria-label="Create alert" onClick={() => { setSidebarTab("alerts"); setSidebarOpen(true); }}><OpenKlineIcon name="bell" size={20} /><span>Alert</span></button>;
      case "replay":
        return <button type="button" key={toolId} className={`${styles.toolbarButton} ${replayRef.current !== null ? styles.activeButton : ""}`} aria-label="Toggle market replay" onClick={toggleReplay}><OpenKlineIcon name="replay" size={20} state={replayRef.current !== null ? "active" : "default"} /><span>Replay</span></button>;
      default:
        return null;
    }
  };

  const visibleToolbarTools = [...favoriteToolbarTools, ...toolbarOrder].filter((tool, index, list) => list.indexOf(tool) === index && TOOLBAR_TOOL_IDS.includes(tool as ToolbarToolId) && !hiddenToolbarTools.includes(tool));

  const currentChangePositive = displayChange >= 0;

  return (
    <main ref={rootRef} className={styles.terminal} data-application="terminal" dir={applicationDirection(applicationLocale)} lang={applicationLocale} data-theme={theme} data-layout={layout} data-density={density} data-chart-ready={chartReady ? "true" : "false"} data-terminal-shell-render-count={renderMetricsEnabled ? shellRenderCountRef.current : undefined} style={{ "--terminal-sidebar-width": `${sidebarOpen ? sidebarWidth : 0}px`, "--terminal-dock-height": `${dockOpen ? dockHeight : 34}px` } as CSSProperties}>
      <header className={styles.topbar}>
        <a className={styles.brand} href="/" aria-label="OpenKline Terminal home">
          <span className={styles.brandMark}>OK</span>
          <span><strong>OpenKline</strong><small>TERMINAL</small></span>
        </a>

        <div className={styles.symbolControl}>
          <button type="button" className={styles.symbolButton} aria-label={applicationLocale === "fa-IR" ? text("searchSymbols") : "Open symbol search"} aria-expanded={menu === "symbol"} onClick={() => setMenu(menu === "symbol" ? null : "symbol")}>
            <span className={styles.symbolDot} />
            <span><strong>{symbol}</strong><small>{info.exchange}</small></span>
            <span className={styles.chevron}>⌄</span>
          </button>
          {menu === "symbol" ? <div className={styles.popover} role="dialog" aria-label="Symbol search">
            <label className={styles.searchField}><span>⌕</span><input autoFocus aria-label={text("searchSymbols")} placeholder={text("searchSymbols")} value={symbolQuery} onChange={(event) => setSymbolQuery(event.target.value)} /></label>
            <div className={styles.popoverHint}>Demo instruments · prices are simulated</div>
            <div className={styles.symbolResults}>{filteredSymbols.map((item) => <button type="button" key={item.symbol} className={item.symbol === symbol ? styles.selectedResult : ""} onClick={() => { if (watchlistAddMode) { setWatchlist((current) => current.includes(item.symbol) ? current : [...current, item.symbol]); setNotice(`${item.symbol} added to watchlist`); } selectSymbol(item.symbol); setWatchlistAddMode(false); setSymbolQuery(""); setMenu(null); }}><span><strong>{item.symbol}</strong><small>{item.name}</small></span><span className={styles.resultExchange}>{item.exchange}</span></button>)}</div>
          </div> : null}
        </div>

        <div className={styles.toolbarGroup} aria-label="Chart controls">
          <label className={styles.compactSelect}><span>{text("timeframe")}</span><select aria-label={applicationLocale === "fa-IR" ? text("timeframe") : "Terminal timeframe"} value={timeframe} onChange={(event) => selectTimeframe(event.target.value as Timeframe)}>{TIMEFRAMES.map(([value, label]) => <option key={value} value={value}>{value.toUpperCase()} · {label}</option>)}</select></label>
          <ChartStyleSelectorHost
            value={registryChartStyle(chartType)}
            settings={settingsForStyle(registryChartStyle(chartType), chartStyleSettings)}
            theme={theme}
            direction={applicationDirection(applicationLocale)}
            label={text("chartType")}
            onSelect={(style, settings) => {
              setChartStyleSettings((current) => ({ ...current, [style]: settings }));
              setChartType(terminalChartType(style));
              setPanels((current) => current.map((panel) => ({ ...panel, chartType: undefined })));
            }}
            onSettingsChange={(style, settings) => setChartStyleSettings((current) => ({ ...current, [style]: settings }))}
          />
          <label className={styles.compactSelect}><span>Magnet</span><select aria-label="Drawing snap mode" value={drawingSnapMode} onChange={(event) => { const mode = event.target.value as DrawingSnapMode; const chart = chartRef.current; chart?.setDrawingSnapMode(mode); setDrawingSnapMode(mode); if (chart !== null) saveWorkspace(); }}>{([["none", "Off"], ["weak", "Weak · 8 px"], ["strong", "Strong · 24 px"], ["visible-ohlc", "Visible OHLC · 24 px"], ["indicator", "Indicator · 12 px"]] as const).map(([mode, label]) => <option key={mode} value={mode}>{label}</option>)}</select></label>
          {visibleToolbarTools.map((tool) => renderToolbarTool(tool))}
        </div>

        <div className={styles.toolbarActions}>
          <button type="button" className={styles.iconButton} title="Undo drawing" aria-label="Undo drawing" onClick={() => chartRef.current?.undoDrawing()}><OpenKlineIcon name="undo" size={20} /></button>
          <button type="button" className={styles.iconButton} title="Redo drawing" aria-label="Redo drawing" onClick={() => chartRef.current?.redoDrawing()}><OpenKlineIcon name="redo" size={20} /></button>
          <div className={styles.menuAnchor}><button type="button" className={styles.iconButton} title="Chart layout" aria-label="Chart layout" aria-expanded={menu === "layout"} onClick={() => setMenu(menu === "layout" ? null : "layout")}><OpenKlineIcon name="grid" size={20} /></button>{menu === "layout" ? <div className={`${styles.popover} ${styles.layoutPopover}`} role="dialog" aria-label="Chart layout menu"><strong>Chart layout</strong>{(["1", "2", "4"] as const).map((value) => <button type="button" key={value} className={layout === value ? styles.selectedResult : ""} onClick={() => changeLayout(value)}>{value === "1" ? "Single chart" : `${value}-up synchronized layout`}</button>)}</div> : null}</div>
          <button type="button" className={styles.iconButton} title="Save workspace" aria-label="Save workspace" onClick={saveWorkspace}><OpenKlineIcon name="save" size={20} /></button>
          <button type="button" className={styles.iconButton} title="Restore workspace" aria-label="Restore workspace" onClick={restoreWorkspace}><OpenKlineIcon name="repeat" size={20} /></button>
          <button type="button" className={styles.iconButton} title="Toggle theme" aria-label="Toggle theme" onClick={() => setTheme((current) => current === "dark" ? "light" : "dark")}><OpenKlineIcon name={theme === "dark" ? "sun" : "moon"} size={20} /></button>
          <button type="button" className={styles.iconButton} title="Command palette" aria-label="Open command palette" onClick={() => { setCommandPaletteOpen(true); setCommandIndex(0); }}><OpenKlineIcon name="search" size={20} /></button>
          <button type="button" className={styles.iconButton} title="Customize toolbar" aria-label="Customize toolbar" onClick={() => setToolbarCustomizerOpen((current) => !current)}><OpenKlineIcon name="settings" size={20} /></button>
          <div className={styles.menuAnchor}><button type="button" className={styles.iconButton} title="Workspaces" aria-label="Open workspaces" aria-expanded={workspaceMenuOpen} onClick={() => setWorkspaceMenuOpen((current) => !current)}><OpenKlineIcon name="sidebar" size={20} /></button>{workspaceMenuOpen ? <div className={`${styles.popover} ${styles.workspacePopover}`} role="dialog" aria-label="Workspace manager"><strong>Workspaces</strong><small>Local-first · {workspaceRecords.length} saved</small><button type="button" className={styles.primaryButton} onClick={createWorkspace}>Create workspace</button>{workspaceRecords.map((record) => <div className={styles.workspaceRow} key={record.id}><button type="button" className={record.id === activeWorkspaceId ? styles.selectedResult : ""} onClick={() => switchWorkspace(record.id)}><span>{record.favorite ? "★ " : ""}{record.name}{record.isDefault ? " · default" : ""}</span><small>{new Date(record.updatedAt).toLocaleDateString()}</small></button><button type="button" aria-label={`${record.favorite ? "Unfavorite" : "Favorite"} ${record.name}`} onClick={() => toggleWorkspaceFavorite(record)}>★</button><button type="button" aria-label={`Rename ${record.name}`} onClick={() => renameWorkspace(record)}>✎</button><button type="button" aria-label={`Duplicate ${record.name}`} onClick={() => duplicateWorkspace(record)}>⧉</button><button type="button" aria-label={`Delete ${record.name}`} onClick={() => deleteWorkspace(record)}>×</button></div>)}<button type="button" className={styles.secondaryButton} onClick={() => { const record = workspaceRecords.find((item) => item.id === activeWorkspaceId); if (record !== undefined) persistPreferences(workspaceRecords.map((item) => ({ ...item, isDefault: item.id === record.id })), record.id); }}>Set active as default</button><button type="button" className={styles.secondaryButton} onClick={resetWorkspace}>Reset active workspace</button><div className={styles.workspaceImportExport}><button type="button" className={styles.secondaryButton} onClick={exportPreferences}>Export JSON</button><button type="button" className={styles.secondaryButton} onClick={() => workspaceImportInputRef.current?.click()}>Import JSON</button><input ref={workspaceImportInputRef} className={styles.visuallyHidden} type="file" accept="application/json,.json" aria-label="Import workspace JSON" onChange={(event) => { const file = event.target.files?.[0]; if (file !== undefined) void importPreferencesFile(file); event.currentTarget.value = ""; }} /></div></div> : null}</div>
          <button type="button" className={styles.iconButton} title="Fullscreen" aria-label="Fullscreen" onClick={toggleFullscreen}><OpenKlineIcon name="fullscreen" size={20} /></button>
        </div>
        {toolbarCustomizerOpen ? <div className={styles.toolbarCustomizer} role="dialog" aria-label="Customize toolbar"><strong>Customize toolbar</strong><small>Reorder optional tools, pin favorites, or switch density.</small>{toolbarOrder.map((tool, index) => <div className={styles.customizerRow} key={tool}><button type="button" aria-label={`Move ${TOOLBAR_TOOL_LABELS[tool as ToolbarToolId] ?? tool} up`} disabled={index === 0} onClick={() => setToolbarOrder((current) => { const next = [...current]; [next[index - 1], next[index]] = [next[index]!, next[index - 1]!]; return next; })}>↑</button><span>{TOOLBAR_TOOL_LABELS[tool as ToolbarToolId] ?? tool}</span><button type="button" aria-label={`Move ${TOOLBAR_TOOL_LABELS[tool as ToolbarToolId] ?? tool} down`} disabled={index === toolbarOrder.length - 1} onClick={() => setToolbarOrder((current) => { const next = [...current]; [next[index], next[index + 1]] = [next[index + 1]!, next[index]!]; return next; })}>↓</button><button type="button" className={hiddenToolbarTools.includes(tool) ? styles.hiddenToggle : styles.visibleToggle} aria-pressed={!hiddenToolbarTools.includes(tool)} onClick={() => setHiddenToolbarTools((current) => current.includes(tool) ? current.filter((item) => item !== tool) : [...current, tool])}>{hiddenToolbarTools.includes(tool) ? "Hidden" : "Shown"}</button><button type="button" className={favoriteToolbarTools.includes(tool) ? styles.favoriteActive : ""} aria-label={`${favoriteToolbarTools.includes(tool) ? "Unpin" : "Pin"} ${TOOLBAR_TOOL_LABELS[tool as ToolbarToolId] ?? tool}`} onClick={() => setFavoriteToolbarTools((current) => current.includes(tool) ? current.filter((item) => item !== tool) : [...current, tool])}>★</button></div>)}<div className={styles.densityToggle}><span>Density</span><button type="button" className={density === "compact" ? styles.selectedResult : ""} onClick={() => setDensity("compact")}>Compact</button><button type="button" className={density === "comfortable" ? styles.selectedResult : ""} onClick={() => setDensity("comfortable")}>Comfortable</button><button type="button" className={styles.secondaryButton} onClick={() => { setToolbarOrder([...DEFAULT_TOOLBAR_ORDER]); setHiddenToolbarTools([]); setFavoriteToolbarTools(["indicators", "replay"]); setDensity("comfortable"); }}>Reset defaults</button></div><div className={styles.presetButtons}><button type="button" className={styles.secondaryButton} onClick={requestToolbarPreset}>Save toolbar preset</button>{Object.keys(toolbarPresets).map((name) => <button type="button" key={name} className={styles.presetButton} aria-label={`Apply toolbar preset ${name}`} onClick={() => applyToolbarPreset(name)}>{name}</button>)}</div></div> : null}
      </header>

      {commandPaletteOpen ? <div className={styles.commandPaletteBackdrop} role="presentation" onMouseDown={() => setCommandPaletteOpen(false)}><div className={styles.commandPalette} role="dialog" aria-modal="true" aria-label="Command palette" onMouseDown={(event) => event.stopPropagation()}><div className={styles.commandPaletteHeading}><strong>Command palette</strong><span>Ctrl/Cmd+K · ↑↓ · Enter · Esc</span></div><label className={styles.searchField}><span>⌕</span><input autoFocus aria-label="Search commands" placeholder="Search symbols, tools, layouts, settings…" value={commandQuery} onChange={(event) => { setCommandQuery(event.target.value); setCommandIndex(0); }} /></label><div className={styles.commandResults}>{paletteCommands.length === 0 ? <div className={styles.emptyState}>No matching command.</div> : paletteCommands.slice(0, 24).map((command, index) => <button type="button" key={command.id} className={index === commandIndex ? styles.commandSelected : ""} onMouseEnter={() => setCommandIndex(index)} onClick={() => executePaletteCommand(command)}><span>{command.label}</span><small>{command.detail}</small></button>)}</div></div></div> : null}

      {terminalDialog ? <div className={styles.terminalDialogBackdrop} role="presentation" onMouseDown={closeTerminalDialog}><div ref={terminalDialogRef} className={styles.terminalDialog} role="dialog" aria-modal="true" aria-labelledby="terminal-dialog-title" aria-describedby="terminal-dialog-description" onMouseDown={(event) => event.stopPropagation()}><h2 id="terminal-dialog-title">{terminalDialog.title}</h2><p id="terminal-dialog-description">{terminalDialog.description}</p>{terminalDialog.mode === "text" ? <label className={styles.formLabel}>{terminalDialog.label}<input ref={(element) => { terminalDialogInputRef.current = element; }} aria-label={terminalDialog.label} aria-invalid={terminalDialog.error !== null} value={terminalDialog.value} onChange={(event) => setTerminalDialog((current) => current === null ? current : { ...current, value: event.target.value, error: null })} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); submitTerminalDialog(); } }} /></label> : <div className={styles.confirmationNote}>This action changes saved local state.</div>}{terminalDialog.error ? <div className={styles.dialogError} role="alert">{terminalDialog.error}</div> : null}<div className={styles.dialogActions}><button type="button" className={styles.secondaryButton} onClick={closeTerminalDialog}>Cancel</button><button ref={terminalDialog.mode === "confirm" ? (element) => { terminalDialogInputRef.current = element; } : undefined} type="button" className={terminalDialog.mode === "confirm" ? styles.dangerButton : styles.primaryButton} onClick={submitTerminalDialog}>{terminalDialog.mode === "confirm" ? "Confirm" : "Save"}</button></div></div></div> : null}

      <div className={styles.workspace}>
        <aside className={styles.drawingToolbar} aria-label="Drawing toolbar">
          <div className={styles.drawingToolRail}>
          <div className={styles.toolRailLabel}>TOOLS</div>
          {drawingToolsForRail.slice(0, 7).map((tool) => <button type="button" key={tool.id} className={`${styles.toolButton} ${activeTool === tool.id ? styles.toolActive : ""}`} data-drawing-tool={tool.id} aria-label={tool.label} aria-pressed={activeTool === tool.id} title={`${tool.description}${favoriteDrawingTools.includes(tool.id) ? " · Favorite" : ""}`} onClick={() => activateDrawing(tool.id)}><OpenKlineIcon name={tool.iconId} size={20} state={activeTool === tool.id ? "active" : "default"} /></button>)}
          <button type="button" className={styles.toolButton} aria-label={drawingsExpanded ? "Close drawing tool catalog" : "Find drawing tools"} aria-expanded={drawingsExpanded} onClick={() => setDrawingsExpanded((current) => !current)}><OpenKlineIcon name="search" size={20} /></button>
          <button type="button" className={styles.toolButton} aria-label="Customize drawing favorites" title="Favorite drawing tools" onClick={() => setDrawingFavoritesOpen((current) => !current)}>★</button>
          <button type="button" className={`${styles.toolButton} ${selectedDrawingSnapshot !== null ? styles.toolActive : ""}`} aria-label="Drawing properties" title="Drawing properties" onClick={() => setDrawingPropertiesOpen((current) => !current)}>⚙</button>
          <div className={styles.toolDivider} />
          <button type="button" className={styles.toolButton} aria-label="Delete selected drawing" title="Delete selected drawing" onClick={removeSelectedDrawing}><span>⌫</span></button>
          <span className={styles.toolStatus} title={selectedDrawing === null ? "No selected drawing" : selectedDrawing}>{selectedDrawing === null ? "·" : "●"}</span>
          </div>
          {drawingsExpanded ? <div className={styles.drawingPickerPopover} role="region" aria-label="Drawing tool catalog" onKeyDown={(event) => { if (event.key === "Escape") setDrawingsExpanded(false); }}>
            <label>Search tools<input className="ok-field" autoFocus type="search" aria-label="Search drawing tools" placeholder="Name, tool id, category" value={drawingCatalogSearch} onChange={(event) => setDrawingCatalogSearch(event.target.value)} /></label>
            <label>Category<select className="ok-field" aria-label="Drawing tool category" value={drawingCatalogCategory} onChange={(event) => setDrawingCatalogCategory(event.target.value)}><option value="all">All categories</option>{drawingCategories.map((category) => <option key={category} value={category}>{drawingToolGroupLabel(category)}</option>)}</select></label>
            <div className={styles.drawingPickerResults} role="group" aria-label="Available drawing tools">{filteredDrawingCatalog.map((tool) => <div key={tool.id} className={styles.drawingPickerRow} data-drawing-tool-group={tool.group}>
              <button className="ok-menu-item" type="button" title={tool.description} aria-label={`${tool.label}. ${tool.description}`} aria-pressed={activeTool === tool.id} data-drawing-tool={tool.id} disabled={replayRef.current !== null} onClick={() => { activateDrawing(tool.id); setDrawingsExpanded(false); }}><OpenKlineIcon name={tool.iconId} size={20} state={activeTool === tool.id ? "active" : "default"} /><span><strong>{tool.label}</strong><small>{drawingToolGroupLabel(tool.group)} · {tool.minPoints} anchor{tool.minPoints === 1 ? "" : "s"}</small></span></button>
              {tool.id === "cursor" ? null : <button type="button" aria-label={`${favoriteDrawingTools.includes(tool.id) ? "Remove" : "Add"} ${tool.label} favorite`} aria-pressed={favoriteDrawingTools.includes(tool.id)} onClick={() => setFavoriteDrawingTools((current) => current.includes(tool.id) ? current.filter((id) => id !== tool.id) : [...current, tool.id])}>★</button>}
            </div>)}</div><output aria-live="polite">{filteredDrawingCatalog.length} of {DRAWING_TOOLS.length} tools</output>
          </div> : null}
          {drawingFavoritesOpen ? <div className={styles.drawingFavoritesPopover} role="dialog" aria-label="Favorite drawing tools"><strong>Favorite tools</strong><small>Favorites appear first on the rail.</small>{DRAWING_TOOLS.filter((tool) => tool.id !== "cursor").map((tool) => <label key={tool.id}><input type="checkbox" checked={favoriteDrawingTools.includes(tool.id)} onChange={() => setFavoriteDrawingTools((current) => current.includes(tool.id) ? current.filter((id) => id !== tool.id) : [...current, tool.id])} />{tool.label}</label>)}</div> : null}
          {drawingPropertiesOpen ? <div className={styles.drawingPropertiesPopover} role="dialog" aria-label="Drawing properties"><strong>Drawing properties</strong>{selectedDrawingSnapshot === null ? <div className={styles.emptyState}>Select a drawing to edit it.</div> : <><small>{selectedDrawingSnapshot.type} · {selectedDrawingSnapshot.id}</small><label className={styles.formLabel}>Color<input aria-label="Drawing color" type="color" value={selectedDrawingSnapshot.style.color ?? "#5b8cff"} onChange={(event) => applySelectedDrawingStyle({ color: event.target.value })} /></label><label className={styles.formLabel}>Line width<input aria-label="Drawing line width" type="range" min="1" max="6" step="1" value={selectedDrawingSnapshot.style.lineWidth ?? 2} onChange={(event) => applySelectedDrawingStyle({ lineWidth: Number(event.target.value) })} /></label><label className={styles.checkRow}><input type="checkbox" checked={selectedDrawingSnapshot.style.visible !== false} onChange={(event) => applySelectedDrawingStyle({ visible: event.target.checked })} /> Visible</label><label className={styles.checkRow}><input type="checkbox" checked={selectedDrawingSnapshot.style.locked === true} onChange={(event) => applySelectedDrawingStyle({ locked: event.target.checked })} /> Locked</label><div className={styles.presetButtons}>{Object.entries(drawingStylePresets).map(([name, style]) => <button type="button" key={name} className={styles.presetButton} onClick={() => applySelectedDrawingStyle(style)}>{name}</button>)}<button type="button" className={styles.presetButton} onClick={requestDrawingStylePreset}>Save style</button></div></>}</div> : null}
        </aside>

        <section className={styles.chartWorkspace} aria-label="OpenKline terminal chart workspace" data-terminal-chart>
          <div className={styles.chartHeader}>
            <div className={styles.instrumentHeading}><span className={styles.instrumentIcon}>{info.category === "Equity" ? "▥" : info.category === "FX" ? "◎" : "₿"}</span><div><h1><bdi dir="ltr">{symbol}</bdi> <span>·</span> <bdi dir="ltr">{timeframe.toUpperCase()}</bdi></h1><p>{info.name} <span>·</span> <bdi dir="ltr">{info.exchange}</bdi> <span className={styles.demoBadge}>SIMULATED</span></p></div></div>
            <TerminalOhlcReadout store={crosshairStore} symbol={symbol} latestCandle={latestCandle} lastPrice={displayLast} positive={currentChangePositive} locale={applicationLocale} />
            <div className={`${styles.priceChange} ${currentChangePositive ? styles.upText : styles.downText}`}><strong>{formatPrice(displayLast, symbol, applicationLocale)}</strong><span>{currentChangePositive ? "+" : ""}{formatFinancialNumber(displayChange, applicationLocale)} ({currentChangePositive ? "+" : ""}{formatFinancialNumber(displayPercent, applicationLocale)}%)</span></div>
          </div>
          <div ref={singleChartHostRef} className={styles.chartCanvasFrame} data-terminal-chart-surface="true">{layout === "1" ? <FinancialChart autoSize theme={theme} locale={applicationLocale} timeZone="UTC" pricePrecision={symbol === "EURUSD" ? 4 : 2} interaction={{ wheelZoom: true, pointerPan: true, crosshair: true, keyboardShortcuts: true }} onChartReady={initializeChart} onCrosshairMove={publishCrosshair} style={{ height: "100%" }} /> : <TerminalMultiChart panels={panels} activePanelId={activePanelId} theme={theme} locale={applicationLocale} chartType={chartType} styleSettings={chartStyleSettings} volumeVisible={volumeVisible} onActivate={activatePanel} onPanelChange={updatePanel} onPanelStyleChange={updatePanelStyle} onStyleSettingsChange={updateStyleSettings} onActiveChart={handleActiveChart} onPanelWorkspace={savePanelWorkspace} restoredWorkspaces={restoredPanelWorkspaces} onNotice={setNotice} />}</div>
          <div className={styles.chartFooter}><TerminalCrosshairTime store={crosshairStore} locale={applicationLocale} /><span className={styles.footerHint} role="status" aria-live="polite">{workspaceNotice ?? notice}</span><span className={styles.timeZoneBadge} aria-label="Chart timezone">UTC</span><span>OpenKline canvas · no exchange connection</span></div>
        </section>

        {sidebarOpen ? <button type="button" className={styles.sidebarBackdrop} aria-label="Close terminal panels" onClick={() => setSidebarOpen(false)} /> : null}
        {sidebarOpen ? <aside className={styles.rightSidebar} aria-label="Terminal sidebar" onPointerDown={handleSidebarPointerDown} onPointerUp={handleSidebarPointerUp} onPointerCancel={() => { sidebarSwipeStartRef.current = null; }}>
          <button type="button" className={styles.sidebarResizeHandle} aria-label="Resize watchlist sidebar" title="Drag to resize · double-click to reset" onPointerDown={(event) => beginResize("sidebar", event)} onDoubleClick={() => setSidebarWidth(316)} />
          <div className={styles.sidebarTabHeader}>
            <div className={styles.sidebarTabs} role="tablist" aria-label="Terminal panels" aria-orientation="horizontal">
              {SIDEBAR_TABS.map((tab) => <button type="button" role="tab" id={`terminal-sidebar-tab-${tab}`} aria-controls="terminal-sidebar-panel" tabIndex={sidebarTab === tab ? 0 : -1} key={tab} aria-selected={sidebarTab === tab} data-sidebar-tab={tab} onClick={() => setSidebarTab(tab)} onKeyDown={(event) => {
                const currentIndex = SIDEBAR_TABS.indexOf(tab);
                const rtl = applicationDirection(applicationLocale) === "rtl";
                const step = event.key === "ArrowRight" ? (rtl ? -1 : 1) : event.key === "ArrowLeft" ? (rtl ? 1 : -1) : 0;
                const nextIndex = event.key === "Home" ? 0 : event.key === "End" ? SIDEBAR_TABS.length - 1 : step === 0 ? -1 : (currentIndex + step + SIDEBAR_TABS.length) % SIDEBAR_TABS.length;
                if (nextIndex < 0) return;
                event.preventDefault();
                const nextTab = SIDEBAR_TABS[nextIndex];
                if (nextTab !== undefined) {
                  setSidebarTab(nextTab);
                  document.getElementById(`terminal-sidebar-tab-${nextTab}`)?.focus();
                }
              }}>{tab === "watchlist" ? text("watchlist") : tab === "details" ? text("details") : tab === "alerts" ? `${text("alerts")}${alerts.length > 0 ? ` · ${alerts.length}` : ""}` : `${text("objects")}${objectRows.length > 0 ? ` · ${objectRows.length}` : ""}`}</button>)}
            </div>
            <button type="button" className={styles.sidebarClose} aria-label="Hide sidebar" title="Hide sidebar" onClick={() => setSidebarOpen(false)}>×</button>
          </div>
          {sidebarTab === "watchlist" ? <div className={styles.sidebarContent} id="terminal-sidebar-panel" role="tabpanel" tabIndex={0} aria-labelledby={`terminal-sidebar-tab-${sidebarTab}`}>
            <div className={styles.sidebarTitle}><div><h2>{text("watchlist")}</h2><p>{stressMode ? `Benchmark catalog · ${stressCatalogSize.toLocaleString()} deterministic symbols` : "Favorites · simulated quotes"}</p></div><button type="button" className={styles.smallIconButton} aria-label="Add watchlist symbol" title="Add symbol" onClick={() => { setWatchlistAddMode(true); setMenu("symbol"); }}>＋</button></div>
            <label className={styles.searchField}><span>⌕</span><input aria-label="Search watchlist" placeholder="Search watchlist" value={watchlistQuery} onChange={(event) => setWatchlistQuery(event.target.value)} /></label>
            <div className={styles.watchlistHead}><span>Symbol</span><span>Last</span><span>24h</span></div>
            {stressMode ? <TerminalStressWatchlist records={stressCatalog} query={watchlistQuery} locale={applicationLocale} onSelect={(selected) => { setStressSelectedSymbol(selected); setNotice(`${selected} selected from benchmark watchlist`); }} /> : <div className={styles.watchlistRows}>{watchlistRows.length === 0 ? <div className={styles.emptyState}>No saved symbols match this search.</div> : watchlistRows.map(({ item, itemLast, itemPercent, positive }) => <div className={styles.watchlistRowWrap} key={item.symbol}><button type="button" className={`${styles.watchlistRow} ${item.symbol === symbol ? styles.watchlistSelected : ""}`} onClick={() => { selectSymbol(item.symbol); setNotice(`${item.symbol} selected from watchlist`); }}><span className={styles.watchSymbol}><strong><bdi dir="ltr">{item.symbol}</bdi></strong><small>{item.name}</small></span><span className={styles.watchLast}>{formatPrice(itemLast, item.symbol, applicationLocale)}</span><span className={positive ? styles.upText : styles.downText}>{positive ? "+" : ""}{formatFinancialNumber(itemPercent, applicationLocale)}%</span></button><button type="button" className={styles.watchlistRemove} aria-label={`Remove ${item.symbol} from watchlist`} title={`Remove ${item.symbol}`} onClick={(event) => { event.stopPropagation(); setWatchlist((current) => current.filter((entry) => entry !== item.symbol)); setNotice(`${item.symbol} removed from watchlist`); }}>×</button></div>)}</div>}
            {stressSelectedSymbol !== null ? <span className={styles.visuallyHidden} aria-live="polite">Benchmark symbol {stressSelectedSymbol} selected</span> : null}
            <p className={styles.disclaimer}>Prices and changes are deterministic sample data for the OpenKline example. They are not live exchange data.</p>
          </div> : null}
          {sidebarTab === "details" ? <div className={styles.sidebarContent} id="terminal-sidebar-panel" role="tabpanel" tabIndex={0} aria-labelledby={`terminal-sidebar-tab-${sidebarTab}`}><label className={styles.formLabel}>{text("locale")}<select aria-label={text("locale")} value={applicationLocale} onChange={(event) => setApplicationLocale(event.target.value as ApplicationLocale)}><option value="en-US">English</option><option value="fa-IR">فارسی</option></select></label><div className={styles.sidebarTitle}><div><h2><bdi dir="ltr">{symbol}</bdi></h2><p>{info.name}</p></div><span className={styles.marketOpen}>DEMO</span></div><div className={styles.detailPrice}><strong>{formatPrice(displayLast, symbol, applicationLocale)}</strong><span className={displayChange >= 0 ? styles.upText : styles.downText}>{displayChange >= 0 ? "+" : ""}{formatFinancialNumber(displayChange, applicationLocale)} · {formatFinancialNumber(displayPercent, applicationLocale)}%</span></div><dl className={styles.detailGrid}><dt>Exchange</dt><dd><bdi dir="ltr">{info.exchange}</bdi></dd><dt>Asset class</dt><dd>{info.category}</dd><dt>Interval</dt><dd><bdi dir="ltr">{timeframe}</bdi></dd><dt>Data source</dt><dd>Local deterministic fixture</dd><dt>Volume</dt><dd>{Math.round(latestCandle?.volume ?? 0).toLocaleString(applicationLocale)}</dd><dt>Chart engine</dt><dd>OpenKline Canvas</dd></dl><details><summary>{text("plugins")}</summary><TrustedPluginPanel chart={chartRef.current} generation={chartEpoch} /></details><div className={styles.infoCard}><strong>Terminal controls</strong><p>Use wheel zoom, pointer pan, crosshair, and the drawing tools directly on the chart.</p></div></div> : null}
          {sidebarTab === "alerts" ? <div className={styles.sidebarContent} id="terminal-sidebar-panel" role="tabpanel" tabIndex={0} aria-labelledby={`terminal-sidebar-tab-${sidebarTab}`}><div className={styles.sidebarTitle}><div><h2>Price alerts</h2><p>Local and simulated only</p></div><span className={styles.alertDot}>●</span></div><label className={styles.formLabel}>Price above<input aria-label="Alert threshold" type="number" value={alertThreshold || quote.last * 1.015} onChange={(event) => setAlertThreshold(Number(event.target.value))} /></label><button type="button" className={styles.primaryButton} onClick={createAlert}>Create local alert</button><p className={styles.disclaimer}>Alerts evaluate the deterministic sample stream. No brokerage or notification service is connected.</p><div className={styles.alertRows}>{alerts.length === 0 ? <div className={styles.emptyState}>No alerts for this workspace.</div> : alerts.map((alert) => <div key={alert.id} className={styles.alertRow}><span><strong>{alert.name}</strong><small>{alert.enabled === false ? "Paused" : "Active"} · {alert.frequency ?? "once"}</small></span><button type="button" aria-label={`Toggle ${alert.name}`} onClick={() => toggleAlert(alert.id)}>{alert.enabled === false ? "▶" : "Ⅱ"}</button><button type="button" aria-label={`Delete ${alert.name}`} onClick={() => deleteAlert(alert.id)}>×</button></div>)}</div></div> : null}
          {sidebarTab === "objects" ? <div className={styles.sidebarContent} id="terminal-sidebar-panel" role="tabpanel" tabIndex={0} aria-labelledby={`terminal-sidebar-tab-${sidebarTab}`}>
            <div className={styles.sidebarTitle}><div><h2>Chart objects</h2><p>Active chart · {objectRows.length} objects</p></div></div>
            <ObjectTreeVirtualList label="Terminal" className={styles.objectList} rows={objectRows} disabled={replayRef.current !== null} onAction={handleObjectAction} />
          </div> : null}
        </aside> : <button type="button" className={styles.sidebarReveal} aria-label="Show sidebar" onClick={() => setSidebarOpen(true)}>‹<span>Panels</span></button>}
      </div>

      <section className={`${styles.bottomDock} ${dockOpen ? styles.dockOpen : ""}`} aria-label="Terminal bottom dock">
        <div className={styles.dockBar}><div className={styles.dockTabs} role="tablist" aria-label="Terminal dock tabs">{(["script", "strategy", "replay", "paper", "analytics"] as const).map((tab) => <button type="button" key={tab} role="tab" aria-selected={dockTab === tab && dockOpen} onClick={() => { setDockTab(tab); setDockOpen(true); }}>{tab === "script" ? "KlineScript" : tab === "strategy" ? "Strategy Tester" : tab === "replay" ? "Market Replay" : tab === "paper" ? "Paper Trading" : "Analytics"}</button>)}</div><div className={styles.dockActions}><span>{replayRef.current === null ? "Ready" : `Replay ${replayStatus.state}`}</span><button type="button" className={styles.dockToggle} aria-label={dockOpen ? "Collapse bottom dock" : "Expand bottom dock"} onClick={() => setDockOpen((current) => !current)}>{dockOpen ? "⌄" : "⌃"}</button></div></div>
        {dockOpen ? <div className={styles.dockContent}>
          <button type="button" className={styles.dockResizeHandle} aria-label="Resize bottom dock" title="Drag to resize · double-click to reset" onPointerDown={(event) => beginResize("dock", event)} onDoubleClick={() => setDockHeight(300)} />
          {dockTab === "script" ? <div className={styles.dockEmbeddedPanel}><KlineScriptStudioEditor key={`${activePanelId}-${scriptRevision}`} source={script} disabled={replayRef.current !== null} activePanelId={activePanelId} appliedScripts={appliedScripts} onSourceChange={setScript} onAdd={async (source, signal) => addScript(source, signal)} onRemoveApplied={removeAppliedScript} onClose={() => setDockOpen(false)} /></div> : null}
          {dockTab === "strategy" ? <div className={styles.dockEmbeddedPanel}><StrategyTester key={`${activePanelId}-${chartEpoch}`} panelId={activePanelId} symbol={symbol} timeframe={timeframe} chart={chartReady ? chartRef.current : null} initialResult={null} onResult={(result) => { if (result !== null) setAnalytics(`Backtest complete · ${result.trades.length} trades · ${result.input.barCount} candles`); }} onNotice={setNotice} /></div> : null}
          {dockTab === "replay" ? <div className={styles.dockPanel}><div className={styles.dockPanelHeader}><div><span className={styles.panelEyebrow}>HISTORICAL SIMULATION</span><h2>Market Replay</h2><p>Replay the local {symbol} sample without exchange connectivity.</p></div><button type="button" className={styles.secondaryButton} onClick={() => { if (replayRef.current === null) toggleReplay(); else exitReplay(); }}>{replayRef.current === null ? "Start replay" : "Exit replay"}</button></div><div className={styles.replayTrack}><span>Start</span><input aria-label="Replay progress" type="range" min="0" max={Math.max(0, replayStatus.totalBars - 1)} value={replayStatus.currentIndex ?? replayStartIndex} disabled={replayRef.current === null} onChange={(event) => runReplayCommand((replay) => replay.seekToBar(Number(event.target.value)))} /><span>Latest</span></div><div className={styles.orderButtons}><button type="button" className={styles.secondaryButton} disabled={replayRef.current === null} onClick={() => runReplayCommand((replay) => replay.stepBackward())}>Step back</button><button type="button" className={styles.secondaryButton} disabled={replayRef.current === null} onClick={() => runReplayCommand((replay) => replay.stepForward())}>Step forward</button><button type="button" className={styles.secondaryButton} disabled={replayRef.current === null} onClick={() => runReplayCommand((replay) => replay.getStatus().state === "playing" ? replay.pause() : replay.play())}>{replayStatus.state === "playing" ? "Pause" : "Play"}</button><label className={styles.compactSelect}><span>Speed</span><select aria-label="Replay speed" value={replayStatus.speed} disabled={replayRef.current === null} onChange={(event) => runReplayCommand((replay) => replay.setSpeed(Number(event.target.value)))}><option value="0.25">0.25×</option><option value="0.5">0.5×</option><option value="1">1×</option><option value="2">2×</option><option value="5">5×</option><option value="10">10×</option></select></label></div><p className={styles.dockFootnote} role="status" aria-live="polite">State: {replayStatus.state} · {replayStatus.currentIndex === null ? "not started" : `${replayStatus.currentIndex + 1}/${replayStatus.totalBars} bars`}{replayStatus.currentTimestamp === null ? "" : <> · source <time data-terminal-replay-time dateTime={new Date(replayStatus.currentTimestamp).toISOString()}>{new Date(replayStatus.currentTimestamp).toISOString()}</time></>} · replay never represents executable orders.</p></div> : null}
          {dockTab === "paper" ? <div className={styles.dockEmbeddedPanel}><PaperTradingPanel key={`${activePanelId}-${chartEpoch}`} panelId={activePanelId} symbol={symbol} timeframe={timeframe} chart={chartReady ? chartRef.current : null} onNotice={setNotice} /></div> : null}
          {dockTab === "analytics" ? <div className={styles.dockPanel}><div className={styles.dockPanelHeader}><div><span className={styles.panelEyebrow}>OPENKLINE ENGINE</span><h2>Market analytics</h2><p>{analytics}</p></div><button type="button" className={styles.secondaryButton} onClick={() => setAnalytics(`Analyzed ${candles.length} OHLCV bars · ${enabledIndicators.length} indicators · volume ${volumeVisible ? "visible" : "hidden"}`)}>Refresh metrics</button></div><div className={styles.metricStrip}><div><small>Bars</small><strong>{candles.length}</strong></div><div><small>Indicators</small><strong>{enabledIndicators.length}</strong></div><div><small>Volume pane</small><strong>{volumeVisible ? "On" : "Off"}</strong></div><div><small>Data mode</small><strong>Demo</strong></div></div></div> : null}
        </div> : null}
      </section>
    </main>
  );
}
