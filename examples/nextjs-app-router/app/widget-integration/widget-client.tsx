"use client";

/**
 * Internal Next.js client-only Widget bridge.
 *
 * PROPOSAL — NOT A PUBLISHED API. Imports the internal Widget module path via
 * the local openkline workspace mapping used by this example app. React remains
 * optional; Core/Widget do not depend on Next.js.
 */
import { StrictMode, useEffect, useRef, useState } from "react";
import type { Candle, Datafeed } from "openkline";

type ChartState = {
  id: string;
  active: boolean;
  symbol: string | null;
  timeframe: string | null;
  requestedSymbol: string | null;
  requestedTimeframe: string | null;
  identityStatus: string;
  hasData: boolean;
  error: string | null;
  barCount: number;
  barIntervalMs: number | null;
  firstClose: number | null;
};

type WidgetState = {
  status: string;
  activeChartId: string;
  error: string | null;
  charts: readonly ChartState[];
};

type WidgetChartSnapshot = Omit<ChartState, "barCount" | "barIntervalMs" | "firstClose">;

type InternalWidget = {
  getState(): Omit<WidgetState, "charts"> & { charts: readonly WidgetChartSnapshot[] };
  getCharts(): ReadonlyMap<string, { getData(): readonly Candle[] }>;
  getDiagnostics(): { destroyed: boolean; canvasCount: number; chartCount: number; pendingDataRequest: boolean };
  setActiveChartId(id: string): void;
  setDatafeed(datafeed: Datafeed, query: { symbol: string; timeframe: string; from: number; to: number }): Promise<void>;
  addIndicator(id: string, options?: object): string;
  subscribe(listener: (event: { type: string }) => void): () => void;
  destroy(): void;
};

type CreateWidget = (options: {
  container: HTMLElement;
  chartOptions?: { autoSize?: boolean; theme?: "light" | "dark" };
  layout?: "single" | "two-horizontal";
}) => InternalWidget;

const timeframeMs: Readonly<Record<string, number>> = {
  "1m": 60_000,
  "5m": 5 * 60_000,
  "15m": 15 * 60_000,
  "1h": 60 * 60_000,
  "4h": 4 * 60 * 60_000,
  "1d": 24 * 60 * 60_000,
};

const symbolBases: Readonly<Record<string, number>> = {
  "NXT-USD": 120,
  "BTC-USD": 42_000,
  "ETH-USD": 2_400,
  "SLOW-USD": 80,
  // Deterministic fixtures for the empty-state and datafeed-error browser cases.
  "EMPTY-USD": 10,
  "FEED-ERROR-USD": 20,
};

function abortError(): Error {
  return Object.assign(new Error("The operation was aborted"), { name: "AbortError" });
}

function throwIfAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) throw abortError();
}

function delay(milliseconds: number, signal: AbortSignal | undefined): Promise<void> {
  throwIfAborted(signal);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, milliseconds);
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError());
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

const demoDatafeed: Datafeed = {
  async resolveSymbol(symbol, signal) {
    throwIfAborted(signal);
    if (symbolBases[symbol] === undefined) throw new Error(`Unknown local demo symbol: ${symbol}`);
    return { symbol, timezone: "UTC", pricePrecision: symbol === "BTC-USD" ? 2 : 3 };
  },
  async getBars(query) {
    throwIfAborted(query.signal);
    const base = symbolBases[query.symbol];
    const interval = timeframeMs[query.timeframe];
    if (base === undefined) throw new Error(`Unknown local demo symbol: ${query.symbol}`);
    if (interval === undefined) throw new Error(`Unsupported local demo timeframe: ${query.timeframe}`);
    if (query.symbol === "FEED-ERROR-USD") throw new Error("Simulated local datafeed failure");
    if (query.symbol === "SLOW-USD") await delay(180, query.signal);
    else await delay(12, query.signal);
    throwIfAborted(query.signal);
    if (query.symbol === "EMPTY-USD") return [];

    const start = Date.UTC(2026, 0, 1);
    const candles: Candle[] = Array.from({ length: 48 }, (_, index) => {
      const close = base + Math.sin(index / 4) * Math.max(base * 0.006, 0.5) + index * Math.max(base * 0.0007, 0.03);
      return {
        time: start + index * interval,
        open: close - Math.max(base * 0.0004, 0.02),
        high: close + Math.max(base * 0.001, 0.08),
        low: close - Math.max(base * 0.001, 0.08),
        close,
        volume: 800 + index * 9,
      };
    });
    return candles.filter((candle) => candle.time >= query.from && candle.time < query.to);
  },
};

function query(symbol: string, timeframe: string) {
  return { symbol, timeframe, from: 0, to: Number.MAX_SAFE_INTEGER };
}

function readWidgetState(widget: InternalWidget): WidgetState {
  const snapshot = widget.getState();
  const charts = widget.getCharts();
  return {
    ...snapshot,
    charts: snapshot.charts.map((chart) => {
      const data = charts.get(chart.id)?.getData() ?? [];
      return {
        ...chart,
        barCount: data.length,
        barIntervalMs: data.length < 2 ? null : data[1]!.time - data[0]!.time,
        firstClose: data[0]?.close ?? null,
      };
    }),
  };
}

