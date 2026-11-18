"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import { FinancialChart } from "@openkline/react";
import { ChartSynchronizationController } from "openkline";
import type { Chart, WorkspaceDocument } from "openkline";
import styles from "./terminal.module.css";
import {
  buildCandles,
  linePoints,
  SYMBOLS,
  TIMEFRAMES,
  volumePoints,
  type ChartType,
  type Timeframe,
} from "./terminal-data";

export interface TerminalPanelConfig {
  readonly id: string;
  readonly symbol: string;
  readonly timeframe: Timeframe;
}

interface TerminalMultiChartProps {
  readonly panels: readonly TerminalPanelConfig[];
  readonly activePanelId: string;
  readonly theme: "dark" | "light";
  readonly chartType: ChartType;
  readonly volumeVisible: boolean;
  readonly onActivate: (panelId: string) => void;
  readonly onPanelChange: (panelId: string, patch: Partial<Pick<TerminalPanelConfig, "symbol" | "timeframe">>) => void;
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

function seedSeries(chart: Chart, panel: TerminalPanelConfig): MultiSeries {
  const ids = seriesIds(panel.id);
  const price = chart.addCandlestickSeries({ id: ids.price, title: `${panel.symbol} candles`, style: { upColor: "#22c55e", downColor: "#ef4444" } });
  const ohlc = chart.addOhlcSeries({ id: ids.ohlc, title: "OHLC", style: { upColor: "#22c55e", downColor: "#ef4444", visible: false } });
  const hollow = chart.addHollowCandlestickSeries({ id: ids.hollow, title: "Hollow candles", style: { upColor: "#22c55e", downColor: "#ef4444", hollowUpColor: "#22c55e", visible: false } });
  const heikin = chart.addHeikinAshiSeries({ id: ids.heikin, title: "Heikin-Ashi", style: { upColor: "#5b8cff", downColor: "#f16a8a", visible: false } });
  const line = chart.addLineSeries({ id: ids.line, title: "Close", style: { color: "#5b8cff", lineWidth: 2, visible: false } });
  const area = chart.addAreaSeries({ id: ids.area, title: "Close area", style: { color: "#8aa9ff", fillColor: "#5b8cff", fillOpacity: 0.18, visible: false } });
  const baseline = chart.addBaselineSeries({ id: ids.baseline, title: "Baseline", style: { baseline: 0, aboveColor: "#22c55e", belowColor: "#ef4444", visible: false } });
  const volume = chart.addVolumeSeries({ id: ids.volume, title: "Volume" });
  const series = { price, ohlc, hollow, heikin, line, area, baseline, volume };
  const candles = buildCandles(panel.symbol, panel.timeframe);
  price.setData(candles);
  ohlc.setData(candles);
  hollow.setData(candles);
  heikin.setData(candles);
  line.setData(linePoints(candles));
  area.setData(linePoints(candles));
  baseline.setData(linePoints(candles));
  baseline.setStyle({ baseline: candles[0]?.close ?? 0 });
  volume.setData(volumePoints(candles));
  for (const [indicatorId, parameters, pane] of [["SMA", { period: 20 }, "main"], ["RSI", { period: 14 }, "new"]] as const) {
    try { chart.addIndicator(indicatorId, { id: `${panel.id}-indicator-${indicatorId.toLowerCase()}`, pane, parameters }); } catch { /* Keep a usable chart if an optional registry changes. */ }
  }
  return series;
}

function TerminalChartPanel({
  panel,
  active,
  theme,
  chartType,
  volumeVisible,
  synchronization,
  onActivate,
  onPanelChange,
  onActiveChart,
  onPanelWorkspace,
  restoredWorkspace,
  onNotice,
}: {
  readonly panel: TerminalPanelConfig;
  readonly active: boolean;
  readonly theme: "dark" | "light";
  readonly chartType: ChartType;
  readonly volumeVisible: boolean;
  readonly synchronization: ChartSynchronizationController;
  readonly onActivate: () => void;
  readonly onPanelChange: TerminalMultiChartProps["onPanelChange"];
  readonly onActiveChart: TerminalMultiChartProps["onActiveChart"];
  readonly onPanelWorkspace?: TerminalMultiChartProps["onPanelWorkspace"];
  readonly restoredWorkspace?: WorkspaceDocument;
  readonly onNotice: (message: string) => void;
}) {
  const chartRef = useRef<Chart | null>(null);
  const seriesRef = useRef<MultiSeries | null>(null);
  const unregisterRef = useRef<(() => void) | null>(null);
  const subscriptionsRef = useRef<(() => void)[]>([]);
  const lastPanelKey = useRef(`${panel.symbol}:${panel.timeframe}`);
  const replaceData = useCallback((chart: Chart, series: MultiSeries): void => {
    const candles = buildCandles(panel.symbol, panel.timeframe);
    series.price.setData(candles);
    series.ohlc.setData(candles);
    series.hollow.setData(candles);
    series.heikin.setData(candles);
    series.line.setData(linePoints(candles));
    series.area.setData(linePoints(candles));
    series.baseline.setData(linePoints(candles));
    series.baseline.setStyle({ baseline: candles[0]?.close ?? 0 });
    series.volume.setData(volumePoints(candles));
    chart.resetView();
    chart.setPriceScaleOptions({ autoScale: true });
    onNotice(`${panel.id}: ${panel.symbol} · ${panel.timeframe} loaded with 240 deterministic bars`);
  }, [onNotice, panel.id, panel.symbol, panel.timeframe]);

  const publishWorkspace = useCallback((chart: Chart): void => {
    onPanelWorkspace?.(panel.id, chart.serializeWorkspace({ symbol: panel.symbol, timeframe: panel.timeframe }));
  }, [onPanelWorkspace, panel.id, panel.symbol, panel.timeframe]);

  const onReady = useCallback((chart: Chart): void => {
    for (const unsubscribe of subscriptionsRef.current) unsubscribe();
    subscriptionsRef.current = [];
    unregisterRef.current?.();
    unregisterRef.current = null;
    chartRef.current = chart;
    seriesRef.current = seedSeries(chart, panel);
    if (restoredWorkspace !== undefined) {
      try { chart.restoreWorkspace(restoredWorkspace); } catch { onNotice(`${panel.id}: saved chart state was stale; using a fresh panel`); }
    }
    applyPresentation(chart, panel.id, chartType, volumeVisible);
    unregisterRef.current = synchronization.addChart(panel.id, chart);
    const publish = () => publishWorkspace(chart);
    subscriptionsRef.current = [chart.subscribe("indicatorChange", publish), chart.subscribe("dataUpdated", publish)];
    publish();
    if (active) onActiveChart(chart, panel.id);
  }, [active, chartType, onActiveChart, onNotice, panel, publishWorkspace, restoredWorkspace, synchronization, volumeVisible]);

  useEffect(() => () => {
    for (const unsubscribe of subscriptionsRef.current) unsubscribe();
    subscriptionsRef.current = [];
    unregisterRef.current?.();
    unregisterRef.current = null;
    chartRef.current = null;
    seriesRef.current = null;
  }, []);

  useEffect(() => {
    const chart = chartRef.current;
    const series = seriesRef.current;
    const nextKey = `${panel.symbol}:${panel.timeframe}`;
    if (chart === null || series === null || lastPanelKey.current === nextKey) return;
    lastPanelKey.current = nextKey;
    replaceData(chart, series);
  }, [panel.symbol, panel.timeframe, replaceData]);

  useEffect(() => {
    if (chartRef.current !== null) applyPresentation(chartRef.current, panel.id, chartType, volumeVisible);
  }, [chartType, panel.id, volumeVisible]);

  return <article className={`${styles.multiChartPanel} ${active ? styles.multiChartPanelActive : ""}`} data-panel-id={panel.id} onPointerDown={() => { onActivate(); if (chartRef.current !== null) onActiveChart(chartRef.current, panel.id); }}>
    <header className={styles.multiChartPanelHeader}>
      <button type="button" className={styles.multiChartPanelSelect} aria-label={`Activate ${panel.id}`} aria-pressed={active} onClick={onActivate}>{panel.id} {active ? "· Active" : ""}</button>
      <label><span className={styles.visuallyHidden}>Symbol for {panel.id}</span><select aria-label={`Symbol for ${panel.id}`} value={panel.symbol} onChange={(event) => onPanelChange(panel.id, { symbol: event.target.value })}>{SYMBOLS.map((item) => <option key={item.symbol} value={item.symbol}>{item.symbol}</option>)}</select></label>
      <label><span className={styles.visuallyHidden}>Timeframe for {panel.id}</span><select aria-label={`Timeframe for ${panel.id}`} value={panel.timeframe} onChange={(event) => onPanelChange(panel.id, { timeframe: event.target.value as Timeframe })}>{TIMEFRAMES.map(([value]) => <option key={value} value={value}>{value}</option>)}</select></label>
      <span className={styles.multiChartSyncBadge}>SYNC</span>
    </header>
    <div className={styles.multiChartCanvas}><FinancialChart autoSize theme={theme} locale="en-US" timeZone="UTC" pricePrecision={panel.symbol === "EURUSD" ? 4 : 2} interaction={{ wheelZoom: true, pointerPan: true, crosshair: true, keyboardShortcuts: true }} onChartReady={onReady} style={{ height: "100%" }} /></div>
  </article>;
}

export function TerminalMultiChart({ panels, activePanelId, theme, chartType, volumeVisible, onActivate, onPanelChange, onActiveChart, onPanelWorkspace, restoredWorkspaces, onNotice }: TerminalMultiChartProps) {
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
    {panels.map((panel) => <TerminalChartPanel key={panel.id} panel={panel} active={panel.id === activePanelId} theme={theme} chartType={chartType} volumeVisible={volumeVisible} synchronization={synchronization} onActivate={() => onActivate(panel.id)} onPanelChange={onPanelChange} onActiveChart={onActiveChart} onPanelWorkspace={onPanelWorkspace} restoredWorkspace={restoredWorkspaces?.[panel.id]} onNotice={onNotice} />)}
  </div>;
}
