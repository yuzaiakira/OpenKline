import { useEffect, useRef, useState, type JSX } from "react";
import {
  DeterministicScreenerMarketDataProvider,
  KlineScriptWorkerRuntime,
  createBacktestWorker,
  createPortfolioBacktestWorker,
  createScreenerWorker,
  type Candle,
  type Chart,
  type OpenKlinePlugin,
  type SeriesApi,
  type SeriesPoint,
  type SeriesType,
} from "openkline";

interface Props {
  readonly exampleId: string;
  readonly chart: Chart | null;
  readonly series: SeriesApi<SeriesPoint> | null;
  readonly candles: readonly Candle[];
  readonly style: SeriesType;
}

interface OwnedWorker { cancel(): void; dispose(): void; }

function updatedCandle(candle: Candle, index: number): Candle {
  const close = Math.max(0.01, candle.close + Math.sin(index * 0.63) * Math.max(candle.close * 0.001, 0.01));
  return { ...candle, open: candle.close, close, high: Math.max(candle.high, close), low: Math.min(candle.low, close), volume: (candle.volume ?? 0) + index + 1 };
}

export function ExampleActions({ exampleId, chart, series, candles, style }: Props): JSX.Element | null {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const activeWorker = useRef<OwnedWorker | null>(null);
  const replay = useRef<ReturnType<Chart["createReplay"]> | null>(null);
  const pluginHandle = useRef<ReturnType<Chart["installPlugin"]> | null>(null);
  const sequence = useRef(0);

  useEffect(() => () => {
    sequence.current += 1;
    activeWorker.current?.cancel();
    activeWorker.current?.dispose();
    replay.current?.dispose();
    pluginHandle.current?.dispose();
  }, []);

  async function runWorker(): Promise<void> {
    if (busy) return;
    const request = ++sequence.current;
    setBusy(true);
    setStatus("Worker is starting with this local deterministic fixture…");
    try {
      let output: string;
      if (exampleId === "klinescript") {
        const runtime = new KlineScriptWorkerRuntime();
        const task = runtime.execute('indicator("Docs fixture")\nplot(close, title="Close")', candles);
        activeWorker.current = { cancel: () => { task.cancel(); }, dispose: () => runtime.dispose() };
        const result = await task.promise;
        output = `${result.outputs[0]?.points.length ?? 0} exact close values from the KlineScript Worker`;
      } else if (exampleId === "backtesting") {
        const worker = createBacktestWorker({ strategy: "EMA_TREND", parameters: { period: 2 }, candles, initialCapital: 10_000, positionSizing: { type: "fixed-quantity", quantity: 1 }, commission: { type: "percent", value: 0 }, slippage: { type: "percent", value: 0 } });
        activeWorker.current = worker;
        const result = await worker.run();
        output = `${result.trades.length} trades · final equity ${result.finalAccount.equity.toFixed(2)} (simulated)`;
      } else if (exampleId === "portfolio") {
        const worker = createPortfolioBacktestWorker({ accountCurrency: "USD", initialCapital: 10_000, instruments: [{ id: "DOCS-FIXTURE", symbol: "DOCS-FIXTURE", quoteCurrency: "USD", timeframe: "1h", candles, strategy: { strategy: "EMA_TREND", parameters: { period: 2 } } }], positionSizing: { type: "fixed-quantity", quantity: 1 }, commission: { type: "percent", value: 0 }, slippage: { type: "percent", value: 0 } });
        activeWorker.current = worker;
        const result = await worker.run();
        output = `Portfolio run completed · ${result.trades.length} trades · ${result.accountCurrency} (simulated)`;
      } else {
        const provider = new DeterministicScreenerMarketDataProvider({ symbolCount: 2, barsPerInstrument: candles.length, pageSize: candles.length });
        const universe = provider.getUniverse();
        const tasks = await Promise.all(universe.instruments.map(async (instrument) => ({ instrument, bars: (await provider.getHistory({ instrument, timeframe: "1h", limit: candles.length })).bars })));
        const worker = createScreenerWorker({ ruleSet: { version: 1, id: "docs-positive-close", name: "Positive close", root: { type: "price-threshold", field: "close", operator: ">", value: 0 } }, timeframe: "1h", generation: 1, tasks });
        activeWorker.current = worker;
        const result = await worker.run();
        output = `${result.counts.matched} of ${result.counts.evaluated} deterministic instruments matched`;
      }
      if (sequence.current === request) setStatus(output);
    } catch (reason) {
      if (sequence.current === request) setStatus("Worker error: " + (reason instanceof Error ? reason.message : String(reason)));
    } finally {
      if (sequence.current === request) {
        activeWorker.current?.dispose();
        activeWorker.current = null;
        setBusy(false);
      }
    }
  }

  if (["drawings", "drawing-persistence", "live", "history", "replay", "plugin"].includes(exampleId)) return <section className="example-actions" aria-label="Interactive example controls">
    {exampleId === "drawings" ? <button className="secondary-button small-button" disabled={chart === null} onClick={() => { try { chart?.startDrawing("trend-line"); setStatus("Trend line selected. Place its anchors on the chart."); } catch (reason) { setStatus(reason instanceof Error ? reason.message : String(reason)); } }}>Select trend line</button> : null}
    {exampleId === "drawing-persistence" ? <><button className="secondary-button small-button" disabled={chart === null} onClick={() => { try { const json = JSON.stringify(chart?.serializeDrawings() ?? { version: 1, drawings: [] }); localStorage.setItem("openkline-example-drawings-v1", json); setStatus("Validated drawing document saved locally."); } catch (reason) { setStatus("Save failed: " + (reason instanceof Error ? reason.message : String(reason))); } }}>Save drawing document</button><button className="secondary-button small-button" disabled={chart === null} onClick={() => { try { const text = localStorage.getItem("openkline-example-drawings-v1"); if (text === null) throw new Error("No local drawing document has been saved yet."); chart?.restoreDrawings(JSON.parse(text)); setStatus("Saved drawing document restored."); } catch (reason) { setStatus("Restore failed: " + (reason instanceof Error ? reason.message : String(reason))); } }}>Restore saved drawings</button></> : null}
    {exampleId === "live" ? <button className="secondary-button small-button" disabled={chart === null || series === null || candles.length === 0} onClick={() => { const last = candles.at(-1); if (last === undefined) return; const next = updatedCandle(last, sequence.current + 1); try { chart?.update(next); series?.update(next); sequence.current += 1; setStatus("One deterministic chronological bar appended to the chart."); } catch (reason) { setStatus(reason instanceof Error ? reason.message : String(reason)); } }}>Append simulated bar</button> : null}
    {exampleId === "history" ? <button className="secondary-button small-button" disabled={chart === null || series === null || candles.length === 0} onClick={() => { const first = candles[0]; if (first === undefined) return; const previous = { ...first, time: first.time - 3_600_000, open: first.open * 0.995, high: first.high * 0.995, low: first.low * 0.995, close: first.close * 0.995 }; const next = [previous, ...candles]; try { chart?.setData(next); series?.setData(style === "line" || style === "area" || style === "baseline" ? next.map((bar) => ({ time: bar.time, value: bar.close })) : next); setStatus("Earlier deterministic history loaded with original timestamps preserved."); } catch (reason) { setStatus(reason instanceof Error ? reason.message : String(reason)); } }}>Load earlier history</button> : null}
    {exampleId === "replay" ? <><button className="secondary-button small-button" disabled={chart === null || candles.length < 2} onClick={() => { if (chart === null) return; try { replay.current?.dispose(); replay.current = chart.createReplay({ source: candles, startAt: candles[0]?.time }); replay.current.start(); replay.current.stepForward(); setStatus(`Replay stepped · ${replay.current.getStatus().currentIndex ?? 0} of ${candles.length} bars revealed.`); } catch (reason) { setStatus("Replay error: " + (reason instanceof Error ? reason.message : String(reason))); } }}>Step replay</button><button className="secondary-button small-button" disabled={replay.current === null} onClick={() => { replay.current?.exit(); replay.current?.dispose(); replay.current = null; setStatus("Replay exited and released."); }}>Exit replay</button></> : null}
    {exampleId === "plugin" ? <><button className="secondary-button small-button" disabled={chart === null || pluginHandle.current !== null} onClick={() => { try { const plugin: OpenKlinePlugin = { metadata: { id: "docs-command-example", name: "Documentation Command Example", version: "0.1.0", apiVersion: 1, description: "A local trusted example command." }, setup(context) { context.state.set("enabled", true); context.commands.register({ id: "docs-command-example.ping", title: "Documentation plugin status", execute: () => "Plugin command ran." }); } }; pluginHandle.current = chart?.installPlugin(plugin) ?? null; setStatus("Trusted first-party example plugin installed with one command."); } catch (reason) { setStatus("Plugin error: " + (reason instanceof Error ? reason.message : String(reason))); } }}>Install example plugin</button><button className="secondary-button small-button" disabled={pluginHandle.current === null} onClick={() => { try { pluginHandle.current?.dispose(); pluginHandle.current = null; setStatus("Plugin removed and its registrations disposed."); } catch (reason) { setStatus("Plugin removal failed: " + (reason instanceof Error ? reason.message : String(reason))); } }}>Remove example plugin</button></> : null}
    {status ? <span className="example-action-status" role="status">{status}</span> : null}
  </section>;

  if (["klinescript", "backtesting", "portfolio", "screening"].includes(exampleId)) return <section className="example-actions" aria-label="Worker example controls"><button className="secondary-button small-button" disabled={busy} onClick={() => void runWorker()}>{busy ? "Running packaged Worker…" : "Run local Worker example"}</button><button className="secondary-button small-button" disabled={!busy} onClick={() => { activeWorker.current?.cancel(); activeWorker.current?.dispose(); sequence.current += 1; activeWorker.current = null; setBusy(false); setStatus("Worker request cancelled and disposed."); }}>Cancel</button>{status ? <span className="example-action-status" role="status">{status}</span> : <span className="muted-copy">Runs local deterministic data in the packaged Worker interface; no remote service is used.</span>}</section>;
  return null;
}
