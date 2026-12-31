import { CHART_STYLE_REGISTRY, getChartStyleDefinition, validateChartStyleSettings, type ChartStyleId, type ChartStyleSettingValue } from "./chart-style-registry.js";

const PREFERENCES_KEY = "openkline-chart-style-preferences-v1";
const CATEGORIES = ["all", "candles", "lines", "range", "volume", "favorites", "recent"] as const;
type CategoryFilter = typeof CATEGORIES[number];

export interface ChartStyleSelectorOptions {
  readonly value: ChartStyleId;
  readonly settings?: Readonly<Record<string, ChartStyleSettingValue>>;
  readonly direction?: "ltr" | "rtl";
  readonly theme?: "light" | "dark";
  readonly label?: string;
  readonly storageKey?: string;
  readonly onSelect: (style: ChartStyleId, settings: Readonly<Record<string, ChartStyleSettingValue>>) => void;
  readonly onSettingsChange?: (style: ChartStyleId, settings: Readonly<Record<string, ChartStyleSettingValue>>) => void;
}

interface Preferences { readonly favorites: readonly ChartStyleId[]; readonly recent: readonly ChartStyleId[]; }

/** Framework-neutral accessible selector shared by browser applications. */
export class ChartStyleSelector {
  private readonly root: ShadowRoot;
  private readonly trigger: HTMLButtonElement;
  private readonly panel: HTMLDivElement;
  private readonly search: HTMLInputElement;
  private readonly list: HTMLDivElement;
  private readonly filters: HTMLDivElement;
  private readonly details: HTMLDivElement;
  private readonly storageKey: string;
  private value: ChartStyleId;
  private readonly settingsByStyle = new Map<ChartStyleId, Readonly<Record<string, ChartStyleSettingValue>>>();
  private query = "";
  private category: CategoryFilter = "all";
  private preferences: Preferences;
  private opened = false;
  private disposed = false;

  public constructor(private readonly host: HTMLElement, private readonly options: ChartStyleSelectorOptions) {
    this.value = options.value;
    this.settingsByStyle.set(options.value, validateChartStyleSettings(options.value, options.settings ?? {}));
    this.storageKey = options.storageKey ?? PREFERENCES_KEY;
    this.preferences = readPreferences(this.storageKey);
    this.root = host.shadowRoot ?? host.attachShadow({ mode: "open" });
    host.setAttribute("data-chart-style-selector", "true");
    host.setAttribute("dir", options.direction ?? "ltr");
    if (options.theme !== undefined) host.dataset.theme = options.theme;
    this.root.innerHTML = `
      <style>${SELECTOR_CSS}</style>
      <button class="trigger" type="button" aria-haspopup="dialog" aria-expanded="false">
        <svg class="trigger-icon" viewBox="0 0 24 24" aria-hidden="true"></svg>
        <span class="trigger-copy"><span class="eyebrow">Chart style</span><strong class="current-name"></strong></span>
        <span class="experimental-tag" hidden>Experimental</span><span class="chevron" aria-hidden="true">⌄</span>
      </button>
      <section class="panel" role="dialog" aria-label="Choose chart style" hidden>
        <label class="search-wrap"><span aria-hidden="true">⌕</span><input type="search" autocomplete="off" placeholder="Search styles" aria-label="Search chart styles"></label>
        <div class="filters" aria-label="Chart style categories" role="toolbar"></div>
        <div class="list" role="listbox" aria-label="Chart styles"></div>
        <div class="details" hidden></div>
        <p class="empty" hidden>No chart styles match this search.</p>
      </section>`;
    this.trigger = this.root.querySelector<HTMLButtonElement>(".trigger")!;
    this.panel = this.root.querySelector<HTMLDivElement>(".panel")!;
    this.search = this.root.querySelector<HTMLInputElement>("input[type=search]")!;
    this.list = this.root.querySelector<HTMLDivElement>(".list")!;
    this.filters = this.root.querySelector<HTMLDivElement>(".filters")!;
    this.details = this.root.querySelector<HTMLDivElement>(".details")!;
    this.renderFilters();
    this.renderTrigger();
    this.renderList();
    this.trigger.addEventListener("click", this.toggle);
    this.search.addEventListener("input", this.onSearch);
    this.panel.addEventListener("keydown", this.onPanelKeyDown);
    document.addEventListener("pointerdown", this.onDocumentPointerDown, true);
    window.addEventListener("resize", this.positionPanel);
    window.addEventListener("scroll", this.positionPanel, true);
  }

