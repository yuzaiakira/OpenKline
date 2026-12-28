<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import type { Candle, Chart } from "openkline";

const host = ref<HTMLElement | null>(null);
const status = ref("Nuxt server rendered this shell; chart initialization waits for the client.");
const theme = ref<"dark" | "light">("dark");
const candles: Candle[] = Array.from({ length: 96 }, (_, index) => {
  const close = 71 + Math.sin(index / 8) * 4 + index * .04;
  return { time: Date.UTC(2026, 0, 5) + index * 60_000, open: close - .2, high: close + .7, low: close - .8, close, volume: 300 + index * 2 };
});
let chart: Chart | null = null;
let timer = 0;
let sequence = 0;
let unsubscribe: (() => void) | null = null;

onMounted(async () => {
  if (host.value === null) return;
  try {
    const { createChart } = await import("openkline");
    if (host.value === null) return;
    const instance = createChart(host.value, { autoSize: true, theme: theme.value });
    chart = instance;
    instance.setData(candles);
    instance.addIndicator("SMA", { id: "nuxt-sma", parameters: { period: 10 } });
    unsubscribe = instance.subscribe("crosshairMove", ({ time }) => { status.value = time === null ? "Crosshair cleared" : `Crosshair ${new Date(time).toISOString()}`; });
    timer = window.setInterval(() => {
      const last = candles.at(-1);
      if (chart !== instance || last === undefined) return;
      const close = last.close + Math.sin(++sequence / 4) * .1;
      const next = { ...last, open: last.close, close, high: Math.max(last.high, close), low: Math.min(last.low, close), volume: (last.volume ?? 0) + 1 };
      candles[candles.length - 1] = next; instance.update(next); status.value = `Local update ${sequence} · ${close.toFixed(2)}`;
    }, 1000);
    status.value = "Client chart mounted; resize is observed by OpenKline.";
  } catch (error) { status.value = error instanceof Error ? error.message : String(error); }
});
onBeforeUnmount(() => { clearInterval(timer); unsubscribe?.(); chart?.destroy(); chart = null; });
function toggleTheme() { theme.value = theme.value === "dark" ? "light" : "dark"; chart?.setOptions({ theme: theme.value }); }
</script>
<template><main><h1>Nuxt · client-initialized chart</h1><nav><button @click="chart?.addIndicator('SMA', { id: `nuxt-sma-${Date.now()}`, parameters: { period: 10 } })">Add SMA</button><button @click="chart?.startDrawing('trend-line')">Start trend line</button><button @click="toggleTheme">Switch theme</button></nav><div ref="host" class="chart"></div><p role="status">{{ status }}</p></main></template>
<style>
:root { color-scheme: dark; font: 14px/1.5 system-ui, sans-serif; background: #10151b; color: #edf2f7; }
body { margin: 0; padding: 20px; } main { max-width: 1200px; margin-inline: auto; } nav { display:flex; gap:8px; margin-block:12px; }
button { min-height:40px; padding-inline:12px; color:inherit; background:#1b2530; border:1px solid #536171; border-radius:5px; }
.chart { height:520px; min-height:280px; width:100%; border:1px solid #3c4653; } p[role=status] { min-height:24px; color:#b8c5d3; }
</style>
