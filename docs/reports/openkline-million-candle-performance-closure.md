# OpenKline — بستن شکاف responsiveness در مقیاس یک‌میلیون کندل

تاریخ گزارش: ۲۰۲۶-۱۱-۱۸

وضعیت این گزارش: **PARTIAL در ماتریس مرورگر؛ COMPLETE در دامنهٔ Chromium قابل
اجرا**. تمام تغییرات، benchmarkهای قابل اجرا و gateهای مالکیت در محیط فعلی
موفق بودند؛ Firefox، WebKit و مرورگرهای Playwright-managed به‌دلیل نبودن binary
در محیط اجرا نشدند و عمداً PASS اعلام نشده‌اند.

## دامنه، هویت Git و حاکمیت انتشار

| مورد | مقدار |
| --- | --- |
| repository | `yuzaiakira/OpenKline` |
| remote | `origin` → `https://github.com/yuzaiakira/OpenKline.git` |
| visibility | `PRIVATE`؛ با GitHub API مستقل تأیید شد |
| branch | `main`؛ upstream=`origin/main` |
| SHA شروع | `9841fd49a9a1ad544a54b9c5db0f45ece162e7c7` |
| SHA پیاده‌سازی | `95abcec8d5d8804a100ba22738e1a401c9816afd` |
| هویت commit | `Akira Yuzai <yuzai.akira@gmail.com>` |

این مرحله visibility، license، API baseline، package publication، tag/release یا
تنظیمات repository را تغییر نداد. هیچ force push یا history rewrite انجام
نشد؛ تغییرات فقط با commit معمولی روی `main` آمادهٔ push هستند.

## محیط و روش اندازه‌گیری

- Linux x86_64، AMD EPYC 9V74، Node `v24.22.1`، npm `11.9.0` و Chromium
  headless `156.0.8078.79`؛ benchmark chart با viewport `1440×900` و plot
  تقریباً `920×560` اجرا شد.
- دادهٔ OHLCV و catalog نمادها deterministic هستند. هر سناریو در page/chart
  جدا اجرا شد، سپس `destroy()`، canvas و registrationها بررسی شدند.
- زمان‌ها با `performance.now()` و p50/p95 از نمونه‌های عملیاتی پس از warm-up
  ثبت شدند. `eventLoopMaxDelayMs` در harness یک proxy برای بزرگ‌ترین فاصلهٔ
  frame پس از action است، نه جایگزین long-task profile دقیق.
- CPU profile با Chrome DevTools Profiler برای `setData` و `fitContent` ذخیره
  شد؛ هزینهٔ GC و call stack جدا از latency ظاهری گزارش می‌شود.

Artifactهای خام (gitignored و قابل بازتولید):

- `artifacts/performance-high-scale/high-scale-stress.json`
- `artifacts/performance-high-scale/high-scale-cpu-profile.json`
- `artifacts/performance-high-scale/terminal-production-stress.json`
- `artifacts/performance-after/multi-chart.after.json`
- `artifacts/performance-after/multi-chart-lifecycle.after.json`
- `artifacts/performance-after/dense-ohlcv.after.json`

## نتیجهٔ high-scale chart

اعداد قبل از این مرحله از گزارش قبلی با همان harness تاریخی هستند؛ اجراها
هم‌زمان A/B نبودند و نویز محیطی دارند، بنابراین به‌عنوان بهبود مشاهده‌شده، نه
تضمین universal، تفسیر می‌شوند.

| سناریو | load قبل → بعد (ms) | fit p95 قبل → بعد (ms) | heap قبل از destroy قبل → بعد (bytes) | max long task قبل → بعد (ms) |
| --- | ---: | ---: | ---: | ---: |
| single 1M | 1913.1 → **782.0** | 354.0 → **21.2** | 1,164,371,998 → **312,216,806** | 2430 → **1132** |
| dual 500k (مجموع 1M) | 1479.7 → **497.9** | 586.1 → **110.0** | 1,634,817,890 → **321,001,702** | در harness قبلی ثبت نشد |
| quad 250k (مجموع 1M) | 1497.3 → **527.4** | 547.5 → **93.3** | 1,627,785,450 → **336,423,162** | در harness قبلی ثبت نشد |

نتیجهٔ کامل اجرای فعلی:

| منبع | load (ms) | fit p50/p95 (ms) | visible p95 (ms) | pan p95 (ms) | zoom p95 (ms) | منبع/نمایش | canvas بعد destroy |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 100k | 68.6 | 17.8 / 31.0 | 17.2 | 18.8 | 17.0 | 100008 / 100008 | 0 |
| 250k | 262.3 | 14.4 / 17.8 | 18.0 | 17.8 | 17.8 | 250008 / 250008 | 0 |
| 500k | 360.1 | 18.5 / 23.9 | 18.9 | 17.4 | 17.3 | 500008 / 500008 | 0 |
| 1M | **782.0** | **19.2 / 21.2** | 17.5 | 18.0 | 17.5 | **1000008 / 1000008** | **0** |

