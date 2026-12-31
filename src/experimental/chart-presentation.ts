import type { Chart } from "../chart.js";
import type { Candle, SeriesStyle } from "../types.js";
import type { ReplayApi, ReplayOptions, ReplayStatus } from "../replay/types.js";
import { readChartIndicatorOutputs } from "../internal/chart-indicator-output-access.js";
import { readChartSourceData } from "../internal/chart-source-data-access.js";
import { runChartPresentationMutation } from "../internal/chart-presentation-mutation.js";
import {
  FinancialTransformationEngine,
  type FinancialTransformationSettings,
} from "./financial-transformations.js";
import {
  createTimeAlignedFinancialResult,
  equivolumeWidths,
} from "./financial-display-domain.js";
import {
  SyntheticFinancialChart,
  type SyntheticFinancialChartOptions,
  type SyntheticFinancialDrawing,
  type SyntheticFinancialIndicatorLine,
} from "./synthetic-financial-chart.js";
import { ExperimentalChartStyleController, isSyntheticFinancialStyle } from "./chart-styles.js";
import { CHART_STYLE_REGISTRY, type ChartStyleId } from "./chart-style-registry.js";

export interface ExperimentalChartPresentationOptions {
  readonly idPrefix?: string;
  readonly style?: ChartStyleId;
  readonly seriesStyle?: SeriesStyle;
  readonly financialSettings?: FinancialTransformationSettings;
  readonly synthetic?: SyntheticFinancialChartOptions;
  readonly equivolume?: { readonly minimumWidth?: number; readonly maximumWidth?: number };
}

/**
 * Coordinates the shared Chart series controller with the synthetic display
 * adapter. Source candles remain owned by Chart and financial transforms stay
 * in FinancialTransformationEngine.
 */
export class ExperimentalChartPresentation {
  private styles: ExperimentalChartStyleController;
  private readonly options: ExperimentalChartPresentationOptions;
  private readonly styleSeriesPrefix: string;
  private source: Candle[];
  private selectedStyle: ChartStyleId;
  private financialSettings: FinancialTransformationSettings | null;
  private currentSeriesStyle: SeriesStyle;
  private engine: FinancialTransformationEngine | null = null;
  private engineSettingsKey = "";
  private synthetic: SyntheticFinancialChart | null = null;
  private syntheticMode: "synthetic-index" | "variable-width" | null = null;
  private replaySourceCount: number | null = null;
  private sourceRevision = 0;
  private chartSourceRevision = 0;
  private chartMutationDepth = 0;
  private readonly indicatorUnsubscribe: () => void;
  private readonly dataUnsubscribe: () => void;
  private readonly crosshairUnsubscribe: () => void;
  private readonly viewportUnsubscribe: () => void;
  private readonly drawingSelectionUnsubscribe: () => void;
  private readonly replayBindings = new Set<ReplayApi>();
  private disposed = false;

  public constructor(
    private readonly chart: Chart,
    private readonly host: HTMLElement,
    candles: readonly Candle[],
    options: ExperimentalChartPresentationOptions = {},
  ) {
    this.options = options;
    this.styleSeriesPrefix = options.idPrefix ?? "experimental-chart-style";
    this.selectedStyle = options.style ?? "candlestick";
    this.financialSettings = options.financialSettings ?? defaultFinancialSettings(this.selectedStyle);
    this.currentSeriesStyle = { ...(options.seriesStyle ?? {}) };
    this.removeRestoredStyleSeries();
    this.styles = new ExperimentalChartStyleController(chart, candles, {
      idPrefix: this.styleSeriesPrefix,
      style: this.currentSeriesStyle,
    });
    this.source = chart.getData();
    this.chartSourceRevision = readChartSourceData(chart)?.revision ?? 0;
    this.indicatorUnsubscribe = chart.subscribe("indicatorChange", () => this.syncIndicators());
    this.dataUnsubscribe = chart.subscribe("dataUpdated", (event) => {
      this.syncIndicators();
      this.syncChartSource(event.kind, event.time);
    });
    this.crosshairUnsubscribe = chart.subscribe("crosshairMove", (event) => this.synthetic?.setCrosshairSourceTime(event.time, event.price));
    this.viewportUnsubscribe = chart.subscribe("viewportChange", () => {
      const range = chart.getVisibleTimeRange();
      if (range.from !== null && range.to !== null) this.synthetic?.setSourceVisibleTimeRange({ from: range.from, to: range.to });
    });
    this.drawingSelectionUnsubscribe = chart.subscribe("drawingSelection", () => {
      this.syncDrawings();
      this.synthetic?.setSelectedDrawings(this.chart.getSelectedDrawingIds());
    });
    this.setStyle(this.selectedStyle, options.financialSettings);
  }

