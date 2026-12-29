import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const site = join(root, "examples/documentation");
const publicDirectory = join(site, "public");
const pages = JSON.parse(readFileSync(join(site, "site-pages.json"), "utf8"));
const examples = JSON.parse(readFileSync(join(site, "examples.json"), "utf8"));
const search = [];
const contentDirectory = join(publicDirectory, "content");
mkdirSync(contentDirectory, { recursive: true });
const treeDirectory = join(publicDirectory, "content-tree");
mkdirSync(treeDirectory, { recursive: true });

for (const page of pages) {
  if (page.source === undefined) continue;
  const source = resolve(root, page.source);
  if (!source.startsWith(`${root}/`)) throw new Error(`Documentation source escapes the repository: ${page.source}`);
  const content = readFileSync(source, "utf8");
  writeFileSync(join(contentDirectory, `${page.id}.md`), content, "utf8");
  const plain = content
    .replace(/^```[\s\S]*?^```\s*$/gm, " ")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[`*_>#|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  search.push({ id: page.id, path: page.path, title: page.title, summary: page.summary, text: plain.slice(0, 7_000) });
}

const publicDocRoots = ["docs/api", "docs/architecture", "docs/guides", "docs/klinescript"];
const referenceDocuments = [];
function walkMarkdown(directory) {
  for (const entry of readdirSync(resolve(root, directory), { withFileTypes: true })) {
    const repositoryPath = `${directory}/${entry.name}`;
    if (entry.isDirectory()) walkMarkdown(repositoryPath);
    else if (entry.isFile() && entry.name.endsWith(".md")) {
      const source = resolve(root, repositoryPath);
      const target = join(treeDirectory, repositoryPath);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, readFileSync(source), "utf8");
      const content = readFileSync(source, "utf8");
      const title = /^#\s+(.+?)\s*$/m.exec(content)?.[1] ?? entry.name.replace(/\.md$/, "").replaceAll("-", " ");
      const path = `reference/${repositoryPath.replace(/\.md$/, "")}`;
      const plain = content.replace(/^```[\s\S]*?^```\s*$/gm, " ").replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[`*_>#|]/g, " ").replace(/\s+/g, " ").trim();
      referenceDocuments.push({ repositoryPath, path });
      search.push({ id: `reference-${repositoryPath.replace(/[^a-z0-9]+/gi, "-")}`, path, title, summary: `Reference documentation from ${repositoryPath}.`, text: plain.slice(0, 7_000) });
    }
  }
}
for (const directory of publicDocRoots) walkMarkdown(directory);

search.push(...examples.map((example) => ({ id: `example-${example.id}`, path: `examples/${example.slug}`, title: example.title, summary: example.description, text: `${example.group} ${example.description} ${example.framework ?? ""}` })));
writeFileSync(join(publicDirectory, "search-index.json"), `${JSON.stringify(search)}\n`, "utf8");
writeFileSync(join(publicDirectory, "examples.json"), `${JSON.stringify(examples)}\n`, "utf8");
writeFileSync(join(publicDirectory, "reference-documents.json"), `${JSON.stringify(referenceDocuments)}\n`, "utf8");

const generator = spawnSync(process.execPath, [join(root, "scripts/generate-documentation-api.mjs")], { cwd: root, encoding: "utf8" });
if (generator.status !== 0) throw new Error(`API reference generation failed\n${generator.stdout}\n${generator.stderr}`);
console.log(JSON.stringify({ status: "prepared", pages: pages.length, referenceDocuments: referenceDocuments.length, searchEntries: search.length, examples: examples.length, sources: pages.filter((page) => page.source !== undefined).map((page) => relative(root, resolve(root, page.source))) }));