  public getValue(): ChartStyleId { return this.value; }

  public setValue(value: ChartStyleId, settings?: Readonly<Record<string, ChartStyleSettingValue>>): void {
    this.assertAlive();
    if (getChartStyleDefinition(value) === null) throw new RangeError(`Unknown chart style: ${String(value)}`);
    const currentSettings = this.settingsByStyle.get(value);
    const nextSettings = settings === undefined
      ? currentSettings ?? validateChartStyleSettings(value)
      : validateChartStyleSettings(value, settings);
    const styleChanged = this.value !== value;
    if (!styleChanged && currentSettings !== undefined && sameSettings(currentSettings, nextSettings)) return;
    const active = this.root.activeElement;
    const settingKey = active instanceof HTMLInputElement || active instanceof HTMLSelectElement ? active.dataset.setting : undefined;
    this.value = value;
    this.settingsByStyle.set(value, nextSettings);
    this.renderTrigger();
    this.renderList();
    if (settingKey !== undefined) this.details.querySelector<HTMLElement>(`[data-setting="${settingKey}"]`)?.focus();
  }

  public setTheme(theme: "light" | "dark"): void {
    this.assertAlive();
    this.host.dataset.theme = theme;
  }

  public setDirection(direction: "ltr" | "rtl"): void {
    this.assertAlive();
    this.host.setAttribute("dir", direction);
  }

  public destroy(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.trigger.removeEventListener("click", this.toggle);
    this.search.removeEventListener("input", this.onSearch);
    this.panel.removeEventListener("keydown", this.onPanelKeyDown);
    document.removeEventListener("pointerdown", this.onDocumentPointerDown, true);
    window.removeEventListener("resize", this.positionPanel);
    window.removeEventListener("scroll", this.positionPanel, true);
    this.root.replaceChildren();
    this.host.removeAttribute("data-chart-style-selector");
  }

  private readonly toggle = (): void => { if (this.opened) this.close(); else this.open(); };

  private open(): void {
    this.opened = true;
    this.panel.hidden = false;
    this.trigger.setAttribute("aria-expanded", "true");
    this.positionPanel();
    this.search.focus();
  }

  private close(restoreFocus = false): void {
    this.opened = false;
    this.panel.hidden = true;
    this.trigger.setAttribute("aria-expanded", "false");
    if (restoreFocus) this.trigger.focus();
  }

  private readonly onSearch = (): void => { this.query = this.search.value.trim().toLocaleLowerCase(); this.renderList(); };

