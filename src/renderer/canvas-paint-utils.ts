export function normalizeLineWidth(value: number): number {
  return Number.isFinite(value) ? Math.max(1, Math.min(8, value)) : 2;
}

export function normalizeOpacity(value: number): number {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0.16;
}

export interface CanvasLabelPlacement {
  readonly x: number;
  readonly align: "left" | "center" | "right";
  readonly left: number;
  readonly right: number;
}

/** Keep a centered axis label inside its pane, shifting edge labels inward. */
export function fitCanvasLabelToBounds(centerX: number, width: number, leftBound: number, rightBound: number): CanvasLabelPlacement | null {
  const availableWidth = rightBound - leftBound;
  if (![centerX, width, leftBound, rightBound].every(Number.isFinite) || width < 0 || availableWidth < 0 || width > availableWidth) return null;
  const left = centerX - width / 2;
  const right = centerX + width / 2;
  if (left < leftBound) {
    return { x: leftBound + width, align: "right", left: leftBound, right: leftBound + width };
  }
  if (right > rightBound) {
    return { x: rightBound - width, align: "left", left: rightBound - width, right: rightBound };
  }
  return { x: centerX, align: "center", left, right };
}
