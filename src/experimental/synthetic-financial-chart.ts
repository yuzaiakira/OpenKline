import type { Candle } from "../types.js";
import type { DrawingInputValue, DrawingPoint, DrawingSnapshot, DrawingStyle } from "../drawings/types.js";
import type { IndicatorBandRole, IndicatorOutputKind, IndicatorPoint } from "../indicators/types.js";
import { CanvasAnnotationPainter } from "../renderer/canvas-annotation-painter.js";
import type { RendererInvalidation } from "../renderer/contract.js";
import { WebGlGeometryWriter } from "../renderer/webgl/webgl2-series-geometry.js";
import { WebGl2Renderer, type WebGlRendererDiagnostics } from "../renderer/webgl/webgl2-renderer.js";
import type { DerivedFinancialElement, FinancialTransformationDelta, FinancialTransformationResult } from "./financial-transformations.js";
import { FinancialDisplayDomain, type FinancialDisplayDomainMode } from "./financial-display-domain.js";
import { hitTestFinancialDrawings, projectFinancialDrawings, type ProjectedFinancialDrawings } from "./financial-drawing-adapter.js";
import { appendSyntheticFinancialGeometry } from "./synthetic-financial-geometry.js";
import { createBrowserFrameClock, RenderScheduler } from "../renderer/render-scheduler.js";

export interface SyntheticFinancialChartTheme {
  readonly background: string;
  readonly text: string;
  readonly grid: string;
  readonly upColor: string;
  readonly downColor: string;
  readonly crosshair: string;
}

export interface SyntheticFinancialIndicatorLine {
  readonly id: string;
  readonly indicatorId?: string;
  readonly paneId?: string;
  readonly title: string;
  readonly color: string;
  readonly kind?: IndicatorOutputKind;
  readonly bandRole?: IndicatorBandRole;
  readonly overlay?: boolean;
  readonly visibleUntilTime?: number;
  readonly points: readonly IndicatorPoint[];
}

export interface SyntheticFinancialDrawing {
  readonly id: string;
  readonly type: string;
  readonly points: readonly DrawingPoint[];
  readonly name?: string;
  readonly style?: DrawingStyle;
  readonly inputs?: Readonly<Record<string, DrawingInputValue>>;
  readonly text?: string;
  readonly zIndex?: number;
  readonly visibility?: DrawingSnapshot["visibility"];
  readonly alert?: DrawingSnapshot["alert"];
  readonly groupId?: string;
  readonly templateId?: string;
  readonly visible?: boolean;
  readonly color?: string;
  readonly lineWidth?: number;
}

export interface SyntheticFinancialChartOptions {
  readonly locale?: string;
  readonly timeZone?: string;
  readonly mode?: FinancialDisplayDomainMode;
  readonly widths?: readonly number[];
  /** Opt-in native financial geometry backend. Canvas2D remains the default. */
  readonly rendererMode?: "canvas2d" | "webgl2";
  readonly theme?: Partial<SyntheticFinancialChartTheme>;
  readonly onCrosshair?: (mapping: { readonly displayIndex: number; readonly sourceIndex: number; readonly sourceTime: number; readonly value: DerivedFinancialElement } | null) => void;
  readonly onVisibleSourceRangeChange?: (range: { readonly from: number; readonly to: number } | null) => void;
  readonly onDrawingSelect?: (id: string) => void;
  readonly onDrawingEdit?: (id: string, points: readonly DrawingPoint[]) => void;
  readonly onDrawingAnchor?: (anchor: { readonly sourceIndex: number; readonly time: number; readonly price: number }) => void;
  readonly onDrawingFinish?: () => void;
  readonly onDrawingCancel?: () => void;
}

export type SyntheticFinancialSourceMutation =
  | { readonly kind: "append"; readonly candle: Candle }
  | { readonly kind: "replace-latest"; readonly candle: Candle }
  | { readonly kind: "correct"; readonly index: number; readonly candle: Candle }
  | { readonly kind: "insert"; readonly index: number; readonly candle: Candle };

interface SyntheticPaneBounds {
  readonly id: string;
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
  readonly width: number;
  readonly height: number;
}

interface ProjectedIndicatorRange {
  readonly start: number;
  readonly end: number;
  readonly displayIndices: Int32Array;
}

interface IndicatorProjectionCacheEntry extends ProjectedIndicatorRange {
  readonly financialRevision: number;
}

const DEFAULT_THEME: SyntheticFinancialChartTheme = {
  background: "#101820",
  text: "#a9b5c3",
  grid: "#293642",
  upColor: "#29b68d",
  downColor: "#e15a68",
  crosshair: "#9ba9b8",
};

/**
 * Experimental financial display adapter. Source anchors and indicator values
 * remain tied to raw candles; rendering stays independent of transformation.
 */
export class SyntheticFinancialChart {
  private readonly requestedRendererMode: "canvas2d" | "webgl2";
  private readonly canvas: HTMLCanvasElement;
  private readonly context: CanvasRenderingContext2D;
  private readonly tooltip: HTMLDivElement;
  private readonly drawingStatus: HTMLDivElement;
  private readonly resizeObserver: ResizeObserver | null;
  private readonly originalPosition: string;
  private readonly originalBackgroundColor: string;
  private readonly locale: string;
  private readonly timeZone: string;
  private readonly defaultMode: FinancialDisplayDomainMode;
  private readonly defaultWidths: readonly number[] | undefined;
  private readonly callbacks: Pick<SyntheticFinancialChartOptions, "onCrosshair" | "onVisibleSourceRangeChange" | "onDrawingSelect" | "onDrawingEdit" | "onDrawingAnchor" | "onDrawingFinish" | "onDrawingCancel">;
  private readonly renderScheduler: RenderScheduler;
  private readonly annotationPainter = new CanvasAnnotationPainter(() => this.disposed);
  private readonly geometryWriter = new WebGlGeometryWriter();
  private webglRenderer: WebGl2Renderer | null = null;
  private webglFailed = false;
  private gpuGeometryKey = "";
  private financialGeometryRevision = 0;
  private indicatorProjectedPointCount = 0;
  private indicatorProjectionBuildCount = 0;
  private indicatorRangeCalculationCount = 0;
  private indicatorProjectionCache = new WeakMap<object, IndicatorProjectionCacheEntry>();
  private indicatorRevision = 0;
  private readonly indicatorRangeCache = new Map<string, { readonly signature: string; readonly range: [number, number] | null }>();
  private theme: SyntheticFinancialChartTheme;
  private source: Candle[] = [];
  private sourceIsShared = false;
  private visibleSourceCount = 0;
  private result: FinancialTransformationResult | null = null;
  private domain: FinancialDisplayDomain | null = null;
  private indicators: readonly SyntheticFinancialIndicatorLine[] = [];
  private drawings: readonly DrawingSnapshot[] = [];
  private projectedDrawings: ProjectedFinancialDrawings = { renderItems: [], unavailable: [], ambiguousAnchorIds: [] };
  private drawingProjectionKey = "";
  private drawingRevision = 0;
  private selectedDrawingId: string | null = null;
  private selectedDrawingIds: readonly string[] = [];
  private readonly hiddenCanvases: Array<{ readonly element: HTMLCanvasElement; readonly visibility: string; readonly pointerEvents: string }> = [];
  private width = 0;
  private height = 0;
  private pixelRatio = 1;
  private viewLeft = 0;
  private pixelsPerUnit = 12;
  private priceMin = 0;
  private priceMax = 1;
  private pointer: { readonly x: number; readonly y: number; readonly displayIndex: number } | null = null;
  private drag:
    | { readonly kind: "viewport"; readonly pointerId: number; readonly startX: number; readonly left: number }
    | { readonly kind: "drawing"; readonly pointerId: number; readonly startX: number; readonly startPrice: number; readonly startSourceIndex: number; readonly drawingId: string; readonly anchorIndex: number | null; readonly points: readonly DrawingPoint[]; readonly locked: boolean }
    | null = null;
  private disposed = false;
  private fitted = false;
  private viewportChangePending = false;
  private crosshairFromChart = false;
  private readonly onPointerDownBound = (event: PointerEvent): void => this.onPointerDown(event);
  private readonly onPointerMoveBound = (event: PointerEvent): void => this.onPointerMove(event);
  private readonly onPointerUpBound = (event: PointerEvent): void => this.onPointerUp(event);
  private readonly onWheelBound = (event: WheelEvent): void => this.onWheel(event);
  private readonly onKeyDownBound = (event: KeyboardEvent): void => this.onKeyDown(event);

