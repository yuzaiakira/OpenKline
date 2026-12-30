import { lazy, Suspense, useEffect, useMemo, useRef, useState, type JSX } from "react";
import { DemoChart, fixtureCandles } from "./DemoChart";
import { Markdown, headingsOf } from "./Markdown";
import { examples, navigationGroups, pages, routeHref, currentRoute, exampleForRoute, type DocumentationPage } from "./site-data";
import { persianNavigation, ui, type SiteLocale } from "./i18n";
import { generateExampleCode } from "./example-code";
import type { Chart, SeriesApi, SeriesPoint } from "openkline";

const ApiReference = lazy(() => import("./ApiReference"));
const Playground = lazy(() => import("./Playground"));
const ExampleActions = lazy(() => import("./ExampleActions").then((module) => ({ default: module.ExampleActions })));

interface SearchEntry { readonly title: string; readonly path: string; readonly summary?: string; readonly kind: string; }

function routeTitle(route: string): string {
  const page = pages.find((candidate) => candidate.path === route);
  if (page !== undefined) return page.title;
  const example = exampleForRoute(route);
  if (example !== undefined) return example.title;
  return route.split("/").filter(Boolean).at(-1)?.replaceAll("-", " ") ?? "Overview";
}

function pageFor(route: string): DocumentationPage | undefined {
  return pages.find((candidate) => candidate.path === route);
}

function exampleDetails(example: NonNullable<ReturnType<typeof exampleForRoute>>): readonly string[] {
  switch (example.style) {
    case "renko": return ["Fixed 0.75 brick size, two-brick reversal, close sampling, and a developing final brick are shown.", "Bricks keep original source ranges and timestamps; indicator overlays use the original candles.", "This experimental surface renders with Canvas2D. Workspace persistence and replay controls are not wired into this example."];
    case "kagi": return ["The example uses a 1.5 absolute reversal and marks the active Kagi leg as provisional.", "Shoulders and waists change segment thickness; crosshair readouts use the mapped source timestamp.", "This experimental surface renders with Canvas2D. Workspace persistence and replay controls are not wired into this example."];
    case "line-break": return ["The example uses three completed lines and close-only continuation and reversal rules.", "Equal closes do not create a line; each output retains the inclusive source range that formed it.", "This experimental surface renders with Canvas2D. Workspace persistence and replay controls are not wired into this example."];
    case "point-and-figure": return ["The example uses 0.5 price boxes, floor alignment, a three-box reversal, and close-based X/O columns.", "Box columns map back to source ranges without creating timestamps; indicator overlays use raw candles.", "This experimental surface renders with Canvas2D. Workspace persistence and replay controls are not wired into this example."];
    case "range-bars": return ["The example uses a 1.25 range and a deterministic OHLC path approximation.", "OHLC input cannot recover exact tick order, so these bars are not exact tick-derived bars.", "This experimental surface renders with Canvas2D. Workspace persistence and replay controls are not wired into this example."];
    case "equivolume": return ["Each element receives cumulative horizontal width from source volume aggregated over its source range.", "Zero or missing volume uses the minimum width; pointer hits map back through the same variable-width positions.", "This experimental surface renders with Canvas2D. Workspace persistence and replay controls are not wired into this example."];
    case "step-line": return ["Close values hold horizontally until the next original source timestamp.", "Crosshair, indicators, drawings, and data updates keep the original timestamped source domain.", "This display style is experimental and uses the existing chart renderer fallback path."];
    case "line-markers": return ["Markers identify the original source observations along the close line.", "Crosshair and tooltip read the original close value and timestamp; marker geometry remains display-only.", "This display style is experimental and uses the existing chart renderer fallback path."];
    case "high-low": return ["Each stem displays the original candle high and low without replacing source OHLC.", "Crosshair, indicators, drawings, and data updates keep the original timestamped source domain.", "This display style is experimental and uses the existing chart renderer fallback path."];
    case "high-low-close": return ["Each stem shows source high and low plus the close tick.", "Crosshair, indicators, drawings, and data updates keep the original timestamped source domain.", "This display style is experimental and uses the existing chart renderer fallback path."];
    case "price-columns": return ["Each column spans the source high and low and uses source direction for coloring.", "Crosshair, indicators, drawings, and data updates keep the original timestamped source domain.", "This display style is experimental and uses the existing chart renderer fallback path."];
    default: return ["Validated time-aligned input and a visible chart created with the public Core package.", example.indicators?.length ? "Indicator registry entries: " + example.indicators.join(", ") + "." : "The source candle timestamps and OHLC values remain the host application's data.", "Mounting and disposal are explicit. The fixture is simulated and is not a live quote."];
  }
}

