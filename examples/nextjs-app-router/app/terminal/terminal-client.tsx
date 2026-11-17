"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FinancialChart } from "@openkline/react";
import type { AlertDefinition, Candle, Chart, CrosshairMoveEvent, ReplayApi, VolumePoint } from "openkline";
import styles from "./terminal.module.css";

type ThemeName = "dark" | "light";
type Timeframe = "5m" | "15m" | "1h" | "4h" | "1D";
type ChartType = "candles" | "ohlc" | "hollow" | "heikin" | "line" | "area" | "baseline";
type DockTab = "script" | "strategy" | "replay" | "paper" | "analytics";
type SidebarTab = "watchlist" | "details" | "alerts";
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

const STORAGE_KEY = "openkline-terminal-workspace-v1";
const DEFAULT_SYMBOL = "BTC-USD";
const DEFAULT_TIMEFRAME: Timeframe = "1h";
const SYMBOLS = [
  { symbol: "BTC-USD", name: "Bitcoin", exchange: "Demo Crypto", category: "Crypto", base: 64_200 },
  { symbol: "ETH-USD", name: "Ether", exchange: "Demo Crypto", category: "Crypto", base: 3_420 },
  { symbol: "SOL-USD", name: "Solana", exchange: "Demo Crypto", category: "Crypto", base: 148 },
  { symbol: "AAPL", name: "Apple Inc.", exchange: "NASDAQ", category: "Equity", base: 192 },
  { symbol: "NVDA", name: "NVIDIA Corp.", exchange: "NASDAQ", category: "Equity", base: 136 },
  { symbol: "EURUSD", name: "Euro / U.S. Dollar", exchange: "Demo FX", category: "FX", base: 1.084 },
] as const;

const TIMEFRAMES: ReadonlyArray<readonly [Timeframe, string]> = [
  ["5m", "5 minutes"],
  ["15m", "15 minutes"],
  ["1h", "1 hour"],
  ["4h", "4 hours"],
  ["1D", "1 day"],
];

const INDICATORS = [
  { id: "SMA", label: "Simple Moving Average", short: "SMA 20", pane: "main", parameters: { period: 20 } },
  { id: "EMA", label: "Exponential Moving Average", short: "EMA 20", pane: "main", parameters: { period: 20 } },
  { id: "RSI", label: "Relative Strength Index", short: "RSI 14", pane: "new", parameters: { period: 14 } },
  { id: "MACD", label: "Moving Average Convergence Divergence", short: "MACD", pane: "new", parameters: { fastPeriod: 12, slowPeriod: 26, signalPeriod: 9 } },
  { id: "BOLLINGER_BANDS", label: "Bollinger Bands", short: "BB 20", pane: "main", parameters: { period: 20, standardDeviations: 2 } },
  { id: "VWAP", label: "Volume Weighted Average Price", short: "VWAP", pane: "main", parameters: { session: "utc-day" } },
] as const;

const DRAWING_TOOLS = [
  { id: "cursor", label: "Cursor", glyph: "＋", description: "Crosshair cursor" },
  { id: "trend-line", label: "Trend line", glyph: "╱", description: "Draw a trend line" },
  { id: "horizontal-line", label: "Horizontal line", glyph: "―", description: "Draw a horizontal level" },
  { id: "vertical-line", label: "Vertical line", glyph: "│", description: "Draw a vertical marker" },
  { id: "ray", label: "Ray", glyph: "↗", description: "Draw a ray" },
  { id: "rectangle", label: "Rectangle", glyph: "▱", description: "Draw a rectangle" },
  { id: "fibonacci-retracement", label: "Fibonacci retracement", glyph: "F", description: "Draw Fibonacci retracement" },
  { id: "fibonacci-extension", label: "Fibonacci extension", glyph: "F+", description: "Draw Fibonacci extension" },
  { id: "parallel-channel", label: "Parallel channel", glyph: "▱", description: "Draw a parallel channel" },
  { id: "text", label: "Text annotation", glyph: "T", description: "Place a text annotation" },
  { id: "price-range", label: "Price range", glyph: "↕", description: "Measure a price range" },
  { id: "date-range", label: "Date range", glyph: "↔", description: "Measure a date range" },
  { id: "long-position", label: "Long position", glyph: "L", description: "Mark a simulated long position" },
  { id: "short-position", label: "Short position", glyph: "S", description: "Mark a simulated short position" },
] as const;

const CHART_SERIES_IDS = ["terminal-price", "terminal-ohlc", "terminal-hollow", "terminal-heikin", "terminal-line", "terminal-area", "terminal-baseline"] as const;

function timeframeMilliseconds(timeframe: Timeframe): number {
  return { "5m": 5 * 60_000, "15m": 15 * 60_000, "1h": 60 * 60_000, "4h": 4 * 60 * 60_000, "1D": 24 * 60 * 60_000 }[timeframe];
}

function symbolInfo(symbol: string) {
  return SYMBOLS.find((item) => item.symbol === symbol) ?? SYMBOLS[0]!;
}

