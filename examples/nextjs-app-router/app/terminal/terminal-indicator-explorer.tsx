"use client";

import { useMemo, useState } from "react";
import type { IndicatorMetadata, IndicatorParameterDefinition, IndicatorResult, SeriesStyle, WorkspaceIndicator } from "openkline";
import styles from "./terminal.module.css";

export interface TerminalIndicatorCatalogItem {
  readonly id: string;
  readonly label: string;
  readonly short: string;
  readonly pane: "main" | "new";
  readonly category: string;
  readonly description: string;
  readonly metadata: IndicatorMetadata;
  readonly parameters: Readonly<Record<string, unknown>>;
}

interface TerminalIndicatorExplorerProps {
  readonly catalog: readonly TerminalIndicatorCatalogItem[];
  readonly instances: readonly WorkspaceIndicator[];
  readonly results: Readonly<Record<string, IndicatorResult>>;
  readonly parameters: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
  readonly favorites: readonly string[];
  readonly recent: readonly string[];
  readonly presets: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
  readonly onFavorite: (id: string) => void;
  readonly onParametersChange: (id: string, parameters: Record<string, unknown>) => void;
  readonly onAdd: (id: string, parameters: Record<string, unknown>, pane: string | "new") => string | undefined;
  readonly onRemove: (instanceId: string) => void;
  readonly onSetParameters: (instanceId: string, parameters: Record<string, unknown>) => string | undefined;
  readonly onSetVisible: (instanceId: string, visible: boolean) => boolean;
  readonly onSetOutputStyle: (instanceId: string, outputId: string, style: SeriesStyle) => void;
  readonly onSavePreset: (id: string, parameters: Record<string, unknown>) => void;
  readonly onApplyPreset: (id: string) => void;
}

function fieldValue(value: unknown): string {
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
}

function parameterLabel(name: string): string {
  const spaced = name.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replaceAll("_", " ");
  const capitalized = spaced.charAt(0).toUpperCase() + spaced.slice(1);
  return capitalized.replace(/\b(Rsi|Vwap|Roc|Cmo|Cmf|Trix|Cci|Adx|Macd|Hma|Wma|Rma|Dema|Tema|Atr)\b/g, (term) => term.toUpperCase());
}

function parameterInput(
  metadata: IndicatorParameterDefinition,
  value: unknown,
  onChange: (value: unknown) => void,
  label: string,
) {
  if (metadata.type === "boolean") {
    return <input aria-label={label} type="checkbox" checked={value === true} onChange={(event) => onChange(event.target.checked)} />;
  }
  if (metadata.type === "enum") {
    return <select aria-label={label} value={fieldValue(value)} onChange={(event) => onChange(event.target.value)}>
      {(metadata.values ?? []).map((choice) => <option key={choice} value={choice}>{choice}</option>)}
    </select>;
  }
  const numeric = metadata.type === "integer" || metadata.type === "number";
  return <input
    aria-label={label}
    type={numeric ? "number" : "text"}
    min={metadata.min}
    max={metadata.max}
    step={metadata.type === "integer" ? 1 : "any"}
    value={fieldValue(value)}
    onChange={(event) => onChange(numeric ? (event.target.value === "" ? "" : Number(event.target.value)) : event.target.value)}
  />;
}

