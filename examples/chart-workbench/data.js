import { getExperimentalChartStyleCatalog } from "../../dist/src/experimental/chart-styles.js";

/**
 * Offline, deterministic market fixtures for the independently designed demo.
 * The provider boundary is intentionally tiny so a real REST/WebSocket source
 * can replace it without changing the charting workspace.
 */
export const SYMBOLS = [
  { symbol: "BTCUSDT", name: "Bitcoin / Tether", exchange: "SAMPLE", currency: "USDT", category: "Crypto", precision: 2, base: 4_200 },
  { symbol: "ETHUSDT", name: "Ethereum / Tether", exchange: "SAMPLE", currency: "USDT", category: "Crypto", precision: 2, base: 360 },
  { symbol: "SOLUSDT", name: "Solana / Tether", exchange: "SAMPLE", currency: "USDT", category: "Crypto", precision: 2, base: 48 },
  { symbol: "EURUSD", name: "Euro / U.S. Dollar", exchange: "SAMPLE", currency: "USD", category: "Forex", precision: 5, base: 1.26 },
  { symbol: "AAPL", name: "Sample Equity A", exchange: "SAMPLE", currency: "USD", category: "Stock", precision: 2, base: 126 },
  { symbol: "MSFT", name: "Sample Equity B", exchange: "SAMPLE", currency: "USD", category: "Stock", precision: 2, base: 284 },
  { symbol: "TSLA", name: "Sample Equity C", exchange: "SAMPLE", currency: "USD", category: "Stock", precision: 2, base: 73 },
  { symbol: "NFLX", name: "Sample Equity D", exchange: "SAMPLE", currency: "USD", category: "Stock", precision: 2, base: 418 },
  { symbol: "SPX", name: "Sample Index A", exchange: "SAMPLE", currency: "USD", category: "Index", precision: 2, base: 1_240 },
  { symbol: "NDQ", name: "Sample Index B", exchange: "SAMPLE", currency: "USD", category: "Index", precision: 2, base: 3_680 },
  { symbol: "DJI", name: "Sample Index C", exchange: "SAMPLE", currency: "USD", category: "Index", precision: 2, base: 2_460 },
  { symbol: "VIX", name: "Sample Index D", exchange: "SAMPLE", currency: "USD", category: "Index", precision: 2, base: 26.4 },
  { symbol: "DXY", name: "Sample Index E", exchange: "SAMPLE", currency: "USD", category: "Index", precision: 3, base: 83.72 },
];

export const TIMEFRAMES = [
  { id: "1m", label: "1 minute", minutes: 1 },
  { id: "3m", label: "3 minutes", minutes: 3 },
  { id: "5m", label: "5 minutes", minutes: 5 },
  { id: "15m", label: "15 minutes", minutes: 15 },
  { id: "30m", label: "30 minutes", minutes: 30 },
  { id: "1h", label: "1 hour", minutes: 60 },
  { id: "2h", label: "2 hours", minutes: 120 },
  { id: "4h", label: "4 hours", minutes: 240 },
  { id: "1D", label: "1 day", minutes: 1_440 },
  { id: "1W", label: "1 week", minutes: 10_080 },
  { id: "1M", label: "1 month", minutes: 43_200 },
];

const chartStyleIcon = { candles: "chartCandles", ohlc: "chartBars", hollow: "chartHollow", "hollow-candlestick": "chartHollow", heikin: "chartHeikin", "heikin-ashi": "chartHeikin", line: "chartLine", "step-line": "chartLine", "line-markers": "chartLine", area: "chartArea", baseline: "chartBaseline", volume: "chartBars", histogram: "chartBars", "high-low": "chartBars", "high-low-close": "chartBars", "price-columns": "chartBars", equivolume: "chartBars", renko: "chartCandles", kagi: "chartLine", "line-break": "chartBars", "point-and-figure": "chartBars", "range-bars": "chartBars" };
const chartStyleAliases = [
  { id: "candles", styleId: "candlestick", label: "Candles" },
  { id: "hollow", styleId: "hollow-candlestick", label: "Hollow candles" },
  { id: "heikin", styleId: "heikin-ashi", label: "Heikin Ashi" },
];
export const CHART_TYPES = [
  ...chartStyleAliases.map((item) => ({ id: item.id, label: item.label, icon: chartStyleIcon[item.id] })),
  ...getExperimentalChartStyleCatalog().filter((item) => !chartStyleAliases.some((alias) => alias.styleId === item.id)).map((item) => ({ id: item.id, label: item.name + (item.experimental ? " · experimental" : ""), icon: chartStyleIcon[item.id] ?? (item.category === "lines" ? "chartLine" : "chartBars"), category: item.category, experimental: item.experimental, description: item.description })),
];

const DAY = 86_400_000;

function hashSymbol(symbol) {
  return [...symbol].reduce((hash, character) => ((hash * 31) + character.charCodeAt(0)) >>> 0, 7_919);
}

