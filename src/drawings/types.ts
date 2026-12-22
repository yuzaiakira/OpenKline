export type DrawingToolType =
  | "arrow"
  | "dot"
  | "horizontal-line"
  | "horizontal-ray"
  | "vertical-line"
  | "cross-line"
  | "info-line"
  | "trend-angle"
  | "trend-line"
  | "ray"
  | "extended-line"
  | "parallel-channel"
  | "disjoint-channel"
  | "regression-channel"
  | "regression-trend"
  | "flat-top-channel"
  | "flat-bottom-channel"
  | "pitchfork"
  | "inside-pitchfork"
  | "schiff-pitchfork"
  | "modified-schiff-pitchfork"
  | "rectangle"
  | "rotated-rectangle"
  | "ellipse"
  | "circle"
  | "triangle"
  | "polyline"
  | "path"
  | "brush"
  | "highlighter"
  | "freehand"
  | "arc"
  | "curve"
  | "double-curve"
  | "fibonacci-retracement"
  | "fibonacci-extension"
  | "fibonacci-trend-extension"
  | "fibonacci-trend-time"
  | "fibonacci-channel"
  | "fibonacci-time-zones"
  | "fibonacci-time-zone"
  | "fibonacci-circles"
  | "fibonacci-arcs"
  | "fibonacci-fan"
  | "fibonacci-wedge"
  | "fibonacci-speed-resistance-fan"
  | "fibonacci-speed-resistance-arcs"
  | "fibonacci-spiral"
  | "pitchfan"
  | "gann-fan"
  | "gann-box"
  | "gann-square"
  | "gann-square-fixed"
  | "abcd"
  | "xabcd"
  | "cypher"
  | "three-drives"
  | "head-and-shoulders"
  | "triangle-pattern"
  | "elliott-wave-impulse"
  | "elliott-wave-correction"
  | "cyclic-lines"
  | "time-cycles"
  | "sine-line"
  | "price-range"
  | "date-range"
  | "date-price-range"
  | "ruler"
  | "measure"
  | "zoom-in"
  | "long-position"
  | "short-position"
  | "risk-reward"
  | "forecast-projection"
  | "position-forecast"
  | "bars-pattern"
  | "ghost-feed"
  | "sector"
  | "anchored-vwap"
  | "fixed-range-volume-profile"
  | "anchored-volume-profile"
  | "text"
  | "anchored-text"
  | "note"
  | "price-note"
  | "pin"
  | "table"
  | "callout"
  | "comment"
  | "price-label"
  | "signpost"
  | "image"
  | "icon"
  | "sticker"
  | "arrow-marker"
  | "flag-marker"
  | "arrow-marks"
  | "vertical-annotation-label"
  | "horizontal-annotation-label";

export interface DrawingPoint {
  readonly time: number;
  readonly price: number;
}

export type DrawingCategory =
  | "cursor"
  | "trend"
  | "channel"
  | "pitchfork"
  | "fibonacci"
  | "gann"
  | "pattern"
  | "cyclic"
  | "forecast"
  | "volume"
  | "measurement"
  | "shape"
  | "annotation";

export type DrawingLineStyle = "solid" | "dashed" | "dotted" | "dash-dot";
export type DrawingLabelPosition = "left" | "center" | "right" | "above" | "below";

export interface DrawingLevelStyle {
  readonly value: number;
  readonly name?: string;
  readonly enabled?: boolean;
  readonly color?: string;
  readonly opacity?: number;
  readonly lineWidth?: number;
  readonly lineStyle?: DrawingLineStyle;
  readonly showLabel?: boolean;
}

export interface DrawingTextStyle {
  readonly fontFamily?: string;
  readonly fontSize?: number;
  readonly fontWeight?: number | "normal" | "bold";
  readonly bold?: boolean;
  readonly italic?: boolean;
  readonly underline?: boolean;
  readonly horizontalAlign?: "left" | "center" | "right";
  readonly verticalAlign?: "top" | "middle" | "bottom";
  readonly wrap?: boolean;
  readonly backgroundColor?: string;
  readonly backgroundOpacity?: number;
  readonly borderColor?: string;
  readonly borderWidth?: number;
  readonly padding?: number;
}

export interface DrawingStyle {
  readonly color?: string;
  readonly fillColor?: string;
  readonly textColor?: string;
  readonly lineWidth?: number;
  readonly opacity?: number;
  readonly fillOpacity?: number;
  readonly lineStyle?: DrawingLineStyle;
  readonly borderColor?: string;
  readonly borderWidth?: number;
  readonly borderStyle?: DrawingLineStyle;
  readonly backgroundVisible?: boolean;
  readonly extendLeft?: boolean;
  readonly extendRight?: boolean;
  readonly showPrice?: boolean;
  readonly showTime?: boolean;
  readonly showStatistics?: boolean;
  readonly labelPosition?: DrawingLabelPosition;
  readonly precision?: number;
  readonly textStyle?: DrawingTextStyle;
  readonly visible?: boolean;
  readonly locked?: boolean;
  readonly levels?: readonly number[];
  readonly levelStyles?: readonly DrawingLevelStyle[];
  readonly showLabels?: boolean;
}

