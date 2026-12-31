import type { Candle } from "../types.js";
import type { DerivedFinancialElement, FinancialTransformationDelta, FinancialTransformationResult } from "./financial-transformations.js";
import { FinancialDisplayDomain, type FinancialDisplayDomainMode } from "./financial-display-domain.js";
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
  readonly title: string;
  readonly color: string;
  readonly points: readonly { readonly time: number; readonly value: number | null }[];
}

export interface SyntheticFinancialDrawing {
  readonly id: string;
  readonly type: string;
  readonly points: readonly { readonly time: number; readonly price: number }[];
  readonly color?: string;
  readonly lineWidth?: number;
  readonly visible?: boolean;
}

export interface SyntheticFinancialChartOptions {
  readonly locale?: string;
  readonly timeZone?: string;
  readonly mode?: FinancialDisplayDomainMode;
  readonly widths?: readonly number[];
  readonly theme?: Partial<SyntheticFinancialChartTheme>;
  readonly onCrosshair?: (mapping: { readonly displayIndex: number; readonly sourceIndex: number; readonly sourceTime: number; readonly value: DerivedFinancialElement } | null) => void;
  readonly onVisibleSourceRangeChange?: (range: { readonly from: number; readonly to: number } | null) => void;
  readonly onDrawingSelect?: (id: string) => void;
  readonly onDrawingAnchor?: (anchor: { readonly sourceIndex: number; readonly time: number; readonly price: number }) => void;
  readonly onDrawingFinish?: () => void;
  readonly onDrawingCancel?: () => void;
}

export type SyntheticFinancialSourceMutation =
  | { readonly kind: "append"; readonly candle: Candle }
  | { readonly kind: "replace-latest"; readonly candle: Candle }
  | { readonly kind: "correct"; readonly index: number; readonly candle: Candle }
  | { readonly kind: "insert"; readonly index: number; readonly candle: Candle };

const DEFAULT_THEME: SyntheticFinancialChartTheme = {
  background: "#101820",
  text: "#a9b5c3",
  grid: "#293642",
  upColor: "#29b68d",
  downColor: "#e15a68",
  crosshair: "#9ba9b8",
};

/**
 * Experimental Canvas2D renderer for synthetic financial coordinates. It does
 * not assign synthetic timestamps to Core series and reports its backend
 * explicitly. Source anchors and indicator values remain tied to raw candles.
 */