  private readonly onPanelKeyDown = (event: KeyboardEvent): void => {
    if (event.key === "Escape") { event.preventDefault(); this.close(true); return; }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp" && event.key !== "Home" && event.key !== "End") return;
    const items = Array.from(this.list.querySelectorAll<HTMLButtonElement>("button[data-style-id]"));
    if (items.length === 0) return;
    const current = items.indexOf(this.root.activeElement as HTMLButtonElement);
    const target = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : (current + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
    event.preventDefault();
    items[target]?.focus();
  };

  private readonly onDocumentPointerDown = (event: PointerEvent): void => {
    if (this.opened && !event.composedPath().includes(this.host)) this.close();
  };

  private readonly positionPanel = (): void => {
    if (!this.opened) return;
    const bounds = this.trigger.getBoundingClientRect();
    this.panel.style.position = "fixed";
    this.panel.style.top = `${Math.max(8, Math.min(window.innerHeight - 360, bounds.bottom + 5))}px`;
    this.panel.style.left = `${Math.max(8, Math.min(window.innerWidth - Math.min(380, window.innerWidth - 16) - 8, bounds.left))}px`;
  };

  private renderFilters(): void {
    this.filters.innerHTML = CATEGORIES.map((category) => `<button type="button" data-category="${category}" aria-pressed="${this.category === category}">${category === "all" ? "All" : category === "recent" ? "Recent" : category[0]!.toUpperCase() + category.slice(1)}</button>`).join("");
    this.filters.querySelectorAll<HTMLButtonElement>("button[data-category]").forEach((button) => button.addEventListener("click", () => {
      this.category = button.dataset.category as CategoryFilter;
      this.renderFilters();
      this.renderList();
    }));
  }

  private renderTrigger(): void {
    const definition = getChartStyleDefinition(this.value)!;
    const icon = this.root.querySelector<SVGElement>(".trigger-icon")!;
    icon.innerHTML = `<path d="${definition.icon}"/>`;
    this.root.querySelector<HTMLElement>(".current-name")!.textContent = definition.name;
    const tag = this.root.querySelector<HTMLElement>(".experimental-tag")!;
    tag.hidden = !definition.experimental;
  }

  private renderList(): void {
    const matches = CHART_STYLE_REGISTRY.filter((item) => {
      const byCategory = this.category === "all" || (this.category === "favorites" ? this.preferences.favorites.includes(item.id) : this.category === "recent" ? this.preferences.recent.includes(item.id) : item.category === this.category);
      return byCategory && `${item.name} ${item.description} ${item.category} ${item.domain}`.toLocaleLowerCase().includes(this.query);
    });
    this.list.innerHTML = matches.map((item) => {
      const selected = this.value === item.id;
      const favorite = this.preferences.favorites.includes(item.id);
      return `<div class="style-row"><button type="button" class="style-choice" role="option" data-style-id="${item.id}" aria-selected="${selected}" title="${escapeAttribute(item.description)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${item.icon}"/></svg><span class="style-label"><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.description)}</small></span>${item.experimental ? "<span class=\"badge\">Experimental</span>" : ""}${selected ? "<span class=\"current\">Current</span>" : ""}</button><button type="button" class="favorite" data-favorite="${item.id}" aria-label="${favorite ? "Remove" : "Add"} ${escapeAttribute(item.name)} ${favorite ? "from" : "to"} favorites" aria-pressed="${favorite}">${favorite ? "★" : "☆"}</button></div>`;
    }).join("");
    this.list.hidden = matches.length === 0;
    this.root.querySelector<HTMLElement>(".empty")!.hidden = matches.length !== 0;
    this.list.querySelectorAll<HTMLButtonElement>("button[data-style-id]").forEach((button) => button.addEventListener("click", () => this.select(button.dataset.styleId as ChartStyleId)));
    this.list.querySelectorAll<HTMLButtonElement>("button[data-favorite]").forEach((button) => button.addEventListener("click", () => this.toggleFavorite(button.dataset.favorite as ChartStyleId)));
    this.renderDetails();
  }

  private renderDetails(): void {
    const item = getChartStyleDefinition(this.value)!;
    const settings = { ...validateChartStyleSettings(this.value, this.settingsByStyle.get(this.value) ?? {}) };
    this.details.hidden = false;
    this.details.innerHTML = `<div class="details-head"><div><strong>${escapeHtml(item.name)} settings</strong><small>${item.domain} · ${item.nativeWebgl2 ? "Canvas2D / WebGL2" : "Canvas2D"}</small></div><button type="button" class="reset">Reset</button></div><div class="settings-grid">${item.settings.map((setting) => renderSetting(setting, settings[setting.key]!)).join("")}</div>`;
    this.details.querySelector<HTMLButtonElement>(".reset")?.addEventListener("click", () => this.updateSettings(item.id, validateChartStyleSettings(item.id)));
    this.details.querySelectorAll<HTMLInputElement | HTMLSelectElement>("[data-setting]").forEach((control) => control.addEventListener("change", () => {
      const next = { ...settings };
      const setting = item.settings.find((entry) => entry.key === control.dataset.setting);
      if (setting === undefined) return;
      next[setting.key] = setting.type === "boolean" ? (control as HTMLInputElement).checked : setting.type === "number" ? Number(control.value) : control.value;
      try { this.updateSettings(item.id, validateChartStyleSettings(item.id, next)); }
      catch { control.setAttribute("aria-invalid", "true"); }
    }));
  }

  private select(id: ChartStyleId): void {
    this.value = id;
    const settings = this.settingsByStyle.get(id) ?? validateChartStyleSettings(id);
    this.settingsByStyle.set(id, settings);
    this.preferences = { ...this.preferences, recent: [id, ...this.preferences.recent.filter((value) => value !== id)].slice(0, 8) };
    writePreferences(this.storageKey, this.preferences);
    this.close(true);
    this.options.onSelect(id, settings);
    this.renderTrigger();
    this.renderList();
  }

  private updateSettings(id: ChartStyleId, settings: Readonly<Record<string, ChartStyleSettingValue>>): void {
    const active = this.root.activeElement;
    const settingKey = active instanceof HTMLInputElement || active instanceof HTMLSelectElement ? active.dataset.setting : undefined;
    this.settingsByStyle.set(id, settings);
    this.options.onSettingsChange?.(id, settings);
    this.renderList();
    if (settingKey !== undefined) this.details.querySelector<HTMLElement>("[data-setting=\"" + settingKey + "\"]")?.focus();
  }

  private toggleFavorite(id: ChartStyleId): void {
    const favorites = new Set(this.preferences.favorites);
    if (favorites.has(id)) favorites.delete(id); else favorites.add(id);
    this.preferences = { ...this.preferences, favorites: [...favorites] };
    writePreferences(this.storageKey, this.preferences);
    this.renderFilters();
    this.renderList();
  }

  private assertAlive(): void { if (this.disposed) throw new Error("ChartStyleSelector has been destroyed"); }
}

export function mountChartStyleSelector(host: HTMLElement, options: ChartStyleSelectorOptions): ChartStyleSelector {
  return new ChartStyleSelector(host, options);
}

function renderSetting(setting: (typeof CHART_STYLE_REGISTRY)[number]["settings"][number], value: ChartStyleSettingValue): string {
  const label = escapeHtml(setting.label);
  const title = escapeAttribute(setting.description);
  const key = escapeAttribute(setting.key);
  if (setting.type === "boolean") return `<label title="${title}"><span>${label}</span><input data-setting="${key}" type="checkbox" ${value ? "checked" : ""}></label>`;
  if (setting.type === "select") return `<label title="${title}"><span>${label}</span><select data-setting="${key}">${setting.options.map((option) => `<option value="${escapeAttribute(option.value)}" ${value === option.value ? "selected" : ""}>${escapeHtml(option.label)}</option>`).join("")}</select></label>`;
  if (setting.type === "color") return `<label title="${title}"><span>${label}</span><input data-setting="${key}" type="color" value="${escapeAttribute(String(value).slice(0, 7))}"></label>`;
  return `<label title="${title}"><span>${label}</span><input data-setting="${key}" type="number" min="${setting.min}" max="${setting.max}" step="${setting.step}" value="${value}"></label>`;
}

function readPreferences(key: string): Preferences {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    if (typeof value !== "object" || value === null) return { favorites: [], recent: [] };
    const candidate = value as { favorites?: unknown; recent?: unknown };
    const valid = new Set(CHART_STYLE_REGISTRY.map((item) => item.id));
    const parse = (input: unknown): ChartStyleId[] => Array.isArray(input) ? input.filter((item): item is ChartStyleId => typeof item === "string" && valid.has(item as ChartStyleId)).slice(0, 20) : [];
    return { favorites: parse(candidate.favorites), recent: parse(candidate.recent) };
  } catch { return { favorites: [], recent: [] }; }
}

