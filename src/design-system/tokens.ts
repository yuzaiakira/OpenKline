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
    canvas: "#f3f6f3",
    surface: "#ffffff",
    surfaceRaised: "#ffffff",
    surfaceSunken: "#e9efeb",
    surfaceHover: "#eaf2ee",
    surfaceSelected: "#d8ebe3",
    text: "#15251f",
    textMuted: "#52655d",
    textSubtle: "#6e8078",
    textOnAccent: "#ffffff",
    border: "#d4dfd9",
    borderStrong: "#a9bbb1",
    accent: "#126b59",
    accentStrong: "#0b5547",
    accentSoft: "#d8ebe3",
    focus: "#087d69",
    positive: "#12845f",
    negative: "#cc514b",
    caution: "#a66406",
    scrim: "rgb(12 27 21 / 48%)",
  }),
  chart: Object.freeze({
    background: "#fbfcfa",
    text: "#617269",
    grid: "#dbe4de",
    border: "#cbd8d0",
    up: "#12845f",
    down: "#cc514b",
    crosshair: "#71847a",
    volumeUp: "#12845f",
    volumeDown: "#cc514b",
    band: "#3985a0",
    bandOpacity: 0.13,
  }),
  radius: Object.freeze({ sm: "6px", md: "10px", lg: "16px", pill: "999px" }),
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
    canvas: "#101915",
    surface: "#17211c",
    surfaceRaised: "#1c2922",
    surfaceSunken: "#0d1410",
    surfaceHover: "#25352c",
    surfaceSelected: "#24473a",
    text: "#e8f1eb",
    textMuted: "#a7b9ae",
    textSubtle: "#80948a",
    textOnAccent: "#09251d",
    border: "#2d3d33",
    borderStrong: "#465c4e",
    accent: "#68c8a9",
    accentStrong: "#8adbbd",
    accentSoft: "#203d31",
    focus: "#83d9bb",
    positive: "#55c89c",
    negative: "#ef7a72",
    caution: "#e2b764",
    scrim: "rgb(0 0 0 / 62%)",
  }),
  chart: Object.freeze({
    background: "#111a15",
    text: "#a6b8ad",
    grid: "#29382f",
    border: "#35473b",
    up: "#55c89c",
    down: "#ef7a72",
    crosshair: "#a8b8ad",
    volumeUp: "#55c89c",
    volumeDown: "#ef7a72",
    band: "#70b3ca",
    bandOpacity: 0.16,
  }),
  radius: Object.freeze({ sm: "6px", md: "10px", lg: "16px", pill: "999px" }),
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
      values.push(`  --ok-${group}-${kebabCase(key)}: ${String(value)};`);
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
