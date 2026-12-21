import type { CoordinateSize } from "../core/chart-coordinates.js";
import type { ChartTheme } from "../types.js";
import { CanvasRenderer } from "./canvas-renderer.js";
import type { ChartRenderer, RendererCapabilities, RendererFrame, RendererMountOptions, RendererOverlayFrame } from "./contract.js";
import { WebGl2Renderer, type WebGlRendererDiagnostics } from "./webgl/webgl2-renderer.js";

export type RendererMode = "canvas2d" | "webgl2" | "auto";

export interface HybridRendererDiagnostics {
  readonly requestedMode: Exclude<RendererMode, "canvas2d">;
  readonly actualBackend: "webgl2-hybrid" | "canvas2d-fallback";
  readonly webgl2Available: boolean;
  readonly supportedSeries: readonly string[];
  readonly hybridLayers: readonly string[];
  readonly fallbackReason: string | null;
  readonly contextStatus: string;
  readonly sceneRevision: number;
  readonly webgl: WebGlRendererDiagnostics | null;
}

const GPU_SERIES = ["candlestick", "ohlc", "hollow-candlestick", "heikin-ashi", "line", "area", "baseline", "volume", "histogram"] as const;

/** Stable DOM event host with Canvas2D labels/annotations and a WebGL2 series layer. */
export class HybridRenderer implements ChartRenderer {
  private wrapper: HTMLElement | null = null;
  private mountOptions: RendererMountOptions | null = null;
  private size: CoordinateSize | null = null;
  private backdrop: CanvasRenderer | null = null;
  private foreground: CanvasRenderer | null = null;
  private fallback: CanvasRenderer | null = null;
  private webgl: WebGl2Renderer | null = null;
  private latestFrame: RendererFrame | null = null;
  private fallbackReason: string | null = null;
  private lossTimer: ReturnType<typeof setTimeout> | null = null;
  private disposed = false;
  private contextStatus = "unavailable";
  private sceneRevision = 0;
  private readonly onDisposed: (() => void) | undefined;

  public constructor(private readonly mode: Exclude<RendererMode, "canvas2d">, onDisposed?: () => void) {
    this.onDisposed = onDisposed;
  }

  public get capabilities(): RendererCapabilities {
    if (this.fallback !== null) return this.fallback.capabilities;
    return {
      backend: "webgl2-hybrid",
      seriesTypes: GPU_SERIES,
      panes: true,
      drawings: true,
      pluginOverlays: true,
      crosshair: true,
      tooltips: true,
      devicePixelRatio: true,
      partialCrosshair: true,
    };
  }

  public mount(host: HTMLElement, options: RendererMountOptions): HTMLElement {
    if (this.disposed) throw new Error("Cannot mount a disposed hybrid renderer");
    if (this.wrapper !== null) throw new Error("Hybrid renderer is already mounted");
    const wrapper = document.createElement("div");
    wrapper.setAttribute("role", options.role);
    wrapper.setAttribute("aria-label", options.accessibilityLabel);
    wrapper.tabIndex = 0;
    wrapper.style.position = "relative";
    wrapper.style.display = "block";
    wrapper.style.width = "100%";
    wrapper.style.height = "100%";
    wrapper.style.overflow = "hidden";
    wrapper.style.touchAction = "none";
    wrapper.style.outline = "none";
    host.appendChild(wrapper);
    this.wrapper = wrapper;
    this.mountOptions = options;
    this.size = options.size;
    try {
      this.backdrop = new CanvasRenderer("backdrop");
      this.backdrop.mount(wrapper, options);
      this.webgl = new WebGl2Renderer({
        onContextLost: () => this.contextLost(),
        onContextRestored: () => this.contextRestored(),
        onFailure: (reason) => this.activateFallback(reason),
      });
      this.webgl.mount(wrapper, options);
      this.foreground = new CanvasRenderer("foreground");
      this.foreground.mount(wrapper, options);
      this.contextStatus = "ready";
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.activateFallback(reason);
    }
    return wrapper;
  }

  public resize(size: CoordinateSize): void {
    this.size = size;
    this.backdrop?.resize(size);
    this.webgl?.resize(size);
    this.foreground?.resize(size);
    this.fallback?.resize(size);
  }

  public setTheme(theme: ChartTheme): void {
    if (this.mountOptions !== null) this.mountOptions = { ...this.mountOptions, theme };
    this.backdrop?.setTheme(theme);
    this.webgl?.setTheme(theme);
    this.foreground?.setTheme(theme);
    this.fallback?.setTheme(theme);
  }

