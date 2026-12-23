import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { ChartModel } from "../src/core/chart-model.js";
import { createChartCoordinateSystem, deviceToLogicalPixel, logicalToDevicePixel } from "../src/core/chart-coordinates.js";
import { RenderScheduler, type FrameClock } from "../src/renderer/render-scheduler.js";
import { fitCanvasLabelToBounds } from "../src/renderer/canvas-paint-utils.js";
import type { RendererInvalidation } from "../src/renderer/contract.js";

class ControlledFrameClock implements FrameClock {
  private nextId = 1;
  public readonly callbacks = new Map<number, () => void>();

  public request(callback: () => void): number {
    const id = this.nextId++;
    this.callbacks.set(id, callback);
    return id;
  }

  public cancel(handle: number): void {
    this.callbacks.delete(handle);
  }

  public fireAll(): void {
    const callbacks = [...this.callbacks.values()];
    this.callbacks.clear();
    callbacks.forEach((callback) => callback());
  }
}

test("shared coordinate system keeps pane, scale, RTL, resize, and high-DPI transforms consistent", () => {
  const model = new ChartModel();
  model.resize(800);
  const candles = Array.from({ length: 10 }, (_, index) => {
    const close = 100 + index * 2;
    return { time: 1_700_000_000_000 + index * 60_000, open: close - 1, high: close + 2, low: close - 3, close };
  });
  model.setData(candles);
  const signalPane = model.addPane({ id: "signal", height: 110, minHeight: 70 });
  const signal = model.addSeries("line", { id: "signal-line", pane: signalPane });
  model.setSeriesData(signal, candles.map((candle) => ({ time: candle.time, value: candle.close / 2 })));
  const data = model.getVisibleData();

  for (const mode of ["linear", "logarithmic", "percentage", "indexed"] as const) {
    const coordinates = createChartCoordinateSystem(data, { width: 800, height: 420, devicePixelRatio: 2 }, {
      direction: "rtl",
      priceScale: { mode, referencePrice: 100, autoScale: true, marginTop: 0, marginBottom: 0, axisVisible: true, axisPosition: "right" },
    });
    assert.equal(coordinates.panes.length, 2);
    assert.ok(coordinates.panes.every((pane) => pane.left >= 12 && pane.right <= 788 && pane.top >= 14 && pane.bottom <= 390));
    const first = data.times[0]!;
    const last = data.times.at(-1)!;
    assert.ok(coordinates.xForTime(first)! > coordinates.xForTime(last)!, "RTL reverses horizontal time coordinates");
    for (const time of [first, data.times[4]!, last]) {
      const x = coordinates.xForTime(time)!;
      assert.ok(Math.abs(coordinates.timeForX(x)! - time) < 0.001, `${mode} time inverse for ${time}`);
    }
    for (const [paneId, value] of [["main", 111], [signalPane, 55.5]] as const) {
      const y = coordinates.yForPrice(value, paneId)!;
      assert.ok(Math.abs(coordinates.priceForY(y, paneId)! - value) < 1e-8, `${mode} price inverse in ${paneId}`);
    }
    assert.equal(coordinates.size.devicePixelRatio, 2);
  }

  const leftAxis = createChartCoordinateSystem(data, { width: 800, height: 420, devicePixelRatio: 1 }, {
    direction: "ltr",
    priceScale: { mode: "linear", autoScale: true, marginTop: 0.08, marginBottom: 0.08, axisVisible: true, axisPosition: "left" },
  });
  const rightAxis = createChartCoordinateSystem(data, { width: 800, height: 420, devicePixelRatio: 1 }, {
    direction: "ltr",
    priceScale: { mode: "linear", autoScale: true, marginTop: 0.08, marginBottom: 0.08, axisVisible: true, axisPosition: "right" },
  });
  assert.equal(leftAxis.pane()?.left, 68);
  assert.equal(rightAxis.pane()?.left, 12);
  assert.equal(leftAxis.panes[0]?.bottom, leftAxis.panes[1]?.top! - 8);
  assert.equal(logicalToDevicePixel(10.25, 2), 21);
  assert.equal(deviceToLogicalPixel(21, 2), 10.5);
});

test("render scheduler coalesces frames, lets crosshair join a scene, and preserves sync invalidation", () => {
  const clock = new ControlledFrameClock();
  const flushes: RendererInvalidation[][] = [];
  const scheduler = new RenderScheduler(clock, (invalidations) => flushes.push([...invalidations]));

  scheduler.request("viewport", "frame");
  scheduler.request("data", "frame");
  scheduler.request("crosshair", "sync");
  assert.equal(flushes.length, 0, "transient interaction joins the queued scene");
  assert.equal(clock.callbacks.size, 1, "compatible frame requests share one callback");
  clock.fireAll();
  assert.deepEqual(flushes, [["viewport", "data", "crosshair"]]);

  scheduler.request("theme", "frame");
  scheduler.request("drawing", "sync");
  assert.equal(clock.callbacks.size, 0, "sync requests cancel a queued frame");
  assert.deepEqual(flushes[1], ["theme", "drawing"]);
});

test("render scheduler disposal cancels pending frames and isolates chart instances", () => {
  const clock = new ControlledFrameClock();
  const left: RendererInvalidation[][] = [];
  const right: RendererInvalidation[][] = [];
  const leftScheduler = new RenderScheduler(clock, (items) => left.push([...items]));
  const rightScheduler = new RenderScheduler(clock, (items) => right.push([...items]));
  leftScheduler.request("viewport", "frame");
  rightScheduler.request("layout", "frame");
  leftScheduler.dispose();
  clock.fireAll();
  assert.deepEqual(left, []);
  assert.deepEqual(right, [["layout"]]);
  rightScheduler.request("data", "sync");
  assert.deepEqual(right, [["layout"], ["data"]]);
});

test("time-axis labels stay inside pane bounds at both edges", () => {
  assert.deepEqual(fitCanvasLabelToBounds(4, 20, 0, 100), {
    x: 20,
    align: "right",
    left: 0,
    right: 20,
  });
  assert.deepEqual(fitCanvasLabelToBounds(96, 20, 0, 100), {
    x: 80,
    align: "left",
    left: 80,
    right: 100,
  });
  assert.deepEqual(fitCanvasLabelToBounds(50, 20, 0, 100), {
    x: 50,
    align: "center",
    left: 40,
    right: 60,
  });
  assert.equal(fitCanvasLabelToBounds(50, 101, 0, 100), null);
  assert.equal(fitCanvasLabelToBounds(Number.NaN, 10, 0, 100), null);
});

test("Chart core stays behind the renderer port and the concrete backend remains in composition", async () => {
  const chartSource = await readFile("src/chart.ts", "utf8");
  const factorySource = await readFile("src/renderer/renderer-factory.ts", "utf8");
  const hybridSource = await readFile("src/renderer/hybrid-renderer.ts", "utf8");
  assert.match(chartSource, /ChartRenderer/);
  assert.doesNotMatch(chartSource, /CanvasRenderer|WebGl2Renderer|HybridRenderer|renderer\/(canvas-renderer|hybrid-renderer|webgl)/);
  assert.match(factorySource, /CanvasRenderer/);
  assert.match(factorySource, /HybridRenderer/);
  assert.match(factorySource, /withRendererFactoryOverride/);
  assert.match(factorySource, /withRendererModeOverride/);
  assert.match(factorySource, /"canvas2d"/);
  assert.match(hybridSource, /new CanvasRenderer\("backdrop"\)/);
  assert.match(hybridSource, /new WebGl2Renderer/);
  assert.match(hybridSource, /activateFallback/);
});
