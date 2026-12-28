"use client";

import { useSyncExternalStore } from "react";
import type { ChartCrosshairStore } from "./chart-crosshair-store";

export function useChartCrosshair(store: ChartCrosshairStore) {
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}
