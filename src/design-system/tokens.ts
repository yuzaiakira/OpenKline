import type { ChartTheme, ChartThemeName } from "../types.js";

export type DesignThemeName = ChartThemeName;

export interface DesignTokens {
  readonly color: {
    readonly canvas: string;
    readonly surface: string;
    readonly surfaceRaised: string;
    readonly surfaceSunken: string;
    readonly surfaceHover: string;
    readonly surfaceSelected: string;
    readonly text: string;
    readonly textMuted: string;
    readonly textSubtle: string;
    readonly textOnAccent: string;
    readonly border: string;
    readonly borderStrong: string;
    readonly accent: string;
    readonly accentStrong: string;
    readonly accentSoft: string;
    readonly focus: string;
    readonly positive: string;
    readonly negative: string;
    readonly caution: string;
    readonly scrim: string;
  };
  readonly chart: {
    readonly background: string;
    readonly text: string;
    readonly grid: string;
    readonly border: string;
    readonly up: string;
    readonly down: string;
    readonly crosshair: string;
    readonly volumeUp: string;
    readonly volumeDown: string;
    readonly band: string;
    readonly bandOpacity: number;
  };
  readonly radius: {
    readonly sm: string;
    readonly md: string;
    readonly lg: string;
    readonly pill: string;
  };
  readonly borderWidth: {
    readonly hairline: string;
    readonly standard: string;
    readonly emphasis: string;
  };
  readonly shadow: {
    readonly panel: string;
    readonly popover: string;
    readonly dialog: string;
    readonly focus: string;
  };
  readonly zIndex: {
    readonly base: number;
    readonly chartOverlay: number;
    readonly panel: number;
    readonly toolbar: number;
    readonly popover: number;
    readonly dialog: number;
    readonly notification: number;
  };
  readonly component: {
    readonly toolbarHeight: string;
    readonly toolbarHeightCompact: string;
    readonly bottomBarHeight: string;
    readonly toolRailWidth: string;
    readonly panelRailWidth: string;
    readonly sidebarWidth: string;
    readonly iconButtonSize: string;
    readonly controlHeight: string;
    readonly menuRowHeight: string;
  };
  readonly space: {
    readonly 1: string;
    readonly 2: string;
    readonly 3: string;
    readonly 4: string;
    readonly 6: string;
    readonly 8: string;
  };
  readonly type: {
    readonly sans: string;
    readonly mono: string;
    readonly sizeXs: string;
    readonly sizeSm: string;
    readonly sizeMd: string;
    readonly sizeLg: string;
    readonly sizeXl: string;
  };
  readonly motion: {
    readonly fast: string;
    readonly standard: string;
  };
}

const LIGHT_TOKENS: DesignTokens = Object.freeze({
  color: Object.freeze({
    canvas: "#ffffff",
    surface: "#f0f3fa",
    surfaceRaised: "#f8f9fd",
    surfaceSunken: "#f0f3fa",
    surfaceHover: "#e8ebf3",
    surfaceSelected: "#dce5ff",
    text: "#131722",
    textMuted: "#666a73",
    textSubtle: "#686c76",
    textOnAccent: "#ffffff",
    border: "#e0e3eb",
    borderStrong: "#858892",
    accent: "#2962ff",
    accentStrong: "#1748c7",
    accentSoft: "#e6edff",
    focus: "#1748c7",
    positive: "#089981",
    negative: "#f23645",
    caution: "#a15c00",
    scrim: "rgb(19 23 34 / 48%)",
  }),
  chart: Object.freeze({
    background: "#ffffff",
    text: "#686c76",
    grid: "#e0e3eb",
    border: "#e0e3eb",
    up: "#089981",
    down: "#f23645",
    crosshair: "#787b86",
    volumeUp: "#089981",
    volumeDown: "#f23645",
    band: "#2962ff",
    bandOpacity: 0.12,
  }),
  radius: Object.freeze({ sm: "4px", md: "8px", lg: "12px", pill: "999px" }),
  borderWidth: Object.freeze({ hairline: "1px", standard: "1px", emphasis: "2px" }),
  shadow: Object.freeze({
    panel: "0 6px 20px rgb(19 23 34 / 10%)",
    popover: "0 12px 30px rgb(19 23 34 / 18%)",
    dialog: "0 24px 64px rgb(19 23 34 / 24%)",
    focus: "0 0 0 3px rgb(41 98 255 / 28%)",
  }),
  zIndex: Object.freeze({ base: 0, chartOverlay: 10, panel: 20, toolbar: 30, popover: 40, dialog: 60, notification: 70 }),
  component: Object.freeze({
    toolbarHeight: "56px",
    toolbarHeightCompact: "44px",
    bottomBarHeight: "40px",
    toolRailWidth: "52px",
    panelRailWidth: "44px",
    sidebarWidth: "320px",
    iconButtonSize: "34px",
    controlHeight: "34px",
    menuRowHeight: "36px",
  }),
  space: Object.freeze({ 1: "4px", 2: "8px", 3: "12px", 4: "16px", 6: "24px", 8: "32px" }),
  type: Object.freeze({
    sans: "Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif",
    mono: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
    sizeXs: "10px",
    sizeSm: "12px",
    sizeMd: "14px",
    sizeLg: "18px",
    sizeXl: "24px",
  }),
  motion: Object.freeze({ fast: "120ms ease", standard: "180ms ease" }),
});

