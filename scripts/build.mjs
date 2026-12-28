#!/usr/bin/env node
/**
 * Locked repository build: clean library emits → core → React package types.
 * Invoked under with-repo-build-lock so concurrent suite builds serialize.
 *
 * Does not wipe test-dist — unit workers and other consumers may still read it.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function run(command, args) {
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: "inherit",
    env: process.env,
    shell: false,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

function commandOutput(command, args) {
  const commandArgs = command === "git" ? ["-c", `safe.directory=${root}`, ...args] : args;
  return spawnSync(command, commandArgs, { cwd: root, encoding: "utf8" }).stdout.trim();
}

function sourceFingerprint() {
  const files = [];
  const collect = (directory) => {
    for (const entry of readdirSync(join(root, directory), { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) collect(path);
      else if (entry.isFile() && path.endsWith(".ts")) files.push(path);
    }
  };
  collect("src");
  collect("packages/react/src");
  collect("packages/widget/src");
  files.push("package.json", "packages/react/package.json", "packages/widget/package.json");
  files.sort();
  const hash = createHash("sha256");
  for (const file of files) {
    hash.update(file);
    hash.update("\0");
    hash.update(readFileSync(join(root, file)));
    hash.update("\0");
  }
  return hash.digest("hex");
}

const packageManifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const gitSha = commandOutput("git", ["rev-parse", "HEAD"]);
const buildIdentifier = `openkline-core@${packageManifest.version}+${gitSha.slice(0, 12)}`;

rmSync(join(root, "dist"), { recursive: true, force: true });
rmSync(join(root, "packages/react/dist"), { recursive: true, force: true });
run(process.execPath, [join(root, "node_modules/typescript/bin/tsc"), "-p", "tsconfig.build.json"]);
run(process.execPath, [
  join(root, "node_modules/typescript/bin/tsc"),
  "-p",
  "packages/react/tsconfig.json",
]);
run(process.execPath, [
  join(root, "node_modules/typescript/bin/tsc"),
  "-p",
  "packages/widget/tsconfig.json",
]);
run(process.execPath, [join(root, "packages/widget/scripts/build-style.mjs")]);

writeFileSync(join(root, "dist", ".openkline-build.json"), `${JSON.stringify({
  schemaVersion: 1,
  packageVersion: packageManifest.version,
  gitSha,
  buildIdentifier,
  sourceFingerprint: sourceFingerprint(),
  builtAt: new Date().toISOString(),
}, null, 2)}\n`);