  public constructor(private readonly host: HTMLElement, options: SyntheticFinancialChartOptions = {}) {
    this.originalPosition = host.style.position;
    this.originalBackgroundColor = host.style.backgroundColor;
    if (getComputedStyle(host).position === "static") host.style.position = "relative";
    this.locale = options.locale ?? "en-US";
    this.timeZone = options.timeZone ?? "UTC";
    this.defaultMode = options.mode ?? "synthetic-index";
    this.requestedRendererMode = options.rendererMode ?? "canvas2d";
    this.defaultWidths = options.widths?.slice();
    this.callbacks = {
      ...(options.onCrosshair === undefined ? {} : { onCrosshair: options.onCrosshair }),
      ...(options.onVisibleSourceRangeChange === undefined ? {} : { onVisibleSourceRangeChange: options.onVisibleSourceRangeChange }),
      ...(options.onDrawingSelect === undefined ? {} : { onDrawingSelect: options.onDrawingSelect }),
      ...(options.onDrawingEdit === undefined ? {} : { onDrawingEdit: options.onDrawingEdit }),
      ...(options.onDrawingAnchor === undefined ? {} : { onDrawingAnchor: options.onDrawingAnchor }),
      ...(options.onDrawingFinish === undefined ? {} : { onDrawingFinish: options.onDrawingFinish }),
      ...(options.onDrawingCancel === undefined ? {} : { onDrawingCancel: options.onDrawingCancel }),
    };
    this.renderScheduler = new RenderScheduler(createBrowserFrameClock(), (invalidations) => this.renderFrame(invalidations));
    this.theme = { ...DEFAULT_THEME, ...options.theme };
    host.style.backgroundColor = this.theme.background;
    for (const element of Array.from(host.querySelectorAll<HTMLCanvasElement>("canvas"))) {
      this.hiddenCanvases.push({ element, visibility: element.style.visibility, pointerEvents: element.style.pointerEvents });
      element.style.visibility = "hidden";
      element.style.pointerEvents = "none";
    }
    this.canvas = document.createElement("canvas");
    this.canvas.dataset.openklineSynthetic = "true";
    this.canvas.className = "openkline-synthetic-financial-canvas";
    this.canvas.setAttribute("role", "img");
    this.canvas.setAttribute("aria-label", "Interactive experimental synthetic financial chart.");
    this.canvas.tabIndex = 0;
    this.canvas.style.cssText = "position:absolute;inset:0;z-index:2;width:100%;height:100%;touch-action:none;outline:none;";
    const context = this.canvas.getContext("2d", { alpha: true });
    if (context === null) throw new Error("Canvas2D is unavailable for the experimental synthetic chart");
    this.context = context;
    this.tooltip = document.createElement("div");
    this.tooltip.className = "openkline-synthetic-tooltip";
    this.tooltip.setAttribute("role", "tooltip");
    this.tooltip.hidden = true;
    this.tooltip.style.cssText = "position:absolute;z-index:4;pointer-events:none;max-width:min(300px,calc(100% - 24px));max-height:min(40vh,280px);overflow:auto;padding:8px 10px;border:1px solid #536474;border-radius:6px;background:#111b24;color:#e3eaf0;font:12px/1.45 ui-monospace,monospace;white-space:pre-wrap;box-shadow:0 6px 24px #0005;";
    this.drawingStatus = document.createElement("div");
    this.drawingStatus.className = "openkline-synthetic-drawing-status";
    this.drawingStatus.hidden = true;
    this.drawingStatus.setAttribute("role", "status");
    this.drawingStatus.setAttribute("aria-live", "polite");
    this.drawingStatus.style.cssText = "position:absolute;z-index:5;left:72px;top:8px;max-width:min(360px,calc(100% - 88px));pointer-events:none;padding:5px 8px;border:1px solid #9a7d44;border-radius:4px;background:#17212bea;color:#e2c47a;font:11px/1.35 system-ui,sans-serif;";
    host.append(this.canvas, this.tooltip, this.drawingStatus);
    this.initializeWebGlRenderer();
    this.canvas.addEventListener("pointerdown", this.onPointerDownBound);
    this.canvas.addEventListener("pointermove", this.onPointerMoveBound);
    this.canvas.addEventListener("pointerup", this.onPointerUpBound);
    this.canvas.addEventListener("pointercancel", this.onPointerUpBound);
    this.canvas.addEventListener("wheel", this.onWheelBound, { passive: false });
    this.canvas.addEventListener("keydown", this.onKeyDownBound);
    this.resizeObserver = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => this.resize());
    this.resizeObserver?.observe(host);
    this.resize();
  }

  public get backend(): "canvas2d" | "webgl2" | "canvas2d-fallback" {
    if (this.requestedRendererMode === "canvas2d") return "canvas2d";
    return this.webglRenderer?.getDiagnostics().contextStatus === "ready" && !this.webglFailed ? "webgl2" : "canvas2d-fallback";
  }

  public getRendererDiagnostics(): WebGlRendererDiagnostics | null {
    return this.webglRenderer?.getDiagnostics() ?? null;
  }

  private initializeWebGlRenderer(): void {
    this.updateRendererBackend();
    if (this.requestedRendererMode !== "webgl2") return;
    const renderer = new WebGl2Renderer({
      onContextLost: () => {
        this.gpuGeometryKey = "";
        this.updateRendererBackend();
        this.render("scene");
      },
      onContextRestored: () => {
        this.gpuGeometryKey = "";
        this.webglFailed = false;
        this.updateRendererBackend();
        this.render("scene");
      },
      onFailure: () => {
        this.webglFailed = true;
        const failed = this.webglRenderer;
        this.webglRenderer = null;
        failed?.dispose();
        this.updateRendererBackend();
        this.render("scene");
      },
    });
    try {
      const canvas = renderer.mount(this.host, {
        size: this.renderSize(),
        theme: drawingTheme(this.theme),
        role: "img",
        accessibilityLabel: "Synthetic financial series rendered with WebGL2",
      });
      canvas.style.zIndex = "1";
      this.webglRenderer = renderer;
      this.updateRendererBackend();
    } catch {
      renderer.dispose();
      this.webglFailed = true;
      this.updateRendererBackend();
    }
  }

  private updateRendererBackend(): void {
    this.canvas.dataset.rendererBackend = this.backend;
    const accessibleBackend = this.backend === "webgl2" ? "WebGL2" : this.backend === "canvas2d-fallback" ? "Canvas2D fallback" : "Canvas2D";
    this.canvas.setAttribute("aria-label", `Interactive experimental synthetic financial chart. ${accessibleBackend} renderer.`);
  }

  private renderSize(): { readonly width: number; readonly height: number; readonly devicePixelRatio: number } {
    return { width: Math.max(1, this.width), height: Math.max(1, this.height), devicePixelRatio: this.pixelRatio };
  }

  public setData(result: FinancialTransformationResult, source: readonly Candle[], widths?: readonly number[]): void {
    this.installData(result, source, widths, source.length, true);
  }

  /** @internal Reuses owner-held source and transformation snapshots for replay prefixes. */
  public setReplayData(result: FinancialTransformationResult, source: readonly Candle[], sourceCount: number, widths?: readonly number[]): void {
    if (!Number.isInteger(sourceCount) || sourceCount < 0 || sourceCount > source.length || result.sourceCount !== sourceCount) throw new RangeError("Synthetic replay prefix does not match its source position");
    this.installData(result, source, widths, sourceCount, false);
  }

  private installData(result: FinancialTransformationResult, source: readonly Candle[], widths: readonly number[] | undefined, sourceCount: number, copy: boolean): void {
    this.assertAlive();
    let nextMode: FinancialDisplayDomainMode = this.defaultMode;
    let nextWidths: number[] | undefined = this.defaultWidths?.slice();
    if (widths !== undefined) {
      if (widths.length !== result.elements.length) throw new RangeError("Display width count must match the financial element count");
      nextMode = "variable-width";
      nextWidths = copy ? widths.slice() : widths as number[];
    }
    const nextResult = copy ? { ...result, elements: result.elements.map((element) => ({ ...element }) as DerivedFinancialElement) } : result;
    const nextSource = copy ? source.map((candle) => ({ ...candle })) : source as Candle[];
    const nextDomain = new FinancialDisplayDomain(nextResult, { mode: nextMode, ...(nextWidths === undefined ? {} : { widths: nextWidths }) });
    this.result = nextResult;
    this.source = nextSource;
    this.sourceIsShared = !copy;
    this.visibleSourceCount = sourceCount;
    this.domain = nextDomain;
    this.financialGeometryRevision += 1;
    this.gpuGeometryKey = "";
    this.updateDataAttributes();
    if (!this.fitted) this.fitContent();
    else this.clampView();
    this.mapDrawings();
    this.render("data");
  }

  /** Applies a transformation delta and updates only the affected display suffix. */
  public applyDelta(delta: FinancialTransformationDelta, mutation: SyntheticFinancialSourceMutation): void {
    this.assertAlive();
    const result = this.result;
    const domain = this.domain;
    if (result === null || domain === null) throw new Error("Synthetic chart data must be set before applying a delta");
    const currentCount = this.visibleSourceCount;
    const candle = mutation.candle;
    if (mutation.kind === "append") {
      if (delta.sourceCount !== currentCount + 1 || (this.source.at(-1) !== undefined && candle.time <= this.source.at(-1)!.time)) throw new RangeError("Synthetic append does not continue the current source history");
    } else if (mutation.kind === "replace-latest") {
      if (delta.sourceCount !== currentCount || this.source.at(-1)?.time !== candle.time) throw new RangeError("Synthetic latest replacement must preserve its source timestamp");
    } else if (mutation.kind === "correct") {
      if (delta.sourceCount !== currentCount || !Number.isInteger(mutation.index) || this.source[mutation.index]?.time !== candle.time) throw new RangeError("Synthetic correction must preserve an existing source timestamp");
    } else {
      if (delta.sourceCount !== currentCount + 1 || !Number.isInteger(mutation.index) || mutation.index < 0 || mutation.index > currentCount) throw new RangeError("Synthetic insertion index or source count is invalid");
      const before = this.source[mutation.index - 1];
      const after = this.source[mutation.index];
      if ((before !== undefined && candle.time <= before.time) || (after !== undefined && candle.time >= after.time)) throw new RangeError("Synthetic insertion must preserve source ordering");
    }
    domain.applyDelta(delta);
    if (!this.sourceIsShared) {
      if (mutation.kind === "append") this.source.push({ ...candle });
      else if (mutation.kind === "replace-latest") this.source[this.visibleSourceCount - 1] = { ...candle };
      else if (mutation.kind === "correct") this.source[mutation.index] = { ...candle };
      else this.source.splice(mutation.index, 0, { ...candle });
    }
    const elements = result.elements as DerivedFinancialElement[];
    elements.length = delta.firstChangedDisplayIndex;
    for (const element of delta.changed) elements.push({ ...element } as DerivedFinancialElement);
    this.result = { kind: delta.kind, revision: delta.revision, sourceCount: delta.sourceCount, elements };
    this.visibleSourceCount = delta.sourceCount;
    this.financialGeometryRevision += 1;
    this.gpuGeometryKey = "";
    this.updateDataAttributes();
    if (!this.fitted) this.fitContent();
    else this.clampView();
    this.mapDrawings();
    this.render("data");
  }

  public setTheme(theme: Partial<SyntheticFinancialChartTheme>): void {
    this.assertAlive();
    this.theme = { ...this.theme, ...theme };
    this.host.style.backgroundColor = this.theme.background;
    this.webglRenderer?.setTheme(drawingTheme(this.theme));
    this.gpuGeometryKey = "";
    this.render("theme");
  }

  public setWidths(widths: readonly number[]): void {
    this.assertAlive();
    const nextWidths = widths.slice();
    const nextDomain = this.result === null ? null : new FinancialDisplayDomain(this.result, { mode: "variable-width", widths: nextWidths });
    this.domain = nextDomain;
    this.financialGeometryRevision += 1;
    this.gpuGeometryKey = "";
    this.clampView();
    this.render("layout");
  }

  public setIndicators(indicators: readonly SyntheticFinancialIndicatorLine[]): void {
    this.assertAlive();
    this.indicators = indicators.map((item) => ({ ...item, points: item.points.map((point) => ({ ...point })) }));
    this.indicatorRevision += 1;
    this.indicatorRangeCache.clear();
    this.render("overlay");
  }

  /** @internal Retains renderer-owned read-only result arrays without materializing point objects. */
  public adoptIndicatorReferences(indicators: readonly SyntheticFinancialIndicatorLine[]): void {
    this.assertAlive();
    this.indicators = indicators.map((item) => ({ ...item }));
    this.indicatorRevision += 1;
    this.indicatorRangeCache.clear();
    this.render("overlay");
  }

  public setDrawings(drawings: readonly SyntheticFinancialDrawing[]): void {
    this.assertAlive();
    this.drawings = drawings.map((item, index) => {
      const style: DrawingStyle = {
        ...(item.style ?? {}),
        ...(item.color === undefined ? {} : { color: item.color }),
        ...(item.lineWidth === undefined ? {} : { lineWidth: item.lineWidth }),
        ...(item.visible === undefined ? {} : { visible: item.visible }),
      };
      return {
        id: item.id,
        type: item.type,
        points: item.points.map((point) => ({ ...point })),
        style,
        zIndex: item.zIndex ?? index,
        ...(item.visibility === undefined ? {} : { visibility: { ...item.visibility } }),
        ...(item.alert === undefined ? {} : { alert: { ...item.alert } }),
        ...(item.groupId === undefined ? {} : { groupId: item.groupId }),
        ...(item.templateId === undefined ? {} : { templateId: item.templateId }),
        ...(item.name === undefined ? {} : { name: item.name }),
        ...(item.inputs === undefined ? {} : { inputs: cloneDrawingInputs(item.inputs) }),
        ...(item.text === undefined ? {} : { text: item.text }),
      };
    });
    this.drawingRevision += 1;
    this.mapDrawings();
    this.render("drawing");
  }

  public setSelectedDrawings(ids: readonly string[]): void {
    this.assertAlive();
    this.selectedDrawingId = ids[0] ?? null;
    this.selectedDrawingIds = [...ids];
    this.drawingProjectionKey = "";
    this.render("drawing");
  }

  public getUnrepresentedDrawingIds(): readonly string[] { return this.projectedDrawings.unavailable.map((item) => item.id); }

  public getAmbiguousDrawingIds(): readonly string[] { return [...this.projectedDrawings.ambiguousAnchorIds]; }

  public fitContent(): void {
    this.assertAlive();
    const domain = this.domain;
    if (domain === null || domain.length === 0) { this.viewLeft = 0; this.fitted = true; this.render("viewport"); return; }
    const bounds = domain.getContentBounds();
    const plotWidth = Math.max(1, this.width - 80);
    const span = Math.max(Number.EPSILON, bounds.right - bounds.left);
    this.pixelsPerUnit = Math.max(3, Math.min(42, plotWidth / (span + 1)));
    this.viewLeft = bounds.left;
    this.fitted = true;
    this.clampView();
    this.viewportChangePending = true;
    this.render("viewport");
  }

  public getViewState(): { readonly left: number; readonly pixelsPerUnit: number; readonly visibleRange: { readonly from: number; readonly to: number } | null } {
    const plot = this.plotBounds();
    const visible = this.domain?.visibleDisplayRange(this.viewLeft, this.viewLeft + plot.width / this.pixelsPerUnit) ?? null;
    return { left: this.viewLeft, pixelsPerUnit: this.pixelsPerUnit, visibleRange: visible };
  }

  public getVisibleSourceTimeRange(): { readonly from: number; readonly to: number } | null {
    const domain = this.domain;
    if (domain === null) return null;
    const visible = domain.visibleDisplayRange(this.viewLeft, this.viewLeft + this.plotBounds().width / this.pixelsPerUnit);
    if (visible === null) return null;
    const first = domain.elements[visible.from];
    const last = domain.elements[visible.to];
    return first === undefined || last === undefined ? null : { from: first.sourceStartTime, to: last.sourceEndTime };
  }

  public setSourceVisibleTimeRange(range: { readonly from: number; readonly to: number }): void {
    this.assertAlive();
    if (!Number.isFinite(range.from) || !Number.isFinite(range.to) || range.from > range.to) throw new RangeError("Synthetic visible source range must be finite and ordered");
    const domain = this.domain;
    if (domain === null || this.visibleSourceCount === 0) return;
    const sourceFrom = nearestSourceIndex(this.source, range.from, this.visibleSourceCount);
    const sourceTo = nearestSourceIndex(this.source, range.to, this.visibleSourceCount);
    const mapped = domain.sourceRangeToDisplayRange(Math.min(sourceFrom, sourceTo), Math.max(sourceFrom, sourceTo));
    if (mapped === null) return;
    const first = domain.elements[mapped.from]!;
    const last = domain.elements[mapped.to]!;
    const span = Math.max(Number.EPSILON, last.displayPosition + last.displayWidth - first.displayPosition);
    const plotWidth = this.plotBounds().width;
    this.pixelsPerUnit = Math.max(2, Math.min(80, plotWidth / span));
    const viewportSpan = plotWidth / this.pixelsPerUnit;
    this.viewLeft = first.displayPosition - Math.max(0, viewportSpan - span) / 2;
    this.fitted = false;
    this.clampView();
    this.viewportChangePending = false;
    this.render("viewport");
  }

  public setCrosshairSourceTime(time: number | null, price: number | null = null): void {
    this.assertAlive();
    this.canvas.dataset.chartCrosshairTime = time === null ? "" : String(time);
    const domain = this.domain;
    if (time === null || domain === null || this.visibleSourceCount === 0 || time > this.source[this.visibleSourceCount - 1]!.time) {
      this.pointer = null;
      this.tooltip.hidden = true;
      delete this.canvas.dataset.crosshairTime;
      this.crosshairFromChart = true;
      this.render("crosshair");
      return;
    }
    const sourceIndex = nearestSourceIndex(this.source, time, this.visibleSourceCount);
    const mapped = domain.sourceToDisplayRange(sourceIndex);
    if (mapped === null) return;
    const displayIndex = mapped.to;
    const plot = this.plotBounds();
    const x = domain.displayToScreen(displayIndex, { left: this.viewLeft, pixelsPerUnit: this.pixelsPerUnit, screenLeft: plot.left });
    if (x === null || x < plot.left || x > plot.right) {
      this.pointer = null;
      this.tooltip.hidden = true;
      delete this.canvas.dataset.crosshairTime;
      this.crosshairFromChart = true;
      this.render("crosshair");
      return;
    }
    const safePrice = price !== null && Number.isFinite(price) ? price : (this.priceMin + this.priceMax) / 2;
    const ratio = (this.priceMax - safePrice) / Math.max(Number.EPSILON, this.priceMax - this.priceMin);
    const y = plot.top + Math.max(0, Math.min(1, ratio)) * plot.height;
    this.pointer = { x, y, displayIndex };
    this.canvas.dataset.crosshairTime = String(domain.elements[displayIndex]!.sourceEndTime);
    this.crosshairFromChart = true;
    this.render("crosshair");
  }

  public destroy(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.resizeObserver?.disconnect();
    this.renderScheduler.dispose();
    this.annotationPainter.dispose();
    this.webglRenderer?.dispose();
    this.webglRenderer = null;
    this.canvas.removeEventListener("pointerdown", this.onPointerDownBound);
    this.canvas.removeEventListener("pointermove", this.onPointerMoveBound);
    this.canvas.removeEventListener("pointerup", this.onPointerUpBound);
    this.canvas.removeEventListener("pointercancel", this.onPointerUpBound);
    this.canvas.removeEventListener("wheel", this.onWheelBound);
    this.canvas.removeEventListener("keydown", this.onKeyDownBound);
    this.canvas.remove();
    this.tooltip.remove();
    this.drawingStatus.remove();
    for (const item of this.hiddenCanvases) if (item.element.isConnected) {
      item.element.style.visibility = item.visibility;
      item.element.style.pointerEvents = item.pointerEvents;
    }
    this.hiddenCanvases.length = 0;
    this.host.style.position = this.originalPosition;
    this.host.style.backgroundColor = this.originalBackgroundColor;
    this.source = [];
    this.sourceIsShared = false;
    this.visibleSourceCount = 0;
    this.result = null;
    this.domain = null;
    this.indicators = [];
    this.drawings = [];
    this.projectedDrawings = { renderItems: [], unavailable: [], ambiguousAnchorIds: [] };
  }

  private resize(): void {
    if (this.disposed) return;
    const rect = this.host.getBoundingClientRect();
    this.width = Math.max(1, rect.width);
    this.height = Math.max(1, rect.height);
    this.pixelRatio = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
    this.canvas.width = Math.max(1, Math.round(this.width * this.pixelRatio));
    this.canvas.height = Math.max(1, Math.round(this.height * this.pixelRatio));
    this.context.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0);
    this.webglRenderer?.resize(this.renderSize());
    if (this.fitted) this.fitContent();
    else this.render("layout");
  }

  private lowerIndicatorPaneIds(): string[] {
    return [...new Set(this.indicators.filter((item) => item.overlay === false).map((item) => item.paneId ?? "synthetic-indicators"))];
  }

  private plotBounds(): SyntheticPaneBounds {
    const left = 62;
    const right = Math.max(left + 1, this.width - 13);
    const top = 18;
    const axisBottom = Math.max(top + 1, this.height - 34);
    const paneCount = this.lowerIndicatorPaneIds().length;
    const availableHeight = Math.max(1, axisBottom - top);
    const indicatorHeight = paneCount === 0 ? 0 : Math.min(availableHeight * 0.44, paneCount * 72);
    const bottom = Math.max(top + availableHeight * 0.42, axisBottom - indicatorHeight);
    return { id: "synthetic-main", left, right, top, bottom, width: right - left, height: bottom - top };
  }

  private indicatorPaneBounds(plot: SyntheticPaneBounds): SyntheticPaneBounds[] {
    const ids = this.lowerIndicatorPaneIds();
    if (ids.length === 0) return [];
    const bottom = Math.max(plot.bottom, this.height - 34);
    const paneHeight = (bottom - plot.bottom) / ids.length;
    return ids.map((id, index) => {
      const top = plot.bottom + index * paneHeight;
      const paneBottom = index === ids.length - 1 ? bottom : plot.bottom + (index + 1) * paneHeight;
      return { id, left: plot.left, right: plot.right, top, bottom: paneBottom, width: plot.width, height: paneBottom - top };
    });
  }

  private render(invalidation: RendererInvalidation = "scene"): void {
    this.renderScheduler.request(invalidation, "frame");
  }

  private updateDataAttributes(): void {
    this.canvas.dataset.sourceCount = String(this.visibleSourceCount);
    this.canvas.dataset.elementCount = String(this.domain?.length ?? 0);
  }

  private renderFrame(invalidations: readonly RendererInvalidation[]): void {
    if (this.disposed || this.width <= 0 || this.height <= 0) return;
    this.canvas.dataset.lastInvalidations = [...new Set(invalidations)].join(",");
    const context = this.context;
    const plot = this.plotBounds();
    context.clearRect(0, 0, this.width, this.height);
    this.host.style.backgroundColor = this.theme.background;
    context.font = "11px ui-monospace, SFMono-Regular, Menlo, monospace";
    context.textBaseline = "middle";
    context.fillStyle = this.theme.text;
    if (this.domain === null || this.domain.length === 0) {
      this.webglRenderer?.renderProjectedGeometry(new Float32Array(), this.renderSize(), this.financialGeometryRevision, plot);
      context.fillText("No financial elements", plot.left + 12, plot.top + 20);
      return;
    }
    const visible = this.domain.visibleDisplayRange(this.viewLeft, this.viewLeft + plot.width / this.pixelsPerUnit);
    if (visible === null) return;
    const margin = 1;
    const from = Math.max(0, visible.from - margin);
    const to = Math.min(this.domain.length - 1, visible.to + margin);
    const [minimum, maximum] = this.visiblePriceRange(from, to);
    this.priceMin = minimum;
    this.priceMax = maximum;
    const yForPrice = (price: number): number => plot.bottom - (price - minimum) / Math.max(Number.EPSILON, maximum - minimum) * plot.height;
    this.drawGrid(plot, yForPrice, minimum, maximum);
    const gpuActive = this.drawGpuFinancialElements(plot, from, to, yForPrice);
    if (!gpuActive) this.drawFinancialElements(plot, from, to, yForPrice);
    this.drawIndicators(plot, yForPrice, from, to);
    this.drawDrawings(plot, yForPrice);
    this.drawAxes(plot, from, to, minimum, maximum);
    this.drawCrosshair(plot, yForPrice);
    this.crosshairFromChart = false;
    if (this.viewportChangePending) {
      this.viewportChangePending = false;
      this.callbacks.onVisibleSourceRangeChange?.(this.getVisibleSourceTimeRange());
    }
  }

  private visiblePriceRange(from: number, to: number): [number, number] {
    let minimum = Number.POSITIVE_INFINITY;
    let maximum = Number.NEGATIVE_INFINITY;
    for (let index = from; index <= to; index += 1) {
      const element = this.domain!.elements[index]!.value;
      if (element.kind === "bar") { minimum = Math.min(minimum, element.low); maximum = Math.max(maximum, element.high); }
      else if (element.kind === "kagi-segment") { minimum = Math.min(minimum, element.fromPrice, element.toPrice); maximum = Math.max(maximum, element.fromPrice, element.toPrice); }
      else { minimum = Math.min(minimum, element.bottomBox * element.boxSize); maximum = Math.max(maximum, element.topBox * element.boxSize); }
    }
    if (!Number.isFinite(minimum) || !Number.isFinite(maximum)) return [0, 1];
    if (minimum === maximum) { const pad = Math.max(1, Math.abs(minimum) * 0.01); return [minimum - pad, maximum + pad]; }
    const pad = (maximum - minimum) * 0.06;
    return [minimum - pad, maximum + pad];
  }

  private drawGpuFinancialElements(
    plot: ReturnType<SyntheticFinancialChart["plotBounds"]>,
    from: number,
    to: number,
    yForPrice: (price: number) => number,
  ): boolean {
    const renderer = this.webglRenderer;
    const domain = this.domain;
    if (renderer === null || this.backend !== "webgl2" || domain === null) return false;
    const key = [
      this.financialGeometryRevision,
      from,
      to,
      this.viewLeft,
      this.pixelsPerUnit,
      this.priceMin,
      this.priceMax,
      plot.left,
      plot.right,
      plot.top,
      plot.bottom,
      this.theme.upColor,
      this.theme.downColor,
    ].join(":");
    let vertices: Float32Array | null = null;
    if (this.gpuGeometryKey !== key) {
      this.geometryWriter.reset();
      appendSyntheticFinancialGeometry(this.geometryWriter, {
        domain,
        view: { left: this.viewLeft, pixelsPerUnit: this.pixelsPerUnit, screenLeft: plot.left },
        plot,
        from,
        to,
        priceMin: this.priceMin,
        priceMax: this.priceMax,
        yForPrice,
        theme: this.theme,
      });
      vertices = this.geometryWriter.view;
      this.gpuGeometryKey = key;
    }
    const rendered = renderer.renderProjectedGeometry(vertices, this.renderSize(), this.financialGeometryRevision, plot);
    if (!rendered) {
      this.webglFailed = true;
      this.updateRendererBackend();
      return false;
    }
    return true;
  }

  private drawGrid(plot: ReturnType<SyntheticFinancialChart["plotBounds"]>, yForPrice: (price: number) => number, minimum: number, maximum: number): void {
    const context = this.context;
    context.strokeStyle = this.theme.grid;
    context.lineWidth = 1;
    context.globalAlpha = 0.72;
    context.beginPath();
    for (let index = 0; index <= 6; index += 1) {
      const price = minimum + (maximum - minimum) * index / 6;
      const y = Math.round(yForPrice(price)) + 0.5;
      context.moveTo(plot.left, y); context.lineTo(plot.right, y);
    }
    context.stroke();
    context.globalAlpha = 1;
  }

  private drawFinancialElements(plot: ReturnType<SyntheticFinancialChart["plotBounds"]>, from: number, to: number, yForPrice: (price: number) => number): void {
    const context = this.context;
    const domain = this.domain!;
    for (let index = from; index <= to; index += 1) {
      const item = domain.elements[index]!;
      const element = item.value;
      const center = domain.displayToScreen(index, { left: this.viewLeft, pixelsPerUnit: this.pixelsPerUnit, screenLeft: plot.left });
      if (center === null || center < plot.left - 10 || center > plot.right + 10) continue;
      const width = Math.max(1, Math.min(48, item.displayWidth * this.pixelsPerUnit * 0.72));
      const bullish = element.kind === "bar" ? element.close >= element.open : element.kind === "kagi-segment" ? element.direction > 0 : element.direction === "X";
      const color = bullish ? this.theme.upColor : this.theme.downColor;
      context.strokeStyle = color;
      context.fillStyle = color;
      context.lineWidth = 1;
      if (element.provisional) context.setLineDash([3, 2]); else context.setLineDash([]);
      if (element.kind === "bar") {
        const openY = yForPrice(element.open);
        const closeY = yForPrice(element.close);
        const highY = yForPrice(element.high);
        const lowY = yForPrice(element.low);
        context.beginPath(); context.moveTo(Math.round(center) + 0.5, highY); context.lineTo(Math.round(center) + 0.5, lowY); context.stroke();
        const bodyTop = Math.min(openY, closeY);
        const bodyHeight = Math.max(1, Math.abs(closeY - openY));
        context.fillRect(center - width / 2, bodyTop, width, bodyHeight);
        if (element.transform === "range-bars") {
          context.beginPath(); context.moveTo(center - width / 2, openY); context.lineTo(center, openY); context.moveTo(center, closeY); context.lineTo(center + width / 2, closeY); context.stroke();
        }
      } else if (element.kind === "kagi-segment") {
        context.lineWidth = element.thickness === "yang" ? 3 : 1.5;
        const previous = index > 0 ? domain.elements[index - 1]?.value : undefined;
        const previousCenter = index > 0 ? domain.displayToScreen(index - 1, { left: this.viewLeft, pixelsPerUnit: this.pixelsPerUnit, screenLeft: plot.left }) : null;
        context.beginPath();
        if (previous?.kind === "kagi-segment" && previousCenter !== null) {
          context.moveTo(previousCenter, yForPrice(previous.toPrice));
          context.lineTo(center, yForPrice(element.fromPrice));
        } else context.moveTo(center, yForPrice(element.fromPrice));
        context.lineTo(center, yForPrice(element.toPrice));
        context.stroke();
        context.beginPath(); context.arc(center, yForPrice(element.toPrice), 2.2, 0, Math.PI * 2); context.fill();
      } else {
        const size = element.boxSize;
        const top = Math.min(yForPrice(element.topBox * size), yForPrice((element.topBox + 1) * size));
        const bottom = Math.max(yForPrice(element.bottomBox * size), yForPrice((element.bottomBox - 1) * size));
        const boxHeight = Math.max(1, Math.abs(yForPrice(size) - yForPrice(0)));
        const visibleLowBox = Math.max(element.bottomBox, Math.floor((this.priceMin - size) / size));
        const visibleHighBox = Math.min(element.topBox, Math.ceil((this.priceMax + size) / size));
        const step = boxHeight < 2 ? Math.max(1, Math.ceil(2 / Math.max(0.25, boxHeight))) : 1;
        for (let box = visibleLowBox; box <= visibleHighBox; box += step) {
          const y = yForPrice(box * size);
          const half = Math.max(2, Math.min(width * 0.42, boxHeight * 0.42));
          context.lineWidth = 1.25;
          context.beginPath();
          if (element.direction === "X") { context.moveTo(center - half, y - half); context.lineTo(center + half, y + half); context.moveTo(center + half, y - half); context.lineTo(center - half, y + half); }
          else context.arc(center, y, half, 0, Math.PI * 2);
          context.stroke();
        }
        if (top < plot.top || bottom > plot.bottom) { /* clipping is handled by the canvas bounds */ }
      }
      context.setLineDash([]);
    }
  }

  private drawIndicators(plot: ReturnType<SyntheticFinancialChart["plotBounds"]>, yForPrice: (price: number) => number, from: number, to: number): void {
    this.indicatorProjectedPointCount = 0;
    this.canvas.dataset.indicatorOutputCount = String(this.indicators.length);
    this.canvas.dataset.indicatorProjectedPointCount = "0";
    const domain = this.domain!;
    const firstTime = domain.elements[from]?.sourceStartTime;
    const lastTime = domain.elements[to]?.sourceEndTime;
    if (firstTime === undefined || lastTime === undefined) return;
    const overlayIndicators = this.indicators.filter((item) => item.overlay !== false);
    this.drawIndicatorGroup(overlayIndicators, plot, from, to, firstTime, lastTime, yForPrice);
    const paneBounds = this.indicatorPaneBounds(plot);
    for (const pane of paneBounds) {
      const indicators = this.indicators.filter((item) => item.overlay === false && (item.paneId ?? "synthetic-indicators") === pane.id);
      if (indicators.length === 0) continue;
      const range = this.visibleIndicatorRange(indicators, firstTime, lastTime, from, to);
      if (range === null) continue;
      const indicatorY = (value: number): number => pane.bottom - (value - range[0]) / Math.max(Number.EPSILON, range[1] - range[0]) * pane.height;
      const context = this.context;
      context.save();
      context.beginPath();
      context.rect(pane.left, pane.top, pane.width, pane.height);
      context.clip();
      context.fillStyle = this.theme.background;
      context.fillRect(pane.left, pane.top, pane.width, pane.height);
      context.strokeStyle = this.theme.grid;
      context.lineWidth = 1;
      context.globalAlpha = 0.72;
      context.beginPath();
      context.moveTo(pane.left, pane.top + 0.5);
      context.lineTo(pane.right, pane.top + 0.5);
      context.moveTo(pane.left, pane.bottom - 0.5);
      context.lineTo(pane.right, pane.bottom - 0.5);
      context.stroke();
      context.globalAlpha = 1;
      context.fillStyle = this.theme.text;
      context.textAlign = "left";
      context.textBaseline = "top";
      context.font = "10px ui-monospace, SFMono-Regular, Menlo, monospace";
      context.fillText(indicators.map((item) => item.title).join(" · "), pane.left + 5, pane.top + 3, Math.max(12, pane.width - 10));
      this.drawIndicatorGroup(indicators, pane, from, to, firstTime, lastTime, indicatorY);
      context.restore();
    }
    this.canvas.dataset.indicatorProjectedPointCount = String(this.indicatorProjectedPointCount);
    this.canvas.dataset.indicatorProjectionBuildCount = String(this.indicatorProjectionBuildCount);
    this.canvas.dataset.indicatorRangeCalculationCount = String(this.indicatorRangeCalculationCount);
  }

  private visibleIndicatorRange(
    indicators: readonly SyntheticFinancialIndicatorLine[],
    firstTime: number,
    lastTime: number,
    from: number,
    to: number,
  ): [number, number] | null {
    const indicatorIds = indicators.map((indicator) => indicator.id).join(",");
    const signature = `${this.indicatorRevision}:${this.financialGeometryRevision}:${from}:${to}:${firstTime}:${lastTime}`;
    const cached = this.indicatorRangeCache.get(indicatorIds);
    if (cached?.signature === signature) return cached.range;
    this.indicatorRangeCalculationCount += 1;
    let minimum = Number.POSITIVE_INFINITY;
    let maximum = Number.NEGATIVE_INFINITY;
    for (const indicator of indicators) {
      const endTime = Math.min(lastTime, indicator.visibleUntilTime ?? Number.POSITIVE_INFINITY);
      const projected = this.projectedIndicatorRange(indicator.points, firstTime, endTime);
      for (let offset = 0; offset < projected.displayIndices.length; offset += 1) {
        const displayIndex = projected.displayIndices[offset]!;
        if (displayIndex < from || displayIndex > to) continue;
        const value = indicator.points[projected.start + offset]!.value;
        if (value === null || !Number.isFinite(value)) continue;
        minimum = Math.min(minimum, value);
        maximum = Math.max(maximum, value);
      }
    }
    if (!Number.isFinite(minimum) || !Number.isFinite(maximum)) {
      this.indicatorRangeCache.set(indicatorIds, { signature, range: null });
      return null;
    }
    let result: [number, number];
    if (minimum === maximum) {
      const padding = Math.max(1e-8, Math.abs(minimum) * 0.025);
      result = [minimum - padding, maximum + padding];
    } else {
      const padding = (maximum - minimum) * 0.06;
      result = [minimum - padding, maximum + padding];
    }
    this.indicatorRangeCache.set(indicatorIds, { signature, range: result });
    return result;
  }

  private projectedIndicatorRange(points: readonly IndicatorPoint[], firstTime: number, lastTime: number): ProjectedIndicatorRange {
    const start = lowerBoundPointTime(points, firstTime);
    const end = upperBoundPointTime(points, lastTime);
    const cached = this.indicatorProjectionCache.get(points);
    if (cached?.financialRevision === this.financialGeometryRevision && cached.start === start && cached.end === end) return cached;
    const displayIndices = new Int32Array(end - start);
    displayIndices.fill(-1);
    for (let offset = 0; offset < displayIndices.length; offset += 1) {
      const sourceIndex = exactSourceIndex(this.source, points[start + offset]!.time);
      const sourceRange = sourceIndex < 0 ? null : this.domain!.sourceToDisplayRange(sourceIndex);
      if (sourceRange !== null) displayIndices[offset] = sourceRange.to;
    }
    const projected: IndicatorProjectionCacheEntry = { financialRevision: this.financialGeometryRevision, start, end, displayIndices };
    this.indicatorProjectionCache.set(points, projected);
    this.indicatorProjectionBuildCount += 1;
    return projected;
  }

  private drawIndicatorGroup(
    indicators: readonly SyntheticFinancialIndicatorLine[],
    pane: SyntheticPaneBounds,
    from: number,
    to: number,
    firstTime: number,
    lastTime: number,
    yForValue: (value: number) => number,
  ): void {
    const context = this.context;
    if (indicators.length === 0) return;
    const bands = new Map<string, { upper?: SyntheticFinancialIndicatorLine; lower?: SyntheticFinancialIndicatorLine }>();
    for (const indicator of indicators) {
      if (indicator.bandRole === undefined) continue;
      const key = indicator.indicatorId ?? indicator.id;
      const band = bands.get(key) ?? {};
      if (indicator.bandRole === "upper") band.upper = indicator;
      else band.lower = indicator;
      bands.set(key, band);
    }
    for (const band of bands.values()) {
      if (band.upper !== undefined && band.lower !== undefined) this.drawIndicatorBand(band.upper, band.lower, pane, from, to, firstTime, lastTime, yForValue);
    }

    for (const indicator of indicators) {
      const endTime = Math.min(lastTime, indicator.visibleUntilTime ?? Number.POSITIVE_INFINITY);
      const projected = this.projectedIndicatorRange(indicator.points, firstTime, endTime);
      context.strokeStyle = indicator.color;
      context.fillStyle = indicator.color;
      context.lineWidth = 1.35;
      if (indicator.kind === "histogram") {
        const zero = yForValue(0);
        for (let pointIndex = projected.start; pointIndex < projected.end; pointIndex += 1) {
          const point = indicator.points[pointIndex]!;
          if (point.value === null || !Number.isFinite(point.value)) continue;
          const displayIndex = projected.displayIndices[pointIndex - projected.start];
          if (displayIndex === undefined || displayIndex < from || displayIndex > to) continue;
          const x = this.domain!.displayToScreen(displayIndex, { left: this.viewLeft, pixelsPerUnit: this.pixelsPerUnit, screenLeft: pane.left });
          const item = this.domain!.elements[displayIndex];
          if (x === null || item === undefined) continue;
          const width = Math.max(1, Math.min(42, item.displayWidth * this.pixelsPerUnit * 0.58));
          const y = yForValue(point.value);
          this.indicatorProjectedPointCount += 1;
          context.fillStyle = point.value < 0 ? this.theme.downColor : indicator.color;
          context.fillRect(x - width / 2, Math.min(y, zero), width, Math.max(1, Math.abs(zero - y)));
        }
        continue;
      }
      context.beginPath();
      let drawing = false;
      for (let pointIndex = projected.start; pointIndex < projected.end; pointIndex += 1) {
        const point = indicator.points[pointIndex]!;
        if (point.value === null || !Number.isFinite(point.value)) { drawing = false; continue; }
        const displayIndex = projected.displayIndices[pointIndex - projected.start];
        if (displayIndex === undefined || displayIndex < from || displayIndex > to) { drawing = false; continue; }
        const x = this.domain!.displayToScreen(displayIndex, { left: this.viewLeft, pixelsPerUnit: this.pixelsPerUnit, screenLeft: pane.left });
        if (x === null) { drawing = false; continue; }
        const y = yForValue(point.value);
        this.indicatorProjectedPointCount += 1;
        if (!drawing) { context.moveTo(x, y); drawing = true; } else context.lineTo(x, y);
      }
      context.stroke();
    }
  }

  private drawIndicatorBand(
    upper: SyntheticFinancialIndicatorLine,
    lower: SyntheticFinancialIndicatorLine,
    pane: SyntheticPaneBounds,
    from: number,
    to: number,
    firstTime: number,
    lastTime: number,
    yForValue: (value: number) => number,
  ): void {
    const endTime = Math.min(lastTime, upper.visibleUntilTime ?? Number.POSITIVE_INFINITY, lower.visibleUntilTime ?? Number.POSITIVE_INFINITY);
    const projected = this.projectedIndicatorRange(upper.points, firstTime, endTime);
    let upperPoints: Array<{ readonly x: number; readonly y: number }> = [];
    let lowerPoints: Array<{ readonly x: number; readonly y: number }> = [];
    const flush = (): void => {
      if (upperPoints.length >= 2) {
        const context = this.context;
        context.save();
        context.globalAlpha = 0.12;
        context.fillStyle = upper.color;
        context.beginPath();
        context.moveTo(upperPoints[0]!.x, upperPoints[0]!.y);
        for (let index = 1; index < upperPoints.length; index += 1) context.lineTo(upperPoints[index]!.x, upperPoints[index]!.y);
        for (let index = lowerPoints.length - 1; index >= 0; index -= 1) context.lineTo(lowerPoints[index]!.x, lowerPoints[index]!.y);
        context.closePath();
        context.fill();
        context.restore();
      }
      upperPoints = [];
      lowerPoints = [];
    };
    for (let index = projected.start; index < projected.end; index += 1) {
      const point = upper.points[index]!;
      if (point.value === null || !Number.isFinite(point.value)) { flush(); continue; }
      const lowerIndex = lowerBoundPointTime(lower.points, point.time);
      const lowerPoint = lower.points[lowerIndex];
      if (lowerPoint?.time !== point.time || lowerPoint.value === null || !Number.isFinite(lowerPoint.value)) { flush(); continue; }
      const displayIndex = projected.displayIndices[index - projected.start];
      if (displayIndex === undefined || displayIndex < from || displayIndex > to) { flush(); continue; }
      const x = this.domain!.displayToScreen(displayIndex, { left: this.viewLeft, pixelsPerUnit: this.pixelsPerUnit, screenLeft: pane.left });
      if (x === null) { flush(); continue; }
      upperPoints.push({ x, y: yForValue(point.value) });
      lowerPoints.push({ x, y: yForValue(lowerPoint.value) });
    }
    flush();
  }

  private drawDrawings(plot: ReturnType<SyntheticFinancialChart["plotBounds"]>, yForPrice: (price: number) => number): void {
    const projection = this.drawingProjection(plot, yForPrice);
    this.annotationPainter.beginFrame(this.drawingRevision + (this.result?.revision ?? 0));
    this.annotationPainter.drawDrawings(
      this.context,
      this.projectedDrawings.renderItems,
      projection.converter,
      plot,
      drawingTheme(this.theme),
      this.selectedDrawingId,
      this.selectedDrawingIds,
    );
  }

  private drawAxes(plot: ReturnType<SyntheticFinancialChart["plotBounds"]>, from: number, to: number, minimum: number, maximum: number): void {
    const context = this.context;
    context.font = "11px ui-monospace, SFMono-Regular, Menlo, monospace";
    context.fillStyle = this.theme.text;
    context.textAlign = "right";
    for (let tick = 0; tick <= 6; tick += 1) {
      const price = minimum + (maximum - minimum) * tick / 6;
      const y = plot.bottom - plot.height * tick / 6;
      context.fillText(price.toLocaleString(this.locale, { maximumFractionDigits: 4 }), plot.left - 7, y);
    }
    context.textAlign = "center";
    const count = Math.min(5, Math.max(1, to - from + 1));
    const axisTimes: number[] = [];
    const axisPositions: number[] = [];
    const seenTimes = new Set<number>();
    let rightmostLabel = Number.NEGATIVE_INFINITY;
    for (let index = 0; index < count; index += 1) {
      const displayIndex = Math.round(from + (to - from) * index / Math.max(1, count - 1));
      const item = this.domain!.elements[displayIndex];
      if (item === undefined || seenTimes.has(item.sourceEndTime)) continue;
      const x = this.domain!.displayToScreen(displayIndex, { left: this.viewLeft, pixelsPerUnit: this.pixelsPerUnit, screenLeft: plot.left });
      if (x === null || x < plot.left || x > plot.right) continue;
      const date = new Date(item.sourceEndTime);
      const label = new Intl.DateTimeFormat(this.locale, { timeZone: this.timeZone, month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(date);
      const labelWidth = context.measureText(label).width;
      const labelX = Math.max(plot.left + labelWidth / 2, Math.min(plot.right - labelWidth / 2, x));
      if (labelX - labelWidth / 2 < rightmostLabel + 10) continue;
      context.fillText(label, labelX, this.height - 16);
      axisTimes.push(item.sourceEndTime);
      axisPositions.push(labelX);
      seenTimes.add(item.sourceEndTime);
      rightmostLabel = labelX + labelWidth / 2;
    }
    this.canvas.dataset.axisTimeLabelCount = String(axisTimes.length);
    this.canvas.dataset.axisTimeLabelTimes = axisTimes.join(",");
    this.canvas.dataset.axisTimeLabelPositions = axisPositions.join(",");
    context.textAlign = "start";
  }

  private drawCrosshair(plot: ReturnType<SyntheticFinancialChart["plotBounds"]>, yForPrice: (price: number) => number): void {
    if (this.pointer === null) return;
    const item = this.domain?.elements[this.pointer.displayIndex];
    if (item === undefined) return;
    const x = this.domain!.displayToScreen(item.displayIndex, { left: this.viewLeft, pixelsPerUnit: this.pixelsPerUnit, screenLeft: plot.left });
    if (x === null) return;
    const indicatorPane = this.indicatorPaneBounds(plot).find((pane) => this.pointer!.y >= pane.top && this.pointer!.y <= pane.bottom);
    const horizontalPane = indicatorPane ?? plot;
    const y = Math.max(horizontalPane.top, Math.min(horizontalPane.bottom, this.pointer.y));
    const context = this.context;
    context.strokeStyle = this.theme.crosshair;
    context.lineWidth = 1;
    context.setLineDash([3, 3]);
    context.beginPath(); context.moveTo(x, plot.top); context.lineTo(x, this.height - 34); context.moveTo(horizontalPane.left, y); context.lineTo(horizontalPane.right, y); context.stroke();
    context.setLineDash([]);
    const mapping = { displayIndex: item.displayIndex, sourceIndex: item.sourceEndIndex, sourceTime: item.sourceEndTime, value: item.value };
    this.canvas.dataset.crosshairTime = String(mapping.sourceTime);
    if (!this.crosshairFromChart) this.callbacks.onCrosshair?.(mapping);
    const priceY = Math.max(plot.top, Math.min(plot.bottom, y));
    this.showTooltip(item, x, yForPrice(this.priceAtY(priceY, plot)));
  }

  private showTooltip(item: FinancialDisplayDomain["elements"][number], x: number, price: number): void {
    const element = item.value;
    const date = new Intl.DateTimeFormat(this.locale, { timeZone: this.timeZone, year: "numeric", month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date(item.sourceEndTime));
    const value = element.kind === "bar"
      ? `O ${formatValue(element.open, this.locale)}  H ${formatValue(element.high, this.locale)}\nL ${formatValue(element.low, this.locale)}  C ${formatValue(element.close, this.locale)}`
      : element.kind === "kagi-segment"
        ? `${element.thickness.toUpperCase()}  ${formatValue(element.fromPrice, this.locale)} → ${formatValue(element.toPrice, this.locale)}`
        : `${element.direction}  ${formatValue(element.bottomBox * element.boxSize, this.locale)} – ${formatValue(element.topBox * element.boxSize, this.locale)}  · ${element.boxCount} boxes`;
    const styleLabel = this.domain?.mode === "variable-width" ? "equivolume" : this.result?.kind;
    const indicatorValues: string[] = [];
    for (const indicator of this.indicators) {
      if (indicator.visibleUntilTime !== undefined && item.sourceEndTime > indicator.visibleUntilTime) continue;
      const pointIndex = lowerBoundPointTime(indicator.points, item.sourceEndTime);
      const point = indicator.points[pointIndex];
      if (point?.time === item.sourceEndTime && point.value !== null && Number.isFinite(point.value)) indicatorValues.push(`${indicator.title} ${formatValue(point.value, this.locale)}`);
    }
    const indicatorReadout = indicatorValues.length === 0 ? "" : `\nIndicators\n${indicatorValues.join("\n")}`;
    this.tooltip.textContent = `${element.provisional ? "Developing" : "Confirmed"} · ${styleLabel}\n${date}\n${value}\nSource ${item.sourceStartIndex + 1}–${item.sourceEndIndex + 1} · ${item.sourceEndTime}\nCrosshair ${formatValue(price, this.locale)}${indicatorReadout}`;
    this.tooltip.hidden = false;
    this.tooltip.style.left = `${Math.max(8, Math.min(this.width - 310, x + 12))}px`;
    this.tooltip.style.top = `${Math.max(8, Math.min(this.height - 100, this.pointer?.y ?? 8))}px`;
  }

  private mapDrawings(): void {
    this.drawingProjectionKey = "";
    this.projectedDrawings = { renderItems: [], unavailable: this.drawings.map((item) => ({ id: item.id, reason: "source-unavailable" as const })), ambiguousAnchorIds: [] };
    this.updateDrawingStatus();
  }

  private updateDrawingStatus(): void {
    const unavailable = this.projectedDrawings.unavailable;
    const noDisplayElement = unavailable.filter((item) => item.reason === "source-unavailable").length;
    const unsupported = unavailable.length - noDisplayElement;
    const ambiguous = this.projectedDrawings.ambiguousAnchorIds.length;
    const messages: string[] = [];
    if (noDisplayElement > 0) messages.push(`${noDisplayElement} drawing${noDisplayElement === 1 ? "" : "s"} have anchors without a display element; source anchors are retained.`);
    if (unsupported > 0) messages.push(`${unsupported} drawing${unsupported === 1 ? " is" : "s are"} not projectable in this financial view; source records are retained.`);
    if (ambiguous > 0) messages.push(`${ambiguous} drawing${ambiguous === 1 ? " has" : "s have"} multi-element anchor mappings; the last generated element is used for interaction.`);
    const text = messages.join(" ");
    this.drawingStatus.textContent = text;
    this.drawingStatus.hidden = text.length === 0;
    this.canvas.dataset.projectedDrawingCount = String(this.projectedDrawings.renderItems.length);
    this.canvas.dataset.unrepresentedDrawingCount = String(unavailable.length);
    this.canvas.dataset.ambiguousDrawingCount = String(ambiguous);
  }

  private drawingProjection(plot: ReturnType<SyntheticFinancialChart["plotBounds"]>, yForPrice: (price: number) => number): {
    readonly converter: { xForTime(time: number): number; yForPrice(price: number): number; timeForX(x: number): number; priceForY(y: number): number };
  } {
    const domain = this.domain!;
    const key = [this.drawingRevision, this.result?.revision ?? 0, this.viewLeft, this.pixelsPerUnit, this.priceMin, this.priceMax, plot.left, plot.right, plot.top, plot.bottom].join(":");
    const projection = {
      source: this.source,
      domain,
      view: { left: this.viewLeft, pixelsPerUnit: this.pixelsPerUnit, screenLeft: plot.left },
      bounds: plot,
      yForPrice,
      priceForY: (y: number) => this.priceAtY(y, plot),
    };
    if (this.drawingProjectionKey !== key) {
      this.projectedDrawings = projectFinancialDrawings(this.drawings, projection);
      this.drawingProjectionKey = key;
      this.updateDrawingStatus();
    }
    return {
      converter: {
        xForTime: (time) => {
          const index = exactSourceIndex(this.source, time);
          const range = index < 0 ? null : domain.sourceToDisplayRange(index);
          return range === null ? Number.NaN : domain.displayToScreen(range.to, projection.view) ?? Number.NaN;
        },
        yForPrice,
        timeForX: (x) => {
          const index = domain.screenToDisplay(x, projection.view);
          return index === null ? Number.NaN : domain.displayToSource(index)?.sourceEndTime ?? Number.NaN;
        },
        priceForY: projection.priceForY,
      },
    };
  }

  private onPointerDown(event: PointerEvent): void {
    this.canvas.focus();
    const rect = this.canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const hit = y <= this.plotBounds().bottom ? this.hitDrawing(x, y) : null;
    const drawing = hit === null ? undefined : this.drawings.find((item) => item.id === hit.id);
    if (hit !== null && drawing !== undefined) {
      this.callbacks.onDrawingSelect?.(hit.id);
      const plot = this.plotBounds();
      const displayIndex = this.domain?.screenToDisplay(x, { left: this.viewLeft, pixelsPerUnit: this.pixelsPerUnit, screenLeft: plot.left });
      const mapping = displayIndex === null || displayIndex === undefined ? null : this.domain?.displayToSource(displayIndex) ?? null;
      if (mapping !== null) {
        this.drag = {
          kind: "drawing",
          pointerId: event.pointerId,
          startX: event.clientX,
          startPrice: this.priceAtY(Math.max(plot.top, Math.min(plot.bottom, y)), plot),
          startSourceIndex: mapping.sourceEndIndex,
          drawingId: drawing.id,
          anchorIndex: hit.pointIndex,
          points: drawing.points,
          locked: drawing.style?.locked === true,
        };
        this.canvas.setPointerCapture(event.pointerId);
        event.preventDefault();
        return;
      }
    }
    this.drag = { kind: "viewport", pointerId: event.pointerId, startX: event.clientX, left: this.viewLeft };
    this.canvas.setPointerCapture(event.pointerId);
  }

  private onPointerMove(event: PointerEvent): void {
    this.crosshairFromChart = false;
    const rect = this.canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    if (this.drag !== null && this.drag.pointerId === event.pointerId && event.buttons !== 0) {
      if (this.drag.kind === "viewport") {
        this.viewLeft = this.drag.left - (x - (this.drag.startX - rect.left)) / this.pixelsPerUnit;
        this.clampView();
        this.viewportChangePending = true;
      } else if (!this.drag.locked) this.moveDrawing(this.drag, x, y);
    }
    const plot = this.plotBounds();
    if (x < plot.left || x > plot.right || y < plot.top || y > this.height - 34) {
      this.pointer = null;
      this.tooltip.hidden = true;
      delete this.canvas.dataset.crosshairTime;
      this.callbacks.onCrosshair?.(null);
    } else {
      const displayIndex = this.domain?.screenToDisplay(x, { left: this.viewLeft, pixelsPerUnit: this.pixelsPerUnit, screenLeft: plot.left }) ?? null;
      this.pointer = displayIndex === null ? null : { x, y, displayIndex };
    }
    this.render(this.drag === null ? "crosshair" : "viewport");
  }

  private onPointerUp(event: PointerEvent): void {
    if (this.drag === null || this.drag.pointerId !== event.pointerId) return;
    const drag = this.drag;
    const moved = Math.abs(event.clientX - drag.startX) > 4;
    this.drag = null;
    if (drag.kind === "drawing") return;
    if (!moved && this.pointer !== null) {
      const element = this.domain?.elements[this.pointer.displayIndex];
      if (element !== undefined && this.pointer.y <= this.plotBounds().bottom) {
        const plot = this.plotBounds();
        const priceY = Math.max(plot.top, Math.min(plot.bottom, this.pointer.y));
        this.callbacks.onDrawingAnchor?.({ sourceIndex: element.sourceEndIndex, time: element.sourceEndTime, price: this.priceAtY(priceY, plot) });
      }
    }
  }

  private moveDrawing(
    drag: Extract<NonNullable<SyntheticFinancialChart["drag"]>, { readonly kind: "drawing" }>,
    x: number,
    y: number,
  ): void {
    const domain = this.domain;
    const source = this.source;
    const plot = this.plotBounds();
    if (domain === null) return;
    const displayIndex = domain.screenToDisplay(x, { left: this.viewLeft, pixelsPerUnit: this.pixelsPerUnit, screenLeft: plot.left });
    const mapping = displayIndex === null ? null : domain.displayToSource(displayIndex);
    if (mapping === null) return;
    const targetCandle = source[mapping.sourceEndIndex];
    if (targetCandle === undefined) return;
    const targetPrice = this.priceAtY(Math.max(plot.top, Math.min(plot.bottom, y)), plot);
    const sourceDelta = mapping.sourceEndIndex - drag.startSourceIndex;
    const priceDelta = targetPrice - drag.startPrice;
    let points: DrawingPoint[];
    if (drag.anchorIndex !== null) {
      points = drag.points.map((point, index) => index === drag.anchorIndex
        ? { time: targetCandle.time, price: targetPrice }
        : point);
    } else {
      points = [];
      for (const point of drag.points) {
        const sourceIndex = exactSourceIndex(source, point.time);
        const movedIndex = sourceIndex + sourceDelta;
        const target = source[movedIndex];
        if (sourceIndex < 0 || target === undefined) return;
        points.push({ time: target.time, price: point.price + priceDelta });
      }
    }
    this.callbacks.onDrawingEdit?.(drag.drawingId, points);
  }

  private onWheel(event: WheelEvent): void {
    event.preventDefault();
    const rect = this.canvas.getBoundingClientRect();
    const plot = this.plotBounds();
    const x = event.clientX - rect.left;
    const anchor = this.viewLeft + (x - plot.left) / this.pixelsPerUnit;
    const next = Math.max(2, Math.min(80, this.pixelsPerUnit * Math.exp(-event.deltaY * 0.001)));
    this.viewLeft = anchor - (x - plot.left) / next;
    this.pixelsPerUnit = next;
    this.clampView();
    this.fitted = false;
    this.viewportChangePending = true;
    this.render("viewport");
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (event.key === "Enter") { this.callbacks.onDrawingFinish?.(); return; }
    if (event.key === "Escape") { this.callbacks.onDrawingCancel?.(); return; }
    if (event.key === "Home") { event.preventDefault(); this.fitContent(); return; }
    if (event.key === "+" || event.key === "=") { event.preventDefault(); this.zoomAt(this.width / 2, 1.2); return; }
    if (event.key === "-") { event.preventDefault(); this.zoomAt(this.width / 2, 1 / 1.2); return; }
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const current = this.pointer?.displayIndex ?? (this.domain === null ? 0 : this.domain.length - 1);
    const next = Math.max(0, Math.min((this.domain?.length ?? 1) - 1, current + (event.key === "ArrowLeft" ? -1 : 1)));
    const plot = this.plotBounds();
    const x = this.domain?.displayToScreen(next, { left: this.viewLeft, pixelsPerUnit: this.pixelsPerUnit, screenLeft: plot.left }) ?? plot.left;
    this.pointer = { x, y: (plot.top + plot.bottom) / 2, displayIndex: next };
    this.render("crosshair");
  }

  private zoomAt(screenX: number, factor: number): void {
    const plot = this.plotBounds();
    const anchor = this.viewLeft + (screenX - plot.left) / this.pixelsPerUnit;
    const next = Math.max(2, Math.min(80, this.pixelsPerUnit * factor));
    this.viewLeft = anchor - (screenX - plot.left) / next;
    this.pixelsPerUnit = next;
    this.clampView();
    this.fitted = false;
    this.viewportChangePending = true;
    this.render("viewport");
  }

  private clampView(): void {
    const domain = this.domain;
    if (domain === null || domain.length === 0) { this.viewLeft = 0; return; }
    const bounds = domain.getContentBounds();
    const span = this.plotBounds().width / this.pixelsPerUnit;
    const contentSpan = Math.max(0, bounds.right - bounds.left);
    if (contentSpan <= span) {
      this.viewLeft = bounds.left - (span - contentSpan) / 2;
      return;
    }
    this.viewLeft = Math.max(bounds.left, Math.min(bounds.right - span, this.viewLeft));
  }

  private priceAtY(y: number, plot: ReturnType<SyntheticFinancialChart["plotBounds"]>): number {
    return this.priceMax - (y - plot.top) / plot.height * (this.priceMax - this.priceMin);
  }

  private hitDrawing(x: number, y: number): { readonly id: string; readonly pointIndex: number | null } | null {
    const plot = this.plotBounds();
    if (this.domain === null) return null;
    const projection = this.drawingProjection(plot, (price) => plot.bottom - (price - this.priceMin) / Math.max(Number.EPSILON, this.priceMax - this.priceMin) * plot.height);
    return hitTestFinancialDrawings(this.drawings, x, y, 7, {
      source: this.source,
      domain: this.domain,
      view: { left: this.viewLeft, pixelsPerUnit: this.pixelsPerUnit, screenLeft: plot.left },
      bounds: plot,
      yForPrice: projection.converter.yForPrice,
      priceForY: projection.converter.priceForY,
    });
  }

  private assertAlive(): void { if (this.disposed) throw new Error("Synthetic financial chart is destroyed"); }
}

function nearestSourceIndex(source: readonly Candle[], time: number, sourceCount = source.length): number {
  const count = Math.max(0, Math.min(source.length, sourceCount));
  let low = 0;
  let high = count;
  while (low < high) { const middle = (low + high) >>> 1; if (source[middle]!.time < time) low = middle + 1; else high = middle; }
  if (low >= count) return count === 0 ? -1 : count - 1;
  if (low === 0) return 0;
  return time - source[low - 1]!.time <= source[low]!.time - time ? low - 1 : low;
}

function exactSourceIndex(source: readonly Candle[], time: number): number {
  let low = 0;
  let high = source.length;
  while (low < high) { const middle = (low + high) >>> 1; if (source[middle]!.time < time) low = middle + 1; else high = middle; }
  return source[low]?.time === time ? low : -1;
}

function lowerBoundPointTime(points: readonly { readonly time: number }[], time: number): number {
  let low = 0;
  let high = points.length;
  while (low < high) { const middle = (low + high) >>> 1; if (points[middle]!.time < time) low = middle + 1; else high = middle; }
  return low;
}

function upperBoundPointTime(points: readonly { readonly time: number }[], time: number): number {
  let low = 0;
  let high = points.length;
  while (low < high) { const middle = (low + high) >>> 1; if (points[middle]!.time <= time) low = middle + 1; else high = middle; }
  return low;
}

function formatValue(value: number, locale: string): string {
  return value.toLocaleString(locale, { maximumFractionDigits: 6 });
}

function cloneDrawingInputs(inputs: Readonly<Record<string, DrawingInputValue>>): Readonly<Record<string, DrawingInputValue>> {
  const clone = (value: DrawingInputValue): DrawingInputValue => {
    if (Array.isArray(value)) return value.map(clone);
    if (typeof value === "object" && value !== null) {
      return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, clone(item)]));
    }
    return value;
  };
  return Object.fromEntries(Object.entries(inputs).map(([key, value]) => [key, clone(value)]));
}

function drawingTheme(theme: SyntheticFinancialChartTheme): import("../types.js").ChartTheme {
  return {
    background: theme.background,
    text: theme.text,
    grid: theme.grid,
    border: theme.grid,
    upCandle: theme.upColor,
    downCandle: theme.downColor,
    crosshair: theme.crosshair,
    volumeUp: theme.upColor,
    volumeDown: theme.downColor,
  };
}
