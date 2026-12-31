import type { CoordinateSize, PaneBounds } from "../../core/chart-coordinates.js";
import type { PriceScale, TimeScale } from "../../core/scales.js";
import { getSeriesSnapshotSource, type SeriesSnapshot } from "../../core/series-store.js";
import type { ChartTheme } from "../../types.js";
import type { ChartRenderer, RendererCapabilities, RendererFrame, RendererMountOptions, RendererOverlayFrame } from "../contract.js";
import { appendPaneSeriesGeometry, WebGlGeometryWriter } from "./webgl2-series-geometry.js";
import { webGlContextPool } from "./webgl-context-pool.js";

const VERTEX_SHADER = `#version 300 es
in vec2 a_position;
in vec4 a_color;
uniform vec2 u_resolution;
out vec4 v_color;
void main() {
  vec2 clip = (a_position / u_resolution) * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  v_color = a_color;
}`;

const FRAGMENT_SHADER = `#version 300 es
precision mediump float;
in vec4 v_color;
out vec4 outColor;
void main() { outColor = v_color; }`;

export type WebGlContextStatus = "unavailable" | "ready" | "lost" | "disposed";

export interface WebGlRendererDiagnostics {
  readonly backend: "webgl2";
  readonly contextStatus: WebGlContextStatus;
  readonly sceneRevision: number;
  readonly renderCount: number;
  readonly drawCalls: number;
  readonly bufferAllocations: number;
  readonly uploadedBytes: number;
  readonly resourceSetCount: number;
  readonly resourceReleaseCount: number;
  readonly geometryBuildCount: number;
  readonly geometryCacheHits: number;
  readonly activeContexts: number;
  readonly contextLimit: number;
}

interface PaneGeometryCache {
  readonly key: string;
  readonly writer: WebGlGeometryWriter;
  readonly vertices: Float32Array;
}

export interface WebGl2RendererCallbacks {
  readonly onContextLost?: () => void;
  readonly onContextRestored?: () => void;
  readonly onFailure?: (reason: string) => void;
}

/** Batched WebGL2 series layer. It consumes only already-projected logical pixels. */
export class WebGl2Renderer implements ChartRenderer {
  public readonly capabilities: RendererCapabilities = {
    backend: "webgl2-series",
    seriesTypes: [
      "candlestick", "hollow-candlestick", "ohlc", "heikin-ashi", "line", "area", "baseline", "volume", "histogram",
      "step-line", "line-markers", "high-low", "high-low-close", "price-columns", "equivolume",
      "renko", "kagi", "line-break", "point-and-figure", "range-bars",
    ],
    panes: true,
    drawings: false,
    pluginOverlays: false,
    crosshair: false,
    tooltips: false,
    devicePixelRatio: true,
    partialCrosshair: true,
  };

  private canvas: HTMLCanvasElement | null = null;
  private gl: WebGL2RenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private buffer: WebGLBuffer | null = null;
  private vertexArray: WebGLVertexArrayObject | null = null;
  private resolutionLocation: WebGLUniformLocation | null = null;
  private contextLossExtension: { loseContext(): void; restoreContext(): void } | null = null;
  private capacityBytes = 0;
  private theme: ChartTheme | null = null;
  private latestFrame: RendererFrame | null = null;
  private status: WebGlContextStatus = "unavailable";
  private ownsContextSlot = false;
  private disposed = false;
  private renderCount = 0;
  private drawCalls = 0;
  private bufferAllocations = 0;
  private uploadedBytes = 0;
  private resourceSetCount = 0;
  private resourceReleaseCount = 0;
  private geometryBuildCount = 0;
  private geometryCacheHits = 0;
  private sceneRevision = 0;
  private uploadedVertexCount = 0;
  private readonly paneGeometryCache = new Map<string, PaneGeometryCache>();
  private readonly sourceIdentityIds = new WeakMap<object, number>();
  private nextSourceIdentityId = 1;
  private readonly lostHandler = (event: Event): void => {
    event.preventDefault();
    if (this.disposed) return;
    this.status = "lost";
    this.callbacks.onContextLost?.();
  };
  private readonly restoredHandler = (): void => {
    if (this.disposed) return;
    try {
      this.initializeResources();
      this.status = "ready";
      if (this.callbacks.onContextRestored !== undefined) this.callbacks.onContextRestored();
      else if (this.latestFrame !== null) this.render(this.latestFrame);
    } catch (error) {
      this.callbacks.onFailure?.(`WebGL2 resource restoration failed: ${errorMessage(error)}`);
    }
  };

  public constructor(private readonly callbacks: WebGl2RendererCallbacks = {}) {}

