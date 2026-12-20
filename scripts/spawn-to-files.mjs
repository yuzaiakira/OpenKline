import { closeSync, openSync } from "node:fs";
import { spawnSync } from "node:child_process";

/**
 * Run a child process without buffering its output in the parent process.
 * Output files are created/truncated before launch and contain the complete
 * stdout and stderr streams when the child closes.
 */
export function spawnSyncToFiles(command, args, { cwd, env, stdoutPath, stderrPath }) {
  const stdoutFd = openSync(stdoutPath, "w");
  let stderrFd;
  try {
    stderrFd = openSync(stderrPath, "w");
    const result = spawnSync(command, args, {
      cwd,
      env,
      stdio: ["ignore", stdoutFd, stderrFd],
    });
    return {
      status: result.status,
      signal: result.signal,
      error: result.error ?? null,
    };
  } finally {
    if (stderrFd !== undefined) closeSync(stderrFd);
    closeSync(stdoutFd);
  }
}
