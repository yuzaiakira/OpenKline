import type { RendererInvalidation } from "./contract.js";

export type RenderScheduleMode = "sync" | "frame";

export interface FrameClock {
  request(callback: () => void): number;
  cancel(handle: number): void;
}

export type RenderFlush = (invalidations: readonly RendererInvalidation[]) => void;

const TRANSIENT_INVALIDATIONS = new Set<RendererInvalidation>(["crosshair"]);

/** Coalesces invalidations while keeping model mutation synchronous. */
export class RenderScheduler {
  private readonly pending = new Set<RendererInvalidation>();
  private frameHandle: number | null = null;
  private disposed = false;

  public constructor(private readonly clock: FrameClock, private readonly flushFrame: RenderFlush) {}

  public get hasPendingFrame(): boolean {
    return this.frameHandle !== null;
  }

  public get hasPendingScene(): boolean {
    return [...this.pending].some((reason) => !TRANSIENT_INVALIDATIONS.has(reason));
  }

  public request(invalidation: RendererInvalidation, mode: RenderScheduleMode): void {
    if (this.disposed) return;
    this.pending.add(invalidation);
    if (mode === "sync") {
      // Crosshair movement may join an already queued viewport/data frame; that
      // frame will render the newest crosshair without forcing a sync full paint.
      if (invalidation === "crosshair" && this.hasPendingScene) return;
      this.cancelFrame();
      this.flushPending();
      return;
    }
    if (this.frameHandle !== null) return;
    this.frameHandle = this.clock.request(() => {
      this.frameHandle = null;
      this.flushPending();
    });
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.cancelFrame();
    this.pending.clear();
  }

  private cancelFrame(): void {
    if (this.frameHandle === null) return;
    this.clock.cancel(this.frameHandle);
    this.frameHandle = null;
  }

  private flushPending(): void {
    if (this.disposed || this.pending.size === 0) return;
    const invalidations = [...this.pending];
    this.pending.clear();
    this.flushFrame(invalidations);
  }
}

export function createBrowserFrameClock(): FrameClock {
  return {
    request: (callback) => typeof window !== "undefined" && typeof window.requestAnimationFrame === "function"
      ? window.requestAnimationFrame(callback)
      : typeof window !== "undefined"
        ? window.setTimeout(callback, 0)
        : setTimeout(callback, 0) as unknown as number,
    cancel: (handle) => {
      if (typeof window !== "undefined" && typeof window.cancelAnimationFrame === "function") window.cancelAnimationFrame(handle);
      else if (typeof window !== "undefined") window.clearTimeout(handle);
      else clearTimeout(handle);
    },
  };
}
