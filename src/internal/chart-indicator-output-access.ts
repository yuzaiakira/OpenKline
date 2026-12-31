import type { IndicatorBandRole, IndicatorOutputKind, IndicatorPoint } from "../indicators/types.js";

export interface ChartIndicatorOutputSnapshot {
  readonly id: string;
  readonly indicatorId: string;
  readonly paneId: string;
  readonly outputId: string;
  readonly title: string;
  readonly kind: IndicatorOutputKind;
  readonly bandRole: IndicatorBandRole | undefined;
  readonly overlay: boolean;
  readonly color: string | undefined;
  readonly visible: boolean;
  readonly points: readonly IndicatorPoint[];
}

type Reader = () => readonly ChartIndicatorOutputSnapshot[];

const readers = new WeakMap<object, Reader>();

/** Internal bridge for experimental display adapters; this is not a public Chart API. */
export function registerChartIndicatorOutputReader(owner: object, read: Reader): void {
  readers.set(owner, read);
}

export function unregisterChartIndicatorOutputReader(owner: object): void {
  readers.delete(owner);
}

export function readChartIndicatorOutputs(owner: object): readonly ChartIndicatorOutputSnapshot[] {
  return readers.get(owner)?.() ?? [];
}
