import { execFileSync } from "node:child_process";

const SHA_PATTERN = /^[0-9a-f]{7,64}$/i;

/**
 * A protected API baseline may have been produced on another checkout. Keep
 * that condition explicit so diagnostics can report a blocked historical
 * comparison instead of crashing while reading a missing Git object.
 */
export function isHistoricalCommitAvailable(commit, cwd = process.cwd()) {
  if (typeof commit !== "string" || !SHA_PATTERN.test(commit)) return false;
  try {
    execFileSync("git", ["cat-file", "-e", `${commit}^{commit}`], {
      cwd,
      stdio: "ignore",
    });
    return true;
  } catch {
    return false;
  }
}

export function readHistoricalSource(commit, path, cwd = process.cwd()) {
  if (!isHistoricalCommitAvailable(commit, cwd)) return null;
  try {
    return execFileSync("git", ["show", `${commit}:${path}`], { cwd, encoding: "utf8" });
  } catch {
    return null;
  }
}
