export interface ChartSynchronizationRange {
  readonly from: number;
  readonly to: number;
}

export interface ChartSynchronizationCrosshairEvent {
  readonly time: number | null;
}

export interface ChartSynchronizationTarget {
  subscribe(name: "crosshairMove", handler: (event: ChartSynchronizationCrosshairEvent) => void): () => void;
  subscribe(name: "viewportChange", handler: (range: ChartSynchronizationRange) => void): () => void;
  subscribe(name: "chartDestroy", handler: (event: { readonly timestamp: number }) => void): () => void;
  subscribe(name: "dataUpdated", handler: (event: unknown) => void): () => void;
  subscribe(name: "replayChange", handler: (event: unknown) => void): () => void;
  setCrosshairAtTime(time: number | null): number | null;
  setVisibleTimeRange(range: ChartSynchronizationRange): void;
  getVisibleTimeRange(): { readonly from: number | null; readonly to: number | null };
}

export interface ChartSynchronizationOptions {
  readonly enabled?: boolean;
  readonly crosshair?: boolean;
  readonly visibleRange?: boolean;
}

export interface ChartSynchronizationResolvedOptions {
  readonly enabled: boolean;
  readonly crosshair: boolean;
  readonly visibleRange: boolean;
}

interface ChartRegistration {
  readonly target: ChartSynchronizationTarget;
  readonly generation: number;
  readonly unsubscribers: Array<() => void>;
  active: boolean;
}

const DEFAULT_OPTIONS: ChartSynchronizationResolvedOptions = {
  enabled: true,
  crosshair: false,
  visibleRange: false,
};

/**
 * Opt-in synchronization for independent Chart instances.
 *
 * The controller forwards UTC coordinates through the public Chart contract.
 * Target charts remain responsible for nearest-bar matching, replay limits,
 * range clamping, price scales, and rendering. No OHLCV data is shared.
 */
export class ChartSynchronizationController {
  private readonly charts = new Map<string, ChartRegistration>();
  private readonly lastCrosshair = new Map<string, number | null>();
  private readonly lastVisibleRange = new Map<string, ChartSynchronizationRange>();
  private options: ChartSynchronizationResolvedOptions;
  private crosshairPropagation = false;
  private visibleRangePropagation = false;
  private destroyed = false;
  private nextGeneration = 1;

  public constructor(options: ChartSynchronizationOptions = {}) {
    this.options = resolveOptions(options);
  }

  /** Register a chart and return an idempotent unregister function. */
  public addChart(id: string, target: ChartSynchronizationTarget): () => void {
    this.assertUsable();
    const normalizedId = validateId(id);
    if (this.charts.has(normalizedId)) throw new Error(`A synchronization chart is already registered: ${normalizedId}`);

    const registration: ChartRegistration = {
      target,
      generation: this.nextGeneration++,
      unsubscribers: [],
      active: true,
    };
    this.charts.set(normalizedId, registration);
    const remove = (): void => { this.removeRegistration(normalizedId, registration); };
    const current = (callback: () => void): void => {
      if (this.isCurrent(normalizedId, registration)) callback();
    };
    const trackUnsubscriber = (unsubscribe: () => void): void => {
      if (typeof unsubscribe !== "function") throw new Error("Synchronization subscription must return an unsubscribe function");
      if (registration.active) registration.unsubscribers.push(unsubscribe);
      else unsubscribe();
    };
    try {
      trackUnsubscriber(target.subscribe("crosshairMove", (event) => current(() => {
        if (this.crosshairPropagation) return;
        this.clearCrosshairCache(normalizedId);
        this.syncCrosshair(normalizedId, event.time);
      })));
      trackUnsubscriber(target.subscribe("viewportChange", () => current(() => {
        if (this.visibleRangePropagation) return;
        this.clearVisibleRangeCache(normalizedId);
        const range = target.getVisibleTimeRange();
        if (range.from !== null && range.to !== null) this.syncVisibleRange(normalizedId, { from: range.from, to: range.to });
      })));
      trackUnsubscriber(target.subscribe("chartDestroy", remove));
      trackUnsubscriber(target.subscribe("dataUpdated", () => current(() => this.clearTargetCache(normalizedId))));
      trackUnsubscriber(target.subscribe("replayChange", () => current(() => this.clearTargetCache(normalizedId))));
    } catch (error) {
      try { this.removeRegistration(normalizedId, registration); } catch { /* preserve subscription setup error */ }
      throw error;
    }
    return remove;
  }

  /** Remove one chart and all listeners owned by the controller. */
  public removeChart(id: string): boolean {
    const normalizedId = validateId(id);
    const registration = this.charts.get(normalizedId);
    if (registration === undefined) return false;
    return this.removeRegistration(normalizedId, registration);
  }

  public hasChart(id: string): boolean {
    return this.charts.has(validateId(id));
  }

  public getChartIds(): string[] {
    return [...this.charts.keys()];
  }

  public getOptions(): ChartSynchronizationResolvedOptions {
    return { ...this.options };
  }

  public setOptions(options: ChartSynchronizationOptions): void {
    this.assertUsable();
    this.options = resolveOptions({ ...this.options, ...options });
  }

  public setEnabled(enabled: boolean): void {
    this.setOptions({ enabled: validateBoolean(enabled, "enabled") });
  }

