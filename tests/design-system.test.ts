import assert from "node:assert/strict";
import test from "node:test";
import {
  chartThemeForMode,
  designSystemTokenCss,
  designTokensToCss,
  getDesignTokens,
  installDesignTheme,
} from "../src/design-system/tokens.js";
import {
  createDesignButton,
  createDesignDialog,
  createDesignPanel,
  designSystemComponentCss,
} from "../src/design-system/components.js";
import {
  CATEGORY_ICON_IDS,
  DRAWING_ICON_CATALOG,
  DRAWING_ICON_NAMES,
  ICON_NAMES,
  getIconShapes,
  icon,
  iconForTool,
} from "../src/design-system/icon-registry.js";
import { builtInDrawingTools } from "../src/drawings/geometry.js";

test("design tokens map light and dark chart themes without changing the ChartTheme contract", () => {
  const light = getDesignTokens("light");
  const dark = getDesignTokens("dark");

  assert.notEqual(light.color.canvas, dark.color.canvas);
  assert.equal(chartThemeForMode("light").background, light.chart.background);
  assert.equal(chartThemeForMode("dark").upCandle, dark.chart.up);
  assert.equal(chartThemeForMode("dark").bandFillOpacity, dark.chart.bandOpacity);
  assert.equal(Object.isFrozen(light.color), true);
  assert.equal(dark.color.canvas, "#131722");
  assert.equal(dark.color.surface, "#1e222d");
  assert.equal(dark.color.surfaceRaised, "#2a2e39");
  assert.equal(dark.color.accent, "#2962ff");
  assert.equal(dark.chart.grid, "#363a45");
  assert.equal(dark.chart.up, "#089981");
  assert.equal(dark.chart.down, "#f23645");
  assert.equal(light.color.canvas, "#ffffff");
  assert.equal(light.color.surface, "#f0f3fa");
  assert.equal(light.color.surfaceRaised, "#f8f9fd");
  assert.equal(light.chart.grid, "#e0e3eb");
  assert.equal(dark.component.toolbarHeight, "56px");
  assert.equal(dark.component.controlHeight, "34px");
  assert.equal(dark.zIndex.dialog > dark.zIndex.popover, true);
  assert.equal(dark.shadow.dialog.length > 0, true);
  assert.match(designTokensToCss("dark"), /--ok-color-accent:/);
  assert.match(designTokensToCss("dark"), /--ok-component-control-height: 34px;/);
  assert.match(designTokensToCss("dark"), /--ok-z-index-dialog: 60;/);
  assert.match(designSystemTokenCss, /\[data-theme="light"\]/);
  assert.match(designSystemTokenCss, /\[data-theme="dark"\]/);
});

test("strong control borders keep at least 3:1 contrast against theme surfaces", () => {
  const luminance = (hex: string): number => {
    const channels = hex.slice(1).match(/.{2}/g)?.map((channel) => Number.parseInt(channel, 16) / 255) ?? [];
    const linear = channels.map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
    return 0.2126 * (linear[0] ?? 0) + 0.7152 * (linear[1] ?? 0) + 0.0722 * (linear[2] ?? 0);
  };
  for (const mode of ["dark", "light"] as const) {
    const tokens = getDesignTokens(mode);
    for (const surface of [tokens.color.canvas, tokens.color.surface, tokens.color.surfaceRaised]) {
      const values = [luminance(tokens.color.borderStrong), luminance(surface)].sort((a, b) => b - a);
      assert.ok(((values[0] ?? 0) + 0.05) / ((values[1] ?? 0) + 0.05) >= 3, `${mode} border contrast against ${surface}`);
    }
  }
});

test("installDesignTheme applies the complete selected token set to an element", () => {
  const values = new Map<string, string>();
  const element = {
    dataset: {} as DOMStringMap,
    style: { setProperty: (name: string, value: string) => values.set(name, value) },
  } as unknown as HTMLElement;

  installDesignTheme(element, "dark");

  assert.equal(element.dataset.theme, "dark");
  assert.equal(values.get("--ok-color-canvas"), getDesignTokens("dark").color.canvas);
  assert.equal(values.get("--ok-chart-background"), getDesignTokens("dark").chart.background);
});

