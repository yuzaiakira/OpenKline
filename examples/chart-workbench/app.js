import { builtInIndicatorDefinitions, createChart } from "../../dist/src/index.js";
import { withExperimentalRenderMode } from "../../dist/src/internal/experimental-series-style.js";
import { readChartIndicatorOutputs } from "../../dist/src/internal/chart-indicator-output-access.js";
import { FinancialTransformationEngine } from "../../dist/src/experimental/financial-transformations.js";
import { SyntheticFinancialChart } from "../../dist/src/experimental/synthetic-financial-chart.js";
import { createTimeAlignedFinancialResult, equivolumeWidths } from "../../dist/src/experimental/financial-display-domain.js";
import { getChartStyleDefinition, mountChartStyleSelector, validateChartStyleSettings } from "../../dist/src/experimental/chart-styles.js";
import { chartThemeForMode, designSystemTokenCss, installDesignTheme } from "../../dist/src/design-system/tokens.js";
import { designSystemComponentCss } from "../../dist/src/design-system/components.js";
import { VirtualList } from "../../dist/src/design-system/virtual-list.js";
import {
  CHART_TYPES,
  SYMBOLS,
  TIMEFRAMES,
  WATCHLIST_QUOTES,
  buildCandles,
  findSymbol,
  formatPrice,
  formatTime,
  latestCandle,
  linePoints,
  nextStreamingCandle,
  previousCandle,
  timeframeInfo,
  volumePoints,
} from "./data.js";
import { CATEGORY_ICON_IDS, DRAWING_ICON_CATALOG, ICON_NAMES, buildDrawingToolCatalog, drawingToolGroupLabel, filterDrawingToolCatalog, listDrawingToolGroups, icon, iconForInstrument, iconForTool, iconRegistryCss } from "./icons.js";

const STORAGE_KEY = "openkline-chart-workbench-v1";
const SIDEBAR_MIN_WIDTH = 286;
const SIDEBAR_MAX_WIDTH = 480;
const SERIES = {
  price: "workbench-price",
  ohlc: "workbench-ohlc",
  hollow: "workbench-hollow",
  heikin: "workbench-heikin",
  line: "workbench-line",
  area: "workbench-area",
  baseline: "workbench-baseline",
  volume: "workbench-volume",
};

const INDICATOR_COLORS = ["#d2a84e", "#70b3ca", "#a889c8", "#c98562", "#4e9a89", "#68c8a9", "#f59e0b", "#38bdf8", "#22c55e", "#fb7185", "#a3e635", "#c084fc"];
const INDICATORS = builtInIndicatorDefinitions.map((definition, index) => {
  const metadata = definition.metadata;
  const parameters = Object.fromEntries(metadata.parameters.map((parameter) => {
    const defaults = { period: ["SMA", "EMA", "BOLLINGER_BANDS", "DONCHIAN_CHANNELS", "KELTNER_CHANNELS"].includes(metadata.id) ? 20 : 14, fastPeriod: 12, slowPeriod: 26, signalPeriod: 9, kPeriod: 14, dPeriod: 3, rsiPeriod: 14, stochPeriod: 14, kSmoothing: 3, standardDeviations: 2, multiplier: metadata.id === "SUPERTREND" ? 3 : 2, constant: 0.015, session: "utc-day", priceSource: "typical" };
    return [parameter.name, parameter.defaultValue ?? defaults[parameter.name] ?? parameter.values?.[0] ?? parameter.min ?? 0];
  }));
  return { id: metadata.id, name: metadata.name, description: metadata.description, category: metadata.category ?? "custom", pane: metadata.overlay === true ? "main" : "new", parameters, parameterDefinitions: metadata.parameters, outputs: metadata.outputs, color: INDICATOR_COLORS[index % INDICATOR_COLORS.length] };
});

const DEFAULT_STATE = {
  version: 1,
  symbol: "AAPL",
  timeframe: "1D",
  chartType: "candles",
  comparisonSymbol: null,
  theme: "dark",
  uiDirection: "ltr",
  chartDirection: "ltr",
  sidebarPanel: "watchlist",
  sidebarOpen: true,
  sidebarWidth: 348,
  bottomPanelOpen: false,
  scaleMode: "linear",
  scaleInvert: false,
  scalePriceChartOnly: false,
  volumeVisible: true,
  timezone: "UTC",
  watchlist: ["SPX", "NDQ", "DJI", "VIX", "DXY", "AAPL", "TSLA", "NFLX"],
  favoriteIndicators: ["SMA", "EMA", "RSI"],
  indicators: [],
  favoriteTools: ["trend-line", "horizontal-line", "vertical-line"],
  gridOpacity: 100,
  upColor: "#089981",
  downColor: "#f23645",
  lineColor: "#2962ff",
  lineWidth: 2,
  precision: 2,
  experimentalFinancialSettings: {
    version: 2,
    renko: { brickSize: 1, sizeMode: "atr", atrPeriod: 14, reversalBricks: 2, showDeveloping: true },
    kagi: { reversal: 1.5, reversalMode: "absolute" },
    lineBreak: { lineCount: 3, showDeveloping: true },
    pointAndFigure: { boxSize: 0.5, reversalBoxes: 3 },
    rangeBars: { range: 1.25, showDeveloping: true },
  },
};

const state = { ...DEFAULT_STATE };
const runtime = {
  chart: null,
  candles: [],
  series: {},
  indicatorApis: new Map(),
  indicatorWorkspace: null,
  activeTool: null,
  crosshair: null,
  query: "",
  watchlistSearchOpen: false,
  objectQuery: "",
  objectList: null,
  objectListContainer: null,
  objectScrollTop: 0,
  collapsedObjectGroups: new Set(),
  drawingSettingsId: null,
  drawingSettingsTab: "inputs",
  chartSettingsTab: "symbol",
  indicatorCategory: "All",
  indicatorSelectedId: "SMA",
  indicatorDraft: {},
  indicatorDraftPanes: {},
  indicatorDraftColors: {},
  openMenu: null,
  streamTimer: null,
  saveTimer: null,
  comparisonCandles: [],
  comparisonReference: null,
  eraseMode: false,
  symbolDialogMode: "symbol",
  contextMenuMode: "chart",
  drawingCatalog: [],
  drawingUiCatalog: [],
  drawingPresentationCatalog: [],
  drawingMenu: null,
  drawingMenuCategory: null,
  lastDrawingTool: null,
  drawingSettingsDraft: null,
  drawingSettingsOriginal: null,
  drawingSettingsError: null,
  drawingSettingsApplying: false,
  replayPaused: false,
  replayApi: null,
  replayUnsubscribe: null,
  replayStatus: { state: "idle", currentIndex: null, currentTimestamp: null, totalBars: 0, speed: 1 },
  replaySpeed: 1,
  devDiagnostics: null,
  financialEngine: null,
  syntheticChart: null,
  financialSettingsKey: "",
  financialSourceRef: null,
  syntheticDrawingPoints: [],
  chartTypeQuery: "",
  chartStyleSelector: null,
};

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const appShell = $("#app-shell");
const chartHost = $("#chart-host");

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function normalizeFinancialSettings(value) {
  if (typeof value !== "object" || value === null) return clone(DEFAULT_STATE.experimentalFinancialSettings);
  const candidate = value.version === 1
    ? { ...clone(DEFAULT_STATE.experimentalFinancialSettings), ...value, version: 2, renko: { ...DEFAULT_STATE.experimentalFinancialSettings.renko, ...value.renko } }
    : value;
  const renko = candidate.renko;
  const kagi = candidate.kagi;
  const lineBreak = { ...DEFAULT_STATE.experimentalFinancialSettings.lineBreak, ...candidate.lineBreak };
  const pointAndFigure = candidate.pointAndFigure;
  const rangeBars = candidate.rangeBars;
  const valid = candidate.version === 2
    && typeof renko?.brickSize === "number" && Number.isFinite(renko.brickSize) && renko.brickSize > 0
    && (renko.sizeMode === "fixed" || renko.sizeMode === "atr") && Number.isInteger(renko.atrPeriod) && renko.atrPeriod >= 1 && renko.atrPeriod <= 500
    && [1, 2].includes(renko.reversalBricks) && typeof renko.showDeveloping === "boolean"
    && typeof kagi?.reversal === "number" && Number.isFinite(kagi.reversal) && kagi.reversal > 0 && ["absolute", "percent"].includes(kagi.reversalMode)
    && Number.isInteger(lineBreak?.lineCount) && lineBreak.lineCount >= 1 && lineBreak.lineCount <= 10_000
    && typeof lineBreak.showDeveloping === "boolean"
    && typeof pointAndFigure?.boxSize === "number" && Number.isFinite(pointAndFigure.boxSize) && pointAndFigure.boxSize > 0
    && Number.isInteger(pointAndFigure?.reversalBoxes) && pointAndFigure.reversalBoxes >= 1 && pointAndFigure.reversalBoxes <= 100_000
    && typeof rangeBars?.range === "number" && Number.isFinite(rangeBars.range) && rangeBars.range > 0 && typeof rangeBars.showDeveloping === "boolean";
  return valid ? { ...clone(candidate), lineBreak: clone(lineBreak) } : clone(DEFAULT_STATE.experimentalFinancialSettings);
}

function renderStaticIcons(root = document) {
  root.querySelectorAll("[data-icon]").forEach((element) => {
    if (!(element instanceof HTMLElement)) return;
    const name = element.dataset.icon;
    if (name !== undefined) element.innerHTML = icon(name);
  });
}

function loadState() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    if (parsed?.version !== 1 || typeof parsed.state !== "object") return null;
    const next = { ...DEFAULT_STATE, ...parsed.state };
    if (!SYMBOLS.some((item) => item.symbol === next.symbol)) next.symbol = DEFAULT_STATE.symbol;
    if (!TIMEFRAMES.some((item) => item.id === next.timeframe)) next.timeframe = DEFAULT_STATE.timeframe;
    if (!CHART_TYPES.some((item) => item.id === next.chartType)) next.chartType = DEFAULT_STATE.chartType;
    if (next.uiDirection !== "ltr" && next.uiDirection !== "rtl") next.uiDirection = DEFAULT_STATE.uiDirection;
    if (next.chartDirection !== "ltr" && next.chartDirection !== "rtl") next.chartDirection = DEFAULT_STATE.chartDirection;
    if (!["linear", "logarithmic", "percentage", "indexed"].includes(next.scaleMode)) next.scaleMode = DEFAULT_STATE.scaleMode;
    next.scaleInvert = next.scaleInvert === true;
    next.scalePriceChartOnly = next.scalePriceChartOnly === true;
    if ((next.comparisonSymbol !== null && !SYMBOLS.some((item) => item.symbol === next.comparisonSymbol)) || next.comparisonSymbol === next.symbol) next.comparisonSymbol = null;
    if (!Array.isArray(next.watchlist) || next.watchlist.length === 0) next.watchlist = [...DEFAULT_STATE.watchlist];
    next.watchlist = next.watchlist.filter((symbol) => SYMBOLS.some((item) => item.symbol === symbol));
    if (!Array.isArray(next.favoriteTools)) next.favoriteTools = [...DEFAULT_STATE.favoriteTools];
    delete next.chartTypeFavorites;
    delete next.recentChartTypes;
    next.experimentalFinancialSettings = normalizeFinancialSettings(next.experimentalFinancialSettings);
    const storedSidebarWidth = Number(next.sidebarWidth);
    next.sidebarWidth = Number.isFinite(storedSidebarWidth)
      ? Math.round(Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, storedSidebarWidth)))
      : DEFAULT_STATE.sidebarWidth;
    return { state: next, chart: parsed.chart ?? null };
  } catch {
    localStorage.removeItem(STORAGE_KEY);
    return null;
  }
}

function saveState(showToast = true) {
  if (runtime.chart === null) return;
  try {
    const envelope = { version: 1, state: clone(state), chart: runtime.chart.serializeWorkspace({ symbol: state.symbol, timeframe: state.timeframe, source: "chart-workbench-demo" }) };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(envelope));
    if (showToast) toast("Workspace saved locally");
    setStatus("Workspace saved");
  } catch (error) {
    toast(`Workspace could not be saved: ${error instanceof Error ? error.message : String(error)}`, "error");
  }
}

function scheduleSave() {
  window.clearTimeout(runtime.saveTimer);
  runtime.saveTimer = window.setTimeout(() => saveState(false), 500);
}

function toast(message, type = "info") {
  const region = $("#toast-region");
  const element = document.createElement("div");
  element.className = `toast ${type}`;
  element.textContent = message;
  region.append(element);
  window.setTimeout(() => element.remove(), 3_500);
}

function setStatus(message) {
  $("#status-message").textContent = message;
}

function snapModeLabel(mode) {
  return mode === "weak" ? "Weak magnet" : mode === "strong" || mode === "visible-ohlc" ? "Strong magnet" : mode === "indicator" ? "Indicator magnet" : "Magnet off";
}

function syncDrawingWorkspaceControls() {
  const workspace = runtime.chart?.getDrawingWorkspaceState?.();
  if (workspace === undefined) return;
  const keep = $("#keep-drawing-button");
  const magnet = $("#magnet-button");
  if (keep instanceof HTMLElement) {
    keep.classList.toggle("active", workspace.keepDrawing);
    keep.setAttribute("aria-pressed", String(workspace.keepDrawing));
    keep.title = workspace.keepDrawing ? "Keep drawing active (on)" : "Keep drawing active (off)";
  }
  if (magnet instanceof HTMLElement) {
    const active = workspace.snapMode !== "none";
    magnet.classList.toggle("active", active);
    magnet.dataset.snapMode = workspace.snapMode;
    magnet.setAttribute("aria-pressed", String(active));
    magnet.title = `${snapModeLabel(workspace.snapMode)} · click to cycle`;
    magnet.setAttribute("aria-label", magnet.title);
  }
}

function renderDevDiagnostics() {
  const body = $("#dev-diagnostic-body");
  if (!(body instanceof HTMLElement)) return;
  const catalog = Array.isArray(runtime.drawingCatalog) ? runtime.drawingCatalog : [];
  const uiCatalog = Array.isArray(runtime.drawingUiCatalog) ? runtime.drawingUiCatalog : [];
  const canonical = new Set(catalog.map((tool) => tool.canonicalType ?? tool.type));
  const aliases = catalog.filter((tool) => tool.aliasOf !== undefined).length;
  const categories = new Set(catalog.map((tool) => tool.category ?? "unknown"));
  const uiTypes = new Set(uiCatalog.map((tool) => tool.canonicalType ?? tool.type));
  const missingUiTools = [...canonical].filter((type) => !uiTypes.has(type));
  const missingCoreCapabilities = catalog
    .filter((tool) => typeof tool.validate !== "function" || typeof tool.getGeometry !== "function" || typeof tool.hitTest !== "function")
    .map((tool) => tool.type);
  const server = runtime.devDiagnostics;
  const workspace = runtime.chart?.getDrawingWorkspaceState?.();
  const rows = [
    ["Server SHA", server?.gitSha ?? "loading…", "data-dev-git-sha"],
    ["Core build", server?.coreBuildIdentifier ?? "loading…", "data-dev-core-build"],
    ["Registered tools", String(catalog.length), "data-dev-registered-count"],
    ["Canonical tools", `${canonical.size} (${aliases} aliases)`, "data-dev-canonical-count"],
    ["UI-exposed tools", String(uiCatalog.length), "data-dev-ui-count"],
    ["UI categories", String(categories.size), "data-dev-category-count"],
    ["Missing UI tools", missingUiTools.length === 0 ? "none" : missingUiTools.join(", "), "data-dev-missing-ui"],
    ["Core capability gaps", missingCoreCapabilities.length === 0 ? "none" : missingCoreCapabilities.join(", "), "data-dev-missing-core"],
    ["Active tool", runtime.chart?.getActiveDrawingTool?.() ?? runtime.activeTool ?? "none", "data-dev-active-tool"],
    ["Cursor mode", runtime.chart?.getDrawingCursorMode?.() ?? "unknown", "data-dev-cursor-mode"],
    ["Magnet", workspace === undefined ? "unknown" : snapModeLabel(workspace.snapMode), "data-dev-snap-mode"],
  ];
  body.innerHTML = rows.map(([label, value, attribute]) => `<div class="dev-diagnostic-row"><span>${escapeHtml(label)}</span><code ${attribute}="">${escapeHtml(value)}</code></div>`).join("");
  if (runtime.devDiagnostics?.error !== undefined) {
    body.insertAdjacentHTML("beforeend", `<div class="dev-diagnostic-error">${escapeHtml(runtime.devDiagnostics.error)}</div>`);
  }
}

async function loadDevDiagnostics() {
  try {
    const response = await fetch(`/__openkline/diagnostics?ts=${Date.now()}`, { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    runtime.devDiagnostics = await response.json();
  } catch (error) {
    runtime.devDiagnostics = { error: `Server diagnostics unavailable: ${error instanceof Error ? error.message : String(error)}` };
  }
  renderDevDiagnostics();
}

function currentSymbol() {
  return findSymbol(state.symbol);
}

function clampSidebarWidth(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return DEFAULT_STATE.sidebarWidth;
  return Math.round(Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, numeric)));
}

function applySidebarWidth() {
  state.sidebarWidth = clampSidebarWidth(state.sidebarWidth);
  appShell.style.setProperty("--right-dock-width", `${state.sidebarWidth}px`);
  const handle = $("#sidebar-resizer");
  if (handle instanceof HTMLElement) handle.setAttribute("aria-valuenow", String(state.sidebarWidth));
}

function nudgeSidebarWidth(delta) {
  state.sidebarWidth = clampSidebarWidth(state.sidebarWidth + delta);
  applySidebarWidth();
  scheduleSave();
}

function bindSidebarResizer() {
  const handle = $("#sidebar-resizer");
  if (!(handle instanceof HTMLElement)) return;
  let resizeState = null;

  const finishResize = () => {
    if (resizeState === null) return;
    window.removeEventListener("pointermove", resizeState.move);
    window.removeEventListener("pointerup", resizeState.end);
    window.removeEventListener("pointercancel", resizeState.end);
    document.documentElement.classList.remove("is-resizing-sidebar");
    document.body.classList.remove("is-resizing-sidebar");
    resizeState = null;
    scheduleSave();
  };

  handle.addEventListener("pointerdown", (event) => {
    if (window.matchMedia("(max-width: 820px)").matches || !state.sidebarOpen) return;
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = state.sidebarWidth;
    const move = (moveEvent) => {
      state.sidebarWidth = clampSidebarWidth(startWidth + (startX - moveEvent.clientX));
      applySidebarWidth();
    };
    const end = () => finishResize();
    resizeState = { move, end };
    document.documentElement.classList.add("is-resizing-sidebar");
    document.body.classList.add("is-resizing-sidebar");
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    handle.setPointerCapture?.(event.pointerId);
  });
  handle.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      nudgeSidebarWidth(16);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      nudgeSidebarWidth(-16);
    } else if (event.key === "Home") {
      event.preventDefault();
      state.sidebarWidth = SIDEBAR_MIN_WIDTH;
      applySidebarWidth();
      scheduleSave();
    } else if (event.key === "End") {
      event.preventDefault();
      state.sidebarWidth = SIDEBAR_MAX_WIDTH;
      applySidebarWidth();
      scheduleSave();
    } else if (event.key === "Enter") {
      event.preventDefault();
      state.sidebarWidth = DEFAULT_STATE.sidebarWidth;
      applySidebarWidth();
      scheduleSave();
    }
  });
  handle.addEventListener("dblclick", () => {
    state.sidebarWidth = DEFAULT_STATE.sidebarWidth;
    applySidebarWidth();
    scheduleSave();
  });
}

function activeChartType() {
  return CHART_TYPES.find((item) => item.id === state.chartType) ?? CHART_TYPES[0];
}

function registryStyleId(style = state.chartType) {
  if (style === "candles") return "candlestick";
  if (style === "hollow") return "hollow-candlestick";
  if (style === "heikin") return "heikin-ashi";
  return style;
}

function appStyleId(style) {
  if (style === "candlestick") return "candles";
  if (style === "hollow-candlestick") return "hollow";
  if (style === "heikin-ashi") return "heikin";
  return style;
}

function initializeChartStyleSelector() {
  const host = $("#chart-style-selector-host");
  if (!(host instanceof HTMLElement)) return;
  runtime.chartStyleSelector?.destroy();
  runtime.chartStyleSelector = mountChartStyleSelector(host, {
    value: registryStyleId(), settings: styleSettingsFor(registryStyleId()), direction: state.uiDirection, theme: state.theme,
    onSelect: (style) => {
      const id = appStyleId(style);
      if (!CHART_TYPES.some((item) => item.id === id)) return;
      state.chartType = id;
      applyChartType();
      toast(`${activeChartType().label} view enabled`);
    },
    onSettingsChange: (style, settings) => {
      const colors = { upColor: settings.upColor, downColor: settings.downColor, color: settings.color };
      if (typeof colors.upColor === "string") state.upColor = colors.upColor;
      if (typeof colors.downColor === "string") state.downColor = colors.downColor;
      if (typeof colors.color === "string") state.lineColor = colors.color;
      if (typeof settings.lineWidth === "number") state.lineWidth = settings.lineWidth;
      if (style === "renko") state.experimentalFinancialSettings.renko = { ...state.experimentalFinancialSettings.renko, brickSize: settings.brickSize, sizeMode: settings.sizeMode, atrPeriod: settings.atrPeriod, reversalBricks: settings.reversalBricks, showDeveloping: settings.showDeveloping };
      else if (style === "kagi") state.experimentalFinancialSettings.kagi = { ...state.experimentalFinancialSettings.kagi, reversal: settings.reversal, reversalMode: settings.reversalMode };
      else if (style === "line-break") state.experimentalFinancialSettings.lineBreak = { ...state.experimentalFinancialSettings.lineBreak, lineCount: settings.lineCount, showDeveloping: settings.showDeveloping };
      else if (style === "point-and-figure") state.experimentalFinancialSettings.pointAndFigure = { ...state.experimentalFinancialSettings.pointAndFigure, boxSize: settings.boxSize, reversalBoxes: settings.reversalBoxes };
      else if (style === "range-bars") state.experimentalFinancialSettings.rangeBars = { ...state.experimentalFinancialSettings.rangeBars, range: settings.range, showDeveloping: settings.showDeveloping };
      applyChartType();
    },
  });
  runtime.chartStyleSelector.setValue(registryStyleId(), styleSettingsFor(registryStyleId()));
}

function fixtureCandleCount(timeframe = state.timeframe) {
  if (timeframeInfo(timeframe).minutes < 1_440) return 360;
  // Keep the default desktop sample readable at common viewport sizes.
  return state.symbol === "AAPL" && timeframe === "1D" ? 160 : 180;
}

