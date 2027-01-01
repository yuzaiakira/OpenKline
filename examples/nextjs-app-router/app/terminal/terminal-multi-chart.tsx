"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import { FinancialChart } from "@openkline/react";
import { ChartSynchronizationController } from "openkline";
import type { Chart, WorkspaceDocument } from "openkline";
import { ExperimentalChartPresentation } from "openkline/experimental/chart-styles";
import type { ChartStyleId, ChartStyleSettingValue } from "openkline/experimental/chart-styles";
import { ChartStyleSelectorHost } from "../chart-style-selector-host";
import { chartPresentationTheme, chartSeriesPalette } from "../chart-presentation-theme";
import styles from "./terminal.module.css";
import {
  buildCandles,
  financialSettingsFor,
  linePoints,
  settingsForStyle,
  registryChartStyle,
  seriesStyleFor,
  SYMBOLS,
  terminalChartType,
  TIMEFRAMES,
  volumePoints,
  type ChartType,
  type Timeframe,
} from "./terminal-data";

export interface TerminalPanelConfig {
  readonly id: string;
  readonly symbol: string;
  readonly timeframe: Timeframe;
  readonly chartType?: ChartType;
}

interface TerminalMultiChartProps {
  readonly panels: readonly TerminalPanelConfig[];
  readonly activePanelId: string;
  readonly theme: "dark" | "light";
  readonly locale: string;
  readonly chartType: ChartType;
  readonly styleSettings: Partial<Record<ChartStyleId, Readonly<Record<string, ChartStyleSettingValue>>>>;
  readonly volumeVisible: boolean;
  readonly onActivate: (panelId: string) => void;
  readonly onPanelChange: (panelId: string, patch: Partial<Pick<TerminalPanelConfig, "symbol" | "timeframe">>) => void;
  readonly onPanelStyleChange: (panelId: string, chartType: ChartType, style: ChartStyleId, settings: Readonly<Record<string, ChartStyleSettingValue>>) => void;
  readonly onStyleSettingsChange: (style: ChartStyleId, settings: Readonly<Record<string, ChartStyleSettingValue>>) => void;
  readonly onActiveChart: (chart: Chart, panelId: string) => void;
  readonly onPanelWorkspace?: (panelId: string, workspace: WorkspaceDocument) => void;
  readonly restoredWorkspaces?: Readonly<Record<string, WorkspaceDocument>>;
  readonly onNotice: (message: string) => void;
}

interface MultiSeries {
  readonly price: ReturnType<Chart["addCandlestickSeries"]>;
  readonly ohlc: ReturnType<Chart["addOhlcSeries"]>;
  readonly hollow: ReturnType<Chart["addHollowCandlestickSeries"]>;
  readonly heikin: ReturnType<Chart["addHeikinAshiSeries"]>;
  readonly line: ReturnType<Chart["addLineSeries"]>;
  readonly area: ReturnType<Chart["addAreaSeries"]>;
  readonly baseline: ReturnType<Chart["addBaselineSeries"]>;
  readonly volume: ReturnType<Chart["addVolumeSeries"]>;
}

interface PresentationData {
  candles: ReturnType<typeof buildCandles>;
  line: ReturnType<typeof linePoints>;
  volume: ReturnType<typeof volumePoints>;
}

interface MultiSeriesState {
  readonly series: MultiSeries;
  data: PresentationData;
  readonly loaded: Set<keyof MultiSeries>;
}

function seriesIds(panelId: string) {
  return {
    price: `${panelId}-price`,
    ohlc: `${panelId}-ohlc`,
    hollow: `${panelId}-hollow`,
    heikin: `${panelId}-heikin`,
    line: `${panelId}-line`,
    area: `${panelId}-area`,
    baseline: `${panelId}-baseline`,
    volume: `${panelId}-volume`,
  } as const;
}