export function TerminalIndicatorExplorer(props: TerminalIndicatorExplorerProps) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [selectedId, setSelectedId] = useState(props.catalog[0]?.id ?? "");
  const [pane, setPane] = useState<Record<string, string | "new">>({});
  const [error, setError] = useState<string | null>(null);
  const categories = useMemo(() => [...new Set(props.catalog.map((item) => item.category))].sort(), [props.catalog]);
  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return props.catalog
      .filter((item) => category === "all" || item.category === category)
      .filter((item) => !favoritesOnly || props.favorites.includes(item.id))
      .filter((item) => normalized.length === 0 || `${item.id} ${item.label} ${item.description} ${item.category}`.toLowerCase().includes(normalized))
      .sort((left, right) => Number(props.favorites.includes(right.id)) - Number(props.favorites.includes(left.id))
        || Number(props.recent.includes(right.id)) - Number(props.recent.includes(left.id))
        || left.label.localeCompare(right.label));
  }, [category, favoritesOnly, props.catalog, props.favorites, props.recent, query]);
  const selected = props.catalog.find((item) => item.id === selectedId) ?? props.catalog[0];

  return <div className={styles.indicatorExplorer}>
    <div className={styles.indicatorExplorerHeader}>
      <div><strong>Indicators</strong><small>{props.catalog.length} built-in definitions · active {props.instances.length}</small></div>
      <button type="button" className={styles.favoriteButton} aria-pressed={favoritesOnly} onClick={() => setFavoritesOnly((value) => !value)}>{favoritesOnly ? "★ Favorites" : "☆ Favorites"}</button>
    </div>
    <div className={styles.indicatorExplorerFilters}>
      <label className={styles.searchField}><span>⌕</span><input aria-label="Search indicators" placeholder="Search by name or description" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      <label className={styles.visuallyHidden} htmlFor="terminal-indicator-category">Indicator category</label>
      <select id="terminal-indicator-category" aria-label="Indicator category" value={category} onChange={(event) => setCategory(event.target.value)}>
        <option value="all">All categories</option>
        {categories.map((item) => <option key={item} value={item}>{item}</option>)}
      </select>
    </div>
    <div className={styles.indicatorCatalogList} role="list" aria-label="Indicator catalog">
      {filtered.map((item) => {
        const isFavorite = props.favorites.includes(item.id);
        return <div className={`${styles.indicatorCatalogRow} ${selected?.id === item.id ? styles.indicatorCatalogSelected : ""}`} role="listitem" key={item.id}>
          <button type="button" className={styles.indicatorCatalogSelect} aria-pressed={selected?.id === item.id} onClick={() => { setSelectedId(item.id); setError(null); }}>
            <strong>{item.label}</strong><small>{item.category} · {item.pane === "main" ? "overlay" : "separate pane"}</small>
          </button>
          <button type="button" className={styles.favoriteButton} aria-label={`${isFavorite ? "Remove" : "Add"} ${item.label} ${isFavorite ? "from" : "to"} favorites`} aria-pressed={isFavorite} onClick={() => props.onFavorite(item.id)}>{isFavorite ? "★" : "☆"}</button>
          <button type="button" className={styles.presetButton} onClick={() => {
            const values = { ...(props.parameters[item.id] ?? item.parameters) };
            const result = props.onAdd(item.id, values, pane[item.id] ?? item.pane);
            setError(result ?? null);
          }}>Add</button>
        </div>;
      })}
      {filtered.length === 0 ? <div className={styles.emptyState}>No indicators match this search.</div> : null}
    </div>
    {selected !== undefined ? <section className={styles.indicatorSelectedSettings} aria-label={`${selected.label} settings`}>
      <div className={styles.indicatorSelectedTitle}><div><strong>{selected.label}</strong><p>{selected.description}</p></div><span>{selected.metadata.outputs.map((output) => output.title).join(" · ")}</span></div>
      <div className={styles.indicatorParameterGrid}>
        {selected.metadata.parameters.map((parameter) => {
          const values = props.parameters[selected.id] ?? selected.parameters;
          const label = parameterLabel(parameter.name);
          return <label className={styles.formLabel} key={parameter.name}>{label}
            {parameterInput(parameter, values[parameter.name], (value) => props.onParametersChange(selected.id, { ...values, [parameter.name]: value }), `${selected.label} ${label}`)}
          </label>;
        })}
        <label className={styles.formLabel}>Placement<select aria-label={`${selected.label} placement`} value={pane[selected.id] ?? selected.pane} onChange={(event) => setPane((current) => ({ ...current, [selected.id]: event.target.value }))}>
          <option value={selected.pane}>{selected.pane === "main" ? "Price pane" : "New pane"}</option>
          <option value={selected.pane === "main" ? "new" : "main"}>{selected.pane === "main" ? "New pane" : "Price pane"}</option>
        </select></label>
      </div>
      <div className={styles.indicatorSettingsActions}>
        <button type="button" className={styles.secondaryButton} onClick={() => props.onSavePreset(selected.id, { ...(props.parameters[selected.id] ?? selected.parameters) })}>Save preset</button>
        {props.presets[selected.id] !== undefined ? <button type="button" className={styles.secondaryButton} onClick={() => props.onApplyPreset(selected.id)}>Apply preset</button> : null}
      </div>
      {error !== null ? <p className={styles.indicatorError} role="alert">{error}</p> : null}
    </section> : null}
    <section className={styles.activeIndicatorList} aria-label="Applied indicator instances">
      <h3>Applied to active chart</h3>
      {props.instances.length === 0 ? <p className={styles.emptyState}>No indicators are applied to this chart.</p> : props.instances.map((instance) => {
        const definition = props.catalog.find((item) => item.id === instance.indicatorId);
        const result = props.results[instance.id];
        const values = instance.parameters as Record<string, unknown>;
        const outputRows = definition?.metadata.outputs ?? [];
        const visible = outputRows.some((output) => instance.outputStyles[output.id]?.visible !== false);
        return <details className={styles.activeIndicatorItem} data-indicator-instance={instance.id} data-indicator-id={instance.indicatorId} key={instance.id}>
          <summary><span><strong>{definition?.label ?? instance.indicatorId}</strong><small>{instance.id} · {instance.paneId}</small></span><span className={styles.indicatorLatestValues}>{result?.outputs.map((output) => {
            const latest = output.points.at(-1)?.value;
            return <span key={output.id}>{output.title} {latest === null || latest === undefined ? "—" : Number(latest).toLocaleString(undefined, { maximumFractionDigits: 4 })}</span>;
          })}</span></summary>
          <div className={styles.activeIndicatorActions}>
            <button type="button" className={styles.secondaryButton} onClick={() => {
              const next = !visible;
              props.onSetVisible(instance.id, next);
            }}>{visible ? "Hide" : "Show"}</button>
            <button type="button" className={styles.secondaryButton} onClick={() => props.onRemove(instance.id)}>Remove</button>
          </div>
          {definition !== undefined ? <div className={styles.indicatorParameterGrid}>
            {definition.metadata.parameters.map((parameter) => <label className={styles.formLabel} key={parameter.name}>{parameterLabel(parameter.name)}
              {parameterInput(parameter, values[parameter.name], (value) => {
                const next = { ...values, [parameter.name]: value };
                setError(props.onSetParameters(instance.id, next) ?? null);
              }, `${definition.label} ${parameterLabel(parameter.name)}`)}
            </label>)}
            {outputRows.map((output) => {
              const style = instance.outputStyles[output.id] ?? {};
              return <label className={styles.formLabel} key={output.id}>{output.title} color<input type="color" aria-label={`${definition.label} ${output.title} color`} value={typeof style.color === "string" ? style.color : "#5b8cff"} onChange={(event) => props.onSetOutputStyle(instance.id, output.id, { ...style, color: event.target.value })} /></label>;
            })}
          </div> : null}
        </details>;
      })}
    </section>
  </div>;
}