function themeToken(name, fallback) {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

function colorWithAlpha(value, alpha = "99") {
  const match = value.match(/^#([0-9a-f]{6})$/i);
  return match === null ? value : `#${match[1]}${alpha}`;
}

function chartCandleColors() {
  const up = state.upColor === "#089981" ? themeToken("--ok-color-positive", state.upColor) : state.upColor;
  const down = state.downColor === "#f23645" ? themeToken("--ok-color-negative", state.downColor) : state.downColor;
  return { up, down };
}

function buildChartTheme() {
  const base = chartThemeForMode(state.theme);
  // The settings control is a 0–100 percentage and remains user-tunable.
  const gridOpacity = Math.max(0, Math.min(1, state.gridOpacity / 100));
  const colors = chartCandleColors();
  return {
    ...base,
    background: themeToken("--ok-chart-background", base.background),
    text: themeToken("--ok-chart-text", base.text),
    grid: colorWithAlpha(themeToken("--ok-chart-grid", base.grid), Math.round(gridOpacity * 255).toString(16).padStart(2, "0")),
    border: themeToken("--ok-chart-border", base.border),
    upCandle: colors.up,
    downCandle: colors.down,
    crosshair: themeToken("--ok-chart-crosshair", base.crosshair),
    volumeUp: colorWithAlpha(colors.up),
    volumeDown: colorWithAlpha(colors.down),
  };
}

function setTheme(theme) {
  state.theme = theme;
  installDesignTheme(document.documentElement, theme);
  const themeButton = $("#theme-button");
  if (themeButton instanceof HTMLElement) themeButton.innerHTML = icon(theme === "dark" ? "moon" : "sun");
  if (runtime.chart !== null) {
    runtime.chart.setOptions({ theme: buildChartTheme() });
    applyChartType();
  }
  scheduleSave();
}

function makeSeries(chart) {
  const colors = chartCandleColors();
  // Keep the volume pane compact so the primary price pane owns
  // most of the viewport. This is an example-level layout preference; the
  // Core library retains its reusable default for other consumers.
  chart.addPane({ id: "volume", height: 65, minHeight: 55 });
  return {
    price: chart.addCandlestickSeries({ id: SERIES.price, title: "Candles", style: { upColor: colors.up, downColor: colors.down } }),
    ohlc: chart.addOhlcSeries({ id: SERIES.ohlc, title: "Bars", style: { upColor: colors.up, downColor: colors.down, visible: false } }),
    hollow: chart.addHollowCandlestickSeries({ id: SERIES.hollow, title: "Hollow candles", style: { upColor: colors.up, downColor: colors.down, hollowUpColor: colors.up, visible: false } }),
    heikin: chart.addHeikinAshiSeries({ id: SERIES.heikin, title: "Heikin Ashi", style: { upColor: colors.up, downColor: colors.down, visible: false } }),
    line: chart.addLineSeries({ id: SERIES.line, title: "Close", style: { color: "#4c9ffe", lineWidth: 2, visible: false } }),
    area: chart.addAreaSeries({ id: SERIES.area, title: "Close area", style: { color: "#7cb8ff", fillColor: "#4c9ffe", fillOpacity: 0.16, visible: false } }),
    baseline: chart.addBaselineSeries({ id: SERIES.baseline, title: "Baseline", style: { aboveColor: colors.up, belowColor: colors.down, visible: false } }),
    comparison: chart.addLineSeries({ id: "workbench-comparison", title: "Comparison", style: { color: "#d2a84e", lineWidth: 2, visible: false } }),
    volume: chart.addVolumeSeries({ id: SERIES.volume, title: "Volume", pane: "volume", style: { axisLabelFormat: "compact", visible: state.volumeVisible } }),
  };
}

function updateComparisonDisplay() {
  const chip = $("#chart-comparison");
  const symbol = $("#chart-comparison-symbol");
  if (state.comparisonSymbol === null) {
    chip.hidden = true;
    symbol.textContent = "";
    return;
  }
  chip.hidden = false;
  symbol.textContent = state.comparisonSymbol;
}

function syncComparisonData() {
  if (runtime.series.comparison === undefined) return;
  if (state.comparisonSymbol === null) {
    runtime.comparisonCandles = [];
    runtime.comparisonReference = null;
    runtime.series.comparison.setData([]);
    runtime.series.comparison.setScaleReferencePrice();
    runtime.series.comparison.setStyle({ visible: false });
    updateComparisonDisplay();
    return;
  }
  runtime.comparisonCandles = buildCandles(state.comparisonSymbol, state.timeframe, fixtureCandleCount());
  runtime.comparisonReference = runtime.comparisonCandles[0]?.close ?? null;
  runtime.series.comparison.setScaleReferencePrice(runtime.comparisonReference ?? undefined);
  runtime.series.comparison.setData(comparisonLinePoints(runtime.comparisonCandles));
  runtime.series.comparison.setStyle({ color: "#f6c453", lineWidth: 2, visible: true });
  updateComparisonDisplay();
}

function comparisonLinePoints(candles) {
  return linePoints(candles);
}

function applySeriesData(resetView = true) {
  const { series } = runtime;
  const candles = runtime.candles;
  if (series.price === undefined) return;
  series.price.setData(candles);
  series.ohlc.setData(candles);
  series.hollow.setData(candles);
  series.heikin.setData(candles);
  const points = linePoints(candles);
  series.line.setData(points);
  series.area.setData(points);
  series.baseline.setData(points);
  series.volume.setData(volumePoints(candles));
  syncComparisonData();
  series.baseline.setStyle({ baseline: candles[0]?.close ?? 0 });
  if (resetView) {
    runtime.chart.fitContent();
    runtime.chart.resetPriceScale();
  }
  applyScaleToChart();
  applyChartType();
  updateSummary();
}

function priceScaleLabel(mode) {
  return mode === "percentage" ? "Percent" : mode === "indexed" ? "Indexed 100" : mode === "logarithmic" ? "Log" : "Regular";
}

function applyScaleToChart() {
  if (runtime.chart === null) return;
  const referencePrice = runtime.candles[0]?.close;
  runtime.chart.setPriceScaleOptions({
    mode: state.scaleMode,
    autoScale: true,
    invert: state.scaleInvert,
    scalePriceChartOnly: state.scalePriceChartOnly,
    ...(state.scaleMode === "percentage" || state.scaleMode === "indexed") && Number.isFinite(referencePrice) ? { referencePrice } : {},
  });
  if (state.comparisonSymbol !== null && runtime.comparisonCandles.length > 0) runtime.series.comparison?.setScaleReferencePrice(runtime.comparisonReference ?? undefined);
  updatePriceScaleMenu();
}

function applyChartType() {
  if (runtime.chart === null) return;
  const synthetic = ["renko", "kagi", "line-break", "point-and-figure", "range-bars", "equivolume"].includes(state.chartType);
  const visible = {
    price: state.chartType === "candles" || state.chartType === "high-low" || state.chartType === "high-low-close" || state.chartType === "price-columns" || state.chartType === "equivolume",
    ohlc: state.chartType === "ohlc",
    hollow: state.chartType === "hollow",
    heikin: state.chartType === "heikin",
    line: state.chartType === "line" || state.chartType === "step-line" || state.chartType === "line-markers",
    area: state.chartType === "area",
    baseline: state.chartType === "baseline",
  };
  const colors = chartCandleColors();
  Object.entries(visible).forEach(([key, isVisible]) => runtime.chart.setSeriesStyle(SERIES[key], {
    visible: isVisible,
    ...(key === "price" || key === "ohlc" || key === "hollow" || key === "heikin" ? { upColor: colors.up, downColor: colors.down, hollowUpColor: colors.up } : {}),
  }));
  const priceMode = state.chartType === "high-low" ? "high-low" : state.chartType === "high-low-close" || state.chartType === "price-columns" || state.chartType === "equivolume" ? state.chartType : "standard";
  runtime.chart.setSeriesStyle(SERIES.price, withExperimentalRenderMode({ visible: visible.price && !synthetic, upColor: colors.up, downColor: colors.down, hollowUpColor: colors.up }, priceMode));
  runtime.chart.setSeriesStyle(SERIES.line, withExperimentalRenderMode({ visible: visible.line && !synthetic, color: state.lineColor, lineWidth: state.lineWidth }, state.chartType === "step-line" || state.chartType === "line-markers" ? state.chartType : "standard"));
  if (synthetic) syncSyntheticChartType();
  else disposeSyntheticChartType();
  runtime.chart.setSeriesStyle(SERIES.volume, { visible: state.volumeVisible });
  runtime.chart.setSeriesStyle("workbench-comparison", { visible: state.comparisonSymbol !== null, color: "#d2a84e", lineWidth: 2 });
  const descriptor = activeChartType();
  runtime.chartStyleSelector?.setValue(registryStyleId(), styleSettingsFor(registryStyleId()));
  runtime.chartStyleSelector?.setTheme(state.theme);
  runtime.chartStyleSelector?.setDirection(state.uiDirection);
  setStatus(`${descriptor.label} chart active`);
  scheduleSave();
}

function styleSettingsFor(style) {
  const common = { upColor: state.upColor, downColor: state.downColor, color: state.lineColor, lineWidth: state.lineWidth };
  const financial = state.experimentalFinancialSettings;
  const definition = getChartStyleDefinition(style);
  if (definition === null) return {};
  const merged = { ...common };
  if (style === "renko") Object.assign(merged, { brickSize: financial.renko.brickSize, sizeMode: financial.renko.sizeMode ?? "fixed", atrPeriod: financial.renko.atrPeriod ?? 14, reversalBricks: financial.renko.reversalBricks, showDeveloping: financial.renko.showDeveloping });
  else if (style === "kagi") Object.assign(merged, { reversal: financial.kagi.reversal, reversalMode: financial.kagi.reversalMode });
  else if (style === "line-break") Object.assign(merged, { lineCount: financial.lineBreak.lineCount, showDeveloping: financial.lineBreak.showDeveloping });
  else if (style === "point-and-figure") Object.assign(merged, { boxSize: financial.pointAndFigure.boxSize, reversalBoxes: financial.pointAndFigure.reversalBoxes });
  else if (style === "range-bars") Object.assign(merged, { range: financial.rangeBars.range, showDeveloping: financial.rangeBars.showDeveloping });
  return validateChartStyleSettings(style, Object.fromEntries(definition.settings.map((item) => [item.key, merged[item.key] ?? item.defaultValue])));
}

function financialSettingsForChartType() {
  const settings = state.experimentalFinancialSettings;
  if (settings?.version !== 2) return null;
  if (state.chartType === "renko") return { kind: "renko", brickSize: settings.renko.sizeMode === "atr" ? "atr" : settings.renko.brickSize, atrPeriod: settings.renko.atrPeriod, reversalBricks: settings.renko.reversalBricks, showDeveloping: settings.renko.showDeveloping };
  if (state.chartType === "kagi") return { kind: "kagi", ...settings.kagi };
  if (state.chartType === "line-break") return { kind: "line-break", ...settings.lineBreak };
  if (state.chartType === "point-and-figure") return { kind: "point-and-figure", ...settings.pointAndFigure };
  if (state.chartType === "range-bars") return { kind: "range-bars", ...settings.rangeBars };
  return null;
}

function disposeSyntheticChartType() {
  runtime.syntheticChart?.destroy();
  runtime.syntheticChart = null;
  runtime.financialEngine?.dispose();
  runtime.financialEngine = null;
  runtime.financialSettingsKey = "";
  runtime.financialSourceRef = null;
}

function syncSyntheticChartType() {
  const settings = financialSettingsForChartType();
  const equivolume = state.chartType === "equivolume";
  if (settings === null && !equivolume) return;
  const key = equivolume ? "equivolume" : JSON.stringify(settings);
  const sourceChanged = runtime.financialSourceRef !== runtime.candles;
  let result;
  if (equivolume) {
    runtime.financialEngine?.dispose();
    runtime.financialEngine = null;
    runtime.financialSettingsKey = key;
    runtime.financialSourceRef = runtime.candles;
    result = createTimeAlignedFinancialResult(runtime.candles);
  } else if (runtime.financialEngine === null || runtime.financialSettingsKey !== key) {
    runtime.financialEngine?.dispose();
    runtime.financialEngine = new FinancialTransformationEngine(settings);
    result = runtime.financialEngine.setData(runtime.candles);
    runtime.financialSettingsKey = key;
    runtime.financialSourceRef = runtime.candles;
  } else if (sourceChanged) {
    runtime.financialEngine.setData(runtime.candles);
    runtime.financialSourceRef = runtime.candles;
  }
  if (!equivolume) result = runtime.financialEngine.getResult();
  if (runtime.syntheticChart === null) {
    runtime.syntheticChart = new SyntheticFinancialChart(chartHost, {
      rendererMode: new URLSearchParams(location.search).get("financialRenderer") === "webgl2" ? "webgl2" : "canvas2d",
      locale: state.uiDirection === "rtl" ? "fa-IR" : "en-US",
      timeZone: state.timezone,
      theme: { background: buildChartTheme().background, grid: buildChartTheme().grid, text: buildChartTheme().text, upColor: chartCandleColors().up, downColor: chartCandleColors().down, crosshair: buildChartTheme().crosshair },
      onDrawingSelect: (id) => runtime.chart?.selectDrawing(id),
      onDrawingEdit: (id, points) => {
        runtime.chart?.setDrawingPoints(id, points);
        runtime.syntheticChart?.setDrawings(syntheticDrawingSnapshots());
      },
      onDrawingAnchor: (anchor) => {
        const type = runtime.activeTool;
        if (type === null) return;
        const definition = runtime.drawingUiCatalog.find((item) => item.type === type);
        const source = runtime.candles[anchor.sourceIndex];
        if (definition === undefined || source === undefined) return;
        runtime.syntheticDrawingPoints.push({ time: source.time, price: anchor.price });
        if (runtime.syntheticDrawingPoints.length >= definition.maxPoints || definition.anchorCreation === "text") finishSyntheticDrawing();
      },
      onDrawingFinish: () => finishSyntheticDrawing(),
      onDrawingCancel: () => { runtime.syntheticDrawingPoints = []; runtime.activeTool = null; renderDevDiagnostics(); },
      onCrosshair: (mapping) => {
        const readout = $("#crosshair-readout");
        const source = mapping === null ? null : runtime.candles[mapping.sourceIndex] ?? null;
        if (source === null) { readout.hidden = true; return; }
        readout.hidden = false;
        readout.textContent = `${formatTime(source.time, state.timeframe)}  O ${formatPrice(source.open, state.symbol)}  H ${formatPrice(source.high, state.symbol)}  L ${formatPrice(source.low, state.symbol)}  C ${formatPrice(source.close, state.symbol)}  · ${mapping.value.provisional ? "Developing" : "Confirmed"} ${state.chartType}`;
      },
    });
  }
  runtime.syntheticChart.setTheme({ background: buildChartTheme().background, grid: buildChartTheme().grid, text: buildChartTheme().text, upColor: chartCandleColors().up, downColor: chartCandleColors().down, crosshair: buildChartTheme().crosshair });
  runtime.syntheticChart.setData(result, runtime.candles);
  if (equivolume) runtime.syntheticChart.setWidths(equivolumeWidths(result, runtime.candles));
  runtime.syntheticChart.adoptIndicatorReferences(syntheticIndicatorLines());
  runtime.syntheticChart.setDrawings(syntheticDrawingSnapshots());
  if (replayIsActive()) applyWorkbenchReplayStatus(runtime.replayStatus);
}

function finishSyntheticDrawing() {
  const type = runtime.activeTool;
  if (type === null || runtime.chart === null) return;
  const definition = runtime.drawingUiCatalog.find((item) => item.type === type);
  const points = runtime.syntheticDrawingPoints;
  if (definition === undefined || points.length < definition.minPoints) return;
  try {
    runtime.chart.addDrawing(type, { points, ...(definition.anchorCreation === "text" ? { text: "Note" } : {}) });
    runtime.syntheticDrawingPoints = [];
    runtime.syntheticChart?.setDrawings(syntheticDrawingSnapshots());
    if (runtime.chart.getDrawingWorkspaceState().keepDrawing !== true) runtime.activeTool = null;
    renderSidebar();
    scheduleSave();
  } catch (error) { toast(`Drawing could not be added: ${error instanceof Error ? error.message : String(error)}`, "error"); }
}

function syntheticIndicatorLines(visibleUntilTime) {
  if (runtime.chart === null) return [];
  return readChartIndicatorOutputs(runtime.chart).filter((output) => output.visible).map((output) => ({
    id: `${output.id}:${output.outputId}`,
    indicatorId: output.id,
    paneId: output.paneId,
    title: output.title,
    color: output.color ?? INDICATORS.find((item) => item.id === output.indicatorId)?.color ?? "#4d9cfa",
    kind: output.kind,
    ...(output.bandRole === undefined ? {} : { bandRole: output.bandRole }),
    overlay: output.overlay,
    ...(visibleUntilTime === undefined ? {} : { visibleUntilTime }),
    points: output.points,
  }));
}

function syntheticDrawingSnapshots() {
  return runtime.chart?.getDrawings() ?? [];
}

function syntheticReplayDrawings(timestamp) {
  if (!Number.isFinite(timestamp)) return [];
  return syntheticDrawingSnapshots().filter((drawing) => drawing.points.every((point) => point.time <= timestamp));
}

function updateSummary() {
  const replayActive = runtime.replayApi !== null && runtime.replayStatus.state !== "idle" && runtime.replayStatus.state !== "disposed";
  const replayIndex = runtime.replayStatus.currentIndex;
  const current = replayActive ? replayIndex === null ? null : runtime.candles[replayIndex] ?? null : latestCandle(runtime.candles);
  const previous = replayActive ? replayIndex === null || replayIndex <= 0 ? null : runtime.candles[replayIndex - 1] ?? null : previousCandle(runtime.candles);
  const info = currentSymbol();
  if (current === null) {
    $("#status-bars").textContent = `Replay · 0 / ${runtime.replayStatus.totalBars} bars`;
    return;
  }
  const delta = current.close - (previous?.close ?? current.open);
  const percent = (delta / (previous?.close ?? current.open)) * 100;
  $("#toolbar-symbol").textContent = info.symbol;
  $("#toolbar-exchange").textContent = info.exchange;
  $("#toolbar-timeframe").textContent = state.timeframe;
  $("#chart-symbol").textContent = info.symbol;
  $("#chart-exchange").textContent = `${info.name} · ${state.timeframe} · ${info.exchange}`;
  const instrumentMark = $("#chart-instrument-mark");
  if (instrumentMark instanceof HTMLElement) instrumentMark.innerHTML = icon(iconForInstrument(info.category), "chart-instrument-icon");
  const sessionBadge = $("#chart-session-badge");
  if (sessionBadge instanceof HTMLElement) sessionBadge.textContent = "SIMULATED";
  $("#chart-feed-badge").textContent = "LOCAL DATA";
  $("#chart-last").textContent = formatPrice(current.close, state.symbol);
  $("#chart-sell-price").textContent = formatPrice(current.close, state.symbol);
  $("#chart-buy-price").textContent = formatPrice(current.close, state.symbol);
  $("#chart-ohlc").textContent = candleOhlcReadout(current);
  updateVolumeOverlay(current);
  const change = $("#chart-change");
  change.textContent = `${delta >= 0 ? "+" : ""}${formatPrice(delta, state.symbol)} (${delta >= 0 ? "+" : ""}${percent.toFixed(2)}%)`;
  change.className = `chart-change ${delta >= 0 ? "positive" : "negative"}`;
  $("#status-bars").textContent = replayActive
    ? `Replay · ${replayIndex + 1} / ${runtime.replayStatus.totalBars} bars · ${state.timeframe}`
    : `${runtime.candles.length} bars · ${state.timeframe}`;
  $("#timezone-select").value = state.timezone;
  renderIndicatorLegend();
}

function syncReplayButton() {
  const button = $("#replay-button");
  if (!(button instanceof HTMLElement)) return;
  const active = runtime.replayApi !== null && runtime.replayStatus.state !== "idle" && runtime.replayStatus.state !== "disposed";
  const paused = active && runtime.replayStatus.state !== "playing";
  button.classList.toggle("active", paused);
  button.setAttribute("aria-pressed", String(paused));
  button.title = active ? `${paused ? "Resume" : "Pause"} source-bar replay` : "Open source-bar replay controls";
}

function setReplayPaused(paused) {
  if (runtime.replayApi === null) startReplay();
  const replay = runtime.replayApi;
  if (replay === null) return;
  try {
    if (paused) {
      if (replay.getStatus().state === "ready") replay.play();
      replay.pause();
    }
    else replay.getStatus().state === "paused" ? replay.resume() : replay.play();
  } catch (error) { toast(`Replay command failed: ${error instanceof Error ? error.message : String(error)}`, "error"); }
  syncReplayButton();
  setStatus(paused ? "Source-bar replay paused" : "Source-bar replay running");
}

function resetReplay() {
  if (runtime.replayApi === null) {
    startReplay(0);
    return;
  }
  try { runtime.replayApi.reset(); }
  catch (error) { toast(`Replay could not restart: ${error instanceof Error ? error.message : String(error)}`, "error"); }
  syncReplayButton();
  toast("Replay returned to its first source bar");
}

function replayIsActive() {
  return runtime.replayApi !== null && runtime.replayStatus.state !== "idle" && runtime.replayStatus.state !== "disposed";
}

function startReplay(startIndex = Math.floor(Math.max(0, runtime.candles.length - 1) * 0.45), speed = runtime.replaySpeed) {
  if (runtime.chart === null || runtime.candles.length === 0 || runtime.replayApi !== null) return;
  const index = Math.max(0, Math.min(runtime.candles.length - 1, Math.floor(startIndex)));
  try {
    runtime.replayPaused = true;
    const replay = runtime.chart.createReplay({ source: runtime.candles, startAt: runtime.candles[index].time, speed });
    runtime.replayApi = replay;
    runtime.replayUnsubscribe = replay.subscribe((status) => applyWorkbenchReplayStatus(status));
    replay.start();
    toast("Source-bar replay started");
  } catch (error) {
    runtime.replayApi = null;
    runtime.replayPaused = false;
    toast(`Replay could not start: ${error instanceof Error ? error.message : String(error)}`, "error");
  }
}

function exitReplay() {
  const replay = runtime.replayApi;
  if (replay === null) return;
  try { replay.exit(); }
  catch (error) { toast(`Replay exit failed: ${error instanceof Error ? error.message : String(error)}`, "error"); }
  finally {
    runtime.replayUnsubscribe?.();
    runtime.replayUnsubscribe = null;
    replay.dispose();
    runtime.replayApi = null;
    runtime.replayPaused = false;
    runtime.replayStatus = { state: "idle", currentIndex: null, currentTimestamp: null, totalBars: runtime.candles.length, speed: 1 };
    syncReplayButton();
    updateSummary();
  }
}

function applyWorkbenchReplayStatus(status) {
  runtime.replayStatus = status;
  const active = status.state !== "idle" && status.state !== "disposed";
  runtime.replayPaused = active;
  const sourceCount = status.currentIndex === null ? 0 : status.currentIndex + 1;
  if (runtime.syntheticChart !== null && active) {
    let result;
    let widths;
    if (state.chartType === "equivolume") {
      result = createTimeAlignedFinancialResult(runtime.candles, sourceCount);
      widths = equivolumeWidths(result, runtime.candles, { sourceCount });
    }
    else if (runtime.financialEngine !== null) result = runtime.financialEngine.setReplayPosition(sourceCount);
    if (result !== undefined) {
      runtime.syntheticChart.setReplayData(result, runtime.candles, sourceCount, widths);
      runtime.syntheticChart.adoptIndicatorReferences(syntheticIndicatorLines(status.currentTimestamp));
      runtime.syntheticChart.setDrawings(syntheticReplayDrawings(status.currentTimestamp));
    }
  } else if (runtime.syntheticChart !== null && runtime.financialEngine !== null && status.state === "idle") {
    const result = runtime.financialEngine.setReplayPosition(runtime.candles.length);
    runtime.syntheticChart.setData(result, runtime.candles);
    runtime.syntheticChart.adoptIndicatorReferences(syntheticIndicatorLines());
    runtime.syntheticChart.setDrawings(syntheticDrawingSnapshots());
  } else if (runtime.syntheticChart !== null && state.chartType === "equivolume" && status.state === "idle") {
    const result = createTimeAlignedFinancialResult(runtime.candles);
    runtime.syntheticChart.setData(result, runtime.candles);
    runtime.syntheticChart.setWidths(equivolumeWidths(result, runtime.candles));
    runtime.syntheticChart.adoptIndicatorReferences(syntheticIndicatorLines());
    runtime.syntheticChart.setDrawings(syntheticDrawingSnapshots());
  }
  syncReplayButton();
  updateSummary();
  renderDevDiagnostics();
}

function candleOhlcReadout(candle) {
  return `O ${formatPrice(candle.open, state.symbol)}  H ${formatPrice(candle.high, state.symbol)}  L ${formatPrice(candle.low, state.symbol)}  C ${formatPrice(candle.close, state.symbol)}`;
}

function formatCompactVolume(value) {
  const numeric = Math.max(0, Number(value) || 0);
  if (numeric >= 1_000_000_000) return `${(numeric / 1_000_000_000).toFixed(2)}B`;
  if (numeric >= 1_000_000) return `${(numeric / 1_000_000).toFixed(2)}M`;
  if (numeric >= 1_000) return `${(numeric / 1_000).toFixed(1)}K`;
  return Math.round(numeric).toLocaleString("en-US");
}

function updateVolumeOverlay(candle) {
  const overlay = $("#chart-volume");
  const value = $("#chart-volume-value");
  if (!(overlay instanceof HTMLElement) || !(value instanceof HTMLElement) || candle === undefined) return;
  value.textContent = formatCompactVolume(candle.volume);
  overlay.classList.toggle("positive", candle.close >= candle.open);
  overlay.classList.toggle("negative", candle.close < candle.open);
  overlay.hidden = !state.volumeVisible;
}

function updateCrosshair(event) {
  runtime.crosshair = event;
  renderIndicatorLegend();
  const readout = $("#crosshair-readout");
  if (event.time === null) {
    readout.textContent = "";
    readout.hidden = true;
    return;
  }
  readout.hidden = false;
  const candle = nearestCandleByTime(runtime.candles, event.time);
  if (candle === undefined) return;
  $("#chart-ohlc").textContent = candleOhlcReadout(candle);
  updateVolumeOverlay(candle);
  readout.textContent = `${formatTime(candle.time, state.timeframe)}  O ${formatPrice(candle.open, state.symbol)}  H ${formatPrice(candle.high, state.symbol)}  L ${formatPrice(candle.low, state.symbol)}  C ${formatPrice(candle.close, state.symbol)}  V ${Math.round(candle.volume ?? 0).toLocaleString()}`;
  if (state.bottomPanelOpen) renderBottomPanel();
}

function nearestCandleByTime(candles, target) {
  if (candles.length === 0 || !Number.isFinite(target)) return undefined;
  let low = 0;
  let high = candles.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    const candle = candles[middle];
    if (candle !== undefined && candle.time < target) low = middle + 1;
    else high = middle;
  }
  if (low === 0) return candles[0];
  if (low >= candles.length) return candles[candles.length - 1];
  const previous = candles[low - 1];
  const next = candles[low];
  if (previous === undefined) return next;
  if (next === undefined) return previous;
  return target - previous.time <= next.time - target ? previous : next;
}

function renderIndicatorLegend() {
  const host = $("#chart-indicator-legend");
  const chart = runtime.chart;
  if (host === null || chart === null) return;
  const indicators = runtime.indicatorWorkspace ?? chart.serializeWorkspace().indicators;
  runtime.indicatorWorkspace = indicators;
  const items = [];
  for (const indicator of indicators) {
    const definition = INDICATORS.find((item) => item.id === indicator.indicatorId);
    if (definition === undefined) continue;
    let result;
    try { result = runtime.indicatorApis.get(indicator.id)?.getResult(); }
    catch { runtime.indicatorApis.delete(indicator.id); }
    for (const output of definition.outputs) {
      if (indicator.outputStyles[output.id]?.visible === false) continue;
      const crosshairPoint = runtime.crosshair?.series.find((series) => series.id === `${indicator.id}:${output.id}`)?.value;
      const resultPoint = result?.outputs.find((entry) => entry.id === output.id)?.points.at(-1);
      const point = runtime.crosshair?.time === null || runtime.crosshair === null ? resultPoint : crosshairPoint;
      const value = point === null || point === undefined || !("value" in point) || point.value === null
        ? "—"
        : point.value.toLocaleString(undefined, { maximumFractionDigits: 4 });
      items.push({ name: `${definition.name} ${output.title}`, value, color: indicator.outputStyles[output.id]?.color ?? definition.color });
    }
  }
  const visible = items.slice(0, 8);
  host.innerHTML = `${visible.map((item) => `<span class="chart-indicator-value" title="${escapeHtml(item.name)}"><i style="--indicator-color:${escapeHtml(item.color)}"></i><strong>${escapeHtml(item.name)}</strong><span>${escapeHtml(item.value)}</span></span>`).join("")}${items.length > visible.length ? `<span class="chart-indicator-more">+${items.length - visible.length}</span>` : ""}`;
  host.hidden = visible.length === 0;
}

function initializeChart(savedChart) {
  const chart = createChart(chartHost, {
    theme: buildChartTheme(),
    autoSize: true,
    timeZone: state.timezone,
    pricePrecision: state.precision,
    direction: state.chartDirection,
    priceScale: { axisPosition: "right", axisTickCount: 8 },
    interaction: { wheelZoom: true, pointerPan: true, crosshair: true, keyboardShortcuts: true },
  });
  runtime.chart = chart;
  runtime.indicatorWorkspace = null;
  globalThis.__openklineDemo = {
    get chart() { return runtime.chart; },
    get chartStyleSelector() { return runtime.chartStyleSelector; },
    get syntheticChart() { return runtime.syntheticChart; },
    get financialEngine() { return runtime.financialEngine; },
    get financialSettingsKey() { return runtime.financialSettingsKey; },
    get replayStatus() { return runtime.replayStatus; },
    get replayApi() { return runtime.replayApi; },
    get candles() { return runtime.candles.map((candle) => ({ ...candle })); },
    get state() { return clone(state); },
  };
  // Keep the demo's real engine instance inspectable for browser integration
  // checks and for consumers experimenting with the public viewport APIs.
  globalThis.__openklineChartWorkbenchChart = chart;
  runtime.series = makeSeries(chart);
  runtime.candles = buildCandles(state.symbol, state.timeframe, fixtureCandleCount());
  applySeriesData(false);
  chart.fitContent();
  applyScaleToChart();
  $("#scale-button").textContent = priceScaleLabel(state.scaleMode);

  const subscriptions = [
    chart.subscribe("crosshairMove", updateCrosshair),
    chart.subscribe("viewportChange", () => {
      $("#auto-scale-button").classList.toggle("active", chart.getPriceScaleState().autoScale);
      if (state.bottomPanelOpen) renderBottomPanel();
    }),
      chart.subscribe("drawingSelection", (event) => {
      if (runtime.eraseMode && event.id !== null) {
        const drawing = chart.getDrawings().find((item) => item.id === event.id);
        if (drawing?.style.locked === true) toast("Locked drawing cannot be erased", "error");
        else if (drawing !== undefined) {
          chart.removeDrawing(drawing.id);
          toast("Drawing erased");
        }
      }
      renderSidebar();
      renderDrawingToolbar();
      runtime.syntheticChart?.setDrawings(syntheticDrawingSnapshots());
      scheduleSave();
    }),
    chart.subscribe("drawingToolCatalogChange", () => renderDrawingGroups()),
    chart.subscribe("toolActivation", (event) => {
      runtime.activeTool = event.active ? event.type : null;
      if (event.active) runtime.lastDrawingTool = event.type;
      $$("[data-tool],[data-favorite-start-tool]").forEach((button) => button.classList.toggle("active", (button.dataset.tool ?? button.dataset.favoriteStartTool) === event.type));
      if (event.active && window.innerWidth > 820) toast(`${event.type.replaceAll("-", " ")} selected · click the chart to place anchors`);
      renderDevDiagnostics();
    }),
      chart.subscribe("indicatorChange", () => { syncIndicatorState(); renderSidebar(); renderIndicatorLegend(); runtime.syntheticChart?.adoptIndicatorReferences(syntheticIndicatorLines()); scheduleSave(); }),
    chart.subscribe("dataUpdated", updateSummary),
    chart.subscribe("themeChange", () => updateSummary()),
    chart.subscribe("priceScaleChange", () => { updatePriceScaleMenu(); $("#scale-button").textContent = priceScaleLabel(state.scaleMode); }),
    chart.subscribe("alertTriggered", (event) => toast(`${event.alertName} triggered at ${formatPrice(Number(event.observedValue ?? 0), state.symbol)}`, "alert")),
  ];
  runtime.unsubscribe = subscriptions;

  if (savedChart !== null) {
    try {
      runtime.indicatorApis.clear();
      chart.restoreWorkspace(savedChart);
      syncIndicatorState();
      syncComparisonData();
      toast("Saved chart state restored");
    } catch {
      toast("Saved chart state was outdated; deterministic data was loaded instead", "error");
      applySeriesData();
    }
  }
  syncComparisonData();
  applyChartType();
  updateSummary();
  syncDrawingWorkspaceControls();
  renderDrawingGroups();
  renderDrawingToolbar();
  renderSidebar();
  renderDevDiagnostics();
  loadDevDiagnostics();
  startStreaming();
}

function syncIndicatorState() {
  if (runtime.chart === null) return;
  const document = runtime.chart.serializeWorkspace();
  runtime.indicatorWorkspace = document.indicators;
  state.indicators = document.indicators.map((item) => ({ instanceId: item.id, indicatorId: item.indicatorId, parameters: item.parameters }));
  scheduleSave();
}

function startStreaming() {
  window.clearInterval(runtime.streamTimer);
  runtime.streamTimer = window.setInterval(() => {
    if (runtime.chart === null || runtime.candles.length === 0 || runtime.replayPaused) return;
    const candidate = nextStreamingCandle(runtime.candles, state.symbol, state.timeframe);
    const latest = runtime.candles.at(-1);
    if (candidate === null || latest === undefined) return;
    const next = { ...candidate, time: latest.time, open: latest.open, high: Math.max(latest.high, candidate.close), low: Math.min(latest.low, candidate.close) };
    runtime.candles[runtime.candles.length - 1] = next;
    runtime.series.price.update(next);
    runtime.series.ohlc.update(next);
    runtime.series.hollow.update(next);
    runtime.series.heikin.update(next);
    runtime.series.line.update({ time: next.time, value: next.close });
    runtime.series.area.update({ time: next.time, value: next.close });
    runtime.series.baseline.update({ time: next.time, value: next.close });
    const colors = chartCandleColors();
    runtime.series.volume.update({ time: next.time, value: next.volume ?? 0, color: next.close >= next.open ? colorWithAlpha(colors.up) : colorWithAlpha(colors.down) });
    if (runtime.syntheticChart !== null) {
      runtime.financialSourceRef = runtime.candles;
      if (state.chartType === "equivolume") {
        const result = createTimeAlignedFinancialResult(runtime.candles);
        runtime.syntheticChart.setData(result, runtime.candles);
        runtime.syntheticChart.setWidths(equivolumeWidths(result, runtime.candles));
      } else if (runtime.financialEngine !== null) {
        const delta = runtime.financialEngine.replaceLatestIncremental(next);
        runtime.syntheticChart.applyDelta(delta, { kind: "replace-latest", candle: next });
      }
      runtime.syntheticChart.adoptIndicatorReferences(syntheticIndicatorLines());
    }
    if (state.comparisonSymbol !== null && runtime.comparisonCandles.length > 0) {
      const comparisonNext = nextStreamingCandle(runtime.comparisonCandles, state.comparisonSymbol, state.timeframe);
      if (comparisonNext !== null) {
        runtime.comparisonCandles = [...runtime.comparisonCandles.slice(-359), comparisonNext];
        runtime.series.comparison.update({ time: comparisonNext.time, value: comparisonNext.close });
      }
    }
    updateSummary();
    setStatus("Simulated quote update received");
  }, 8_000);
  syncReplayButton();
}

function selectSymbol(symbol) {
  if (!SYMBOLS.some((item) => item.symbol === symbol)) return;
  if (replayIsActive()) exitReplay();
  state.symbol = symbol;
  runtime.candles = buildCandles(symbol, state.timeframe, fixtureCandleCount());
  applySeriesData();
  if (!state.watchlist.includes(symbol)) state.watchlist = [symbol, ...state.watchlist].slice(0, 12);
  renderSidebar();
  toast(`${symbol} · deterministic ${state.timeframe} data loaded`);
  scheduleSave();
}

function setComparisonSymbol(symbol) {
  if (symbol === state.symbol) return toast("Choose a different symbol for comparison", "error");
  if (!SYMBOLS.some((item) => item.symbol === symbol)) return;
  state.comparisonSymbol = symbol;
  syncComparisonData();
  closeFloatingMenu();
  toast(`${symbol} comparison loaded`);
  scheduleSave();
}

function clearComparison() {
  state.comparisonSymbol = null;
  syncComparisonData();
  toast("Comparison removed");
  scheduleSave();
}

function selectTimeframe(timeframe) {
  if (replayIsActive()) exitReplay();
  state.timeframe = timeframe;
  runtime.candles = buildCandles(state.symbol, timeframe, fixtureCandleCount(timeframe));
  applySeriesData();
  closeFloatingMenu();
  toast(`${state.symbol} switched to ${timeframe}`);
  scheduleSave();
}

function setRange(fraction) {
  if (runtime.chart === null || runtime.candles.length === 0) return;
  const first = Math.max(0, Math.floor(runtime.candles.length * (1 - fraction)));
  const from = runtime.candles[first]?.time ?? runtime.candles[0].time;
  const to = runtime.candles.at(-1).time;
  runtime.chart.setVisibleTimeRange({ from, to });
  $$("[data-range]").forEach((button) => button.classList.toggle("active", Number(button.dataset.range) === fraction));
}

function setScale(mode) {
  if (runtime.chart === null) return;
  if (mode === "auto") {
    runtime.chart.resetPriceScale();
    state.scaleMode = "linear";
    applyScaleToChart();
  } else {
    state.scaleMode = mode;
    applyScaleToChart();
  }
  $("#scale-button").textContent = priceScaleLabel(state.scaleMode);
  updatePriceScaleMenu();
  scheduleSave();
}

function updatePriceScaleMenu() {
  const options = runtime.chart?.getPriceScaleOptions();
  const auto = options?.autoScale !== false;
  $("[data-scale-check=auto]")?.classList.toggle("is-active", auto);
  $("[data-scale-check=invert]")?.classList.toggle("is-active", state.scaleInvert);
  $("[data-scale-check=price-only]")?.classList.toggle("is-active", state.scalePriceChartOnly);
  $$('[data-scale-mode]').forEach((button) => button.querySelector(".context-check")?.classList.toggle("is-active", button.dataset.scaleMode === state.scaleMode));
}

function addIndicator(definition, parameters = definition.parameters, pane = definition.pane, color = definition.color) {
  if (runtime.chart === null) return;
  const instanceId = `workbench-${definition.id.toLowerCase().replaceAll(" ", "-")}-${Date.now().toString(36)}`;
  try {
    const resolvedParameters = { ...parameters };
    if (definition.id === "ANCHORED_VWAP" && resolvedParameters.anchorTime === 0) resolvedParameters.anchorTime = latestCandle(runtime.candles)?.time ?? 0;
    const api = runtime.chart.addIndicator(definition.id, { id: instanceId, pane, parameters: resolvedParameters });
    for (const output of definition.outputs) api.setOutputStyle(output.id, { color, ...(output.kind === "band" ? { fillColor: color, fillOpacity: 0.14 } : {}) });
    runtime.indicatorApis.set(instanceId, api);
    syncIndicatorState();
    renderIndicatorDialog();
    toast(`${definition.name} added`);
  } catch (error) {
    toast(`${definition.name} is unavailable: ${error instanceof Error ? error.message : String(error)}`, "error");
  }
}

function removeIndicator(instanceId) {
  if (runtime.chart === null) return;
  try {
    runtime.chart.removeIndicator(instanceId);
    runtime.indicatorApis.delete(instanceId);
    syncIndicatorState();
    renderIndicatorDialog();
    toast("Indicator removed");
  } catch (error) {
    toast(`Indicator could not be removed: ${error instanceof Error ? error.message : String(error)}`, "error");
  }
}

function startDrawing(type) {
  if (runtime.chart === null) return;
  try {
    const tool = runtime.chart.getDrawingTool(type);
    const options = tool.anchorCreation === "text"
      ? { text: "Note" }
      : {};
    if (runtime.syntheticChart !== null) runtime.syntheticDrawingPoints = [];
    else runtime.chart.startDrawing(type, options);
    runtime.activeTool = type;
    runtime.lastDrawingTool = type;
    closeFloatingMenu();
    closeDrawingMenu();
    renderDevDiagnostics();
  } catch (error) {
    toast(`Drawing tool unavailable: ${error instanceof Error ? error.message : String(error)}`, "error");
  }
}

function selectedDrawing() {
  const id = runtime.chart?.getSelectedDrawingId() ?? null;
  return id === null ? null : runtime.chart.getDrawings().find((drawing) => drawing.id === id) ?? null;
}

function hideAllDrawings() {
  if (runtime.chart === null) return;
  runtime.chart.getDrawings().forEach((drawing) => runtime.chart.setDrawingVisibility(drawing.id, false));
  renderSidebar();
  toast("All drawings hidden");
}

function lockAllDrawings() {
  if (runtime.chart === null) return;
  runtime.chart.getDrawings().forEach((drawing) => runtime.chart.setDrawingLocked(drawing.id, true));
  renderSidebar();
  toast("All drawings locked");
}

function deleteSelectedDrawing() {
  const drawing = selectedDrawing();
  if (drawing === null || runtime.chart === null) return toast("Select a drawing first", "error");
  runtime.chart.removeDrawing(drawing.id);
  runtime.syntheticChart?.setDrawings(syntheticDrawingSnapshots());
  renderSidebar();
  toast("Drawing removed");
}

function renderIconGallery() {
  if (!new URLSearchParams(window.location.search).has("icon-gallery")) return;
  $("#icon-gallery")?.remove();
  if (runtime.drawingUiCatalog.length === 0) return;
  const chromeNames = ICON_NAMES.filter((name) => name !== "missing");
  const toolCards = DRAWING_ICON_CATALOG.map((tool) => {
    return `<article class="icon-gallery-card" data-gallery-tool="${escapeHtml(tool.canonicalType)}"><span class="icon-gallery-swatch">${icon(tool.id, "", tool.label)}</span><span class="icon-gallery-name">${escapeHtml(tool.label)}</span><code>${escapeHtml(tool.canonicalType)} · ${escapeHtml(tool.category)}</code></article>`;
  }).join("");
  const chromeCards = chromeNames.map((name) => `<article class="icon-gallery-card" data-gallery-chrome="${escapeHtml(name)}"><span class="icon-gallery-swatch">${icon(name, "", name)}</span><span class="icon-gallery-name">${escapeHtml(name)}</span><code>${name.startsWith("chart") ? "chart style" : "general UI"}</code></article>`).join("");
  const gallery = document.createElement("section");
  gallery.id = "icon-gallery";
  gallery.className = "icon-gallery";
  gallery.setAttribute("role", "dialog");
  gallery.setAttribute("aria-label", "OpenKline vector icon gallery");
  gallery.innerHTML = `<div class="icon-gallery-header"><div><span class="eyebrow">DEVELOPMENT PREVIEW</span><h1>Vector icon gallery</h1><p>${DRAWING_ICON_CATALOG.length} canonical drawing tools · shared OpenKline registry</p></div><button class="icon-button" data-close-icon-gallery type="button" title="Close icon gallery" aria-label="Close icon gallery">${icon("close")}</button></div><div class="icon-gallery-section"><div class="icon-gallery-section-heading"><h2>Canonical drawing catalog</h2><span>${DRAWING_ICON_CATALOG.length} tools</span></div><div class="icon-gallery-grid">${toolCards}</div></div><div class="icon-gallery-section"><div class="icon-gallery-section-heading"><h2>General UI and chart icons</h2><span>${chromeNames.length} icons</span></div><div class="icon-gallery-grid">${chromeCards}</div></div>`;
  document.body.append(gallery);
  gallery.querySelector("[data-close-icon-gallery]")?.addEventListener("click", () => gallery.remove());
}

function renderDrawingGroups() {
  const target = $("#drawing-groups");
  if (!(target instanceof HTMLElement)) return;
  closeDrawingMenu();
  const query = $("#drawing-tool-search")?.value?.trim().toLowerCase() ?? "";
  if (runtime.chart === null || typeof runtime.chart.getDrawingTools !== "function") {
    runtime.drawingCatalog = [];
    runtime.drawingUiCatalog = [];
    runtime.drawingPresentationCatalog = [];
    target.innerHTML = `<div class="rail-error" role="alert">Compatibility error: Core drawing catalog API is unavailable. Reload after rebuilding OpenKline.</div>`;
    renderDevDiagnostics();
    return;
  }
  let catalog;
  try {
    catalog = runtime.chart.getDrawingTools();
  } catch (error) {
    runtime.drawingCatalog = [];
    runtime.drawingUiCatalog = [];
    runtime.drawingPresentationCatalog = [];
    target.innerHTML = `<div class="rail-error" role="alert">Compatibility error: ${escapeHtml(error instanceof Error ? error.message : String(error))}</div>`;
    renderDevDiagnostics();
    return;
  }
  if (!Array.isArray(catalog)) {
    runtime.drawingCatalog = [];
    runtime.drawingUiCatalog = [];
    runtime.drawingPresentationCatalog = [];
    target.innerHTML = `<div class="rail-error" role="alert">Compatibility error: Core returned an invalid drawing catalog.</div>`;
    renderDevDiagnostics();
    return;
  }
  runtime.drawingCatalog = catalog;
  const canonicalTools = new Map();
  for (const tool of catalog) {
    const canonicalType = tool.canonicalType ?? tool.type;
    const previous = canonicalTools.get(canonicalType);
    if (previous === undefined || (previous.aliasOf !== undefined && tool.aliasOf === undefined)) canonicalTools.set(canonicalType, tool);
  }
  runtime.drawingUiCatalog = [...canonicalTools.values()];
  runtime.drawingPresentationCatalog = buildDrawingToolCatalog(catalog);
  const favoriteTools = runtime.drawingUiCatalog.filter((tool) => state.favoriteTools.includes(tool.type));
  const favoriteMarkup = `<div class="rail-favorites" aria-label="Favorite drawing tools" ${favoriteTools.length === 0 ? "hidden" : ""}></div><div class="rail-divider rail-favorites-divider" aria-hidden="true" ${favoriteTools.length === 0 ? "hidden" : ""}></div>`;
  const railIcons = { cursor: CATEGORY_ICON_IDS.cursor, trend: CATEGORY_ICON_IDS.trend, channels: CATEGORY_ICON_IDS.channel, pitchfork: CATEGORY_ICON_IDS.pitchfork, fibonacci: CATEGORY_ICON_IDS.fibonacci, gann: CATEGORY_ICON_IDS.gann, patterns: CATEGORY_ICON_IDS.pattern, forecast: CATEGORY_ICON_IDS.forecast, volume: CATEGORY_ICON_IDS.volume, measurement: CATEGORY_ICON_IDS.measurement, position: "drawing-long-position", shapes: CATEGORY_ICON_IDS.shape, annotations: CATEGORY_ICON_IDS.annotation };
  const filtered = filterDrawingToolCatalog(runtime.drawingPresentationCatalog, { query });
  target.innerHTML = `${favoriteMarkup}${listDrawingToolGroups(filtered).map((id) => {
    const label = drawingToolGroupLabel(id);
    const iconId = railIcons[id] ?? "dot";
    return `<div class="rail-group"><button class="rail-button" data-group="${escapeHtml(id)}" title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}" aria-haspopup="menu" aria-expanded="false" type="button"><span>${icon(iconId)}</span></button></div>`;
  }).join("")}`;
  renderFavoriteRail();
  renderDevDiagnostics();
  renderIconGallery();
}

function closeDrawingMenu() {
  runtime.drawingMenu?.remove();
  runtime.drawingMenu = null;
  runtime.drawingMenuCategory = null;
  $("#drawing-groups")?.querySelectorAll("[data-group]").forEach((button) => button.setAttribute("aria-expanded", "false"));
}

function renderFavoriteRail() {
  const rail = $("#drawing-groups");
  const favorites = rail?.querySelector(".rail-favorites");
  if (!(favorites instanceof HTMLElement)) return;
  const query = $("#drawing-tool-search")?.value?.trim().toLowerCase() ?? "";
  const tools = runtime.drawingUiCatalog.filter((tool) => {
    if (!state.favoriteTools.includes(tool.type)) return false;
    if (query === "") return true;
    return `${tool.type} ${tool.name ?? ""} ${tool.category ?? ""}`.toLowerCase().includes(query);
  });
  favorites.hidden = tools.length === 0;
  const divider = rail.querySelector(".rail-favorites-divider");
  if (divider instanceof HTMLElement) divider.hidden = tools.length === 0;
  favorites.innerHTML = tools.map((tool) => {
    const label = tool.name ?? tool.type.replaceAll("-", " ");
    return `<button class="rail-button rail-favorite" data-favorite-start-tool="${escapeHtml(tool.type)}" data-start-tool="${escapeHtml(tool.type)}" title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}" type="button"><span>${icon(iconForTool(tool.type, tool.category ?? "trend"))}</span></button>`;
  }).join("");
}