export class SyntheticFinancialChart {
  public readonly backend = "canvas2d" as const;
  private readonly canvas: HTMLCanvasElement;
  private readonly context: CanvasRenderingContext2D;
  private readonly tooltip: HTMLDivElement;
  private readonly resizeObserver: ResizeObserver | null;
  private readonly originalPosition: string;
  private readonly locale: string;
  private readonly timeZone: string;
  private readonly defaultMode: FinancialDisplayDomainMode;
  private readonly defaultWidths: readonly number[] | undefined;
  private readonly callbacks: Pick<SyntheticFinancialChartOptions, "onCrosshair" | "onVisibleSourceRangeChange" | "onDrawingSelect" | "onDrawingAnchor" | "onDrawingFinish" | "onDrawingCancel">;
  private readonly renderScheduler: RenderScheduler;
  private theme: SyntheticFinancialChartTheme;
  private source: Candle[] = [];
  private result: FinancialTransformationResult | null = null;
  private domain: FinancialDisplayDomain | null = null;
  private indicators: readonly SyntheticFinancialIndicatorLine[] = [];
  private drawings: readonly SyntheticFinancialDrawing[] = [];
  private mappedDrawings: Array<{ readonly snapshot: SyntheticFinancialDrawing; readonly points: readonly { readonly displayIndex: number; readonly price: number }[] }> = [];
  private readonly unrepresentedDrawingIds = new Set<string>();
  private readonly hiddenCanvases: Array<{ readonly element: HTMLCanvasElement; readonly visibility: string; readonly pointerEvents: string }> = [];
  private width = 0;
  private height = 0;
  private pixelRatio = 1;
  private viewLeft = 0;
  private pixelsPerUnit = 12;
  private priceMin = 0;
  private priceMax = 1;
  private pointer: { readonly x: number; readonly y: number; readonly displayIndex: number } | null = null;
  private drag: { readonly pointerId: number; readonly startX: number; readonly left: number } | null = null;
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
    if (getComputedStyle(host).position === "static") host.style.position = "relative";
    this.locale = options.locale ?? "en-US";
    this.timeZone = options.timeZone ?? "UTC";
    this.defaultMode = options.mode ?? "synthetic-index";
    this.defaultWidths = options.widths?.slice();
    this.callbacks = {
      ...(options.onCrosshair === undefined ? {} : { onCrosshair: options.onCrosshair }),
      ...(options.onVisibleSourceRangeChange === undefined ? {} : { onVisibleSourceRangeChange: options.onVisibleSourceRangeChange }),
      ...(options.onDrawingSelect === undefined ? {} : { onDrawingSelect: options.onDrawingSelect }),
      ...(options.onDrawingAnchor === undefined ? {} : { onDrawingAnchor: options.onDrawingAnchor }),
      ...(options.onDrawingFinish === undefined ? {} : { onDrawingFinish: options.onDrawingFinish }),
      ...(options.onDrawingCancel === undefined ? {} : { onDrawingCancel: options.onDrawingCancel }),
    };
    this.renderScheduler = new RenderScheduler(createBrowserFrameClock(), () => this.renderFrame());
    this.theme = { ...DEFAULT_THEME, ...options.theme };
    for (const element of Array.from(host.querySelectorAll<HTMLCanvasElement>("canvas"))) {
      this.hiddenCanvases.push({ element, visibility: element.style.visibility, pointerEvents: element.style.pointerEvents });
      element.style.visibility = "hidden";
      element.style.pointerEvents = "none";
    }
    this.canvas = document.createElement("canvas");
    this.canvas.dataset.openklineSynthetic = "true";
    this.canvas.className = "openkline-synthetic-financial-canvas";
    this.canvas.setAttribute("role", "img");
    this.canvas.setAttribute("aria-label", "Interactive experimental synthetic financial chart. Canvas2D renderer.");
    this.canvas.tabIndex = 0;
    this.canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;touch-action:none;outline:none;";
    const context = this.canvas.getContext("2d", { alpha: false });
    if (context === null) throw new Error("Canvas2D is unavailable for the experimental synthetic chart");
    this.context = context;
    this.tooltip = document.createElement("div");
    this.tooltip.className = "openkline-synthetic-tooltip";
    this.tooltip.setAttribute("role", "tooltip");
    this.tooltip.hidden = true;
    this.tooltip.style.cssText = "position:absolute;z-index:4;pointer-events:none;max-width:min(300px,calc(100% - 24px));padding:8px 10px;border:1px solid #536474;border-radius:6px;background:#111b24;color:#e3eaf0;font:12px/1.45 ui-monospace,monospace;white-space:pre-wrap;box-shadow:0 6px 24px #0005;";
    host.append(this.canvas, this.tooltip);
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

  public setData(result: FinancialTransformationResult, source: readonly Candle[], widths?: readonly number[]): void {
    this.assertAlive();
    let nextMode: FinancialDisplayDomainMode = this.defaultMode;
    let nextWidths: number[] | undefined = this.defaultWidths?.slice();
    if (widths !== undefined) {
      if (widths.length !== result.elements.length) throw new RangeError("Display width count must match the financial element count");
      nextMode = "variable-width";
      nextWidths = widths.slice();
    }
    const nextResult = { ...result, elements: result.elements.map((element) => ({ ...element }) as DerivedFinancialElement) };
    const nextSource = source.map((candle) => ({ ...candle }));
    const nextDomain = new FinancialDisplayDomain(nextResult, { mode: nextMode, ...(nextWidths === undefined ? {} : { widths: nextWidths }) });
    this.result = nextResult;
    this.source = nextSource;
    this.domain = nextDomain;
    this.updateDataAttributes();
    if (!this.fitted) this.fitContent();
    else this.clampView();
    this.mapDrawings();
    this.render();
  }

  /** Applies a transformation delta and updates only the affected display suffix. */
  public applyDelta(delta: FinancialTransformationDelta, mutation: SyntheticFinancialSourceMutation): void {
    this.assertAlive();
    const result = this.result;
    const domain = this.domain;
    if (result === null || domain === null) throw new Error("Synthetic chart data must be set before applying a delta");
    const currentCount = this.source.length;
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
    if (mutation.kind === "append") this.source.push({ ...candle });
    else if (mutation.kind === "replace-latest") this.source[this.source.length - 1] = { ...candle };
    else if (mutation.kind === "correct") this.source[mutation.index] = { ...candle };
    else this.source.splice(mutation.index, 0, { ...candle });
    const elements = result.elements as DerivedFinancialElement[];
    elements.length = delta.firstChangedDisplayIndex;
    for (const element of delta.changed) elements.push({ ...element } as DerivedFinancialElement);
    this.result = { kind: delta.kind, revision: delta.revision, sourceCount: delta.sourceCount, elements };
    this.updateDataAttributes();
    if (!this.fitted) this.fitContent();
    else this.clampView();
    this.mapDrawings();
    this.render();
  }

