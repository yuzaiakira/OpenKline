import assert from "node:assert/strict";
import test from "node:test";
import { CHART_STYLE_REGISTRY, getChartStyleDefinition, validateChartStyleSettings } from "../src/experimental/chart-styles.js";
import { WebGl2Renderer } from "../src/renderer/webgl/webgl2-renderer.js";

const expected = [
  "candlestick", "hollow-candlestick", "ohlc", "heikin-ashi", "line", "area", "baseline", "volume", "histogram",
  "step-line", "line-markers", "high-low", "high-low-close", "price-columns", "equivolume",
  "renko", "kagi", "line-break", "point-and-figure", "range-bars",
] as const;

test("the authoritative registry contains every existing and Task 15 chart style exactly once", () => {
  assert.deepEqual(CHART_STYLE_REGISTRY.map((item) => item.id).sort(), [...expected].sort());
  assert.equal(new Set(CHART_STYLE_REGISTRY.map((item) => item.id)).size, expected.length);
  assert.equal(new Set(CHART_STYLE_REGISTRY.map((item) => item.icon)).size, expected.length, "style icons must remain distinct");
  assert.equal(CHART_STYLE_REGISTRY.filter((item) => item.role === "auxiliary").map((item) => item.id).join(","), "volume,histogram");
});
test("registry definitions describe source requirements, domain, rendering and feature compatibility", () => {
  for (const style of CHART_STYLE_REGISTRY) {
    assert.ok(style.name.length > 0 && style.description.length > 12);
    assert.ok(style.icon.length > 0);
    assert.ok(style.dataRequirements.includes("time"));
    assert.equal(style.canvas2d, true);
    assert.equal(style.fallback, true);
    assert.equal(style.experimental, !expected.slice(0, 9).includes(style.id as (typeof expected)[number]));
    if (style.domain === "synthetic-index" || style.domain === "variable-width") assert.equal(style.experimental, true);
  }
  assert.equal(getChartStyleDefinition("renko")?.domain, "synthetic-index");
  assert.equal(getChartStyleDefinition("equivolume")?.domain, "variable-width");
  assert.equal(getChartStyleDefinition("volume")?.role, "auxiliary");
  for (const id of ["renko", "kagi", "line-break", "point-and-figure", "range-bars"] as const) assert.equal(getChartStyleDefinition(id)?.replayCompatibility, true);
  assert.equal(getChartStyleDefinition("missing"), null);
});

test("every Task 15 style with native GPU geometry appears in the shared WebGL renderer capabilities", () => {
  const renderer = new WebGl2Renderer();
  const nativeStyles = CHART_STYLE_REGISTRY.filter((style) => style.nativeWebgl2);
  for (const style of nativeStyles) assert.ok(renderer.capabilities.seriesTypes.includes(style.id), `${style.id} is missing native WebGL2 renderer coverage`);
  assert.equal(nativeStyles.length, 20);
});

test("style settings default, validate bounds and reject unknown or invalid values", () => {
  for (const style of CHART_STYLE_REGISTRY) {
    const defaults = validateChartStyleSettings(style.id);
    assert.deepEqual(Object.keys(defaults).sort(), style.settings.map((setting) => setting.key).sort());
  }
  assert.equal(validateChartStyleSettings("renko", { brickSize: 2 }).brickSize, 2);
  assert.throws(() => validateChartStyleSettings("renko", { brickSize: 0 }), /between/);
  assert.throws(() => validateChartStyleSettings("line", { unexpected: 1 }), /Unknown/);
  assert.throws(() => validateChartStyleSettings("kagi", { reversalMode: "future" }), /supported option/);
  assert.throws(() => validateChartStyleSettings("range-bars", { showDeveloping: "true" }), /Boolean/);
  assert.throws(() => validateChartStyleSettings("step-line", { color: "red" }), /hexadecimal/);
});