function applyPresentation(chart: Chart, panelId: string, chartType: ChartType, volumeVisible: boolean): void {
  const ids = seriesIds(panelId);
  const visible: Record<keyof Omit<MultiSeries, "volume">, boolean> = {
    price: chartType === "candles",
    ohlc: chartType === "ohlc",
    hollow: chartType === "hollow",
    heikin: chartType === "heikin",
    line: chartType === "line",
    area: chartType === "area",
    baseline: chartType === "baseline",
  };
  for (const key of Object.keys(visible) as Array<keyof typeof visible>) {
    chart.setSeriesStyle(ids[key], { visible: visible[key] });
  }
  chart.setSeriesStyle(ids.volume, { visible: volumeVisible });
}

function ensurePresentationData(state: MultiSeriesState, chartType: ChartType, volumeVisible: boolean): void {
  const { series, data, loaded } = state;
  if (!loaded.has("price")) {
    series.price.setData(data.candles);
    loaded.add("price");
  }
  const activeKey: keyof MultiSeries = chartType === "ohlc" ? "ohlc" : chartType === "hollow" || chartType === "hollow-candlestick" ? "hollow" : chartType === "heikin" || chartType === "heikin-ashi" ? "heikin" : chartType === "line" ? "line" : chartType === "area" ? "area" : chartType === "baseline" ? "baseline" : "price";
  if (!loaded.has(activeKey)) {
    if (activeKey === "ohlc") series.ohlc.setData(data.candles);
    else if (activeKey === "hollow") series.hollow.setData(data.candles);
    else if (activeKey === "heikin") series.heikin.setData(data.candles);
    else if (activeKey === "line") series.line.setData(data.line);
    else if (activeKey === "area") series.area.setData(data.line);
    else if (activeKey === "baseline") {
      series.baseline.setData(data.line);
      series.baseline.setStyle({ baseline: data.candles[0]?.close ?? 0 });
    }
    loaded.add(activeKey);
  }
  if (volumeVisible && !loaded.has("volume")) {
    series.volume.setData(data.volume);
    loaded.add("volume");
  }
}

function seedSeries(chart: Chart, panel: TerminalPanelConfig, chartType: ChartType, volumeVisible: boolean, theme: "dark" | "light"): MultiSeriesState {
  const ids = seriesIds(panel.id);
  const palette = chartSeriesPalette(theme);
  const price = chart.addCandlestickSeries({ id: ids.price, title: `${panel.symbol} candles`, style: { upColor: palette.up, downColor: palette.down } });
  const ohlc = chart.addOhlcSeries({ id: ids.ohlc, title: "OHLC", style: { upColor: palette.up, downColor: palette.down, visible: false } });
  const hollow = chart.addHollowCandlestickSeries({ id: ids.hollow, title: "Hollow candles", style: { upColor: palette.up, downColor: palette.down, hollowUpColor: palette.up, visible: false } });
  const heikin = chart.addHeikinAshiSeries({ id: ids.heikin, title: "Heikin-Ashi", style: { upColor: palette.up, downColor: palette.down, visible: false } });
  const line = chart.addLineSeries({ id: ids.line, title: "Close", style: { color: palette.accent, lineWidth: 2, visible: false } });
  const area = chart.addAreaSeries({ id: ids.area, title: "Close area", style: { color: palette.accent, fillColor: palette.accent, fillOpacity: 0.18, visible: false } });
  const baseline = chart.addBaselineSeries({ id: ids.baseline, title: "Baseline", style: { baseline: 0, aboveColor: palette.up, belowColor: palette.down, visible: false } });
  const volume = chart.addVolumeSeries({ id: ids.volume, title: "Volume" });
  const series = { price, ohlc, hollow, heikin, line, area, baseline, volume };
  const candles = buildCandles(panel.symbol, panel.timeframe);
  const state: MultiSeriesState = { series, data: { candles, line: linePoints(candles), volume: volumePoints(candles) }, loaded: new Set() };
  ensurePresentationData(state, chartType, volumeVisible);
  for (const [indicatorId, parameters, pane] of [["SMA", { period: 20 }, "main"], ["RSI", { period: 14 }, "new"]] as const) {
    try { chart.addIndicator(indicatorId, { id: `${panel.id}-indicator-${indicatorId.toLowerCase()}`, pane, parameters }); }
    catch (error) { console.error(`Optional startup indicator ${indicatorId} failed for ${panel.id}`, error); }
  }
  return state;
}