  public setTheme(theme: Partial<SyntheticFinancialChartTheme>): void {
    this.assertAlive();
    this.theme = { ...this.theme, ...theme };
    this.render();
  }

  public setWidths(widths: readonly number[]): void {
    this.assertAlive();
    const nextWidths = widths.slice();
    const nextDomain = this.result === null ? null : new FinancialDisplayDomain(this.result, { mode: "variable-width", widths: nextWidths });
    this.domain = nextDomain;
    this.clampView();
    this.render();
  }

  public setIndicators(indicators: readonly SyntheticFinancialIndicatorLine[]): void {
    this.assertAlive();
    this.indicators = indicators.map((item) => ({ ...item, points: item.points.map((point) => ({ ...point })) }));
    this.render();
  }

  public setDrawings(drawings: readonly SyntheticFinancialDrawing[]): void {
    this.assertAlive();
    this.drawings = drawings.map((item) => ({ ...item, points: item.points.map((point) => ({ ...point })) }));
    this.mapDrawings();
    this.render();
  }

  public getUnrepresentedDrawingIds(): readonly string[] { return [...this.unrepresentedDrawingIds]; }

  public fitContent(): void {
    this.assertAlive();
    const domain = this.domain;
    if (domain === null || domain.length === 0) { this.viewLeft = 0; this.fitted = true; this.render(); return; }
    const bounds = domain.getContentBounds();
    const plotWidth = Math.max(1, this.width - 80);
    const span = Math.max(Number.EPSILON, bounds.right - bounds.left);
    this.pixelsPerUnit = Math.max(3, Math.min(42, plotWidth / (span + 1)));
    this.viewLeft = bounds.left;
    this.fitted = true;
    this.clampView();
    this.viewportChangePending = true;
    this.render();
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
    if (domain === null || this.source.length === 0) return;
    const sourceFrom = nearestSourceIndex(this.source, range.from);
    const sourceTo = nearestSourceIndex(this.source, range.to);
    const mapped = domain.sourceRangeToDisplayRange(Math.min(sourceFrom, sourceTo), Math.max(sourceFrom, sourceTo));
    if (mapped === null) return;
    const first = domain.elements[mapped.from]!;
    const last = domain.elements[mapped.to]!;
    this.viewLeft = first.displayPosition;
    const span = Math.max(Number.EPSILON, last.displayPosition + last.displayWidth - first.displayPosition);
    this.pixelsPerUnit = Math.max(2, Math.min(80, this.plotBounds().width / span));
    this.fitted = false;
    this.clampView();
    this.viewportChangePending = false;
    this.render();
  }

