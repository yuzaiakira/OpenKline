import { createHash } from "node:crypto";
import { createReadStream, existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { extname, join, normalize, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const port = Number(process.env.OPENKLINE_TEST_PORT ?? 4173);
const host = "127.0.0.1";
const buildManifestPath = resolve(root, "dist/.openkline-build.json");

function commandOutput(command, args) {
  const commandArgs = command === "git" ? ["-c", `safe.directory=${root}`, ...args] : args;
  const result = spawnSync(command, commandArgs, { cwd: root, encoding: "utf8" });
  if (result.status !== 0) return "unknown";
  return result.stdout.trim();
}

function sourceFiles(directory, result = []) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) sourceFiles(path, result);
    else if (entry.isFile() && path.endsWith(".ts")) result.push(path);
  }
  return result;
}

function sourceFingerprint() {
  const files = [
    ...sourceFiles(resolve(root, "src")),
    ...sourceFiles(resolve(root, "packages/react/src")),
    ...sourceFiles(resolve(root, "packages/widget/src")),
    resolve(root, "package.json"),
    resolve(root, "packages/react/package.json"),
    resolve(root, "packages/widget/package.json"),
  ].sort();
  const hash = createHash("sha256");
  for (const file of files) {
    hash.update(relative(root, file));
    hash.update("\0");
    hash.update(readFileSync(file));
    hash.update("\0");
  }
  return hash.digest("hex");
}

function readBuildManifest() {
  if (!existsSync(buildManifestPath)) return null;
  try {
    return JSON.parse(readFileSync(buildManifestPath, "utf8"));
  } catch {
    return null;
  }
}

function ensureCurrentBuild() {
  const gitSha = commandOutput("git", ["rev-parse", "HEAD"]);
  const currentSourceFingerprint = sourceFingerprint();
  const manifest = readBuildManifest();
  const current = manifest?.gitSha === gitSha && manifest?.sourceFingerprint === currentSourceFingerprint && existsSync(resolve(root, "dist/src/index.js"));
  if (current) return { ...manifest, gitSha, sourceFingerprint: currentSourceFingerprint };

  console.log(`[OpenKline] Core build is stale or missing; rebuilding for ${gitSha}.`);
  try {
    execFileSync("npm", ["run", "build"], { cwd: root, stdio: "inherit" });
  } catch (error) {
    throw new Error(`Unable to build the current Core library: ${error instanceof Error ? error.message : String(error)}`);
  }
  const rebuilt = readBuildManifest();
  if (rebuilt?.gitSha !== gitSha || rebuilt?.sourceFingerprint !== currentSourceFingerprint) {
    throw new Error("Core build completed without a matching build manifest; refusing to serve stale JavaScript.");
  }
  return rebuilt;
}

let build;
try {
  build = ensureCurrentBuild();
} catch (error) {
  console.error(`[OpenKline] Development server startup failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
  process.exit();
}

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".css": "text/css; charset=utf-8",
};

const server = createServer((request, response) => {
  const requestPath = decodeURIComponent((request.url ?? "/").split("?")[0] ?? "/");
  if (requestPath === "/__openkline/diagnostics") {
    const payload = {
      server: "chart-workbench-dev-server",
      url: `http://${host}:${port}/examples/chart-workbench/index.html`,
      gitSha: build.gitSha,
      coreBuildIdentifier: build.buildIdentifier,
      corePackageVersion: build.packageVersion,
      sourceFingerprint: build.sourceFingerprint,
      builtAt: build.builtAt,
    };
    response.writeHead(200, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate",
      Pragma: "no-cache",
      Expires: "0",
    });
    response.end(JSON.stringify(payload));
    return;
  }
  const filePath = resolve(join(root, normalize(requestPath)));
  if (!filePath.startsWith(`${root}/`)) {
    response.writeHead(403);
    response.end("Forbidden");
    return;
  }

  try {
    const stat = statSync(filePath);
    if (!stat.isFile()) {
      response.writeHead(404);
      response.end("Not found");
      return;
    }
    response.writeHead(200, {
      "Content-Type": contentTypes[extname(filePath)] ?? "application/octet-stream",
      "Cache-Control": "no-store, no-cache, must-revalidate",
      Pragma: "no-cache",
      Expires: "0",
    });
    createReadStream(filePath).pipe(response);
  } catch {
    response.writeHead(404);
    response.end("Not found");
  }
});

server.once("error", (error) => {
  if (error?.code === "EADDRINUSE") {
    console.error(`[OpenKline] Port ${port} is already occupied. Stop the existing development server or choose a free port before retrying.`);
  } else {
    console.error(`[OpenKline] Development server failed to listen: ${error instanceof Error ? error.message : String(error)}`);
  }
  process.exitCode = 1;
});
server.listen(port, host, () => {
  console.log(`[OpenKline] URL: http://${host}:${port}/examples/chart-workbench/index.html`);
  console.log(`[OpenKline] Git SHA: ${build.gitSha}`);
  console.log(`[OpenKline] Core build: ${build.buildIdentifier} (built ${build.builtAt})`);
  console.log(`[OpenKline] Diagnostics: http://${host}:${port}/__openkline/diagnostics`);
});
function shutdown() {
  server.close(() => process.exit(0));
  // Playwright and browser clients keep HTTP connections alive between page
  // navigations. Close them explicitly so the test server cannot outlive the
  // runner while waiting for idle keep-alive sockets to expire.
  server.closeAllConnections();
}

process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
