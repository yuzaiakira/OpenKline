# Experimental financial replay and workspace state

Replay uses the Chart's authoritative source candles. Renko, Kagi, Line Break,
Point and Figure, Range Bars, and Equivolume derive a display from the inclusive
source prefix at the replay cursor. The cursor is a source candle index or
timestamp, never a synthetic display index. One source candle may generate no
display elements, one element, or several elements.

## Replay a synthetic chart

The following example uses the existing experimental package boundary. The
container and market data remain owned by the application.

```ts
import { createChart } from "openkline";
import { ExperimentalChartPresentation } from "openkline/experimental/chart-styles";

const chart = createChart(container, { autoSize: true, timeZone: "UTC" });
chart.setData(sourceCandles);

const presentation = new ExperimentalChartPresentation(chart, container, sourceCandles, {
  style: "renko",
  financialSettings: { kind: "renko", brickSize: 1 },
});
const replay = presentation.createReplay({
  startAt: sourceCandles[40]!.time,
  speed: 1,
});

const unsubscribe = replay.subscribe((status) => {
  console.log(status.state, status.currentTimestamp, status.currentIndex);
});
replay.start();
replay.stepForward();
replay.seekToTimestamp(sourceCandles[60]!.time);
replay.pause();
replay.exit(); // restore the pre-replay Chart state and full presentation
unsubscribe();
replay.dispose();
presentation.dispose();
chart.destroy();
```

The supported speed values are `0.25`, `0.5`, `1`, `2`, `5`, and `10` in the
application replay controls. The Chart replay API validates its broader
numeric speed range. Seeking resolves to source timestamps and then derives a
fresh prefix. Forward and backward single-bar steps use the transformation
engine's incremental replay state. Rapid arbitrary seeks may reconstruct the
affected financial suffix.

Indicators continue to calculate from original source OHLCV. Their outputs
are mapped into the selected display domain. A repeated source timestamp does
not create repeated indicator calculations. A drawing with an anchor later
than the replay cursor is preserved in the source drawing document but is
withheld from that replay view. It is not relocated or deleted.

## Save an experimental extension

Workspace v1 remains unchanged. Hosts that opt in can store the validated
chart-style extension beside the ordinary workspace document. Store the
extension under the matching host workspace key; do not copy market history,
derived financial arrays, drawing documents, or indicator results into this
envelope.

```ts
import {
  createExperimentalChartWorkspaceState,
  parseExperimentalChartWorkspaceState,
  serializeExperimentalChartWorkspaceState,
} from "openkline/experimental/chart-styles";

const serialized = serializeExperimentalChartWorkspaceState({
  workspaceId: "desk-1",
  charts: [{
    chartId: "price-main",
    style: "renko",
    settings: { brickSize: 1 },
    replay: { sourceTimestamp: sourceCandles[60]!.time, speed: 2, paused: true },
  }],
});
const extension = parseExperimentalChartWorkspaceState(serialized, "desk-1");
const validatedAgain = createExperimentalChartWorkspaceState(extension);
```

On restore, resolve the saved timestamp against the current authoritative
source history. Restore a replay only when that exact source candle is
available; restore it paused. If it is absent or the extension is invalid,
keep the recoverable workspace document and leave replay idle. Application
hosts own storage errors, dirty state, import/export, and recovery dialogs.
Widget and Studio persist style extensions; the Playground persists its
configuration separately. Workbench and Terminal do not persist a replay
cursor across reloads.

## Mixed-domain synchronization

Studio synchronizes crosshair and visible ranges by source time between
standard and synthetic panels. It does not copy a display index from one chart
to another. A source time that has no corresponding synthetic element remains
unmapped. The recipient uses its own source-range mapping and clamping. Symbol
and timeframe synchronization are separate toggles.

The **Synchronize source-time replay across charts** option makes the active
panel the replay leader. Each other panel maps the leader timestamp to its own
latest source candle at or before that time, then rebuilds its own synthetic
prefix. Display indices are never compared. If a recipient has no source bar
at or before the timestamp, it stays out of sync. Follower status callbacks do
not echo back into the group. The setting is stored as a validated
`replayPositionSync` field in Studio's versioned experimental envelope, outside
Workspace v1. The setting restores on workspace reload; replay sessions restore
paused at their saved source timestamp.

A display-only synthetic value must not be used as an execution, screening,
alert, or backtest input. Range Bars built from OHLC candles are deterministic
path approximations; they are not tick-derived bars.