export type DrawingInputValue = string | number | boolean | null | readonly DrawingInputValue[] | { readonly [key: string]: DrawingInputValue };

export interface DrawingVisibility {
  readonly preset?: "all" | "seconds" | "minutes" | "hours" | "days" | "weeks" | "months";
  readonly minIntervalMs?: number;
  readonly maxIntervalMs?: number;
}

export type DrawingAlertCondition = "crossing" | "touching" | "entering" | "leaving";
export type DrawingAlertDirection = "up" | "down" | "both";
export type DrawingAlertFrequency = "once" | "bar-close" | "every-time";

export interface DrawingAlert {
  readonly enabled: boolean;
  readonly condition: DrawingAlertCondition;
  readonly direction?: DrawingAlertDirection;
  readonly frequency?: DrawingAlertFrequency;
  readonly message?: string;
}

export interface DrawingAnchorHandle {
  readonly id: string;
  readonly pointIndex: number;
  readonly label?: string;
  readonly kind?: "point" | "radius" | "angle" | "horizontal" | "vertical";
}

export interface DrawingPropertyDefinition {
  readonly id: string;
  readonly label: string;
  readonly type: "number" | "boolean" | "string" | "color" | "select" | "levels" | "level-styles" | "coordinates";
  readonly tab: "inputs" | "style" | "text" | "coordinates" | "visibility" | "alert";
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
  readonly options?: readonly { readonly value: string; readonly label: string }[];
}

export interface DrawingCapabilities {
  readonly supportsFill?: boolean;
  readonly supportsText?: boolean;
  readonly supportsLevels?: boolean;
  readonly supportsCoordinates?: boolean;
  readonly supportsVisibility?: boolean;
  readonly supportsAlert?: boolean;
  readonly supportsTemplate?: boolean;
  readonly supportsClone?: boolean;
  readonly supportsFreehand?: boolean;
}

export interface DrawingToolSettings {
  readonly defaultStyle?: DrawingStyle;
  readonly properties?: readonly DrawingPropertyDefinition[];
  readonly defaults?: Readonly<Record<string, DrawingInputValue>>;
}

export interface DrawingOptions {
  readonly id?: string;
  readonly name?: string;
  readonly points: readonly DrawingPoint[];
  readonly style?: DrawingStyle;
  readonly inputs?: Readonly<Record<string, DrawingInputValue>>;
  readonly text?: string;
  readonly zIndex?: number;
  readonly visibility?: DrawingVisibility;
  readonly alert?: DrawingAlert;
  readonly groupId?: string;
  readonly templateId?: string;
}

export interface DrawingStartOptions {
  readonly style?: DrawingStyle;
  readonly text?: string;
  readonly name?: string;
  readonly inputs?: Readonly<Record<string, DrawingInputValue>>;
  readonly zIndex?: number;
  readonly snap?: DrawingSnapMode;
  readonly keepActive?: boolean;
  readonly templateId?: string;
  readonly alert?: DrawingAlert;
}

/** Drawing magnet modes. `visible-ohlc` is the legacy name
 * for the strong OHLC mode and remains supported for backwards compatibility. */
export type DrawingSnapMode = "none" | "weak" | "strong" | "visible-ohlc" | "indicator";
export type DrawingCursorMode = "cursor" | "crosshair" | "demonstration" | "magic" | "eraser";

export interface DrawingPreviewPatch {
  readonly name?: string;
  readonly points?: readonly DrawingPoint[];
  readonly style?: DrawingStyle;
  readonly inputs?: Readonly<Record<string, DrawingInputValue>>;
  readonly text?: string;
  readonly visibility?: DrawingVisibility;
  readonly alert?: DrawingAlert | null;
  readonly templateId?: string | null;
}

export interface DrawingSnapshot {
  readonly id: string;
  readonly type: DrawingToolType | string;
  readonly name?: string;
  readonly points: readonly DrawingPoint[];
  readonly style: DrawingStyle;
  readonly inputs?: Readonly<Record<string, DrawingInputValue>>;
  readonly text?: string;
  readonly zIndex: number;
  readonly visibility?: DrawingVisibility;
  readonly alert?: DrawingAlert;
  readonly groupId?: string;
  readonly templateId?: string;
}

export interface DrawingCoordinateConverter {
  xForTime(time: number): number;
  yForPrice(price: number): number;
  timeForX(x: number): number;
  priceForY(y: number): number;
}

