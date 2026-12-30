import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const site = join(root, "examples/documentation");
const pages = JSON.parse(readFileSync(join(site, "site-pages.json"), "utf8"));
const examples = JSON.parse(readFileSync(join(site, "examples.json"), "utf8"));
const api = JSON.parse(readFileSync(join(site, "public/api-reference.json"), "utf8"));
const search = JSON.parse(readFileSync(join(site, "public/search-index.json"), "utf8"));
const referenceDocuments = JSON.parse(readFileSync(join(site, "public/reference-documents.json"), "utf8"));
const output = resolve(site, process.env.OPENKLINE_DOCS_OUTDIR ?? "dist");
assert.equal(pages.length >= 30, true, "The documentation route catalog is incomplete");
assert.equal(examples.length, 46, "The interactive example gallery must cover 35 existing examples and eleven chart-style examples");
assert.equal(search.length, pages.filter((page) => page.source !== undefined).length + referenceDocuments.length + examples.length);
assert.equal(api.exportCount, api.exports.length);
assert.equal(new Set(api.exports.map((item) => item.name)).size, api.exportCount);

const paths = new Set();
for (const page of pages) {
  if (paths.has(page.path)) throw new Error(`Duplicate documentation path: ${page.path}`);
  paths.add(page.path);
  if (page.source !== undefined) assert.equal(existsSync(resolve(root, page.source)), true, `Missing documentation source: ${page.source}`);
  if (page.source !== undefined) assert.equal(existsSync(join(site, "public/content", `${page.id}.md`)), true, `Missing generated content for ${page.id}`);
}
for (const example of examples) {
  assert.equal(paths.has(`examples/${example.slug}`), false, `Example path unexpectedly duplicates a docs route: ${example.slug}`);
  assert.equal(typeof example.description, "string");
  assert.ok(example.description.length > 10, `Example ${example.id} needs a practical description`);
  assert.equal(existsSync(join(output, "examples", example.slug, "index.html")), true, `Missing static example route ${example.slug}`);
}
for (const document of referenceDocuments) {
  assert.equal(existsSync(join(site, "public/content-tree", document.repositoryPath)), true, `Missing copied reference source ${document.repositoryPath}`);
  const route = document.path.replace(/^\/+|\/+$/g, "");
  assert.equal(existsSync(join(output, route, "index.html")), true, `Missing static reference route ${document.path}`);
}
for (const page of pages) {
  const routeDirectory = page.path === "" ? output : join(output, page.path);
  assert.equal(existsSync(join(routeDirectory, "index.html")), true, `Missing static documentation route ${page.path || "/"}`);
}

const referenceCheck = spawnSync(process.execPath, [join(root, "scripts/generate-documentation-api.mjs"), "--check"], { cwd: root, encoding: "utf8" });
if (referenceCheck.status !== 0) throw new Error(`API reference verification failed\n${referenceCheck.stdout}\n${referenceCheck.stderr}`);
console.log(JSON.stringify({ status: "pass", docsRoutes: pages.length, referenceDocuments: referenceDocuments.length, examples: examples.length, publicExports: api.exportCount, staticHtmlRoutes: readdirSync(output, { withFileTypes: true }).filter((entry) => entry.isDirectory()).length, reference: relative(root, join(site, "public/api-reference.json")) }));
