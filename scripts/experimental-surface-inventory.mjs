import { readFile, stat } from "node:fs/promises";
import { dirname, extname, resolve } from "node:path";
import ts from "typescript";

const root = process.cwd();
const pkg = JSON.parse(await readFile(resolve(root, "package.json"), "utf8"));
const entries = Object.entries(pkg.exports ?? {}).filter(([name]) => name.startsWith("./experimental/"));

if (entries.length === 0) throw new Error("No experimental package subpaths were found.");

async function sourceNames(entryPath) {
  const found = new Set();
  const visited = new Set();
  async function visit(filePath) {
    const file = resolve(filePath);
    if (visited.has(file)) return;
    visited.add(file);
    const text = await readFile(file, "utf8");
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, extname(file) === ".js" ? ts.ScriptKind.JS : ts.ScriptKind.TS);
    for (const statement of source.statements) {
      if (ts.isExportDeclaration(statement)) {
        const moduleName = statement.moduleSpecifier && ts.isStringLiteral(statement.moduleSpecifier)
          ? statement.moduleSpecifier.text
          : null;
        if (statement.exportClause && ts.isNamedExports(statement.exportClause)) {
          for (const item of statement.exportClause.elements) found.add(item.name.text);
        } else if (moduleName?.startsWith(".") === true) {
          const target = await resolveReExport(dirname(file), moduleName, extname(file));
          if (target !== null) await visit(target);
        }
        continue;
      }
      if (!statement.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword)) continue;
      if ("name" in statement && statement.name !== undefined && ts.isIdentifier(statement.name)) found.add(statement.name.text);
      if (ts.isVariableStatement(statement)) {
        for (const declaration of statement.declarationList.declarations) {
          if (ts.isIdentifier(declaration.name)) found.add(declaration.name.text);
        }
      }
    }
  }
  await visit(entryPath);
  return [...found].sort();
}

async function resolveReExport(directory, moduleName, extension) {
  const requested = resolve(directory, moduleName);
  const stem = requested.replace(/\.js$/, "").replace(/\.d\.ts$/, "");
  const candidates = extension === ".js"
    ? [`${stem}.js`, resolve(stem, "index.js")]
    : [`${stem}.d.ts`, resolve(stem, "index.d.ts")];
  for (const candidate of candidates) {
    try { await stat(candidate); return candidate; } catch { /* try the next local export path */ }
  }
  return null;
}

const rows = [];
for (const [subpath, conditions] of entries) {
  const runtimePath = resolve(root, conditions.import);
  const declarationPath = resolve(root, conditions.types);
  const [runtimeNames, typeNames, runtimeStat] = await Promise.all([
    sourceNames(runtimePath),
    sourceNames(declarationPath),
    stat(runtimePath),
  ]);
  rows.push({
    subpath: `openkline/${subpath.slice(2)}`,
    runtimeNames,
    typeNames,
    entryBytes: runtimeStat.size,
  });
}

console.log("| Package subpath | Runtime exports | Declaration exports | Entry JavaScript bytes |");
console.log("| --- | --- | --- | ---: |");
for (const row of rows) {
  console.log(`| \`${row.subpath}\` | ${row.runtimeNames.join(", ") || "—"} | ${row.typeNames.join(", ") || "—"} | ${row.entryBytes} |`);
}
