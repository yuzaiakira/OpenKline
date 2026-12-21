import { createChart } from "../../dist/src/index.js";
import { getInternalRendererControl, withRendererModeOverride } from "../../dist/src/renderer/renderer-factory.js";

const chartsRoot = document.querySelector("#charts");
const details = document.querySelector("#details");
const status = document.querySelector("#status");
const activeCharts = [];

function makeBars(count) {
  const firstTime = Date.UTC(2025, 0, 1);
  return Array.from({ length: count }, (_, index) => {
    const trend = 120 + Math.sin(index / 97) * 24 + Math.cos(index / 17) * 4 + index * 0.0008;
    const open = trend + Math.sin(index / 3) * 1.4;
    const close = trend + Math.cos(index / 5) * 1.8;
    return {
      time: firstTime + index * 60_000,
      open,
      high: Math.max(open, close) + 1.3 + (index % 11) * 0.03,
      low: Math.min(open, close) - 1.1 - (index % 13) * 0.025,
      close,
      volume: 5_000 + (index % 1_000) * 37,
    };
  });
}

function addSeries(chart, kind, bars, label, volumePaneId = null) {
  const points = bars.map((bar) => ({ time: bar.time, value: bar.close }));
  const attach = (series, data) => { series.setData(data); return series.id; };
  if (kind === "candlestick") return attach(chart.addCandlestickSeries({ id: `${label}-series`, title: "Price" }), bars);
  if (kind === "ohlc") return attach(chart.addOhlcSeries({ id: `${label}-series`, title: "OHLC" }), bars);
  if (kind === "hollow-candlestick") return attach(chart.addHollowCandlestickSeries({ id: `${label}-series`, title: "Hollow" }), bars);
  if (kind === "heikin-ashi") return attach(chart.addHeikinAshiSeries({ id: `${label}-series`, title: "Heikin-Ashi" }), bars);
  if (kind === "line") return attach(chart.addLineSeries({ id: `${label}-series`, title: "Close", style: { color: "#60a5fa", lineWidth: 2 } }), points);
  if (kind === "area") return attach(chart.addAreaSeries({ id: `${label}-series`, title: "Area", style: { color: "#60a5fa", fillColor: "#38bdf8", lineWidth: 2 } }), points);
  if (kind === "baseline") return attach(chart.addBaselineSeries({ id: `${label}-series`, title: "Baseline", style: { baseline: bars[0]?.close ?? 0, aboveColor: "#34d399", belowColor: "#fb7185", aboveFillOpacity: 0.22, belowFillOpacity: 0.16 } }), points);
  else {
    const volumePoints = bars.map((bar, index) => ({ time: bar.time, value: index % 17 === 0 ? -(bar.volume ?? 0) : bar.volume ?? 0, ...(index % 23 === 0 ? { color: "#a78bfa" } : {}) }));
    if (kind === "volume") return attach(chart.addVolumeSeries({ id: `${label}-series`, pane: volumePaneId, title: "Volume" }), volumePoints);
    return attach(chart.addHistogramSeries({ id: `${label}-series`, pane: volumePaneId, title: "Histogram", style: { upColor: "#38bdf8", downColor: "#fb7185" } }), volumePoints);
  }
}

function getOptions() {
  return {
    mode: document.querySelector("#mode").value,
    kind: document.querySelector("#series").value,
    count: Number(document.querySelector("#count").value),
    chartCount: Number(document.querySelector("#chart-count").value),
    theme: document.querySelector("#theme").value,
    direction: document.querySelector("#direction").value,
    axisPosition: document.querySelector("#axis").value,
    indicators: document.querySelector("#indicators").checked,
    drawings: document.querySelector("#drawings").checked,
  };
}

function rendererMode(chartHost, mode, create) {
  return mode === "canvas2d" ? create() : withRendererModeOverride(chartHost, mode, create);
}

function renderDiagnostics(configuration) {
  const records = activeCharts.map(({ host, mode, label }) => {
    const control = getInternalRendererControl(host);
    return control === null
      ? { label, requestedMode: mode, actualBackend: "canvas2d", contextStatus: "not applicable", fallbackReason: null }
      : { label, ...control.diagnostics, contextControl: undefined };
  });
  details.textContent = JSON.stringify({ fixture: { bars: configuration.count, series: configuration.kind, theme: configuration.theme, devicePixelRatio: window.devicePixelRatio }, renderers: records }, null, 2);
  status.textContent = records.map((item) => `${item.label}: ${item.actualBackend}${item.fallbackReason ? ` (${item.fallbackReason})` : ""}`).join(" · ");
}