برای 1M، `heapBeforeDestroy=312,216,806` و `heapAfterDestroy=114,032,755`
بایت، `longTaskCount=4`، بیشینهٔ long task برابر `1132 ms` و
`totalBlockingTime=1357 ms` بود. پس از destroy تمام canvasها آزاد شدند. این
رقم TBT هنوز نشان می‌دهد ساخت یک تاریخچهٔ یک‌میلیونی در cold load کار سنگینی
است؛ آن را پنهان نکرده‌ایم و آن را به fitContent نسبت نداده‌ایم.

در پروفایل CPU یک‌میلیونی:

- `setData` حدود `1421.5 ms` تحت overhead پروفایلر داشت؛ سهم غالب GC برابر
  `1021.6 ms` بود، سپس `chart.js` (`136.2 ms`)،
  `getRangeByTime` (`71.5 ms`)، `getTimePoints` (`41.2 ms`) و `adoptData`
  (`40.1 ms`).
- پروفایل جداگانهٔ `fitContent` حدود `203 ms` تحت CDP داشت؛ stack اصلی شامل
  `getPaneRange`، `getVisibleData`، `getRangeByTimeView` و
  `prepareCandleRenderPoints` بود. این شواهد نشان می‌دهد long task اصلی فقط
  fit نیست و allocation/GC در load سهم تعیین‌کننده دارد.

## ماتریس چندنموداری و چرخهٔ عمر

اجرای فعلی `benchmark:multi-chart` در Chromium همهٔ سناریوها را با canvas صفر
پس از dispose به پایان رساند: single-100k load=`47.1 ms`، dual-10k
load=`6.0 ms` و dual-100k load=`135.3 ms`؛ در dual-100k، p95های visible/pan/zoom
به‌ترتیب `24.8/26.0/44.3 ms` بودند.

در high-scale چندنموداری، dual-500k با heap قبل/بعد
`321,001,702/103,834,667` بایت و quad-250k با
`336,423,162/103,867,455` بایت اجرا شد؛ طول تمام seriesها دقیقاً برابر منبع و
`ownedCanvasesAfterDestroy=0` بود.

آزمون lifecycle چهار پنل، هر پنل ۱۰٬۰۰۰ bar و هشت drawing:

- registration قبل از destroy: `4`
- `leakedRegistrationCycles`: **0** و canvas باقی‌مانده: **0**
- restore workspace p95: `24.4 ms`
- dispose cycle p95: `17.0 ms`

این چرخه‌ها شامل crosshair، visible-range، serialize/restore، dispose تکراری و
بررسی registration هستند؛ stale callback یا timer باقی‌مانده مشاهده نشد.

## اصلاحات فنی

1. `CandleStore` و `PointStore` cache زمان مرتب‌شده و view داخلی renderer دارند؛
   `SeriesCollection` در مسیر تک‌سری بدون ساخت `Set` اضافی محور را می‌سازد و
   renderer از range shallow استفاده می‌کند. snapshotهای public همچنان defensive
   clone هستند.
2. `ChartModel` برای snapshot خامِ از قبل validate‌شده مسیر `setOwnedData` دارد.
   chart در raw mode یک array مالک‌شده را بین منبع اجرایی و model به‌صورت داخلی
   share می‌کند؛ corporate-action، replay و APIهای عمومی همچنان snapshot مستقل
   و رفتار قبلی را حفظ می‌کنند.
3. `CanvasRenderer` نتیجهٔ display-only مربوط به candle LOD را با `WeakMap` بر
   مبنای هویت snapshot و transform cache می‌کند؛ downsample فقط برای paint است
   و دادهٔ مالی/منبع حذف یا تغییر نمی‌کند.
4. `TerminalMultiChart` دادهٔ presentation نوع‌های غیرفعال را lazy-load می‌کند؛
   switching، indicators، volume، drawing و workspace restore حفظ شده‌اند.
5. `/terminal?stressSymbols=500|1000|2000` یک catalog deterministic فقط برای
   benchmark دارد. watchlist با حداکثر ۳۰ ردیف DOM، search/filter، Arrow keys،
   Enter، quote tick یک‌ثانیه‌ای، selection و persistence واقعی workspace سنجیده
   می‌شود؛ مسیر عادی terminal و نمادهای واقعی demo تغییر نکرده‌اند.
6. دو harness جدید `profile:high-scale` و `benchmark:terminal-production`
   بازتولید cold/warm، CPU profile و production Next stress را فراهم می‌کنند.

## production Next terminal و watchlist

نتایج اجرای واقعی Next production (`/terminal?stressSymbols=...`) در Chromium:

| catalog | حالت | initial (ms) | search | keyboard | scroll | selection | quote update | workspace | ردیف DOM | overflow |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 500 | desktop | 418.7 | 47.8 | 54.7 | 10.0 | 116.6 | 721.3 | 103.0 | 30 | 0 px |
| 1000 | desktop | 402.4 | 35.6 | 32.8 | 22.0 | 47.5 | 810.4 | 106.9 | 17 | 0 px |
| 2000 | desktop | 360.8 | 35.4 | 46.3 | 7.2 | 111.1 | 760.8 | 103.9 | 30 | 0 px |
| 2000 | mobile 390×844 | 1171.0* | 31.6 | 52.1 | 10.2 | 39.4 | 826.0 | 100.3 | 16 | 0 px |

