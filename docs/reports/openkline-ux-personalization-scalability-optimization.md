# OpenKline — گزارش پیاده‌سازی UX، شخصی‌سازی و مقیاس‌پذیری

تاریخ گزارش: ۲۰۲۶-۱۱-۱۸

این سند نتیجهٔ پیاده‌سازی و اندازه‌گیری است، نه یک roadmap. تغییرات روی شاخهٔ
`main` و بدون بازنویسی تاریخچه انجام شد.

## شناسه‌های Git

| مورد | مقدار |
| --- | --- |
| SHA شروع | `ca886f7c419a0e0ff38e16fb3de5b90d689316be` |
| SHA پایان پیاده‌سازی و گیت‌های فنی | `f041c498df2c3ac886cc13102ef5175184fb67e4` |
| شاخه | `main` |
| هویت commit | `Akira Yuzai <yuzai.akira@gmail.com>` |
| مقصد | `origin` → `https://github.com/yuzaiakira/OpenKline.git` |
| وضعیت مقصد | خصوصی؛ visibility تغییر نکرده است |

پس از commit مستندات، SHA نهایی همگام‌سازی در تحویل Git ثبت می‌شود؛ SHA
`f041c498…` همان نقطه‌ای است که کد، تست‌ها و رفتار محصول در آن به پایان رسید.

## خلاصهٔ نتیجه

نمونهٔ `/terminal` اکنون یک terminal قابل شخصی‌سازی و local-first است: command
palette، toolbar قابل مرتب‌سازی، pin/hide و density، presetهای toolbar، ابزارهای
نقاشی محبوب و اخیر، properties و style preset، جست‌وجو و preset پارامترهای
indicator، چند workspace، import/export معتبر، resize پنل‌ها و reset تأییدشده
دارد. هم‌زمان دو بهینه‌سازی کم‌ریسک در مسیر داده/LOD و cleanup اشتراک‌های
multi-chart اعمال شده است.

هیچ WebGL، OffscreenCanvas یا Worker جدیدی به renderer تحمیل نشد؛ Workerهای
موجود KlineScript و backtest دست‌نخورده ماندند. دادهٔ بازار حذف یا downsample
نشده و LOD فقط نمایش را کاهش می‌دهد.

## شواهد پروفایل و روش اندازه‌گیری

محیط benchmark: Linux x64، CPU مدل AMD EPYC 9V74 (۵ logical CPU در container)،
Node `v24.22.1`، Chromium headless `156.0.0.0`، اندازهٔ ترمینال
`1440×900` و dense benchmark برابر `920×560`. زمان‌ها با `performance.now()` و
اسکریپت‌های موجود repository گرفته شده‌اند. فایل‌های خام در artifacts (که
عمداً gitignored هستند) نگهداری شدند:

- `artifacts/performance-baseline/multi-chart.before.json`
- `artifacts/performance-after/multi-chart.after.json`
- `artifacts/performance-baseline/dense-ohlcv.before.json`
- `artifacts/performance-after/dense-ohlcv.after.json`
- `artifacts/performance-after/multi-chart-lifecycle.after.json`
- `artifacts/performance-baseline/studio-lifecycle.before.json`

هر اجرای `multi-chart` یک مشاهدهٔ قابل بازتولید برای هر سناریو است، نه یک
ادعای آماری چندروزه. به همین دلیل اعداد noisy با صراحت گزارش شده‌اند و از
ادعای ۶۰ FPS در extreme data خودداری شده است.

### جدول قبل/بعد

| سناریو | قبل | بعد | تغییر مشاهده‌شده | نتیجهٔ صحت |
| --- | ---: | ---: | ---: | --- |
| بارگذاری single chart با ۱۰۰k candle | 264.7 ms | 161.1 ms | `-103.6 ms`، حدود `-39.1%` | طول داده و canvas cleanup حفظ شد |
| بارگذاری dual chart با ۱۰k+۱۰k | 13.2 ms | 11.3 ms | `-14.4%` | `remainingOwnedCanvases=0` |
| visual visible-range در dual 100k (median / p95) | 32.0 / 54.4 ms | 32.4 / 67.2 ms | نوسانی، p95 بهتر نشد | draw path و داده صحیح |
| visual pan در dual 100k (median / p95) | 34.3 / 44.4 ms | 28.0 / 40.6 ms | median `-18.4%`، p95 `-8.6%` | همگام‌سازی حفظ شد |
| visual zoom در dual 100k (median / p95) | 30.6 / 56.3 ms | 29.3 / 62.1 ms | median کمی بهتر، p95 نوسانی | بدون ادعای FPS |
| dense candlestick با ۱۰۰k (fit / navigation) | 16.0 / 33.5 ms | 23.2 / 31.1 ms | navigation `-7.2%`، fit نوسانی | command count دقیقاً `841 fillRect / 844 stroke`؛ canvas بعد dispose برابر `0` |

