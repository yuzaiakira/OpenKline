import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildInventory } from "./public-api-inventory.mjs";
import { compareDeclarationSurfaces, compareRootExports } from "./api-compatibility-ast.mjs";
import { isHistoricalCommitAvailable, readHistoricalSource } from "./api-compatibility-baseline.mjs";

const root = process.cwd();
const baseline = JSON.parse(readFileSync(join(root, "docs/audits/public-api-baseline.json"), "utf8"));

function currentSource(path) {
  return readFileSync(join(root, path), "utf8");
}

function strictDelta(inventory) {
  const keyOf = (entry) => `${entry.package}:${entry.kind}:${entry.name}`;
  const before = new Map(baseline.surface.map((entry) => [keyOf(entry), entry]));
  const after = new Map(inventory.surface.map((entry) => [keyOf(entry), entry]));
  const removed = [];
  const changed = [];
  const added = [];
  for (const [key, entry] of before) {
    const next = after.get(key);
    if (next === undefined) removed.push(key);
    else if (next.signatureHash !== entry.signatureHash) changed.push(key);
  }
  for (const [key] of after) if (!before.has(key)) added.push(key);
  return { removed, changed, added };
}

function blockedReport({ baselineCommit, currentCommit, inventory, missingSources }) {
  const delta = strictDelta(inventory);
  return {
    schemaVersion: 1,
    status: "BLOCKED_BASELINE_UNAVAILABLE",
    baselineCommit,
    currentCommit,
    strictChecker: {
      command: "npm run api:check",
      removed: delta.removed,
      changed: delta.changed,
      additiveSurfaceCount: delta.added.length,
      policy: "Intentional additive public-surface updates require an owner-reviewed baseline adoption record before rewriting docs/audits/public-api-baseline.json.",
    },
    missingSources,
    findings: [],
    decision: "The protected baseline commit is not present in this checkout. Restore the exact historical commit or provide a reviewed baseline adoption before structural compatibility diagnostics can run.",
    generatedAt: new Date().toISOString(),
  };
}

function main() {
  const inventory = buildInventory();
  const baselineCommit = baseline.baselineCommit;
  const currentCommit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
  const historicalPaths = ["src/chart.ts", "src/workspace.ts", "src/index.ts"];
  if (!isHistoricalCommitAvailable(baselineCommit, root)) {
    console.log(JSON.stringify(blockedReport({
      baselineCommit,
      currentCommit,
      inventory,
      missingSources: historicalPaths,
    }), null, 2));
    return 2;
  }

  const chartBefore = readHistoricalSource(baselineCommit, "src/chart.ts", root);
  const workspaceBefore = readHistoricalSource(baselineCommit, "src/workspace.ts", root);
  const rootIndexBefore = readHistoricalSource(baselineCommit, "src/index.ts", root);
  if (chartBefore === null || workspaceBefore === null || rootIndexBefore === null) {
    const missingSources = [
      ["src/chart.ts", chartBefore],
      ["src/workspace.ts", workspaceBefore],
      ["src/index.ts", rootIndexBefore],
    ].filter(([, source]) => source === null).map(([path]) => path);
    console.log(JSON.stringify(blockedReport({ baselineCommit, currentCommit, inventory, missingSources }), null, 2));
    return 2;
  }

  const chart = compareDeclarationSurfaces(chartBefore, currentSource("src/chart.ts"), "Chart", "class");
  const workspace = compareDeclarationSurfaces(workspaceBefore, currentSource("src/workspace.ts"), "WorkspaceDocument", "interface");
  const workspaceRestore = compareDeclarationSurfaces(workspaceBefore, currentSource("src/workspace.ts"), "WorkspaceRestoreOptions", "interface");
  const rootExports = compareRootExports(rootIndexBefore, currentSource("src/index.ts"));
  const delta = strictDelta(inventory);
  const findings = [
    ...chart.removed.map((entry) => ({ surface: "Chart", ...entry })),
    ...chart.changed.map((entry) => ({ surface: "Chart", ...entry })),
    ...workspace.removed.map((entry) => ({ surface: "WorkspaceDocument", ...entry })),
    ...workspace.changed.map((entry) => ({ surface: "WorkspaceDocument", ...entry })),
    ...workspaceRestore.removed.map((entry) => ({ surface: "WorkspaceRestoreOptions", ...entry })),
    ...workspaceRestore.changed.map((entry) => ({ surface: "WorkspaceRestoreOptions", ...entry })),
    ...rootExports.removed.map((entry) => ({ surface: "root exports", category: "removed-export", ...entry, breaking: true })),
    ...rootExports.changed.map((entry) => ({ surface: "root exports", category: "re-export-module-changed", ...entry, breaking: true })),
  ];

  const report = {
    schemaVersion: 1,
    status: findings.length === 0 ? "PASS_ADDITIVE_REVIEW_REQUIRED" : "FAIL_BREAKING_FINDINGS",
    baselineCommit,
    currentCommit,
    strictChecker: {
      command: "npm run api:check",
      removed: delta.removed,
      changed: delta.changed,
      additiveSurfaceCount: delta.added.length,
      policy: "Intentional additive public-surface updates require an owner-reviewed baseline adoption record before rewriting docs/audits/public-api-baseline.json.",
    },
    declarations: { Chart: chart, WorkspaceDocument: workspace, WorkspaceRestoreOptions: workspaceRestore },
    rootExports: {
      added: rootExports.added,
      removed: rootExports.removed,
      changed: rootExports.changed,
    },
    findings,
    decision: findings.length === 0
      ? "No structural removals or incompatible member changes were found. Review additive API and serialization changes before approving a new baseline."
      : "Breaking or uncertain structural changes require owner and maintainer review before any baseline update.",
    generatedAt: new Date().toISOString(),
  };

  console.log(JSON.stringify(report, null, 2));
  return findings.length > 0 ? 1 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = main();