function openDrawingMenu(category, anchor) {
  const root = $("#drawing-menu-root");
  if (!(root instanceof HTMLElement) || !(anchor instanceof HTMLElement)) return;
  if (runtime.drawingMenuCategory === category) {
    closeDrawingMenu();
    return;
  }
  closeDrawingMenu();
  const presentation = filterDrawingToolCatalog(runtime.drawingPresentationCatalog, { group: category });
  const byType = new Map(runtime.drawingUiCatalog.map((tool) => [tool.canonicalType ?? tool.type, tool]));
  const tools = presentation.map((entry) => ({ ...entry, definition: byType.get(entry.type) })).filter((entry) => entry.definition !== undefined);
  if (tools.length === 0) return;
  const menu = document.createElement("div");
  menu.className = "tool-popover drawing-menu";
  menu.dataset.drawingMenu = category;
  menu.setAttribute("role", "menu");
  menu.setAttribute("aria-label", `${drawingToolGroupLabel(category)} drawing tools`);
  menu.innerHTML = tools.map((tool) => {
    const favorite = state.favoriteTools.includes(tool.type);
    const selected = runtime.chart?.getActiveDrawingTool?.() === tool.type;
    const definition = tool.definition;
    return `<div class="drawing-menu-row" role="none"><button class="drawing-menu-tool ${selected ? "selected" : ""}" type="button" role="menuitem" data-start-tool="${escapeHtml(tool.type)}" aria-current="${selected ? "true" : "false"}"><span class="tool-glyph">${icon(tool.iconId)}</span><span class="tool-name">${escapeHtml(tool.label)}</span><span class="tool-note">${escapeHtml(definition.keyboardShortcut ?? "")}</span></button><button class="tool-favorite ${favorite ? "active" : ""}" type="button" data-favorite-tool="${escapeHtml(tool.type)}" aria-label="${favorite ? "Remove" : "Add"} ${escapeHtml(tool.label)} favorite" aria-pressed="${String(favorite)}" title="${favorite ? "Remove from" : "Add to"} favorites">${icon("star")}</button></div>`;
  }).join("");
  root.append(menu);
  const rect = anchor.getBoundingClientRect();
  const menuWidth = menu.offsetWidth;
  const menuHeight = menu.offsetHeight;
  const gap = 7;
  const left = rect.right + gap + menuWidth <= window.innerWidth - 8 ? rect.right + gap : Math.max(8, rect.left - menuWidth - gap);
  const top = Math.min(Math.max(8, rect.top), Math.max(8, window.innerHeight - menuHeight - 8));
  menu.style.left = `${left}px`;
  menu.style.top = `${top}px`;
  runtime.drawingMenu = menu;
  runtime.drawingMenuCategory = category;
  anchor.setAttribute("aria-expanded", "true");
  menu.querySelector("[data-start-tool]")?.focus();
}