function ExampleDetail({ example, theme, locale, navigate }: { readonly example: NonNullable<ReturnType<typeof exampleForRoute>>; readonly theme: "light" | "dark"; readonly locale: SiteLocale; readonly navigate: (path: string) => void }): JSX.Element {
  const [copied, setCopied] = useState(false);
  const [chart, setChart] = useState<Chart | null>(null);
  const [series, setSeries] = useState<SeriesApi<SeriesPoint> | null>(null);
  const candles = useMemo(() => fixtureCandles(example.id.length * 119, 130, example.group === "Performance" ? "volatile" : "trend"), [example.id, example.group]);
  const code = generateExampleCode(example, JSON.stringify(candles, null, 2));
  const details = exampleDetails(example);
  async function copy(): Promise<void> {
    try { await navigator.clipboard.writeText(code); setCopied(true); window.setTimeout(() => setCopied(false), 1300); }
    catch { setCopied(false); }
  }
  return <div className="example-detail">
    <div className="page-kicker">{example.group} · runnable preview</div>
    <h1>{example.title}</h1>
    <p className="page-lead">{example.description}</p>
    <div className="example-preview"><div className="preview-toolbar"><span><i className="status-dot" /> Deterministic local fixture · {example.style}{example.group === "Experimental chart styles" ? " · experimental" : ""}</span><button className="text-button" onClick={() => navigate(routeHref("playground") + "?style=" + encodeURIComponent(example.style))}>Open in Playground ↗</button></div><DemoChart key={example.id} type={example.style as never} theme={theme} direction={locale === "fa" ? "rtl" : "ltr"} candles={candles} height={380} indicators={example.indicators} showVolume={Boolean(example.volume)} secondSeries={Boolean(example.secondSeries)} customIndicator={example.id === "custom-indicator"} onReady={setChart} onSeriesReady={setSeries} /></div>
    <Suspense fallback={null}><ExampleActions exampleId={example.id} chart={chart} series={series} candles={candles} style={example.style as never} /></Suspense>
    <div className="example-content-grid"><section><h2>What this example demonstrates</h2><ul>{details.map((item) => <li key={item}>{item}</li>)}</ul><div className="callout"><strong>Package status</strong><span>{example.group === "Experimental chart styles" ? "This chart style is experimental and uses its named openkline/experimental package entry." : "Integration snippets use the local unpublished package candidates described in the installation guide."}</span></div></section><section><div className="code-heading"><h2>Source · {example.framework ?? "JavaScript"}</h2><button className="secondary-button small-button" onClick={() => void copy()}>{copied ? "Copied" : "Copy"}</button></div><pre className="example-code" dir="ltr"><code>{code}</code></pre><p className="muted-copy">Required package: <code>{example.id === "widget" ? "@openkline/widget + openkline" : "openkline"}</code>{example.framework ? " and the " + example.framework + " runtime" : ""}. The fixture is local and simulated.</p></section></div>
  </div>;
}