export interface DrawingBounds {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

export type DrawingGeometry =
  | { readonly kind: "line"; readonly from: { x: number; y: number }; readonly to: { x: number; y: number }; readonly label?: string; readonly style?: Pick<DrawingLevelStyle, "name" | "enabled" | "color" | "opacity" | "lineWidth" | "lineStyle" | "showLabel"> }
  | { readonly kind: "rectangle"; readonly left: number; readonly top: number; readonly width: number; readonly height: number }
  | { readonly kind: "polyline"; readonly points: readonly { x: number; y: number }[]; readonly closed?: boolean }
  | { readonly kind: "polygon"; readonly points: readonly { x: number; y: number }[]; readonly fill?: boolean }
  | { readonly kind: "ellipse"; readonly cx: number; readonly cy: number; readonly rx: number; readonly ry: number }
  | { readonly kind: "arc"; readonly cx: number; readonly cy: number; readonly radius: number; readonly startAngle: number; readonly endAngle: number }
  | { readonly kind: "sector"; readonly cx: number; readonly cy: number; readonly radius: number; readonly startAngle: number; readonly endAngle: number }
  | { readonly kind: "quadratic"; readonly from: { x: number; y: number }; readonly control: { x: number; y: number }; readonly to: { x: number; y: number } }
  | { readonly kind: "cubic"; readonly from: { x: number; y: number }; readonly control1: { x: number; y: number }; readonly control2: { x: number; y: number }; readonly to: { x: number; y: number } }
  | { readonly kind: "histogram"; readonly x: number; readonly y: number; readonly width: number; readonly height: number; readonly label?: string }
  | { readonly kind: "table"; readonly x: number; readonly y: number; readonly width: number; readonly height: number; readonly rows: readonly (readonly string[])[] }
  | { readonly kind: "image"; readonly x: number; readonly y: number; readonly width: number; readonly height: number; readonly source: string }
  | { readonly kind: "text"; readonly x: number; readonly y: number; readonly text: string };

export interface DrawingRenderItem {
  readonly snapshot: DrawingSnapshot;
  readonly geometries: readonly DrawingGeometry[];
}

export interface DrawingToolDefinition {
  readonly type: string;
  /** Stable identity used to deduplicate compatibility aliases in catalogs. */
  readonly canonicalType?: string;
  /** The canonical tool type when this entry is a compatibility alias. */
  readonly aliasOf?: string;
  readonly name?: string;
  readonly category?: DrawingCategory;
  readonly icon?: string;
  readonly minPoints: number;
  readonly maxPoints: number;
  readonly anchorCreation?: "click" | "drag" | "click-drag" | "freehand" | "text" | "table";
  readonly anchorHandles?: readonly DrawingAnchorHandle[];
  readonly capabilities?: DrawingCapabilities;
  readonly settings?: DrawingToolSettings;
  readonly keyboardShortcut?: string;
  validate(snapshot: DrawingSnapshot): void;
  getGeometry(snapshot: DrawingSnapshot, converter: DrawingCoordinateConverter, bounds: DrawingBounds): readonly DrawingGeometry[];
  hitTest(snapshot: DrawingSnapshot, x: number, y: number, converter: DrawingCoordinateConverter, bounds: DrawingBounds, tolerance: number): number;
}

export interface DrawingHit {
  readonly id: string;
  readonly pointIndex: number | null;
}

export interface DrawingApi {
  readonly id: string;
  readonly type: string;
  getSnapshot(): DrawingSnapshot;
  setName(name: string): void;
  setPoints(points: readonly DrawingPoint[]): void;
  setInputs(inputs: Readonly<Record<string, DrawingInputValue>>): void;
  setVisibility(visibility: DrawingVisibility): void;
  setAlert(alert: DrawingAlert | null): void;
  setStyle(style: DrawingStyle): void;
  setVisible(visible: boolean): void;
  setLocked(locked: boolean): void;
  setText(text: string): void;
  setZIndex(zIndex: number): void;
  remove(): void;
}

export interface DrawingDocument {
  readonly version: 1;
  readonly drawings: readonly DrawingSnapshot[];
}

export interface DrawingGroup {
  readonly id: string;
  readonly name: string;
  readonly parentId: string | null;
  readonly visible: boolean;
  readonly locked: boolean;
  readonly zIndex: number;
}

export interface DrawingTemplate {
  readonly id: string;
  readonly name: string;
  readonly toolType: string;
  readonly style: DrawingStyle;
  readonly inputs?: Readonly<Record<string, DrawingInputValue>>;
  readonly createdAt: number;
  readonly updatedAt: number;
  readonly builtIn?: boolean;
}

export interface DrawingWorkspaceState {
  readonly version: 1;
  readonly groups: readonly DrawingGroup[];
  readonly templates: readonly DrawingTemplate[];
  readonly defaults: Readonly<Record<string, string>>;
  readonly favorites: readonly string[];
  readonly recentTools: readonly string[];
  readonly keepDrawing: boolean;
  readonly snapMode: DrawingSnapMode;
}

export class DrawingValidationError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "DrawingValidationError";
  }
}

export class DrawingLifecycleError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "DrawingLifecycleError";
  }
}
