import { expect, test } from "@playwright/test";

test("Chart uses an injectable internal renderer port and Canvas2D remains the default", async ({ page }) => {
  await page.goto("/examples/vanilla/index.html");
  const result = await page.evaluate(async () => {
    const { createChart } = await import("../../dist/src/index.js");
    const { withRendererFactoryOverride } = await import("../../dist/src/renderer/renderer-factory.js");
    const calls = {
      mounts: 0,
      resizes: 0,
      themes: 0,
      renders: [] as Array<{ revision: number; candleCount: number; viewportStartTime: number | null; viewportEndTime: number | null; invalidations: string[] }>,
      overlays: 0,
      disposals: 0,
      secondInstanceRenders: 0,
    };
    const makeRenderer = (second = false) => {
      let surface: HTMLElement | null = null;
      return {
        capabilities: {
          backend: "test", seriesTypes: [], panes: true, drawings: true, pluginOverlays: true,
          crosshair: true, tooltips: true, devicePixelRatio: true, partialCrosshair: true,
        },
        mount(host: HTMLElement, options: { accessibilityLabel: string }) {
          calls.mounts += 1;
          surface = document.createElement("div");
          surface.setAttribute("aria-label", options.accessibilityLabel);
          host.appendChild(surface);
          return surface;
        },
        resize() { calls.resizes += 1; },
        setTheme() { calls.themes += 1; },
        setAccessibilityLabel(label: string) { surface?.setAttribute("aria-label", label); },
        setCursor(cursor: string) { if (surface !== null) surface.style.cursor = cursor; },
        render(frame: { revision: number; scene: { data: { candles: readonly unknown[]; viewportStartTime: number | null; viewportEndTime: number | null } }; invalidations: readonly string[] }) {
          if (second) calls.secondInstanceRenders += 1;
          else calls.renders.push({
            revision: frame.revision,
            candleCount: frame.scene.data.candles.length,
            viewportStartTime: frame.scene.data.viewportStartTime,
            viewportEndTime: frame.scene.data.viewportEndTime,
            invalidations: [...frame.invalidations],
          });
        },
        renderOverlay() { calls.overlays += 1; },
        dispose() {
          calls.disposals += 1;
          surface?.remove();
          surface = null;
        },
      };
    };
    const host = document.createElement("div");
    host.style.width = "320px";
    host.style.height = "220px";
    document.body.appendChild(host);
    const chart = withRendererFactoryOverride(host, () => makeRenderer(), () => createChart(host, { width: 320, height: 220, autoSize: false }));
    const candles = [
      { time: 1_700_000_000_000, open: 100, high: 102, low: 98, close: 101 },
      { time: 1_700_000_060_000, open: 101, high: 104, low: 100, close: 103 },
    ];
    chart.setData(candles);
    chart.setOptions({ theme: "light" });
    const fullRendersBeforeCrosshair = calls.renders.length;
    chart.setCrosshairAtTime(candles[0]!.time);
    const crosshairOnlyAvoidedScenePaint = calls.renders.length === fullRendersBeforeCrosshair && calls.overlays === 1;
    chart.pan(1);
    chart.pan(-2);
    chart.pan(3);
    const latestViewport = chart.getVisibleTimeRange();
    chart.setOptions({ pricePrecision: 3 });
    const latestFrame = calls.renders.at(-1);
    const queuedViewportWasFlushedWithLatestScene = latestFrame?.invalidations.includes("viewport") === true
      && latestFrame.viewportStartTime === latestViewport.from
      && latestFrame.viewportEndTime === latestViewport.to;

    const secondHost = document.createElement("div");
    secondHost.style.width = "320px";
    secondHost.style.height = "220px";
    document.body.appendChild(secondHost);
    const secondChart = withRendererFactoryOverride(secondHost, () => makeRenderer(true), () => createChart(secondHost, { width: 320, height: 220, autoSize: false }));
    secondChart.setData(candles);
    secondChart.destroy();

    chart.pan(1);
    chart.destroy();
    const renderCountAtDispose = calls.renders.length;
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    const renderCountAfterDispose = calls.renders.length;

    const defaultHost = document.createElement("div");
    defaultHost.style.width = "320px";
    defaultHost.style.height = "220px";
    document.body.appendChild(defaultHost);
    const defaultChart = createChart(defaultHost, { width: 320, height: 220, autoSize: false });
    const defaultSurfaceIsCanvas = defaultHost.querySelector("canvas") !== null;
    defaultChart.destroy();
    return {
      calls,
      crosshairOnlyAvoidedScenePaint,
      queuedViewportWasFlushedWithLatestScene,
      renderCountAtDispose,
      renderCountAfterDispose,
      defaultSurfaceIsCanvas,
      canvasCountAfterDestroy: defaultHost.querySelectorAll("canvas").length,
      secondHostIsClean: secondHost.childElementCount === 0,
    };
  });

  expect(result.calls.mounts).toBe(2);
  expect(result.calls.resizes).toBeGreaterThanOrEqual(2);
  expect(result.calls.themes).toBeGreaterThanOrEqual(1);
  expect(result.calls.renders.some((frame) => frame.candleCount === 2)).toBe(true);
  expect(result.crosshairOnlyAvoidedScenePaint).toBe(true);
  expect(result.queuedViewportWasFlushedWithLatestScene).toBe(true);
  expect(result.calls.secondInstanceRenders).toBeGreaterThan(0);
  expect(result.calls.disposals).toBe(2);
  expect(result.renderCountAfterDispose).toBe(result.renderCountAtDispose);
  expect(result.defaultSurfaceIsCanvas).toBe(true);
  expect(result.canvasCountAfterDestroy).toBe(0);
  expect(result.secondHostIsClean).toBe(true);
});
