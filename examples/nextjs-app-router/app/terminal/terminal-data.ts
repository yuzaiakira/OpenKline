import type { Candle, VolumePoint } from "openkline";
import type { ChartStyleId } from "openkline/experimental/chart-styles";
import { chartSeriesPalette } from "../chart-presentation-theme";

export { financialSettingsFor, seriesStyleFor, settingsForStyle } from "../chart-style-settings";

export type Timeframe = "5m" | "15m" | "1h" | "4h" | "1D";
export type ChartType = "candles" | "hollow" | "heikin" | ChartStyleId;

export function registryChartStyle(type: ChartType): ChartStyleId {
  if (type === "candles") return "candlestick";
  if (type === "hollow") return "hollow-candlestick";
  if (type === "heikin") return "heikin-ashi";
  return type;
}

export function terminalChartType(style: ChartStyleId): ChartType {
  if (style === "candlestick") return "candles";
  if (style === "hollow-candlestick") return "hollow";
  if (style === "heikin-ashi") return "heikin";
  return style;
}

export const DEFAULT_SYMBOL = "BTC-USD";
export const DEFAULT_TIMEFRAME: Timeframe = "1h";

export const SYMBOLS = [
  { symbol: "BTC-USD", name: "Bitcoin", exchange: "Demo Crypto", category: "Crypto", base: 64_200 },
  { symbol: "ETH-USD", name: "Ether", exchange: "Demo Crypto", category: "Crypto", base: 3_420 },
  { symbol: "SOL-USD", name: "Solana", exchange: "Demo Crypto", category: "Crypto", base: 148 },
  { symbol: "AAPL", name: "Apple Inc.", exchange: "NASDAQ", category: "Equity", base: 192 },
  { symbol: "NVDA", name: "NVIDIA Corp.", exchange: "NASDAQ", category: "Equity", base: 136 },
  { symbol: "EURUSD", name: "Euro / U.S. Dollar", exchange: "Demo FX", category: "FX", base: 1.084 },
] as const;

export const TIMEFRAMES: ReadonlyArray<readonly [Timeframe, string]> = [
  ["5m", "5 minutes"],
  ["15m", "15 minutes"],
  ["1h", "1 hour"],
  ["4h", "4 hours"],
  ["1D", "1 day"],
];

export function timeframeMilliseconds(timeframe: Timeframe): number {
  return { "5m": 5 * 60_000, "15m": 15 * 60_000, "1h": 60 * 60_000, "4h": 4 * 60 * 60_000, "1D": 24 * 60 * 60_000 }[timeframe];
}

export function symbolInfo(symbol: string) {
  return SYMBOLS.find((item) => item.symbol === symbol) ?? SYMBOLS[0]!;
}

export function buildCandles(symbol: string, timeframe: Timeframe): Candle[] {
  const info = symbolInfo(symbol);
  const interval = timeframeMilliseconds(timeframe);
  const seed = [...symbol].reduce((total, character) => total + character.charCodeAt(0), 0);
  const start = Date.UTC(2026, 1, 1) - interval * 239;
  const volatility = info.base * (info.category === "FX" ? 0.0016 : info.category === "Equity" ? 0.007 : 0.012);
  return Array.from({ length: 240 }, (_, index) => {
    const cycle = Math.sin((index + seed) / 12) * volatility;
    const secondary = Math.cos((index + seed) / 4.8) * volatility * 0.34;
    const trend = index * info.base * 0.00022;
    const close = info.base + cycle + secondary + trend;
    const open = close - Math.sin((index + seed) / 2.7) * volatility * 0.42;
    const spread = volatility * (0.55 + ((index + seed) % 6) * 0.11);
    return {
      time: start + index * interval,
      open,
      high: Math.max(open, close) + spread,
      low: Math.min(open, close) - spread,
      close,
      volume: Math.round((90 + ((index * 19 + seed) % 160)) * (info.category === "Equity" ? 120 : 16)),
    };
  });
}

export function linePoints(candles: readonly Candle[]) {
  return candles.map((candle) => ({ time: candle.time, value: candle.close }));
}

export function volumePoints(candles: readonly Candle[]): VolumePoint[] {
  const palette = chartSeriesPalette("dark");
  return candles.map((candle) => ({
    time: candle.time,
    value: candle.volume ?? 0,
    color: candle.close >= candle.open ? palette.volumeUp : palette.volumeDown,
  }));
}

export function formatPrice(value: number, symbol: string, locale = "en-US"): string {
  const maximumFractionDigits = symbol === "EURUSD" ? 4 : value < 10 ? 3 : 2;
  return value.toLocaleString(locale, { minimumFractionDigits: maximumFractionDigits, maximumFractionDigits });
}

export function formatFinancialNumber(value: number, locale = "en-US", fractionDigits = 2): string {
  return value.toLocaleString(locale, { minimumFractionDigits: fractionDigits, maximumFractionDigits: fractionDigits });
}

export function quoteFor(symbol: string) {
  const info = symbolInfo(symbol);
  const seed = [...symbol].reduce((total, character) => total + character.charCodeAt(0), 0);
  const last = info.base + Math.sin(seed) * info.base * 0.004;
  const change = Math.cos(seed / 3) * info.base * 0.012;
  return { last, change, percent: (change / (last - change)) * 100 };
}
