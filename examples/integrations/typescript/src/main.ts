import { createChart, type Candle, type Chart } from "openkline";
import "./style.css";

const host = document.querySelector<HTMLElement>("#chart");
const status = document.querySelector<HTMLOutputElement>("#status");
if (host === null || status === null) throw new Error("The TypeScript example host is missing");
const candles: Candle[] = Array.from({ length: 100 }, (_, index) => {
  const close = 45 + Math.sin(index / 7) * 3 + index * .06;
  return { time: Date.UTC(2026, 0, 2) + index * 60_000, open: close - .25, high: close + .8, low: close - .7, close, volume: 400 + index * 2 };
});
let chart: Chart | null = null;
let unsubscribe: (() => void) | null = null;
let interval = 0;
let sequence = 0;
let theme: "dark" | "light" = "dark";

function mount(): void {
  if (chart !== null) return;
  const current = createChart(host!, { autoSize: true, theme });
  chart = current;
  current.setData(candles);
  unsubscribe = current.subscribe("crosshairMove", ({ time, price }) => { status!.value = time === null ? "Crosshair cleared" : `${new Date(time).toISOString()} · ${price?.toFixed(2) ?? "—"}`; });
  interval = window.setInterval(() => {
    const last = candles.at(-1);
    if (chart !== current || last === undefined) return;
    const close = last.close + Math.cos(++sequence / 4) * .1;
    const next: Candle = { ...last, open: last.close, close, high: Math.max(last.high, close), low: Math.min(last.low, close), volume: (last.volume ?? 0) + 2 };
    candles[candles.length - 1] = next;
    current.update(next);
    status!.value = `Local update ${sequence} · ${close.toFixed(2)}`;
  }, 1000);
}
function destroy(): void { if (chart === null) return; clearInterval(interval); unsubscribe?.(); unsubscribe = null; chart.destroy(); chart = null; status!.value = "Chart destroyed; remount to continue."; }
document.querySelector("#indicator")?.addEventListener("click", () => chart?.addIndicator("SMA", { id: "typescript-sma", parameters: { period: 12 } }));
document.querySelector("#drawing")?.addEventListener("click", () => chart?.startDrawing("trend-line"));
document.querySelector("#theme")?.addEventListener("click", () => { theme = theme === "dark" ? "light" : "dark"; chart?.setOptions({ theme }); });
document.querySelector("#destroy")?.addEventListener("click", destroy);
document.querySelector("#mount")?.addEventListener("click", mount);
mount();