  public getStyle(): ChartStyleId { this.assertAlive(); return this.selectedStyle; }

  public getRendererBackend(): "chart-renderer" | "canvas2d" | "webgl2" | "canvas2d-fallback" {
    this.assertAlive();
    return this.synthetic === null ? "chart-renderer" : this.synthetic.backend;
  }

  /**
   * Creates the Chart-owned replay controller over this presentation's
   * authoritative source candles and keeps synthetic displays on the same
   * inclusive source-bar cursor. Display indices are never used as replay
   * positions. Disposing this presentation exits and releases its bindings.
   */
  public createReplay(options: Omit<ReplayOptions, "source"> = {}): ReplayApi {
    this.assertAlive();
    const sourceRevision = this.sourceRevision;
    const replay = this.chart.createReplay({ ...options, source: this.source });
    let active = false;
    let disposed = false;
    let unsubscribe = () => {};
    const sync = (status: ReplayStatus): void => {
      if (disposed) return;
      if (status.state === "idle") {
        if (active) {
          active = false;
          if (!this.disposed) this.resetReplay();
        }
        return;
      }
      if (status.state === "disposed") return;
      active = true;
      if (!this.disposed) {
        // The Chart-owned replay source is immutable during replay. If an
        // unexpected presentation rebind changes its revision, exit instead
        // of retaining a stale, equal-length derived prefix.
        if (this.sourceRevision !== sourceRevision) {
          replay.exit();
          return;
        }
        const sourceCount = status.currentIndex === null ? 0 : status.currentIndex + 1;
        const previousCount = this.replaySourceCount;
        if (previousCount === sourceCount) return;
        if (previousCount !== null && sourceCount === previousCount + 1) this.advanceReplay(1);
        else if (previousCount !== null && sourceCount === previousCount - 1) this.rewindReplay(1);
        else this.setReplayPosition(sourceCount);
      }
    };
    unsubscribe = replay.subscribe(sync);
    const binding: ReplayApi = {
      getStatus: () => replay.getStatus(),
      subscribe: (listener) => replay.subscribe(listener),
      start: () => replay.start(),
      play: () => replay.play(),
      pause: () => replay.pause(),
      resume: () => replay.resume(),
      stepForward: () => replay.stepForward(),
      stepBackward: () => replay.stepBackward(),
      seekToBar: (index) => replay.seekToBar(index),
      seekToTimestamp: (timestamp) => replay.seekToTimestamp(timestamp),
      setSpeed: (speed) => replay.setSpeed(speed),
      jumpToStart: () => replay.jumpToStart(),
      jumpToLatest: () => replay.jumpToLatest(),
      exit: () => replay.exit(),
      reset: () => replay.reset(),
      dispose: () => {
        if (disposed) return;
        try {
          if (replay.getStatus().state !== "idle" && replay.getStatus().state !== "disposed") replay.exit();
        } finally {
          disposed = true;
          unsubscribe();
          replay.dispose();
          this.replayBindings.delete(binding);
        }
      },
    };
    this.replayBindings.add(binding);
    return binding;
  }

