export type ChartStyleId =
  | "candlestick" | "hollow-candlestick" | "ohlc" | "heikin-ashi"
  | "line" | "area" | "baseline" | "volume" | "histogram"
  | "step-line" | "line-markers" | "high-low" | "high-low-close" | "price-columns" | "equivolume"
  | "renko" | "kagi" | "line-break" | "point-and-figure" | "range-bars";

export type ChartStyleCategory = "candles" | "lines" | "range" | "volume";
export type ChartFinancialDomain = "time-aligned" | "synthetic-index" | "variable-width";
export type ChartStyleRole = "primary" | "auxiliary";
export type ChartStyleSettingValue = string | number | boolean;

export type ChartStyleSetting =
  | { readonly key: string; readonly label: string; readonly description: string; readonly type: "number"; readonly defaultValue: number; readonly min: number; readonly max: number; readonly step: number }
  | { readonly key: string; readonly label: string; readonly description: string; readonly type: "boolean"; readonly defaultValue: boolean }
  | { readonly key: string; readonly label: string; readonly description: string; readonly type: "select"; readonly defaultValue: string; readonly options: readonly { readonly value: string; readonly label: string }[] }
  | { readonly key: string; readonly label: string; readonly description: string; readonly type: "color"; readonly defaultValue: string };

export interface ChartStyleDefinition {
  readonly id: ChartStyleId;
  readonly name: string;
  readonly category: ChartStyleCategory;
  readonly description: string;
  readonly icon: string;
  readonly role: ChartStyleRole;
  readonly domain: ChartFinancialDomain;
  readonly dataRequirements: readonly ("time" | "open" | "high" | "low" | "close" | "volume")[];
  readonly settings: readonly ChartStyleSetting[];
  readonly drawingCompatibility: "source-time" | "source-range" | "limited";
  readonly indicatorCompatibility: "source-time" | "source-mapped";
  readonly replayCompatibility: boolean;
  readonly persistenceSupport: "workspace-v1" | "application-extension" | "not-integrated";
  readonly canvas2d: boolean;
  readonly nativeWebgl2: boolean;
  readonly fallback: boolean;
  readonly experimental: boolean;
}

const color = (key: string, label: string, defaultValue: string, description = `${label} color.`): ChartStyleSetting => ({ key, label, description, type: "color", defaultValue });
const number = (key: string, label: string, defaultValue: number, min: number, max: number, step: number, description: string): ChartStyleSetting => ({ key, label, description, type: "number", defaultValue, min, max, step });
const boolean = (key: string, label: string, defaultValue: boolean, description: string): ChartStyleSetting => ({ key, label, description, type: "boolean", defaultValue });
const select = (key: string, label: string, defaultValue: string, values: readonly string[], description: string): ChartStyleSetting => ({ key, label, description, type: "select", defaultValue, options: values.map((value) => ({ value, label: value })) });

const commonColors = [color("upColor", "Rising", "#29b68d"), color("downColor", "Falling", "#e15a68")];
const commonLine = [color("color", "Line", "#4d9cfa"), number("lineWidth", "Line width", 2, 1, 6, 0.5, "Stroke width in CSS pixels.")];
const rangeSettings = [...commonColors, number("lineWidth", "Line width", 1.5, 1, 6, 0.5, "Financial geometry stroke width.")];

