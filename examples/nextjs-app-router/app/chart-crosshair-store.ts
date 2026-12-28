import type { CrosshairMoveEvent } from "openkline";

/** Per-application crosshair publication keeps pointer-rate updates out of shell state. */
export class ChartCrosshairStore {
  private snapshot: CrosshairMoveEvent | null = null;
  private readonly listeners = new Set<() => void>();

  public readonly getSnapshot = (): CrosshairMoveEvent | null => this.snapshot;

  public readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  public publish(snapshot: CrosshairMoveEvent | null): void {
    if (this.snapshot === snapshot) return;
    this.snapshot = snapshot;
    for (const listener of this.listeners) listener();
  }
}