function useInternalWidgetFactory(): CreateWidget | null {
  const [factory, setFactory] = useState<CreateWidget | null>(null);
  useEffect(() => {
    let cancelled = false;
    // Relative path to built internal Widget entry (not a published package export).
    void import("../../../../dist/src/widget/index.js").then((module) => {
      if (!cancelled) setFactory(() => module.createOpenKlineWidget as CreateWidget);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return factory;
}

function WidgetHost({ remountKey }: { remountKey: number }) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const widgetRef = useRef<InternalWidget | null>(null);
  const createWidget = useInternalWidgetFactory();
  const [events, setEvents] = useState<string[]>([]);
  const [snapshot, setSnapshot] = useState<WidgetState | null>(null);
  const [diagnostics, setDiagnostics] = useState({ canvasCount: 0, chartCount: 0, pendingDataRequest: false });
  const [initializationError, setInitializationError] = useState<string | null>(null);

  useEffect(() => {
    if (createWidget === null || hostRef.current === null) return;
    const host = hostRef.current;
    // Guard against Strict Mode double-invoke creating two live Widgets.
    widgetRef.current?.destroy();
    let disposed = false;
    const widget = createWidget({
      container: host,
      chartOptions: { autoSize: true, theme: "dark" },
      layout: "two-horizontal",
    });
    widgetRef.current = widget;

    const refresh = () => {
      if (disposed || widgetRef.current !== widget) return;
      const next = readWidgetState(widget);
      const currentDiagnostics = widget.getDiagnostics();
      if (next.status !== "error" && next.error === null) setInitializationError(null);
      setSnapshot(next);
      setDiagnostics({
        canvasCount: currentDiagnostics.canvasCount,
        chartCount: currentDiagnostics.chartCount,
        pendingDataRequest: currentDiagnostics.pendingDataRequest,
      });
    };
    const unsubscribe = widget.subscribe((event) => {
      if (disposed || widgetRef.current !== widget) return;
      setEvents((previous) => [...previous.slice(-12), event.type]);
      refresh();
    });
    refresh();

    void (async () => {
      try {
        widget.setActiveChartId("chart-1");
        await widget.setDatafeed(demoDatafeed, query("NXT-USD", "1m"));
        if (disposed || widgetRef.current !== widget) return;
        widget.addIndicator("SMA", { pane: "main", period: 5 });
        widget.setActiveChartId("chart-2");
        await widget.setDatafeed(demoDatafeed, query("ETH-USD", "5m"));
        if (disposed || widgetRef.current !== widget) return;
        widget.setActiveChartId("chart-1");
      } catch (error) {
        if (!disposed && widgetRef.current === widget) {
          setInitializationError(error instanceof Error ? error.message : String(error));
          refresh();
        }
      }
    })();

    return () => {
      disposed = true;
      unsubscribe();
      widget.destroy();
      if (widgetRef.current === widget) widgetRef.current = null;
    };
  }, [createWidget, remountKey]);

  const ready = snapshot?.charts.length === 2
    && snapshot.charts.every((chart) => chart.identityStatus === "confirmed" && chart.hasData && chart.barCount > 0);

  return (
    <section>
      <div
        ref={hostRef}
        data-openkline-widget-host=""
        style={{ width: "100%", height: 520, border: "1px solid #334155", borderRadius: 8 }}
      />
      <pre data-openkline-widget-events="">{events.join(",")}</pre>
      <p data-openkline-widget-ready="">{ready ? "ready" : "pending"}</p>
      <p data-openkline-widget-state={snapshot?.status ?? "initializing"}>state={snapshot?.status ?? "initializing"}</p>
      {initializationError !== null && <p role="alert" data-openkline-widget-initialization-error="">{initializationError}</p>}
      <ol data-openkline-chart-state="">
        {snapshot?.charts.map((chart) => (
          <li
            key={chart.id}
            data-openkline-chart-state-id={chart.id}
            data-active={String(chart.active)}
            data-symbol={chart.symbol ?? ""}
            data-timeframe={chart.timeframe ?? ""}
            data-requested-symbol={chart.requestedSymbol ?? ""}
            data-requested-timeframe={chart.requestedTimeframe ?? ""}
            data-identity-status={chart.identityStatus}
            data-has-data={String(chart.hasData)}
            data-bar-count={String(chart.barCount)}
            data-bar-interval-ms={chart.barIntervalMs === null ? "" : String(chart.barIntervalMs)}
            data-first-close={chart.firstClose === null ? "" : String(chart.firstClose)}
            data-error={chart.error ?? ""}
          >
            {chart.id}: {chart.symbol ?? chart.requestedSymbol ?? "unbound"} · {chart.timeframe ?? chart.requestedTimeframe ?? "—"} · {chart.barCount} bars
          </li>
        ))}
      </ol>
      <output
        data-openkline-widget-diagnostics=""
        data-canvas-count={String(diagnostics.canvasCount)}
        data-chart-count={String(diagnostics.chartCount)}
        data-pending-data-request={String(diagnostics.pendingDataRequest)}
      />
      <p data-openkline-widget-remount="{remountKey}">remount={remountKey}</p>
    </section>
  );
}

export default function WidgetIntegrationClient() {
  const [remountKey, setRemountKey] = useState(0);
  const [mounted, setMounted] = useState(true);

  return (
    <main style={{ maxWidth: 960, margin: "1.5rem auto", padding: "0 1rem", fontFamily: "system-ui, sans-serif" }}>
      <h1>Internal Widget — Next.js client integration</h1>
      <p>
        Client-only DOM initialization with a deterministic local datafeed. No server Datafeed, authentication, or OpenKline backend.
        Import path is the internal Widget module — <strong>not a published package API</strong>.
      </p>
      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        <button type="button" onClick={() => setRemountKey((value) => value + 1)}>Remount</button>
        <button type="button" onClick={() => setMounted((value) => !value)}>{mounted ? "Unmount" : "Mount"}</button>
      </div>
      <StrictMode>
        {mounted ? <WidgetHost remountKey={remountKey} /> : <p data-openkline-widget-unmounted="">Widget unmounted</p>}
      </StrictMode>
    </main>
  );
}
