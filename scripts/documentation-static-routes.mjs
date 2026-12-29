import { copyFileSync, mkdirSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const site = join(root, "examples/documentation");
const output = resolve(site, process.env.OPENKLINE_DOCS_OUTDIR ?? "dist");
const pages = JSON.parse(readFileSync(join(site, "site-pages.json"), "utf8"));
const examples = JSON.parse(readFileSync(join(site, "examples.json"), "utf8"));
const template = join(output, "index.html");
if (!statSync(template).isFile()) throw new Error(`Static documentation entry is missing: ${template}`);
const routes = new Set(pages.map((page) => page.path).filter(Boolean));
for (const example of examples) routes.add(`examples/${example.slug}`);
function walkReference(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) walkReference(path);
    else if (entry.isFile() && entry.name.endsWith(".md")) routes.add(`reference/${relative(root, path).replace(/\\/g, "/").replace(/\.md$/, "")}`);
  }
}
for (const directory of ["api", "architecture", "guides", "klinescript"]) walkReference(join(root, "docs", directory));
for (const route of routes) {
  const target = join(output, route, "index.html");
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(template, target);
}
console.log(JSON.stringify({ status: "generated", staticRoutes: routes.size + 1, base: process.env.OPENKLINE_DOCS_BASE ?? "/", output }));
