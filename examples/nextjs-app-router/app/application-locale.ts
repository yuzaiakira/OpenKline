export type ApplicationLocale = "en-US" | "fa-IR";
export type ApplicationTextKey =
  | "symbol" | "timeframe" | "save" | "load" | "export" | "settings" | "theme" | "locale" | "light" | "dark"
  | "layout" | "activeChart" | "activeSymbol" | "new" | "saveAs" | "rename" | "duplicate" | "delete" | "import" | "workspaceActions"
  | "chartTools" | "chartType" | "drawingTools" | "indicators" | "watchlist" | "workspaces" | "research" | "volume"
  | "fit" | "reset" | "undo" | "redo" | "searchSymbols" | "searchIndicators" | "addIndicator" | "remove" | "details" | "alerts" | "objects"
  | "overlay" | "newPane" | "noResults" | "workspaceError" | "chartNotReady" | "plugins" | "allCategories" | "favoritesOnly"
  | "placement" | "pricePane" | "addToChart" | "appliedToActiveChart" | "noIndicators" | "savePreset" | "applyPreset" | "hide" | "show" | "outputColor";

const persian: Readonly<Record<ApplicationTextKey, string>> = {
  symbol: "نماد",
  timeframe: "بازه زمانی",
  layout: "چیدمان",
  activeChart: "نمودار فعال",
  activeSymbol: "نماد فعال",
  save: "ذخیره",
  load: "بارگذاری",
  export: "برون‌بری فضای کاری",
  new: "جدید",
  saveAs: "ذخیره با نام",
  rename: "تغییر نام",
  duplicate: "تکثیر",
  delete: "حذف",
  import: "درون‌ریزی فضای کاری",
  workspaceActions: "عملیات فضای کاری",
  settings: "تنظیمات",
  theme: "پوسته",
  locale: "زبان و قالب",
  light: "روشن",
  dark: "تیره",
  chartTools: "ابزارهای نمودار",
  chartType: "نوع نمودار",
  drawingTools: "ابزارهای ترسیم",
  indicators: "اندیکاتورها",
  watchlist: "فهرست پیگیری",
  workspaces: "فضاهای کاری",
  research: "تحلیل",
  volume: "حجم",
  fit: "برازش",
  reset: "بازنشانی",
  undo: "واگرد",
  redo: "ازنو",
  searchSymbols: "جست‌وجوی نماد",
  searchIndicators: "جست‌وجوی اندیکاتور",
  addIndicator: "افزودن اندیکاتور",
  remove: "حذف",
  overlay: "روی نمودار اصلی",
  newPane: "پنل جداگانه",
  noResults: "نتیجه‌ای پیدا نشد",
  workspaceError: "فضای کاری ذخیره نشد. فضای ذخیره‌سازی را بررسی و دوباره تلاش کنید.",
  chartNotReady: "نمودار هنوز آماده نیست.",
  plugins: "افزونه‌ها",
  details: "جزئیات",
  alerts: "هشدارها",
  objects: "اشیا",
  allCategories: "همه دسته‌ها",
  favoritesOnly: "فقط موارد برگزیده",
  placement: "جایگاه",
  pricePane: "پنل قیمت",
  addToChart: "افزودن به نمودار",
  appliedToActiveChart: "افزوده‌شده به نمودار فعال",
  noIndicators: "اندیکاتوری به این نمودار افزوده نشده است.",
  savePreset: "ذخیره تنظیمات",
  applyPreset: "اعمال تنظیمات",
  hide: "پنهان‌کردن",
  show: "نمایش",
  outputColor: "رنگ خروجی",
};

/** Small application copy boundary; English remains the default. */
export function applicationText(locale: ApplicationLocale, key: ApplicationTextKey): string {
  return locale === "fa-IR" ? persian[key] : english[key];
}

export function applicationDirection(locale: ApplicationLocale): "ltr" | "rtl" {
  return locale === "fa-IR" ? "rtl" : "ltr";
}

const persianParameters: Readonly<Record<string, string>> = {
  period: "دوره",
  rsiPeriod: "دوره RSI",
  stochPeriod: "دوره استوکاستیک",
  kSmoothing: "هموارسازی K",
  dPeriod: "دوره D",
  standardDeviations: "انحراف معیار",
  multiplier: "ضریب",
  constant: "ثابت CCI",
  session: "نشست",
  priceSource: "منبع قیمت",
};

export function applicationParameterLabel(locale: ApplicationLocale, name: string): string {
  if (locale === "fa-IR") return persianParameters[name] ?? name;
  const spaced = name.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replaceAll("_", " ");
  const capitalized = spaced.charAt(0).toUpperCase() + spaced.slice(1);
  return capitalized.replace(/\b(Rsi|Vwap|Roc|Cmo|Cmf|Trix|Cci|Adx|Macd|Hma|Wma|Rma|Dema|Tema|Atr)\b/g, (term) => term.toUpperCase());
}

const english: Readonly<Record<ApplicationTextKey, string>> = {
  symbol: "Symbol",
  timeframe: "Timeframe",
  layout: "Layout",
  activeChart: "Active chart",
  activeSymbol: "Active symbol",
  save: "Save",
  load: "Load",
  export: "Export workspace",
  new: "New",
  saveAs: "Save As",
  rename: "Rename",
  duplicate: "Duplicate",
  delete: "Delete",
  import: "Import workspace",
  workspaceActions: "Workspace actions",
  settings: "Settings",
  theme: "Theme",
  locale: "Locale",
  light: "Light",
  dark: "Dark",
  chartTools: "Chart tools",
  chartType: "Chart type",
  drawingTools: "Drawing tools",
  indicators: "Indicators",
  watchlist: "Watchlist",
  workspaces: "Workspaces",
  research: "Research",
  volume: "Volume",
  fit: "Fit",
  reset: "Reset",
  undo: "Undo",
  redo: "Redo",
  searchSymbols: "Search symbols",
  searchIndicators: "Search indicators",
  addIndicator: "Add indicator",
  remove: "Remove",
  overlay: "Main chart",
  newPane: "Separate pane",
  noResults: "No indicators match the current search.",
  workspaceError: "Workspace could not be saved. Check storage and try again.",
  chartNotReady: "The chart is not ready yet.",
  plugins: "Plugins",
  details: "Details",
  alerts: "Alerts",
  objects: "Objects",
  allCategories: "All categories",
  favoritesOnly: "Favorites only",
  placement: "Placement",
  pricePane: "Price pane",
  addToChart: "Add to chart",
  appliedToActiveChart: "Applied to active chart",
  noIndicators: "No indicators are applied to this chart.",
  savePreset: "Save preset",
  applyPreset: "Apply preset",
  hide: "Hide",
  show: "Show",
  outputColor: "Output color",
};
