<script lang="ts">
  import { onMount } from "svelte";
  import type { Candle, Chart } from "openkline";
  let host: HTMLDivElement;
  let status = $state("Ready · Svelte owns cleanup through onMount");
  let theme = $state<"dark" | "light">("dark");
  const candles: Candle[] = Array.from({ length: 100 }, (_, index) => {
    const close = 108 + Math.sin(index / 9) * 6 + index * .06;
    return { time: Date.UTC(2026, 0, 6) + index * 60_000, open: close - .3, high: close + .8, low: close - .75, close, volume: 650 + index * 3 };
  });
  let chart: Chart | null = null;

  onMount(() => {
    let disposed = false;
    let timer = 0;
    let unsubscribe: (() => void) | null = null;
    let sequence = 0;
    void import("openkline").then(({ createChart }) => {
      if (disposed) return;
      const instance = createChart(host, { autoSize: true, theme });
      chart = instance;
      instance.setData(candles);
      instance.addIndicator("SMA", { id: "svelte-sma", parameters: { period: 11 } });
      unsubscribe = instance.subscribe("crosshairMove", ({ time }) => { status = time === null ? "Crosshair cleared" : `Crosshair ${new Date(time).toISOString()}`; });
      timer = window.setInterval(() => {
        const last = candles.at(-1);
        if (chart !== instance || last === undefined) return;
        const close = last.close + Math.sin(++sequence / 3) * .1;
        const next = { ...last, open: last.close, close, high: Math.max(last.high, close), low: Math.min(last.low, close), volume: (last.volume ?? 0) + 1 };
        candles[candles.length - 1] = next; instance.update(next); status = `Local update ${sequence} · ${close.toFixed(2)}`;
      }, 1100);
    }).catch((error: unknown) => { status = error instanceof Error ? error.message : String(error); });
    return () => { disposed = true; clearInterval(timer); unsubscribe?.(); chart?.destroy(); chart = null; };
  });
  function toggleTheme() { theme = theme === "dark" ? "light" : "dark"; chart?.setOptions({ theme }); }
</script>
<svelte:head><title>OpenKline Svelte integration</title></svelte:head>
<main><h1>Svelte integration</h1><nav><button onclick={() => chart?.addIndicator("SMA", { id: `svelte-sma-${Date.now()}`, parameters: { period: 10 } })}>Add SMA</button><button onclick={() => chart?.startDrawing("trend-line")}>Start trend line</button><button onclick={toggleTheme}>Switch theme</button><button onclick={() => status = "Resize is observed by the chart container."}>Resize note</button></nav><div bind:this={host} class="chart"></div><p role="status">{status}</p></main>
<style>
  :global(:root) { color-scheme: dark; font: 14px/1.5 system-ui, sans-serif; background: #10151b; color: #edf2f7; }
  :global(body) { margin: 0; padding: 20px; } main { max-width: 1200px; margin-inline: auto; } nav { display: flex; gap: 8px; margin-block: 12px; }
  button { min-height: 40px; padding-inline: 12px; color: inherit; background: #1b2530; border: 1px solid #536171; border-radius: 5px; }
  .chart { height: 520px; min-height: 280px; width: 100%; border: 1px solid #3c4653; } p[role="status"] { min-height: 24px; color: #b8c5d3; }
</style>
