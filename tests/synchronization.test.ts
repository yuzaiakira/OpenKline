import test from "node:test";
import assert from "node:assert/strict";
import {
  ChartSynchronizationController,
  type ChartSynchronizationRange,
  type ChartSynchronizationTarget,
} from "../src/index.js";

type EventName = "crosshairMove" | "viewportChange" | "chartDestroy" | "dataUpdated" | "replayChange";

class FakeChart implements ChartSynchronizationTarget {
  private readonly listeners = new Map<EventName, Set<(event: never) => void>>();
  public readonly crosshair: Array<number | null> = [];
  public readonly ranges: ChartSynchronizationRange[] = [];
  public destroyed = false;
  private visibleRange: { from: number | null; to: number | null };

  public constructor(public readonly times: readonly number[], private readonly echo = false) {
    this.visibleRange = { from: times[0] ?? null, to: times.at(-1) ?? null };
  }

  public subscribe(name: EventName, handler: (event: never) => void): () => void {
    const handlers = this.listeners.get(name) ?? new Set<(event: never) => void>();
    handlers.add(handler);
    this.listeners.set(name, handlers);
    return () => handlers.delete(handler);
  }

  public setCrosshairAtTime(time: number | null): number | null {
    const resolved = time === null || this.times.length === 0 ? time : this.times.reduce((best, candidate) => Math.abs(candidate - time) < Math.abs(best - time) ? candidate : best, this.times[0]!);
    this.crosshair.push(resolved);
    if (this.echo) this.emit("crosshairMove", { time: resolved });
    return resolved;
  }

  public setVisibleTimeRange(range: ChartSynchronizationRange): void {
    this.ranges.push({ ...range });
    this.visibleRange = { from: range.from, to: range.to };
    if (this.echo) this.emit("viewportChange", range);
  }

  public getVisibleTimeRange(): { from: number | null; to: number | null } {
    return { ...this.visibleRange };
  }

  public emit(name: "crosshairMove", event: { time: number | null }): void;
  public emit(name: "viewportChange", event: ChartSynchronizationRange): void;
  public emit(name: "chartDestroy" | "dataUpdated" | "replayChange", event?: unknown): void;
  public emit(name: EventName, event?: unknown): void {
    if (name === "viewportChange") this.visibleRange = { ...(event as ChartSynchronizationRange) };
    for (const listener of this.listeners.get(name) ?? []) listener(event as never);
  }

  public destroy(): void {
    this.destroyed = true;
    this.emit("chartDestroy", { timestamp: Date.now() });
  }
}

test("registers charts and matches crosshairs by UTC time, not indexes", () => {
  const first = new FakeChart([1_000, 2_000, 3_500]);
  const second = new FakeChart([900, 1_800, 3_000, 5_000], true);
  const controller = new ChartSynchronizationController({ crosshair: true });
  controller.addChart("first", first);
  controller.addChart("second", second);

  first.emit("crosshairMove", { time: 3_420 });
  assert.deepEqual(second.crosshair, [3_000]);
  assert.deepEqual(controller.getChartIds(), ["first", "second"]);
  assert.equal(controller.hasChart("first"), true);
  controller.destroy();
  assert.deepEqual(controller.getChartIds(), []);
});

test("sync options can be independently enabled and disabled without affecting chart state", () => {
  const first = new FakeChart([1_000, 2_000]);
  const second = new FakeChart([1_000, 2_000]);
  const controller = new ChartSynchronizationController({ crosshair: true, visibleRange: false });
  controller.addChart("first", first);
  controller.addChart("second", second);

  first.emit("crosshairMove", { time: 1_900 });
  first.emit("viewportChange", { from: 1_000, to: 2_000 });
  assert.equal(second.crosshair.length, 1);
  assert.equal(second.ranges.length, 0);
  controller.setVisibleRangeEnabled(true);
  first.emit("viewportChange", { from: 1_000, to: 2_000 });
  assert.deepEqual(second.ranges, [{ from: 1_000, to: 2_000 }]);
  controller.setEnabled(false);
  first.emit("crosshairMove", { time: 1_000 });
  assert.equal(second.crosshair.length, 1);
  controller.setEnabled(true);
  controller.setCrosshairEnabled(false);
  first.emit("crosshairMove", { time: 1_000 });
  assert.equal(second.crosshair.length, 1);
});

