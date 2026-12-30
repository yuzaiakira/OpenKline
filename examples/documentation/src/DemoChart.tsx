import { useEffect, useRef, type JSX } from "react";
import { createDefaultIndicatorRegistry, createChart, IndicatorValidationError, type Candle, type Chart, type ChartOptions, type IndicatorDefinition, type SeriesApi, type SeriesPoint, type SeriesType } from "openkline";
import { createExperimentalChartStyleController, getExperimentalChartStyleCatalog, isSyntheticFinancialStyle, type ExperimentalChartStyleController, type ExperimentalChartStyleId } from "openkline/experimental/chart-styles";
import { FinancialTransformationEngine, type FinancialTransformationSettings } from "openkline/experimental/financial-transformations";
import { createTimeAlignedFinancialResult, equivolumeWidths } from "openkline/experimental/financial-display-domain";
import { SyntheticFinancialChart } from "openkline/experimental/synthetic-financial-chart";

type DemoChartStyle = SeriesType | ExperimentalChartStyleId;
const experimentalStyles = new Set(getExperimentalChartStyleCatalog().filter((item) => item.experimental).map((item) => item.id));
const indicatorPalette = ["#4d9cfa", "#e7a53d", "#9a7ce8", "#27b897", "#e06786"];

function financialSettings(style: ExperimentalChartStyleId): FinancialTransformationSettings {
  switch (style) {
    case "renko": return { kind: "renko", brickSize: 0.75, reversalBricks: 2, showDeveloping: true };
    case "kagi": return { kind: "kagi", reversal: 1.5, reversalMode: "absolute" };
    case "line-break": return { kind: "line-break", lineCount: 3 };
    case "point-and-figure": return { kind: "point-and-figure", boxSize: 0.5, reversalBoxes: 3 };
    case "range-bars": return { kind: "range-bars", range: 1.25, showDeveloping: true };
    default: throw new Error("A synthetic financial style is required");
  }
}

export function fixtureCandles(seed = 7, count = 110, profile: "trend" | "sideways" | "volatile" | "sparse" = "trend"): Candle[] {
  let state = seed >>> 0;
  const random = (): number => { state = (state * 1664525 + 1013904223) >>> 0; return state / 0x1_0000_0000; };
  const rows: Candle[] = [];
  let close = 78 + (seed % 17);
  const interval = 60_000;
  for (let index = 0; index < count; index += 1) {
    const change = (random() - 0.49) * (profile === "volatile" ? 5.2 : profile === "sideways" ? 1.15 : 2.2) + (profile === "trend" ? 0.11 : 0);
    const open = close;
    close = Math.max(2, open + change);
    const spread = 0.2 + random() * (profile === "volatile" ? 4 : 1.4);
    const time = Date.UTC(2025, 0, 2) + index * interval + (profile === "sparse" && index > 0 && index % 19 === 0 ? interval * 3 : 0);
    rows.push({ time, open, high: Math.max(open, close) + spread, low: Math.min(open, close) - spread, close, volume: Math.round(300 + random() * 900) });
  }
  return rows;
}

export function createPriceSeries(chart: Chart, type: SeriesType, data: readonly Candle[], color = "#4d9cfa"): SeriesApi<SeriesPoint> {
  const style = { color, lineWidth: 2, upColor: "#2cb78c", downColor: "#e45b6b", hollowUpColor: "#2cb78c", fillColor: color, fillOpacity: 0.18 };
  let series: SeriesApi<SeriesPoint>;
  switch (type) {
    case "candlestick": series = chart.addCandlestickSeries({ id: "docs-price", title: "Simulated price", style }); break;
    case "hollow-candlestick": series = chart.addHollowCandlestickSeries({ id: "docs-price", title: "Simulated price", style }); break;
    case "ohlc": series = chart.addOhlcSeries({ id: "docs-price", title: "Simulated price", style }); break;
    case "heikin-ashi": series = chart.addHeikinAshiSeries({ id: "docs-price", title: "Heikin-Ashi projection", style }); break;
    case "line": series = chart.addLineSeries({ id: "docs-price", title: "Simulated price", style }); break;
    case "area": series = chart.addAreaSeries({ id: "docs-price", title: "Simulated price", style }); break;
    case "baseline": series = chart.addBaselineSeries({ id: "docs-price", title: "Simulated price", style: { ...style, baseline: data[0]?.close ?? 0 } }); break;
    case "volume": series = chart.addVolumeSeries({ id: "docs-price", title: "Simulated volume", style }); break;
    case "histogram": series = chart.addHistogramSeries({ id: "docs-price", title: "Close histogram", style }); break;
    default: series = chart.addCandlestickSeries({ id: "docs-price", title: "Simulated price", style });
  }
  const points = type === "line" || type === "area" || type === "baseline"
    ? data.map(({ time, close }) => ({ time, value: close }))
    : type === "volume" || type === "histogram"
      ? data.map(({ time, volume, close }) => ({ time, value: type === "volume" ? volume ?? 0 : close }))
      : [...data];
  series.setData(points as SeriesPoint[]);
  return series;
}

