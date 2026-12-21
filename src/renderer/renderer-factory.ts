import { CanvasRenderer } from "./canvas-renderer.js";
import type { ChartRenderer, ChartRendererFactory } from "./contract.js";

const testFactories = new WeakMap<HTMLElement, ChartRendererFactory>();
const defaultFactory: ChartRendererFactory = () => new CanvasRenderer();

/** Internal composition root. Chart depends on the port, not this default class. */
export function createChartRenderer(container: HTMLElement): ChartRenderer {
  return (testFactories.get(container) ?? defaultFactory)();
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
