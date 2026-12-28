import { StrictMode, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { FinancialChart, type FinancialChartHandle } from "@openkline/react";
import type { Candle } from "openkline";
import "./style.css";

const root = document.querySelector<HTMLElement>("#root");
if (root === null) throw new Error("React host is missing");
function makeCandles(): Candle[] {
  return Array.from({ length: 110 }, (_, index) => {
    const close = 132 + Math.sin(index / 10) * 9 + index * .07;
    return { time: Date.UTC(2026, 0, 3) + index * 60_000, open: close - .3, high: close + 1.1, low: close - .9, close, volume: 900 + index * 4 };
  });
}
function App() {
  const chartRef = useRef<FinancialChartHandle>(null);
  const [candles, setCandles] = useState(makeCandles);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [status, setStatus] = useState("Ready · deterministic local data");
  const indicators = useMemo(() => [{ id: "react-sma", indicatorId: "SMA", options: { parameters: { period: 14 } } }], []);
  useEffect(() => {
    let update = 0;
    const timer = window.setInterval(() => {
      setCandles((current) => {
        const previous = current.at(-1);
        if (previous === undefined) return current;
        const close = previous.close + Math.sin(++update / 3) * .12;
        const next = { ...previous, open: previous.close, close, high: Math.max(previous.high, close), low: Math.min(previous.low, close), volume: (previous.volume ?? 0) + 1 };
        setStatus(`Deterministic update ${update} · ${close.toFixed(2)}`);
        return [...current.slice(0, -1), next];
      });
    }, 1200);
    return () => clearInterval(timer);
  }, []);
  return <main><h1>React integration</h1><nav aria-label="Chart actions"><button onClick={() => chartRef.current?.getChart()?.addIndicator("SMA", { id: `react-sma-${Date.now()}`, parameters: { period: 10 } })}>Add SMA</button><button onClick={() => chartRef.current?.getChart()?.startDrawing("trend-line")}>Start trend line</button><button onClick={() => setTheme((value) => value === "dark" ? "light" : "dark")}>Switch theme</button><button onClick={() => setStatus("React cleanup is handled by FinancialChart unmount.")}>Lifecycle note</button></nav><FinancialChart ref={chartRef} candles={candles} indicators={indicators} theme={theme} autoSize style={{ height: 520, width: "100%" }} onChartReady={() => setStatus("Chart mounted from the React adapter.")} onCrosshairMove={(event) => { if (event.time !== null) setStatus(`Crosshair ${new Date(event.time).toISOString()}`); }} /><p role="status">{status}</p></main>;
}

createRoot(root).render(<StrictMode><App /></StrictMode>);