const indicatorRegistry = createDefaultIndicatorRegistry();
const docsCustomIndicator: IndicatorDefinition<{ multiplier: number }> = {
  metadata: { id: "DOCS_DOUBLE_CLOSE", name: "Documented Close Multiplier", version: 1, description: "A custom line derived from each close with a validated multiplier.", category: "custom", overlay: true, parameters: [{ name: "multiplier", type: "number", defaultValue: 1.04, min: 0.1, max: 10 }], outputs: [{ id: "value", title: "Custom close × multiplier", kind: "line" }] },
  validateParameters(value) {
    if (typeof value !== "object" || value === null || typeof (value as { multiplier?: unknown }).multiplier !== "number" || !Number.isFinite((value as { multiplier: number }).multiplier) || (value as { multiplier: number }).multiplier < 0.1 || (value as { multiplier: number }).multiplier > 10) throw new IndicatorValidationError("multiplier must be between 0.1 and 10");
    return { multiplier: (value as { multiplier: number }).multiplier };
  },
  calculate(input, parameters) {
    return { indicatorId: "DOCS_DOUBLE_CLOSE", parameters, outputs: [{ id: "value", title: "Custom close × multiplier", kind: "line", points: input.map((bar) => ({ time: bar.time, value: bar.close * parameters.multiplier })) }] };
  },
};
export function DemoChart({ type = "candlestick", theme = "dark", direction = "ltr", candles = fixtureCandles(), height, className = "", indicators = [], showVolume = false, secondSeries = false, customIndicator = false, onReady, onSeriesReady }: { readonly type?: DemoChartStyle; readonly theme?: "light" | "dark"; readonly direction?: "ltr" | "rtl"; readonly candles?: readonly Candle[]; readonly height?: number; readonly className?: string; readonly indicators?: readonly string[]; readonly showVolume?: boolean; readonly secondSeries?: boolean; readonly customIndicator?: boolean; readonly onReady?: (chart: Chart | null) => void; readonly onSeriesReady?: (series: SeriesApi<SeriesPoint> | null) => void }): JSX.Element {
  const host = useRef<HTMLDivElement>(null);
  const chartRef = useRef<Chart | null>(null);
  const styleController = useRef<ExperimentalChartStyleController | null>(null);
  const syntheticChart = useRef<SyntheticFinancialChart | null>(null);
  const transformationEngine = useRef<FinancialTransformationEngine | null>(null);
  const dataRef = useRef(candles);
  dataRef.current = candles;
  useEffect(() => {
    if (host.current === null) return;
    const chart = createChart(host.current, { autoSize: true, height, theme, direction, locale: direction === "rtl" ? "fa-IR" : "en-US", priceScale: { axisPosition: direction === "rtl" ? "right" : "left" } } satisfies ChartOptions);
    chartRef.current = chart;
    chart.setData(dataRef.current);
    if (customIndicator) chart.registerIndicator(docsCustomIndicator);
    let priceSeries: SeriesApi<SeriesPoint> | null = null;
    if (isSyntheticFinancialStyle(type as ExperimentalChartStyleId) || type === "equivolume") {
      const engine = type === "equivolume" ? null : new FinancialTransformationEngine(financialSettings(type as ExperimentalChartStyleId));
      const result = engine === null ? createTimeAlignedFinancialResult(dataRef.current) : engine.setData(dataRef.current);
      const display = new SyntheticFinancialChart(host.current, { locale: direction === "rtl" ? "fa-IR" : "en-US", theme: { background: theme === "dark" ? "#111820" : "#f6f8fa", grid: theme === "dark" ? "#27313b" : "#d8dee5", text: theme === "dark" ? "#a9b5c3" : "#536171", upColor: "#2cb78c", downColor: "#e45b6b" } });
      display.setData(result, dataRef.current);
      if (type === "equivolume") display.setWidths(equivolumeWidths(result, dataRef.current));
      const lines = indicators.flatMap((indicatorId, index) => {
        const metadata = indicatorId === docsCustomIndicator.metadata.id && customIndicator ? docsCustomIndicator.metadata : indicatorRegistry.listMetadata().find((item) => item.id === indicatorId);
        const parameters = Object.fromEntries((metadata?.parameters ?? []).filter((item) => item.defaultValue !== undefined).map((item) => [item.name, item.defaultValue]));
        if (customIndicator && indicatorId === docsCustomIndicator.metadata.id) parameters.multiplier = 1.04;
        try {
          const api = chart.addIndicator(indicatorId, { id: "docs-example-" + indicatorId.toLowerCase() + "-" + index, pane: metadata?.overlay === false ? "new" : undefined, ...(Object.keys(parameters).length > 0 ? { parameters } : {}) });
          return api.getResult().outputs.map((output) => ({ id: api.id + ":" + output.id, title: output.title, color: indicatorPalette[index % indicatorPalette.length] ?? "#4d9cfa", points: output.points.map((point) => ({ time: point.time, value: point.value })) }));
        } catch { return []; }
      });
      display.setIndicators(lines);
      syntheticChart.current = display;
      transformationEngine.current = engine;
      onReady?.(chart);
      onSeriesReady?.(null);
      return () => { onReady?.(null); onSeriesReady?.(null); display.destroy(); engine?.dispose(); syntheticChart.current = null; transformationEngine.current = null; chartRef.current = null; chart.destroy(); };
    }
    if (experimentalStyles.has(type as ExperimentalChartStyleId)) {
      styleController.current = createExperimentalChartStyleController(chart, dataRef.current, { idPrefix: "docs-experimental-price" });
      styleController.current.setStyle(type as ExperimentalChartStyleId);
    } else priceSeries = createPriceSeries(chart, type as SeriesType, dataRef.current);
    indicators.forEach((indicatorId, index) => {
      const metadata = indicatorId === docsCustomIndicator.metadata.id && customIndicator ? docsCustomIndicator.metadata : indicatorRegistry.listMetadata().find((item) => item.id === indicatorId);
      const parameters = Object.fromEntries((metadata?.parameters ?? []).filter((item) => item.defaultValue !== undefined).map((item) => [item.name, item.defaultValue]));
      if (customIndicator && indicatorId === docsCustomIndicator.metadata.id) parameters.multiplier = 1.04;
      chart.addIndicator(indicatorId, { id: "docs-example-" + indicatorId.toLowerCase() + "-" + index, pane: metadata?.overlay === false ? "new" : undefined, ...(Object.keys(parameters).length > 0 ? { parameters } : {}) });
    });
    if (showVolume && type !== "volume") {
      const volume = chart.addVolumeSeries({ id: "docs-example-volume", title: "Simulated volume" });
      volume.setData(dataRef.current.map((bar) => ({ time: bar.time, value: bar.volume ?? 0, color: bar.close >= bar.open ? "#2cb78c" : "#e45b6b" })));
    }
    if (secondSeries) {
      const area = chart.addAreaSeries({ id: "docs-example-comparison", title: "Close comparison", style: { color: "#d6a64a", fillColor: "#d6a64a", fillOpacity: 0.14 } });
      area.setData(dataRef.current.map((bar) => ({ time: bar.time, value: bar.close * 0.985 })));
    }
    onReady?.(chart);
    onSeriesReady?.(priceSeries);
    return () => { onReady?.(null); onSeriesReady?.(null); syntheticChart.current?.destroy(); syntheticChart.current = null; transformationEngine.current?.dispose(); transformationEngine.current = null; styleController.current?.dispose(); styleController.current = null; chartRef.current = null; chart.destroy(); };
  }, [type]);
  useEffect(() => { chartRef.current?.setOptions({ theme, direction, locale: direction === "rtl" ? "fa-IR" : "en-US", priceScale: { axisPosition: direction === "rtl" ? "right" : "left" } }); }, [theme, direction]);
  useEffect(() => {
    const chart = chartRef.current;
    if (chart === null) return;
    if (syntheticChart.current !== null) {
      if (transformationEngine.current !== null) syntheticChart.current.setData(transformationEngine.current.setData(candles), candles);
      else if (type === "equivolume") { const result = createTimeAlignedFinancialResult(candles); syntheticChart.current.setData(result, candles); syntheticChart.current.setWidths(equivolumeWidths(result, candles)); }
    } else if (styleController.current !== null) styleController.current.setData(candles);
    else {
      chart.setData(candles);
      const existing = chart.getSeriesIds().find((id) => id === "docs-price");
      if (existing !== undefined) chart.removeSeries(existing);
      const priceSeries = createPriceSeries(chart, type as SeriesType, candles);
      onSeriesReady?.(priceSeries);
    }
  }, [candles, onSeriesReady, type]);
  return <div className={"chart-host " + className} style={height === undefined ? undefined : { minHeight: height }} ref={host} role="img" aria-label={type + " chart preview using deterministic simulated data"} />;
}
