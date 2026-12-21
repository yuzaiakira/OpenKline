import type { PaneBounds } from "../core/chart-coordinates.js";
import type { DrawingRenderItem, DrawingStyle } from "../drawings/types.js";
import type { PluginOverlayRenderItem } from "../extensions/types.js";
import type { ChartTheme } from "../types.js";
import { normalizeLineWidth, normalizeOpacity } from "./canvas-paint-utils.js";

export interface DrawingCoordinateConverter {
  xForTime(time: number): number;
  yForPrice(price: number): number;
}

/** Canvas2D paint operations for persisted drawings, handles, and plugin overlays. */
export class CanvasAnnotationPainter {
  private readonly images = new Set<HTMLImageElement>();
  private currentRevision = 0;
  private disposed = false;

  public constructor(private readonly isDisposed: () => boolean) {}

  public beginFrame(revision: number): void {
    this.currentRevision = revision;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const image of this.images) {
      image.onload = null;
      image.onerror = null;
      image.removeAttribute("src");
    }
    this.images.clear();
  }

  public drawDrawings(
    context: CanvasRenderingContext2D,
    drawings: readonly DrawingRenderItem[],
    converter: DrawingCoordinateConverter,
    pane: PaneBounds,
    theme: ChartTheme,
    selectedDrawingId: string | null,
    selectedDrawingIds: readonly string[] = [],
  ): void {
    context.save();
    context.beginPath();
    context.rect(pane.left, pane.top, pane.right - pane.left, pane.bottom - pane.top);
    context.clip();
    for (const item of drawings) {
      const style = item.snapshot.style;
      const color = style.color ?? theme.crosshair;
      context.strokeStyle = color;
      context.fillStyle = style.fillColor ?? color;
      context.lineWidth = normalizeLineWidth(style.lineWidth ?? 1.5);
      context.globalAlpha = normalizeOpacity(style.opacity ?? 0.9);
      context.setLineDash(lineDash(style.lineStyle ?? style.borderStyle));
      for (const geometry of item.geometries) {
        if (geometry.kind === "line") {
          const geometryStyle = geometry.style;
          if (geometryStyle !== undefined) {
            context.strokeStyle = geometryStyle.color ?? color;
            context.lineWidth = normalizeLineWidth(geometryStyle.lineWidth ?? style.lineWidth ?? 1.5);
            context.globalAlpha = normalizeOpacity(geometryStyle.opacity ?? style.opacity ?? 0.9);
            context.setLineDash(lineDash(geometryStyle.lineStyle ?? style.lineStyle ?? style.borderStyle));
          }
          const line = extendDrawingLine(geometry.from, geometry.to, style, pane);
          context.beginPath();
          context.moveTo(line.from.x, line.from.y);
          context.lineTo(line.to.x, line.to.y);
          context.stroke();
          if (geometry.label !== undefined && style.showPrice !== false) {
            context.fillStyle = geometryStyle?.color ?? style.textColor ?? color;
            context.font = drawingTextFont(style, 11);
            context.textAlign = "left";
            context.textBaseline = "bottom";
            context.fillText(geometry.label, line.from.x + 4, line.from.y - 3);
          }
          if (style.showTime === true && item.snapshot.points[0] !== undefined) {
            context.fillStyle = geometryStyle?.color ?? style.textColor ?? color;
            context.font = drawingTextFont(style, 10);
            context.textAlign = "left";
            context.textBaseline = "top";
            context.fillText(new Date(item.snapshot.points[0].time).toISOString().slice(0, 16).replace("T", " "), line.from.x + 4, line.from.y + 3);
          }
          if (geometryStyle !== undefined) {
            context.strokeStyle = color;
            context.lineWidth = normalizeLineWidth(style.lineWidth ?? 1.5);
            context.globalAlpha = normalizeOpacity(style.opacity ?? 0.9);
            context.setLineDash(lineDash(style.lineStyle ?? style.borderStyle));
          }
        } else if (geometry.kind === "rectangle") {
          context.strokeRect(geometry.left, geometry.top, geometry.width, geometry.height);
          if (style.fillColor !== undefined) {
            context.save();
            context.globalAlpha = normalizeOpacity(style.fillOpacity ?? 0.14);
            context.fillRect(geometry.left, geometry.top, geometry.width, geometry.height);
            context.restore();
          }
        } else if (geometry.kind === "polyline") {
          if (geometry.points.length === 0) continue;
          context.beginPath();
          context.moveTo(geometry.points[0]!.x, geometry.points[0]!.y);
          for (const point of geometry.points.slice(1)) context.lineTo(point.x, point.y);
          if (geometry.closed === true) context.closePath();
          if (style.fillColor !== undefined && geometry.closed === true) {
            context.save();
            context.globalAlpha = normalizeOpacity(style.fillOpacity ?? 0.14);
            context.fill();
            context.restore();
          }
          context.stroke();
        } else if (geometry.kind === "ellipse") {
          context.beginPath();
          context.ellipse(geometry.cx, geometry.cy, Math.max(0.5, geometry.rx), Math.max(0.5, geometry.ry), 0, 0, Math.PI * 2);
          if (style.fillColor !== undefined) {
            context.save();
            context.globalAlpha = normalizeOpacity(style.fillOpacity ?? 0.14);
            context.fill();
            context.restore();
          }
          context.stroke();
        } else if (geometry.kind === "arc") {
          context.beginPath();
          context.arc(geometry.cx, geometry.cy, Math.max(0.5, geometry.radius), geometry.startAngle, geometry.endAngle);
          context.stroke();
        } else if (geometry.kind === "polygon") {
          if (geometry.points.length === 0) continue;
          context.beginPath();
          context.moveTo(geometry.points[0]!.x, geometry.points[0]!.y);
          for (const point of geometry.points.slice(1)) context.lineTo(point.x, point.y);
          context.closePath();
          if (geometry.fill !== false || style.fillColor !== undefined) {
            context.save();
            context.globalAlpha = normalizeOpacity(style.fillOpacity ?? 0.14);
            context.fill();
            context.restore();
          }
          context.stroke();
        } else if (geometry.kind === "sector") {
          context.beginPath();
          context.moveTo(geometry.cx, geometry.cy);
          context.arc(geometry.cx, geometry.cy, Math.max(0.5, geometry.radius), geometry.startAngle, geometry.endAngle);
          context.closePath();
          context.save();
          context.globalAlpha = normalizeOpacity(style.fillOpacity ?? 0.14);
          context.fill();
          context.restore();
          context.stroke();
        } else if (geometry.kind === "quadratic") {
          context.beginPath();
          context.moveTo(geometry.from.x, geometry.from.y);
          context.quadraticCurveTo(geometry.control.x, geometry.control.y, geometry.to.x, geometry.to.y);
          context.stroke();
        } else if (geometry.kind === "cubic") {
          context.beginPath();
          context.moveTo(geometry.from.x, geometry.from.y);
          context.bezierCurveTo(geometry.control1.x, geometry.control1.y, geometry.control2.x, geometry.control2.y, geometry.to.x, geometry.to.y);
          context.stroke();
        } else if (geometry.kind === "histogram") {
          context.save();
          context.globalAlpha = normalizeOpacity(style.fillOpacity ?? style.opacity ?? 0.75);
          context.fillRect(geometry.x, geometry.y, geometry.width, geometry.height);
          context.restore();
          if (geometry.label !== undefined) {
            context.fillStyle = style.textColor ?? color;
            context.font = "10px system-ui, sans-serif";
            context.fillText(geometry.label, geometry.x + 3, geometry.y + 12);
          }
        } else if (geometry.kind === "table") {
          context.strokeRect(geometry.x, geometry.y, geometry.width, geometry.height);
          const rowCount = Math.max(1, geometry.rows.length);
          const columnCount = Math.max(1, geometry.rows.reduce((max, row) => Math.max(max, row.length), 0));
          const rowHeight = geometry.height / rowCount;
          const columnWidth = geometry.width / columnCount;
          context.beginPath();
          for (let row = 1; row < rowCount; row += 1) {
            context.moveTo(geometry.x, geometry.y + row * rowHeight);
            context.lineTo(geometry.x + geometry.width, geometry.y + row * rowHeight);
          }
          for (let column = 1; column < columnCount; column += 1) {
            context.moveTo(geometry.x + column * columnWidth, geometry.y);
            context.lineTo(geometry.x + column * columnWidth, geometry.y + geometry.height);
          }
          context.stroke();
          context.fillStyle = style.textColor ?? color;
          context.font = drawingTextFont(style, 11);
          context.textBaseline = "middle";
          for (let row = 0; row < geometry.rows.length; row += 1) {
            for (let column = 0; column < (geometry.rows[row]?.length ?? 0); column += 1) {
              context.fillText(geometry.rows[row]![column] ?? "", geometry.x + column * columnWidth + 4, geometry.y + row * rowHeight + rowHeight / 2);
            }
          }
        } else if (geometry.kind === "image") {
          context.strokeRect(geometry.x, geometry.y, geometry.width, geometry.height);
          const ImageCtor = typeof Image === "undefined" ? undefined : Image;
          if (ImageCtor !== undefined && geometry.source.length > 0 && !this.disposed) {
            const image = new ImageCtor();
            const revision = this.currentRevision;
            this.images.add(image);
            const release = (): void => {
              image.onload = null;
              image.onerror = null;
              this.images.delete(image);
            };
            image.onload = () => {
              if (!this.disposed && !this.isDisposed() && revision === this.currentRevision) {
                context.drawImage(image, geometry.x, geometry.y, geometry.width, geometry.height);
              }
              release();
            };
            image.onerror = release;
            image.src = geometry.source;
          }
        } else {
          context.fillStyle = style.textColor ?? color;
          context.font = drawingTextFont(style, 13);
          context.textAlign = style.textStyle?.horizontalAlign ?? "left";
          context.textBaseline = style.textStyle?.verticalAlign === "middle" ? "middle" : style.textStyle?.verticalAlign === "bottom" ? "bottom" : "top";
          context.fillText(geometry.text, geometry.x, geometry.y);
        }
      }
      if (item.snapshot.id === selectedDrawingId || selectedDrawingIds.includes(item.snapshot.id)) {
        context.fillStyle = style.textColor ?? color;
        for (const point of item.snapshot.points) {
          context.beginPath();
          context.arc(converter.xForTime(point.time), converter.yForPrice(point.price), 4, 0, Math.PI * 2);
          context.fill();
        }
      }
    }
    context.globalAlpha = 1;
    context.setLineDash([]);
    context.restore();
  }

  public drawPluginOverlays(
    context: CanvasRenderingContext2D,
    overlays: readonly PluginOverlayRenderItem[],
    firstPane: PaneBounds,
    lastPane: PaneBounds,
    theme: ChartTheme,
  ): void {
    context.save();
    context.beginPath();
    context.rect(firstPane.left, firstPane.top, firstPane.right - firstPane.left, lastPane.bottom - firstPane.top);
    context.clip();
    for (const overlay of overlays) {
      for (const command of overlay.commands) {
        context.globalAlpha = normalizeOpacity(command.alpha ?? 1);
        if (command.kind === "line") {
          context.setLineDash(command.dash === undefined ? [] : [...command.dash]);
          context.strokeStyle = command.color ?? theme.crosshair;
          context.lineWidth = normalizeLineWidth(command.lineWidth ?? 1.5);
          context.beginPath();
          context.moveTo(command.from.x, command.from.y);
          context.lineTo(command.to.x, command.to.y);
          context.stroke();
        } else if (command.kind === "rectangle") {
          context.setLineDash([]);
          context.strokeStyle = command.color ?? theme.crosshair;
          context.fillStyle = command.fillColor ?? "transparent";
          context.lineWidth = normalizeLineWidth(command.lineWidth ?? 1.5);
          if (command.fillColor !== undefined) context.fillRect(command.left, command.top, command.width, command.height);
          context.strokeRect(command.left, command.top, command.width, command.height);
        } else {
          context.setLineDash([]);
          context.fillStyle = command.color ?? theme.text;
          context.font = command.font ?? "12px system-ui, sans-serif";
          context.textAlign = "left";
          context.textBaseline = "top";
          context.fillText(command.text, command.x, command.y);
        }
      }
    }
    context.globalAlpha = 1;
    context.setLineDash([]);
    context.restore();
  }
}

