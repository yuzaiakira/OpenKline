import type { ChartCoordinateSystem, CoordinateSize } from "../core/chart-coordinates.js";
import type { VisibleChartData, VisiblePaneData } from "../core/chart-model.js";
import type { SeriesSnapshot } from "../core/series-store.js";
import type { DrawingRenderItem } from "../drawings/types.js";
import type { PluginOverlayRenderItem } from "../extensions/types.js";
import type { ChartDirection, ChartTheme, PriceScaleConfiguration } from "../types.js";

/** Why a frame was requested. Backends may use this to avoid unrelated work. */
export type RendererInvalidation =
  | "scene"
  | "data"
  | "viewport"
  | "layout"
  | "theme"
  | "drawing"
  | "overlay"
  | "crosshair";

export interface RenderOptions {
  readonly locale: string;
  readonly timeZone: string;
  readonly pricePrecision: number;
  readonly direction: ChartDirection;
  readonly priceScale: PriceScaleConfiguration;
}

/** Read-only view over ChartModel-owned visible data. Arrays are not cloned. */
export interface RendererDataSnapshot {
  readonly series: readonly SeriesSnapshot[];
  readonly panes: readonly VisiblePaneData[];
  readonly times: readonly number[];
  readonly viewportStartTime: number | null;
  readonly viewportEndTime: number | null;
  readonly candles: VisibleChartData["candles"];
  readonly from: number;
  readonly to: number;
}

/** Backend-neutral paint input. Financial series and indicator points stay model-owned. */
export interface RendererScene {
  readonly revision: number;
  readonly data: RendererDataSnapshot;
  readonly coordinates: ChartCoordinateSystem;
  /** Pane clip rectangles share the coordinate system's layout snapshot. */
  readonly clipPanes: ChartCoordinateSystem["panes"];
  /** @internal Timestamp of the first point after each explicit indicator null run. */
  readonly seriesBreaks: ReadonlyMap<string, readonly number[]>;
  readonly currentPriceMarker: CurrentPriceMarker | null;
  readonly theme: ChartTheme;
  readonly options: RenderOptions;
  readonly drawings: readonly DrawingRenderItem[];
  readonly selectedDrawingId: string | null;
  readonly selectedDrawingIds: readonly string[];
  readonly overlays: readonly PluginOverlayRenderItem[];
  readonly layerOrder: readonly ["background", "pane-grid-and-price-axis", "series", "current-price-marker", "drawings", "plugin-overlays", "time-axis", "crosshair"];
}

export interface CurrentPriceMarker {
  readonly paneId: string;
  readonly time: number;
  readonly open: number;
  readonly close: number;
  readonly scaleReferencePrice?: number;
  readonly upColor?: string;
  readonly downColor?: string;
}

export interface RendererFrame {
  readonly revision: number;
  readonly invalidations: readonly RendererInvalidation[];
  readonly scene: RendererScene;
  readonly crosshair: { readonly x: number; readonly y: number } | null;
}

export interface RendererOverlayFrame {
  readonly revision: number;
  readonly crosshair: { readonly x: number; readonly y: number } | null;
}

export interface RendererCapabilities {
  readonly backend: string;
  readonly seriesTypes: readonly string[];
  readonly panes: boolean;
  readonly drawings: boolean;
  readonly pluginOverlays: boolean;
  readonly crosshair: boolean;
  readonly tooltips: boolean;
  readonly devicePixelRatio: boolean;
  readonly partialCrosshair: boolean;
}

export interface RendererMountOptions {
  readonly size: CoordinateSize;
  readonly theme: ChartTheme;
  readonly role: "img";
  readonly accessibilityLabel: string;
}

/** Internal browser-rendering port. It exposes DOM input, never backend context objects. */
export interface ChartRenderer {
  readonly capabilities: RendererCapabilities;
  mount(host: HTMLElement, options: RendererMountOptions): HTMLElement;
  resize(size: CoordinateSize): void;
  setTheme(theme: ChartTheme): void;
  setAccessibilityLabel(label: string): void;
  setCursor(cursor: string): void;
  render(frame: RendererFrame): void;
  renderOverlay(frame: RendererOverlayFrame): void;
  dispose(): void;
}

export type ChartRendererFactory = () => ChartRenderer;

/** Keep this value stable so all Canvas2D frames retain the same layer order. */
export const CANVAS_LAYER_ORDER = [
  "background",
  "pane-grid-and-price-axis",
  "series",
  "current-price-marker",
  "drawings",
  "plugin-overlays",
  "time-axis",
  "crosshair",
] as const;