function seededNoise(seed, index) {
  const value = Math.sin((seed * 0.00017) + index * 12.9898) * 43_758.5453;
  return (value - Math.floor(value)) * 2 - 1;
}

const quoteDigits = (value, precision) => Number(value.toFixed(precision));

export const WATCHLIST_QUOTES = Object.freeze(Object.fromEntries(SYMBOLS.map((item) => {
  const seed = hashSymbol(item.symbol);
  const last = item.base * (0.94 + (seed % 120) / 1_000);
  const change = last * (((seed % 19) - 9) / 1_000);
  const previous = last - change;
  return [item.symbol, Object.freeze({
    last: quoteDigits(last, item.precision),
    previous: quoteDigits(previous, item.precision),
    change: quoteDigits(change, item.precision),
    percent: quoteDigits((change / previous) * 100, 2),
  })];
})));

export function findSymbol(symbol) {
  return SYMBOLS.find((item) => item.symbol === symbol) ?? SYMBOLS[0];
}

export function timeframeInfo(timeframe) {
  return TIMEFRAMES.find((item) => item.id === timeframe) ?? TIMEFRAMES[3];
}

export function formatPrice(value, symbol = "BTCUSDT") {
  const precision = findSymbol(symbol).precision;
  return Number(value).toLocaleString("en-US", { minimumFractionDigits: precision, maximumFractionDigits: precision });
}

export function buildCandles(symbol, timeframe = "15m", count = 360) {
  const info = findSymbol(symbol);
  const timeframeMinutes = timeframeInfo(timeframe).minutes;
  const interval = timeframeMinutes * 60_000;
  const seed = hashSymbol(symbol) + timeframeMinutes * 97;
  const anchor = Date.UTC(2026, 8, 30, 16, 0);
  const start = anchor - (count - 1) * interval;
  const volatility = info.category === "Forex" ? info.base * 0.0011 : info.base * 0.0045;
  const trend = info.base * (info.category === "Index" ? 0.00008 : 0.00016);
  const candles = [];
  let previous = info.base * (0.94 + (seed % 81) / 1_000);
  for (let index = 0; index < count; index += 1) {
    const cycle = Math.sin((index + seed % 37) / 14) * volatility * 0.55;
    const secondary = Math.cos((index + seed % 19) / 37) * volatility * 0.3;
    // Keep the drift per bar. Multiplying it by the bar index makes the
    // arithmetic series explode across the intraday 360-bar viewport and
    // collapses candle bodies into a visually misleading diagonal trace.
    const drift = trend * 0.12;
    const close = Math.max(0.00001, previous + drift + cycle + secondary + seededNoise(seed, index) * volatility * 0.24);
    const open = previous + seededNoise(seed + 19, index) * volatility * 0.12;
    const wick = volatility * 0.75;
    const high = Math.max(open, close) + Math.abs(seededNoise(seed + 31, index)) * wick;
    const low = Math.max(0.00001, Math.min(open, close) - Math.abs(seededNoise(seed + 53, index)) * wick);
    const volumeBase = info.category === "Forex"
      ? 1_000_000
      : info.category === "Crypto"
        ? 18_000
        : info.category === "Index" ? 420_000 : 310_000;
    const volume = Math.round(volumeBase * (0.7 + Math.abs(Math.sin(index / 9 + seed)) * 0.8 + Math.abs(seededNoise(seed + 73, index)) * 0.35));
    candles.push({
      time: Math.round(start + index * interval),
      open,
      high,
      low,
      close,
      volume,
    });
    previous = close;
  }
  return candles;
}

export function linePoints(candles) {
  return candles.map((candle) => ({ time: candle.time, value: candle.close }));
}

export function volumePoints(candles) {
  return candles.map((candle) => ({
    time: candle.time,
    value: candle.volume ?? 0,
    color: candle.close >= candle.open ? "#12845f99" : "#cc514b99",
  }));
}

export function latestCandle(candles) {
  return candles[candles.length - 1] ?? null;
}

export function previousCandle(candles) {
  return candles[candles.length - 2] ?? null;
}

export function formatTime(timestamp, timeframe = "15m") {
  const date = new Date(timestamp);
  const options = timeframeInfo(timeframe).minutes >= 1_440
    ? { month: "short", day: "numeric", year: "numeric" }
    : { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" };
  return new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" }).format(date);
}

export function nextStreamingCandle(candles, symbol, timeframe) {
  const current = latestCandle(candles);
  if (current === null) return null;
  const interval = timeframeInfo(timeframe).minutes * 60_000;
  const info = findSymbol(symbol);
  const tick = Math.sin(current.time / DAY) * (info.category === "Forex" ? info.base * 0.0005 : info.base * 0.0012);
  const close = Math.max(0.00001, current.close + tick);
  return {
    ...current,
    time: current.time + interval,
    open: current.close,
    close,
    high: Math.max(current.close, close) + Math.abs(tick) * 0.9,
    low: Math.max(0.00001, Math.min(current.close, close) - Math.abs(tick) * 0.9),
    volume: Math.round((current.volume ?? 1_000) * 1.02),
  };
}