test("design controls expose native elements, accessible labels, and shared component states", () => {
  const document = {
    createElement(tag: string) {
      return {
        tag,
        tagName: tag.toUpperCase(),
        attributes: new Map<string, string>(),
        setAttribute(name: string, value: string) { this.attributes.set(name, value); },
        getAttribute(name: string) { return this.attributes.get(name) ?? null; },
      };
    },
  } as unknown as Document;

  const button = createDesignButton(document, { label: "Save workspace", text: "Save", variant: "primary" });
  const panel = createDesignPanel(document, "Workspace settings");
  const dialog = createDesignDialog(document, "Chart settings");

  assert.equal(button.type, "button");
  assert.equal(button.textContent, "Save");
  assert.equal(button.getAttribute("aria-label"), "Save workspace");
  assert.equal(button.className, "ok-button ok-button--primary");
  assert.equal(panel.tagName.toLowerCase(), "section");
  assert.equal(dialog.tagName.toLowerCase(), "dialog");
  assert.match(designSystemComponentCss, /:focus-visible/);
  assert.match(designSystemComponentCss, /prefers-reduced-motion/);
});

test("shared icon registry covers each canonical drawing tool and resolves aliases from registered definitions", () => {
  const canonical = [...new Set(builtInDrawingTools.filter((tool) => tool.aliasOf === undefined).map((tool) => tool.canonicalType ?? tool.type))];
  assert.deepEqual(DRAWING_ICON_CATALOG.map((entry) => entry.canonicalType), canonical);
  assert.equal(DRAWING_ICON_CATALOG.length, 96);
  assert.equal(DRAWING_ICON_NAMES.length, 96);
  assert.equal(iconForTool("fibonacci-trend-extension"), iconForTool("fibonacci-extension"));
  assert.equal(iconForTool("zoom-in"), iconForTool("rectangle"));
  assert.equal(iconForTool("position-forecast"), iconForTool("forecast-projection"));
  assert.notEqual(icon("chartCandles"), icon("chartHollow"));
  assert.equal(new Set(["chartCandles", "chartBars", "chartHollow", "chartHeikin", "chartLine", "chartArea", "chartBaseline"].map((name) => icon(name))).size, 7);
  assert.equal(new Set(["horizontal-line", "vertical-line", "trend-line", "ray", "extended-line"].map((type) => iconForTool(type))).size, 5);
  assert.ok(ICON_NAMES.includes("resize"));
  assert.ok(ICON_NAMES.includes("fullscreen"));
  assert.equal(CATEGORY_ICON_IDS.fibonacci, "drawing-fibonacci-retracement");
});

test("icon markup validates identifiers, escapes labels, and exposes size, state, and RTL metadata", () => {
  const markup = icon("undo", "toolbar-action", '<img src=x onerror="bad">', { size: 24, state: "selected" });
  assert.match(markup, /viewBox="0 0 24 24"/);
  assert.match(markup, /aria-label="&lt;img src=x onerror=&quot;bad&quot;&gt;"/);
  assert.match(markup, /data-icon-state="selected"/);
  assert.match(markup, /data-rtl-flip="true"/);
  assert.throws(() => icon("missing-icon-id"), /unknown icon identifier/);
  assert.throws(() => icon("search", "", "", { size: 22 as 16 }), /unsupported icon size/);
  assert.throws(() => icon("search", "", "", { state: "bad" as "active" }), /unsupported icon state/);

  const warnings: string[] = [];
  const previousWarn = console.warn;
  console.warn = (message?: unknown) => warnings.push(String(message));
  try {
    assert.equal(iconForTool("custom-not-in-registry", "shape"), "missing");
  } finally {
    console.warn = previousWarn;
  }
  assert.match(warnings[0] ?? "", /no dedicated icon for drawing tool 'custom-not-in-registry'/);
  assert.match(icon("missing"), /data-icon-name="missing"/);
});

test("every registered general and canonical drawing icon parses into safe SVG primitives", () => {
  for (const name of [...ICON_NAMES, ...DRAWING_ICON_NAMES]) {
    const shapes = getIconShapes(name);
    assert.ok(shapes.length > 0, name);
    for (const shape of shapes) {
      assert.ok(["path", "circle", "rect", "ellipse", "text"].includes(shape.tag), name);
      assert.equal(Object.keys(shape.attributes).some((attribute) => attribute.startsWith("on")), false, name);
    }
  }
});
