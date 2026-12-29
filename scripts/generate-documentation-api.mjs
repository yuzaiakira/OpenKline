import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const entryPath = join(root, "src/index.ts");
const outputPath = join(root, "examples/documentation/public/api-reference.json");
const program = ts.createProgram([entryPath], {
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  strict: true,
  skipLibCheck: true,
  allowImportingTsExtensions: true,
});
const checker = program.getTypeChecker();
const sourceFile = program.getSourceFile(entryPath);
if (sourceFile === undefined) throw new Error("Could not load src/index.ts for the API reference");
const moduleSymbol = checker.getSymbolAtLocation(sourceFile);
if (moduleSymbol === undefined) throw new Error("Could not resolve the public Core module symbol");

function safeText(value, maxLength = 6_000) {
  const text = value.replace(/\s+/g, " ").trim();
  return text.length > maxLength ? `${text.slice(0, maxLength)}…` : text;
}

function kindFor(symbol) {
  const flags = symbol.flags;
  if ((flags & ts.SymbolFlags.Class) !== 0) return "class";
  if ((flags & ts.SymbolFlags.Interface) !== 0) return "interface";
  if ((flags & ts.SymbolFlags.TypeAlias) !== 0) return "type";
  if ((flags & ts.SymbolFlags.Enum) !== 0) return "enum";
  if ((flags & ts.SymbolFlags.Function) !== 0) return "function";
  if ((flags & ts.SymbolFlags.Method) !== 0) return "method";
  return "value";
}

function isInternal(symbol) {
  return symbol.getJsDocTags(checker).some((tag) => tag.name === "internal");
}

function formatMember(symbol, owner) {
  if (isInternal(symbol)) return null;
  const declaration = symbol.valueDeclaration ?? symbol.getDeclarations()?.[0] ?? owner;
  const flags = ts.getCombinedModifierFlags(declaration);
  if ((flags & (ts.ModifierFlags.Private | ts.ModifierFlags.Protected)) !== 0) return null;
  const memberType = checker.getTypeOfSymbolAtLocation(symbol, declaration);
  const summary = ts.displayPartsToString(symbol.getDocumentationComment(checker));
  const signatures = memberType.getCallSignatures().map((signature) => safeText(checker.signatureToString(signature, declaration, ts.TypeFormatFlags.NoTruncation)));
  return {
    name: symbol.getName(),
    optional: (symbol.flags & ts.SymbolFlags.Optional) !== 0,
    type: safeText(checker.typeToString(memberType, declaration, ts.TypeFormatFlags.NoTruncation)),
    signatures,
    description: safeText(summary, 1_200),
    deprecated: symbol.getJsDocTags(checker).some((tag) => tag.name === "deprecated"),
  };
}

const exports = checker.getExportsOfModule(moduleSymbol)
  .filter((symbol) => symbol.getName() !== "default")
  .map((symbol) => {
    const declaration = symbol.getDeclarations()?.[0] ?? sourceFile;
    const type = checker.getTypeOfSymbolAtLocation(symbol, declaration);
    const summary = ts.displayPartsToString(symbol.getDocumentationComment(checker));
    const signatureList = type.getCallSignatures().map((signature) => safeText(checker.signatureToString(signature, declaration, ts.TypeFormatFlags.NoTruncation)));
    let members = [];
    if ((symbol.flags & (ts.SymbolFlags.Class | ts.SymbolFlags.Interface)) !== 0) {
      try {
        members = checker.getDeclaredTypeOfSymbol(symbol).getProperties()
          .map((member) => formatMember(member, declaration))
          .filter((member) => member !== null)
          .sort((left, right) => left.name.localeCompare(right.name));
      } catch {
        members = [];
      }
    }
    return {
      name: symbol.getName(),
      kind: kindFor(symbol),
      type: safeText(checker.typeToString(type, declaration, ts.TypeFormatFlags.NoTruncation)),
      signatures: signatureList,
      description: safeText(summary, 1_600),
      deprecated: symbol.getJsDocTags(checker).some((tag) => tag.name === "deprecated"),
      source: relative(root, declaration.getSourceFile().fileName).replaceAll("\\", "/"),
      members,
    };
  })
  .sort((left, right) => left.name.localeCompare(right.name));

const document = { schemaVersion: 1, entry: "src/index.ts", exportCount: exports.length, exports };
const serialized = `${JSON.stringify(document)}\n`;
if (process.argv.includes("--check")) {
  let current = "";
  try { current = readFileSync(outputPath, "utf8"); } catch { /* Missing output is a stale reference. */ }
  if (current !== serialized) throw new Error("Generated API reference is stale; run npm run docs:prepare");
  console.log(JSON.stringify({ status: "pass", exportCount: exports.length, output: relative(root, outputPath) }));
} else {
  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, serialized, "utf8");
  console.log(JSON.stringify({ status: "generated", exportCount: exports.length, output: relative(root, outputPath) }));
}