test("deduplicates repeated forwarding and invalidates caches after data or replay changes", () => {
  const first = new FakeChart([1_000, 2_000]);
  const second = new FakeChart([1_000, 2_000]);
  const controller = new ChartSynchronizationController({ crosshair: true, visibleRange: true });
  controller.addChart("first", first);
  controller.addChart("second", second);

  first.emit("crosshairMove", { time: 1_000 });
  first.emit("crosshairMove", { time: 1_000 });
  first.emit("viewportChange", { from: 1_000, to: 2_000 });
  first.emit("viewportChange", { from: 1_000, to: 2_000 });
  assert.equal(second.crosshair.length, 1);
  assert.equal(second.ranges.length, 1);
  second.emit("dataUpdated", { kind: "set" });
  first.emit("crosshairMove", { time: 1_000 });
  second.emit("replayChange", { state: "idle" });
  first.emit("viewportChange", { from: 1_000, to: 2_000 });
  assert.equal(second.crosshair.length, 2);
  assert.equal(second.ranges.length, 2);
});

test("re-synchronizes after either chart independently changes crosshair or range", () => {
  const first = new FakeChart([1_000, 2_000, 3_000], true);
  const second = new FakeChart([1_000, 2_000, 3_000], true);
  const controller = new ChartSynchronizationController({ crosshair: true, visibleRange: true });
  controller.addChart("first", first);
  controller.addChart("second", second);

  first.emit("crosshairMove", { time: 1_000 });
  second.setCrosshairAtTime(3_000);
  first.emit("crosshairMove", { time: 1_000 });
  assert.deepEqual(second.crosshair, [1_000, 3_000, 1_000]);

  first.emit("viewportChange", { from: 1_000, to: 2_000 });
  second.setVisibleTimeRange({ from: 2_000, to: 3_000 });
  first.emit("viewportChange", { from: 1_000, to: 2_000 });
  assert.deepEqual(second.ranges, [
    { from: 1_000, to: 2_000 },
    { from: 2_000, to: 3_000 },
    { from: 1_000, to: 2_000 },
  ]);
});

test("independent changes while disabled are forwarded after re-enable", () => {
  const first = new FakeChart([1_000, 2_000, 3_000], true);
  const second = new FakeChart([1_000, 2_000, 3_000], true);
  const controller = new ChartSynchronizationController({ crosshair: true, visibleRange: true });
  controller.addChart("first", first);
  controller.addChart("second", second);

  first.emit("crosshairMove", { time: 1_000 });
  first.emit("viewportChange", { from: 1_000, to: 2_000 });
  controller.setEnabled(false);
  second.setCrosshairAtTime(3_000);
  second.setVisibleTimeRange({ from: 2_000, to: 3_000 });
  controller.setEnabled(true);
  first.emit("crosshairMove", { time: 1_000 });
  first.emit("viewportChange", { from: 1_000, to: 2_000 });

  assert.deepEqual(second.crosshair, [1_000, 3_000, 1_000]);
  assert.deepEqual(second.ranges, [
    { from: 1_000, to: 2_000 },
    { from: 2_000, to: 3_000 },
    { from: 1_000, to: 2_000 },
  ]);
});

