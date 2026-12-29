export interface ExampleCodeDefinition {
  readonly id: string;
  readonly title: string;
  readonly style: string;
  readonly indicators?: readonly string[];
  readonly volume?: boolean;
  readonly secondSeries?: boolean;
  readonly framework?: string;
}

const seriesMethods: Readonly<Record<string, string>> = {
  candlestick: "addCandlestickSeries",
  "hollow-candlestick": "addHollowCandlestickSeries",
  ohlc: "addOhlcSeries",
  "heikin-ashi": "addHeikinAshiSeries",
  line: "addLineSeries",
  area: "addAreaSeries",
  baseline: "addBaselineSeries",
  volume: "addVolumeSeries",
  histogram: "addHistogramSeries",
};

function chartBody(example: ExampleCodeDefinition, candles: string, host: string, indent = "  "): string[] {
  const method = seriesMethods[example.style] ?? seriesMethods.candlestick!;
  const scalar = ["line", "area", "baseline", "histogram", "volume"].includes(example.style);
  const scalarValue = example.style === "volume" ? "bar.volume ?? 0" : "bar.close";
  const lines = [
    `${indent}const chart = createChart(${host}, { autoSize: true, theme: "dark" });`,
    `${indent}const series = chart.${method}({ id: "example-price", title: ${JSON.stringify(example.title + " · simulated")} });`,
    scalar ? `${indent}series.setData(${candles}.map((bar) => ({ time: bar.time, value: ${scalarValue} })));` : `${indent}series.setData(${candles});`,
  ];
  if (example.id === "custom-indicator") lines.push(`${indent}chart.registerIndicator(docsCustomIndicator);`);
  if (example.volume && example.style !== "volume") lines.push(
    `${indent}const volume = chart.addVolumeSeries({ id: "example-volume", title: "Simulated volume" });`,
    `${indent}volume.setData(${candles}.map((bar) => ({ time: bar.time, value: bar.volume ?? 0 })));`,
  );
  if (example.secondSeries) lines.push(
    `${indent}const comparison = chart.addAreaSeries({ id: "example-comparison", title: "Close comparison" });`,
    `${indent}comparison.setData(${candles}.map((bar) => ({ time: bar.time, value: bar.close * 0.985 })));`,
  );
  for (const [index, indicator] of (example.indicators ?? []).entries()) lines.push(
    `${indent}chart.addIndicator(${JSON.stringify(indicator)}, { id: ${JSON.stringify(`example-${indicator.toLowerCase()}-${index}`)}, parameters: ${JSON.stringify(example.id === "custom-indicator" ? { multiplier: 1.04 } : {})} });`,
  );
  if (example.id === "drawings") lines.push(`${indent}host.querySelector("[data-draw]")?.addEventListener("click", () => chart.startDrawing("trend-line"));`);
  if (example.id === "drawing-persistence") lines.push(
    `${indent}const savedDrawings = chart.serializeDrawings();`,
    `${indent}chart.restoreDrawings(savedDrawings); // Save this validated document with host-owned persistence.`,
  );
  lines.push(`${indent}return () => chart.destroy();`);
  return lines;
}