  public setAccessibilityLabel(label: string): void {
    this.wrapper?.setAttribute("aria-label", label);
    this.webgl?.setAccessibilityLabel(label);
  }

  public setCursor(cursor: string): void {
    if (this.wrapper !== null) this.wrapper.style.cursor = cursor;
  }

  public render(frame: RendererFrame): void {
    if (this.disposed) return;
    this.latestFrame = frame;
    this.sceneRevision = frame.revision;
    if (this.fallback !== null) {
      this.fallback.render(frame);
      return;
    }
    if (frame.invalidations.length > 0 && frame.invalidations.every((item) => item === "drawing" || item === "overlay")) {
      this.foreground?.render(frame);
      return;
    }
    this.backdrop?.render(frame);
    this.webgl?.render(frame);
    if (this.fallback !== null) return;
    this.foreground?.render(frame);
  }

  public renderOverlay(frame: RendererOverlayFrame): void {
    if (this.disposed) return;
    if (this.latestFrame !== null && frame.revision >= this.latestFrame.revision) {
      this.latestFrame = { ...this.latestFrame, revision: frame.revision, crosshair: frame.crosshair };
    }
    this.fallback?.renderOverlay(frame);
    if (this.fallback === null) this.foreground?.renderOverlay(frame);
  }

  public requestContextLoss(): boolean { return this.webgl?.requestContextLoss() ?? false; }
  public requestContextRestore(): boolean { return this.webgl?.requestContextRestore() ?? false; }

  public getDiagnostics(): HybridRendererDiagnostics {
    const webgl = this.webgl?.getDiagnostics() ?? null;
    return {
      requestedMode: this.mode,
      actualBackend: this.fallback === null ? "webgl2-hybrid" : "canvas2d-fallback",
      webgl2Available: webgl !== null && webgl.contextStatus !== "unavailable" && webgl.contextStatus !== "disposed",
      supportedSeries: GPU_SERIES,
      hybridLayers: this.fallback === null ? ["canvas2d-backdrop", "webgl2-series", "canvas2d-annotations-overlays-crosshair"] : ["canvas2d-full-scene"],
      fallbackReason: this.fallbackReason,
      contextStatus: this.contextStatus,
      sceneRevision: this.sceneRevision,
      webgl,
    };
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.lossTimer !== null) clearTimeout(this.lossTimer);
    this.lossTimer = null;
    this.fallback?.dispose();
    this.foreground?.dispose();
    this.webgl?.dispose();
    this.backdrop?.dispose();
    this.fallback = null;
    this.foreground = null;
    this.webgl = null;
    this.backdrop = null;
    this.latestFrame = null;
    this.wrapper?.remove();
    this.wrapper = null;
    this.onDisposed?.();
  }

  private contextLost(): void {
    if (this.disposed || this.fallback !== null) return;
    this.contextStatus = "lost";
    if (this.lossTimer !== null) clearTimeout(this.lossTimer);
    this.lossTimer = setTimeout(() => {
      this.lossTimer = null;
      if (this.contextStatus === "lost") this.activateFallback("WebGL2 context restoration timed out");
    }, 5_000);
  }

  private contextRestored(): void {
    if (this.disposed || this.fallback !== null) return;
    if (this.lossTimer !== null) clearTimeout(this.lossTimer);
    this.lossTimer = null;
    this.contextStatus = "ready";
    if (this.latestFrame !== null) {
      // A drawing/overlay-only frame received during loss intentionally skipped
      // the GPU layer. Rebuild all layers once after resources return.
      this.render({ ...this.latestFrame, invalidations: ["scene"] });
    }
  }

  private activateFallback(reason: string): void {
    if (this.disposed || this.fallback !== null || this.wrapper === null || this.mountOptions === null) return;
    this.fallbackReason = reason;
    this.contextStatus = "fallback";
    if (this.lossTimer !== null) clearTimeout(this.lossTimer);
    this.lossTimer = null;
    this.foreground?.dispose();
    this.webgl?.dispose();
    this.backdrop?.dispose();
    this.foreground = null;
    this.webgl = null;
    this.backdrop = null;
    const fallback = new CanvasRenderer();
    fallback.mount(this.wrapper, this.mountOptions);
    fallback.setTheme(this.latestFrame?.scene.theme ?? this.mountOptions.theme);
    if (this.size !== null) fallback.resize(this.size);
    this.fallback = fallback;
    if (this.latestFrame !== null) fallback.render(this.latestFrame);
  }
}