function renderSidebar() {
  const content = $("#sidebar-content");
  $$(".sidebar-tab").forEach((button) => {
    if (button.dataset.panel === undefined) return;
    const active = button.dataset.panel === state.sidebarPanel;
    button.classList.toggle("active", active);
    button.setAttribute("aria-selected", String(active));
  });
  const renderers = { watchlist: renderWatchlist, details: renderDetails, alerts: renderAlerts, objects: renderObjects, data: renderDataWindow };
  if (state.sidebarPanel === "objects") {
    if (content.querySelector("[data-object-list]") === null) {
      content.innerHTML = renderObjects();
      bindSidebarEvents();
    }
    updateObjectsView();
    return;
  }
  if (runtime.objectList !== null) {
    runtime.objectScrollTop = runtime.objectListContainer?.scrollTop ?? runtime.objectScrollTop;
    runtime.objectList.dispose();
    runtime.objectList = null;
    runtime.objectListContainer = null;
  }
  content.innerHTML = renderers[state.sidebarPanel]();
  $$(".instrument-badge", content).forEach((badge) => {
    if (badge.querySelector(".instrument-icon")) return;
    const symbolClass = [...badge.classList].find((className) => className.startsWith("badge-"));
    const symbol = symbolClass?.slice("badge-".length).toUpperCase();
    if (symbol === undefined) return;
    badge.innerHTML = icon(iconForInstrument(findSymbol(symbol).category), "instrument-icon");
  });
  bindSidebarEvents();
}

function renderWatchlist() {
  const searchOpen = runtime.watchlistSearchOpen || runtime.query.length > 0;
  const rows = state.watchlist.filter((symbol) => {
    const info = findSymbol(symbol);
    return `${symbol} ${info.name} ${info.exchange}`.toLowerCase().includes(runtime.query.toLowerCase());
  });
  const renderRow = (symbol) => {
    const candles = symbol === state.symbol ? runtime.candles : buildCandles(symbol, state.timeframe, 60);
    const last = latestCandle(candles);
    const previous = previousCandle(candles);
    const snapshot = WATCHLIST_QUOTES[symbol];
    const lastValue = snapshot?.last ?? last?.close ?? 0;
    const previousValue = snapshot?.previous ?? previous?.close ?? last?.open ?? 0;
    const delta = snapshot?.change ?? lastValue - previousValue;
    const percent = snapshot?.percent ?? (previousValue ? (delta / previousValue) * 100 : 0);
    const info = findSymbol(symbol);
    return `<div class="watchlist-row-wrap"><button class="watchlist-row ${symbol === state.symbol ? "selected" : ""}" data-select-symbol="${symbol}" type="button"><span class="watch-symbol"><span class="instrument-badge badge-${symbol.toLowerCase()}">${icon(iconForInstrument(info.category), "instrument-icon")}</span><span><strong>${symbol}</strong><small>${info.name}</small></span></span><span class="watch-number">${formatPrice(lastValue, symbol)}</span><span class="watch-change ${delta >= 0 ? "positive" : "negative"}">${delta >= 0 ? "+" : ""}${formatPrice(delta, symbol)}</span><span class="watch-percent ${delta >= 0 ? "positive" : "negative"}">${delta >= 0 ? "+" : ""}${percent.toFixed(2)}%</span></button><div class="row-actions"><button class="row-remove" data-move-symbol="${symbol}:up" title="Move up" type="button">${icon("chevronLeft")}</button><button class="row-remove" data-move-symbol="${symbol}:down" title="Move down" type="button">${icon("chevronRight")}</button><button class="row-remove" data-remove-symbol="${symbol}" title="Remove ${symbol}" type="button">${icon("close")}</button></div></div>`;
  };
  const grouped = new Map();
  rows.forEach((symbol) => {
    const categoryName = findSymbol(symbol).category;
    const category = categoryName === "Index" ? "INDICES" : categoryName === "Stock" ? "STOCKS" : categoryName.toUpperCase();
    if (!grouped.has(category)) grouped.set(category, []);
    grouped.get(category).push(symbol);
  });
  const body = rows.length === 0
    ? `<div class="empty-panel">No instruments match this search.</div>`
    : [...grouped.entries()].map(([category, symbols]) => `<section class="watchlist-group"><div class="watchlist-group-title"><span>${icon("chevronDown")}</span>${escapeHtml(category)}</div>${symbols.map(renderRow).join("")}</section>`).join("");
  const current = latestCandle(runtime.candles);
  const previous = previousCandle(runtime.candles);
  const currentInfo = currentSymbol();
  const delta = (current?.close ?? 0) - (previous?.close ?? current?.open ?? 0);
  const percent = previous?.close ? (delta / previous.close) * 100 : 0;
  const averageVolume = runtime.candles.length === 0
    ? 0
    : runtime.candles.slice(-30).reduce((total, candle) => total + (candle.volume ?? 0), 0) / Math.min(30, runtime.candles.length);
  const sectorLabel = `${currentInfo.category} · Sample instrument`;
  const watchlistExpanded = state.sidebarWidth >= SIDEBAR_MAX_WIDTH;
  const details = `<section class="watchlist-details"><div class="watchlist-details-head"><span class="instrument-badge badge-${state.symbol.toLowerCase()}">${icon(iconForInstrument(currentInfo.category), "instrument-icon")}</span><span><strong>${escapeHtml(state.symbol)}</strong><small>${escapeHtml(currentInfo.name)} · ${escapeHtml(currentInfo.exchange)}</small></span><span class="panel-actions"><button class="icon-button" data-details-data type="button" title="Open data window" aria-label="Open data window">${icon("grid")}</button><button class="icon-button" data-details-edit type="button" title="Edit symbol" aria-label="Edit symbol">${icon("edit")}</button><button class="icon-button" data-details-more type="button" title="Symbol actions" aria-label="Symbol actions">${icon("more")}</button></span></div><div class="watchlist-details-meta">${escapeHtml(currentInfo.name)} <span>${icon("external")}</span> · ${escapeHtml(currentInfo.exchange)}</div><div class="watchlist-details-sector">${escapeHtml(sectorLabel)}</div><div class="watchlist-details-price"><strong>${formatPrice(current?.close ?? 0, state.symbol)}</strong><span class="quote-currency">${escapeHtml(currentInfo.currency)}</span><span class="${delta >= 0 ? "positive" : "negative"}">${delta >= 0 ? "+" : ""}${formatPrice(delta, state.symbol)} · ${delta >= 0 ? "+" : ""}${percent.toFixed(2)}%</span></div><div class="watchlist-details-status"><span class="status-dot"></span><span>Fixture session</span></div><div class="watchlist-details-session"><div><strong>${formatPrice((current?.close ?? 0) - 2.70, state.symbol)}</strong> <span>${escapeHtml(currentInfo.currency)}</span> <span class="negative">−2.70 · −0.77%</span></div><span class="session-pill">Extended session · local fixture</span><small>Values are deterministic presentation data</small><div class="watchlist-volume-snapshot"><span>Volume<strong>${(Math.round((current?.volume ?? 0) / 10_000) / 100).toFixed(2)}M</strong></span><span>Avg. volume (30D)<strong>${(Math.round(averageVolume / 10_000) / 100).toFixed(2)}M</strong></span></div><div class="watchlist-volume-bars" aria-hidden="true"><span></span><span></span></div></div><div class="watchlist-key-facts"><div><span class="key-facts-icon">${icon("chartLine")}</span><strong>Key facts</strong></div><p>Offline deterministic fixture. Values are for UI and interaction testing, not a live exchange feed.</p></div></section>`;
  return `<div class="panel-heading watchlist-panel-heading"><div><h2>Watchlist <span class="heading-chevron">${icon("chevronDown")}</span></h2><p>Favorites · simulated quotes</p></div><div class="panel-actions"><button class="icon-button" data-add-symbol type="button" title="Add instrument" aria-label="Add instrument">${icon("plus")}</button><button class="icon-button" data-watchlist-expand type="button" title="${watchlistExpanded ? "Restore watchlist width" : "Expand watchlist"}" aria-label="${watchlistExpanded ? "Restore watchlist width" : "Expand watchlist"}" aria-pressed="${String(watchlistExpanded)}">${icon("fullscreen")}</button><button class="icon-button" data-watchlist-more type="button" title="Watchlist options" aria-label="Watchlist options">${icon("more")}</button></div></div><div class="panel-toolbar watchlist-search-toolbar" ${searchOpen ? "" : "hidden"}><label class="panel-search"><span>${icon("search")}</span><input data-watchlist-search value="${escapeHtml(runtime.query)}" placeholder="Search instruments" aria-label="Search watchlist" /></label></div><div class="watchlist-head"><span>Symbol</span><span>Last</span><span>Chg</span><span>Chg%</span></div>${body}${details}`;
}

function renderDetails() {
  const current = latestCandle(runtime.candles);
  const previous = previousCandle(runtime.candles);
  const info = currentSymbol();
  const delta = (current?.close ?? 0) - (previous?.close ?? current?.open ?? 0);
  const percent = previous?.close ? (delta / previous.close) * 100 : 0;
  return `<div class="panel-heading"><div><h2>${info.symbol}</h2><p>${info.name} · ${info.exchange}</p></div><span class="demo-badge"><span class="status-dot"></span> DEMO</span></div><div class="detail-price"><strong>${formatPrice(current?.close ?? 0, state.symbol)}</strong><span class="${delta >= 0 ? "positive" : "negative"}">${delta >= 0 ? "+" : ""}${formatPrice(delta, state.symbol)} · ${delta >= 0 ? "+" : ""}${percent.toFixed(2)}%</span></div><dl class="detail-grid"><dt>Previous close</dt><dd>${formatPrice(previous?.close ?? 0, state.symbol)}</dd><dt>Open</dt><dd>${formatPrice(current?.open ?? 0, state.symbol)}</dd><dt>High</dt><dd>${formatPrice(current?.high ?? 0, state.symbol)}</dd><dt>Low</dt><dd>${formatPrice(current?.low ?? 0, state.symbol)}</dd><dt>Volume</dt><dd>${Math.round(current?.volume ?? 0).toLocaleString()}</dd><dt>Interval</dt><dd>${state.timeframe}</dd><dt>Currency</dt><dd>${info.currency}</dd><dt>Category</dt><dd>${info.category}</dd><dt>Timezone</dt><dd>${state.timezone}</dd></dl><div class="panel-note">Quotes are generated locally from a repeatable fixture. Replace the provider module to connect an authorized live feed.</div>`;
}

function renderAlerts() {
  const alerts = runtime.chart?.getAlerts() ?? [];
  const list = alerts.length === 0 ? `<div class="empty-panel">No alerts yet. Add a local price alert below.</div>` : `<ul class="panel-list">${alerts.map((alert) => { const status = runtime.chart.getAlertStatus(alert.id); return `<li><div><strong>${escapeHtml(alert.name)}</strong><small>${alert.condition.type} · ${formatPrice(alert.condition.value ?? 0, state.symbol)} · ${status.triggeredCount} triggers</small></div><div class="row-actions"><button class="tiny-button" data-toggle-alert="${alert.id}" title="Toggle alert" type="button">${icon(alert.enabled === false ? "chevronRight" : "pause")}</button><button class="tiny-button" data-remove-alert="${alert.id}" title="Remove alert" type="button">${icon("close")}</button></div></li>`; }).join("")}</ul>`;
  return `<div class="panel-heading"><div><h2>Alerts</h2><p>Local, deterministic evaluation</p></div><span class="alert-dot">${icon("bell")}</span></div><form class="alert-form" data-alert-form><label class="field-label">Price crosses above<input name="threshold" type="number" step="any" value="${(latestCandle(runtime.candles)?.close ?? 0).toFixed(currentSymbol().precision)}" /></label><label class="field-label">Alert name<input name="name" value="${state.symbol} price alert" /></label><button class="primary-button" type="submit">Create alert</button></form>${list}<div class="panel-note">Alerts are evaluated by OpenKline against the local candle stream. They do not place orders or send notifications.</div>`;
}

function renderObjects() {
  return `<div class="panel-heading"><div><h2>Object tree</h2><p data-object-count></p></div><div class="row-actions"><button class="tiny-button" data-new-group type="button" title="New group">${icon("plus")}</button><button class="tiny-button" data-group-selected type="button" title="Group selected">${icon("objectTree")}</button><button class="tiny-button" data-clone-selected type="button" title="Clone selected">${icon("copy")}</button><button class="tiny-button" data-lock-all type="button" title="Lock all">${icon("lock")}</button><button class="tiny-button" data-hide-all type="button" title="Hide all">${icon("eye")}</button></div></div><div class="panel-toolbar"><label class="panel-search"><span>${icon("search")}</span><input data-object-search value="${escapeHtml(runtime.objectQuery ?? "")}" placeholder="Search objects" aria-label="Search objects" /></label></div><section class="object-indicator-list" aria-label="Chart indicators"><div class="object-indicator-heading"><strong>Indicators</strong><small data-indicator-object-count></small></div><ul class="panel-list" data-indicator-object-list></ul></section><div data-object-style-editor></div><ul class="panel-list object-tree-virtual-list" data-object-list aria-label="Drawings and chart objects"></ul>`;
}

function updateObjectsView() {
  const content = $("#sidebar-content");
  const chart = runtime.chart;
  const listElement = $("[data-object-list]", content);
  if (chart === null || listElement === null) return;
  updateObjectIndicatorsView();
  const drawings = chart.getDrawings();
  const groups = chart.getDrawingGroups?.() ?? [];
  const selectedId = chart.getSelectedDrawingId() ?? null;
  const selectedIds = new Set(chart.getSelectedDrawingIds?.() ?? (selectedId === null ? [] : [selectedId]));
  const query = (runtime.objectQuery ?? "").trim().toLocaleLowerCase();
  const groupChildren = new Map();
  const drawingChildren = new Map();
  for (const group of groups) {
    const children = groupChildren.get(group.parentId) ?? [];
    children.push(group);
    groupChildren.set(group.parentId, children);
  }
  for (const drawing of drawings) {
    const children = drawingChildren.get(drawing.groupId ?? null) ?? [];
    children.push(drawing);
    drawingChildren.set(drawing.groupId ?? null, children);
  }
  const drawingMatches = new Set(drawings.filter((drawing) => `${drawing.name ?? ""} ${drawing.type} ${drawing.id}`.toLocaleLowerCase().includes(query)).map((drawing) => drawing.id));
  const groupMatches = new Set(groups.filter((group) => group.name.toLocaleLowerCase().includes(query)).map((group) => group.id));
  const rows = [];
  const visitGroup = (group, depth, inheritedMatch = false) => {
    const children = groupChildren.get(group.id) ?? [];
    const owned = drawingChildren.get(group.id) ?? [];
    const groupMatch = inheritedMatch || groupMatches.has(group.id);
    const visibleDrawings = owned.filter((drawing) => !query || groupMatch || drawingMatches.has(drawing.id));
    const visibleGroups = children.filter((child) => !query || groupMatch || groupMatches.has(child.id) || hasMatchingDescendant(child.id));
    if (query && !groupMatch && visibleDrawings.length === 0 && visibleGroups.length === 0) return;
    rows.push({ key: `group:${group.id}`, kind: "group", id: group.id, depth, name: group.name, expanded: query.length > 0 || !runtime.collapsedObjectGroups.has(group.id), visible: group.visible, locked: group.locked, groupMatch });
    if (!query && runtime.collapsedObjectGroups.has(group.id)) return;
    for (const child of children) visitGroup(child, depth + 1, groupMatch);
    for (const drawing of visibleDrawings) rows.push({ key: `drawing:${drawing.id}`, kind: "drawing", id: drawing.id, depth: depth + 1, drawing });
  };
  const hasMatchingDescendant = (groupId) => {
    if ((drawingChildren.get(groupId) ?? []).some((drawing) => drawingMatches.has(drawing.id))) return true;
    return (groupChildren.get(groupId) ?? []).some((group) => groupMatches.has(group.id) || hasMatchingDescendant(group.id));
  };
  for (const group of groupChildren.get(null) ?? []) visitGroup(group, 0);
  for (const drawing of drawingChildren.get(null) ?? []) {
    if (!query || drawingMatches.has(drawing.id)) rows.push({ key: `drawing:${drawing.id}`, kind: "drawing", id: drawing.id, depth: 0, drawing });
  }
  const count = $(`[data-object-count]`, content);
  if (count !== null) count.textContent = `${drawings.length} drawing${drawings.length === 1 ? "" : "s"} · ${selectedIds.size} selected`;
  const styleHost = $(`[data-object-style-editor]`, content);
  if (styleHost !== null) {
    const selected = selectedId === null ? null : drawings.find((drawing) => drawing.id === selectedId) ?? null;
    const currentSelected = styleHost.dataset.selectedId ?? "";
    if (currentSelected !== (selected?.id ?? "")) {
      styleHost.dataset.selectedId = selected?.id ?? "";
      styleHost.innerHTML = selected === null ? "" : `<div class="alert-form"><label class="field-label">Selected color<input data-drawing-color type="color" value="${selected.style.color ?? "#4c9ffe"}" /></label><button class="secondary-button" data-apply-drawing-style type="button">Apply drawing style</button></div>`;
      $(`[data-apply-drawing-style]`, styleHost)?.addEventListener("click", () => {
        const drawing = selectedDrawing();
        const color = $(`[data-drawing-color]`, styleHost)?.value;
        if (drawing && color) runtime.chart?.setDrawingStyle(drawing.id, { color });
        scheduleSave();
      });
    }
  }
  if (runtime.objectList === null || runtime.objectListContainer !== listElement) {
    runtime.objectList?.dispose();
    runtime.objectListContainer = listElement;
    runtime.objectList = new VirtualList(listElement, {
      keyOf: (item) => item.key,
      rowHeight: 54,
      overscan: 5,
      createRow: (doc, item) => createWorkbenchObjectRow(doc, item),
      updateRow: (row, item) => updateWorkbenchObjectRow(row, item, selectedIds),
    });
    listElement.setAttribute("role", "tree");
    listElement.scrollTop = runtime.objectScrollTop;
  }
  runtime.objectList.update(rows, selectedId === null ? undefined : `drawing:${selectedId}`);
}

