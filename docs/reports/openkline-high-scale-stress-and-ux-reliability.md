# OpenKline — High-Scale Stress Testing, Rendering Optimization & UX Reliability

تاریخ گزارش: ۲۰۲۶-۱۱-۱۸

این سند نتیجهٔ اجرای واقعی روی شاخهٔ `main` است. هدف این مرحله اندازه‌گیری
مقیاس بالا، کاهش allocation در مسیر render و حذف browser-blocking prompt از
terminal بود؛ هیچ API baseline، visibility، license، package publication یا
release تغییری نکرد.

## شناسهٔ Git و دامنهٔ تغییر

| مورد | مقدار |
| --- | --- |
| SHA شروع | `aad823979b2efd202247ed1d25345ccd9b03972e` |
| شاخه | `main` |
| هویت commit | `Akira Yuzai <yuzai.akira@gmail.com>` |
| remote | `origin` → `https://github.com/yuzaiakira/OpenKline.git` |
| visibility | private؛ هیچ تنظیم repository تغییر نکرد |
| SHA پایان کد/پیاده‌سازی | `a30ff576b424c22da2fa782a546fbb81f87da515` |
| SHA نهایی repository | پس از commit این گزارش در handoff ثبت می‌شود |

## محیط و روش

- Linux x86_64 روی AMD EPYC 9V74؛ `lscpu` پنج CPU منطقی نشان می‌دهد و
  `availableParallelism()` برای harness مقدار ۴ را گزارش کرد.
- Node `v24.22.1`، Chromium headless `156.0.0.0`، viewport بنچمارک
  `1440×900` و chart برابر `920×560`.
- دادهٔ OHLCV مصنوعی اما deterministic است: timestampهای UTC یک‌دقیقه‌ای،
  روند و نوسان ثابت، و volume محدود و قابل تکرار.
- زمان‌ها با `performance.now()` گرفته شدند؛ p50 و p95 از نمونه‌های عملیاتی
  پس از warm-up گزارش می‌شوند. `requestAnimationFrame` فقط latency frame را
  اندازه می‌گیرد و به‌تنهایی تضمین ۶۰ FPS نیست.
- هر سناریوی chart در page تازه اجرا شد؛ پس از destroy، canvas و root بررسی و
  page بسته شد. `PerformanceObserver` برای long task نیز فعال بود.

فایل‌های خام این مرحله (gitignored و قابل بازتولید):

- `artifacts/performance-high-scale/high-scale-stress.json`
- `artifacts/performance-high-scale/high-scale-stress-smoke.json`

## نتیجهٔ high-scale chart

| منبع candles | load (ms) | fit p50/p95 (ms) | visible-range p50/p95 (ms) | pan p50/p95 (ms) | zoom p50/p95 (ms) | طول منبع/نمایش | canvas بعد destroy |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10k | 44.4 | 18.0 / 21.8 | 16.3 / 18.3 | 17.3 / 18.1 | 15.8 / 18.0 | 10008 / 10008 | 0 |
| 100k | 229.7 | 15.8 / 52.6 | 16.7 / 18.2 | 16.7 / 19.0 | 16.9 / 18.9 | 100008 / 100008 | 0 |
| 250k | 521.7 | 80.6 / 87.0 | 16.6 / 48.9 | 16.6 / 17.7 | 16.4 / 17.9 | 250008 / 250008 | 0 |
| 500k | 683.7 | 226.0 / 262.0 | 16.6 / 17.6 | 16.0 / 21.4 | 16.7 / 17.6 | 500008 / 500008 | 0 |
| 1M | 1913.1 | 279.5 / 354.0 | 16.7 / 17.0 | 16.5 / 17.0 | 16.6 / 17.0 | 1000008 / 1000008 | 0 |

هر سناریو هشت realtime update، crosshair، ۲۰ frame interval و پنج mount/dispose
چرخه هم داشت. در 1M، heap قبل از destroy حدود `1,164,371,998` بایت و بعد از
GC حدود `114,034,731` بایت بود؛ long-task count برابر ۶ و بیشینهٔ ثبت‌شده
`2430 ms` است. بنابراین نمایش و navigation محدود به viewport کوچک پایدار است،
اما `fitContent` روی کل یک‌میلیون bar هنوز کار سنگین و یک bottleneck شناخته‌شده
است؛ این گزارش ادعای smooth 60 FPS برای fit کامل ندارد.

## ماتریس چندنموداری

| سناریو | مجموع candles | load p50 (ms) | fit p50/p95 (ms) | pan p50/p95 (ms) | zoom p50/p95 (ms) | طول‌ها صحیح | canvas باقی‌مانده |
| --- | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| single-100k | 100k | 115.2 | 38.7 / 43.1 | 16.6 / 17.0 | 16.6 / 17.8 | بله | 0 |
| dual-100k | 200k | 265.4 | 58.2 / 75.6 | 16.7 / 17.3 | 17.7 / 53.1 | بله | 0 |
| quad-100k | 400k | 458.2 | 149.1 / 206.5 | 16.5 / 17.9 | 16.0 / 51.1 | بله | 0 |
| dual-500k | 1M | 1479.7 | 471.4 / 586.1 | 16.4 / 35.8 | 16.7 / 17.9 | بله | 0 |
| quad-250k | 1M | 1497.3 | 472.8 / 547.5 | 11.3 / 28.5 | 16.6 / 17.6 | بله | 0 |

