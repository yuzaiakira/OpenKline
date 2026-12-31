import type { FinancialDisplayDomain } from "./financial-display-domain.js";
import { WebGlGeometryWriter } from "../renderer/webgl/webgl2-series-geometry.js";

export interface FinancialGeometryTheme {
  readonly upColor: string;
  readonly downColor: string;
}

export interface FinancialGeometryProjection {
  readonly domain: FinancialDisplayDomain;
  readonly view: { readonly left: number; readonly pixelsPerUnit: number; readonly screenLeft: number };
  readonly plot: { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number };
  readonly from: number;
  readonly to: number;
  readonly priceMin: number;
  readonly priceMax: number;
  readonly yForPrice: (price: number) => number;
  readonly theme: FinancialGeometryTheme;
}

/** Projects the shared financial display-domain values into the shared GPU batch writer. */
export function appendSyntheticFinancialGeometry(writer: WebGlGeometryWriter, projection: FinancialGeometryProjection): void {
  const { domain, view, plot, yForPrice, theme } = projection;
  for (let index = projection.from; index <= projection.to; index += 1) {
    const item = domain.elements[index];
    if (item === undefined) continue;
    const center = domain.displayToScreen(index, view);
    if (center === null || center < plot.left - 64 || center > plot.right + 64) continue;
    const value = item.value;
    const width = Math.max(1, Math.min(64, item.displayWidth * view.pixelsPerUnit * (domain.mode === "variable-width" ? 0.9 : 0.72)));
    const bullish = value.kind === "bar" ? value.close >= value.open : value.kind === "kagi-segment" ? value.direction > 0 : value.direction === "X";
    const color = bullish ? theme.upColor : theme.downColor;
    const opacity = value.provisional ? 0.58 : 1;

    if (value.kind === "bar") {
      const openY = yForPrice(value.open);
      const closeY = yForPrice(value.close);
      const highY = yForPrice(value.high);
      const lowY = yForPrice(value.low);
      if (value.transform === "range-bars") {
        writer.addSegment(center, highY, center, lowY, 1, color, opacity);
        writer.addSegment(center - width * 0.5, openY, center, openY, 1, color, opacity);
        writer.addSegment(center, closeY, center + width * 0.5, closeY, 1, color, opacity);
      } else {
        writer.addSegment(center, highY, center, lowY, 1, color, opacity * 0.74);
        const top = Math.min(openY, closeY);
        const bottom = Math.max(top + 1, Math.max(openY, closeY));
        const left = center - width / 2;
        const right = center + width / 2;
        writer.addRect(left, top, right, bottom, color, opacity * 0.84);
        writer.addSegment(left, top, right, top, 1, color, opacity);
        writer.addSegment(right, top, right, bottom, 1, color, opacity);
        writer.addSegment(right, bottom, left, bottom, 1, color, opacity);
        writer.addSegment(left, bottom, left, top, 1, color, opacity);
      }
      continue;
    }

    if (value.kind === "kagi-segment") {
      const previous = domain.elements[index - 1]?.value;
      const previousCenter = index > 0 ? domain.displayToScreen(index - 1, view) : null;
      if (previous?.kind === "kagi-segment" && previousCenter !== null) {
        writer.addSegment(previousCenter, yForPrice(previous.toPrice), center, yForPrice(value.fromPrice), value.thickness === "yang" ? 3 : 1.5, color, opacity);
      }
      writer.addSegment(center, yForPrice(value.fromPrice), center, yForPrice(value.toPrice), value.thickness === "yang" ? 3 : 1.5, color, opacity);
      const jointY = yForPrice(value.toPrice);
      writer.addRect(center - 1.8, jointY - 1.8, center + 1.8, jointY + 1.8, color, opacity);
      continue;
    }

    const boxHeight = Math.abs(yForPrice(value.boxSize) - yForPrice(0));
    const step = boxHeight < 2 ? Math.max(1, Math.ceil(2 / Math.max(0.25, boxHeight))) : 1;
    const firstBox = Math.max(value.bottomBox, Math.floor((projection.priceMin - value.boxSize) / value.boxSize));
    const lastBox = Math.min(value.topBox, Math.ceil((projection.priceMax + value.boxSize) / value.boxSize));
    for (let box = firstBox; box <= lastBox; box += step) {
      const y = yForPrice(box * value.boxSize);
      const radius = Math.max(1, Math.min(width * 0.34, Math.max(1, boxHeight * 0.32)));
      if (value.direction === "X") {
        writer.addSegment(center - radius, y - radius, center + radius, y + radius, 1.25, color, opacity);
        writer.addSegment(center + radius, y - radius, center - radius, y + radius, 1.25, color, opacity);
      } else {
        const segments = 12;
        for (let part = 0; part < segments; part += 1) {
          const firstAngle = Math.PI * 2 * part / segments;
          const secondAngle = Math.PI * 2 * (part + 1) / segments;
          writer.addSegment(
            center + Math.cos(firstAngle) * radius,
            y + Math.sin(firstAngle) * radius,
            center + Math.cos(secondAngle) * radius,
            y + Math.sin(secondAngle) * radius,
            1.1,
            color,
            opacity,
          );
        }
      }
    }
  }
}