function updateObjectIndicatorsView() {
  const host = $(`[data-indicator-object-list]`);
  const count = $(`[data-indicator-object-count]`);
  const chart = runtime.chart;
  if (host === null || chart === null) return;
  const indicators = chart.serializeWorkspace().indicators;
  if (count !== null) count.textContent = `${indicators.length} active`;
  const query = (runtime.objectQuery ?? "").trim().toLocaleLowerCase();
  const visibleIndicators = indicators.filter((item) => {
    const definition = INDICATORS.find((candidate) => candidate.id === item.indicatorId);
    return !query || `${item.id} ${item.indicatorId} ${definition?.name ?? item.indicatorId} ${item.paneId}`.toLocaleLowerCase().includes(query);
  });
  host.innerHTML = visibleIndicators.map((item) => {
    const definition = INDICATORS.find((candidate) => candidate.id === item.indicatorId);
    const outputs = definition?.outputs ?? [];
    const isVisible = outputs.some((output) => item.outputStyles[output.id]?.visible !== false);
    return `<li class="object-indicator-row" data-indicator-object-id="${escapeHtml(item.id)}"><span><strong>${escapeHtml(definition?.name ?? item.indicatorId)}</strong><small>${escapeHtml(item.id)} · ${escapeHtml(item.paneId)}</small></span><span class="row-actions"><button class="tiny-button" data-toggle-indicator-visibility="${escapeHtml(item.id)}" type="button">${isVisible ? "Hide" : "Show"}</button><button class="tiny-button" data-configure-indicator-instance="${escapeHtml(item.indicatorId)}" type="button">Settings</button><button class="tiny-button" data-remove-indicator-instance="${escapeHtml(item.id)}" type="button" aria-label="Remove ${escapeHtml(item.id)}">${icon("close")}</button></span></li>`;
  }).join("") || `<li class="empty-panel">${indicators.length === 0 ? "No indicators on this chart." : "No indicators match this search."}</li>`;
  $$('[data-toggle-indicator-visibility]', host).forEach((button) => button.addEventListener("click", () => {
    const item = chart.serializeWorkspace().indicators.find((candidate) => candidate.id === button.dataset.toggleIndicatorVisibility);
    if (item === undefined) return;
    const definition = INDICATORS.find((candidate) => candidate.id === item.indicatorId);
    const outputs = definition?.outputs ?? [];
    const isVisible = outputs.some((output) => item.outputStyles[output.id]?.visible !== false);
    const info = new Map(chart.getSeriesInfo().map((series) => [series.id, series]));
    for (const output of outputs) {
      const series = info.get(`${item.id}:${output.id}`);
      if (series !== undefined) chart.setSeriesStyle(series.id, { ...series.style, visible: !isVisible });
    }
    updateObjectIndicatorsView(); scheduleSave();
  }));
  $$('[data-remove-indicator-instance]', host).forEach((button) => button.addEventListener("click", () => removeIndicator(button.dataset.removeIndicatorInstance)));
  $$('[data-configure-indicator-instance]', host).forEach((button) => button.addEventListener("click", () => {
    runtime.indicatorSelectedId = button.dataset.configureIndicatorInstance;
    renderIndicatorDialog();
    $("#indicator-dialog").showModal();
    $("#indicator-search").focus();
  }));
}

function createWorkbenchObjectRow(doc, item) {
  const row = doc.createElement("li");
  if (item.kind === "group") {
    row.className = "object-group-row";
    const toggle = doc.createElement("button");
    toggle.className = "tiny-button object-group-toggle";
    toggle.dataset.toggleObjectGroup = item.id;
    toggle.setAttribute("data-virtual-list-focus", "");
    row.append(toggle);
    const name = doc.createElement("strong");
    name.dataset.objectName = "";
    row.append(name);
    const actions = doc.createElement("div");
    actions.className = "row-actions";
    const visibility = doc.createElement("button");
    visibility.className = "tiny-button";
    visibility.dataset.toggleGroupVisibility = item.id;
    visibility.type = "button";
    visibility.title = "Toggle group visibility";
    const lock = doc.createElement("button");
    lock.className = "tiny-button";
    lock.dataset.toggleGroupLock = item.id;
    lock.type = "button";
    lock.title = "Toggle group lock";
    const remove = doc.createElement("button");
    remove.className = "tiny-button";
    remove.dataset.removeObjectGroup = item.id;
    remove.type = "button";
    remove.title = "Remove group and keep its children";
    remove.setAttribute("aria-label", `Remove group ${item.name}`);
    remove.innerHTML = icon("close");
    actions.append(visibility, lock, remove);
    row.append(actions);
    toggle.addEventListener("click", () => {
      if (runtime.collapsedObjectGroups.has(item.id)) runtime.collapsedObjectGroups.delete(item.id);
      else runtime.collapsedObjectGroups.add(item.id);
      updateObjectsView();
    });
    visibility.addEventListener("click", () => {
      const current = runtime.chart?.getDrawingGroups?.().find((group) => group.id === item.id);
      if (current !== undefined) runtime.chart?.setDrawingGroupVisibility(item.id, current.visible === false);
      updateObjectsView();
      scheduleSave();
    });
    lock.addEventListener("click", () => {
      const current = runtime.chart?.getDrawingGroups?.().find((group) => group.id === item.id);
      if (current !== undefined) runtime.chart?.setDrawingGroupLocked(item.id, !current.locked);
      updateObjectsView();
      scheduleSave();
    });
    remove.addEventListener("click", () => {
      runtime.chart?.deleteDrawingGroup(item.id, true);
      runtime.collapsedObjectGroups.delete(item.id);
      updateObjectsView();
      scheduleSave();
    });
    return row;
  }
  row.className = "object-item";
  const leading = doc.createElement("div");
  leading.className = "object-leading";
  const check = doc.createElement("input");
  check.type = "checkbox";
  check.dataset.multiSelect = item.id;
  check.setAttribute("data-virtual-list-focus", "");
  check.addEventListener("change", () => {
    const next = new Set(runtime.chart?.getSelectedDrawingIds?.() ?? []);
    if (check.checked) next.add(item.id); else next.delete(item.id);
    runtime.chart?.selectDrawings?.([...next]);
    updateObjectsView();
    scheduleSave();
  });
  const glyph = doc.createElement("span");
  glyph.className = "object-type-icon";
  const info = doc.createElement("div");
  const name = doc.createElement("strong");
  name.dataset.objectName = "";
  const detail = doc.createElement("small");
  detail.dataset.objectDetail = "";
  info.append(name, detail);
  leading.append(check, glyph, info);
  const actions = doc.createElement("div");
  actions.className = "row-actions";
  const makeAction = (attribute, title, iconName, handler) => {
    const button = doc.createElement("button");
    button.className = "tiny-button";
    button.type = "button";
    button.dataset[attribute] = item.id;
    button.title = title;
    button.innerHTML = icon(iconName);
    button.addEventListener("click", handler);
    actions.append(button);
    return button;
  };
  makeAction("selectDrawing", "Select drawing", "circle", () => { runtime.chart?.selectDrawing(item.id); updateObjectsView(); });
  makeAction("settingsDrawing", "Open drawing settings", "settings", () => openDrawingSettings(item.id));
  makeAction("cloneDrawing", "Clone drawing", "copy", () => { runtime.chart?.cloneDrawing?.(item.id); renderSidebar(); scheduleSave(); });
  makeAction("toggleDrawing", "Toggle visibility", "eye", () => { const drawing = runtime.chart?.getDrawings().find((entry) => entry.id === item.id); if (drawing) runtime.chart?.setDrawingVisibility(item.id, drawing.style.visible === false); updateObjectsView(); scheduleSave(); });
  makeAction("lockDrawing", "Toggle lock", "lock", () => { const drawing = runtime.chart?.getDrawings().find((entry) => entry.id === item.id); if (drawing) runtime.chart?.setDrawingLocked(item.id, !drawing.style.locked); updateObjectsView(); scheduleSave(); });
  makeAction("removeDrawing", "Remove drawing", "close", () => { runtime.chart?.removeDrawing(item.id); updateObjectsView(); scheduleSave(); });
  row.append(leading, actions);
  return row;
}

function updateWorkbenchObjectRow(row, item, selectedIds) {
  row.style.paddingInlineStart = `${8 + item.depth * 16}px`;
  if (item.kind === "group") {
    row.setAttribute("role", "treeitem");
    row.setAttribute("aria-level", String(item.depth + 1));
    row.setAttribute("aria-expanded", String(item.expanded));
    row.dataset.objectGroupId = item.id;
    const toggle = $(`[data-toggle-object-group]`, row);
    const name = $(`[data-object-name]`, row);
    const visibility = $(`[data-toggle-group-visibility]`, row);
    const lock = $(`[data-toggle-group-lock]`, row);
    if (toggle !== null) { toggle.setAttribute("aria-expanded", String(item.expanded)); toggle.textContent = item.expanded ? "▾" : "▸"; }
    if (name !== null) name.textContent = item.name;
    if (visibility !== null) { visibility.textContent = item.visible ? "◉" : "○"; visibility.setAttribute("aria-label", `${item.visible ? "Hide" : "Show"} group ${item.name}`); }
    if (lock !== null) { lock.innerHTML = icon(item.locked ? "lock" : "unlock"); lock.setAttribute("aria-label", `${item.locked ? "Unlock" : "Lock"} group ${item.name}`); }
    return;
  }
  const drawing = item.drawing;
  row.setAttribute("role", "treeitem");
  row.setAttribute("aria-level", String(item.depth + 1));
  row.dataset.drawingId = drawing.id;
  row.classList.toggle("is-hidden", drawing.style.visible === false);
  row.classList.toggle("is-selected", selectedIds.has(drawing.id));
  const checkbox = $("[data-multi-select]", row);
  if (checkbox !== null) { checkbox.checked = selectedIds.has(drawing.id); checkbox.setAttribute("aria-label", `Select ${drawing.name ?? drawing.type}`); }
  const glyph = $(".object-type-icon", row);
  if (glyph !== null) glyph.innerHTML = icon(iconForTool(drawing.type, drawing.category ?? "trend"));
  const name = $("[data-object-name]", row);
  if (name !== null) name.textContent = drawing.name ?? drawing.type.replaceAll("-", " ");
  const detail = $("[data-object-detail]", row);
  if (detail !== null) detail.textContent = `${drawing.points.length} anchors · ${drawing.groupId ?? "Ungrouped"} · z ${drawing.zIndex}`;
  const select = $("[data-select-drawing]", row);
  if (select !== null) { select.innerHTML = icon(selectedIds.has(drawing.id) ? "dot" : "circle"); select.setAttribute("aria-label", `Select ${drawing.name ?? drawing.type}`); select.setAttribute("aria-pressed", String(selectedIds.has(drawing.id))); }
  const visibility = $("[data-toggle-drawing]", row);
  if (visibility !== null) { visibility.innerHTML = icon(drawing.style.visible === false ? "eyeOff" : "eye"); visibility.setAttribute("aria-label", `${drawing.style.visible === false ? "Show" : "Hide"} ${drawing.name ?? drawing.type}`); }
  const lock = $("[data-lock-drawing]", row);
  if (lock !== null) { lock.innerHTML = icon(drawing.style.locked ? "lock" : "unlock"); lock.setAttribute("aria-label", `${drawing.style.locked ? "Unlock" : "Lock"} ${drawing.name ?? drawing.type}`); }
}

function renderDrawingToolbar() {
  const toolbar = $("#drawing-floating-toolbar");
  if (!(toolbar instanceof HTMLElement) || runtime.chart === null) return;
  const drawing = selectedDrawing();
  if (drawing === null) { toolbar.hidden = true; toolbar.innerHTML = ""; return; }
  toolbar.hidden = false;
  toolbar.innerHTML = `<span class="drawing-toolbar-label"><span class="toolbar-object-icon">${icon(iconForTool(drawing.type, drawing.category ?? "trend"))}</span>${escapeHtml(drawing.name ?? drawing.type.replaceAll("-", " "))}</span><span class="drawing-toolbar-separator"></span><label class="toolbar-color-control" title="Drawing color">${icon("color")}<input data-toolbar-color type="color" value="${drawing.style.color ?? "#4c9ffe"}" aria-label="Drawing color" /></label><select data-toolbar-line-style aria-label="Line style"><option value="solid">Solid</option><option value="dashed">Dashed</option><option value="dotted">Dotted</option><option value="dash-dot">Dash-dot</option></select><span class="drawing-toolbar-separator"></span><button type="button" data-toolbar-settings title="Open settings">${icon("settings")}</button><button type="button" data-toolbar-clone title="Clone">${icon("copy")}</button><button type="button" data-toolbar-lock title="Toggle lock">${icon(drawing.style.locked ? "unlock" : "lock")}</button><button type="button" data-toolbar-hide title="Toggle visibility">${icon(drawing.style.visible === false ? "eyeOff" : "eye")}</button><button type="button" data-toolbar-delete title="Delete">${icon("trash")}</button>`;
  const color = $("[data-toolbar-color]", toolbar);
  color?.addEventListener("change", () => { runtime.chart.setDrawingStyle(drawing.id, { color: color.value }); renderDrawingToolbar(); renderSidebar(); scheduleSave(); });
  const lineStyle = $("[data-toolbar-line-style]", toolbar);
  if (lineStyle instanceof HTMLSelectElement) { lineStyle.value = drawing.style.lineStyle ?? "solid"; lineStyle.addEventListener("change", () => { runtime.chart.setDrawingStyle(drawing.id, { lineStyle: lineStyle.value }); renderDrawingToolbar(); scheduleSave(); }); }
  $("[data-toolbar-settings]", toolbar)?.addEventListener("click", () => openDrawingSettings(drawing.id));
  $("[data-toolbar-clone]", toolbar)?.addEventListener("click", () => { runtime.chart.cloneDrawing(drawing.id); renderSidebar(); renderDrawingToolbar(); scheduleSave(); });
  $("[data-toolbar-lock]", toolbar)?.addEventListener("click", () => { runtime.chart.setDrawingLocked(drawing.id, drawing.style.locked !== true); renderDrawingToolbar(); renderSidebar(); scheduleSave(); });
  $("[data-toolbar-hide]", toolbar)?.addEventListener("click", () => { runtime.chart.setDrawingVisibility(drawing.id, drawing.style.visible === false); renderDrawingToolbar(); renderSidebar(); scheduleSave(); });
  $("[data-toolbar-delete]", toolbar)?.addEventListener("click", () => { runtime.chart.removeDrawing(drawing.id); renderDrawingToolbar(); renderSidebar(); scheduleSave(); });
}

function createDrawingSettingsDraft(drawing) {
  return {
    id: drawing.id,
    type: drawing.type,
    name: drawing.name ?? drawing.type.replaceAll("-", " "),
    points: drawing.points.map((point) => ({ ...point })),
    style: { ...drawing.style, ...(drawing.style.textStyle === undefined ? {} : { textStyle: { ...drawing.style.textStyle } }), ...(drawing.style.levelStyles === undefined ? {} : { levelStyles: drawing.style.levelStyles.map((level) => ({ ...level })) }) },
    inputs: { ...(drawing.inputs ?? {}) },
    text: drawing.text ?? "",
    visibility: drawing.visibility === undefined ? undefined : { ...drawing.visibility },
    alert: drawing.alert === undefined ? null : { ...drawing.alert },
    templateId: drawing.templateId ?? "",
  };
}

function getDraftProperty(draft, property) {
  if (property.id === "text") return draft.text;
  if (property.id === "textColor" || ["fontSize", "bold", "italic", "wrap"].includes(property.id)) return property.id === "textColor" ? draft.style.textColor : draft.style.textStyle?.[property.id];
  if (property.id === "levelVisibility") return draft.style.showLabels;
  if (["color", "lineWidth", "lineStyle", "fillColor", "fillOpacity", "extendLeft", "extendRight", "showPrice", "showTime", "showStatistics", "levels", "levelStyles", "showLabels", "showPoc", "showVah", "showVal"].includes(property.id)) return draft.style[property.id];
  if (property.id === "entry" && draft.inputs.entry === undefined) return draft.points[0]?.price;
  if (property.id === "stopLoss" && draft.inputs.stopLoss === undefined) return draft.points[1]?.price;
  if (property.id === "takeProfit" && draft.inputs.takeProfit === undefined) return draft.points[2]?.price;
  return draft.inputs[property.id];
}

function renderSchemaControls(tool, draft, tab) {
  const skip = new Set(["color", "lineWidth", "lineStyle", "fillColor", "text", "textColor", "points", "minIntervalMs", "alertEnabled", "alertCondition", "alertMessage"]);
  const properties = (tool.settings?.properties ?? []).filter((property) => property.tab === tab && !skip.has(property.id));
  return properties.map((property) => {
    const value = getDraftProperty(draft, property);
    const scope = tab === "text" ? "textStyle" : tab === "style" ? "style" : "inputs";
    const attributes = "data-setting-prop=\"" + escapeHtml(property.id) + "\" data-setting-scope=\"" + scope + "\"";
    if (property.type === "boolean") return "<label class=\"checkbox-line\"><input type=\"checkbox\" " + attributes + (value === true ? " checked" : "") + " /> " + escapeHtml(property.label) + "</label>";
    if (property.type === "select") return "<label class=\"field-label\">" + escapeHtml(property.label) + "<select " + attributes + ">" + (property.options ?? []).map((option) => "<option value=\"" + escapeHtml(option.value) + "\"" + (value === option.value ? " selected" : "") + ">" + escapeHtml(option.label) + "</option>").join("") + "</select></label>";
    if (property.type === "levels") return "<label class=\"field-label\">" + escapeHtml(property.label) + "<textarea rows=\"3\" " + attributes + ">" + escapeHtml(Array.isArray(value) ? value.join(", ") : "") + "</textarea></label>";
    if (property.type === "level-styles") {
      const levels = Array.isArray(value) && value.length > 0
        ? value
        : (Array.isArray(draft.style.levels) && draft.style.levels.length > 0 ? draft.style.levels : [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1]).map((level) => ({ value: level, enabled: true }));
      return "<fieldset class=\"level-style-table\"><legend>" + escapeHtml(property.label) + "</legend><div class=\"level-style-header\"><span>Ratio</span><span>On</span><span>Color</span><span>Name</span></div>" + levels.map((level, index) => "<div class=\"level-style-row\" data-level-row=\"" + index + "\"><input data-level-value type=\"number\" step=\"any\" value=\"" + (level.value ?? "") + "\" aria-label=\"Level ratio " + index + "\" /><input data-level-enabled type=\"checkbox\"" + (level.enabled === false ? "" : " checked") + " aria-label=\"Level visibility " + index + "\" /><input data-level-color type=\"color\" value=\"" + escapeHtml(level.color ?? draft.style.color ?? "#4c9ffe") + "\" aria-label=\"Level color " + index + "\" /><input data-level-name type=\"text\" value=\"" + escapeHtml(level.name ?? "") + "\" aria-label=\"Level name " + index + "\" /></div>").join("") + "</fieldset>";
    }
    const type = property.type === "color" ? "color" : property.type === "number" ? "number" : "text";
    const numeric = property.type === "number" ? " min=\"" + (property.min ?? "") + "\" max=\"" + (property.max ?? "") + "\" step=\"" + (property.step ?? "any") + "\"" : "";
    const fallback = property.type === "color" ? "#4c9ffe" : value ?? "";
    return "<label class=\"field-label\">" + escapeHtml(property.label) + "<input type=\"" + type + "\" value=\"" + escapeHtml(fallback) + "\"" + numeric + " " + attributes + " /></label>";
  }).join("");
}

function renderDrawingSettingsError() {
  const error = $("[data-setting-error]");
  if (!(error instanceof HTMLElement)) return;
  error.textContent = runtime.drawingSettingsError ?? "";
  error.hidden = runtime.drawingSettingsError === null;
}

function updateDrawingSettingsTabs(tool, templates) {
  const properties = tool.settings?.properties ?? [];
  const hasInputs = templates.length > 0 || properties.some((property) => property.tab === "inputs");
  const available = {
    inputs: hasInputs,
    style: true,
    text: tool.capabilities?.supportsText === true,
    coordinates: tool.capabilities?.supportsCoordinates !== false && tool.minPoints > 0,
    visibility: tool.capabilities?.supportsVisibility !== false,
    alert: tool.capabilities?.supportsAlert === true,
  };
  const order = ["inputs", "style", "text", "coordinates", "visibility", "alert"];
  $$('[data-drawing-settings-tab]').forEach((button) => {
    const tab = button.dataset.drawingSettingsTab;
    const visible = tab !== undefined && available[tab] === true;
    button.hidden = !visible;
    button.setAttribute("aria-selected", String(visible && tab === runtime.drawingSettingsTab));
  });
  if (runtime.drawingSettingsTab === undefined || available[runtime.drawingSettingsTab] !== true) {
    runtime.drawingSettingsTab = order.find((tab) => available[tab] === true) ?? "style";
  }
  return available;
}