function TerminalChartPanel({
  panel,
  active,
  theme,
  locale,
  chartType,
  styleSettings,
  volumeVisible,
  synchronization,
  onActivate,
  onPanelChange,
  onPanelStyleChange,
  onStyleSettingsChange,
  onActiveChart,
  onPanelWorkspace,
  restoredWorkspace,
  onNotice,
}: {
  readonly panel: TerminalPanelConfig;
  readonly active: boolean;
  readonly theme: "dark" | "light";
  readonly locale: string;
  readonly chartType: ChartType;
  readonly styleSettings: Partial<Record<ChartStyleId, Readonly<Record<string, ChartStyleSettingValue>>>>;
  readonly volumeVisible: boolean;
  readonly synchronization: ChartSynchronizationController;
  readonly onActivate: () => void;
  readonly onPanelChange: TerminalMultiChartProps["onPanelChange"];
  readonly onPanelStyleChange: TerminalMultiChartProps["onPanelStyleChange"];
  readonly onStyleSettingsChange: TerminalMultiChartProps["onStyleSettingsChange"];
  readonly onActiveChart: TerminalMultiChartProps["onActiveChart"];
  readonly onPanelWorkspace?: TerminalMultiChartProps["onPanelWorkspace"];
  readonly restoredWorkspace?: WorkspaceDocument;
  readonly onNotice: (message: string) => void;
}) {
  const chartRef = useRef<Chart | null>(null);
  const seriesRef = useRef<MultiSeriesState | null>(null);
  const presentationRef = useRef<ExperimentalChartPresentation | null>(null);
  const syncingPresentationRef = useRef(false);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const unregisterRef = useRef<(() => void) | null>(null);
  const subscriptionsRef = useRef<(() => void)[]>([]);
  const lastPanelKey = useRef(`${panel.symbol}:${panel.timeframe}`);
  const replaceData = useCallback((chart: Chart, state: MultiSeriesState): void => {
    const candles = buildCandles(panel.symbol, panel.timeframe);
    state.data = { candles, line: linePoints(candles), volume: volumePoints(candles) };
    state.loaded.clear();
    const selected = panel.chartType ?? chartType;
    ensurePresentationData(state, selected, volumeVisible);
    syncingPresentationRef.current = true;
    try { presentationRef.current?.setData(candles); }
    finally { syncingPresentationRef.current = false; }
    chart.resetView();
    chart.setPriceScaleOptions({ autoScale: true });
    onNotice(`${panel.id}: ${panel.symbol} · ${panel.timeframe} loaded with 240 deterministic bars`);
  }, [chartType, onNotice, panel.chartType, panel.id, panel.symbol, panel.timeframe, volumeVisible]);

  const publishWorkspace = useCallback((chart: Chart): void => {
    onPanelWorkspace?.(panel.id, chart.serializeWorkspace({ symbol: panel.symbol, timeframe: panel.timeframe }));
  }, [onPanelWorkspace, panel.id, panel.symbol, panel.timeframe]);

  const onReady = useCallback((chart: Chart): void => {
    for (const unsubscribe of subscriptionsRef.current) unsubscribe();
    subscriptionsRef.current = [];
    unregisterRef.current?.();
    unregisterRef.current = null;
    chartRef.current = chart;
    const selected = panel.chartType ?? chartType;
    seriesRef.current = seedSeries(chart, panel, selected, volumeVisible, theme);
    let restored = false;
    if (restoredWorkspace !== undefined) {
      try {
        chart.restoreWorkspace(restoredWorkspace);
        restored = true;
      } catch { onNotice(`${panel.id}: saved chart state was stale; using a fresh panel`); }
    }
    const state = seriesRef.current;
    if (state !== null) {
      if (restored) (Object.keys(state.series) as Array<keyof MultiSeries>).forEach((key) => state.loaded.add(key));
      else ensurePresentationData(state, selected, volumeVisible);
    }
    const candles = state?.data.candles ?? buildCandles(panel.symbol, panel.timeframe);
    const presentationHost = hostRef.current;
    if (presentationHost !== null) {
      presentationRef.current?.dispose();
      const style = registryChartStyle(selected);
      const settings = settingsForStyle(style, styleSettings);
      presentationRef.current = new ExperimentalChartPresentation(chart, presentationHost, candles, {
        idPrefix: `${panel.id}-presentation`,
        style,
        financialSettings: financialSettingsFor(style, settings),
        seriesStyle: seriesStyleFor(settings),
          synthetic: {
            onCrosshair: (mapping) => synchronization.syncCrosshair(panel.id, mapping?.sourceTime ?? null),
            onVisibleSourceRangeChange: (range) => { if (range !== null) synchronization.syncVisibleRange(panel.id, range); },
          },
      });
      presentationRef.current.setTheme(chartPresentationTheme(theme, { upColor: typeof settings.upColor === "string" ? settings.upColor : undefined, downColor: typeof settings.downColor === "string" ? settings.downColor : undefined }));
    }
    applyPresentation(chart, panel.id, selected, volumeVisible);
    unregisterRef.current = synchronization.addChart(panel.id, chart);
    const publish = () => publishWorkspace(chart);
    subscriptionsRef.current = [
      chart.subscribe("indicatorChange", publish),
      chart.subscribe("replayChange", (status) => {
        if (status.state === "idle") presentationRef.current?.resetReplay();
      }),
      chart.subscribe("dataUpdated", (event) => {
        publish();
        const presentation = presentationRef.current;
        if (presentation === null || syncingPresentationRef.current) return;
        const candles = chart.getData();
        syncingPresentationRef.current = true;
        try {
          if (event.kind === "update") {
            const candle = candles.find((item) => item.time === event.time);
            if (candle !== undefined) presentation.adoptUpdate(candle);
            return;
          }
          const currentCount = presentation.getSourceCount();
          const last = candles.at(-1);
          const expected = candles.length === 0 ? null : presentation.getSourceCandle(candles.length - 1);
          const prefixMatches = candles.length === 0 || (expected?.time === last?.time && candles[0]?.time === presentation.getSourceCandle(0)?.time);
          if (candles.length < currentCount && prefixMatches) presentation.setReplayPosition(candles.length);
          else if (candles.length === currentCount && prefixMatches) presentation.resetReplay();
          else presentation.adoptData(candles);
        } finally { syncingPresentationRef.current = false; }
      }),
    ];
    publish();
    if (active) onActiveChart(chart, panel.id);
  }, [active, chartType, onActiveChart, onNotice, panel, publishWorkspace, restoredWorkspace, styleSettings, synchronization, theme, volumeVisible]);

  useEffect(() => () => {
    for (const unsubscribe of subscriptionsRef.current) unsubscribe();
    subscriptionsRef.current = [];
    unregisterRef.current?.();
    unregisterRef.current = null;
    presentationRef.current?.dispose();
    presentationRef.current = null;
    chartRef.current = null;
    seriesRef.current = null;
  }, []);

  useEffect(() => {
    const chart = chartRef.current;
    const state = seriesRef.current;
    const nextKey = `${panel.symbol}:${panel.timeframe}`;
    if (chart === null || state === null || lastPanelKey.current === nextKey) return;
    lastPanelKey.current = nextKey;
    replaceData(chart, state);
  }, [panel.symbol, panel.timeframe, replaceData]);

  useEffect(() => {
    if (chartRef.current !== null && seriesRef.current !== null) {
      const selected = panel.chartType ?? chartType;
      const style = registryChartStyle(selected);
      const settings = settingsForStyle(style, styleSettings);
      ensurePresentationData(seriesRef.current, selected, volumeVisible);
      syncingPresentationRef.current = true;
      try { presentationRef.current?.setStyle(style, financialSettingsFor(style, settings), seriesStyleFor(settings)); }
      finally { syncingPresentationRef.current = false; }
      presentationRef.current?.setTheme(chartPresentationTheme(theme, { upColor: typeof settings.upColor === "string" ? settings.upColor : undefined, downColor: typeof settings.downColor === "string" ? settings.downColor : undefined }));
      applyPresentation(chartRef.current, panel.id, selected, volumeVisible);
    }
  }, [chartType, panel.chartType, panel.id, styleSettings, theme, volumeVisible]);

  return <article className={`${styles.multiChartPanel} ${active ? styles.multiChartPanelActive : ""}`} data-panel-id={panel.id} data-chart-style={registryChartStyle(panel.chartType ?? chartType)} onPointerDown={() => { onActivate(); if (chartRef.current !== null) onActiveChart(chartRef.current, panel.id); }}>
    <header className={styles.multiChartPanelHeader}>
      <button type="button" className={styles.multiChartPanelSelect} aria-label={`Activate ${panel.id}`} aria-pressed={active} onClick={onActivate}>{panel.id} {active ? "· Active" : ""}</button>
      <label><span className={styles.visuallyHidden}>Symbol for {panel.id}</span><select aria-label={`Symbol for ${panel.id}`} value={panel.symbol} onChange={(event) => onPanelChange(panel.id, { symbol: event.target.value })}>{SYMBOLS.map((item) => <option key={item.symbol} value={item.symbol}>{item.symbol}</option>)}</select></label>
      <label><span className={styles.visuallyHidden}>Timeframe for {panel.id}</span><select aria-label={`Timeframe for ${panel.id}`} value={panel.timeframe} onChange={(event) => onPanelChange(panel.id, { timeframe: event.target.value as Timeframe })}>{TIMEFRAMES.map(([value]) => <option key={value} value={value}>{value}</option>)}</select></label>
      <ChartStyleSelectorHost value={registryChartStyle(panel.chartType ?? chartType)} settings={settingsForStyle(registryChartStyle(panel.chartType ?? chartType), styleSettings)} theme={theme} label={`Chart style for ${panel.id}`} onSelect={(style, settings) => onPanelStyleChange(panel.id, terminalChartType(style), style, settings)} onSettingsChange={onStyleSettingsChange} />
      <span className={styles.multiChartSyncBadge}>SYNC</span>
    </header>
    <div ref={hostRef} className={styles.multiChartCanvas}><FinancialChart autoSize theme={theme} locale={locale} timeZone="UTC" pricePrecision={panel.symbol === "EURUSD" ? 4 : 2} interaction={{ wheelZoom: true, pointerPan: true, crosshair: true, keyboardShortcuts: true }} onChartReady={onReady} style={{ height: "100%" }} /></div>
  </article>;
}