بنابراین هدف کاهش ۲۰–۳۰٪ برای تمام p95ها محقق نشده و این موضوع به‌عنوان ریسک
ثبت شده است؛ اجرای single-100k و کاهش allocation در LOD شواهد مثبت دارند، اما
dual-100k به اجرای چندنمونه‌ای و trace واقعی بیشتری نیاز دارد.

### lifecycle و منابع

`multi-chart-lifecycle` با ۲٬۰۰۰ bar در هر پنل، ۸ drawing، ۱۰ iteration و ۳
dispose cycle اجرا شد:

| پنل | load | restore p95 | leaked registrations | canvas باقی‌مانده |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 18.4 ms | 6.4 ms | 0 | 0 |
| 2 | 19.4 ms | 7.2 ms | 0 | 0 |
| 4 | 37.4 ms | 11.2 ms | 0 | 0 |

این نتیجه از cleanup صریح `indicatorChange`/`dataUpdated` و unregister شدن
`ChartSynchronizationController` در remount، active-panel change و disposal
پشتیبانی می‌کند. heap قبل/بعد به‌تنهایی به‌عنوان اثبات leak تفسیر نشده است.

## تغییرات rendering و data handling

1. `SeriesCollection` برای `CandleStore` مستقیماً `getTimes()` را می‌خواند و
   دیگر برای محاسبهٔ محور زمانی کل candleها را clone/map نمی‌کند.
2. `prepareCandleRenderPoints` در LOD آرایهٔ موقت همهٔ xها را پیشاپیش نمی‌سازد؛
   x فقط هنگام نیاز محاسبه می‌شود و bucketهای extrema همان قرارداد قبلی را
   حفظ می‌کنند.
3. در terminal، candleها، filtered watchlist و فهرست indicatorها memoized شده
   و تغییرات unrelated UI chart را remount نمی‌کنند.
4. Multi-chart اکنون همهٔ unsubscribeها را نگه می‌دارد و پیش از subscribe مجدد
   و در cleanup آزاد می‌کند؛ chart identity و مسیر synchronization حفظ شده است.
5. هیچ datafeed، trading calendar، قیمت OHLC، timestamp یا indicator output
   دور ریخته نشده است.

## قابلیت‌های شخصی‌سازی‌شده

- Command palette با `Ctrl/Cmd+K`: جست‌وجوی symbol، timeframe، chart style،
  indicator، drawing، layout، workspace و actionهای save/restore/reset؛
  ArrowUp/ArrowDown، Enter و Escape واقعاً عمل می‌کنند.
- Toolbar: move-up/move-down قابل دسترس با keyboard/touch، pin/unpin، hide/show
  ابزارهای optional، reset defaults، density فشرده/راحت و preset نام‌گذاری‌شده
  برای save/apply.
- Drawing rail: trend line، horizontal/ray، Fibonacci، rectangle، text،
  channel، range و position tools؛ favorite/recent، active state، حذف، color،
  line width، visibility، lock و style preset.
- Indicators: جست‌وجو، add/remove از registry موجود، period برای indicatorهایی
  که واقعاً period دارند، favorite و parameter preset. پارامتر ساختگی اضافه
  نشده است.
- Workspace: create، rename، duplicate، switch، save خودکار، reset با
  confirmation، delete با confirmation، default/favorite، import/export JSON
  و layoutهای ۱/۲/۴ chart.
- UI: sidebar و bottom dock قابل resize، double-click برای reset اندازه،
  fullscreen، compact/comfortable، empty/error/status feedback و chart-first
  mobile layout.

## persistence و migration

`examples/nextjs-app-router/app/terminal/terminal-preferences.ts` یک مرز مستقل
از React است:

- schema نسخهٔ `1` با key `openkline-terminal-preferences-v1`؛
- workspace envelope نسخهٔ `2` که از `Chart.serializeWorkspace` و
  `Chart.restoreWorkspace` موجود استفاده می‌کند؛
- migration یک‌باره از key قدیمی `openkline-terminal-workspace-v2` بدون حذف
  منبع قدیمی؛
- validation برای نسخه، id تکراری، یک default دقیق، محدودهٔ اندازه‌ها، presetها
  و state اجباری؛
- JSON نامعتبر، نسخهٔ ناشناخته، shape خراب و خطای quota fail-closed هستند و
  دادهٔ فعلی overwrite نمی‌شود؛ پیام خطا در footer وضعیت دیده می‌شود؛
- import ابتدا کامل parse/validate می‌شود، سپس اعمال می‌گردد؛ state chart قبل
  از restore با validator host بررسی می‌شود؛
- تغییرات UI به‌صورت خودکار در localStorage نوشته می‌شوند و export همان سند
  canonical را دانلود می‌کند.

هیچ backend، account system یا cloud sync اضافه نشده است.

