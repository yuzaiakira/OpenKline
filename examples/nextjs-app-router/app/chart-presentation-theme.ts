import { getDesignTokens } from "../../../dist/src/design-system/tokens.js";

export type ChartPresentationMode = "dark" | "light";

export interface ChartPresentationColors {
  readonly background: string;
  readonly text: string;
  readonly grid: string;
  readonly upColor: string;
  readonly downColor: string;
  readonly crosshair: string;
}

export function chartPresentationTheme(
  mode: ChartPresentationMode,
  overrides: Partial<Pick<ChartPresentationColors, "upColor" | "downColor">> = {},
): ChartPresentationColors {
  const { chart } = getDesignTokens(mode);
  return {
    background: chart.background,
    text: chart.text,
    grid: chart.grid,
    upColor: overrides.upColor ?? chart.up,
    downColor: overrides.downColor ?? chart.down,
    crosshair: chart.crosshair,
  };
}

export function chartSeriesPalette(mode: ChartPresentationMode) {
  const { chart } = getDesignTokens(mode);
  return {
    up: chart.up,
    down: chart.down,
    accent: chart.band,
    volumeUp: `${chart.volumeUp}99`,
    volumeDown: `${chart.volumeDown}99`,
  };
}
