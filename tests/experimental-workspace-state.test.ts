import assert from "node:assert/strict";
import test from "node:test";
import {
  createExperimentalChartWorkspaceState,
  parseExperimentalChartWorkspaceState,
  serializeExperimentalChartWorkspaceState,
} from "../src/experimental/chart-styles.js";

test("experimental chart workspace envelope round-trips styles without changing Workspace v1", () => {
  const state = createExperimentalChartWorkspaceState({
    workspaceId: "research-main",
    replayPositionSync: true,
    charts: [
      { chartId: "price-left", style: "renko", settings: { brickSize: 0.5, reversalBricks: 2 }, sourceVisibleRange: { from: 1_700_000_000_000, to: 1_700_001_000_000 }, replay: { sourceTimestamp: 1_700_000_500_000 }, syncGroup: "symbols-a" },
      { chartId: "price-right", style: "equivolume", settings: { minimumWidth: 0.35 } },
    ],
  });
  assert.equal(state.version, 1);
  assert.equal(state.replayPositionSync, true);
  assert.equal(state.charts[0]?.settings.brickSize, 0.5);
  assert.deepEqual(state.charts[0]?.replay, { sourceTimestamp: 1_700_000_500_000, paused: true, speed: 1 });
  assert.equal(state.charts[1]?.settings.volumeScale, 1);
  assert.deepEqual(parseExperimentalChartWorkspaceState(serializeExperimentalChartWorkspaceState(state), "research-main"), state);
});

test("per-style preferences are validated and retained across style changes", () => {
  const state = createExperimentalChartWorkspaceState({
    workspaceId: "studio-main",
    charts: [{
      chartId: "chart-1",
      style: "kagi",
      settings: { reversal: 2 },
      styleSettings: { renko: { brickSize: 0.25 }, kagi: { reversal: 2 } },
    }],
  });
  assert.equal(state.charts[0]?.styleSettings?.renko?.brickSize, 0.25);
  assert.equal(state.charts[0]?.styleSettings?.kagi?.reversal, 2);
  assert.equal(state.charts[0]?.styleSettings?.kagi?.reversalMode, "absolute");
  assert.throws(() => createExperimentalChartWorkspaceState({
    workspaceId: "studio-main",
    charts: [{ chartId: "chart-1", style: "kagi", styleSettings: { renko: { brickSize: -1 } } }],
  }));
  assert.throws(() => createExperimentalChartWorkspaceState({
    workspaceId: "studio-main",
    charts: [{ chartId: "chart-1", style: "kagi", styleSettings: { unknown: {} } as never }],
  }));
});

test("failed restore validates the full envelope before returning any state", () => {
  const original = createExperimentalChartWorkspaceState({ workspaceId: "safe", charts: [{ chartId: "chart-1", style: "candlestick" }] });
  const badDocuments = [
    JSON.stringify({ version: 2, workspaceId: "safe", charts: [] }),
    JSON.stringify({ version: 1, workspaceId: "other", charts: [] }),
    JSON.stringify({ version: 1, workspaceId: "safe", charts: [{ chartId: "same", style: "renko" }, { chartId: "same", style: "kagi" }] }),
    JSON.stringify({ version: 1, workspaceId: "safe", charts: [{ chartId: "chart-1", style: "renko", settings: { brickSize: Number.POSITIVE_INFINITY } }] }),
    JSON.stringify({ version: 1, workspaceId: "safe", charts: [], replayPositionSync: "true" }),
    '{"version":1,"workspaceId":"safe","charts":[],"__proto__":{"polluted":true}}',
  ];
  for (const document of badDocuments) assert.throws(() => parseExperimentalChartWorkspaceState(document, "safe"));
  assert.deepEqual(original.charts.map((entry) => entry.style), ["candlestick"]);
});

test("saved replay cursor accepts source timestamps only and stays paused", () => {
  assert.deepEqual(createExperimentalChartWorkspaceState({ workspaceId: "w", charts: [{ chartId: "chart", style: "line", replay: { sourceTimestamp: 42, speed: 5 } }] }).charts[0]?.replay, { sourceTimestamp: 42, paused: true, speed: 5 });
  assert.throws(() => createExperimentalChartWorkspaceState({ workspaceId: "w", charts: [{ chartId: "chart", style: "line", replay: { sourceTimestamp: 42, paused: false as never } }] }), /paused/);
  assert.throws(() => createExperimentalChartWorkspaceState({ workspaceId: "w", charts: [{ chartId: "chart", style: "line", replay: { sourceTimestamp: -1 } }] }), /timestamp/);
});
