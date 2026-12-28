import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { buildInventory } from "./public-api-inventory.mjs";

const root = process.cwd();
const baseline = JSON.parse(readFileSync(join(root, "docs/audits/public-api-baseline.json"), "utf8"));
const internalSource = readFileSync(join(root, "src/studio/internal.ts"), "utf8");
const publicStudioSource = readFileSync(join(root, "src/studio/index.ts"), "utf8");
const declaration = readFileSync(join(root, "dist/src/index.d.ts"), "utf8");

function parseExports(source) {
  return [...source.matchAll(/export\s+(type\s+)?\{([\s\S]*?)\}\s+from/g)]
  .flatMap((match) => (match[2] ?? "")
    .replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, "")
    .split(",")
    .map((item) => item.trim().split(/\s+as\s+/)[0]?.trim())
    .filter((name) => name !== undefined && /^[A-Za-z_$][\w$]*$/.test(name))
    .map((name) => ({ name, kind: match[1] === "type " ? "type" : "runtime" })));
}

const internalExports = parseExports(internalSource);
const publicStudioNames = new Set(parseExports(publicStudioSource).map((entry) => entry.name));
const internalNames = new Set(internalExports.map((entry) => entry.name));
const privateStudioNames = new Set([...internalNames].filter((name) => !publicStudioNames.has(name)));

function normalizeSurface(surface) {
  return surface
    .map(({ package: packageName, name, kind, module }) => ({ package: packageName, name, kind, module }))
    .sort((left, right) => JSON.stringify(left).localeCompare(JSON.stringify(right)));
}

test("public root preserves the protected baseline and excludes Studio helpers", () => {
  assert.equal(publicStudioNames.size, 27, "the historical Studio compatibility surface must remain 27 exports");
  assert.equal(privateStudioNames.size, 101, "the reviewed internal Studio surface must remain 101 exports");
  const inventory = buildInventory();
  const rootSurface = inventory.surface.filter((entry) => entry.package === "openkline");
  assert.deepEqual(normalizeSurface(inventory.surface), normalizeSurface(baseline.surface));
  assert.equal(rootSurface.some((entry) => privateStudioNames.has(entry.name)), false);
  assert.doesNotMatch(declaration, /from ["']\.\/studio\/internal\.js["']/);
  for (const name of privateStudioNames) {
    assert.equal(rootSurface.some((entry) => entry.name === name), false, `private Studio helper leaked: ${name}`);
  }
});

test("core npm archive exposes only the narrow experimental Widget bridge", () => {
  const output = execFileSync("npm", ["pack", "--dry-run", "--json", "--ignore-scripts"], {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, NPM_CONFIG_CACHE: process.env.NPM_CONFIG_CACHE ?? "/tmp/openkline-npm-cache" },
  });
  const packed = JSON.parse(output)[0];
  const files = packed.files.map((file) => file.path);
  const forbidden = /^(?:dist\/src\/research-execution(?:\/|$)|dist\/src\/studio-entry\.|dist\/src\/studio\/(?:internal|drawing-ownership|drawing-properties|drawing-toolbar|indicator-explorer|klinescript-studio|mobile-panels|workspace-dirty|workspace-import|workspace-library)\.)/;
  assert.deepEqual(files.filter((file) => forbidden.test(file)), []);
  assert.equal(files.includes("dist/src/index.js"), true);
  assert.equal(files.includes("dist/src/index.d.ts"), true);
  assert.equal(files.includes("dist/src/studio/index.js"), true, "baseline Studio workspace/watchlist compatibility must remain consumable");
  assert.equal(files.includes("dist/src/widget/package-bridge.js"), true);
  const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  assert.deepEqual(manifest.exports["./experimental/widget"], {
    types: "./dist/src/widget/package-bridge.d.ts",
    import: "./dist/src/widget/package-bridge.js",
  });
});