هر چهار سناریو `status=ok`، `quoteChanged=true` و `workspacePersisted=true`
دارند. *زمان initial موبایل عمداً یک ثانیه برای hydration و بازکردن sidebar را
شامل می‌کند؛ این تأخیر benchmark است، نه latency chart.* انتخاب و keyboard
با buttonهای واقعی و `aria-selected` انجام شد؛ virtualization به accessibility
و selection semantics آسیب نزد.

## correctness مالی و منابع

- `npm test`: **462/462 PASS**؛ شامل corporate actions، replay، indicators،
  datafeed، workspace و accounting invariants.
- طول منبع و نمایش در تمام high-scale سناریوها برابر و دقیق باقی ماند؛ هیچ
  source downsampling یا تغییر قیمت/حجم انجام نشد.
- multi-chart، rapid navigation، drawing، indicator و workspace lifecycle با
  canvas و registration cleanup صفر به پایان رسیدند.
- runtime dependency و lockfile تغییری نکرد؛ worker جدیدی اضافه نشد، چون
  profiler نشان داد ابتدا کاهش clone/allocation و cache کم‌ریسک‌تر و قابل‌اندازه‌گیری
  است.

## gateها و ماتریس مرورگر

| بررسی | نتیجه |
| --- | --- |
| `npm run build` / `npm run typecheck` | PASS |
| `npm run test:terminal-preferences` | 3/3 PASS |
| `npm run test:browser:unlocked` | 56 PASS، 4 SKIP، 0 FAIL |
| `npm run test:react:browser:unlocked` | 85/85 PASS |
| `npm run test:react:production:unlocked` | PASS؛ 1 production test |
| Next production build | PASS |
| `npm run studio:check` | PASS؛ core مستقل از React/Next |
| `npm run api:inventory` | PASS؛ runtime=319، type=736 |
| `npm run api:diagnostics` | `PASS_ADDITIVE_REVIEW_REQUIRED`؛ فقط `Chart.setDrawingZIndex` افزایشیِ از قبل موجود |
| `npm run package:smoke` | PASS؛ local pack/install، بدون publish |
| `npm run distribution:check` | PASS؛ problems=0، بدون انتخاب release |
| `npm run browser:diagnostic` | PASS محلی؛ 103 مورد expected، 17 skip، 0 unexpected، system Chromium و mobile-Chrome |
| `npm run studio:browser:verify` | BLOCKED؛ هر پنج Playwright-managed binary موجود نیست |
| high-scale، multi-chart، lifecycle، dense و terminal production | PASS در Chromium؛ artifacts ثبت شدند |

Firefox، WebKit، physical mobile، screen reader واقعی و Playwright-managed
Studio matrix در این محیط قابل اجرا نبودند. این محدودیت به‌عنوان `PARTIAL`
ثبت شده و به‌عنوان PASS جعلی جایگزین نشده است.

## ریسک‌های باقی‌مانده و gateهای مالک

- cold load یک‌میلیون bar هنوز `TBT=1357 ms` و max long task=`1132 ms` دارد؛
  بهبود شدید حاصل شده ولی smooth بودن کامل load ادعا نمی‌شود.
- heap بعد از cleanup حدود ۱۰۴ تا ۱۱۴ MB می‌ماند؛ canvas و registration آزاد
  شده‌اند، اما retained heap نیازمند پایش محیط‌های طولانی‌مدت است.
- `api:diagnostics` برای baseline adoption مربوط به additive method
  `Chart.setDrawingZIndex` به owner review نیاز دارد؛ این مرحله baseline را
  rewrite یا adopt نکرد.
- انتشار عمومی، تغییر license/visibility، brokerage/backend واقعی، WebGL یا
  npm publication خارج از scope است و آغاز نشده است.

## بازتولید

از ریشهٔ repository و به‌صورت ترتیبی:

```bash
npm run build
npm run typecheck
npm test
npm run profile:high-scale
OPENKLINE_HIGH_SCALE_PROFILE=full \
  OPENKLINE_HIGH_SCALE_OUTPUT=artifacts/performance-high-scale/high-scale-stress.json \
  node scripts/high-scale-stress-benchmark.mjs
npm run benchmark:multi-chart
npm run benchmark:multi-chart-lifecycle
npm run benchmark:dense-ohlcv
npm run benchmark:terminal-production
npm run test:terminal-preferences
npm run studio:check
npm run api:inventory
npm run api:diagnostics
npm run package:smoke
npm run distribution:check
```

benchmarkهای مرورگر را هم‌زمان اجرا نکنید. harnessها در صورت crash/timeout
`status=error` ثبت می‌کنند و نتیجهٔ ناقص را PASS اعلام نمی‌کنند.
