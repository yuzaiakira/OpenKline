import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const packages = [
  { directory: root, name: "openkline", allowReadme: true },
  { directory: join(root, "packages", "react"), name: "@openkline/react", allowReadme: false },
  { directory: join(root, "packages", "widget"), name: "@openkline/widget", allowReadme: false },
];

function readManifest(directory) {
  return JSON.parse(readFileSync(join(directory, "package.json"), "utf8"));
}

function pack(directory) {
  const output = execFileSync("npm", ["pack", "--dry-run", "--json", "--ignore-scripts"], {
    cwd: directory,
    env: { ...process.env, NPM_CONFIG_CACHE: "/tmp/openkline-npm-cache" },
    encoding: "utf8",
  });
  const entries = JSON.parse(output);
  if (!Array.isArray(entries) || entries.length !== 1) throw new Error(`Unexpected npm pack output for ${directory}`);
  return entries[0];
}

const results = packages.map(({ directory, name, allowReadme }) => {
  const manifest = readManifest(directory);
  if (manifest.name !== name) throw new Error(`Unexpected package name in ${directory}: ${manifest.name}`);
  if (Object.keys(manifest.dependencies ?? {}).length > 0) throw new Error(`${name} must not have runtime dependencies without a new package audit`);
  if (manifest.bundledDependencies !== undefined || manifest.bundleDependencies !== undefined) {
    throw new Error(`${name} must not declare bundled dependencies`);
  }
  if (manifest.license !== undefined) throw new Error(`${name} must not claim a license before owner approval`);
  if (!manifest.exports?.["."]?.import || !manifest.exports?.["."]?.types) {
    throw new Error(`${name} must expose ESM and declarations through the package root`);
  }
  const packed = pack(directory);
  const names = packed.files.map((file) => file.path);
  const privateImplementation = name === "openkline"
    ? /^(?:dist\/src\/research-execution(?:\/|$)|dist\/src\/studio-entry\.|dist\/src\/studio\/(?:internal|drawing-ownership|drawing-properties|drawing-toolbar|indicator-explorer|klinescript-studio|mobile-panels|workspace-dirty|workspace-import|workspace-library)\.)/
    : null;
  for (const file of names) {
    const allowed = file === "package.json" || (allowReadme && file === "README.md") || file.startsWith("dist/");
    if (!allowed) throw new Error(`${name} archive contains an unexpected file: ${file}`);
    if (/^(?:node_modules|\.env|artifacts|src)\//.test(file) || /(?:^|\/)(?:id_rsa|\.npmrc)$/i.test(file)) {
      throw new Error(`${name} archive contains a prohibited path: ${file}`);
    }
    if (privateImplementation?.test(file)) throw new Error(`${name} archive contains a private implementation path: ${file}`);
  }
  if (name === "openkline" && (manifest.exports?.["./experimental/widget"]?.import !== "./dist/src/widget/package-bridge.js"
    || manifest.exports?.["./experimental/widget"]?.types !== "./dist/src/widget/package-bridge.d.ts")) {
    throw new Error("openkline must expose the Widget implementation only through its explicit experimental subpath");
  }
  if (name === "openkline") {
    const widgetModules = new Set(["chart-slot", "composition", "controller", "defaults", "dom", "errors", "focus", "helpers", "package-bridge", "styles", "types"]);
    for (const file of names.filter((path) => path.startsWith("dist/src/widget/"))) {
      const basename = file.slice("dist/src/widget/".length).split(".")[0];
      if (!widgetModules.has(basename)) throw new Error(`openkline archive contains an unneeded Widget module: ${file}`);
    }
  }
  if (name === "@openkline/widget") {
    if (JSON.stringify(manifest.sideEffects) !== JSON.stringify(["./dist/style.css"])) {
      throw new Error("Widget package must preserve its required scoped stylesheet as a side effect");
    }
    for (const file of ["dist/index.js", "dist/index.d.ts", "dist/style.css"]) {
      if (!names.includes(file)) throw new Error(`Widget package is missing ${file}`);
    }
  }
  return {
    name,
    version: manifest.version,
    files: names.length,
    size: packed.size,
    unpackedSize: packed.unpackedSize,
    peerDependencies: manifest.peerDependencies ?? {},
    runtimeDependencies: manifest.dependencies ?? {},
    license: manifest.license ?? null,
  };
});

console.log(JSON.stringify({
  status: "pass",
  licenseStatus: "pending-owner-approval",
  packages: results,
}, null, 2));