function renderDrawingSettingsBody() {
  const body = $("#drawing-settings-body");
  const draft = runtime.drawingSettingsDraft;
  if (!(body instanceof HTMLElement) || draft === null || runtime.chart === null) return;
  const tool = runtime.chart.getDrawingTool(draft.type);
  const templates = runtime.chart.getDrawingTemplates(draft.type);
  updateDrawingSettingsTabs(tool, templates);
  const tab = runtime.drawingSettingsTab ?? "inputs";
  $$('[data-drawing-settings-tab]').forEach((button) => {
    const active = button.dataset.drawingSettingsTab === tab;
    button.classList.toggle("active", active);
    button.setAttribute("aria-selected", String(active));
  });
  const templateOptions = ["<option value=\"\">Current style</option>", ...templates.map((template) => "<option value=\"" + escapeHtml(template.id) + "\"" + (draft.templateId === template.id ? " selected" : "") + ">" + escapeHtml(template.name) + "</option>")].join("");
  const toolName = tool.name ?? draft.type.replaceAll("-", " ");
  const categoryName = tool.category ?? "trend";
  const context = "<div class=\"drawing-settings-context\"><span class=\"drawing-settings-context-icon\">" + icon(iconForTool(draft.type, categoryName)) + "</span><span class=\"drawing-settings-context-copy\"><strong>" + escapeHtml(toolName) + "</strong><small>" + escapeHtml(categoryName) + " · " + draft.points.length + " of " + tool.maxPoints + " anchors</small></span><span class=\"drawing-settings-context-state\">LOCAL OBJECT</span></div>";
  if (tab === "inputs") {
    const anchors = draft.points.map((point, index) => "<span class=\"drawing-anchor-chip\"><b>" + (index + 1) + "</b><span>" + escapeHtml(formatTime(point.time, state.timeframe)) + "</span><strong>" + escapeHtml(formatPrice(point.price, state.symbol)) + "</strong></span>").join("");
    const schema = renderSchemaControls(tool, draft, "inputs");
    body.innerHTML = context + "<div class=\"drawing-settings-section\"><div class=\"drawing-settings-section-heading\"><strong>Object</strong><span>Name and reusable style</span></div><div class=\"drawing-settings-form-grid\"><label class=\"field-label\">Object name<input data-setting-name value=\"" + escapeHtml(draft.name) + "\" /></label><label class=\"field-label\">Template<select data-setting-template>" + templateOptions + "</select></label></div>" + (schema === "" ? "<p class=\"drawing-settings-empty\">This tool has no additional input values. Edit its visual properties in Style.</p>" : "<div class=\"drawing-settings-form-grid\">" + schema + "</div>") + "</div><div class=\"drawing-settings-section drawing-settings-anchors\"><div class=\"drawing-settings-section-heading\"><strong>Anchors</strong><span>Coordinates remain editable in the Coordinates tab</span></div><div class=\"drawing-anchor-list\">" + anchors + "</div></div><div class=\"settings-error\" data-setting-error hidden></div>";
  } else if (tab === "style") {
    body.innerHTML = context + "<div class=\"drawing-settings-section\"><div class=\"drawing-settings-section-heading\"><strong>Appearance</strong><span>Line, fill, and label presentation</span></div><div class=\"settings-grid compact\"><label>Line color<input data-setting-color type=\"color\" value=\"" + escapeHtml(draft.style.color ?? "#4c9ffe") + "\" /></label><label>Fill color<input data-setting-fill-color type=\"color\" value=\"" + escapeHtml(draft.style.fillColor ?? "#4c9ffe") + "\" /></label><label>Line width<input data-setting-width type=\"number\" min=\"1\" max=\"8\" step=\".5\" value=\"" + (draft.style.lineWidth ?? 1.5) + "\" /></label><label>Line style<select data-setting-line-style><option value=\"solid\">Solid</option><option value=\"dashed\">Dashed</option><option value=\"dotted\">Dotted</option><option value=\"dash-dot\">Dash-dot</option></select></label><label>Opacity<input data-setting-opacity type=\"range\" min=\"0\" max=\"100\" value=\"" + Math.round((draft.style.opacity ?? .9) * 100) + "\" /></label></div>" + renderSchemaControls(tool, draft, "style") + "</div><div class=\"settings-error\" data-setting-error hidden></div>";
  } else if (tab === "text") {
    body.innerHTML = context + "<div class=\"drawing-settings-section\"><div class=\"drawing-settings-section-heading\"><strong>Text</strong><span>Labels remain part of the drawing object</span></div><label class=\"field-label\">Text<textarea data-setting-text rows=\"5\">" + escapeHtml(draft.text) + "</textarea></label><div class=\"drawing-settings-form-grid\"><label class=\"field-label\">Text color<input data-setting-text-color type=\"color\" value=\"" + escapeHtml(draft.style.textColor ?? draft.style.color ?? "#ffffff") + "\" /></label>" + renderSchemaControls(tool, draft, "text") + "</div></div><div class=\"settings-error\" data-setting-error hidden></div>";
  } else if (tab === "coordinates") {
    body.innerHTML = context + "<div class=\"drawing-settings-section\"><div class=\"drawing-settings-section-heading\"><strong>Coordinates</strong><span>UTC timestamps and price values</span></div><div class=\"coordinate-grid\">" + draft.points.map((point, index) => "<label>Point " + (index + 1) + " time<input data-setting-point-time=\"" + index + "\" type=\"number\" value=\"" + point.time + "\" /></label><label>Point " + (index + 1) + " price<input data-setting-point-price=\"" + index + "\" type=\"number\" step=\"any\" value=\"" + point.price + "\" /></label>").join("") + "</div></div><div class=\"settings-error\" data-setting-error hidden></div>";
  } else if (tab === "visibility") {
    body.innerHTML = context + "<div class=\"drawing-settings-section\"><div class=\"drawing-settings-section-heading\"><strong>Visibility</strong><span>Limit this object to selected chart intervals</span></div><div class=\"drawing-settings-form-grid\"><label class=\"field-label\">Preset<select data-setting-preset><option value=\"all\">All intervals</option><option value=\"seconds\">Seconds</option><option value=\"minutes\">Minutes</option><option value=\"hours\">Hours</option><option value=\"days\">Days</option><option value=\"weeks\">Weeks</option><option value=\"months\">Months</option></select></label><label class=\"field-label\">Minimum interval (ms)<input data-setting-min-interval type=\"number\" min=\"0\" value=\"" + (draft.visibility?.minIntervalMs ?? "") + "\" /></label><label class=\"field-label\">Maximum interval (ms)<input data-setting-max-interval type=\"number\" min=\"0\" value=\"" + (draft.visibility?.maxIntervalMs ?? "") + "\" /></label></div><label class=\"checkbox-line\"><input data-setting-visible type=\"checkbox\"" + (draft.style.visible === false ? "" : " checked") + " /> Visible</label>" + renderSchemaControls(tool, draft, "visibility") + "</div><div class=\"settings-error\" data-setting-error hidden></div>";
  } else {
    body.innerHTML = context + "<div class=\"drawing-settings-section\"><div class=\"drawing-settings-section-heading\"><strong>Alert</strong><span>Local evaluation against the deterministic fixture</span></div><label class=\"checkbox-line\"><input data-setting-alert-enabled type=\"checkbox\"" + (draft.alert?.enabled === true ? " checked" : "") + " /> Enable local alert</label><div class=\"drawing-settings-form-grid\"><label class=\"field-label\">Condition<select data-setting-alert-condition><option value=\"crossing\">Crossing</option><option value=\"touching\">Touching</option><option value=\"entering\">Entering</option><option value=\"leaving\">Leaving</option></select></label><label class=\"field-label\">Message<input data-setting-alert-message value=\"" + escapeHtml(draft.alert?.message ?? "Drawing level reached") + "\" /></label></div><p class=\"settings-hint\">Alerts are evaluated locally by the chart integration.</p></div><div class=\"settings-error\" data-setting-error hidden></div>";
  }
  const lineStyle = $("[data-setting-line-style]");
  if (lineStyle instanceof HTMLSelectElement) lineStyle.value = draft.style.lineStyle ?? "solid";
  const alertCondition = $("[data-setting-alert-condition]");
  if (alertCondition instanceof HTMLSelectElement) alertCondition.value = draft.alert?.condition ?? "crossing";
  const preset = $("[data-setting-preset]");
  if (preset instanceof HTMLSelectElement) preset.value = draft.visibility?.preset ?? "all";
  renderDrawingSettingsError();
}

function openDrawingSettings(id = runtime.chart?.getSelectedDrawingId() ?? null) {
  if (id === null || runtime.chart === null) return;
  const drawing = runtime.chart.getDrawings().find((item) => item.id === id);
  if (drawing === undefined) return;
  runtime.drawingSettingsId = id;
  runtime.drawingSettingsTab = "inputs";
  runtime.drawingSettingsDraft = createDrawingSettingsDraft(drawing);
  runtime.drawingSettingsOriginal = createDrawingSettingsDraft(drawing);
  runtime.drawingSettingsError = null;
  $("#drawing-settings-title").textContent = (drawing.name ?? drawing.type.replaceAll("-", " ")) + " settings";
  renderDrawingSettingsBody();
  $("#drawing-settings-dialog").showModal();
}

function captureDrawingSettingsDraft() {
  const body = $("#drawing-settings-body");
  const draft = runtime.drawingSettingsDraft;
  if (!(body instanceof HTMLElement) || draft === null) return;
  const name = $("[data-setting-name]", body);
  if (name instanceof HTMLInputElement) draft.name = name.value;
  const template = $("[data-setting-template]", body);
  if (template instanceof HTMLSelectElement) {
    if (template.value !== draft.templateId && template.value !== "") {
      const selectedTemplate = runtime.chart?.getDrawingTemplates(draft.type).find((item) => item.id === template.value);
      if (selectedTemplate !== undefined) {
        draft.style = { ...selectedTemplate.style };
        draft.inputs = { ...(selectedTemplate.inputs ?? {}) };
      }
    }
    draft.templateId = template.value;
  }
  const style = draft.style;
  const styleFields = [["data-setting-color", "color"], ["data-setting-fill-color", "fillColor"], ["data-setting-width", "lineWidth"], ["data-setting-line-style", "lineStyle"], ["data-setting-opacity", "opacity"], ["data-setting-text-color", "textColor"]];
  styleFields.forEach(([selector, key]) => {
    const control = $("[" + selector + "]", body);
    if (!(control instanceof HTMLInputElement || control instanceof HTMLSelectElement)) return;
    const value = key === "lineWidth" ? Number(control.value) : key === "opacity" ? Number(control.value) / 100 : control.value;
    if (key !== "lineWidth" && key !== "opacity" || Number.isFinite(value)) style[key] = value;
  });
  const text = $("[data-setting-text]", body);
  if (text instanceof HTMLTextAreaElement) draft.text = text.value;
  $$("[data-setting-prop]", body).forEach((control) => {
    const id = control.dataset.settingProp;
    const scope = control.dataset.settingScope;
    if (id === undefined || scope === undefined) return;
    let value;
    if (control instanceof HTMLInputElement && control.type === "checkbox") value = control.checked;
    else if (id === "levels") value = control.value.split(",").map((item) => Number(item.trim())).filter((item) => Number.isFinite(item));
    else if (control instanceof HTMLInputElement && control.type === "number") {
      if (control.value === "" && scope !== "inputs") {
        if (scope === "style") delete style[id];
        else if (scope === "textStyle" && draft.style.textStyle !== undefined) delete draft.style.textStyle[id];
        return;
      }
      value = control.value === "" ? null : Number(control.value);
    }
    else value = control.value;
    if (scope === "style") {
      if (id === "levelVisibility") style.showLabels = value;
      else style[id] = value;
    }
    else if (scope === "textStyle") style.textStyle = { ...(style.textStyle ?? {}), [id]: value };
    else draft.inputs[id] = value;
  });
  const levelRows = $$("[data-level-row]", body);
  if (levelRows.length > 0) {
    draft.style.levelStyles = levelRows.map((row) => {
      const value = $("[data-level-value]", row);
      const enabled = $("[data-level-enabled]", row);
      const color = $("[data-level-color]", row);
      const name = $("[data-level-name]", row);
      return {
        value: value instanceof HTMLInputElement && value.value.trim() !== "" ? Number(value.value) : Number.NaN,
        ...(enabled instanceof HTMLInputElement && enabled.checked ? {} : { enabled: false }),
        ...(color instanceof HTMLInputElement && color.value !== "" ? { color: color.value } : {}),
        ...(name instanceof HTMLInputElement && name.value !== "" ? { name: name.value } : {}),
      };
    });
    draft.style.levels = draft.style.levelStyles.map((level) => level.value);
  }
  draft.points = draft.points.map((point, index) => {
    const time = $("[data-setting-point-time=\"" + index + "\"]", body);
    const price = $("[data-setting-point-price=\"" + index + "\"]", body);
    const nextTime = time instanceof HTMLInputElement ? (time.value.trim() === "" ? Number.NaN : Number(time.value)) : point.time;
    const nextPrice = price instanceof HTMLInputElement ? (price.value.trim() === "" ? Number.NaN : Number(price.value)) : point.price;
    return { time: nextTime, price: nextPrice };
  });
  if (["long-position", "short-position", "risk-reward"].includes(draft.type)) {
    const positionKeys = ["entry", "stopLoss", "takeProfit"];
    draft.points = draft.points.map((point, index) => {
      const value = draft.inputs[positionKeys[index]];
      return typeof value === "number" && Number.isFinite(value) ? { ...point, price: value } : point;
    });
  }
  const min = $("[data-setting-min-interval]", body);
  const max = $("[data-setting-max-interval]", body);
  const preset = $("[data-setting-preset]", body);
  const visibility = { ...(draft.visibility ?? {}) };
  if (min instanceof HTMLInputElement) visibility.minIntervalMs = min.value === "" ? undefined : Number(min.value);
  if (max instanceof HTMLInputElement) visibility.maxIntervalMs = max.value === "" ? undefined : Number(max.value);
  if (preset instanceof HTMLSelectElement && preset.value !== "all") visibility.preset = preset.value;
  if (min instanceof HTMLInputElement || max instanceof HTMLInputElement || preset instanceof HTMLSelectElement) draft.visibility = visibility;
  const visible = $("[data-setting-visible]", body);
  if (visible instanceof HTMLInputElement) style.visible = visible.checked;
  const alertEnabled = $("[data-setting-alert-enabled]", body);
  if (alertEnabled instanceof HTMLInputElement) {
    const condition = $("[data-setting-alert-condition]", body);
    const message = $("[data-setting-alert-message]", body);
    draft.alert = alertEnabled.checked ? { enabled: true, condition: condition instanceof HTMLSelectElement ? condition.value : "crossing", message: message instanceof HTMLInputElement ? message.value : "Drawing level reached" } : null;
  }
}

function previewDrawingSettings() {
  const draft = runtime.drawingSettingsDraft;
  if (runtime.chart === null || draft === null) return false;
  try {
    runtime.chart.previewDrawing(draft.id, { name: draft.name, points: draft.points, style: draft.style, inputs: draft.inputs, text: draft.text, visibility: draft.visibility, alert: draft.alert, templateId: draft.templateId || null });
    runtime.drawingSettingsError = null;
    renderDrawingSettingsError();
    renderDrawingToolbar();
    renderSidebar();
    return true;
  } catch (error) {
    runtime.drawingSettingsError = error instanceof Error ? error.message : String(error);
    renderDrawingSettingsError();
    return false;
  }
}

function cancelDrawingSettings() {
  if (runtime.chart !== null && runtime.drawingSettingsId !== null) runtime.chart.clearDrawingPreview?.(runtime.drawingSettingsId);
  runtime.drawingSettingsId = null;
  runtime.drawingSettingsDraft = null;
  runtime.drawingSettingsOriginal = null;
  runtime.drawingSettingsError = null;
  renderDrawingToolbar();
  renderSidebar();
}

function applyDrawingSettings() {
  const draft = runtime.drawingSettingsDraft;
  if (runtime.chart === null || draft === null) return false;
  captureDrawingSettingsDraft();
  if (!previewDrawingSettings()) return false;
  try {
    runtime.chart.commitDrawingPreview(draft.id);
  } catch (error) {
    runtime.drawingSettingsError = error instanceof Error ? error.message : String(error);
    renderDrawingSettingsError();
    return false;
  }
  runtime.drawingSettingsApplying = true;
  runtime.drawingSettingsId = null;
  runtime.drawingSettingsDraft = null;
  runtime.drawingSettingsOriginal = null;
  runtime.drawingSettingsError = null;
  renderDrawingToolbar();
  renderSidebar();
  scheduleSave();
  toast("Drawing settings applied");
  return true;
}

function renderDataWindow() {
  const event = runtime.crosshair;
  const time = event?.time ?? latestCandle(runtime.candles)?.time ?? null;
  const candle = time === null ? null : runtime.candles.reduce((closest, item) => Math.abs(item.time - time) < Math.abs(closest.time - time) ? item : closest, runtime.candles[0]);
  const range = runtime.chart?.getVisibleRange() ?? { from: 0, to: 0 };
  const scale = runtime.chart?.getPriceScaleState();
  return `<div class="panel-heading"><div><h2>Data window</h2><p>Crosshair and viewport diagnostics</p></div></div><table class="data-table"><tbody><tr><td>Time</td><td>${candle ? formatTime(candle.time, state.timeframe) : "—"}</td></tr><tr><td>Open</td><td>${candle ? formatPrice(candle.open, state.symbol) : "—"}</td></tr><tr><td>High</td><td>${candle ? formatPrice(candle.high, state.symbol) : "—"}</td></tr><tr><td>Low</td><td>${candle ? formatPrice(candle.low, state.symbol) : "—"}</td></tr><tr><td>Close</td><td>${candle ? formatPrice(candle.close, state.symbol) : "—"}</td></tr><tr><td>Volume</td><td>${candle ? Math.round(candle.volume ?? 0).toLocaleString() : "—"}</td></tr><tr><td>Visible bars</td><td>${range.from} – ${range.to}</td></tr><tr><td>Scale</td><td>${scale?.activeMode ?? state.scaleMode}</td></tr></tbody></table><div class="panel-note">All values are raw fixture data. Display scales do not mutate financial values.</div>`;
}

function bindSidebarEvents() {
  $("[data-watchlist-more]")?.addEventListener("click", (event) => openFloatingMenu("watchlist", event.currentTarget));
  $("[data-details-data]")?.addEventListener("click", () => { state.sidebarPanel = "data"; state.sidebarOpen = true; updateSidebarVisibility(); closeFloatingMenu(); renderSidebar(); });
  $("[data-details-edit]")?.addEventListener("click", () => openSymbolDialog());
  $("[data-details-more]")?.addEventListener("click", (event) => openFloatingMenu("watchlist", event.currentTarget));
  $("[data-watchlist-expand]")?.addEventListener("click", () => {
    const expanded = state.sidebarWidth < SIDEBAR_MAX_WIDTH;
    state.sidebarWidth = expanded ? SIDEBAR_MAX_WIDTH : DEFAULT_STATE.sidebarWidth;
    applySidebarWidth();
    renderSidebar();
    toast(expanded ? "Watchlist expanded" : "Watchlist width restored");
    scheduleSave();
  });
  $("[data-watchlist-search]")?.addEventListener("input", (event) => { runtime.query = event.target.value; renderSidebar(); });
  $("[data-add-symbol]")?.addEventListener("click", () => openSymbolDialog());
  $$('[data-select-symbol]').forEach((button) => button.addEventListener("click", () => selectSymbol(button.dataset.selectSymbol)));
  $$('[data-remove-symbol]').forEach((button) => button.addEventListener("click", (event) => { event.stopPropagation(); state.watchlist = state.watchlist.filter((symbol) => symbol !== button.dataset.removeSymbol); if (state.watchlist.length === 0) state.watchlist = [state.symbol]; renderSidebar(); scheduleSave(); }));
  $$('[data-move-symbol]').forEach((button) => button.addEventListener("click", () => { const [symbol, direction] = button.dataset.moveSymbol.split(":"); const index = state.watchlist.indexOf(symbol); const next = index + (direction === "up" ? -1 : 1); if (index >= 0 && next >= 0 && next < state.watchlist.length) [state.watchlist[index], state.watchlist[next]] = [state.watchlist[next], state.watchlist[index]]; renderSidebar(); scheduleSave(); }));
  $("[data-alert-form]")?.addEventListener("submit", (event) => { event.preventDefault(); const form = new FormData(event.target); const threshold = Number(form.get("threshold")); if (!Number.isFinite(threshold)) return; try { runtime.chart.addAlert({ id: `workbench-alert-${Date.now().toString(36)}`, name: String(form.get("name") || "Price alert"), condition: { type: "price-cross-above", field: "close", value: threshold }, frequency: "once-per-bar", symbol: state.symbol, timeframe: state.timeframe }); renderSidebar(); scheduleSave(); toast("Local price alert created"); } catch (error) { toast(`Alert could not be created: ${error instanceof Error ? error.message : String(error)}`, "error"); } });
  $$('[data-toggle-alert]').forEach((button) => button.addEventListener("click", () => { const alert = runtime.chart.getAlerts().find((item) => item.id === button.dataset.toggleAlert); if (alert) runtime.chart.getAlert(alert.id).setEnabled(alert.enabled === false); renderSidebar(); scheduleSave(); }));
  $$('[data-remove-alert]').forEach((button) => button.addEventListener("click", () => { runtime.chart.removeAlert(button.dataset.removeAlert); renderSidebar(); scheduleSave(); }));
  $$('[data-select-drawing]').forEach((button) => button.addEventListener("click", () => { runtime.chart.selectDrawing(button.dataset.selectDrawing); renderSidebar(); }));
  $$('[data-multi-select]').forEach((input) => input.addEventListener("change", () => { const ids = runtime.chart.getSelectedDrawingIds?.() ?? []; const next = new Set(ids); if (input.checked) next.add(input.dataset.multiSelect); else next.delete(input.dataset.multiSelect); runtime.chart.selectDrawings?.([...next]); renderSidebar(); scheduleSave(); }));
  $$('[data-settings-drawing]').forEach((button) => button.addEventListener("click", () => openDrawingSettings(button.dataset.settingsDrawing)));
  $$('[data-clone-drawing]').forEach((button) => button.addEventListener("click", () => { runtime.chart.cloneDrawing?.(button.dataset.cloneDrawing); renderSidebar(); scheduleSave(); }));
  $$('[data-toggle-drawing]').forEach((button) => button.addEventListener("click", () => { const drawing = runtime.chart.getDrawings().find((item) => item.id === button.dataset.toggleDrawing); if (drawing) runtime.chart.setDrawingVisibility(drawing.id, drawing.style.visible === false); renderSidebar(); scheduleSave(); }));
  $$('[data-lock-drawing]').forEach((button) => button.addEventListener("click", () => { const drawing = runtime.chart.getDrawings().find((item) => item.id === button.dataset.lockDrawing); if (drawing) runtime.chart.setDrawingLocked(drawing.id, !drawing.style.locked); renderSidebar(); scheduleSave(); }));
  $$('[data-remove-drawing]').forEach((button) => button.addEventListener("click", () => { runtime.chart.removeDrawing(button.dataset.removeDrawing); renderSidebar(); scheduleSave(); }));
  $("[data-lock-all]")?.addEventListener("click", lockAllDrawings);
  $("[data-hide-all]")?.addEventListener("click", hideAllDrawings);
  $("[data-apply-drawing-style]")?.addEventListener("click", () => { const drawing = selectedDrawing(); const color = $("[data-drawing-color]")?.value; if (drawing && color) runtime.chart.setDrawingStyle(drawing.id, { color }); renderSidebar(); scheduleSave(); });
  $("[data-object-search]")?.addEventListener("input", (event) => { runtime.objectQuery = event.target.value; renderSidebar(); });
  $("[data-new-group]")?.addEventListener("click", () => { const name = window.prompt("Group name", "New group"); if (name?.trim()) runtime.chart.createDrawingGroup?.(name.trim()); renderSidebar(); scheduleSave(); });
  $("[data-group-selected]")?.addEventListener("click", () => { const groups = runtime.chart.getDrawingGroups?.() ?? []; const id = groups[0]?.id ?? runtime.chart.createDrawingGroup?.("Annotations")?.id ?? null; runtime.chart.groupSelectedDrawings?.(id); renderSidebar(); scheduleSave(); });
  $("[data-clone-selected]")?.addEventListener("click", () => { runtime.chart.cloneSelectedDrawings?.(); renderSidebar(); scheduleSave(); });
}

function renderBottomPanel() {
  const body = $("#bottom-panel-body");
  const event = runtime.crosshair;
  if (event?.time === null || event === null || event === undefined) { body.textContent = "Hover a candle to inspect its OHLC values."; return; }
  const candle = runtime.candles.reduce((closest, item) => Math.abs(item.time - event.time) < Math.abs(closest.time - event.time) ? item : closest, runtime.candles[0]);
  body.textContent = candle === undefined ? "No candle at this coordinate." : `${formatTime(candle.time, state.timeframe)} · Open ${formatPrice(candle.open, state.symbol)} · High ${formatPrice(candle.high, state.symbol)} · Low ${formatPrice(candle.low, state.symbol)} · Close ${formatPrice(candle.close, state.symbol)} · Volume ${Math.round(candle.volume ?? 0).toLocaleString()}`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>'"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[character]));
}

function openSymbolDialog(mode = "symbol") {
  runtime.symbolDialogMode = mode;
  const dialog = $("#symbol-dialog");
  $("#symbol-dialog-title").textContent = mode === "compare" ? "Compare with symbol" : "Search symbol";
  $("#symbol-dialog .recent-label").textContent = mode === "compare" ? "Comparison instruments" : "Favorites & instruments";
  const input = $("#symbol-search");
  input.value = "";
  renderSymbolResults();
  dialog.showModal();
  input.focus();
}

function renderSymbolResults() {
  const query = $("#symbol-search")?.value?.toLowerCase() ?? "";
  const results = SYMBOLS.filter((item) => `${item.symbol} ${item.name} ${item.exchange}`.toLowerCase().includes(query));
  $("#symbol-results").innerHTML = results.map((item) => `<button class="symbol-result ${item.symbol === state.symbol ? "selected" : ""}" data-dialog-symbol="${item.symbol}" type="button"><span class="symbol-icon">${icon(iconForInstrument(item.category), "instrument-icon")}</span><span><strong>${item.symbol}</strong><small>${item.name} · ${item.category}</small></span><span class="exchange">${item.exchange}</span></button>`).join("") || `<div class="empty-panel">No instruments found.</div>`;
  $$("[data-dialog-symbol]").forEach((button) => button.addEventListener("click", () => { const symbol = button.dataset.dialogSymbol; if (runtime.symbolDialogMode === "compare") setComparisonSymbol(symbol); else selectSymbol(symbol); runtime.symbolDialogMode = "symbol"; $("#symbol-dialog").close(); }));
}