  public setCrosshairEnabled(enabled: boolean): void {
    this.setOptions({ crosshair: validateBoolean(enabled, "crosshair") });
  }

  public setVisibleRangeEnabled(enabled: boolean): void {
    this.setOptions({ visibleRange: validateBoolean(enabled, "visibleRange") });
  }

  /** Explicitly forward a UTC crosshair time from a registered source chart. */
  public syncCrosshair(sourceChartId: string, time: number | null): void {
    this.assertUsable();
    const sourceId = validateId(sourceChartId);
    if (!this.options.enabled || !this.options.crosshair || this.crosshairPropagation || !this.charts.has(sourceId)) return;
    if (time !== null && !Number.isFinite(time)) throw new Error("Synchronization crosshair time must be finite or null");
    this.clearCrosshairCache(sourceId);
    this.crosshairPropagation = true;
    try {
      for (const [targetId, registration] of [...this.charts]) {
        if (!this.isCurrent(targetId, registration)) continue;
        if (targetId === sourceId || this.lastCrosshair.get(targetId) === time) continue;
        registration.target.setCrosshairAtTime(time);
        if (this.isCurrent(targetId, registration)) this.lastCrosshair.set(targetId, time);
      }
    } finally {
      this.crosshairPropagation = false;
    }
  }

  /** Explicitly forward UTC visible boundaries from a registered source chart. */
  public syncVisibleRange(sourceChartId: string, range: ChartSynchronizationRange): void {
    this.assertUsable();
    const sourceId = validateId(sourceChartId);
    validateRange(range);
    if (!this.options.enabled || !this.options.visibleRange || this.visibleRangePropagation || !this.charts.has(sourceId)) return;
    this.clearVisibleRangeCache(sourceId);
    this.visibleRangePropagation = true;
    try {
      for (const [targetId, registration] of [...this.charts]) {
        if (!this.isCurrent(targetId, registration)) continue;
        if (targetId === sourceId || rangesEqual(this.lastVisibleRange.get(targetId), range)) continue;
        registration.target.setVisibleTimeRange(range);
        if (this.isCurrent(targetId, registration)) this.lastVisibleRange.set(targetId, { from: range.from, to: range.to });
      }
    } finally {
      this.visibleRangePropagation = false;
    }
  }

  /** Dispose all registrations. Reuse requires constructing a new controller. */
  public destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    const errors: unknown[] = [];
    for (const [id, registration] of [...this.charts]) {
      try { this.removeRegistration(id, registration); } catch (error) { errors.push(error); }
    }
    this.lastCrosshair.clear();
    this.lastVisibleRange.clear();
    if (errors.length > 0) throw new AggregateError(errors, "Synchronization controller cleanup failed");
  }

  private clearTargetCache(id: string): void {
    this.clearCrosshairCache(id);
    this.clearVisibleRangeCache(id);
  }

  private clearCrosshairCache(id: string): void {
    this.lastCrosshair.delete(id);
  }

  private clearVisibleRangeCache(id: string): void {
    this.lastVisibleRange.delete(id);
  }

  private isCurrent(id: string, registration: ChartRegistration): boolean {
    const current = this.charts.get(id);
    return !this.destroyed && registration.active && current === registration && current.generation === registration.generation;
  }

  private removeRegistration(id: string, registration: ChartRegistration): boolean {
    if (!registration.active) return false;
    registration.active = false;
    const isCurrent = this.charts.get(id) === registration;
    if (isCurrent) {
      this.charts.delete(id);
      this.clearTargetCache(id);
    }
    const errors: unknown[] = [];
    for (const unsubscribe of registration.unsubscribers.splice(0).reverse()) {
      try { unsubscribe(); } catch (error) { errors.push(error); }
    }
    if (errors.length > 0) throw new AggregateError(errors, `Synchronization chart cleanup failed: ${id}`);
    return isCurrent;
  }

  private assertUsable(): void {
    if (this.destroyed) throw new Error("Chart synchronization controller has been destroyed");
  }
}

function resolveOptions(options: ChartSynchronizationOptions): ChartSynchronizationResolvedOptions {
  return {
    enabled: options.enabled === undefined ? DEFAULT_OPTIONS.enabled : validateBoolean(options.enabled, "enabled"),
    crosshair: options.crosshair === undefined ? DEFAULT_OPTIONS.crosshair : validateBoolean(options.crosshair, "crosshair"),
    visibleRange: options.visibleRange === undefined ? DEFAULT_OPTIONS.visibleRange : validateBoolean(options.visibleRange, "visibleRange"),
  };
}

function validateId(id: string): string {
  if (typeof id !== "string" || id.trim().length === 0) throw new Error("Synchronization chart id must be a non-empty string");
  return id;
}

function validateBoolean(value: boolean, label: string): boolean {
  if (typeof value !== "boolean") throw new Error(`Synchronization ${label} must be boolean`);
  return value;
}

function validateRange(range: ChartSynchronizationRange): void {
  if (!Number.isFinite(range.from) || !Number.isFinite(range.to) || range.from > range.to) {
    throw new Error("Synchronization visible range must contain finite ascending boundaries");
  }
}

function rangesEqual(left: ChartSynchronizationRange | undefined, right: ChartSynchronizationRange): boolean {
  return left?.from === right.from && left.to === right.to;
}