const PATHS: Readonly<Record<ChartStyleId, string>> = {
  candlestick: "M5 3v18m14-18v18M3 8h4v8H3zm14 2h4v6h-4z",
  "hollow-candlestick": "M6 3v18m12-18v18M4 8h4v8H4zm10-2h4v8h-4z",
  ohlc: "M7 3v18m10-18v18M3 7h4m10 10h4M3 14h4m10-6h4",
  "heikin-ashi": "M4 5v14m16-14v14M2 9h4v6H2zm12-3h4v8h-4z",
  line: "M3 17 8 12l4 3 8-9M17 6h3v3",
  area: "M3 18 8 13l4 3 9-10v12H3z",
  baseline: "M3 12h18M4 9l4-3 4 5 4-2 4 3",
  volume: "M4 20V12h3v8zm6 0V6h3v14zm6 0V9h3v11z",
  histogram: "M3 20V8h4v12zm7 0V4h4v16zm7 0v-9h4v9z",
  "step-line": "M3 18h5v-6h5V7h8",
  "line-markers": "M3 18 8 13l5 2 7-9M3 18a1 1 0 1 0 0 .1m5-5a1 1 0 1 0 0 .1m5 2a1 1 0 1 0 0 .1m7-9a1 1 0 1 0 0 .1",
  "high-low": "M7 3v18m10-18v18M4 3h6m4 18h6",
  "high-low-close": "M6 3v18m12-18v18M3 3h6m3 18h6m-9-6h6",
  "price-columns": "M4 18V8h4v10zm6-4V5h4v9zm6 4V9h4v9z",
  equivolume: "M3 18V8h4v10zm6-4V5h6v9zm8 4V9h4v9z",
  renko: "M3 15h6v6H3zm6-6h6v6H9zm6-6h6v6h-6z",
  kagi: "M4 20h5v-6h5V8h6V4m-6 4h3",
  "line-break": "M3 17h5v4H3zm6-6h5v10H9zm6-6h6v16h-6z",
  "point-and-figure": "M6 5l4 4m0-4L6 9m8 6 4 4m0-4-4 4M7 16h.1M16 8h.1",
  "range-bars": "M7 3v18m10-18v18M3 7h4m10 10h4m-18-3h4",
};

function definition(input: Omit<ChartStyleDefinition, "icon">): ChartStyleDefinition {
  const settings = input.settings.map((setting) => Object.freeze(setting.type === "select" ? { ...setting, options: Object.freeze(setting.options.map((option) => Object.freeze({ ...option }))) } : { ...setting }));
  return Object.freeze({ ...input, icon: PATHS[input.id], dataRequirements: Object.freeze([...input.dataRequirements]), settings: Object.freeze(settings) });
}