function renderIndicatorDialog() {
  const target = $("#indicator-results");
  const query = $("#indicator-search")?.value?.toLowerCase() ?? "";
  const list = INDICATORS.filter((definition) => (runtime.indicatorCategory === "All" || definition.category === runtime.indicatorCategory) && `${definition.id} ${definition.name} ${definition.description}`.toLowerCase().includes(query));
  const active = new Set((runtime.chart?.serializeWorkspace().indicators ?? []).map((item) => item.indicatorId));
  target.innerHTML = list.map((definition) => {
    const isFavorite = state.favoriteIndicators.includes(definition.id);
    const isActive = active.has(definition.id);
    return `<div class="indicator-row"><button class="indicator-select ${runtime.indicatorSelectedId === definition.id ? "active" : ""}" data-select-indicator="${definition.id}" aria-pressed="${runtime.indicatorSelectedId === definition.id}" type="button"><span class="indicator-title"><span class="indicator-icon">${icon("chartLine")}</span><span><strong>${definition.name}</strong><small>${definition.description} · ${definition.pane === "main" ? "Overlay" : "New pane"}${isActive ? " · Active" : ""}</small></span></span></button><span class="indicator-actions"><button class="tiny-button ${isFavorite ? "favorite-indicator" : ""}" data-favorite-indicator="${definition.id}" title="Favorite" type="button">${icon("star")}</button><button class="tiny-button" data-configure-indicator="${definition.id}" type="button">Settings</button><button class="tiny-button" data-add-indicator="${definition.id}" type="button">${isActive ? "Add again" : "Add"}</button></span></div>`;
  }).join("") || `<div class="empty-panel">No indicators match this search.</div>`;
  $$("[data-add-indicator]").forEach((button) => button.addEventListener("click", () => { const definition = INDICATORS.find((item) => item.id === button.dataset.addIndicator); if (definition) addIndicator(definition); }));
  $$("[data-favorite-indicator]").forEach((button) => button.addEventListener("click", () => { const id = button.dataset.favoriteIndicator; state.favoriteIndicators = state.favoriteIndicators.includes(id) ? state.favoriteIndicators.filter((item) => item !== id) : [...state.favoriteIndicators, id]; renderIndicatorDialog(); scheduleSave(); }));
  $$("[data-select-indicator]").forEach((button) => button.addEventListener("click", () => { runtime.indicatorSelectedId = button.dataset.selectIndicator; renderIndicatorDialog(); }));
  $$("[data-configure-indicator]").forEach((button) => button.addEventListener("click", () => { runtime.indicatorSelectedId = button.dataset.configureIndicator; renderIndicatorDialog(); $("#indicator-settings")?.scrollIntoView({ block: "nearest" }); }));
  renderIndicatorSettings();
}

function renderIndicatorSettings() {
  const host = $("#indicator-settings");
  const definition = INDICATORS.find((item) => item.id === runtime.indicatorSelectedId) ?? INDICATORS[0];
  if (host === null || definition === undefined) return;
  const parameters = runtime.indicatorDraft[definition.id] ?? definition.parameters;
  const pane = runtime.indicatorDraftPanes[definition.id] ?? definition.pane;
  const color = runtime.indicatorDraftColors[definition.id] ?? definition.color;
  host.dataset.indicatorSettingsFor = definition.id;
  host.innerHTML = `<div class="indicator-settings-heading"><div><strong>${definition.name} settings</strong><small>${definition.category} · independent instances</small></div><button class="primary-button" data-add-configured-indicator type="button">Add configured</button></div><div class="indicator-settings-grid"><label class="field-label">Placement<select data-indicator-pane aria-label="${definition.name} placement"><option value="main" ${pane === "main" ? "selected" : ""}>Main chart</option><option value="new" ${pane === "new" ? "selected" : ""}>Separate pane</option></select></label><label class="field-label">Output color<input data-indicator-color aria-label="${definition.name} output color" type="color" value="${color}" /></label>${definition.parameterDefinitions.map((parameter) => {
    const label = parameter.name.replace(/([A-Z])/g, " $1").replace(/^./, (letter) => letter.toUpperCase());
    const value = parameters[parameter.name] ?? parameter.defaultValue ?? parameter.min ?? "";
    if (parameter.type === "enum") return `<label class="field-label">${label}<select data-indicator-param="${parameter.name}" aria-label="${definition.name} ${label}">${(parameter.values ?? []).map((choice) => `<option value="${choice}" ${String(value) === choice ? "selected" : ""}>${choice}</option>`).join("")}</select></label>`;
    if (parameter.type === "boolean") return `<label class="field-label">${label}<input data-indicator-param="${parameter.name}" aria-label="${definition.name} ${label}" type="checkbox" ${value === true ? "checked" : ""} /></label>`;
    return `<label class="field-label">${label}<input data-indicator-param="${parameter.name}" aria-label="${definition.name} ${label}" type="${parameter.type === "string" ? "text" : "number"}" min="${parameter.min ?? ""}" max="${parameter.max ?? ""}" step="${parameter.type === "integer" ? "1" : "any"}" value="${String(value)}" /></label>`;
  }).join("") || "<small>No parameters</small>"}</div>`;
  host.querySelectorAll("[data-indicator-param]").forEach((control) => control.addEventListener("input", (event) => {
    const name = event.currentTarget.dataset.indicatorParam;
    if (name === undefined) return;
    const current = runtime.indicatorDraft[definition.id] ?? { ...definition.parameters };
    const targetControl = event.currentTarget;
    let value;
    if (targetControl instanceof HTMLInputElement && targetControl.type === "checkbox") value = targetControl.checked;
    else if (targetControl instanceof HTMLInputElement && targetControl.type === "number") value = targetControl.value === "" ? definition.parameters[name] : Number(targetControl.value);
    else value = targetControl.value;
    runtime.indicatorDraft[definition.id] = { ...current, [name]: value };
  }));
  host.querySelector("[data-indicator-pane]")?.addEventListener("change", (event) => { runtime.indicatorDraftPanes[definition.id] = event.currentTarget.value; });
  host.querySelector("[data-indicator-color]")?.addEventListener("input", (event) => { runtime.indicatorDraftColors[definition.id] = event.currentTarget.value; });
  host.querySelector("[data-add-configured-indicator]")?.addEventListener("click", () => addIndicator(definition, runtime.indicatorDraft[definition.id] ?? definition.parameters, runtime.indicatorDraftPanes[definition.id] ?? definition.pane, runtime.indicatorDraftColors[definition.id] ?? definition.color));
}

function openIndicatorDialog() {
  const dialog = $("#indicator-dialog");
  $("#indicator-search").value = "";
  renderIndicatorCategories();
  renderIndicatorDialog();
  dialog.showModal();
  $("#indicator-search").focus();
}

function renderIndicatorCategories() {
  const categories = ["All", ...new Set(INDICATORS.map((item) => item.category))];
  $("#indicator-categories").innerHTML = categories.map((category) => `<button class="indicator-category ${category === runtime.indicatorCategory ? "active" : ""}" data-indicator-category="${category}" type="button">${category}</button>`).join("");
  $$('[data-indicator-category]').forEach((button) => button.addEventListener("click", () => { runtime.indicatorCategory = button.dataset.indicatorCategory; renderIndicatorCategories(); renderIndicatorDialog(); }));
}

function renderChartSettingsPanels() {
  const activeTab = runtime.chartSettingsTab ?? "symbol";
  $$('[data-chart-settings-tab]').forEach((button) => {
    const active = button.dataset.chartSettingsTab === activeTab;
    button.classList.toggle("active", active);
    button.setAttribute("aria-selected", String(active));
  });
  $$('[data-chart-settings-panel]').forEach((panel) => {
    panel.hidden = panel.dataset.chartSettingsPanel !== activeTab;
  });
}

function openSettingsDialog() {
  const info = currentSymbol();
  runtime.chartSettingsTab = "symbol";
  $("#settings-symbol-label").textContent = info.symbol;
  $("#settings-symbol-meta").textContent = `${info.name} · ${info.exchange}`;
  renderFinancialStyleSettings();
  $("#settings-volume-visible").checked = state.volumeVisible;
  $("#up-color").value = state.upColor;
  $("#down-color").value = state.downColor;
  $("#grid-opacity").value = String(state.gridOpacity);
  $("#precision-select").value = String(state.precision);
  $("#settings-scale-mode").value = state.scaleMode;
  $("#settings-timezone").value = state.timezone;
  $("#settings-scale-invert").checked = state.scaleInvert;
  $("#settings-scale-price-only").checked = state.scalePriceChartOnly;
  $("#settings-ui-direction").value = state.uiDirection;
  $("#settings-chart-direction").value = state.chartDirection;
  renderChartSettingsPanels();
  $("#settings-dialog").showModal();
}

function renderFinancialStyleSettings() {
  const host = $("#financial-style-settings");
  if (!(host instanceof HTMLElement)) return;
  const settings = state.experimentalFinancialSettings;
  const number = (label, key, value, min = 0.000001, step = "any") => `<label>${label}<input type="number" data-financial-setting="${key}" min="${min}" step="${step}" value="${value}" /></label>`;
  const checkbox = (label, key, value) => `<label>${label}<input type="checkbox" data-financial-setting="${key}" ${value ? "checked" : ""} /></label>`;
  const definitions = {
    renko: `<span class="settings-panel-badge">EXPERIMENTAL</span><label>Brick sizing<select data-financial-setting="renko.sizeMode"><option value="fixed" ${settings.renko.sizeMode === "fixed" ? "selected" : ""}>Fixed</option><option value="atr" ${settings.renko.sizeMode === "atr" ? "selected" : ""}>ATR</option></select></label>${number("Fixed brick size", "renko.brickSize", settings.renko.brickSize)}${number("ATR period", "renko.atrPeriod", settings.renko.atrPeriod, 1, 1)}<label>Reversal bricks<select data-financial-setting="renko.reversalBricks"><option value="1" ${settings.renko.reversalBricks === 1 ? "selected" : ""}>1</option><option value="2" ${settings.renko.reversalBricks === 2 ? "selected" : ""}>2</option></select></label>${checkbox("Show developing brick", "renko.showDeveloping", settings.renko.showDeveloping)}`,
    kagi: `<span class="settings-panel-badge">EXPERIMENTAL</span>${number("Reversal size", "kagi.reversal", settings.kagi.reversal)}<label>Reversal mode<select data-financial-setting="kagi.reversalMode"><option value="absolute" ${settings.kagi.reversalMode === "absolute" ? "selected" : ""}>Absolute</option><option value="percent" ${settings.kagi.reversalMode === "percent" ? "selected" : ""}>Percent</option></select></label>`,
    "line-break": `<span class="settings-panel-badge">EXPERIMENTAL</span>${number("Lines for reversal", "lineBreak.lineCount", settings.lineBreak.lineCount, 1, 1)}${checkbox("Show developing line", "lineBreak.showDeveloping", settings.lineBreak.showDeveloping)}`,
    "point-and-figure": `<span class="settings-panel-badge">EXPERIMENTAL</span>${number("Box size", "pointAndFigure.boxSize", settings.pointAndFigure.boxSize)}${number("Reversal boxes", "pointAndFigure.reversalBoxes", settings.pointAndFigure.reversalBoxes, 1, 1)}`,
    "range-bars": `<span class="settings-panel-badge">EXPERIMENTAL</span>${number("Range size", "rangeBars.range", settings.rangeBars.range)}${checkbox("Show developing bar", "rangeBars.showDeveloping", settings.rangeBars.showDeveloping)}<small>OHLC path order is deterministic and approximate, not tick exact.</small>`,
  };
  const body = definitions[state.chartType] ?? "";
  host.innerHTML = body === "" ? "" : `<div class="financial-style-settings"><div class="settings-panel-heading"><strong>${escapeHtml(activeChartType().label)} settings</strong><button type="button" class="settings-reset-link" data-reset-financial-settings>Reset</button></div><div class="settings-grid">${body}</div></div>`;
  host.querySelector("[data-reset-financial-settings]")?.addEventListener("click", () => {
    const defaults = DEFAULT_STATE.experimentalFinancialSettings;
    for (const input of host.querySelectorAll("[data-financial-setting]")) {
      const [group, field] = input.dataset.financialSetting.split(".");
      const value = defaults[group]?.[field];
      if (input instanceof HTMLInputElement && input.type === "checkbox") input.checked = value === true;
      else if (input instanceof HTMLInputElement) input.value = String(value ?? "");
      else if (input instanceof HTMLSelectElement) input.value = String(value ?? "");
    }
  });
}

function applySettings() {
  const nextFinancial = clone(state.experimentalFinancialSettings);
  for (const input of $$("[data-financial-setting]")) {
    const [group, field] = input.dataset.financialSetting.split(".");
    if (group === undefined || field === undefined || !(group in nextFinancial)) continue;
    let value = input instanceof HTMLInputElement && input.type === "checkbox" ? input.checked : input instanceof HTMLInputElement ? input.valueAsNumber : input.value;
    if (group === "renko" && field === "reversalBricks") value = Number(value);
    nextFinancial[group][field] = value;
  }
  if (nextFinancial.kagi.reversalMode === "percent" && nextFinancial.kagi.reversal > 100) return toast("Kagi percentage reversal must not exceed 100", "error");
  if (Object.values(nextFinancial).some((item) => typeof item === "object" && Object.values(item).some((value) => typeof value === "number" && !Number.isFinite(value)))) return toast("Financial settings must be finite values", "error");
  state.experimentalFinancialSettings = nextFinancial;
  const activeFinancialSettings = financialSettingsForChartType();
  if (activeFinancialSettings !== null) {
    runtime.financialEngine?.dispose();
    runtime.financialEngine = new FinancialTransformationEngine(activeFinancialSettings);
    runtime.financialEngine.setData(runtime.candles);
    runtime.financialSettingsKey = JSON.stringify(activeFinancialSettings);
    runtime.financialSourceRef = runtime.candles;
  }
  state.volumeVisible = $("#settings-volume-visible").checked;
  state.upColor = $("#up-color").value;
  state.downColor = $("#down-color").value;
  state.gridOpacity = Number($("#grid-opacity").value);
  state.precision = Number($("#precision-select").value);
  state.scaleMode = $("#settings-scale-mode").value;
  state.timezone = $("#settings-timezone").value;
  state.scaleInvert = $("#settings-scale-invert").checked;
  state.scalePriceChartOnly = $("#settings-scale-price-only").checked;
  state.uiDirection = $("#settings-ui-direction").value === "rtl" ? "rtl" : "ltr";
  state.chartDirection = $("#settings-chart-direction").value === "rtl" ? "rtl" : "ltr";
  appShell.dir = state.uiDirection;
  chartHost.dir = "ltr";
  if (runtime.chart !== null) {
    runtime.chart.setOptions({ theme: buildChartTheme(), pricePrecision: state.precision, timeZone: state.timezone, direction: state.chartDirection });
    applyChartType();
    applyScaleToChart();
  }
  $("#timezone-select").value = state.timezone;
  updateSummary();
  scheduleSave();
  toast("Chart settings applied");
}

function openWorkspaceDialog() {
  const list = $("#workspace-list");
  const saved = loadState();
  list.innerHTML = saved === null ? `<div class="empty-panel">No saved workspace exists yet. Save this workspace to create a local snapshot.</div>` : `<div class="workspace-record"><span><strong>Local workspace</strong><small>${saved.state.symbol} · ${saved.state.timeframe} · ${saved.state.theme} theme</small></span><button class="primary-button" data-restore-workspace type="button">Restore</button></div>`;
  $("[data-restore-workspace]")?.addEventListener("click", () => { if (saved === null) return; Object.assign(state, saved.state); $("#workspace-dialog").close(); location.reload(); });
  $("#workspace-dialog").showModal();
}

function removeAllIndicators() {
  if (runtime.chart === null) return;
  const indicators = runtime.chart.serializeWorkspace().indicators;
  indicators.forEach((indicator) => runtime.chart.removeIndicator(indicator.id));
  runtime.indicatorApis.clear();
  syncIndicatorState();
}

function applyTemplate(template) {
  if (runtime.chart === null) return;
  const active = new Set(runtime.chart.serializeWorkspace().indicators.map((item) => item.indicatorId));
  const addIfMissing = (id) => {
    const definition = INDICATORS.find((item) => item.id === id);
    if (definition !== undefined && !active.has(id)) addIndicator(definition);
  };
  if (template === "clean") {
    removeAllIndicators();
    toast("Clean chart template applied");
  } else if (template === "trend-momentum") {
    addIfMissing("SMA");
    addIfMissing("RSI");
    toast("Trend & momentum template applied");
  } else if (template === "volume-trend") {
    addIfMissing("EMA");
    addIfMissing("VWAP");
    state.volumeVisible = true;
    runtime.chart.setSeriesStyle(SERIES.volume, { visible: true });
    toast("Volume & trend template applied");
  }
  closeFloatingMenu();
  renderSidebar();
  scheduleSave();
}

function openFloatingMenu(kind, anchor) {
  closeFloatingMenu();
  const menu = document.createElement("div");
  menu.className = "tool-popover floating-menu";
  menu.dataset.floatingMenu = kind;
  if (kind === "timeframe") menu.innerHTML = TIMEFRAMES.map((item) => `<button type="button" data-menu-timeframe="${item.id}"><span>${item.id}</span><span class="tool-note">${item.label}</span></button>`).join("");
  if (kind === "templates") menu.innerHTML = `<button type="button" data-template="clean"><span>Clean chart</span><span class="tool-note">Reset indicators</span></button><button type="button" data-template="trend-momentum"><span>Trend &amp; momentum</span><span class="tool-note">SMA · RSI</span></button><button type="button" data-template="volume-trend"><span>Volume &amp; trend</span><span class="tool-note">EMA · VWAP</span></button>`;
  if (kind === "more") menu.innerHTML = `<button type="button" data-more-action="workspace">Workspace library</button><button type="button" data-more-action="reset">Reset local workspace</button><button type="button" data-more-action="about">About OpenKline engine</button>`;
  if (kind === "save") menu.innerHTML = `<button type="button" data-save-action="save"><span class="tool-glyph">${icon("save")}</span><span>Save workspace</span><span class="tool-note">Ctrl+S</span></button><button type="button" data-save-action="workspace"><span class="tool-glyph">${icon("sidebar")}</span><span>Workspace library</span></button>`;
  if (kind === "replay") menu.innerHTML = `<div class="replay-menu-status" data-replay-status role="status" aria-live="polite"></div><label class="replay-menu-field">Source position<input aria-label="Replay source position" data-replay-input="seek" type="range" min="0" max="${Math.max(0, runtime.candles.length - 1)}" value="${runtime.replayStatus.currentIndex ?? Math.floor(Math.max(0, runtime.candles.length - 1) * 0.45)}"></label><label class="replay-menu-field">Playback speed<select aria-label="Replay speed" data-replay-input="speed"><option value="0.25">0.25×</option><option value="0.5">0.5×</option><option value="1">1×</option><option value="2">2×</option><option value="5">5×</option><option value="10">10×</option></select></label><div class="replay-menu-actions"><button type="button" data-replay-action="start">Start</button><button type="button" data-replay-action="play"><span class="tool-glyph">${icon("replay")}</span><span>Play / resume</span></button><button type="button" data-replay-action="pause"><span class="tool-glyph">${icon("pause")}</span><span>Pause</span></button><button type="button" data-replay-action="step-backward">Step back</button><button type="button" data-replay-action="step-forward">Step forward</button><button type="button" data-replay-action="reset"><span class="tool-glyph">${icon("repeat")}</span><span>Restart</span></button><button type="button" data-replay-action="exit">Return to live</button></div>`;
  if (kind === "watchlist") { const searchLabel = runtime.watchlistSearchOpen ? "Close search" : "Search watchlist"; const searchIcon = runtime.watchlistSearchOpen ? "close" : "search"; menu.innerHTML = `<button type="button" data-watchlist-menu-action="search"><span class="tool-glyph">${icon(searchIcon)}</span><span>${searchLabel}</span><span class="tool-note">/</span></button><button type="button" data-watchlist-menu-action="add"><span class="tool-glyph">${icon("plus")}</span><span>Add instrument</span></button><button type="button" data-watchlist-menu-action="sort"><span class="tool-glyph">${icon("sort")}</span><span>Sort by symbol</span></button>`; }
  document.body.append(menu);
  const rect = anchor.getBoundingClientRect();
  menu.style.position = "fixed";
  menu.style.maxWidth = "calc(100vw - 16px)";
  menu.style.maxHeight = `calc(100vh - 16px)`;
  menu.style.overflowY = "auto";
  menu.style.overscrollBehavior = "contain";
  const menuBounds = menu.getBoundingClientRect();
  const left = Math.max(8, Math.min(window.innerWidth - menuBounds.width - 8, rect.left));
  const below = rect.bottom + 5;
  const top = below + menuBounds.height <= window.innerHeight - 8
    ? below
    : Math.max(8, rect.top - menuBounds.height - 5);
  menu.style.left = `${left}px`;
  menu.style.top = `${top}px`;
  runtime.openMenu = menu;
  menu.querySelectorAll("[data-menu-timeframe]").forEach((button) => button.addEventListener("click", () => selectTimeframe(button.dataset.menuTimeframe)));
  menu.querySelectorAll("[data-template]").forEach((button) => button.addEventListener("click", () => applyTemplate(button.dataset.template)));
  menu.querySelectorAll("[data-save-action]").forEach((button) => button.addEventListener("click", () => { const action = button.dataset.saveAction; closeFloatingMenu(); if (action === "save") saveState(); else if (action === "workspace") openWorkspaceDialog(); }));
  menu.querySelectorAll("[data-more-action]").forEach((button) => button.addEventListener("click", () => { const action = button.dataset.moreAction; closeFloatingMenu(); if (action === "workspace") openWorkspaceDialog(); else if (action === "reset") resetWorkspace(); else toast("OpenKline canvas engine · deterministic offline provider"); }));
  menu.querySelectorAll("[data-watchlist-menu-action]").forEach((button) => button.addEventListener("click", () => { const action = button.dataset.watchlistMenuAction; closeFloatingMenu(); if (action === "search") { state.sidebarPanel = "watchlist"; state.sidebarOpen = true; runtime.watchlistSearchOpen = !runtime.watchlistSearchOpen; if (!runtime.watchlistSearchOpen) runtime.query = ""; renderSidebar(); if (runtime.watchlistSearchOpen) window.setTimeout(() => $("[data-watchlist-search]")?.focus(), 0); } else if (action === "add") openSymbolDialog(); else if (action === "sort") { state.watchlist = [...state.watchlist].sort(); renderSidebar(); scheduleSave(); toast("Watchlist sorted by symbol"); } }));
  if (kind === "replay") {
    const status = menu.querySelector("[data-replay-status]");
    if (status !== null) status.textContent = replayIsActive() ? `${runtime.replayStatus.state} · source ${runtime.replayStatus.currentIndex === null ? 0 : runtime.replayStatus.currentIndex + 1} / ${runtime.replayStatus.totalBars}${runtime.replayStatus.currentTimestamp === null ? "" : ` · ${formatTime(runtime.replayStatus.currentTimestamp, state.timeframe)}`}` : `${runtime.candles.length} source bars ready`;
    const speed = menu.querySelector("[data-replay-input='speed']");
    if (speed instanceof HTMLSelectElement) speed.value = String(runtime.replayStatus.speed ?? runtime.replaySpeed);
    menu.querySelectorAll("[data-replay-action]").forEach((button) => button.addEventListener("click", () => {
      const action = button.dataset.replayAction;
      const seek = menu.querySelector("[data-replay-input='seek']");
      const index = seek instanceof HTMLInputElement ? Number(seek.value) : Math.floor(Math.max(0, runtime.candles.length - 1) * 0.45);
      closeFloatingMenu();
      if (action === "start") startReplay(index, runtime.replaySpeed);
      else if (action === "play") setReplayPaused(false);
      else if (action === "pause") setReplayPaused(true);
      else if (action === "step-forward") { if (runtime.replayApi === null) startReplay(index, runtime.replaySpeed); runtime.replayApi?.stepForward(); }
      else if (action === "step-backward") { if (runtime.replayApi === null) startReplay(index, runtime.replaySpeed); runtime.replayApi?.stepBackward(); }
      else if (action === "reset") resetReplay();
      else if (action === "exit") exitReplay();
    }));
    const seek = menu.querySelector("[data-replay-input='seek']");
    seek?.addEventListener("change", () => {
      const index = Number(seek.value);
      if (runtime.replayApi === null) startReplay(index, runtime.replaySpeed);
      else runtime.replayApi.seekToBar(index);
    });
    speed?.addEventListener("change", () => {
      runtime.replaySpeed = Number(speed.value);
      runtime.replayApi?.setSpeed(runtime.replaySpeed);
    });
  }
}