function render() {
  const configuration = getOptions();
  for (const entry of activeCharts.splice(0)) entry.chart.destroy();
  chartsRoot.replaceChildren();
  const bars = makeBars(configuration.count);
  const entries = configuration.mode === "compare"
    ? [{ mode: "canvas2d", label: "Canvas2D baseline" }, { mode: "webgl2", label: "WebGL2 hybrid" }]
    : Array.from({ length: configuration.chartCount }, (_, index) => ({
      mode: configuration.mode,
      label: `${configuration.mode === "canvas2d" ? "Canvas2D" : configuration.mode === "auto" ? "Automatic" : "WebGL2"} · chart ${index + 1}`,
    }));
  chartsRoot.style.setProperty("--columns", String(entries.length));
  for (const [index, entry] of entries.entries()) {
    const card = document.createElement("article");
    card.className = "chart-card";
    const heading = document.createElement("h2");
    heading.className = "chart-title";
    heading.textContent = `${entry.label} · ${configuration.kind} · ${configuration.count.toLocaleString()} bars`;
    const host = document.createElement("div");
    host.className = "chart-host";
    card.append(heading, host);
    chartsRoot.append(card);
    const chart = rendererMode(host, entry.mode, () => createChart(host, {
      autoSize: true,
      theme: configuration.theme,
      timeZone: "UTC",
      pricePrecision: 2,
      direction: configuration.direction,
      priceScale: { axisPosition: configuration.axisPosition },
    }));
    chart.addCandlestickSeries({ id: `price-input-${index}`, title: "Price input", style: { visible: false } }).setData(bars);
    const volumePane = ["volume", "histogram"].includes(configuration.kind) ? chart.addPane({ id: `chart-${index}-volume-pane`, height: 128 }) : null;
    const seriesId = addSeries(chart, configuration.kind, bars, `chart-${index}`, volumePane?.id ?? null);
    if (configuration.indicators) {
      chart.addIndicator("EMA", { period: 34, pane: "main" });
      chart.addIndicator("BOLLINGER_BANDS", { period: 30, standardDeviations: 2, pane: "main" });
      chart.addIndicator("RSI", { period: 14, pane: "new" });
    }
    if (configuration.drawings && bars.length > 10) {
      chart.addDrawing("trend-line", { points: [{ time: bars[Math.floor(bars.length * 0.15)].time, price: bars[Math.floor(bars.length * 0.15)].low }, { time: bars[Math.floor(bars.length * 0.76)].time, price: bars[Math.floor(bars.length * 0.76)].high }] });
      chart.addDrawing("horizontal-line", { points: [{ time: bars[Math.floor(bars.length * 0.4)].time, price: bars[Math.floor(bars.length * 0.4)].close }] });
    }
    chart.installPlugin({
      metadata: { id: `renderer-lab-overlay-${index}`, name: "Renderer Lab Guide", version: "1.0.0", apiVersion: 1 },
      setup(context) {
        context.overlays.register({
          id: `renderer-lab-guide-${index}`,
          title: "Renderer Lab guide line",
          render(renderContext) {
            const pane = renderContext.pane();
            return pane === undefined ? [] : [{ kind: "line", from: { x: pane.left, y: pane.top + 10 }, to: { x: pane.right, y: pane.top + 10 }, color: "#f59e0b", lineWidth: 1 }];
          },
        });
      },
    });
    activeCharts.push({ chart, host, mode: entry.mode, label: entry.label, bars, seriesId, volumePaneId: volumePane?.id ?? null });
  }
  renderDiagnostics(configuration);
}

function configure(configuration) {
  for (const [index, entry] of activeCharts.entries()) {
    entry.chart.setOptions({ theme: configuration.theme, direction: configuration.direction, priceScale: { axisPosition: configuration.axisPosition } });
    entry.chart.removeSeries(entry.seriesId);
    if (["volume", "histogram"].includes(configuration.kind) && entry.volumePaneId === null) {
      entry.volumePaneId = entry.chart.addPane({ id: `chart-${index}-volume-pane`, height: 128 }).id;
    }
    entry.seriesId = addSeries(entry.chart, configuration.kind, entry.bars, `chart-${index}`, entry.volumePaneId);
    const title = entry.host.closest(".chart-card")?.querySelector(".chart-title");
    if (title !== null && title !== undefined) title.textContent = `${entry.label} · ${configuration.kind} · ${configuration.count.toLocaleString()} bars`;
  }
  renderDiagnostics(configuration);
}

document.querySelector("#run").addEventListener("click", render);
document.querySelector("#context-loss").addEventListener("click", () => {
  const target = activeCharts.find((entry) => getInternalRendererControl(entry.host) !== null);
  if (target === undefined) {
    status.textContent = "Select WebGL2 or Automatic mode to run the context-loss scenario.";
    return;
  }
  const control = getInternalRendererControl(target.host);
  const initiated = control?.loseContext() ?? false;
  status.textContent = initiated ? "Context lost; restoring the most recent chart frame…" : "This browser does not expose WEBGL_lose_context for the selected chart.";
  window.setTimeout(async () => {
    control?.restoreContext();
    let attempts = 0;
    while (control?.diagnostics.contextStatus === "lost" && attempts < 40) {
      await new Promise((resolve) => window.setTimeout(resolve, 50));
      attempts += 1;
    }
    renderDiagnostics(getOptions());
  }, 250);
});

render();
globalThis.__openKlineRendererLab = { render, configure, activeCharts };
