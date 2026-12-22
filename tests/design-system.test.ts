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

test("design tokens map light and dark chart themes without changing the ChartTheme contract", () => {
  const light = getDesignTokens("light");
  const dark = getDesignTokens("dark");

  assert.notEqual(light.color.canvas, dark.color.canvas);
  assert.equal(chartThemeForMode("light").background, light.chart.background);
  assert.equal(chartThemeForMode("dark").upCandle, dark.chart.up);
  assert.equal(chartThemeForMode("dark").bandFillOpacity, dark.chart.bandOpacity);
  assert.equal(Object.isFrozen(light.color), true);
  assert.match(designTokensToCss("dark"), /--ok-color-accent:/);
  assert.match(designSystemTokenCss, /\[data-theme="light"\]/);
  assert.match(designSystemTokenCss, /\[data-theme="dark"\]/);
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