function buildCandles(symbol: string, timeframe: Timeframe): Candle[] {
  const info = symbolInfo(symbol);
  const interval = timeframeMilliseconds(timeframe);
  const seed = [...symbol].reduce((total, character) => total + character.charCodeAt(0), 0);
  const start = Date.UTC(2026, 1, 1) - interval * 239;
  const volatility = info.base * (info.category === "FX" ? 0.0016 : info.category === "Equity" ? 0.007 : 0.012);
  return Array.from({ length: 240 }, (_, index) => {
    const cycle = Math.sin((index + seed) / 12) * volatility;
    const secondary = Math.cos((index + seed) / 4.8) * volatility * 0.34;
    const trend = index * info.base * 0.00022;
    const close = info.base + cycle + secondary + trend;
    const open = close - Math.sin((index + seed) / 2.7) * volatility * 0.42;
    const spread = volatility * (0.55 + ((index + seed) % 6) * 0.11);
    return {
      time: start + index * interval,
      open,
      high: Math.max(open, close) + spread,
      low: Math.min(open, close) - spread,
      close,
      volume: Math.round((90 + ((index * 19 + seed) % 160)) * (info.category === "Equity" ? 120 : 16)),
    };
  });
}

function linePoints(candles: readonly Candle[]) {
  return candles.map((candle) => ({ time: candle.time, value: candle.close }));
}

function volumePoints(candles: readonly Candle[]): VolumePoint[] {
  return candles.map((candle) => ({
    time: candle.time,
    value: candle.volume ?? 0,
    color: candle.close >= candle.open ? "#22c55e99" : "#ef444499",
  }));
}

function formatPrice(value: number, symbol: string): string {
  const maximumFractionDigits = symbol === "EURUSD" ? 4 : value < 10 ? 3 : 2;
  return value.toLocaleString("en-US", { minimumFractionDigits: maximumFractionDigits, maximumFractionDigits });
}

function quoteFor(symbol: string) {
  const info = symbolInfo(symbol);
  const seed = [...symbol].reduce((total, character) => total + character.charCodeAt(0), 0);
  const last = info.base + Math.sin(seed) * info.base * 0.004;
  const change = Math.cos(seed / 3) * info.base * 0.012;
  return { last, change, percent: (change / (last - change)) * 100 };
}

function indicatorId(indicator: string): string {
  return `terminal-indicator-${indicator.toLowerCase()}`;
}

function indicatorDefinition(indicator: string) {
  return INDICATORS.find((item) => item.id === indicator);
}