function closeFloatingMenu() {
  runtime.openMenu?.remove();
  runtime.openMenu = null;
  $$(".floating-menu").forEach((item) => item.remove());
}

function resetWorkspace() {
  localStorage.removeItem(STORAGE_KEY);
  toast("Local workspace reset; reloading defaults");
  window.setTimeout(() => location.reload(), 250);
}

function setCursorTool(tool) {
  runtime.activeTool = tool;
  runtime.eraseMode = tool === "eraser";
  runtime.chart?.setDrawingCursorMode?.(tool);
  $$("[data-tool],[data-favorite-start-tool]").forEach((button) => button.classList.toggle("active", (button.dataset.tool ?? button.dataset.favoriteStartTool) === tool));
  if (tool === "eraser") toast("Eraser active · click a drawing to remove it");
  else if (tool === "crosshair") toast("Crosshair active");
  else toast("Cursor active");
  renderDevDiagnostics();
}

function cycleMagnetMode() {
  if (runtime.chart === null) return;
  const current = runtime.chart.getDrawingWorkspaceState().snapMode;
  const modes = ["none", "weak", "strong", "indicator"];
  const normalized = current === "visible-ohlc" ? "strong" : current;
  const next = modes[(modes.indexOf(normalized) + 1) % modes.length];
  runtime.chart.setDrawingSnapMode(next);
  syncDrawingWorkspaceControls();
  renderDevDiagnostics();
  toast(snapModeLabel(next));
  scheduleSave();
}

function repeatLastDrawing() {
  if (runtime.lastDrawingTool === null) {
    toast("No drawing tool has been used yet", "error");
    return;
  }
  startDrawing(runtime.lastDrawingTool);
  toast(`Repeating ${runtime.lastDrawingTool.replaceAll("-", " ")}`);
}

function bindChrome() {
  bindSidebarResizer();
  $("#symbol-button").addEventListener("click", openSymbolDialog);
  $("#timeframe-button").addEventListener("click", (event) => openFloatingMenu("timeframe", event.currentTarget));
  $("#indicators-button").addEventListener("click", openIndicatorDialog);
  $("#templates-button").addEventListener("click", (event) => openFloatingMenu("templates", event.currentTarget));
  $("#compare-button").addEventListener("click", () => openSymbolDialog("compare"));
  $("#workspace-menu-button").addEventListener("click", (event) => openFloatingMenu("more", event.currentTarget));
  $("#clear-comparison").addEventListener("click", clearComparison);
  $("#alert-button").addEventListener("click", () => { state.sidebarPanel = "alerts"; state.sidebarOpen = true; updateSidebarVisibility(); renderSidebar(); });
  $("#replay-button").addEventListener("click", (event) => openFloatingMenu("replay", event.currentTarget));
  $("#undo-button").addEventListener("click", () => { runtime.chart?.undoDrawing(); renderSidebar(); toast("Undo"); });
  $("#redo-button").addEventListener("click", () => { runtime.chart?.redoDrawing(); renderSidebar(); toast("Redo"); });
  $("#save-button").addEventListener("click", () => saveState());
  $("#save-menu-button").addEventListener("click", (event) => openFloatingMenu("save", event.currentTarget));
  $("#screenshot-button").addEventListener("click", () => { const canvas = chartHost.querySelector("[data-openkline-synthetic]") ?? chartHost.querySelector("canvas"); if (!(canvas instanceof HTMLCanvasElement)) return; const link = document.createElement("a"); link.download = `${state.symbol}-${state.timeframe}-openkline.png`; link.href = canvas.toDataURL("image/png"); link.click(); toast("Chart image exported"); });
  $("#settings-button").addEventListener("click", openSettingsDialog);
  $("#theme-button").addEventListener("click", () => setTheme(state.theme === "dark" ? "light" : "dark"));
  $("#fullscreen-button").addEventListener("click", () => { if (document.fullscreenElement) document.exitFullscreen(); else appShell.requestFullscreen?.(); });
  $("#more-button").addEventListener("click", (event) => openFloatingMenu("more", event.currentTarget));
  $("#auto-scale-button").addEventListener("click", () => {
    setScale("auto");
    $("#auto-scale-button").classList.add("active");
    toast("Automatic price scale restored; time viewport preserved");
  });
  $("#fit-button").addEventListener("click", () => {
    if (runtime.syntheticChart !== null) runtime.syntheticChart.fitContent(); else runtime.chart?.fitContent();
    toast("All loaded data fitted horizontally and vertically");
  });
  $("#reset-view-button").addEventListener("click", () => {
    if (runtime.syntheticChart !== null) runtime.syntheticChart.fitContent();
    else if (typeof runtime.chart?.resetZoom === "function") runtime.chart.resetZoom();
    else {
      runtime.chart?.resetView();
      runtime.chart?.resetPriceScale();
    }
    toast("Chart viewport, candle spacing, and price scale reset");
  });
  $("#lock-drawings-button").addEventListener("click", lockAllDrawings);
  $("#keep-drawing-button").addEventListener("click", () => { if (runtime.chart === null) return; const active = !runtime.chart.getDrawingWorkspaceState().keepDrawing; runtime.chart.setDrawingKeepActive(active); syncDrawingWorkspaceControls(); toast(active ? "Keep drawing enabled" : "Keep drawing disabled"); scheduleSave(); });
  $("#magnet-button").addEventListener("click", cycleMagnetMode);
  $("#repeat-drawing-button").addEventListener("click", repeatLastDrawing);
  $("#hide-drawings-button").addEventListener("click", hideAllDrawings);
  $("#remove-drawing-button").addEventListener("click", deleteSelectedDrawing);
  $("#sidebar-collapse").addEventListener("click", () => { state.sidebarOpen = false; updateSidebarVisibility(); });
  $("#sidebar-toggle-button").addEventListener("click", () => { state.sidebarOpen = !state.sidebarOpen; updateSidebarVisibility(); });
  $("#go-latest-button").addEventListener("click", () => { runtime.chart?.resetView(); toast("Following latest candle"); });
  $("#bottom-panel-button").addEventListener("click", () => { state.bottomPanelOpen = !state.bottomPanelOpen; $("#bottom-panel").hidden = !state.bottomPanelOpen; if (state.bottomPanelOpen) renderBottomPanel(); scheduleSave(); });
  $("#bottom-panel-close").addEventListener("click", () => { state.bottomPanelOpen = false; $("#bottom-panel").hidden = true; scheduleSave(); });
  $("#scale-button").addEventListener("click", () => { const next = state.scaleMode === "linear" ? "logarithmic" : state.scaleMode === "logarithmic" ? "percentage" : state.scaleMode === "percentage" ? "indexed" : "linear"; setScale(next); });
  $("#timezone-select").addEventListener("change", (event) => { state.timezone = event.target.value; runtime.chart?.setOptions({ timeZone: state.timezone }); updateSummary(); scheduleSave(); });
  $$('[data-range]').forEach((button) => button.addEventListener("click", () => setRange(Number(button.dataset.range))));
  const sidebarTabs = $$(".sidebar-tab[data-panel]");
  const sidebarOrder = sidebarTabs.map((button) => button.dataset.panel).filter(Boolean);
  sidebarTabs.forEach((button, index) => {
    button.addEventListener("click", () => { state.sidebarPanel = button.dataset.panel; state.sidebarOpen = true; updateSidebarVisibility(); renderSidebar(); });
    button.addEventListener("keydown", (event) => {
      const horizontal = window.matchMedia("(max-width: 520px)").matches;
      const rtl = appShell.dir === "rtl";
      const keyDelta = horizontal
        ? event.key === "ArrowRight" ? (rtl ? -1 : 1) : event.key === "ArrowLeft" ? (rtl ? 1 : -1) : 0
        : event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
      const nextIndex = event.key === "Home" ? 0 : event.key === "End" ? sidebarTabs.length - 1 : (index + keyDelta + sidebarTabs.length) % sidebarTabs.length;
      if (keyDelta === 0 && event.key !== "Home" && event.key !== "End") return;
      event.preventDefault();
      sidebarTabs[nextIndex]?.focus();
      sidebarTabs[nextIndex]?.click();
    });
  });
  const sidebarContent = $("#sidebar-content");
  let sidebarSwipeStart = null;
  sidebarContent.addEventListener("pointerdown", (event) => {
    if (!window.matchMedia("(max-width: 520px)").matches || event.pointerType === "mouse") return;
    if (event.target instanceof Element && event.target.closest("button, input, select, textarea, a, [contenteditable='true']")) return;
    sidebarSwipeStart = { x: event.clientX, y: event.clientY };
  }, { passive: true });
  sidebarContent.addEventListener("pointerup", (event) => {
    if (sidebarSwipeStart === null) return;
    const start = sidebarSwipeStart;
    sidebarSwipeStart = null;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.35) return;
    const currentIndex = sidebarOrder.indexOf(state.sidebarPanel);
    const forward = (dx < 0) !== (appShell.dir === "rtl");
    const nextIndex = (currentIndex + (forward ? 1 : -1) + sidebarOrder.length) % sidebarOrder.length;
    sidebarTabs[nextIndex]?.click();
  }, { passive: true });
  sidebarContent.addEventListener("pointercancel", () => { sidebarSwipeStart = null; }, { passive: true });
  $("[data-tool=cursor]").addEventListener("click", () => setCursorTool("cursor"));
  $("[data-tool=crosshair]").addEventListener("click", () => setCursorTool("crosshair"));
  $("[data-tool=demonstration]").addEventListener("click", () => setCursorTool("demonstration"));
  $("[data-tool=magic]").addEventListener("click", () => setCursorTool("magic"));
  $("[data-tool=eraser]").addEventListener("click", () => setCursorTool("eraser"));
  $("#drawing-tool-search")?.addEventListener("input", renderDrawingGroups);
  $("#drawing-groups")?.addEventListener("click", (event) => {
    const favoriteTool = event.target.closest("[data-favorite-start-tool]");
    if (favoriteTool instanceof HTMLElement) {
      event.stopPropagation();
      startDrawing(favoriteTool.dataset.startTool);
      return;
    }
    const button = event.target.closest("[data-group]");
    if (!(button instanceof HTMLElement)) return;
    event.stopPropagation();
    openDrawingMenu(button.dataset.group, button);
  });
  $("#drawing-menu-root")?.addEventListener("click", (event) => {
    const favorite = event.target.closest("[data-favorite-tool]");
    if (favorite instanceof HTMLElement) {
      event.stopPropagation();
      const type = favorite.dataset.favoriteTool;
      if (type === undefined) return;
      const isFavorite = state.favoriteTools.includes(type);
      state.favoriteTools = isFavorite ? state.favoriteTools.filter((item) => item !== type) : [...state.favoriteTools, type];
      favorite.classList.toggle("active", !isFavorite);
      favorite.setAttribute("aria-pressed", String(!isFavorite));
      renderFavoriteRail();
      favorite.setAttribute("aria-label", `${isFavorite ? "Remove" : "Add"} ${type.replaceAll("-", " ")} favorite`);
      favorite.setAttribute("title", `${isFavorite ? "Remove from" : "Add to"} favorites`);
      scheduleSave();
      return;
    }
    const button = event.target.closest("[data-start-tool]");
    if (!(button instanceof HTMLElement)) return;
    event.stopPropagation();
    startDrawing(button.dataset.startTool);
  });

  $("#symbol-search").addEventListener("input", renderSymbolResults);
  $("#indicator-search").addEventListener("input", renderIndicatorDialog);
  $$('[data-chart-settings-tab]').forEach((button) => button.addEventListener("click", () => { runtime.chartSettingsTab = button.dataset.chartSettingsTab ?? "symbol"; renderChartSettingsPanels(); }));
  $("#apply-settings").addEventListener("click", (event) => { event.preventDefault(); applySettings(); $("#settings-dialog").close(); });
  $$('[data-drawing-settings-tab]').forEach((button) => button.addEventListener("click", () => { captureDrawingSettingsDraft(); runtime.drawingSettingsTab = button.dataset.drawingSettingsTab; renderDrawingSettingsBody(); }));
  $("#drawing-settings-body")?.addEventListener("input", () => { captureDrawingSettingsDraft(); previewDrawingSettings(); });
  $("#drawing-settings-body")?.addEventListener("change", () => { captureDrawingSettingsDraft(); previewDrawingSettings(); });
  $("#apply-drawing-settings").addEventListener("click", (event) => { event.preventDefault(); if (applyDrawingSettings()) $("#drawing-settings-dialog").close(); });
  $("#drawing-settings-dialog")?.addEventListener("cancel", () => cancelDrawingSettings());
  $("#drawing-settings-dialog")?.addEventListener("close", () => { if (!runtime.drawingSettingsApplying) cancelDrawingSettings(); runtime.drawingSettingsApplying = false; });
  $("#save-workspace-dialog").addEventListener("click", (event) => { event.preventDefault(); saveState(); $("#workspace-dialog").close(); });
  $("#reset-workspace").addEventListener("click", resetWorkspace);

  chartHost.addEventListener("dblclick", () => {
    const drawing = selectedDrawing();
    if (drawing !== null && runtime.chart?.getDrawingCursorMode?.() === "cursor") openDrawingSettings(drawing.id);
  });

  chartHost.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    const menu = $("#context-menu");
    const canvas = chartHost.querySelector("canvas");
    const pane = runtime.chart?.getPrimaryDrawingPaneBounds();
    const rect = canvas?.getBoundingClientRect();
    const x = rect === undefined ? 0 : event.clientX - rect.left;
    const y = rect === undefined ? 0 : event.clientY - rect.top;
    const priceAxis = pane !== null && pane !== undefined && ((x >= 0 && x < pane.left) || (x > pane.right && x <= pane.chartWidth)) && y >= pane.top && y <= pane.bottom;
    runtime.contextMenuMode = priceAxis ? "price-scale" : "chart";
    const drawing = selectedDrawing();
    $("#context-menu-title").textContent = priceAxis ? "Price scale" : drawing === null ? "Chart actions" : "Drawing actions";
    $("#generic-context-actions").hidden = priceAxis;
    $("#drawing-context-actions").hidden = priceAxis || drawing === null;
    $("#price-scale-context-actions").hidden = !priceAxis;
    updatePriceScaleMenu();
    menu.hidden = false;
    menu.style.left = `${Math.min(window.innerWidth - 225, Math.max(4, event.clientX))}px`;
    menu.style.top = `${Math.min(window.innerHeight - 260, Math.max(4, event.clientY))}px`;
  });
  $$('[data-context-action]').forEach((button) => button.addEventListener("click", () => { const action = button.dataset.contextAction; $("#context-menu").hidden = true; if (action === "fit") runtime.chart?.fitContent(); if (action === "reset") runtime.chart?.resetView(); if (action === "delete") deleteSelectedDrawing(); if (action === "hide") hideAllDrawings(); }));
  $$('[data-drawing-context-action]').forEach((button) => button.addEventListener("click", () => { const drawing = selectedDrawing(); const action = button.dataset.drawingContextAction; $("#context-menu").hidden = true; if (!drawing || !runtime.chart) return; if (action === "settings") openDrawingSettings(drawing.id); else if (action === "clone") runtime.chart.cloneDrawing(drawing.id); else if (action === "copy") runtime.chart.copySelectedDrawings?.(); else if (action === "group") { const groups = runtime.chart.getDrawingGroups?.() ?? []; const id = groups[0]?.id ?? runtime.chart.createDrawingGroup?.("Annotations")?.id; if (id) runtime.chart.groupSelectedDrawings?.(id); } else if (action === "lock") runtime.chart.setDrawingLocked(drawing.id, drawing.style.locked !== true); else if (action === "hide") runtime.chart.setDrawingVisibility(drawing.id, drawing.style.visible === false); renderDrawingToolbar(); renderSidebar(); scheduleSave(); }));
  $$('[data-scale-action]').forEach((button) => button.addEventListener("click", () => {
    const action = button.dataset.scaleAction;
    $("#context-menu").hidden = true;
    if (action === "mode") setScale(button.dataset.scaleMode);
    else if (action === "auto") setScale("auto");
    else if (action === "reset") runtime.chart?.resetPriceScale();
    else if (action === "invert") {
      state.scaleInvert = !state.scaleInvert;
      applyScaleToChart();
      scheduleSave();
    } else if (action === "price-only") {
      state.scalePriceChartOnly = !state.scalePriceChartOnly;
      applyScaleToChart();
      scheduleSave();
    }
  }));
  document.addEventListener("click", (event) => {
    if (runtime.openMenu && !runtime.openMenu.contains(event.target) && !event.target.closest("#timeframe-button,#templates-button,#replay-button,#more-button,#workspace-menu-button,#save-menu-button,[data-watchlist-more],[data-details-more]")) closeFloatingMenu();
    if (runtime.drawingMenu && !runtime.drawingMenu.contains(event.target) && !event.target.closest("#drawing-groups")) closeDrawingMenu();
    if (!event.target.closest("#context-menu")) $("#context-menu").hidden = true;
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") { closeFloatingMenu(); closeDrawingMenu(); $("#context-menu").hidden = true; runtime.chart?.cancelDrawing(); }
    if (event.key === "/" && !["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) { event.preventDefault(); openSymbolDialog(); }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") { event.preventDefault(); saveState(); }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") { event.preventDefault(); runtime.chart?.undoDrawing(); renderSidebar(); }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "y") { event.preventDefault(); runtime.chart?.redoDrawing(); renderSidebar(); }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "d" && !["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) { event.preventDefault(); runtime.chart?.cloneSelectedDrawings?.(); renderSidebar(); renderDrawingToolbar(); scheduleSave(); }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "c" && !["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) { event.preventDefault(); runtime.chart?.copySelectedDrawings?.(); toast("Selected drawings copied"); }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "v" && !["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) { event.preventDefault(); runtime.chart?.pasteCopiedDrawings?.(); renderSidebar(); renderDrawingToolbar(); scheduleSave(); }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "a" && !["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) { event.preventDefault(); runtime.chart?.selectAllDrawings?.(); renderSidebar(); renderDrawingToolbar(); }
    if ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.key.toLowerCase() === "g" && !["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) { event.preventDefault(); const groups = runtime.chart?.getDrawingGroups?.() ?? []; const id = groups[0]?.id ?? runtime.chart?.createDrawingGroup?.("Annotations")?.id; if (id) runtime.chart?.groupSelectedDrawings?.(id); renderSidebar(); scheduleSave(); }
    if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === "g" && !["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) { event.preventDefault(); runtime.chart?.ungroupSelectedDrawings?.(); renderSidebar(); scheduleSave(); }
    const target = event.target instanceof Element ? event.target : null;
    const typingTarget = target !== null && target.closest("input,textarea,select,[contenteditable='true'],[role='textbox'],[role='searchbox']") !== null;
    const controlTarget = target !== null && target.closest("button,[role='button'],[role='menuitem'],[data-chart-style-selector]") !== null;
    if (replayIsActive() && !typingTarget && !$("dialog[open]") && !event.ctrlKey && !event.metaKey && !event.altKey) {
      if (event.key === "ArrowRight") { event.preventDefault(); runtime.replayApi?.stepForward(); }
      else if (event.key === "ArrowLeft") { event.preventDefault(); runtime.replayApi?.stepBackward(); }
      else if (event.key === " ") { event.preventDefault(); setReplayPaused(runtime.replayStatus.state === "playing"); }
      else if (event.key === "Escape") { event.preventDefault(); exitReplay(); }
    }
    if (event.key === "Delete" && !typingTarget && !controlTarget) deleteSelectedDrawing();
  });
}

function updateSidebarVisibility() {
  const sidebar = $("#right-sidebar");
  const mobile = window.matchMedia("(max-width: 820px)").matches;
  $(".sidebar-tabs").setAttribute("aria-orientation", window.matchMedia("(max-width: 520px)").matches ? "horizontal" : "vertical");
  applySidebarWidth();
  sidebar.classList.toggle("collapsed", !state.sidebarOpen && !mobile);
  sidebar.classList.toggle("mobile-open", state.sidebarOpen && mobile);
  const collapse = $("#sidebar-collapse");
  if (collapse instanceof HTMLElement) collapse.innerHTML = icon(mobile ? "close" : state.sidebarOpen ? "chevronRight" : "chevronLeft");
  $("#bottom-panel").hidden = !state.bottomPanelOpen;
  scheduleSave();
}

function bootstrap() {
  const saved = loadState();
  if (saved !== null) Object.assign(state, saved.state);
  if (saved === null && window.matchMedia("(max-width: 820px)").matches) state.sidebarOpen = false;
  const tokenStyle = document.createElement("style");
  tokenStyle.dataset.openklineTokens = "";
  tokenStyle.textContent = designSystemTokenCss + designSystemComponentCss + iconRegistryCss;
  document.head.append(tokenStyle);
  installDesignTheme(document.documentElement, state.theme);
  appShell.dir = state.uiDirection;
  chartHost.dir = "ltr";
  applySidebarWidth();
  const diagnostics = $("#dev-diagnostic");
  if (diagnostics instanceof HTMLElement && new URLSearchParams(window.location.search).get("diagnostics") !== "1") diagnostics.hidden = true;
  renderStaticIcons();
  bindChrome();
  initializeChart(saved?.chart ?? null);
  initializeChartStyleSelector();
  updateSidebarVisibility();
  $("#bottom-panel").hidden = !state.bottomPanelOpen;
  if (state.bottomPanelOpen) renderBottomPanel();
  window.addEventListener("resize", updateSidebarVisibility);
  window.addEventListener("beforeunload", () => {
    runtime.unsubscribe?.forEach((unsubscribe) => unsubscribe());
    window.clearInterval(runtime.streamTimer);
    window.clearTimeout(runtime.saveTimer);
    saveState(false);
    const chart = runtime.chart;
    runtime.chart = null;
    runtime.chartStyleSelector?.destroy();
    runtime.chartStyleSelector = null;
    disposeSyntheticChartType();
    chart?.destroy();
  });
  document.documentElement.dataset.workbenchReady = "true";
}

bootstrap();