  public setStyle(style: ChartStyleId, financialSettings?: FinancialTransformationSettings, seriesStyle?: SeriesStyle): void {
    this.assertAlive();
    if (seriesStyle !== undefined) this.currentSeriesStyle = { ...this.currentSeriesStyle, ...seriesStyle };
    if (style === "equivolume" || isSyntheticFinancialStyle(style)) {
      const settings = style === "equivolume" ? null : financialSettings ?? defaultFinancialSettings(style);
      if (settings !== null && settings.kind !== style) throw new RangeError("Financial settings do not match selected style");
      this.selectedStyle = style;
      this.financialSettings = settings;
      runChartPresentationMutation(this.chart, () => this.styles.setStyle("candlestick", this.currentSeriesStyle));
      this.configureSynthetic(settings);
      return;
    }
    this.destroySynthetic();
    this.selectedStyle = style;
    this.financialSettings = null;
    runChartPresentationMutation(this.chart, () => this.styles.setStyle(style, this.currentSeriesStyle));
  }

  /** Rebinds renderer state after the owning Chart restores a workspace. */
  public rebind(candles: readonly Candle[] = this.chart.getData()): void {
    this.assertAlive();
    this.assertSourceMutationAllowed();
    const style = this.selectedStyle;
    const settings = this.financialSettings;
    this.destroySynthetic();
    this.styles.dispose();
    this.removeRestoredStyleSeries();
    const snapshot = candles.map((candle) => ({ ...candle }));
    this.source = snapshot;
    this.sourceRevision += 1;
    this.chartSourceRevision = readChartSourceData(this.chart)?.revision ?? this.chartSourceRevision;
    this.styles = new ExperimentalChartStyleController(this.chart, snapshot, {
      idPrefix: this.styleSeriesPrefix,
      style: this.currentSeriesStyle,
    });
    this.selectedStyle = "candlestick";
    this.setStyle(style, settings ?? undefined, this.currentSeriesStyle);
  }

  public setData(candles: readonly Candle[]): void {
    this.assertAlive();
    this.assertSourceMutationAllowed();
    const snapshot = candles.map((candle) => ({ ...candle }));
    this.withChartMutation(() => this.styles.setData(snapshot));
    this.source = snapshot;
    this.sourceRevision += 1;
    if (this.selectedStyle === "equivolume") this.renderEquivolume();
    else if (isSyntheticFinancialStyle(this.selectedStyle)) {
      const settings = this.financialSettings;
      if (settings === null) throw new Error("Synthetic financial settings were not initialized");
      this.ensureEngine(settings).setData(snapshot);
      this.renderSyntheticResult(this.engine!.getResult());
    }
  }

  /** Adopts data already installed by the owning Chart without resetting its workspace state. */
  public adoptData(candles: readonly Candle[]): void {
    this.assertAlive();
    this.assertSourceMutationAllowed();
    const snapshot = candles.map((candle) => ({ ...candle }));
    this.withChartMutation(() => this.styles.adoptPreparedData(snapshot));
    this.source = snapshot;
    this.sourceRevision += 1;
    if (this.selectedStyle === "equivolume") this.renderEquivolume();
    else if (isSyntheticFinancialStyle(this.selectedStyle)) {
      const settings = this.financialSettings;
      if (settings === null) throw new Error("Synthetic financial settings were not initialized");
      this.ensureEngine(settings).setData(snapshot);
      this.renderSyntheticResult(this.engine!.getResult());
    }
  }