export function generateExampleCode(example: ExampleCodeDefinition, candleSource: string): string {
  if (example.id === "widget") return [
    'import { createOpenKlineWidget } from "@openkline/widget";',
    'import "@openkline/widget/style.css";',
    `const candles = ${candleSource};`,
    'const host = document.querySelector("#chart");',
    'if (!(host instanceof HTMLElement)) throw new Error("Chart host is missing");',
    'const widget = createOpenKlineWidget({ container: host, data: candles, chartOptions: { theme: "dark" } });',
    'const dispose = () => widget.destroy();',
  ].join("\n");

  const fixture = `const candles = ${candleSource};`;
  const customDefinition = example.id === "custom-indicator" ? [
    'const docsCustomIndicator = {',
    '  metadata: { id: "DOCS_DOUBLE_CLOSE", name: "Documented Close Multiplier", version: 1, description: "Multiplies each close by a configured factor.", category: "custom", overlay: true, parameters: [{ name: "multiplier", type: "number", defaultValue: 1.04, min: 0.1, max: 10 }], outputs: [{ id: "value", title: "Custom close × multiplier", kind: "line" }] },',
    '  validateParameters(value) { const multiplier = value && typeof value === "object" ? value.multiplier : undefined; if (typeof multiplier !== "number" || !Number.isFinite(multiplier) || multiplier < 0.1 || multiplier > 10) throw new IndicatorValidationError("multiplier must be between 0.1 and 10"); return { multiplier }; },',
    '  calculate(input, parameters) { return { indicatorId: "DOCS_DOUBLE_CLOSE", parameters, outputs: [{ id: "value", title: "Custom close × multiplier", kind: "line", points: input.map((bar) => ({ time: bar.time, value: bar.close * parameters.multiplier })) }] }; },',
    '};',
  ] : [];
  const framework = example.framework;
  if (framework === "react" || framework === "next") return [
    ...(framework === "next" ? ['"use client";'] : []),
    'import { useEffect, useRef } from "react";',
    `import { createChart${example.id === "custom-indicator" ? ", IndicatorValidationError" : ""} } from "openkline";`,
    fixture,
    ...customDefinition,
    "export default function ChartExample() {",
    "  const host = useRef<HTMLDivElement>(null);",
    "  useEffect(() => {",
    "    if (!host.current) return;",
    ...chartBody(example, "candles", "host.current", "    "),
    "  }, []);",
    '  return <div ref={host} style={{ width: "100%", height: 380 }} />;',
    "}",
    ...(framework === "next" ? ["// This client component can be rendered inside an SSR page."] : []),
  ].join("\n");

  if (framework === "vue" || framework === "nuxt") {
    const method = seriesMethods[example.style] ?? seriesMethods.candlestick!;
    const scalar = ["line", "area", "baseline", "histogram", "volume"].includes(example.style);
    return [
      '<script setup lang="ts">',
      'import { onMounted, onBeforeUnmount, shallowRef } from "vue";',
      `import { createChart${example.id === "custom-indicator" ? ", IndicatorValidationError" : ""} } from "openkline";`,
      fixture,
      ...customDefinition,
      "const host = shallowRef<HTMLElement | null>(null);",
      "let dispose: (() => void) | null = null;",
      "onMounted(() => {",
      "  if (!host.value) return;",
      '  const chart = createChart(host.value, { autoSize: true, theme: "dark" });',
      `  const series = chart.${method}({ id: "example-price" });`,
      scalar ? `  series.setData(candles.map((bar) => ({ time: bar.time, value: ${example.style === "volume" ? "bar.volume ?? 0" : "bar.close"} })));` : "  series.setData(candles);",
      ...(example.indicators ?? []).map((indicator, index) => `  chart.addIndicator(${JSON.stringify(indicator)}, { id: ${JSON.stringify(`example-${index}`)} });`),
      "  dispose = () => chart.destroy();",
      "});",
      "onBeforeUnmount(() => { dispose?.(); dispose = null; });",
      "</script>",
      '<template><div ref="host" style="width:100%;height:380px" /></template>',
      ...(framework === "nuxt" ? ["<!-- Keep chart construction in the client lifecycle; its route shell can render on the server. -->"] : []),
    ].join("\n");
  }

  if (framework === "svelte") {
    const method = seriesMethods[example.style] ?? seriesMethods.candlestick!;
    const scalar = ["line", "area", "baseline", "histogram", "volume"].includes(example.style);
    return [
      '<script lang="ts">',
      'import { onMount } from "svelte";',
      `import { createChart${example.id === "custom-indicator" ? ", IndicatorValidationError" : ""} } from "openkline";`,
      fixture,
      ...customDefinition,
      "let host: HTMLDivElement;",
      "onMount(() => {",
      '  const chart = createChart(host, { autoSize: true, theme: "dark" });',
      `  const series = chart.${method}({ id: "example-price" });`,
      scalar ? `  series.setData(candles.map((bar) => ({ time: bar.time, value: ${example.style === "volume" ? "bar.volume ?? 0" : "bar.close"} })));` : "  series.setData(candles);",
      "  return () => chart.destroy();",
      "});",
      "</script>",
      '<div bind:this={host} style="width:100%;height:380px"></div>',
    ].join("\n");
  }

  if (framework === "angular") {
    const body = chartBody(example, "candles", "this.host.nativeElement", "    ")
      .filter((line) => !line.includes("return () => chart.destroy()"));
    const disposal = `this.chart = chart;`;
    return [
      'import { AfterViewInit, Component, ElementRef, OnDestroy, ViewChild } from "@angular/core";',
      'import { createChart, type Chart } from "openkline";',
      fixture,
      ...customDefinition,
      '@Component({ selector: "app-chart-example", template: \'<div #host style="width:100%;height:380px"></div>\' })',
      "export class ChartExampleComponent implements AfterViewInit, OnDestroy {",
      '  @ViewChild("host") host!: ElementRef<HTMLDivElement>;',
      "  private chart: Chart | null = null;",
      "  ngAfterViewInit(): void {",
      ...body,
      `    ${disposal}`,
      "  }",
      "  ngOnDestroy(): void { this.chart?.destroy(); this.chart = null; }",
      "}",
    ].join("\n");
  }

  return [
    `import { createChart${example.id === "custom-indicator" ? ", IndicatorValidationError" : ""} } from "openkline";`,
    "",
    '// Host markup: <div id="chart" style="width:100%;height:380px"></div>',
    fixture,
    ...customDefinition,
    "function mountChart(host) {",
    ...chartBody(example, "candles", "host"),
    "}",
    'const host = document.querySelector("#chart");',
    'if (!(host instanceof HTMLElement)) throw new Error("Chart host is missing");',
    "const dispose = mountChart(host);",
    "// Call dispose() when this view is removed.",
  ].join("\n");
}