const defaultCandle = [
  definition({ id: "candlestick", name: "Candlestick", category: "candles", description: "OHLC bodies with high and low wicks.", role: "primary", domain: "time-aligned", dataRequirements: ["time", "open", "high", "low", "close"], settings: [...commonColors, boolean("wicks", "Wicks", true, "Show high and low wicks."), boolean("borders", "Borders", true, "Draw candle body borders.")], drawingCompatibility: "source-time", indicatorCompatibility: "source-time", replayCompatibility: true, persistenceSupport: "workspace-v1", canvas2d: true, nativeWebgl2: true, fallback: true, experimental: false }),
  definition({ id: "hollow-candlestick", name: "Hollow Candlestick", category: "candles", description: "Outlined rising bodies and filled falling bodies.", role: "primary", domain: "time-aligned", dataRequirements: ["time", "open", "high", "low", "close"], settings: [...commonColors, boolean("wicks", "Wicks", true, "Show high and low wicks.")], drawingCompatibility: "source-time", indicatorCompatibility: "source-time", replayCompatibility: true, persistenceSupport: "workspace-v1", canvas2d: true, nativeWebgl2: true, fallback: true, experimental: false }),
  definition({ id: "ohlc", name: "OHLC Bars", category: "candles", description: "High and low stem with open-left and close-right ticks.", role: "primary", domain: "time-aligned", dataRequirements: ["time", "open", "high", "low", "close"], settings: [...commonColors, number("lineWidth", "Line width", 1.5, 1, 6, 0.5, "OHLC stroke width.")], drawingCompatibility: "source-time", indicatorCompatibility: "source-time", replayCompatibility: true, persistenceSupport: "workspace-v1", canvas2d: true, nativeWebgl2: true, fallback: true, experimental: false }),
  definition({ id: "heikin-ashi", name: "Heikin-Ashi", category: "candles", description: "A recursive display projection; source OHLC remains unchanged.", role: "primary", domain: "time-aligned", dataRequirements: ["time", "open", "high", "low", "close"], settings: commonColors, drawingCompatibility: "source-time", indicatorCompatibility: "source-time", replayCompatibility: true, persistenceSupport: "workspace-v1", canvas2d: true, nativeWebgl2: true, fallback: true, experimental: false }),
  definition({ id: "line", name: "Line", category: "lines", description: "Close-price line with direct timestamp alignment.", role: "primary", domain: "time-aligned", dataRequirements: ["time", "close"], settings: commonLine, drawingCompatibility: "source-time", indicatorCompatibility: "source-time", replayCompatibility: true, persistenceSupport: "workspace-v1", canvas2d: true, nativeWebgl2: true, fallback: true, experimental: false }),
  definition({ id: "area", name: "Area", category: "lines", description: "Close-price line with a pane fill.", role: "primary", domain: "time-aligned", dataRequirements: ["time", "close"], settings: [...commonLine, number("fillOpacity", "Fill opacity", 0.2, 0, 1, 0.05, "Area fill opacity."), color("fillColor", "Fill", "#4d9cfa")], drawingCompatibility: "source-time", indicatorCompatibility: "source-time", replayCompatibility: true, persistenceSupport: "workspace-v1", canvas2d: true, nativeWebgl2: true, fallback: true, experimental: false }),
  definition({ id: "baseline", name: "Baseline", category: "lines", description: "Close-price line split around its configured reference.", role: "primary", domain: "time-aligned", dataRequirements: ["time", "close"], settings: [number("baseline", "Reference price", 0, -1e12, 1e12, 0.01, "Price that separates rising and falling fills."), color("aboveColor", "Above", "#29b68d"), color("belowColor", "Below", "#e15a68")], drawingCompatibility: "source-time", indicatorCompatibility: "source-time", replayCompatibility: true, persistenceSupport: "workspace-v1", canvas2d: true, nativeWebgl2: true, fallback: true, experimental: false }),
  definition({ id: "volume", name: "Volume", category: "volume", description: "Source volume in its dedicated pane.", role: "auxiliary", domain: "time-aligned", dataRequirements: ["time", "volume"], settings: commonColors, drawingCompatibility: "limited", indicatorCompatibility: "source-time", replayCompatibility: true, persistenceSupport: "workspace-v1", canvas2d: true, nativeWebgl2: true, fallback: true, experimental: false }),
  definition({ id: "histogram", name: "Histogram", category: "volume", description: "Time-aligned volume values as columns.", role: "auxiliary", domain: "time-aligned", dataRequirements: ["time", "volume"], settings: [color("color", "Column", "#4d9cfa"), number("barWidth", "Column width", 0.7, 0.1, 1, 0.05, "Column width as a fraction of spacing.")], drawingCompatibility: "limited", indicatorCompatibility: "source-time", replayCompatibility: true, persistenceSupport: "workspace-v1", canvas2d: true, nativeWebgl2: true, fallback: true, experimental: false }),
];