export default function TerminalClient() {
  const rootRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<Chart | null>(null);
  const seriesRef = useRef<TerminalSeries>({});
  const replayRef = useRef<ReplayApi | null>(null);
  const unsubscribeRef = useRef<(() => void)[]>([]);
  const [symbol, setSymbol] = useState(DEFAULT_SYMBOL);
  const [timeframe, setTimeframe] = useState<Timeframe>(DEFAULT_TIMEFRAME);
  const [chartType, setChartType] = useState<ChartType>("candles");
  const [theme, setTheme] = useState<ThemeName>("dark");
  const [menu, setMenu] = useState<MenuName>(null);
  const [symbolQuery, setSymbolQuery] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>("watchlist");
  const [watchlistQuery, setWatchlistQuery] = useState("");
  const [dockOpen, setDockOpen] = useState(false);
  const [dockTab, setDockTab] = useState<DockTab>("analytics");
  const [layout, setLayout] = useState<"1" | "2" | "4">("1");
  const [drawingsExpanded, setDrawingsExpanded] = useState(false);
  const [activeTool, setActiveTool] = useState<string | null>(null);
  const [selectedDrawing, setSelectedDrawing] = useState<string | null>(null);
  const [enabledIndicators, setEnabledIndicators] = useState<string[]>(["SMA", "RSI"]);
  const [volumeVisible, setVolumeVisible] = useState(true);
  const [chartReady, setChartReady] = useState(false);
  const [crosshair, setCrosshair] = useState<CrosshairMoveEvent | null>(null);
  const [notice, setNotice] = useState("Simulated data · OpenKline engine ready");
  const [alerts, setAlerts] = useState<AlertDefinition[]>([]);
  const [alertThreshold, setAlertThreshold] = useState(0);
  const [script, setScript] = useState('indicator("Terminal EMA")\nplot(ta.ema(close, 21), title="EMA 21", color="#5b8cff")');
  const [paperPosition, setPaperPosition] = useState(0);
  const [paperCash, setPaperCash] = useState(100_000);
  const [paperOrder, setPaperOrder] = useState("No simulated orders yet");
  const [replayStatus, setReplayStatus] = useState("Idle");
  const [strategyStatus, setStrategyStatus] = useState("Ready to run deterministic sample");
  const [analytics, setAnalytics] = useState("Chart analytics are derived from local OHLCV sample data.");

  const info = symbolInfo(symbol);
  const quote = quoteFor(symbol);
  const candles = useMemo(() => buildCandles(symbol, timeframe), [symbol, timeframe]);
  const filteredSymbols = useMemo(() => {
    const query = symbolQuery.trim().toLowerCase();
    return SYMBOLS.filter((item) => query === "" || `${item.symbol} ${item.name} ${item.exchange}`.toLowerCase().includes(query));
  }, [symbolQuery]);
  const watchlistSymbols = useMemo(() => {
    const query = watchlistQuery.trim().toLowerCase();
    return SYMBOLS.filter((item) => query === "" || `${item.symbol} ${item.name}`.toLowerCase().includes(query));
  }, [watchlistQuery]);

  const refreshAlerts = useCallback((chart: Chart | null = chartRef.current): void => {
    if (chart === null) return;
    setAlerts(chart.getAlerts());
  }, []);

  const initializeChart = useCallback((chart: Chart): void => {
    chartRef.current = chart;
    const price = chart.addCandlestickSeries({ id: "terminal-price", title: "BTC-USD", style: { upColor: "#22c55e", downColor: "#ef4444" } });
    const ohlc = chart.addOhlcSeries({ id: "terminal-ohlc", title: "OHLC", style: { upColor: "#22c55e", downColor: "#ef4444", visible: false } });
    const hollow = chart.addHollowCandlestickSeries({ id: "terminal-hollow", title: "Hollow candles", style: { upColor: "#22c55e", downColor: "#ef4444", hollowUpColor: "#22c55e", visible: false } });
    const heikin = chart.addHeikinAshiSeries({ id: "terminal-heikin", title: "Heikin-Ashi", style: { upColor: "#5b8cff", downColor: "#f16a8a", visible: false } });
    const line = chart.addLineSeries({ id: "terminal-line", title: "Close", style: { color: "#5b8cff", lineWidth: 2, visible: false } });
    const area = chart.addAreaSeries({ id: "terminal-area", title: "Close area", style: { color: "#8aa9ff", fillColor: "#5b8cff", fillOpacity: 0.18, visible: false } });
    const baseline = chart.addBaselineSeries({ id: "terminal-baseline", title: "Baseline", style: { baseline: buildCandles(DEFAULT_SYMBOL, DEFAULT_TIMEFRAME)[0]?.close ?? 0, aboveColor: "#22c55e", belowColor: "#ef4444", visible: false } });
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
    seriesRef.current.price?.setData(initialData);
    seriesRef.current.ohlc?.setData(initialData);
    seriesRef.current.hollow?.setData(initialData);
    seriesRef.current.heikin?.setData(initialData);
    seriesRef.current.line?.setData(linePoints(initialData));
    seriesRef.current.area?.setData(linePoints(initialData));
    seriesRef.current.baseline?.setData(linePoints(initialData));
    seriesRef.current.volume?.setData(volumePoints(initialData));
    for (const definition of INDICATORS.filter((item) => item.id === "SMA" || item.id === "RSI")) {
      try { chart.addIndicator(definition.id, { id: indicatorId(definition.id), pane: definition.pane, parameters: { ...definition.parameters } }); } catch { /* The deterministic default remains usable if a registry changes. */ }
    }
    const cleanup = [
      chart.subscribe("toolActivation", (event) => setActiveTool(event.active ? event.type : null)),
      chart.subscribe("drawingSelection", (event) => setSelectedDrawing(event.id)),
      chart.subscribe("indicatorChange", () => setEnabledIndicators(chart.serializeWorkspace().indicators.filter((item) => item.script === undefined).map((item) => item.indicatorId))),
      chart.subscribe("dataUpdated", () => setChartReady(true)),
    ];
    unsubscribeRef.current = cleanup;
    refreshAlerts(chart);
    setChartReady(true);
  }, [refreshAlerts]);

  useEffect(() => () => {
    for (const unsubscribe of unsubscribeRef.current) unsubscribe();
    unsubscribeRef.current = [];
    replayRef.current?.dispose();
    replayRef.current = null;
  }, []);

  useEffect(() => {
    if (window.innerWidth <= 820) setSidebarOpen(false);
  }, []);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chartReady || chart === null) return;
    const next = buildCandles(symbol, timeframe);
    seriesRef.current.price?.setData(next);
    seriesRef.current.ohlc?.setData(next);
    seriesRef.current.hollow?.setData(next);
    seriesRef.current.heikin?.setData(next);
    seriesRef.current.line?.setData(linePoints(next));
    seriesRef.current.area?.setData(linePoints(next));
    seriesRef.current.baseline?.setData(linePoints(next));
    seriesRef.current.volume?.setData(volumePoints(next));
    chart.setSeriesStyle("terminal-baseline", { baseline: next[0]?.close ?? 0 });
    chart.resetView();
    chart.setPriceScaleOptions({ autoScale: true });
    setCrosshair(null);
    setNotice(`${symbol} · ${timeframe} · deterministic sample data`);
  }, [chartReady, symbol, timeframe]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chartReady || chart === null) return;
    const visibility: Record<string, boolean> = {
      "terminal-price": chartType === "candles",
      "terminal-ohlc": chartType === "ohlc",
      "terminal-hollow": chartType === "hollow",
      "terminal-heikin": chartType === "heikin",
      "terminal-line": chartType === "line",
      "terminal-area": chartType === "area",
      "terminal-baseline": chartType === "baseline",
    };
    for (const id of CHART_SERIES_IDS) chart.setSeriesStyle(id, { visible: visibility[id] });
    setNotice(`${chartType === "candles" ? "Candlesticks" : chartType} view enabled`);
  }, [chartReady, chartType]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chartReady || chart === null) return;
    chart.setSeriesStyle("terminal-volume", { visible: volumeVisible });
  }, [chartReady, volumeVisible]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        setMenu(null);
        setDrawingsExpanded(false);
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
  });

  const saveWorkspace = useCallback((): void => {
    const chart = chartRef.current;
    if (chart === null) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(chart.serializeWorkspace({ symbol, timeframe })));
      setNotice("Workspace saved locally · Ctrl/Cmd+S");
    } catch (error) {
      setNotice(`Workspace save unavailable: ${error instanceof Error ? error.message : String(error)}`);
    }
  }, [symbol, timeframe]);

  const restoreWorkspace = useCallback((): void => {
    const chart = chartRef.current;
    if (chart === null) return;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw === null) {
        setNotice("No saved terminal workspace found");
        return;
      }
      chart.restoreWorkspace(JSON.parse(raw));
      refreshAlerts(chart);
      setNotice("Saved workspace restored");
    } catch (error) {
      setNotice(`Could not restore workspace: ${error instanceof Error ? error.message : String(error)}`);
    }
  }, [refreshAlerts]);

  const toggleIndicator = useCallback((indicator: string): void => {
    const chart = chartRef.current;
    const definition = indicatorDefinition(indicator);
    if (chart === null || definition === undefined) return;
    const id = indicatorId(indicator);
    try {
      if (enabledIndicators.includes(indicator)) {
        chart.removeIndicator(id);
        setEnabledIndicators((current) => current.filter((item) => item !== indicator));
        setNotice(`${definition.short} removed`);
      } else {
        chart.addIndicator(definition.id, { id, pane: definition.pane, parameters: { ...definition.parameters } });
        setEnabledIndicators((current) => [...current, indicator]);
        setNotice(`${definition.short} added to ${definition.pane === "main" ? "price pane" : "new pane"}`);
      }
    } catch (error) {
      setNotice(`Indicator action failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }, [enabledIndicators]);

  const activateDrawing = useCallback((tool: string): void => {
    const chart = chartRef.current;
    if (chart === null) return;
    if (tool === "cursor") {
      setActiveTool(null);
      setNotice("Cursor active · wheel zoom and pointer pan remain enabled");
      return;
    }
    try {
      chart.startDrawing(tool, { snap: "visible-ohlc" });
      setNotice(`${DRAWING_TOOLS.find((item) => item.id === tool)?.label ?? tool} active · click the chart to place anchors`);
    } catch (error) {
      setNotice(`Drawing tool unavailable: ${error instanceof Error ? error.message : String(error)}`);
    }
  }, []);

  const removeSelectedDrawing = useCallback((): void => {
    const chart = chartRef.current;
    const selected = chart?.getSelectedDrawingId();
    if (chart === null || chart === undefined || selected === null || selected === undefined) {
      setNotice("Select a drawing before deleting it");
      return;
    }
    chart.removeDrawing(selected);
    setNotice("Selected drawing deleted");
  }, []);

  const toggleReplay = useCallback((): void => {
    const chart = chartRef.current;
    if (chart === null) return;
    const existing = replayRef.current;
    if (existing !== null) {
      try { existing.exit(); } catch { /* The controller may already be idle. */ }
      existing.dispose();
      replayRef.current = null;
      setReplayStatus("Idle");
      setNotice("Replay exited · full sample history restored");
      return;
    }
    try {
      const source = chart.getData();
      const replay = chart.createReplay({ source, startAt: source[Math.floor(source.length * 0.45)]!.time, speed: 2 });
      replayRef.current = replay;
      replay.subscribe((status) => setReplayStatus(status.state === "playing" ? "Running" : status.state));
      replay.start();
      setDockTab("replay");
      setDockOpen(true);
      setNotice("Replay running · simulated historical playback");
    } catch (error) {
      setNotice(`Replay unavailable: ${error instanceof Error ? error.message : String(error)}`);
    }
  }, []);

  const createAlert = useCallback((): void => {
    const chart = chartRef.current;
    const value = alertThreshold > 0 ? alertThreshold : quote.last * 1.015;
    if (chart === null) return;
    const definition: AlertDefinition = {
      id: `terminal-alert-${Date.now()}`,
      name: `${symbol} above ${formatPrice(value, symbol)}`,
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
  }, [alertThreshold, quote.last, refreshAlerts, symbol, timeframe]);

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

  const toggleFullscreen = useCallback((): void => {
    const element = rootRef.current;
    if (element === null) return;
    if (document.fullscreenElement !== null) void document.exitFullscreen();
    else if (element.requestFullscreen !== undefined) void element.requestFullscreen();
    else setNotice("Fullscreen is unavailable in this browser");
  }, []);

  const runStrategy = (): void => {
    setStrategyStatus("Running deterministic sample strategy…");
    window.setTimeout(() => setStrategyStatus("Complete · +18.4% return · 42 trades · simulated"), 350);
  };

  const submitPaperOrder = (side: "buy" | "sell"): void => {
    const quantity = 0.1;
    const value = quote.last * quantity;
    if (side === "buy") {
      setPaperPosition((current) => current + quantity);
      setPaperCash((current) => current - value);
    } else {
      setPaperPosition((current) => current - quantity);
      setPaperCash((current) => current + value);
    }
    setPaperOrder(`${side.toUpperCase()} ${quantity.toFixed(2)} ${symbol} @ ${formatPrice(quote.last, symbol)} · simulated`);
  };

  const crosshairValue = crosshair?.series.find((item) => item.id === "terminal-price")?.value;
  const crosshairCandle = crosshairValue !== null && crosshairValue !== undefined && "open" in crosshairValue ? crosshairValue : undefined;
  const chartValue = crosshair?.price ?? quote.last;
  const chartTime = crosshair?.time === null || crosshair?.time === undefined ? "Live sample" : new Date(crosshair.time).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
  const currentChangePositive = quote.change >= 0;

  return (
    <main ref={rootRef} className={styles.terminal} data-theme={theme} data-layout={layout}>
      <header className={styles.topbar}>
        <a className={styles.brand} href="/" aria-label="OpenKline Terminal home">
          <span className={styles.brandMark}>OK</span>
          <span><strong>OpenKline</strong><small>TERMINAL</small></span>
        </a>

        <div className={styles.symbolControl}>
          <button type="button" className={styles.symbolButton} aria-label="Open symbol search" aria-expanded={menu === "symbol"} onClick={() => setMenu(menu === "symbol" ? null : "symbol")}>
            <span className={styles.symbolDot} />
            <span><strong>{symbol}</strong><small>{info.exchange}</small></span>
            <span className={styles.chevron}>⌄</span>
          </button>
          {menu === "symbol" ? <div className={styles.popover} role="dialog" aria-label="Symbol search">
            <label className={styles.searchField}><span>⌕</span><input autoFocus aria-label="Search symbols" placeholder="Search symbols" value={symbolQuery} onChange={(event) => setSymbolQuery(event.target.value)} /></label>
            <div className={styles.popoverHint}>Demo instruments · prices are simulated</div>
            <div className={styles.symbolResults}>{filteredSymbols.map((item) => <button type="button" key={item.symbol} className={item.symbol === symbol ? styles.selectedResult : ""} onClick={() => { setSymbol(item.symbol); setSymbolQuery(""); setMenu(null); }}><span><strong>{item.symbol}</strong><small>{item.name}</small></span><span className={styles.resultExchange}>{item.exchange}</span></button>)}</div>
          </div> : null}
        </div>

        <div className={styles.toolbarGroup} aria-label="Chart controls">
          <label className={styles.compactSelect}><span>Interval</span><select aria-label="Terminal timeframe" value={timeframe} onChange={(event) => setTimeframe(event.target.value as Timeframe)}>{TIMEFRAMES.map(([value, label]) => <option key={value} value={value}>{value.toUpperCase()} · {label}</option>)}</select></label>
          <label className={styles.compactSelect}><span>Chart</span><select aria-label="Chart type" value={chartType} onChange={(event) => setChartType(event.target.value as ChartType)}>{([["candles", "Candles"], ["ohlc", "OHLC"], ["hollow", "Hollow candles"], ["heikin", "Heikin-Ashi"], ["line", "Line"], ["area", "Area"], ["baseline", "Baseline"]] as const).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <div className={styles.menuAnchor}><button type="button" className={styles.toolbarButton} aria-label="Indicators" aria-expanded={menu === "indicators"} onClick={() => setMenu(menu === "indicators" ? null : "indicators")}><span>◒</span><span>Indicators</span></button>{menu === "indicators" ? <div className={`${styles.popover} ${styles.indicatorPopover}`} role="dialog" aria-label="Indicators menu"><strong>Indicators</strong><small>Toggle overlays and panes</small>{INDICATORS.map((item) => <button type="button" key={item.id} className={styles.checkRow} aria-pressed={enabledIndicators.includes(item.id)} onClick={() => toggleIndicator(item.id)}><span className={enabledIndicators.includes(item.id) ? styles.checkboxOn : styles.checkbox}>✓</span><span>{item.label}<small>{item.short} · {item.pane === "main" ? "overlay" : "new pane"}</small></span></button>)}</div> : null}</div>
          <button type="button" className={`${styles.toolbarButton} ${volumeVisible ? styles.activeButton : ""}`} aria-label="Toggle volume" aria-pressed={volumeVisible} onClick={() => { setVolumeVisible((current) => !current); setNotice(`Volume pane ${volumeVisible ? "hidden" : "visible"}`); }}><span>▥</span><span>Volume</span></button>
          <button type="button" className={styles.toolbarButton} aria-label="Chart settings" onClick={() => { setSidebarTab("details"); setSidebarOpen(true); }}><span>⚙</span><span>Settings</span></button>
          <button type="button" className={styles.toolbarButton} aria-label="Create alert" onClick={() => { setSidebarTab("alerts"); setSidebarOpen(true); }}><span>⌁</span><span>Alert</span></button>
          <button type="button" className={`${styles.toolbarButton} ${replayRef.current !== null ? styles.activeButton : ""}`} aria-label="Toggle market replay" onClick={toggleReplay}><span>▶</span><span>Replay</span></button>
        </div>

        <div className={styles.toolbarActions}>
          <button type="button" className={styles.iconButton} title="Undo drawing" aria-label="Undo drawing" onClick={() => chartRef.current?.undoDrawing()}>↶</button>
          <button type="button" className={styles.iconButton} title="Redo drawing" aria-label="Redo drawing" onClick={() => chartRef.current?.redoDrawing()}>↷</button>
          <div className={styles.menuAnchor}><button type="button" className={styles.iconButton} title="Chart layout" aria-label="Chart layout" aria-expanded={menu === "layout"} onClick={() => setMenu(menu === "layout" ? null : "layout")}>▦</button>{menu === "layout" ? <div className={`${styles.popover} ${styles.layoutPopover}`} role="dialog" aria-label="Chart layout menu"><strong>Chart layout</strong>{(["1", "2", "4"] as const).map((value) => <button type="button" key={value} className={layout === value ? styles.selectedResult : ""} onClick={() => { setLayout(value); setMenu(null); setNotice(value === "1" ? "Single chart layout active" : `${value}-up layout selected · synchronized multi-chart editing is available in Studio`); }}>{value === "1" ? "Single chart" : `${value}-up layout · Studio handoff`}</button>)}</div> : null}</div>
          <button type="button" className={styles.iconButton} title="Save workspace" aria-label="Save workspace" onClick={saveWorkspace}>▣</button>
          <button type="button" className={styles.iconButton} title="Restore workspace" aria-label="Restore workspace" onClick={restoreWorkspace}>⟳</button>
          <button type="button" className={styles.iconButton} title="Toggle theme" aria-label="Toggle theme" onClick={() => setTheme((current) => current === "dark" ? "light" : "dark")}>{theme === "dark" ? "☼" : "☾"}</button>
          <button type="button" className={styles.iconButton} title="Fullscreen" aria-label="Fullscreen" onClick={toggleFullscreen}>⛶</button>
        </div>
      </header>

      <div className={styles.workspace}>
        <aside className={styles.drawingToolbar} aria-label="Drawing toolbar">
          <div className={styles.toolRailLabel}>TOOLS</div>
          {DRAWING_TOOLS.slice(0, drawingsExpanded ? DRAWING_TOOLS.length : 7).map((tool) => <button type="button" key={tool.id} className={`${styles.toolButton} ${activeTool === tool.id ? styles.toolActive : ""}`} data-drawing-tool={tool.id} aria-label={tool.label} aria-pressed={activeTool === tool.id} title={tool.description} onClick={() => activateDrawing(tool.id)}><span>{tool.glyph}</span></button>)}
          <button type="button" className={styles.toolButton} aria-label={drawingsExpanded ? "Collapse drawing tools" : "More drawing tools"} aria-expanded={drawingsExpanded} onClick={() => setDrawingsExpanded((current) => !current)}><span>{drawingsExpanded ? "⌃" : "⋮"}</span></button>
          <div className={styles.toolDivider} />
          <button type="button" className={styles.toolButton} aria-label="Delete selected drawing" title="Delete selected drawing" onClick={removeSelectedDrawing}><span>⌫</span></button>
          <span className={styles.toolStatus} title={selectedDrawing === null ? "No selected drawing" : selectedDrawing}>{selectedDrawing === null ? "·" : "●"}</span>
        </aside>

        <section className={styles.chartWorkspace} aria-label="OpenKline terminal chart workspace" data-terminal-chart>
          <div className={styles.chartHeader}>
            <div className={styles.instrumentHeading}><span className={styles.instrumentIcon}>{info.category === "Equity" ? "▥" : info.category === "FX" ? "◎" : "₿"}</span><div><h1>{symbol} <span>·</span> {timeframe.toUpperCase()}</h1><p>{info.name} <span>·</span> {info.exchange} <span className={styles.demoBadge}>SIMULATED</span></p></div></div>
            <div className={styles.ohlcLegend} aria-live="polite"><span>O <strong>{formatPrice((crosshairCandle?.open ?? candles.at(-1)?.open ?? quote.last), symbol)}</strong></span><span>H <strong>{formatPrice((crosshairCandle?.high ?? candles.at(-1)?.high ?? quote.last), symbol)}</strong></span><span>L <strong>{formatPrice((crosshairCandle?.low ?? candles.at(-1)?.low ?? quote.last), symbol)}</strong></span><span>C <strong className={currentChangePositive ? styles.upText : styles.downText}>{formatPrice(chartValue, symbol)}</strong></span></div>
            <div className={`${styles.priceChange} ${currentChangePositive ? styles.upText : styles.downText}`}><strong>{formatPrice(quote.last, symbol)}</strong><span>{currentChangePositive ? "+" : ""}{quote.change.toFixed(2)} ({currentChangePositive ? "+" : ""}{quote.percent.toFixed(2)}%)</span></div>
          </div>
          <div className={styles.chartCanvasFrame}><FinancialChart autoSize theme={theme} locale="en-US" timeZone="UTC" pricePrecision={symbol === "EURUSD" ? 4 : 2} interaction={{ wheelZoom: true, pointerPan: true, crosshair: true, keyboardShortcuts: true }} onChartReady={initializeChart} onCrosshairMove={setCrosshair} style={{ height: "100%" }} /></div>
          <div className={styles.chartFooter}><span>{chartTime}</span><span className={styles.footerHint}>{notice}</span><span>OpenKline canvas · no exchange connection</span></div>
          {layout !== "1" ? <div className={styles.layoutNotice} role="status"><strong>{layout}-up layout selected</strong><span>The terminal keeps one primary chart in focus. Synchronized multi-chart editing is available from the full OpenKline Studio.</span><a href="/">Open Studio →</a></div> : null}
        </section>

        {sidebarOpen ? <aside className={styles.rightSidebar} aria-label="Terminal sidebar">
          <div className={styles.sidebarTabs} role="tablist" aria-label="Terminal panels">
            {(["watchlist", "details", "alerts"] as const).map((tab) => <button type="button" role="tab" key={tab} aria-selected={sidebarTab === tab} onClick={() => setSidebarTab(tab)}>{tab === "watchlist" ? "Watchlist" : tab === "details" ? "Details" : `Alerts${alerts.length > 0 ? ` · ${alerts.length}` : ""}`}</button>)}
            <button type="button" className={styles.sidebarClose} aria-label="Hide sidebar" title="Hide sidebar" onClick={() => setSidebarOpen(false)}>×</button>
          </div>
          {sidebarTab === "watchlist" ? <div className={styles.sidebarContent}>
            <div className={styles.sidebarTitle}><div><h2>Watchlist</h2><p>Favorites · simulated quotes</p></div><button type="button" className={styles.smallIconButton} aria-label="Add watchlist symbol" title="Add symbol" onClick={() => setMenu("symbol")}>＋</button></div>
            <label className={styles.searchField}><span>⌕</span><input aria-label="Search watchlist" placeholder="Search watchlist" value={watchlistQuery} onChange={(event) => setWatchlistQuery(event.target.value)} /></label>
            <div className={styles.watchlistHead}><span>Symbol</span><span>Last</span><span>24h</span></div>
            <div className={styles.watchlistRows}>{watchlistSymbols.map((item) => { const itemQuote = quoteFor(item.symbol); const positive = itemQuote.change >= 0; return <button type="button" key={item.symbol} className={`${styles.watchlistRow} ${item.symbol === symbol ? styles.watchlistSelected : ""}`} onClick={() => { setSymbol(item.symbol); setNotice(`${item.symbol} selected from watchlist`); }}><span className={styles.watchSymbol}><strong>{item.symbol}</strong><small>{item.name}</small></span><span className={styles.watchLast}>{formatPrice(itemQuote.last, item.symbol)}</span><span className={positive ? styles.upText : styles.downText}>{positive ? "+" : ""}{itemQuote.percent.toFixed(2)}%</span></button>; })}</div>
            <p className={styles.disclaimer}>Prices and changes are deterministic sample data for the OpenKline example. They are not live exchange data.</p>
          </div> : null}
          {sidebarTab === "details" ? <div className={styles.sidebarContent}><div className={styles.sidebarTitle}><div><h2>{symbol}</h2><p>{info.name}</p></div><span className={styles.marketOpen}>DEMO</span></div><div className={styles.detailPrice}><strong>{formatPrice(quote.last, symbol)}</strong><span className={quote.change >= 0 ? styles.upText : styles.downText}>{quote.change >= 0 ? "+" : ""}{quote.change.toFixed(2)} · {quote.percent.toFixed(2)}%</span></div><dl className={styles.detailGrid}><dt>Exchange</dt><dd>{info.exchange}</dd><dt>Asset class</dt><dd>{info.category}</dd><dt>Interval</dt><dd>{timeframe}</dd><dt>Data source</dt><dd>Local deterministic fixture</dd><dt>Volume</dt><dd>{Math.round(candles.at(-1)?.volume ?? 0).toLocaleString()}</dd><dt>Chart engine</dt><dd>OpenKline Canvas</dd></dl><div className={styles.infoCard}><strong>Terminal controls</strong><p>Use wheel zoom, pointer pan, crosshair, and the left drawing tools directly on the chart.</p></div></div> : null}
          {sidebarTab === "alerts" ? <div className={styles.sidebarContent}><div className={styles.sidebarTitle}><div><h2>Price alerts</h2><p>Local and simulated only</p></div><span className={styles.alertDot}>●</span></div><label className={styles.formLabel}>Price above<input aria-label="Alert threshold" type="number" value={alertThreshold || quote.last * 1.015} onChange={(event) => setAlertThreshold(Number(event.target.value))} /></label><button type="button" className={styles.primaryButton} onClick={createAlert}>Create local alert</button><p className={styles.disclaimer}>Alerts evaluate the deterministic sample stream. No brokerage or notification service is connected.</p><div className={styles.alertRows}>{alerts.length === 0 ? <div className={styles.emptyState}>No alerts for this workspace.</div> : alerts.map((alert) => <div key={alert.id} className={styles.alertRow}><span><strong>{alert.name}</strong><small>{alert.enabled === false ? "Paused" : "Active"} · {alert.frequency ?? "once"}</small></span><button type="button" aria-label={`Toggle ${alert.name}`} onClick={() => toggleAlert(alert.id)}>{alert.enabled === false ? "▶" : "Ⅱ"}</button><button type="button" aria-label={`Delete ${alert.name}`} onClick={() => deleteAlert(alert.id)}>×</button></div>)}</div></div> : null}
        </aside> : <button type="button" className={styles.sidebarReveal} aria-label="Show sidebar" onClick={() => setSidebarOpen(true)}>‹<span>Panels</span></button>}
      </div>

      <section className={`${styles.bottomDock} ${dockOpen ? styles.dockOpen : ""}`} aria-label="Terminal bottom dock">
        <div className={styles.dockBar}><div className={styles.dockTabs} role="tablist" aria-label="Terminal dock tabs">{(["script", "strategy", "replay", "paper", "analytics"] as const).map((tab) => <button type="button" key={tab} role="tab" aria-selected={dockTab === tab && dockOpen} onClick={() => { setDockTab(tab); setDockOpen(true); }}>{tab === "script" ? "KlineScript" : tab === "strategy" ? "Strategy Tester" : tab === "replay" ? "Market Replay" : tab === "paper" ? "Paper Trading" : "Analytics"}</button>)}</div><div className={styles.dockActions}><span>{replayStatus === "Idle" ? "Ready" : `Replay ${replayStatus}`}</span><button type="button" className={styles.dockToggle} aria-label={dockOpen ? "Collapse bottom dock" : "Expand bottom dock"} onClick={() => setDockOpen((current) => !current)}>{dockOpen ? "⌄" : "⌃"}</button></div></div>
        {dockOpen ? <div className={styles.dockContent}>
          {dockTab === "script" ? <div className={styles.dockPanel}><div className={styles.dockPanelHeader}><div><span className={styles.panelEyebrow}>LOCAL EDITOR</span><h2>KlineScript indicator</h2><p>Write a deterministic indicator without network access.</p></div><button type="button" className={styles.secondaryButton} onClick={() => setNotice("KlineScript preview is local; use full Studio for execution and diagnostics")}>Run preview</button></div><textarea aria-label="KlineScript editor" value={script} onChange={(event) => setScript(event.target.value)} spellCheck={false} /><small className={styles.dockFootnote}>Full compiler, worker execution, and script inspector remain available from the OpenKline Studio.</small></div> : null}
          {dockTab === "strategy" ? <div className={styles.dockPanel}><div className={styles.dockPanelHeader}><div><span className={styles.panelEyebrow}>RESEARCH MODE</span><h2>Strategy Tester</h2><p>Deterministic illustration · no investment advice.</p></div><button type="button" className={styles.secondaryButton} onClick={runStrategy}>Run sample</button></div><div className={styles.metricStrip}><div><small>Net return</small><strong className={styles.upText}>+18.4%</strong></div><div><small>Max drawdown</small><strong className={styles.downText}>−6.8%</strong></div><div><small>Trades</small><strong>42</strong></div><div><small>Status</small><strong>{strategyStatus.includes("Complete") ? "Done" : "Ready"}</strong></div></div><p className={styles.dockFootnote}>{strategyStatus}</p></div> : null}
          {dockTab === "replay" ? <div className={styles.dockPanel}><div className={styles.dockPanelHeader}><div><span className={styles.panelEyebrow}>HISTORICAL SIMULATION</span><h2>Market Replay</h2><p>Replay the local {symbol} sample without exchange connectivity.</p></div><button type="button" className={styles.secondaryButton} onClick={toggleReplay}>{replayRef.current === null ? "Start replay" : "Exit replay"}</button></div><div className={styles.replayTrack}><span>Start</span><input aria-label="Replay progress" type="range" min="0" max="100" defaultValue="45" onChange={(event) => setNotice(`Replay cursor ${event.target.value}% · press Start replay to run`)} /><span>Latest</span></div><p className={styles.dockFootnote}>State: {replayStatus}. Replay never represents executable orders.</p></div> : null}
          {dockTab === "paper" ? <div className={styles.dockPanel}><div className={styles.dockPanelHeader}><div><span className={styles.panelEyebrow}>SIMULATED EXECUTION</span><h2>Paper Trading</h2><p>Practice orders stay in this browser and never reach a broker.</p></div><span className={styles.simulatedBadge}>SIMULATED</span></div><div className={styles.paperGrid}><div><small>Cash</small><strong>${paperCash.toLocaleString("en-US", { maximumFractionDigits: 2 })}</strong></div><div><small>Position</small><strong>{paperPosition.toFixed(2)} {symbol}</strong></div><div><small>Last order</small><strong>{paperOrder}</strong></div></div><div className={styles.orderButtons}><button type="button" className={styles.buyButton} onClick={() => submitPaperOrder("buy")}>Buy 0.10</button><button type="button" className={styles.sellButton} onClick={() => submitPaperOrder("sell")}>Sell 0.10</button></div></div> : null}
          {dockTab === "analytics" ? <div className={styles.dockPanel}><div className={styles.dockPanelHeader}><div><span className={styles.panelEyebrow}>OPENKLINE ENGINE</span><h2>Market analytics</h2><p>{analytics}</p></div><button type="button" className={styles.secondaryButton} onClick={() => setAnalytics(`Analyzed ${candles.length} OHLCV bars · ${enabledIndicators.length} indicators · volume ${volumeVisible ? "visible" : "hidden"}`)}>Refresh metrics</button></div><div className={styles.metricStrip}><div><small>Bars</small><strong>{candles.length}</strong></div><div><small>Indicators</small><strong>{enabledIndicators.length}</strong></div><div><small>Volume pane</small><strong>{volumeVisible ? "On" : "Off"}</strong></div><div><small>Data mode</small><strong>Demo</strong></div></div></div> : null}
        </div> : null}
      </section>
    </main>
  );
}