  public setCrosshairSourceTime(time: number | null, price: number | null = null): void {
    this.assertAlive();
    this.canvas.dataset.chartCrosshairTime = time === null ? "" : String(time);
    const domain = this.domain;
    if (time === null || domain === null || this.source.length === 0) {
      this.pointer = null;
      this.tooltip.hidden = true;
      delete this.canvas.dataset.crosshairTime;
      this.crosshairFromChart = true;
      this.render();
      return;
    }
    const sourceIndex = nearestSourceIndex(this.source, time);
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
      this.render();
      return;
    }
    const safePrice = price !== null && Number.isFinite(price) ? price : (this.priceMin + this.priceMax) / 2;
    const ratio = (this.priceMax - safePrice) / Math.max(Number.EPSILON, this.priceMax - this.priceMin);
    const y = plot.top + Math.max(0, Math.min(1, ratio)) * plot.height;
    this.pointer = { x, y, displayIndex };
    this.canvas.dataset.crosshairTime = String(domain.elements[displayIndex]!.sourceEndTime);
    this.crosshairFromChart = true;
    this.render();
  }

  public destroy(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.resizeObserver?.disconnect();
    this.renderScheduler.dispose();
    this.canvas.removeEventListener("pointerdown", this.onPointerDownBound);
    this.canvas.removeEventListener("pointermove", this.onPointerMoveBound);
    this.canvas.removeEventListener("pointerup", this.onPointerUpBound);
    this.canvas.removeEventListener("pointercancel", this.onPointerUpBound);
    this.canvas.removeEventListener("wheel", this.onWheelBound);
    this.canvas.removeEventListener("keydown", this.onKeyDownBound);
    this.canvas.remove();
    this.tooltip.remove();
    for (const item of this.hiddenCanvases) if (item.element.isConnected) {
      item.element.style.visibility = item.visibility;
      item.element.style.pointerEvents = item.pointerEvents;
    }
    this.hiddenCanvases.length = 0;
    this.host.style.position = this.originalPosition;
    this.source = [];
    this.result = null;
    this.domain = null;
    this.indicators = [];
    this.drawings = [];
    this.mappedDrawings = [];
    this.unrepresentedDrawingIds.clear();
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
    if (this.fitted) this.fitContent();
    else this.render();
  }

  private plotBounds(): { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number; readonly width: number; readonly height: number } {
    const left = 62;
    const right = Math.max(left + 1, this.width - 13);
    const top = 18;
    const bottom = Math.max(top + 1, this.height - 34);
    return { left, right, top, bottom, width: right - left, height: bottom - top };
  }

  private render(): void {
    this.renderScheduler.request("scene", "frame");
  }

  private updateDataAttributes(): void {
    this.canvas.dataset.sourceCount = String(this.source.length);
    this.canvas.dataset.elementCount = String(this.domain?.length ?? 0);
  }

  private renderFrame(): void {
    if (this.disposed || this.width <= 0 || this.height <= 0) return;
    const context = this.context;
    const plot = this.plotBounds();
    context.clearRect(0, 0, this.width, this.height);
    context.fillStyle = this.theme.background;
    context.fillRect(0, 0, this.width, this.height);
    context.font = "11px ui-monospace, SFMono-Regular, Menlo, monospace";
    context.textBaseline = "middle";
    context.fillStyle = this.theme.text;
    if (this.domain === null || this.domain.length === 0) {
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
    this.drawFinancialElements(plot, from, to, yForPrice);
    this.drawIndicators(plot, yForPrice, from, to);
    this.drawDrawings(plot, yForPrice, from, to);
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
    const domain = this.domain!;
    const context = this.context;
    const firstTime = domain.elements[from]?.sourceStartTime;
    const lastTime = domain.elements[to]?.sourceEndTime;
    if (firstTime === undefined || lastTime === undefined) return;
    for (const indicator of this.indicators) {
      context.strokeStyle = indicator.color;
      context.lineWidth = 1.35;
      context.beginPath();
      let drawing = false;
      const start = lowerBoundPointTime(indicator.points, firstTime);
      for (let pointIndex = start; pointIndex < indicator.points.length; pointIndex += 1) {
        const point = indicator.points[pointIndex]!;
        if (point.time > lastTime) break;
        if (point.value === null || !Number.isFinite(point.value)) { drawing = false; continue; }
        const sourceIndex = exactSourceIndex(this.source, point.time);
        const mapped = sourceIndex < 0 ? null : domain.sourceToDisplayRange(sourceIndex);
        const displayIndex = mapped?.to;
        if (displayIndex === undefined || displayIndex < from || displayIndex > to) { drawing = false; continue; }
        const x = domain.displayToScreen(displayIndex, { left: this.viewLeft, pixelsPerUnit: this.pixelsPerUnit, screenLeft: plot.left });
        if (x === null) { drawing = false; continue; }
        const y = yForPrice(point.value);
        if (!drawing) { context.moveTo(x, y); drawing = true; } else context.lineTo(x, y);
      }
      context.stroke();
    }
  }

  private drawDrawings(plot: ReturnType<SyntheticFinancialChart["plotBounds"]>, yForPrice: (price: number) => number, from: number, to: number): void {
    const domain = this.domain!;
    const context = this.context;
    for (const mapped of this.mappedDrawings) {
      const drawing = mapped.snapshot;
      if (drawing.visible === false || mapped.points.length < 2) continue;
      const first = mapped.points[0]!;
      const last = mapped.points.at(-1)!;
      if (Math.max(first.displayIndex, last.displayIndex) < from || Math.min(first.displayIndex, last.displayIndex) > to) continue;
      const x1 = domain.displayToScreen(first.displayIndex, { left: this.viewLeft, pixelsPerUnit: this.pixelsPerUnit, screenLeft: plot.left });
      const x2 = domain.displayToScreen(last.displayIndex, { left: this.viewLeft, pixelsPerUnit: this.pixelsPerUnit, screenLeft: plot.left });
      if (x1 === null || x2 === null) continue;
      context.strokeStyle = drawing.color ?? "#d2a84e";
      context.lineWidth = Math.max(1, Math.min(5, drawing.lineWidth ?? 1.5));
      context.beginPath(); context.moveTo(x1, yForPrice(first.price)); context.lineTo(x2, yForPrice(last.price)); context.stroke();
    }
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
    const count = Math.min(5, Math.max(2, to - from + 1));
    for (let index = 0; index < count; index += 1) {
      const displayIndex = Math.round(from + (to - from) * index / Math.max(1, count - 1));
      const item = this.domain!.elements[displayIndex];
      if (item === undefined) continue;
      const x = this.domain!.displayToScreen(displayIndex, { left: this.viewLeft, pixelsPerUnit: this.pixelsPerUnit, screenLeft: plot.left });
      if (x === null || x < plot.left || x > plot.right) continue;
      const date = new Date(item.sourceEndTime);
      const label = new Intl.DateTimeFormat(this.locale, { timeZone: this.timeZone, month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(date);
      context.fillText(label, x, plot.bottom + 18);
    }
    context.textAlign = "start";
  }

  private drawCrosshair(plot: ReturnType<SyntheticFinancialChart["plotBounds"]>, yForPrice: (price: number) => number): void {
    if (this.pointer === null) return;
    const item = this.domain?.elements[this.pointer.displayIndex];
    if (item === undefined) return;
    const x = this.domain!.displayToScreen(item.displayIndex, { left: this.viewLeft, pixelsPerUnit: this.pixelsPerUnit, screenLeft: plot.left });
    if (x === null) return;
    const y = Math.max(plot.top, Math.min(plot.bottom, this.pointer.y));
    const context = this.context;
    context.strokeStyle = this.theme.crosshair;
    context.lineWidth = 1;
    context.setLineDash([3, 3]);
    context.beginPath(); context.moveTo(x, plot.top); context.lineTo(x, plot.bottom); context.moveTo(plot.left, y); context.lineTo(plot.right, y); context.stroke();
    context.setLineDash([]);
    const mapping = { displayIndex: item.displayIndex, sourceIndex: item.sourceEndIndex, sourceTime: item.sourceEndTime, value: item.value };
    this.canvas.dataset.crosshairTime = String(mapping.sourceTime);
    if (!this.crosshairFromChart) this.callbacks.onCrosshair?.(mapping);
    this.showTooltip(item, x, yForPrice(this.priceAtY(y, plot)));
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
    this.tooltip.textContent = `${element.provisional ? "Developing" : "Confirmed"} · ${styleLabel}\n${date}\n${value}\nSource ${item.sourceStartIndex + 1}–${item.sourceEndIndex + 1} · ${item.sourceEndTime}\nCrosshair ${formatValue(price, this.locale)}`;
    this.tooltip.hidden = false;
    this.tooltip.style.left = `${Math.max(8, Math.min(this.width - 310, x + 12))}px`;
    this.tooltip.style.top = `${Math.max(8, Math.min(this.height - 100, this.pointer?.y ?? 8))}px`;
  }

  private mapDrawings(): void {
    this.mappedDrawings = [];
    this.unrepresentedDrawingIds.clear();
    const domain = this.domain;
    if (domain === null) { for (const drawing of this.drawings) this.unrepresentedDrawingIds.add(drawing.id); return; }
    for (const drawing of this.drawings) {
      const points: Array<{ displayIndex: number; price: number }> = [];
      let representable = drawing.points.length >= 2 && ["trend-line", "horizontal-line", "vertical-line"].includes(drawing.type);
      for (const point of drawing.points.slice(0, 2)) {
        const index = nearestSourceIndex(this.source, point.time);
        const range = index < 0 ? null : domain.sourceToDisplayRange(index);
        if (range === null) { representable = false; break; }
        // A single source observation can produce several synthetic elements.
        // The last element containing the anchor is the deterministic display mapping.
        points.push({ displayIndex: range.to, price: point.price });
      }
      if (!representable) this.unrepresentedDrawingIds.add(drawing.id);
      else this.mappedDrawings.push({ snapshot: drawing, points });
    }
  }

  private onPointerDown(event: PointerEvent): void {
    this.canvas.focus();
    this.drag = { pointerId: event.pointerId, startX: event.clientX, left: this.viewLeft };
    this.canvas.setPointerCapture(event.pointerId);
  }

  private onPointerMove(event: PointerEvent): void {
    this.crosshairFromChart = false;
    const rect = this.canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    if (this.drag !== null && this.drag.pointerId === event.pointerId && event.buttons !== 0) {
      this.viewLeft = this.drag.left - (x - (this.drag.startX - rect.left)) / this.pixelsPerUnit;
      this.clampView();
      this.viewportChangePending = true;
    }
    const plot = this.plotBounds();
    if (x < plot.left || x > plot.right || y < plot.top || y > plot.bottom) {
      this.pointer = null;
      this.tooltip.hidden = true;
      delete this.canvas.dataset.crosshairTime;
      this.callbacks.onCrosshair?.(null);
    } else {
      const displayIndex = this.domain?.screenToDisplay(x, { left: this.viewLeft, pixelsPerUnit: this.pixelsPerUnit, screenLeft: plot.left }) ?? null;
      this.pointer = displayIndex === null ? null : { x, y, displayIndex };
    }
    this.render();
  }

  private onPointerUp(event: PointerEvent): void {
    if (this.drag === null || this.drag.pointerId !== event.pointerId) return;
    const moved = Math.abs(event.clientX - this.drag.startX) > 4;
    this.drag = null;
    if (!moved && this.pointer !== null) {
      const target = this.hitDrawing(this.pointer.x, this.pointer.y);
      if (target !== null) this.callbacks.onDrawingSelect?.(target);
      else {
        const element = this.domain?.elements[this.pointer.displayIndex];
        if (element !== undefined) this.callbacks.onDrawingAnchor?.({ sourceIndex: element.sourceEndIndex, time: element.sourceEndTime, price: this.priceAtY(this.pointer.y, this.plotBounds()) });
      }
    }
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
    this.render();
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
    this.render();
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
    this.render();
  }

  private clampView(): void {
    const domain = this.domain;
    if (domain === null || domain.length === 0) { this.viewLeft = 0; return; }
    const bounds = domain.getContentBounds();
    const span = this.plotBounds().width / this.pixelsPerUnit;
    this.viewLeft = Math.max(bounds.left, Math.min(Math.max(bounds.left, bounds.right - span), this.viewLeft));
  }

  private priceAtY(y: number, plot: ReturnType<SyntheticFinancialChart["plotBounds"]>): number {
    return this.priceMax - (y - plot.top) / plot.height * (this.priceMax - this.priceMin);
  }

  private hitDrawing(x: number, y: number): string | null {
    const plot = this.plotBounds();
    const distanceToSegment = (px: number, py: number, x1: number, y1: number, x2: number, y2: number): number => {
      const dx = x2 - x1; const dy = y2 - y1;
      const length = dx * dx + dy * dy;
      const ratio = length === 0 ? 0 : Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / length));
      return Math.hypot(px - (x1 + ratio * dx), py - (y1 + ratio * dy));
    };
    for (let index = this.mappedDrawings.length - 1; index >= 0; index -= 1) {
      const item = this.mappedDrawings[index]!;
      const first = item.points[0]!; const last = item.points.at(-1)!;
      const x1 = this.domain?.displayToScreen(first.displayIndex, { left: this.viewLeft, pixelsPerUnit: this.pixelsPerUnit, screenLeft: plot.left });
      const x2 = this.domain?.displayToScreen(last.displayIndex, { left: this.viewLeft, pixelsPerUnit: this.pixelsPerUnit, screenLeft: plot.left });
      const y1 = plot.bottom - (first.price - this.priceMin) / Math.max(Number.EPSILON, this.priceMax - this.priceMin) * plot.height;
      const y2 = plot.bottom - (last.price - this.priceMin) / Math.max(Number.EPSILON, this.priceMax - this.priceMin) * plot.height;
      if (x1 !== null && x1 !== undefined && x2 !== null && x2 !== undefined && distanceToSegment(x, y, x1, y1, x2, y2) <= 7) return item.snapshot.id;
    }
    return null;
  }

  private assertAlive(): void { if (this.disposed) throw new Error("Synthetic financial chart is destroyed"); }
}

function nearestSourceIndex(source: readonly Candle[], time: number): number {
  let low = 0;
  let high = source.length;
  while (low < high) { const middle = (low + high) >>> 1; if (source[middle]!.time < time) low = middle + 1; else high = middle; }
  if (low >= source.length) return source.length === 0 ? -1 : source.length - 1;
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

function formatValue(value: number, locale: string): string {
  return value.toLocaleString(locale, { maximumFractionDigits: 6 });
}
