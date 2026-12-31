import type { SeriesStyle } from "openkline";
import { financialSettingsForChartStyle, seriesStyleFromChartStyleSettings, validateChartStyleSettings, type ChartStyleId, type ChartStyleSettingValue } from "openkline/experimental/chart-styles";

export type ChartStyleSettings = Partial<Record<ChartStyleId, Readonly<Record<string, ChartStyleSettingValue>>>>;

export function settingsForStyle(style: ChartStyleId, current: ChartStyleSettings): Readonly<Record<string, ChartStyleSettingValue>> {
  return validateChartStyleSettings(style, current[style] ?? {});
}

export function seriesStyleFor(settings: Readonly<Record<string, ChartStyleSettingValue>>): SeriesStyle {
  return seriesStyleFromChartStyleSettings(settings);
}

export function financialSettingsFor(style: ChartStyleId, settings: Readonly<Record<string, ChartStyleSettingValue>>) {
  return financialSettingsForChartStyle(style, settings);
}