test("removal, chart destruction, invalid input, and repeated disposal are safe", () => {
  const first = new FakeChart([1_000]);
  const second = new FakeChart([1_000]);
  const controller = new ChartSynchronizationController({ crosshair: true });
  const remove = controller.addChart("first", first);
  controller.addChart("second", second);
  assert.throws(() => controller.addChart("", new FakeChart([])), /non-empty/);
  assert.throws(() => controller.addChart("first", new FakeChart([])), /already registered/);
  assert.throws(() => controller.syncVisibleRange("first", { from: 2, to: 1 }), /ascending/);
  remove();
  assert.equal(controller.removeChart("first"), false);
  second.destroy();
  assert.deepEqual(controller.getChartIds(), []);
  controller.destroy();
  controller.destroy();
  assert.throws(() => controller.addChart("after-destroy", new FakeChart([])), /destroyed/);
});

test("repeated create/dispose cycles return to an empty registration set without forwarding to disposed charts", () => {
  const cycles = 8;
  for (let cycle = 0; cycle < cycles; cycle += 1) {
    const charts = Array.from({ length: 4 }, (_, index) => new FakeChart([1_000 + index, 2_000 + index]));
    const controller = new ChartSynchronizationController({ crosshair: true, visibleRange: true });
    charts.forEach((chart, index) => controller.addChart(`panel-${index}`, chart));
    assert.deepEqual(controller.getChartIds(), ["panel-0", "panel-1", "panel-2", "panel-3"]);
    charts[0]!.emit("crosshairMove", { time: 1_500 });
    assert.equal(charts[1]!.crosshair.length, 1);
    charts[3]!.destroy();
    assert.equal(controller.hasChart("panel-3"), false);
    controller.destroy();
    assert.deepEqual(controller.getChartIds(), []);
    charts[0]!.emit("crosshairMove", { time: 1_800 });
    assert.equal(charts[1]!.crosshair.length, 1);
  }
});

test("an old unregister callback cannot remove a replacement chart with the same id", () => {
  const first = new FakeChart([1_000, 2_000]);
  const replacement = new FakeChart([1_500, 2_500]);
  const peer = new FakeChart([1_000, 2_000]);
  const controller = new ChartSynchronizationController({ crosshair: true });
  const unregisterOld = controller.addChart("panel-1", first);
  unregisterOld();
  controller.addChart("panel-1", replacement);
  controller.addChart("panel-2", peer);

  unregisterOld();
  replacement.emit("crosshairMove", { time: 2_400 });

  assert.equal(controller.hasChart("panel-1"), true);
  assert.deepEqual(peer.crosshair, [2_000]);
  controller.destroy();
});

test("registration failure rolls back every subscription already acquired", () => {
  const controller = new ChartSynchronizationController();
  let activeSubscriptions = 0;
  const target: ChartSynchronizationTarget = {
    subscribe(name, _handler) {
      if (name === "viewportChange") throw new Error("subscription setup failed");
      activeSubscriptions += 1;
      return () => { activeSubscriptions -= 1; };
    },
    setCrosshairAtTime: () => null,
    setVisibleTimeRange: () => undefined,
    getVisibleTimeRange: () => ({ from: null, to: null }),
  };

  assert.throws(() => controller.addChart("partial", target), /subscription setup failed/);
  assert.equal(activeSubscriptions, 0);
  assert.equal(controller.hasChart("partial"), false);
  controller.destroy();
});

test("unregister attempts every cleanup even when one subscription disposer throws", () => {
  const controller = new ChartSynchronizationController();
  let disposed = 0;
  const target: ChartSynchronizationTarget = {
    subscribe(name) {
      return () => {
        disposed += 1;
        if (name === "dataUpdated") throw new Error("cleanup failed");
      };
    },
    setCrosshairAtTime: () => null,
    setVisibleTimeRange: () => undefined,
    getVisibleTimeRange: () => ({ from: null, to: null }),
  };
  const unregister = controller.addChart("throwing", target);

  assert.throws(() => unregister(), /cleanup failed/);
  assert.equal(disposed, 5);
  assert.equal(controller.hasChart("throwing"), false);
  unregister();
  controller.destroy();
});