function writePreferences(key: string, value: Preferences): void { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private browsing and quota failures do not block chart selection */ } }
function sameSettings(left: Readonly<Record<string, ChartStyleSettingValue>>, right: Readonly<Record<string, ChartStyleSettingValue>>): boolean {
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length && keys.every((key) => left[key] === right[key]);
}
function escapeHtml(value: string): string { return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[character]!); }
function escapeAttribute(value: string): string { return escapeHtml(value); }

const SELECTOR_CSS = `
:host{display:inline-block;color:var(--ok-chart-text,#e6ebf0);font:inherit;--ok-chart-panel:var(--surface-raised,#17222d);--ok-chart-border:var(--border-subtle,#3a4753);--ok-chart-muted:var(--text-muted,#a9b5c3);--ok-chart-accent:var(--accent,#69a5ff)}
:host([data-theme=light]){color:#17212b;--ok-chart-panel:#fff;--ok-chart-border:#cbd4dd;--ok-chart-muted:#536171;--ok-chart-accent:#155fc4}
.trigger{display:flex;align-items:center;gap:8px;min-width:132px;max-width:230px;padding:5px 9px;border:1px solid var(--ok-chart-border);border-radius:8px;background:var(--ok-chart-panel);color:inherit;text-align:start;cursor:pointer}
.trigger:hover,.trigger:focus-visible{border-color:var(--ok-chart-accent);outline:2px solid color-mix(in srgb,var(--ok-chart-accent) 30%,transparent);outline-offset:1px}
.trigger-icon{width:24px;height:24px;flex:0 0 24px;fill:none;stroke:currentColor;stroke-width:1.55;stroke-linecap:round;stroke-linejoin:round}.trigger-copy{display:grid;min-width:0}.eyebrow{font-size:10px;color:var(--ok-chart-muted)}.current-name{font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.experimental-tag{font-size:9px;color:#bd9cff}.chevron{margin-inline-start:auto;color:var(--ok-chart-muted)}
.panel{z-index:10000;width:min(380px,calc(100vw - 16px));max-height:min(560px,calc(100vh - 16px));overflow:auto;padding:10px;border:1px solid var(--ok-chart-border);border-radius:12px;background:var(--ok-chart-panel);color:inherit;box-shadow:0 14px 40px #0005;overscroll-behavior:contain}.panel[hidden]{display:none}.search-wrap{display:flex;align-items:center;gap:7px;padding:8px 10px;border:1px solid var(--ok-chart-border);border-radius:8px;color:var(--ok-chart-muted)}.search-wrap input{min-width:0;width:100%;border:0;outline:0;background:transparent;color:inherit;font:inherit}.filters{display:flex;gap:5px;overflow-x:auto;padding:8px 0}.filters button,.reset{padding:5px 8px;border:1px solid var(--ok-chart-border);border-radius:999px;background:transparent;color:inherit;font:inherit;font-size:11px;white-space:nowrap;cursor:pointer}.filters button[aria-pressed=true]{border-color:var(--ok-chart-accent);background:color-mix(in srgb,var(--ok-chart-accent) 18%,transparent)}
.list{display:grid;gap:3px}.list[hidden]{display:none}.style-row{display:flex;align-items:stretch;gap:4px}.style-choice{display:flex;align-items:center;gap:9px;min-width:0;flex:1;padding:7px;border:1px solid transparent;border-radius:8px;background:transparent;color:inherit;text-align:start;cursor:pointer}.style-choice:hover,.style-choice:focus-visible,.style-choice[aria-selected=true]{border-color:var(--ok-chart-border);background:color-mix(in srgb,var(--ok-chart-accent) 10%,transparent);outline:none}.style-choice svg{width:20px;height:20px;flex:none;fill:none;stroke:currentColor;stroke-width:1.55;stroke-linecap:round;stroke-linejoin:round}.style-label{display:grid;min-width:0;flex:1}.style-label strong{font-size:12px}.style-label small{font-size:10px;line-height:1.35;color:var(--ok-chart-muted)}.badge,.current{font-size:9px;white-space:nowrap;color:#bd9cff}.current{color:var(--ok-chart-accent)}.favorite{width:34px;border:1px solid transparent;border-radius:8px;background:transparent;color:#e5b54f;font-size:17px;cursor:pointer}.favorite:hover,.favorite:focus-visible{border-color:var(--ok-chart-border);outline:none}.empty{padding:9px;color:var(--ok-chart-muted);font-size:12px}.details{margin-top:9px;padding-top:9px;border-top:1px solid var(--ok-chart-border)}.details[hidden]{display:none}.details-head{display:flex;align-items:center;justify-content:space-between;gap:8px}.details-head div{display:grid}.details-head strong{font-size:12px}.details-head small{color:var(--ok-chart-muted);font-size:10px}.settings-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;margin-top:8px}.settings-grid label{display:grid;gap:4px;min-width:0;font-size:10px;color:var(--ok-chart-muted)}.settings-grid input,.settings-grid select{box-sizing:border-box;width:100%;min-height:32px;padding:4px 6px;border:1px solid var(--ok-chart-border);border-radius:6px;background:transparent;color:inherit;font:inherit}.settings-grid input[type=checkbox]{width:18px;min-height:24px;justify-self:start;accent-color:var(--ok-chart-accent)}.settings-grid input[type=color]{height:32px;padding:2px}.settings-grid input[aria-invalid=true]{border-color:#e15a68}.reset{color:var(--ok-chart-accent)}
:host([dir=rtl]) .trigger-copy{text-align:right}:host([dir=rtl]) .panel{text-align:right}@media(max-width:420px){.trigger{min-width:112px;max-width:170px}.trigger-icon{width:20px;height:20px;flex-basis:20px}.settings-grid{grid-template-columns:1fr}.style-label small{max-width:210px}}
.style-choice:hover,.style-choice:focus-visible,.style-choice[aria-selected=true]{border-color:var(--ok-chart-accent)}
`;
