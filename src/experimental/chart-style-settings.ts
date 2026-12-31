import type { SeriesStyle } from "../types.js";
import type { FinancialTransformationSettings } from "./financial-transformations.js";
import { validateChartStyleSettings, type ChartStyleId } from "./chart-style-registry.js";

/** Validates registry settings and converts construction controls to engine settings. */
export function financialSettingsForChartStyle(style: ChartStyleId, input: Readonly<Record<string, unknown>> = {}): FinancialTransformationSettings | undefined {
  const settings = validateChartStyleSettings(style, input);
  if (style === "renko") return { kind: "renko", brickSize: settings.sizeMode === "atr" ? "atr" : settings.brickSize as number, atrPeriod: settings.atrPeriod as number, reversalBricks: settings.reversalBricks as 1 | 2, showDeveloping: settings.showDeveloping as boolean };
  if (style === "kagi") return { kind: "kagi", reversal: settings.reversal as number, reversalMode: settings.reversalMode as "absolute" | "percent" };
  if (style === "line-break") return { kind: "line-break", lineCount: settings.lineCount as number, showDeveloping: settings.showDeveloping as boolean };
  if (style === "point-and-figure") return { kind: "point-and-figure", boxSize: settings.boxSize as number, reversalBoxes: settings.reversalBoxes as number };
  if (style === "range-bars") return { kind: "range-bars", range: settings.range as number, showDeveloping: settings.showDeveloping as boolean };
  return undefined;
}

/** Extracts the common visual options consumed by the chart series controller. */
export function seriesStyleFromChartStyleSettings(settings: Readonly<Record<string, unknown>>): SeriesStyle {
  const keys = ["upColor", "downColor", "color", "fillColor", "fillOpacity", "lineWidth", "baseline", "aboveColor", "belowColor"] as const;
  return Object.fromEntries(keys.flatMap((key) => settings[key] === undefined ? [] : [[key, settings[key]]])) as SeriesStyle;
}