  public mount(host: HTMLElement, options: RendererMountOptions): HTMLElement {
    if (this.disposed) throw new Error("Cannot mount a disposed WebGL2 renderer");
    if (this.canvas !== null) throw new Error("WebGL2 renderer is already mounted");
    if (typeof document === "undefined") throw new Error("WebGL2 requires a browser document");
    if (!webGlContextPool.acquire()) throw new Error(`WebGL2 context limit reached (${webGlContextPool.limit})`);
    this.ownsContextSlot = true;
    const canvas = document.createElement("canvas");
    canvas.dataset.openklineRenderer = "webgl2-series";
    canvas.style.display = "block";
    canvas.style.position = "absolute";
    canvas.style.inset = "0";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.pointerEvents = "none";
    canvas.setAttribute("aria-hidden", "true");
    canvas.tabIndex = -1;
    canvas.addEventListener("webglcontextlost", this.lostHandler);
    canvas.addEventListener("webglcontextrestored", this.restoredHandler);
    host.appendChild(canvas);
    this.canvas = canvas;
    this.theme = options.theme;
    try {
      const context = canvas.getContext("webgl2", {
        alpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        premultipliedAlpha: true,
        preserveDrawingBuffer: false,
        powerPreference: "high-performance",
      });
      if (context === null) throw new Error("Browser returned no WebGL2 context");
      this.gl = context;
      this.contextLossExtension = context.getExtension("WEBGL_lose_context");
      this.initializeResources();
      this.status = "ready";
      this.resize(options.size);
      return canvas;
    } catch (error) {
      this.releaseCanvasAndSlot();
      throw new Error(`WebGL2 initialization failed: ${errorMessage(error)}`);
    }
  }

  public resize(size: CoordinateSize): void {
    const canvas = this.canvas;
    const gl = this.gl;
    if (canvas === null || gl === null || this.disposed) return;
    const pixelWidth = Math.max(1, Math.floor(size.width * size.devicePixelRatio));
    const pixelHeight = Math.max(1, Math.floor(size.height * size.devicePixelRatio));
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  public setTheme(theme: ChartTheme): void { this.theme = theme; }
  public setAccessibilityLabel(label: string): void { this.canvas?.setAttribute("aria-label", label); }

  public setCursor(_cursor: string): void { /* The stable wrapper owns pointer and cursor state. */ }

  /** @internal Draws geometry projected by an experimental financial domain through the shared GPU resources. */
  public renderProjectedGeometry(
    vertices: Float32Array | null,
    size: CoordinateSize,
    revision: number,
    clip: PaneBounds,
  ): boolean {
    this.sceneRevision = revision;
    const gl = this.gl;
    const canvas = this.canvas;
    if (this.disposed || this.status !== "ready" || gl === null || canvas === null) return false;
    try {
      this.resize(size);
      gl.bindVertexArray(this.vertexArray);
      gl.useProgram(this.program);
      gl.uniform2f(this.resolutionLocation, size.width, size.height);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.disable(gl.SCISSOR_TEST);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      const ratioX = canvas.width / Math.max(1, size.width);
      const ratioY = canvas.height / Math.max(1, size.height);
      const x = Math.max(0, Math.floor(clip.left * ratioX));
      const y = Math.max(0, Math.floor(canvas.height - clip.bottom * ratioY));
      const right = Math.min(canvas.width, Math.ceil(clip.right * ratioX));
      const top = Math.min(canvas.height, Math.ceil(canvas.height - clip.top * ratioY));
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(x, y, Math.max(0, right - x), Math.max(0, top - y));
      if (vertices !== null) {
        this.upload(vertices);
        this.uploadedVertexCount = vertices.length / 6;
      }
      this.drawCalls = 0;
      this.renderCount += 1;
      if (this.uploadedVertexCount > 0) {
        gl.drawArrays(gl.TRIANGLES, 0, this.uploadedVertexCount);
        this.drawCalls = 1;
      }
      gl.disable(gl.SCISSOR_TEST);
      gl.bindVertexArray(null);
      return true;
    } catch (error) {
      this.callbacks.onFailure?.(`WebGL2 projected geometry rendering failed: ${errorMessage(error)}`);
      return false;
    }
  }

  public render(frame: RendererFrame): void {
    this.latestFrame = frame;
    this.sceneRevision = frame.revision;
    const gl = this.gl;
    const canvas = this.canvas;
    if (this.disposed || this.status !== "ready" || gl === null || canvas === null) return;
    try {
      const scene = frame.scene;
      const { width, height } = scene.coordinates.size;
      this.resize(scene.coordinates.size);
      gl.bindVertexArray(this.vertexArray);
      gl.useProgram(this.program);
      gl.uniform2f(this.resolutionLocation, width, height);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.disable(gl.SCISSOR_TEST);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.SCISSOR_TEST);
      this.drawCalls = 0;
      this.renderCount += 1;
      const timeScale = scene.coordinates.timeScale;
      if (timeScale === null || width <= 0 || height <= 0) return;
      const activePaneIds = new Set(scene.clipPanes.map((pane) => pane.id));
      for (const paneId of this.paneGeometryCache.keys()) {
        if (!activePaneIds.has(paneId)) this.paneGeometryCache.delete(paneId);
      }
      const ratioX = canvas.width / Math.max(1, width);
      const ratioY = canvas.height / Math.max(1, height);
      for (const pane of scene.clipPanes) {
        const paneData = scene.data.panes.find((candidate) => candidate.id === pane.id);
        const scale = scene.coordinates.priceScale(pane.id);
        if (paneData === undefined || scale === undefined) continue;
        const vertices = this.getPaneGeometry(paneData.series, timeScale, scale, pane, this.theme ?? scene.theme, scene.seriesBreaks);
        if (vertices.length === 0) continue;
        const x = Math.max(0, Math.floor(pane.left * ratioX));
        const y = Math.max(0, Math.floor(canvas.height - pane.bottom * ratioY));
        const right = Math.min(canvas.width, Math.ceil(pane.right * ratioX));
        const top = Math.min(canvas.height, Math.ceil(canvas.height - pane.top * ratioY));
        gl.scissor(x, y, Math.max(0, right - x), Math.max(0, top - y));
        this.upload(vertices);
        gl.drawArrays(gl.TRIANGLES, 0, vertices.length / 6);
        this.drawCalls += 1;
      }
      gl.disable(gl.SCISSOR_TEST);
      gl.bindVertexArray(null);
    } catch (error) {
      this.callbacks.onFailure?.(`WebGL2 series rendering failed: ${errorMessage(error)}`);
    }
  }

