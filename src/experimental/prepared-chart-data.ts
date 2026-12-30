import { adoptPreparedChartData, type Chart } from "../chart.js";
import type { Candle, SeriesPoint } from "../types.js";

/**
 * Transfers a validated, newly allocated candle array into an app-owned Chart.
 * The caller must not mutate or retain the array for later writes.
 *
 * This experimental adapter keeps the synchronous public SeriesApi contract
 * unchanged while allowing internal applications to validate large histories
 * cooperatively before a zero-copy store adoption.
 */
export function installPreparedCandleData(chart: Chart, candles: Candle[], times: number[], alignedSeries: readonly { readonly id: string; readonly data: SeriesPoint[]; readonly styleTransitions: number[] }[] = []): void {
  adoptPreparedChartData(chart, candles, times, alignedSeries);
}
