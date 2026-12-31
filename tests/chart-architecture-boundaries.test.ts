import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const source = (path: string): string => readFileSync(resolve(process.cwd(), path), "utf8");

test("financial transformation calculation has no DOM, renderer, or application dependency", () => {
  const engine = source("src/experimental/financial-transformations.ts");
  assert.doesNotMatch(engine, /CanvasRenderingContext2D|WebGL2RenderingContext|document\./);
  assert.doesNotMatch(engine, /from ["'][^"']*(?:renderer|widget|react|next)/i);
});

test("synthetic rendering consumes financial results and shared scheduling without recalculating them", () => {
  const renderer = source("src/experimental/synthetic-financial-chart.ts");
  assert.match(renderer, /FinancialTransformationResult/);
  assert.match(renderer, /RenderScheduler/);
  assert.doesNotMatch(renderer, /FinancialTransformationEngine|transformFinancialData\s*\(/);
  assert.doesNotMatch(renderer, /result\.elements\.(?:sort|splice|reverse)\s*\(/);
});

test("application adapters delegate financial construction and do not define local transform engines", () => {
  const hosts = [
    "src/widget/chart-slot.ts",
    "examples/nextjs-app-router/app/multi-chart-studio-client.tsx",
    "examples/nextjs-app-router/app/terminal/terminal-client.tsx",
    "examples/chart-workbench/app.js",
    "examples/documentation/src/Playground.tsx",
  ];
  for (const path of hosts) {
    const text = source(path);
    assert.doesNotMatch(text, /function\s+(?:build|transform)(?:Renko|Kagi|LineBreak|PointAndFigure|RangeBars)\b/);
    assert.doesNotMatch(text, /class\s+(?:Renko|Kagi|LineBreak|PointAndFigure|RangeBars)Engine\b/);
  }
});

test("Core remains framework-independent", () => {
  for (const path of ["src/chart.ts", "src/renderer/webgl/webgl2-renderer.ts", "src/widget/controller.ts"]) {
    assert.doesNotMatch(source(path), /from ["'](?:react|react-dom|next)(?:\/|["'])/);
  }
});