  public renderOverlay(_frame: RendererOverlayFrame): void { /* Crosshair and tooltip are Canvas2D-composited. */ }

  public requestContextRestore(): boolean {
    const canvas = this.canvas;
    const gl = this.gl;
    if (canvas === null || gl === null || this.status !== "lost") return false;
    const extension = this.contextLossExtension;
    if (extension === null) return false;
    extension.restoreContext();
    return true;
  }

  public requestContextLoss(): boolean {
    const gl = this.gl;
    if (gl === null || this.status !== "ready") return false;
    const extension = this.contextLossExtension;
    if (extension === null) return false;
    extension.loseContext();
    return true;
  }

  public getDiagnostics(): WebGlRendererDiagnostics {
    return {
      backend: "webgl2",
      contextStatus: this.status,
      sceneRevision: this.sceneRevision,
      renderCount: this.renderCount,
      drawCalls: this.drawCalls,
      bufferAllocations: this.bufferAllocations,
      uploadedBytes: this.uploadedBytes,
      resourceSetCount: this.resourceSetCount,
      resourceReleaseCount: this.resourceReleaseCount,
      geometryBuildCount: this.geometryBuildCount,
      geometryCacheHits: this.geometryCacheHits,
      activeContexts: webGlContextPool.active,
      contextLimit: webGlContextPool.limit,
    };
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.releaseCanvasAndSlot();
    this.latestFrame = null;
    this.status = "disposed";
  }