const DARK_TOKENS: DesignTokens = Object.freeze({
  color: Object.freeze({
    canvas: "#131722",
    surface: "#1e222d",
    surfaceRaised: "#2a2e39",
    surfaceSunken: "#131722",
    surfaceHover: "#363a45",
    surfaceSelected: "#202f55",
    text: "#d1d4dc",
    textMuted: "#aeb2bc",
    textSubtle: "#9da2ac",
    textOnAccent: "#ffffff",
    border: "#363a45",
    borderStrong: "#787b86",
    accent: "#2962ff",
    accentStrong: "#5c85ff",
    accentSoft: "#1c2b50",
    focus: "#5c85ff",
    positive: "#089981",
    negative: "#f23645",
    caution: "#f0b429",
    scrim: "rgb(0 0 0 / 64%)",
  }),
  chart: Object.freeze({
    background: "#131722",
    text: "#9da2ac",
    grid: "#363a45",
    border: "#363a45",
    up: "#089981",
    down: "#f23645",
    crosshair: "#aeb2bc",
    volumeUp: "#089981",
    volumeDown: "#f23645",
    band: "#2962ff",
    bandOpacity: 0.14,
  }),
  radius: Object.freeze({ sm: "4px", md: "8px", lg: "12px", pill: "999px" }),
  borderWidth: Object.freeze({ hairline: "1px", standard: "1px", emphasis: "2px" }),
  shadow: Object.freeze({
    panel: "0 6px 20px rgb(0 0 0 / 18%)",
    popover: "0 12px 30px rgb(0 0 0 / 30%)",
    dialog: "0 24px 64px rgb(0 0 0 / 42%)",
    focus: "0 0 0 3px rgb(92 133 255 / 36%)",
  }),
  zIndex: Object.freeze({ base: 0, chartOverlay: 10, panel: 20, toolbar: 30, popover: 40, dialog: 60, notification: 70 }),
  component: Object.freeze({
    toolbarHeight: "56px",
    toolbarHeightCompact: "44px",
    bottomBarHeight: "40px",
    toolRailWidth: "52px",
    panelRailWidth: "44px",
    sidebarWidth: "320px",
    iconButtonSize: "34px",
    controlHeight: "34px",
    menuRowHeight: "36px",
  }),
  space: Object.freeze({ 1: "4px", 2: "8px", 3: "12px", 4: "16px", 6: "24px", 8: "32px" }),
  type: LIGHT_TOKENS.type,
  motion: LIGHT_TOKENS.motion,
});

export function getDesignTokens(theme: DesignThemeName): DesignTokens {
  return theme === "dark" ? DARK_TOKENS : LIGHT_TOKENS;
}

export function chartThemeForMode(theme: DesignThemeName): ChartTheme {
  const { chart } = getDesignTokens(theme);
  return {
    background: chart.background,
    text: chart.text,
    grid: chart.grid,
    border: chart.border,
    upCandle: chart.up,
    downCandle: chart.down,
    crosshair: chart.crosshair,
    volumeUp: chart.volumeUp,
    volumeDown: chart.volumeDown,
    bandFill: chart.band,
    bandFillOpacity: chart.bandOpacity,
  };
}

export function designTokensToCss(theme: DesignThemeName): string {
  const tokens = getDesignTokens(theme);
  const values: string[] = [];
  for (const [group, entries] of Object.entries(tokens)) {
    for (const [key, value] of Object.entries(entries)) {
      values.push(`  --ok-${kebabCase(group)}-${kebabCase(key)}: ${String(value)};`);
    }
  }
  return values.join("\n");
}

export const designSystemTokenCss = `:root, [data-theme="light"] {\n${designTokensToCss("light")}\n}\n[data-theme="dark"] {\n${designTokensToCss("dark")}\n}`;

export function installDesignTheme(element: HTMLElement, theme: DesignThemeName): void {
  element.dataset.theme = theme;
  const tokens = designTokensToCss(theme);
  for (const declaration of tokens.split("\n")) {
    const match = /^\s*(--[\w-]+):\s*(.+);$/.exec(declaration);
    if (match?.[1] && match[2]) element.style.setProperty(match[1], match[2]);
  }
}

function kebabCase(value: string): string {
  return value.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}