  /** Applies a latest candle update or a historical correction by timestamp. */
  public update(candle: Candle): void {
    this.assertAlive();
    this.assertSourceMutationAllowed();
    const last = this.source.at(-1);
    if (last === undefined || candle.time > last.time) {
      if (isSyntheticFinancialStyle(this.selectedStyle)) {
        const delta = this.requireEngine().appendIncremental(candle);
        this.withChartMutation(() => this.styles.update(candle));
        this.source.push({ ...candle });
        this.sourceRevision += 1;
        this.synthetic?.applyDelta(delta, { kind: "append", candle });
      } else {
        this.withChartMutation(() => this.styles.update(candle));
        this.source.push({ ...candle });
        this.sourceRevision += 1;
        if (this.selectedStyle === "equivolume") this.renderEquivolume();
      }
      return;
    }
    if (candle.time === last.time) {
      if (isSyntheticFinancialStyle(this.selectedStyle)) {
        const delta = this.requireEngine().replaceLatestIncremental(candle);
        this.withChartMutation(() => this.styles.update(candle));
        this.source[this.source.length - 1] = { ...candle };
        this.sourceRevision += 1;
        this.synthetic?.applyDelta(delta, { kind: "replace-latest", candle });
      } else {
        this.withChartMutation(() => this.styles.update(candle));
        this.source[this.source.length - 1] = { ...candle };
        this.sourceRevision += 1;
        if (this.selectedStyle === "equivolume") this.renderEquivolume();
      }
      return;
    }
    const index = this.findSourceIndex(candle.time);
    if (index < 0) throw new RangeError("Historical correction timestamp was not found");
    if (isSyntheticFinancialStyle(this.selectedStyle)) {
      const delta = this.requireEngine().correctIncremental(index, candle);
      this.withChartMutation(() => this.styles.update(candle));
      this.source[index] = { ...candle };
      this.sourceRevision += 1;
      this.synthetic?.applyDelta(delta, { kind: "correct", index, candle });
    } else {
      this.withChartMutation(() => this.styles.update(candle));
      this.source[index] = { ...candle };
      this.sourceRevision += 1;
      if (this.selectedStyle === "equivolume") this.renderEquivolume();
    }
  }

  /** Applies a source update already installed by the owning Chart. */
  public adoptUpdate(candle: Candle): void {
    this.assertAlive();
    this.assertSourceMutationAllowed();
    const last = this.source.at(-1);
    if (last === undefined || candle.time > last.time) {
      const delta = isSyntheticFinancialStyle(this.selectedStyle) ? this.requireEngine().appendIncremental(candle) : null;
      this.withChartMutation(() => this.styles.adoptUpdate(candle));
      this.source.push({ ...candle });
      this.sourceRevision += 1;
      if (delta !== null) this.synthetic?.applyDelta(delta, { kind: "append", candle });
      else if (this.selectedStyle === "equivolume") this.renderEquivolume();
      return;
    }
    if (candle.time === last.time) {
      const delta = isSyntheticFinancialStyle(this.selectedStyle) ? this.requireEngine().replaceLatestIncremental(candle) : null;
      this.withChartMutation(() => this.styles.adoptUpdate(candle));
      this.source[this.source.length - 1] = { ...candle };
      this.sourceRevision += 1;
      if (delta !== null) this.synthetic?.applyDelta(delta, { kind: "replace-latest", candle });
      else if (this.selectedStyle === "equivolume") this.renderEquivolume();
      return;
    }
    const index = this.findSourceIndex(candle.time);
    if (index < 0) throw new RangeError("Historical correction timestamp was not found");
    const delta = isSyntheticFinancialStyle(this.selectedStyle) ? this.requireEngine().correctIncremental(index, candle) : null;
    this.withChartMutation(() => this.styles.adoptUpdate(candle));
    this.source[index] = { ...candle };
    this.sourceRevision += 1;
    if (delta !== null) this.synthetic?.applyDelta(delta, { kind: "correct", index, candle });
    else if (this.selectedStyle === "equivolume") this.renderEquivolume();
  }

  public insert(index: number, candle: Candle): void {
    this.assertAlive();
    this.assertSourceMutationAllowed();
    if (!Number.isInteger(index) || index < 0 || index > this.source.length) throw new RangeError("Insertion index is outside the source history");
    const before = this.source[index - 1];
    const after = this.source[index];
    if ((before !== undefined && before.time >= candle.time) || (after !== undefined && after.time <= candle.time)) throw new RangeError("Inserted candle must preserve strict source-time ordering");
    const candidate = this.source.slice();
    candidate.splice(index, 0, { ...candle });
    if (isSyntheticFinancialStyle(this.selectedStyle)) {
      const delta = this.requireEngine().insertIncremental(index, candle);
      this.withChartMutation(() => this.styles.setData(candidate));
      this.source = candidate;
      this.sourceRevision += 1;
      this.synthetic?.applyDelta(delta, { kind: "insert", index, candle });
    } else {
      this.withChartMutation(() => this.styles.setData(candidate));
      this.source = candidate;
      this.sourceRevision += 1;
      if (this.selectedStyle === "equivolume") this.renderEquivolume();
    }
  }