export function TerminalMultiChart({ panels, activePanelId, theme, locale, chartType, styleSettings, volumeVisible, onActivate, onPanelChange, onPanelStyleChange, onStyleSettingsChange, onActiveChart, onPanelWorkspace, restoredWorkspaces, onNotice }: TerminalMultiChartProps) {
  const synchronization = useMemo(() => new ChartSynchronizationController({ crosshair: true, visibleRange: true }), []);
  const destroyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (destroyTimerRef.current !== null) {
      clearTimeout(destroyTimerRef.current);
      destroyTimerRef.current = null;
    }
    return () => {
      destroyTimerRef.current = setTimeout(() => {
        synchronization.destroy();
        destroyTimerRef.current = null;
      }, 0);
    };
  }, [synchronization]);
  return <div className={styles.multiChartGrid} data-chart-count={panels.length}>
    {panels.map((panel) => <TerminalChartPanel key={panel.id} panel={panel} active={panel.id === activePanelId} theme={theme} locale={locale} chartType={chartType} styleSettings={styleSettings} volumeVisible={volumeVisible} synchronization={synchronization} onActivate={() => onActivate(panel.id)} onPanelChange={onPanelChange} onPanelStyleChange={onPanelStyleChange} onStyleSettingsChange={onStyleSettingsChange} onActiveChart={onActiveChart} onPanelWorkspace={onPanelWorkspace} restoredWorkspace={restoredWorkspaces?.[panel.id]} onNotice={onNotice} />)}
  </div>;
}
