import type { Candle } from "../types.js";

export interface ChartSourceDataReader {
  readonly revision: number;
  readonly length: number;
  getSnapshot(): readonly Candle[];
  getCandleAtTime(time: number): Candle | null;
}

type Reader = () => ChartSourceDataReader;
const readers = new WeakMap<object, Reader>();

/** Internal bridge for experimental adapters; no mutable source buffer is exposed through a public API. */
export function registerChartSourceDataReader(owner: object, read: Reader): void {
  readers.set(owner, read);
}

export function unregisterChartSourceDataReader(owner: object): void {
  readers.delete(owner);
}

export function readChartSourceData(owner: object): ChartSourceDataReader | null {
  return readers.get(owner)?.() ?? null;
}