export const CHART_STYLE_REGISTRY: readonly ChartStyleDefinition[] = Object.freeze([
  ...defaultCandle,
  definition({ id: "step-line", name: "Step Line", category: "lines", description: "Holds the previous close horizontally and changes at each source timestamp.", role: "primary", domain: "time-aligned", dataRequirements: ["time", "close"], settings: commonLine, drawingCompatibility: "source-time", indicatorCompatibility: "source-time", replayCompatibility: true, persistenceSupport: "application-extension", canvas2d: true, nativeWebgl2: true, fallback: true, experimental: true }),
  definition({ id: "line-markers", name: "Line with Markers", category: "lines", description: "Close-price line with selectable point markers.", role: "primary", domain: "time-aligned", dataRequirements: ["time", "close"], settings: commonLine, drawingCompatibility: "source-time", indicatorCompatibility: "source-time", replayCompatibility: true, persistenceSupport: "application-extension", canvas2d: true, nativeWebgl2: true, fallback: true, experimental: true }),
  definition({ id: "high-low", name: "High-Low", category: "range", description: "One high-to-low stem per source candle.", role: "primary", domain: "time-aligned", dataRequirements: ["time", "high", "low"], settings: rangeSettings, drawingCompatibility: "source-time", indicatorCompatibility: "source-time", replayCompatibility: true, persistenceSupport: "application-extension", canvas2d: true, nativeWebgl2: true, fallback: true, experimental: true }),
  definition({ id: "high-low-close", name: "High-Low-Close", category: "range", description: "High-to-low stem with a right-side close tick.", role: "primary", domain: "time-aligned", dataRequirements: ["time", "high", "low", "close"], settings: rangeSettings, drawingCompatibility: "source-time", indicatorCompatibility: "source-time", replayCompatibility: true, persistenceSupport: "application-extension", canvas2d: true, nativeWebgl2: true, fallback: true, experimental: true }),
  definition({ id: "price-columns", name: "Price Columns", category: "range", description: "Filled high-to-low columns colored by close versus open.", role: "primary", domain: "time-aligned", dataRequirements: ["time", "open", "high", "low", "close"], settings: commonColors, drawingCompatibility: "source-time", indicatorCompatibility: "source-time", replayCompatibility: true, persistenceSupport: "application-extension", canvas2d: true, nativeWebgl2: true, fallback: true, experimental: true }),
  definition({ id: "equivolume", name: "Equivolume", category: "range", description: "High-to-low columns with cumulative horizontal allocation based on source volume.", role: "primary", domain: "variable-width", dataRequirements: ["time", "open", "high", "low", "close", "volume"], settings: [...commonColors, number("minimumWidth", "Minimum relative width", 0.45, 0.1, 1.8, 0.05, "Relative width for zero or missing volume."), number("volumeScale", "Volume width", 1, 0.1, 8, 0.1, "Multiplier for the relative volume-dependent width range.")], drawingCompatibility: "source-range", indicatorCompatibility: "source-mapped", replayCompatibility: false, persistenceSupport: "application-extension", canvas2d: true, nativeWebgl2: false, fallback: true, experimental: true }),
  definition({ id: "renko", name: "Renko", category: "range", description: "Synthetic fixed or ATR-sized bricks mapped to their source candles.", role: "primary", domain: "synthetic-index", dataRequirements: ["time", "close"], settings: [number("brickSize", "Brick size", 1, 1e-8, 1e12, 0.01, "Price distance represented by one brick."), number("atrPeriod", "ATR period", 14, 1, 500, 1, "Completed-source-candle ATR sampling period."), select("sizeMode", "Brick sizing", "atr", ["fixed", "atr"], "Select fixed or completed-candle ATR sizing."), number("reversalBricks", "Reversal", 2, 1, 2, 1, "Bricks required for a direction reversal."), boolean("showDeveloping", "Developing brick", true, "Show the current unconfirmed brick.")], drawingCompatibility: "source-range", indicatorCompatibility: "source-mapped", replayCompatibility: true, persistenceSupport: "application-extension", canvas2d: true, nativeWebgl2: false, fallback: true, experimental: true }),
  definition({ id: "kagi", name: "Kagi", category: "range", description: "Synthetic directional segments with shoulder and waist transitions.", role: "primary", domain: "synthetic-index", dataRequirements: ["time", "close"], settings: [number("reversal", "Reversal", 1.5, 1e-8, 1e12, 0.01, "Absolute price or percentage reversal threshold."), select("reversalMode", "Reversal mode", "absolute", ["absolute", "percent"], "Interpret the reversal value as price or percent.")], drawingCompatibility: "source-range", indicatorCompatibility: "source-mapped", replayCompatibility: true, persistenceSupport: "application-extension", canvas2d: true, nativeWebgl2: false, fallback: true, experimental: true }),
  definition({ id: "line-break", name: "Line Break", category: "range", description: "Close-based blocks confirmed by the configured number of prior lines.", role: "primary", domain: "synthetic-index", dataRequirements: ["time", "close"], settings: [number("lineCount", "Line count", 3, 1, 100, 1, "Prior completed lines used to confirm reversals."), boolean("showDeveloping", "Developing line", true, "Show the active unconfirmed close movement.")], drawingCompatibility: "source-range", indicatorCompatibility: "source-mapped", replayCompatibility: true, persistenceSupport: "application-extension", canvas2d: true, nativeWebgl2: false, fallback: true, experimental: true }),
  definition({ id: "point-and-figure", name: "Point and Figure", category: "range", description: "Floor-aligned X and O columns with explicit reversal rules.", role: "primary", domain: "synthetic-index", dataRequirements: ["time", "high", "low", "close"], settings: [number("boxSize", "Box size", 0.5, 1e-8, 1e12, 0.01, "Price step for each X or O box."), number("reversalBoxes", "Reversal boxes", 3, 1, 100, 1, "Boxes required to reverse direction.")], drawingCompatibility: "source-range", indicatorCompatibility: "source-mapped", replayCompatibility: true, persistenceSupport: "application-extension", canvas2d: true, nativeWebgl2: false, fallback: true, experimental: true }),
  definition({ id: "range-bars", name: "Range Bars", category: "range", description: "OHLC-path range construction with explicit developing output; not tick-exact.", role: "primary", domain: "synthetic-index", dataRequirements: ["time", "open", "high", "low", "close"], settings: [number("range", "Range", 1.25, 1e-8, 1e12, 0.01, "Target high-to-low price range."), boolean("showDeveloping", "Developing bar", true, "Show the active unconfirmed range bar.")], drawingCompatibility: "source-range", indicatorCompatibility: "source-mapped", replayCompatibility: true, persistenceSupport: "application-extension", canvas2d: true, nativeWebgl2: false, fallback: true, experimental: true }),
]);

