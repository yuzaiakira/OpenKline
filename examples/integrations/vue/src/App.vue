<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef } from "vue";
import { createChart, type Candle, type Chart } from "openkline";
import "./style.css";

const host = ref<HTMLElement | null>(null);
const status = ref("Ready · Vue does not proxy the Chart instance or candle rows");
const chart = shallowRef<Chart | null>(null);
const theme = ref<"dark" | "light">("dark");
const candles: Candle[] = Array.from({ length: 100 }, (_, index) => {
  const close = 92 + Math.sin(index / 8) * 5 + index * .05;
  return { time: Date.UTC(2026, 0, 4) + index * 60_000, open: close - .2, high: close + .9, low: close - .7, close, volume: 700 + index * 3 };
});
let timer = 0;
let sequence = 0;
let unsubscribe: (() => void) | null = null;
onMounted(() => {
  if (host.value === null) return;
  const instance = createChart(host.value, { autoSize: true, theme: theme.value });
  chart.value = instance;
  instance.setData(candles);
  instance.addIndicator("SMA", { id: "vue-sma", parameters: { period: 12 } });
  unsubscribe = instance.subscribe("crosshairMove", ({ time }) => { status.value = time === null ? "Crosshair cleared" : `Crosshair ${new Date(time).toISOString()}`; });
  timer = window.setInterval(() => {
    const last = candles.at(-1);
    if (last === undefined || chart.value !== instance) return;
    const close = last.close + Math.cos(++sequence / 3) * .1;
    const next = { ...last, open: last.close, close, high: Math.max(last.high, close), low: Math.min(last.low, close), volume: (last.volume ?? 0) + 1 };
    candles[candles.length - 1] = next;
    instance.update(next);
    status.value = `Local update ${sequence} · ${close.toFixed(2)}`;
  }, 1100);
});
onBeforeUnmount(() => { clearInterval(timer); unsubscribe?.(); chart.value?.destroy(); chart.value = null; });
function toggleTheme() { theme.value = theme.value === "dark" ? "light" : "dark"; chart.value?.setOptions({ theme: theme.value }); }
</script>
<template><main><h1>Vue 3 integration</h1><nav><button @click="chart?.addIndicator('SMA', { id: `vue-sma-${Date.now()}`, parameters: { period: 10 } })">Add SMA</button><button @click="chart?.startDrawing('trend-line')">Start trend line</button><button @click="toggleTheme">Switch theme</button><button @click="status = 'Container resize is observed by the chart.'">Resize note</button></nav><div ref="host" class="chart"></div><p role="status">{{ status }}</p></main></template>