  private initializeResources(): void {
    const gl = this.gl;
    if (gl === null) throw new Error("WebGL2 context is missing");
    const vertexShader = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    let fragmentShader: WebGLShader | null = null;
    let program: WebGLProgram | null = null;
    let buffer: WebGLBuffer | null = null;
    let vertexArray: WebGLVertexArrayObject | null = null;
    try {
      fragmentShader = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
      program = gl.createProgram();
      if (program === null) throw new Error("Unable to allocate WebGL2 shader program");
      gl.attachShader(program, vertexShader);
      gl.attachShader(program, fragmentShader);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`WebGL2 shader link failed: ${gl.getProgramInfoLog(program) ?? "no driver diagnostic"}`);
      const positionLocation = gl.getAttribLocation(program, "a_position");
      const colorLocation = gl.getAttribLocation(program, "a_color");
      const resolutionLocation = gl.getUniformLocation(program, "u_resolution");
      if (positionLocation < 0 || colorLocation < 0 || resolutionLocation === null) throw new Error("WebGL2 shader interface is incomplete");
      buffer = gl.createBuffer();
      vertexArray = gl.createVertexArray();
      if (buffer === null || vertexArray === null) throw new Error("Unable to allocate WebGL2 vertex resources");
      gl.bindVertexArray(vertexArray);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(positionLocation);
      gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 24, 0);
      gl.enableVertexAttribArray(colorLocation);
      gl.vertexAttribPointer(colorLocation, 4, gl.FLOAT, false, 24, 8);
      gl.bindVertexArray(null);
      this.program = program;
      this.buffer = buffer;
      this.vertexArray = vertexArray;
      this.resolutionLocation = resolutionLocation;
      this.capacityBytes = 0;
      this.uploadedVertexCount = 0;
      this.resourceSetCount += 1;
    } catch (error) {
      if (vertexArray !== null) gl.deleteVertexArray(vertexArray);
      if (buffer !== null) gl.deleteBuffer(buffer);
      if (program !== null) gl.deleteProgram(program);
      throw error;
    } finally {
      gl.deleteShader(vertexShader);
      if (fragmentShader !== null) gl.deleteShader(fragmentShader);
    }
  }

  private upload(vertices: Float32Array): void {
    const gl = this.gl;
    const buffer = this.buffer;
    if (gl === null || buffer === null) throw new Error("WebGL2 vertex buffer is unavailable");
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    const bytes = vertices.byteLength;
    if (bytes > this.capacityBytes) {
      this.capacityBytes = nextPowerOfTwo(bytes);
      gl.bufferData(gl.ARRAY_BUFFER, this.capacityBytes, gl.DYNAMIC_DRAW);
      this.bufferAllocations += 1;
    }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertices);
    this.uploadedBytes += bytes;
  }

  private getPaneGeometry(
    series: readonly SeriesSnapshot[],
    timeScale: TimeScale,
    scale: PriceScale,
    pane: PaneBounds,
    theme: ChartTheme,
    seriesBreaks: ReadonlyMap<string, readonly number[]>,
  ): Float32Array {
    const timeKey = [timeScale.timeForX(pane.left), timeScale.timeForX(pane.right)].join(":");
    const rawRange = scale.getRawRange();
    const transformedRange = scale.getScaleRange();
    const scaleKey = JSON.stringify([rawRange.min, rawRange.max, transformedRange.min, transformedRange.max, scale.state]);
    const seriesKey = series.map((item) => {
      const source = getSeriesSnapshotSource(item);
      const identity = source?.identity ?? item.data;
      let identityId = this.sourceIdentityIds.get(identity);
      if (identityId === undefined) {
        identityId = this.nextSourceIdentityId++;
        this.sourceIdentityIds.set(identity, identityId);
      }
      return [item.id, item.type, identityId, source?.revision ?? 0, source?.startIndex ?? 0, item.data.length, JSON.stringify(item.style), JSON.stringify(item.band), item.scaleReferencePrice ?? "", JSON.stringify(seriesBreaks.get(item.id) ?? [])].join(":");
    }).join("|");
    const key = [pane.left, pane.right, pane.top, pane.bottom, timeKey, scaleKey, JSON.stringify(theme), seriesKey].join(";");
    const cached = this.paneGeometryCache.get(pane.id);
    if (cached?.key === key) {
      this.geometryCacheHits += 1;
      return cached.vertices;
    }
    const writer = cached?.writer ?? new WebGlGeometryWriter();
    writer.reset();
    appendPaneSeriesGeometry(writer, series, timeScale, scale, pane, theme, seriesBreaks);
    const vertices = writer.view;
    this.paneGeometryCache.set(pane.id, { key, writer, vertices });
    this.geometryBuildCount += 1;
    return vertices;
  }

  private releaseCanvasAndSlot(): void {
    const canvas = this.canvas;
    const gl = this.gl;
    if (canvas !== null) {
      canvas.removeEventListener("webglcontextlost", this.lostHandler);
      canvas.removeEventListener("webglcontextrestored", this.restoredHandler);
    }
    if (gl !== null && this.status !== "lost") {
      if (this.vertexArray !== null) gl.deleteVertexArray(this.vertexArray);
      if (this.buffer !== null) gl.deleteBuffer(this.buffer);
      if (this.program !== null) gl.deleteProgram(this.program);
      if (this.vertexArray !== null || this.buffer !== null || this.program !== null) this.resourceReleaseCount += 1;
    }
    this.vertexArray = null;
    this.buffer = null;
    this.program = null;
    this.uploadedVertexCount = 0;
    this.resolutionLocation = null;
    this.contextLossExtension = null;
    this.gl = null;
    if (canvas !== null) {
      canvas.width = 0;
      canvas.height = 0;
      canvas.remove();
      this.canvas = null;
    }
    if (this.ownsContextSlot) {
      this.ownsContextSlot = false;
      webGlContextPool.release();
    }
  }
}

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (shader === null) throw new Error("Unable to allocate WebGL2 shader");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const diagnostic = gl.getShaderInfoLog(shader) ?? "no driver diagnostic";
    gl.deleteShader(shader);
    throw new Error(`WebGL2 shader compilation failed: ${diagnostic}`);
  }
  return shader;
}

function nextPowerOfTwo(value: number): number {
  let capacity = 1;
  while (capacity < value) capacity *= 2;
  return capacity;
}

function errorMessage(error: unknown): string { return error instanceof Error ? error.message : String(error); }