در dual-500k heap قبل از dispose حدود `1,634,817,890` و بعد از GC حدود
`103,813,351` بایت بود؛ در quad-250k این اعداد `1,627,785,450` و
`103,849,659` بودند. این اعداد نشانهٔ عدم نگه‌داری canvas نیستند، اما به‌دلیل
رفتار GC به‌تنهایی اثبات نبود leak محسوب نمی‌شوند؛ invariant قابل مشاهدهٔ
`ownedCanvasesAfterDestroy=0` و طول دقیق همهٔ series حفظ شد.

## watchlist مصنوعی

Harness برای هر ردیف یک `button` واقعی می‌سازد و mount، filter، sort، ۱۰۰ quote
update دسته‌ای، keyboard focus و unmount را می‌سنجد. این catalog مصنوعی است و
به فهرست شش نماد demo در UI terminal ادعای افزودن ۲۰۰۰ نماد نمی‌کند.

| ردیف | mount | filter p50/p95 | sort p50/p95 | quote update p50/p95 | keyboard p50/p95 | DOM بعد cleanup |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 500 | 1.5 ms | 0.2 / 0.5 | 0.6 / 1.3 | 0.1 / 0.2 | 0.7 / 3.7 | 0 |
| 1000 | 3.2 ms | 0.4 / 0.7 | 1.2 / 2.3 | 0.1 / 0.2 | 1.4 / 3.1 | 0 |
| 2000 | 8.4 ms | 1.0 / 3.1 | 3.0 / 5.9 | 0.1 / 0.2 | 4.4 / 9.3 | 0 |

## قبل/بعد و تفسیر bottleneck

جدول زیر artifactهای کنترل‌شدهٔ مرحلهٔ قبلی را با همان harness تاریخی نشان
می‌دهد؛ نتیجهٔ خام این مرحله در جدول‌های بالا با harness جدید high-scale است و
مقایسهٔ عددی مستقیم با آن‌ها ادعای A/B هم‌زمان نیست.

| سناریوی artifact قبلی | قبل | بعدِ مرحلهٔ قبلی | تفسیر |
| --- | ---: | ---: | --- |
| single-100k load | 264.7 ms | 161.1 ms | بهبود مشاهده‌شده، اما اجرای جدید نویز محیطی دارد |
| dual-10k load | 13.2 ms | 11.3 ms | بهبود کوچک؛ canvas cleanup صفر |
| dual-100k visible range | 32.0 / 54.4 | 32.4 / 67.2 | p95 بهتر نشد؛ ادعای universal win نداریم |
| dual-100k pan | 34.3 / 44.4 | 28.0 / 40.6 | median و p95 بهتر، با نوسان frame |
| dual-100k zoom | 30.6 / 56.3 | 29.3 / 62.1 | median کمی بهتر، p95 نوسانی |
| dense candlestick 100k fit/navigation | 16.0 / 33.5 | 23.2 / 31.1 | navigation بهتر؛ fit نوسانی؛ command count حفظ شد |

Bottleneck مشخص‌شده در این تغییر، allocation بی‌دلیل در هر frame بود:
`CanvasRenderer` برای seriesهایی که type آن‌ها قبلاً معلوم است `filter()` روی
آرایهٔ بزرگ می‌ساخت و `ChartModel` نیز برای `candles` و `allCandles` همان کار را
تکرار می‌کرد. اکنون قرارداد type-tagged مدل با castهای محدود و مستند استفاده
می‌شود؛ دادهٔ خام clone/حذف/LOD نمی‌شود و LOD همچنان فقط برای نمایش است. هزینهٔ
باقی‌ماندهٔ fit کامل، پیمایش و aggregation کل domain است و به‌عنوان کار آینده
ثبت شده، نه پنهان‌شده با downsample داده.

## اصلاحات UX و دسترس‌پذیری

- `window.prompt()` و `window.confirm()` از workspace و presetهای terminal حذف
  شدند.
- dialog داخلی original OpenKline برای create/rename/duplicate/delete/reset
  workspace و ذخیرهٔ toolbar/drawing-style preset اضافه شد؛ نام‌ها trim و خالی
  بودن/تکرار workspace با `aria-invalid` و `role=alert` رد می‌شوند.
- input یا دکمهٔ Confirm در بازشدن focus می‌گیرد، Escape و Cancel بدون mutation
  می‌بندند، focus به trigger برمی‌گردد و Tab داخل modal حلقه می‌زند.
