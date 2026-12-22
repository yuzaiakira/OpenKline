# 05 — Performance baseline

## Conditions

- Audited code: OpenKline `e182daac3a48fbb4e3f2e35c4340fee12e057b9c`.
- Host: AMD Ryzen 9 7900X3D, 12 cores / 24 logical CPUs, 30.5 GiB RAM; Node `v24.22.1`, npm `11.19.1`; Linux x64.
- Browser: system Chromium `158.0.8127.36`, launched headless through Playwright with `--disable-gpu`; `navigator.userAgent` reported HeadlessChrome 158.0.0.0. Browser viewport and data vary by benchmark below.
- Datasets are deterministic synthetic OHLCV bars beginning 2026-01-01. Results are one local run, not a cross-machine performance guarantee or a cross-project comparison.
- Existing benchmark source: `scripts/browser-benchmark.mjs`, `scripts/dense-ohlcv-browser-benchmark.mjs`, `scripts/chart-workbench-drawing-benchmark.mjs`, and `scripts/multi-chart-lifecycle-benchmark.mjs`.
- Raw command output and generated JSON, when emitted, are retained in the private audit archive; product build outputs remain generated/ignored.

## Chart load, navigation, updates, crosshair, and memory

`npm run benchmark:browser` uses the 1,200×520 vanilla chart, tests 1k/10k/100k candles, times synchronous navigation/update/crosshair calls and RAF update cadence, then destroys the chart. The example contains trend/area/volume, Bollinger, RSI, MACD and stochastic panes.

| Bars | `setData` JS call | 100 chronological updates total / avg | Five historical corrections total / avg | 30-frame RAF cadence | Update work p95 | Crosshair call p95 | Heap sample after update | Heap after destroy | Canvases after destroy |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1,000 | 16.7 ms | 347.6 / 3.476 ms | 40.6 / 8.12 ms | 15.733 ms / 63.56 FPS | 4.8 ms | 0.1 ms | 24.2 MB | 4.95 MB | 0 |
| 10,000 | 70.1 ms | 318.1 / 3.181 ms | 388.5 / 77.7 ms | 15.827 ms / 63.18 FPS | 3.6 ms | 0.1 ms | 83.4 MB | 4.95 MB | 0 |
| 100,000 | 795.6 ms | 298.9 / 2.989 ms | 3,617 / 723.4 ms | 15.870 ms / 63.01 FPS | 4.6 ms | 0.1 ms | 211.7 MB | 4.95 MB | 0 |

At 100k, the exact correction path is notably expensive relative to chronological appends. This benchmark uses one primary candle series; it is not a full workload mix. `navigationMedianMs` stayed 0–0.0x ms in measured synchronous calls, while the 10-call batch was 0.2–0.4 ms. These call timings do not include confirmed completed paint latency. The RAF cadence is timer/frame cadence for the synthetic update loop, not a claim that every scene was visibly presented at 63 FPS.

## Dense series, pixel-column aggregation, drawing, and disposal

`npm run benchmark:dense-ohlcv` uses a 920×560 chart and 1k/10k/100k points for candles, OHLC, hollow candles, Heikin-Ashi, volume and histogram. It instruments Canvas2D `fillRect` and `stroke` call counts. Its “fit/navigation” timing includes two animation-frame waits and therefore has a ~33 ms cadence floor; compare large outliers cautiously.

| 100k series | Source points retained | Fit wait | Navigation wait | Raster commands (`fillRect` / `stroke`) after fit | Notes |
| --- | ---: | ---: | ---: | ---: | --- |
| Candlestick | 100,000 | 30.7 ms | 31.7 ms | 1,684 / 1,708 | Candle display aggregation limits drawing commands to visible pixel columns. |
| OHLC | 100,000 | 28.4 ms | 33.3 ms | 4 / 1,708 | Display command count remains bounded by visible columns. |
| Hollow candle | 100,000 | 33.2 ms | 33.4 ms | 784 / 1,708 | Display command count remains bounded. |
| Heikin-Ashi | 100,000 | 221.9 ms | 147.6 ms | 200,004 / 200,028 | Exact transform/paint path scales with full data; measured slow path. |
| Volume | 100,000 | 105.4 ms | 59.4 ms | 200,002 / 52 | Points are intentionally not candle-aggregated in this benchmark. |
| Histogram | 100,000 | 99.1 ms | 60.1 ms | 200,002 / 52 | Points are intentionally not candle-aggregated in this benchmark. |

