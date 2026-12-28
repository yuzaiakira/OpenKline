import { spawnSync } from "node:child_process";
import { builtInIndicatorDefinitions } from "../dist/src/indicators/builtins.js";

const existing = ["SMA", "EMA", "RSI", "MACD", "BOLLINGER_BANDS", "ATR", "STOCHASTIC", "VWAP", "ANCHORED_VWAP", "ROC", "CCI", "WILLIAMS_R", "OBV", "MFI", "ADX", "DONCHIAN_CHANNELS", "KELTNER_CHANNELS"];
const added = ["WMA", "RMA", "DEMA", "TEMA", "HMA", "SUPERTREND", "AROON", "STOCH_RSI", "CMO", "TRIX", "CMF", "BOLLINGER_BAND_WIDTH"];
const workloads = new Map([
  ["existing-17", existing],
  ["new-12", added],
  ["expanded-29", builtInIndicatorDefinitions.map((definition) => definition.metadata.id)],
]);
const sizes = (process.env.OPENKLINE_MUTATION_MATRIX_SIZES ?? "10000,100000,1000000").split(",").map(Number).filter((value) => Number.isSafeInteger(value) && value > 0);
const workloadNames = (process.env.OPENKLINE_MUTATION_MATRIX_WORKLOADS ?? "existing-17,new-12,expanded-29").split(",");
const scenarios = (process.env.OPENKLINE_MUTATION_MATRIX_SCENARIOS ?? "initial,replacement,repeated-replacement,append,repeated-append,historical-correction-end,historical-correction-middle,historical-insertion,mixed,public-result,parameter-update").split(",");
const profileUrl = new URL("./indicator-catalog-mutation-memory-profile.mjs", import.meta.url);
const rows = [];

for (const candles of sizes) {
  for (const workload of workloadNames) {
    const ids = workloads.get(workload);
    if (ids === undefined) throw new Error(`Unknown workload: ${workload}`);
    for (const scenario of scenarios) {
      const child = spawnSync(process.execPath, ["--expose-gc", "--max-old-space-size=4096", profileUrl.pathname], {
        encoding: "utf8",
        maxBuffer: 8 * 1024 * 1024,
        env: {
          ...process.env,
          OPENKLINE_MUTATION_CANDLES: String(candles),
          OPENKLINE_MUTATION_INDICATORS: ids.join(","),
          OPENKLINE_MUTATION_CASES: scenario,
          OPENKLINE_MUTATION_VERBOSE: "0",
        },
      });
      const records = (child.stdout ?? "").split(/\r?\n/).filter(Boolean).map((line) => {
        try { return JSON.parse(line); } catch { return null; }
      }).filter((value) => value !== null);
      const profile = records.find((record) => record.type === "indicator-mutation-memory-profile");
      const disposal = records.find((record) => record.type === "after-disposal-source-retained");
      rows.push({
        candleCount: candles,
        workload,
        scenario,
        exitCode: child.status,
        signal: child.signal,
        profile: profile ?? null,
        disposal: disposal?.memory ?? null,
        stderrTail: child.status === 0 ? undefined : (child.stderr ?? "").slice(-8_000),
      });
      process.stdout.write(`${JSON.stringify({ type: "matrix-case", candleCount: candles, workload, scenario, exitCode: child.status, instanceCount: profile?.instanceCount ?? null, outputPointCount: profile?.outputPointCount ?? null, initializationMs: profile?.initializationMs ?? null, retained: profile?.retainedAfterForcedGc ?? null, mutations: profile?.mutations ?? null, disposal: disposal?.memory ?? null, errorTail: child.status === 0 ? undefined : (child.stderr ?? "").slice(-3_000) })}\n`);
    }
  }
}

const failures = rows.filter((row) => row.exitCode !== 0);
process.stdout.write(`${JSON.stringify({ type: "matrix-summary", node: process.version, heapLimitMiB: 4096, cases: rows.length, failures: failures.length })}\n`);
if (failures.length > 0) process.exitCode = 1;