- Save با Enter عمل می‌کند؛ backdrop click فقط dialog را می‌بندد؛ component key
  یا remount chart تغییر نکرد.
- اگر کاربر قبل از کامل‌شدن hydration روی Create کلیک کند، default workspace
  به‌صورت امن حفظ می‌شود و workspace جدید آن را overwrite نمی‌کند.

## lifecycle و resource checks

- همهٔ سناریوهای high-scale پس از `destroy()`، canvas را به صفر رساندند.
- نتیجهٔ قبلی lifecycle multi-chart (۲٬۰۰۰ bar در هر پنل، هشت drawing، ۱۰
  iteration و سه dispose cycle) همچنان `leakedRegistrationCycles=0` و canvas صفر
  دارد؛ artifact: `artifacts/performance-after/multi-chart-lifecycle.after.json`.
- هیچ API، worker، provider یا live brokerage path جدیدی اضافه نشد.

## تست‌ها و gateها

| بررسی | نتیجه |
| --- | --- |
| `npm run build` | PASS |
| `npm run typecheck` | PASS |
| `npm test` | **462/462 PASS** |
| `npm run test:terminal-preferences` | **3/3 PASS** |
| terminal Playwright Chromium | **7/7 PASS** |
| کل `npm run test:react:browser` Chromium | **85/85 PASS** |
| `npm --prefix examples/nextjs-app-router run build` | PASS |
| `npm run studio:check` | PASS؛ core مستقل از React/Next |
| `npm run api:inventory` | PASS؛ runtime 319، type 736 |
| `npm run api:diagnostics` | `PASS_ADDITIVE_REVIEW_REQUIRED`؛ finding از قبل موجود `Chart.setDrawingZIndex` |
| `npm run package:smoke` | PASS؛ فقط local pack/install، بدون publish |
| `npm run distribution:check` | PASS؛ مشکلات صفر، بدون release selection |
| high-scale full harness | PASS؛ همهٔ سناریوها status=ok |

Firefox، WebKit و physical mobile در این محیط executable قابل استفاده نداشتند؛
بنابراین فقط Chromium managed ادعا می‌شود. تصاویر آخرین terminal visual matrix:

`artifacts/playwright-results-react/terminal-OpenKline-termina-75f3d-rminal-visual-review-matrix-chromium/`

## وابستگی، محدودیت و gateهای باز

- package runtime و lockfile تغییر نکردند؛ فقط script بازتولید
  `benchmark:high-scale` به manifest اضافه شد و dependency جدیدی نصب نشد.
- 1M و چندنموداری 1M از نظر correctness و cleanup موفق‌اند، اما long task
  `2430 ms` برای fit کامل ثبت شد؛ این یک ریسک performance باقی‌مانده است.
- watchlist stress مصنوعی است؛ virtualized production watchlist با catalog
  واقعی ۲۰۰۰ نماد در این مرحله ساخته نشده است.
- تست physical device، screen reader واقعی و Firefox/WebKit اجرا نشده‌اند.
- `api:diagnostics` همچنان owner review برای additive موجود
  `Chart.setDrawingZIndex` می‌خواهد؛ baseline عمداً adopt یا rewrite نشد.
- backend/account/cloud sync، quote/broker واقعی، WebGL/OffscreenCanvas، npm
  publish، tag/release و public visibility خارج از scope و شروع نشده‌اند.

| وضعیت | مورد |
| --- | --- |
| **COMPLETE** | stress harness و artifactهای 10k تا 1M، multi-chart تا مجموع 1M، watchlist 500/1000/2000، cleanup/lifecycle probes، حذف blocking prompts، focus/validation/restore، تست Chromium و unit gates |
| **PARTIAL** | fit کامل extreme هنوز long-task دارد؛ cross-browser/physical acceptance در محیط موجود نبود؛ watchlist production virtualization انجام نشد |
| **BLOCKED / OWNER GATE** | adoption baseline برای additive `Chart.setDrawingZIndex` نیازمند approval مالک API است |
| **NOT STARTED** | انتشار عمومی، license adoption، brokerage/backend، WebGL و npm publication |

## بازتولید

از ریشهٔ repository و به‌صورت ترتیبی:

```bash
npm run benchmark:high-scale
OPENKLINE_HIGH_SCALE_PROFILE=smoke \
OPENKLINE_HIGH_SCALE_OUTPUT=artifacts/performance-high-scale/high-scale-stress-smoke.json \
node scripts/high-scale-stress-benchmark.mjs
npm run benchmark:multi-chart
npm run benchmark:dense-ohlcv
npm run benchmark:multi-chart-lifecycle
npm run test:terminal-preferences
npm run test:react:browser
```

برای مقایسهٔ قابل اتکا browser، viewport، seed و workload را ثابت نگه دارید و
benchmarkهای سنگین را هم‌زمان اجرا نکنید. harness در صورت crash/timeout سناریو را
با `status=error` در JSON ثبت می‌کند و کل matrix را بی‌دلیل موفق اعلام نمی‌کند.