  public setTheme(theme: Partial<NonNullable<SyntheticFinancialChartOptions["theme"]>>): void {
    this.assertAlive();
    this.synthetic?.setTheme(theme);
  }

  public setIndicators(indicators: readonly SyntheticFinancialIndicatorLine[]): void {
    this.assertAlive();
    this.synthetic?.setIndicators(indicators);
  }

  public setDrawings(drawings: readonly SyntheticFinancialDrawing[]): void {
    this.assertAlive();
    this.synthetic?.setDrawings(drawings);
    this.synthetic?.setSelectedDrawings(this.chart.getSelectedDrawingIds());
  }

  public fitContent(): void { this.assertAlive(); this.synthetic?.fitContent(); }

  public setReplayPosition(sourceCount: number): void {
    this.assertAlive();
    if (!Number.isInteger(sourceCount) || sourceCount < 0 || sourceCount > this.source.length) throw new RangeError("Replay source position is outside the available history");
    if (this.selectedStyle === "equivolume") {
      this.replaySourceCount = sourceCount;
      this.renderEquivolume(this.source, sourceCount);
      this.syncIndicators();
      return;
    }
    if (!isSyntheticFinancialStyle(this.selectedStyle)) return;
    this.replaySourceCount = sourceCount;
    const result = this.requireEngine().setReplayPosition(sourceCount);
    this.renderSyntheticResult(result, this.source, sourceCount);
  }

  public advanceReplay(sourceCount = 1): void {
    this.assertAlive();
    if (this.selectedStyle === "equivolume") {
      this.setReplayPosition(Math.min(this.source.length, (this.replaySourceCount ?? this.source.length) + sourceCount));
      return;
    }
    if (!isSyntheticFinancialStyle(this.selectedStyle)) return;
    const result = this.requireEngine().advanceReplay(sourceCount);
    this.replaySourceCount = result.sourceCount;
    this.renderSyntheticResult(result, this.source, result.sourceCount);
  }

  public rewindReplay(sourceCount = 1): void {
    this.assertAlive();
    if (this.selectedStyle === "equivolume") {
      this.setReplayPosition(Math.max(0, (this.replaySourceCount ?? this.source.length) - sourceCount));
      return;
    }
    if (!isSyntheticFinancialStyle(this.selectedStyle)) return;
    const result = this.requireEngine().rewindReplay(sourceCount);
    this.replaySourceCount = result.sourceCount;
    this.renderSyntheticResult(result, this.source, result.sourceCount);
  }

  public resetReplay(): void {
    this.assertAlive();
    if (this.replaySourceCount === null) return;
    if (this.selectedStyle === "equivolume") {
      this.replaySourceCount = null;
      this.renderEquivolume(this.source);
      this.syncIndicators();
      return;
    }
    if (!isSyntheticFinancialStyle(this.selectedStyle)) {
      this.replaySourceCount = null;
      return;
    }
    const settings = this.financialSettings;
    if (settings === null) return;
    this.replaySourceCount = null;
    const result = this.ensureEngine(settings).setData(this.source);
    this.renderSyntheticResult(result);
  }

  public getSourceSnapshot(): Candle[] {
    this.assertAlive();
    return this.source.map((candle) => ({ ...candle }));
  }

  public getSourceCount(): number {
    this.assertAlive();
    return this.source.length;
  }

  /** Returns one defensive source candle without materializing the full history. */
  public getSourceCandle(index: number): Candle | null {
    this.assertAlive();
    if (!Number.isInteger(index) || index < 0 || index >= this.source.length) return null;
    return { ...this.source[index]! };
  }

  public dispose(): void {
    if (this.disposed) return;
    for (const replay of [...this.replayBindings]) replay.dispose();
    this.disposed = true;
    this.destroySynthetic();
    this.styles.dispose();
    this.indicatorUnsubscribe();
    this.dataUnsubscribe();
    this.crosshairUnsubscribe();
    this.viewportUnsubscribe();
    this.drawingSelectionUnsubscribe();
    this.source = [];
  }