const definitionsById = new Map(CHART_STYLE_REGISTRY.map((item) => [item.id, item]));

export function getChartStyleDefinition(id: string): ChartStyleDefinition | null {
  return definitionsById.get(id as ChartStyleId) ?? null;
}

export function validateChartStyleSettings(id: ChartStyleId, input: Readonly<Record<string, unknown>> = {}): Readonly<Record<string, ChartStyleSettingValue>> {
  const definition = definitionsById.get(id);
  if (definition === undefined) throw new RangeError(`Unknown chart style: ${String(id)}`);
  const settings = new Map(definition.settings.map((item) => [item.key, item]));
  for (const key of Object.keys(input)) if (!settings.has(key)) throw new TypeError(`Unknown ${id} chart setting: ${key}`);
  const result: Record<string, ChartStyleSettingValue> = {};
  for (const item of definition.settings) {
    const value = input[item.key] ?? item.defaultValue;
    if (item.type === "number") {
      if (typeof value !== "number" || !Number.isFinite(value) || value < item.min || value > item.max) throw new RangeError(`${item.key} must be a finite number between ${item.min} and ${item.max}`);
      result[item.key] = value;
    } else if (item.type === "boolean") {
      if (typeof value !== "boolean") throw new TypeError(`${item.key} must be Boolean`);
      result[item.key] = value;
    } else if (item.type === "select") {
      if (typeof value !== "string" || !item.options.some((option) => option.value === value)) throw new RangeError(`${item.key} is not a supported option`);
      result[item.key] = value;
    } else {
      if (typeof value !== "string" || !/^#[\da-f]{6}(?:[\da-f]{2})?$/i.test(value)) throw new TypeError(`${item.key} must be a six- or eight-digit hexadecimal color`);
      result[item.key] = value;
    }
  }
  return Object.freeze(result);
}
