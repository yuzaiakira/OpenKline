import type { SeriesStyle } from "../types.js";
import type { InternalExperimentalRenderMode } from "../core/series-store.js";

export const EXPERIMENTAL_RENDER_MODE_KEY = "__openklineExperimentalMode" as const;
export type ExperimentalRenderMode = Exclude<InternalExperimentalRenderMode, "standard">;

export function withExperimentalRenderMode(style: SeriesStyle, mode: ExperimentalRenderMode | "standard"): SeriesStyle {
  return { ...style, [EXPERIMENTAL_RENDER_MODE_KEY]: mode } as SeriesStyle;
}
