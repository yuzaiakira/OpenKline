import { CanvasRenderer } from "./canvas-renderer.js";
import { HybridRenderer, type HybridRendererDiagnostics, type RendererMode } from "./hybrid-renderer.js";
import type { ChartRenderer, ChartRendererFactory } from "./contract.js";

const testFactories = new WeakMap<HTMLElement, ChartRendererFactory>();
const modeOverrides = new WeakMap<HTMLElement, RendererMode>();
const liveHybridRenderers = new WeakMap<HTMLElement, HybridRenderer>();

/** Internal composition root. Chart depends on the port, not this default class. */
export function createChartRenderer(container: HTMLElement): ChartRenderer {
  const testFactory = testFactories.get(container);
  if (testFactory !== undefined) return testFactory();
  const mode = modeOverrides.get(container) ?? "canvas2d";
  if (mode === "canvas2d") return new CanvasRenderer();
  const renderer = new HybridRenderer(mode, () => {
    if (liveHybridRenderers.get(container) === renderer) liveHybridRenderers.delete(container);
  });
  liveHybridRenderers.set(container, renderer);
  return renderer;
}

/** Per-container test seam; factory is consumed synchronously by Chart construction. */
export function withRendererFactoryOverride<T>(
  container: HTMLElement,
  factory: ChartRendererFactory,
  create: () => T,
): T {
  const previous = testFactories.get(container);
  testFactories.set(container, factory);
  try {
    return create();
  } finally {
    if (previous === undefined) testFactories.delete(container);
    else testFactories.set(container, previous);
  }
}

/** Internal per-container selection seam for demos and renderer tests. */
export function withRendererModeOverride<T>(container: HTMLElement, mode: RendererMode, create: () => T): T {
  const previous = modeOverrides.get(container);
  modeOverrides.set(container, mode);
  try {
    return create();
  } finally {
    if (previous === undefined) modeOverrides.delete(container);
    else modeOverrides.set(container, previous);
  }
}

export interface InternalRendererControl {
  readonly diagnostics: HybridRendererDiagnostics;
  loseContext(): boolean;
  restoreContext(): boolean;
}

/** Internal observation/control surface used only by renderer demonstrations and tests. */
export function getInternalRendererControl(container: HTMLElement): InternalRendererControl | null {
  const renderer = liveHybridRenderers.get(container);
  if (renderer === undefined) return null;
  return {
    get diagnostics() { return renderer.getDiagnostics(); },
    loseContext: () => renderer.requestContextLoss(),
    restoreContext: () => renderer.requestContextRestore(),
  };
}