function drawingTextFont(style: DrawingStyle, fallbackSize: number): string {
  const textStyle = style.textStyle;
  const italic = textStyle?.italic === true ? "italic " : "";
  const weight = textStyle?.fontWeight ?? (textStyle?.bold === true ? "bold" : "normal");
  const size = textStyle?.fontSize ?? fallbackSize;
  const family = textStyle?.fontFamily ?? "system-ui, sans-serif";
  return `${italic}${weight} ${size}px ${family}`;
}

function extendDrawingLine(
  from: { readonly x: number; readonly y: number },
  to: { readonly x: number; readonly y: number },
  style: DrawingStyle,
  pane: PaneBounds,
): { from: { x: number; y: number }; to: { x: number; y: number } } {
  if (style.extendLeft !== true && style.extendRight !== true) return { from, to };
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) < 1e-9) {
    return {
      from: style.extendLeft === true || style.extendRight === true ? { x: from.x, y: pane.top } : from,
      to: style.extendLeft === true || style.extendRight === true ? { x: from.x, y: pane.bottom } : to,
    };
  }
  const atX = (x: number) => ({ x, y: from.y + (x - from.x) * dy / dx });
  const left = atX(pane.left);
  const right = atX(pane.right);
  const increasing = from.x <= to.x;
  const start = increasing ? from : to;
  const end = increasing ? to : from;
  const nextStart = style.extendLeft === true ? left : start;
  const nextEnd = style.extendRight === true ? right : end;
  return increasing ? { from: nextStart, to: nextEnd } : { from: nextEnd, to: nextStart };
}

function lineDash(style: "solid" | "dashed" | "dotted" | "dash-dot" | undefined): number[] {
  if (style === "dashed") return [8, 5];
  if (style === "dotted") return [2, 4];
  if (style === "dash-dot") return [8, 4, 2, 4];
  return [];
}