export default function App(): JSX.Element {
  const [route, setRoute] = useState(currentRoute());
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    try { return localStorage.getItem("openkline-docs-theme") === "light" ? "light" : "dark"; } catch { return "dark"; }
  });
  const [locale, setLocale] = useState<SiteLocale>("en");
  const [mobileNav, setMobileNav] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [searchEntries, setSearchEntries] = useState<SearchEntry[]>([]);
  const [markdown, setMarkdown] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeHeading, setActiveHeading] = useState("");
  const searchInput = useRef<HTMLInputElement>(null);
  const backToButton = useRef<HTMLElement | null>(null);
  const rtl = locale === "fa";
  const word = ui[locale];
  const page = pageFor(route);
  const example = exampleForRoute(route);
  const currentIndex = pages.findIndex((candidate) => candidate.path === route);
  const toc = useMemo(() => headingsOf(markdown ?? ""), [markdown]);
  const filteredSearch = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase(locale === "fa" ? "fa-IR" : "en-US");
    return needle.length === 0 ? searchEntries.slice(0, 12) : searchEntries.filter((entry) => (entry.title + " " + (entry.summary ?? "")).toLocaleLowerCase(locale === "fa" ? "fa-IR" : "en-US").includes(needle)).slice(0, 18);
  }, [locale, query, searchEntries]);

  function navigate(target: string): void {
    const base = new URL(import.meta.env.BASE_URL, window.location.origin);
    const parsed = new URL(target, window.location.origin);
    const relative = parsed.pathname.startsWith(base.pathname) ? parsed.pathname.slice(base.pathname.length) : parsed.pathname.replace(/^\/+/, "");
    const normalized = relative.replace(/\/+$/, "");
    const url = target.startsWith("#") ? target : routeHref(normalized) + parsed.search;
    if (target.startsWith("#")) { window.history.pushState(null, "", window.location.pathname + target); document.getElementById(decodeURIComponent(target.slice(1)))?.scrollIntoView({ block: "start" }); return; }
    window.history.pushState(null, "", url);
    setRoute(normalized);
    setMobileNav(false);
    setSearchOpen(false);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  useEffect(() => {
    const pop = (): void => setRoute(currentRoute());
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.dir = rtl ? "rtl" : "ltr";
    document.documentElement.lang = rtl ? "fa" : "en";
    try { localStorage.setItem("openkline-docs-theme", theme); } catch { /* preference is optional */ }
  }, [theme, rtl]);
  useEffect(() => { document.title = routeTitle(route) + " · OpenKline"; }, [route]);
  useEffect(() => {
    let active = true;
    const path = route.startsWith("reference/docs/")
      ? "content-tree/" + route.slice("reference/".length) + ".md"
      : page?.source === undefined ? null : "content/" + page.id + ".md";
    setMarkdown(null); setLoadError(null);
    if (path === null || page?.kind === "api" || page?.kind === "examples" || page?.kind === "playground") return () => { active = false; };
    void fetch(new URL(path, new URL(import.meta.env.BASE_URL, window.location.origin)).toString())
      .then(async (response) => { if (!response.ok) throw new Error("Document request returned HTTP " + response.status); return await response.text(); })
      .then((text) => { if (active) setMarkdown(text); })
      .catch((error: unknown) => { if (active) setLoadError(error instanceof Error ? error.message : String(error)); });
    return () => { active = false; };
  }, [page?.id, page?.kind, page?.source, route]);
  useEffect(() => {
    let active = true;
    void fetch(new URL("search-index.json", new URL(import.meta.env.BASE_URL, window.location.origin)).toString())
      .then(async (response) => { if (!response.ok) throw new Error(String(response.status)); return await response.json() as SearchEntry[]; })
      .then((value) => { if (active) setSearchEntries(value); }).catch(() => { if (active) setSearchEntries(pages.map((item) => ({ title: item.title, path: routeHref(item.path), summary: item.summary, kind: "page" }))); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!searchOpen) return;
    backToButton.current = document.activeElement as HTMLElement | null;
    window.setTimeout(() => searchInput.current?.focus(), 0);
    const key = (event: KeyboardEvent): void => { if (event.key === "Escape") { setSearchOpen(false); backToButton.current?.focus(); } };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [searchOpen]);
  useEffect(() => {
    const key = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement | null;
      const typing = target !== null && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
      if (!typing && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") { event.preventDefault(); setSearchOpen(true); }
      if (event.key === "Escape" && mobileNav) setMobileNav(false);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [mobileNav]);
  useEffect(() => {
    const update = (): void => {
      const headings = headingsOf(markdown ?? "");
      let found = "";
      for (const heading of headings) { const element = document.getElementById(heading.id); if (element && element.getBoundingClientRect().top < 170) found = heading.id; }
      setActiveHeading(found);
    };
    window.addEventListener("scroll", update, { passive: true });
    update();
    return () => window.removeEventListener("scroll", update);
  }, [markdown]);

  const shellPage = page;
  const sectionPages = pages;
  const referenceRoute = route.startsWith("reference/docs/");
  const showHomeChart = route === "" || route === "overview";
  const crumbParts = route.split("/").filter(Boolean);

  return <div className="docs-app" data-locale={locale}>
    <header className="topbar"><button className="mobile-menu icon-button" aria-label={mobileNav ? "Close navigation" : "Open navigation"} aria-expanded={mobileNav} onClick={() => setMobileNav(!mobileNav)}>{mobileNav ? "×" : "☰"}</button><a className="brand" href={routeHref("")} onClick={(event) => { event.preventDefault(); navigate(routeHref("")); }}><span className="brand-mark">O</span><span>OpenKline</span><span className="brand-docs">Docs</span></a><nav className="top-links" aria-label="Primary"><a href={routeHref("quick-start")} onClick={(event) => { event.preventDefault(); navigate(routeHref("quick-start")); }}>Quick Start</a><a href={routeHref("playground")} onClick={(event) => { event.preventDefault(); navigate(routeHref("playground")); }}>Playground</a><a href={routeHref("examples")} onClick={(event) => { event.preventDefault(); navigate(routeHref("examples")); }}>Examples</a><a href={routeHref("api-reference")} onClick={(event) => { event.preventDefault(); navigate(routeHref("api-reference")); }}>API</a></nav><div className="top-actions"><button className="search-trigger" onClick={() => setSearchOpen(true)}><span>⌕</span><span>{word.search}</span><kbd>Ctrl K</kbd></button><button className="icon-button" title={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"} aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"} onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>{theme === "dark" ? "☼" : "◐"}</button><button className="locale-toggle" aria-label="Switch documentation language" onClick={() => setLocale(rtl ? "en" : "fa")}>{rtl ? "EN" : "فا"}</button></div></header>
    <div className="app-layout">
      <aside className={"sidebar " + (mobileNav ? "sidebar-open" : "")} aria-label="Documentation navigation">
        <div className="sidebar-scroll">
          {navigationGroups.map((group) => <section className="nav-group" key={group}><h2>{rtl ? persianNavigation[group] ?? group : group}</h2><nav>{sectionPages.filter((item) => item.group === group).map((item) => <a key={item.id} className={route === item.path ? "nav-link active" : "nav-link"} href={routeHref(item.path)} onClick={(event) => { event.preventDefault(); navigate(routeHref(item.path)); }} aria-current={route === item.path ? "page" : undefined}>{rtl ? persianNavigation[item.title] ?? item.title : item.title}</a>)}</nav></section>)}
          <div className="sidebar-note"><span className="note-line" /><p>Local documentation build</p><small>Package candidates remain unpublished.</small></div>
        </div>
      </aside>
      {mobileNav ? <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setMobileNav(false)} /> : null}
      <main className={"main-content " + (shellPage?.kind === "playground" ? "main-playground" : "")} id="main-content">
        {!showHomeChart ? <div className="breadcrumbs"><a href={routeHref("")} onClick={(event) => { event.preventDefault(); navigate(routeHref("")); }}>Docs</a>{crumbParts.map((part, index) => <span key={index}><b>›</b> {index === crumbParts.length - 1 ? routeTitle(route) : part.replaceAll("-", " ")}</span>)}</div> : null}
        {showHomeChart ? <section className="home-hero"><div className="home-intro"><div className="eyebrow"><span className="status-dot" /> Framework-independent charting</div><h1>Build financial charts<br /><em>on your terms.</em></h1><p>OpenKline gives JavaScript and TypeScript applications a precise, extensible chart engine with a Canvas2D-first renderer and explicit lifecycle ownership.</p><div className="hero-actions"><button className="primary-button" onClick={() => navigate(routeHref("quick-start"))}>Start building <span>→</span></button><button className="secondary-button" onClick={() => navigate(routeHref("playground"))}>Open Playground</button></div><div className="hero-proof"><span>29 built-in indicators</span><span>96 drawing tools</span><span>9 series types</span></div></div><div className="hero-chart-wrap"><div className="hero-chart-top"><div><strong>OPENKLINE / SAMPLE</strong><span> · deterministic fixture</span></div><span className="simulated-tag">SIMULATED</span></div><DemoChart theme={theme} direction={rtl ? "rtl" : "ltr"} candles={fixtureCandles(105, 150, "trend")} height={310} /><div className="hero-chart-footer"><span>OHLC · volume · timestamps preserved</span><span>Canvas2D default</span></div></div></section> : null}
        {showHomeChart ? <div className="home-shortcuts"><button onClick={() => navigate(routeHref("quick-start"))}><span className="shortcut-number">01</span><span><b>Quick Start</b><small>Mount a chart in a few lines</small></span><i>↗</i></button><button onClick={() => navigate(routeHref("playground"))}><span className="shortcut-number">02</span><span><b>Interactive Playground</b><small>Change options and generate code</small></span><i>↗</i></button><button onClick={() => navigate(routeHref("examples"))}><span className="shortcut-number">03</span><span><b>Examples</b><small>35 focused integration patterns</small></span><i>↗</i></button><button onClick={() => navigate(routeHref("api-reference"))}><span className="shortcut-number">04</span><span><b>API Reference</b><small>Generated from public declarations</small></span><i>↗</i></button></div> : null}
        {example !== undefined ? <ExampleDetail example={example} theme={theme} locale={locale} navigate={navigate} /> : null}
        {shellPage?.kind === "api" ? <div className="page-heading"><div className="page-kicker">Reference</div><h1>Public API Reference</h1><p>Generated from the current Core package declarations. Internal renderer and application modules are not listed.</p><Suspense fallback={<div className="loading-state"><span className="spinner" />Loading API index…</div>}><ApiReference /></Suspense></div> : null}
        {shellPage?.kind === "examples" ? <div className="page-heading"><div className="page-kicker">Examples · {examples.length} practical patterns</div><h1>Example Gallery</h1><p>Each entry uses deterministic local data and the shared chart engine. Open an example for an interactive preview and source.</p><ExampleGallery navigate={navigate} locale={locale} /> </div> : null}
        {shellPage?.kind === "playground" ? <div className="playground-page"><div className="playground-heading"><div><div className="page-kicker">Configure · preview · integrate</div><h1>Interactive Playground</h1><p>Explore supported chart options, indicators, drawings and consumer code. All prices are simulated local fixtures.</p></div><span className="experimental-pill">Local developer tool</span></div><Suspense fallback={<div className="loading-state"><span className="spinner" />Starting chart tools…</div>}><Playground theme={theme} direction={rtl ? "rtl" : "ltr"} locale={locale} /></Suspense></div> : null}
        {shellPage?.source !== undefined && shellPage.kind !== "api" && shellPage.kind !== "examples" && shellPage.kind !== "playground" && !showHomeChart ? <>{markdown === null && loadError === null ? <div className="loading-state" role="status"><span className="spinner" />Loading documentation…</div> : loadError !== null ? <div className="state-card error-state"><h2>Page unavailable</h2><p>{loadError}</p><button className="secondary-button" onClick={() => window.location.reload()}>Reload page</button></div> : <div className="page-heading"><div className="page-kicker">{shellPage.group}</div><h1>{rtl ? persianNavigation[shellPage.title] ?? shellPage.title : shellPage.title}</h1><p className="page-lead">{shellPage.summary}</p><Markdown markdown={markdown ?? ""} sourcePath={shellPage.source} onNavigate={navigate} /></div>}</> : null}
        {referenceRoute ? <>{markdown === null && loadError === null ? <div className="loading-state" role="status"><span className="spinner" />Loading reference…</div> : loadError !== null ? <div className="state-card error-state"><h2>Reference unavailable</h2><p>{loadError}</p></div> : <div className="page-heading"><div className="page-kicker">Architecture and integration reference</div><Markdown markdown={markdown ?? ""} sourcePath={route.slice("reference/".length) + ".md"} onNavigate={navigate} /></div>}</> : null}
        {shellPage === undefined && example === undefined && !showHomeChart ? <div className="state-card"><h1>Page not found</h1><p>This route is not in the local documentation index.</p><button className="primary-button" onClick={() => navigate(routeHref(""))}>Back to overview</button></div> : null}
        {showHomeChart && markdown !== null ? <div className="home-doc"><Markdown markdown={markdown} sourcePath="README.md" onNavigate={navigate} /></div> : null}
        {shellPage !== undefined && currentIndex >= 0 ? <div className="page-nav"><button disabled={currentIndex === 0} onClick={() => navigate(routeHref(pages[currentIndex - 1]?.path ?? ""))}><span>← Previous</span><b>{pages[currentIndex - 1]?.title ?? "Overview"}</b></button><button disabled={currentIndex >= pages.length - 1} onClick={() => navigate(routeHref(pages[currentIndex + 1]?.path ?? ""))}><span>Next →</span><b>{pages[currentIndex + 1]?.title ?? "End"}</b></button></div> : null}
        <footer className="site-footer"><span>OpenKline developer documentation</span><span>Private local package candidates · no registry install</span></footer>
      </main>
      {toc.length > 0 && !showHomeChart ? <aside className="toc" aria-label="On this page"><div className="toc-title">ON THIS PAGE</div>{toc.slice(0, 18).map((heading) => <a className={activeHeading === heading.id ? "toc-link active" : "toc-link"} key={heading.id} href={"#" + heading.id} onClick={(event) => { event.preventDefault(); navigate("#" + heading.id); }}>{heading.title}</a>)}</aside> : null}
    </div>
    {searchOpen ? <div className="search-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) { setSearchOpen(false); backToButton.current?.focus(); } }}><section className="search-dialog" role="dialog" aria-modal="true" aria-label="Search documentation"><div className="search-dialog-input"><span>⌕</span><input ref={searchInput} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search documentation and examples…" /><kbd>ESC</kbd></div><div className="search-results">{filteredSearch.map((entry) => <button key={entry.path + entry.title} onClick={() => navigate(entry.path)}><span className="search-result-kind">{entry.kind}</span><span><b>{entry.title}</b><small>{entry.summary}</small></span><i>↵</i></button>)}{filteredSearch.length === 0 ? <div className="search-empty">No local results. Try a shorter term.</div> : null}</div><div className="search-help">Search runs locally from the generated documentation index.</div></section></div> : null}
  </div>;
}

function ExampleGallery({ navigate, locale }: { readonly navigate: (path: string) => void; readonly locale: SiteLocale }): JSX.Element {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("All");
  const groups = ["All", ...new Set(examples.map((example) => example.group))];
  const filtered = examples.filter((example) => (group === "All" || example.group === group) && (query.length === 0 || (example.title + " " + example.description).toLocaleLowerCase().includes(query.toLocaleLowerCase())));
  return <section className="example-gallery"><div className="gallery-controls"><label className="search-field"><span aria-hidden="true">⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search examples" placeholder="Search examples" /></label><label className="select-control"><span>Topic</span><select value={group} onChange={(event) => setGroup(event.target.value)}>{groups.map((item) => <option key={item}>{item}</option>)}</select></label></div><p className="result-count" aria-live="polite">{filtered.length} examples · previews initialize only on example pages</p><div className="example-grid">{filtered.map((example, index) => <button className="example-card" key={example.id} onClick={() => navigate(routeHref("examples/" + example.slug))}><span className="example-card-top"><span className="example-index">{String(index + 1).padStart(2, "0")}</span><span className="example-group">{example.group}</span></span><b>{example.title}</b><p>{example.description}</p><span className="example-card-bottom"><code>{example.framework ?? example.style}</code><i>↗</i></span></button>)}</div><p className="gallery-footnote">{locale === "fa" ? "مثال‌ها از دادهٔ شبیه‌سازی‌شده و قطعی استفاده می‌کنند." : "All example price data is deterministic and simulated."}</p></section>;
}