  private configureSynthetic(settings: FinancialTransformationSettings | null): void {
    const mode = settings === null ? "variable-width" : "synthetic-index";
    if (this.syntheticMode !== mode) {
      this.destroySynthetic();
      this.syntheticMode = mode;
      const onCrosshair = this.options.synthetic?.onCrosshair;
      const onVisibleSourceRangeChange = this.options.synthetic?.onVisibleSourceRangeChange;
      this.synthetic = new SyntheticFinancialChart(this.host, {
        ...this.options.synthetic,
        mode,
        onCrosshair: (mapping) => {
          this.chart.setCrosshairAtTime(mapping?.sourceTime ?? null);
          onCrosshair?.(mapping);
        },
        onDrawingSelect: (id) => this.chart.selectDrawing(id),
        onDrawingEdit: (id, points) => {
          this.chart.setDrawingPoints(id, points);
          this.syncDrawings();
        },
        onVisibleSourceRangeChange: (range) => {
          if (range !== null) this.chart.setVisibleTimeRange(range);
          onVisibleSourceRangeChange?.(range);
        },
      });
      this.syncDrawings();
    }
    if (settings === null) {
      this.engine?.dispose();
      this.engine = null;
      this.renderEquivolume();
      this.syncIndicators();
      return;
    }
    this.ensureEngine(settings);
    this.financialSettings = settings;
    const sourceCount = this.replaySourceCount;
    const result = sourceCount === null ? this.engine!.getResult() : this.engine!.setReplayPosition(sourceCount);
    if (sourceCount === null) this.renderSyntheticResult(result);
    else this.renderSyntheticResult(result, this.source, sourceCount);
  }

  private ensureEngine(settings: FinancialTransformationSettings): FinancialTransformationEngine {
    if (this.engine === null || this.engineSettingsKey === "" || this.financialSettings?.kind !== settings.kind) {
      this.engine?.dispose();
      this.engine = new FinancialTransformationEngine(settings);
      this.engine.setData(this.source);
      this.engineSettingsKey = JSON.stringify(settings);
    } else if (this.engineSettingsKey !== JSON.stringify(settings)) {
      this.engine.setSettings(settings);
      this.engineSettingsKey = JSON.stringify(settings);
    }
    return this.engine;
  }

  private renderEquivolume(source: readonly Candle[] = this.source, sourceCount = this.replaySourceCount ?? source.length): void {
    if (this.synthetic === null) return;
    const result = createTimeAlignedFinancialResult(source, sourceCount);
    const bounds = this.options.equivolume;
    const widths = equivolumeWidths(result, source, {
      ...(bounds?.minimumWidth === undefined ? {} : { minWidth: bounds.minimumWidth }),
      ...(bounds?.maximumWidth === undefined ? {} : { maxWidth: bounds.maximumWidth }),
      sourceCount,
    });
    if (this.replaySourceCount === null) this.synthetic.setData(result, source, widths);
    else this.synthetic.setReplayData(result, source, sourceCount, widths);
  }

  private renderSyntheticResult(
    result: ReturnType<FinancialTransformationEngine["getResult"]>,
    source: readonly Candle[] = this.source,
    sourceCount?: number,
  ): void {
    if (sourceCount === undefined) this.synthetic?.setData(result, source);
    else this.synthetic?.setReplayData(result, source, sourceCount);
    this.syncIndicators();
  }

  private syncIndicators(): void {
    if (this.disposed || this.synthetic === null || this.syntheticMode === null) return;
    const visibleSourceCount = this.replaySourceCount;
    const cutoff = visibleSourceCount === null ? Number.POSITIVE_INFINITY : this.source[visibleSourceCount - 1]?.time ?? Number.NEGATIVE_INFINITY;
    this.synthetic.adoptIndicatorReferences(readChartIndicatorOutputs(this.chart).filter((output) => output.visible).map((output) => ({
        id: `${output.id}:${output.outputId}`,
        indicatorId: output.id,
        paneId: output.paneId,
        title: output.title,
        color: output.color ?? "#4d9cfa",
        kind: output.kind,
        ...(output.bandRole === undefined ? {} : { bandRole: output.bandRole }),
        overlay: output.overlay,
        visibleUntilTime: cutoff,
        points: output.points,
      })));
  }