## دسترس‌پذیری و UX

کنترل‌های جدید label و role معنادار، `aria-expanded`/`aria-pressed`، dialogهای
قابل تشخیص، `aria-live` برای OHLC/status، focus-visible، touch target مناسب،
keyboard navigation در palette و move controls و `prefers-reduced-motion` دارند.
خلاصهٔ متنی chart در integration موجود حفظ شد. تست واقعی فیزیکی screen reader
یا device لمسی انجام نشده و چنین قبولی ادعا نمی‌شود. نام workspace و preset هنوز
از browser prompt سبک استفاده می‌کند؛ برای حذف کامل blocking prompt می‌توان
بعداً dialog داخلی هم‌الگوی Studio افزود.

## تست‌ها و verification

گیت‌های زیر موفق شدند:

- `npm run build`
- `npm run typecheck`
- `npm test` → **462/462**
- `npm run test:terminal-preferences` → **3/3**
- `npm run studio:check`
- `npm run api:inventory` → pass، `runtimeExports=319` و `typeExports=736`
- `npm run api:diagnostics` → `PASS_ADDITIVE_REVIEW_REQUIRED`
- `npm run package:smoke`
- `npm run distribution:check`
- `npm --prefix examples/nextjs-app-router run build`
- terminal Playwright Chromium → **7/7**
- کل `tests/react-browser` روی Chromium → **85/85**
- benchmarkهای multi-chart، dense OHLCV و lifecycle با artifacts بالا

در Playwright محلی Firefox/WebKit binary موجود نبود؛ تنها Chromium managed در
این محیط اجرا شد. هیچ physical-device acceptance گزارش نشده است.

## تغییر وابستگی

هیچ package runtime جدیدی نصب نشد و lockfile تغییر نکرد. تنها metadata
`"type": "module"` به package مثال Next اضافه شد تا ماژول مستقل preferences در
focused TypeScript test بدون وابستگی runtime ترجمه شود؛ build Next و package
smoke هر دو موفق‌اند.

## وضعیت دامنه و ریسک‌ها

| وضعیت | موارد |
| --- | --- |
| **COMPLETE** | terminal customization و command palette؛ toolbar/drawing/indicator presets؛ چند workspace با migration، validation، auto-save و import/export؛ resize/reset؛ direct CandleStore time lookup؛ LOD allocation reduction؛ multi-chart listener cleanup؛ تست واحد و Playwright؛ حفظ Core مستقل از React/Next |
| **PARTIAL** | همهٔ p95های dual-100k بهتر نشدند؛ extreme یک‌میلیون candle، watchlist واقعی ۵۰۰–۲۰۰۰ نماد و stress طولانی‌مدت این نوبت اجرا نشدند؛ Firefox/WebKit و physical screen-reader/device در محیط حاضر نبودند؛ naming prompt هنوز blocking است |
| **NOT STARTED** | backend/account/cloud workspace sync، quote/broker اتصال واقعی، WebGL/OffscreenCanvas renderer، npm publication/release/tag و تغییر visibility |
| **BLOCKED / OWNER GATE** | `npm run api:diagnostics` یک additive از پیش موجود `Chart.setDrawingZIndex` را با وضعیت `PASS_ADDITIVE_REVIEW_REQUIRED` گزارش می‌کند. baseline عمومی عمداً تغییر نکرد و approval مالک API لازم است. |

## بازتولید

از ریشهٔ repository و به‌صورت ترتیبی اجرا کنید:

```bash
npm run build
npm run typecheck
npm test
npm run test:terminal-preferences
npm run benchmark:multi-chart
npm run benchmark:dense-ohlcv
OPENKLINE_MULTI_CHART_BARS=2000 \
OPENKLINE_MULTI_CHART_ITERS=10 \
OPENKLINE_MULTI_CHART_DISPOSE_CYCLES=3 \
npm run benchmark:multi-chart-lifecycle
npm run benchmark:studio-lifecycle
npm --prefix examples/nextjs-app-router run build
OPENKLINE_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium \
npm run test:react:browser
```

برای مقایسهٔ معتبر، browser build، viewport، seed و متغیرهای workload را ثابت
نگه دارید و benchmarkها را هم‌زمان اجرا نکنید. `studio-lifecycle` در این محیط
خروجی baseline را تولید کرد اما اجرای کامل طولانی بود؛ آن را به‌عنوان مقایسهٔ
قبل/بعد استفاده نکنید.

## تصاویر

آخرین ماتریس visual review در این مسیر است:

`artifacts/playwright-results-terminal-final-ux-4/terminal-OpenKline-termina-75f3d-rminal-visual-review-matrix-chromium/`

شامل نسخه‌های dark/light در `1440×900` و `1920×1080`، و نماهای mobile در
`320×844` و `390×844` و tablet در `1024×768` است.