All six series removed their one owned canvas on destroy. `npm run benchmark:drawings` creates 10/100/1,000 trend lines on 1,000 candles in a 920×560 chart. Add totals were 12.5/104.6/1,302.8 ms (per-object p50 1.0–1.1 ms, p95 1.5–2.1 ms); pan-to-next-frame p95 stayed 16.9–17.4 ms. The chart reported all drawings and left zero canvases after destroy.

## Multi-chart, synchronization, workspace and disposal

`npm run benchmark:multi-chart-lifecycle` tested 1/2/4 panels, each with 10,000 candles and 8 drawings; 40 crosshair/range samples, 20 workspace serialize/restore samples, and 10 disposal/mount cycles.

| Panels | Setup/load | Crosshair p95 | Serialize p95 | Restore p95 | Mount/dispose p95 | Leaked registrations | Canvases after destroy |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 22.3 ms | 0.4 ms | 2.9 ms | 6.1 ms | 4.8 ms | 0/10 | 0 |
| 2 | 25.9 ms | 0.2 ms | 3.8 ms | 6.6 ms | 7.1 ms | 0/10 | 0 |
| 4 | 49.7 ms | 0.9 ms | 7.9 ms | 18.0 ms | 13.7 ms | 0/10 | 0 |

The benchmark reported identical pre/post-dispose `performance.memory` readings for each sample, so it does not demonstrate heap reclamation. Its chart/data arrays remain referenced through measurement. The canvas and synchronizer cleanup assertions passed; a retained-heap investigation or controlled teardown benchmark is still needed for a memory-release claim.

## Dense indicator rendering (one-off external measurement)

The existing repository benchmark has four analysis indicators in its vanilla example, but no dedicated many-indicator profile. To cover this requested workload, a temporary audit script outside the repository registered all 17 built-in indicators in four panes at a 920×560 viewport, using deterministic 10k and 100k candle fixtures. It recorded 28 output series. This is a focused local observation; detailed output is retained in the private audit archive.

| Bars | 17 indicator add calls total | Per-add p50 / p95 / max | Two-RAF flush wait | Canvas `fillRect` / `stroke` calls | Heap after render |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 10,000 | 350.4 ms | 19.0 / 34.8 / 34.8 ms | 162.1 ms | 24,642 / 5,090 | 76.0 MB |
| 100,000 | 4,108.2 ms | 226.9 / 568.7 / 568.7 ms | 1,570.3 ms | 204,642 / 5,083 | 678.7 MB |

The add timings include synchronous calculation and chart state work; each add schedules rendering. The flush includes frame cadence and queued rendering. At 100k bars, this four-pane/all-indicator case is a substantial responsiveness and heap-pressure hotspot. The measurements do not identify per-indicator root cause; algorithmic profile data and controlled heap teardown are the next evidence needs.

## Coverage gaps and interpretation

- **Dense indicators:** the repository benchmark exercises its example's indicators; the external one-off report above measures all 17 definitions at 10k and 100k bars. Repeated runs, per-indicator profiles, and a controlled retained-heap teardown are still missing.
- **Pan/zoom and crosshair:** source-call p50/p95 are cheap in this run. `dense-ohlcv` and drawing benchmarks include next-frame waits, but they are not high-speed input traces or presentation timestamps.
- **Incremental candles:** chronological update batch and historical correction are measured separately in `benchmark:browser`; the large correction cost is a concrete follow-up target.
- **Large OHLCV:** 100k standard/derived series are measured; 500k/1M full stress profiles were not run.
- **Memory:** browser `performance.memory` is Chromium-only and approximate; 100k one-chart returned close to pre-load heap after destroy, but the 4-panel lifecycle script retained references, making its heap comparison inconclusive.
- **Browser/GPU:** `--disable-gpu` was used in benchmark scripts. These are software-rendering observations and are not comparable to an end-user GPU-backed browser. No Safari, Firefox, or mobile-device measurements are included.
- **Scope:** this record measures OpenKline only. It does not support a relative performance claim about another library.