  private syncChartSource(kind: "set" | "update", time: number | null): void {
    if (this.disposed || this.hasActiveReplayBinding()) return;
    const source = readChartSourceData(this.chart);
    if (source === null || source.revision === this.chartSourceRevision) return;
    if (this.chartMutationDepth > 0) {
      this.chartSourceRevision = source.revision;
      return;
    }
    if (kind === "update" && time !== null) {
      const candle = source.getCandleAtTime(time);
      if (candle !== null) {
        this.adoptUpdate(candle);
        this.chartSourceRevision = source.revision;
        return;
      }
    }
    this.adoptData(source.getSnapshot());
    this.chartSourceRevision = source.revision;
  }

  private hasActiveReplayBinding(): boolean {
    for (const replay of this.replayBindings) {
      const state = replay.getStatus().state;
      if (state !== "idle" && state !== "disposed") return true;
    }
    return false;
  }

  private withChartMutation<T>(operation: () => T): T {
    this.chartMutationDepth += 1;
    try { return operation(); }
    finally {
      this.chartMutationDepth -= 1;
      this.chartSourceRevision = readChartSourceData(this.chart)?.revision ?? this.chartSourceRevision;
    }
  }

  private syncDrawings(): void {
    if (this.synthetic === null) return;
    this.synthetic.setDrawings(this.chart.getDrawings());
    this.synthetic.setSelectedDrawings(this.chart.getSelectedDrawingIds());
  }

  private destroySynthetic(): void {
    this.synthetic?.destroy();
    this.synthetic = null;
    this.syntheticMode = null;
    this.engine?.dispose();
    this.engine = null;
    this.engineSettingsKey = "";
  }

  /** Workspace v1 may contain the last rendered style series even though the
   * owning experimental selector state lives in an application extension.
   * Drop only this adapter's generated ids before it reattaches to that chart.
   */
  private removeRestoredStyleSeries(): void {
    let ids: readonly string[];
    try { ids = this.chart.getSeriesIds(); } catch { return; }
    for (const style of CHART_STYLE_REGISTRY) {
      const prefix = `${this.styleSeriesPrefix}-${style.id}`;
      for (const id of ids) {
        if (id === prefix || id.startsWith(`${prefix}-`)) {
          try { this.chart.removeSeries(id); } catch { /* a concurrent chart teardown already released it */ }
        }
      }
    }
  }

  private requireEngine(): FinancialTransformationEngine {
    if (this.engine === null) throw new Error("The selected style does not use a financial transformation");
    return this.engine;
  }

  private findSourceIndex(time: number): number {
    let low = 0;
    let high = this.source.length;
    while (low < high) {
      const middle = (low + high) >>> 1;
      if (this.source[middle]!.time < time) low = middle + 1;
      else high = middle;
    }
    return this.source[low]?.time === time ? low : -1;
  }

  private assertAlive(): void { if (this.disposed) throw new Error("ExperimentalChartPresentation is disposed"); }

  private assertSourceMutationAllowed(): void {
    if (this.hasActiveReplayBinding()) {
      throw new Error("Presentation source data is read-only during replay; exit replay before changing the source");
    }
  }
}

function defaultFinancialSettings(style: ChartStyleId): FinancialTransformationSettings | null {
  if (style === "renko") return { kind: "renko", brickSize: "atr", atrPeriod: 14, reversalBricks: 2, showDeveloping: true };
  if (style === "kagi") return { kind: "kagi", reversal: 1.5, reversalMode: "absolute" };
  if (style === "line-break") return { kind: "line-break", lineCount: 3 };
  if (style === "point-and-figure") return { kind: "point-and-figure", boxSize: 0.5, reversalBoxes: 3 };
  if (style === "range-bars") return { kind: "range-bars", range: 1.25, showDeveloping: true };
  return null;
}
