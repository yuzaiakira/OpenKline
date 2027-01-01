import { designTokensToCss } from "../design-system/tokens.js";

export const STYLE_MARKER = "data-openkline-widget-style";

const widgetStyleRegistry = new WeakMap<Document, { element: HTMLStyleElement; count: number; owned: boolean }>();

export const WIDGET_CSS = `
[data-openkline-widget] {
${designTokensToCss("dark")}
  --openkline-widget-bg: var(--ok-color-canvas);
  --openkline-widget-panel: var(--ok-color-surface);
  /* Border tokens target WCAG 2.2 AA 1.4.11 (≥3:1) against panel/bg surfaces. */
  --openkline-widget-border: var(--ok-color-border-strong);
  --openkline-widget-text: var(--ok-color-text);
  --openkline-widget-muted: var(--ok-color-text-muted);
  --openkline-widget-focus: var(--ok-color-focus);
  --openkline-widget-active: var(--ok-color-accent-soft);
  --openkline-widget-danger: var(--ok-color-negative);
  box-sizing: border-box;
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  min-width: 240px;
  min-height: 280px;
  height: 100%;
  container-type: inline-size;
  container-name: openkline-widget;
  overflow: hidden;
  color: var(--openkline-widget-text);
  background: var(--openkline-widget-bg);
  border: 1px solid var(--openkline-widget-border);
  border-radius: 6px;
  font: 13px/1.4 system-ui, sans-serif;
}
[data-openkline-widget][data-theme="light"] {
${designTokensToCss("light")}
  --openkline-widget-bg: var(--ok-color-canvas);
  --openkline-widget-panel: var(--ok-color-surface);
  --openkline-widget-border: var(--ok-color-border-strong);
  --openkline-widget-text: var(--ok-color-text);
  --openkline-widget-muted: var(--ok-color-text-muted);
  --openkline-widget-focus: var(--ok-color-focus);
  --openkline-widget-active: var(--ok-color-accent-soft);
  --openkline-widget-danger: var(--ok-color-negative);
}
@media (prefers-reduced-motion: reduce) {
  [data-openkline-widget],
  [data-openkline-widget] * {
    animation: none !important;
    transition: none !important;
    scroll-behavior: auto !important;
  }
}
[data-openkline-widget] *, [data-openkline-widget] *::before, [data-openkline-widget] *::after {
  box-sizing: border-box;
}
[data-openkline-widget] [data-openkline-toolbar] {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  min-height: 46px;
  padding: 5px 7px;
  background: var(--openkline-widget-panel);
  border-bottom: 1px solid var(--openkline-widget-border);
  z-index: 2;
}
[data-openkline-widget] [data-openkline-toolbar-group] {
  display: flex;
  flex: 0 1 auto;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  min-width: 0;
  padding-inline-end: 7px;
  border-inline-end: 1px solid var(--openkline-widget-border);
}
[data-openkline-widget] [data-openkline-toolbar-group="panels"] {
  margin-inline-start: auto;
  border-inline-end: 0;
  padding-inline-end: 0;
}
[data-openkline-widget] [data-openkline-field] {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
[data-openkline-widget] label {
  color: var(--openkline-widget-muted);
  white-space: nowrap;
}
[data-openkline-widget] button,
[data-openkline-widget] select,
[data-openkline-widget] input {
  min-height: 32px;
  min-width: 32px;
  border: 1px solid var(--openkline-widget-border);
  border-radius: 4px;
  color: var(--openkline-widget-text);
  background: var(--openkline-widget-bg);
  font: inherit;
}
[data-openkline-widget] button,
[data-openkline-widget] select {
  padding: 4px 8px;
  cursor: pointer;
}
[data-openkline-widget] input {
  width: 105px;
  padding: 4px 6px;
}
[data-openkline-widget] button:hover:not(:disabled),
[data-openkline-widget] select:hover,
[data-openkline-widget] input:hover {
  border-color: var(--openkline-widget-focus);
}
[data-openkline-widget] button,
[data-openkline-widget] select,
[data-openkline-widget] input {
  transition: border-color var(--ok-motion-fast, 120ms ease), background-color var(--ok-motion-fast, 120ms ease), color var(--ok-motion-fast, 120ms ease), box-shadow var(--ok-motion-fast, 120ms ease);
}
[data-openkline-widget] [data-openkline-toolbar] button[aria-pressed="true"],
[data-openkline-widget] [data-openkline-toolbar] button[aria-expanded="true"] {
  border-color: var(--openkline-widget-focus);
  color: var(--openkline-widget-focus);
  background: var(--openkline-widget-active);
}
[data-openkline-widget] button:focus-visible,
[data-openkline-widget] select:focus-visible,
[data-openkline-widget] input:focus-visible {
  outline: 2px solid var(--openkline-widget-focus);
  outline-offset: 1px;
}
[data-openkline-widget] button:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}
[data-openkline-widget] [data-openkline-content] {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
[data-openkline-widget] [data-openkline-chart-grid] {
  position: relative;
  flex: 1 1 auto;
  min-height: 220px;
  min-width: 0;
  display: grid;
  gap: 4px;
  padding: 4px;
  background: var(--openkline-widget-bg);
}
[data-openkline-widget] [data-openkline-chart-grid][data-layout="single"] {
  grid-template-columns: 1fr;
  grid-template-rows: 1fr;
}
[data-openkline-widget] [data-openkline-chart-grid][data-layout="two-horizontal"] {
  grid-template-columns: 1fr 1fr;
  grid-template-rows: 1fr;
}
[data-openkline-widget] [data-openkline-chart-grid][data-layout="two-vertical"] {
  grid-template-columns: 1fr;
  grid-template-rows: 1fr 1fr;
}
[data-openkline-widget] [data-openkline-chart-grid][data-layout="four-grid"] {
  grid-template-columns: 1fr 1fr;
  grid-template-rows: 1fr 1fr;
}
[data-openkline-widget] [data-openkline-chart-slot] {
  position: relative;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  border: 1px solid var(--openkline-widget-border);
  border-radius: 4px;
  overflow: hidden;
  background: var(--openkline-widget-panel);
}
[data-openkline-widget] [data-openkline-chart-slot][data-active="true"] {
  box-shadow: inset 0 0 0 2px var(--openkline-widget-focus);
}
[data-openkline-widget] [data-openkline-chart-slot-header] {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 3px 6px;
  font-size: 12px;
  color: var(--openkline-widget-muted);
  background: color-mix(in srgb, var(--openkline-widget-panel) 85%, var(--openkline-widget-focus));
  border-bottom: 1px solid var(--openkline-widget-border);
}
[data-openkline-widget] [data-openkline-chart] {
  position: relative;
  flex: 1 1 auto;
  min-height: 120px;
  min-width: 0;
}
[data-openkline-widget] [data-openkline-status],
[data-openkline-widget] [data-openkline-error],
[data-openkline-widget] [data-openkline-empty] {
  padding: 5px 9px;
  color: var(--openkline-widget-muted);
  background: var(--openkline-widget-panel);
  border-top: 1px solid var(--openkline-widget-border);
}
[data-openkline-widget] [data-openkline-error] {
  color: var(--openkline-widget-danger);
}
[data-openkline-widget] [data-openkline-panel-title] {
  margin: 0;
  font: inherit;
  font-weight: 600;
}
[data-openkline-widget] [data-openkline-empty] {
  position: absolute;
  inset: 50% auto auto 50%;
  transform: translate(-50%, -50%);
  border: 0;
  background: transparent;
  text-align: center;
  pointer-events: none;
}
[data-openkline-widget] [data-openkline-modal-layer] {
  position: absolute;
  inset: 0;
  z-index: 20;
  display: flex;
  align-items: stretch;
  justify-content: flex-end;
  pointer-events: none;
}
[data-openkline-widget] [data-openkline-modal-layer][hidden] {
  display: none !important;
  pointer-events: none !important;
}
[data-openkline-widget] [data-openkline-modal-layer][hidden] * {
  pointer-events: none !important;
}
[data-openkline-widget] [data-openkline-modal-backdrop] {
  position: absolute;
  inset: 0;
  background: color-mix(in srgb, #000 35%, transparent);
  pointer-events: auto;
}
[data-openkline-widget] [data-openkline-modal-layer][data-chart-interactive="true"] {
  pointer-events: none;
}
[data-openkline-widget] [data-openkline-modal-layer][data-chart-interactive="true"] [data-openkline-modal-backdrop] {
  display: none;
  pointer-events: none;
}
[data-openkline-widget] [data-openkline-modal-layer][data-chart-interactive="true"] [data-openkline-panel] {
  pointer-events: auto;
}
[data-openkline-widget] [data-openkline-panel] {
  position: relative;
  z-index: 1;
  width: min(420px, 100%);
  max-height: 100%;
  overflow: auto;
  margin: 0;
  padding: 9px;
  border: 0;
  border-inline-start: 1px solid var(--openkline-widget-border);
  background: var(--openkline-widget-bg);
  pointer-events: auto;
  box-shadow: -8px 0 24px color-mix(in srgb, #000 28%, transparent);
}
[data-openkline-widget][data-direction="rtl"] [data-openkline-panel] {
  border-inline-start: 0;
  border-inline-end: 1px solid var(--openkline-widget-border);
  box-shadow: 8px 0 24px color-mix(in srgb, #000 28%, transparent);
}
[data-openkline-widget] [data-openkline-panel][hidden] {
  display: none !important;
}
[data-openkline-widget] [data-openkline-panel] [data-openkline-panel-header] {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 7px;
}
[data-openkline-widget] [data-openkline-panel-title] {
  font-weight: 600;
}
[data-openkline-widget] [data-openkline-panel-search] {
  width: 100%;
  margin-bottom: 7px;
}
[data-openkline-widget] [data-openkline-panel-list] {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 5px;
}
[data-openkline-widget] [data-openkline-panel-list] button {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  width: 100%;
  text-align: start;
}
[data-openkline-widget] [data-openkline-panel-list] button[aria-pressed="true"] {
  border-color: var(--openkline-widget-focus);
  box-shadow: inset 0 0 0 1px var(--openkline-widget-focus);
}
[data-openkline-widget] [data-openkline-panel-description] {
  display: block;
  color: var(--openkline-widget-muted);
  font-size: 12px;
  margin: 2px 0 7px;
}
[data-openkline-widget] [data-openkline-panel-form] {
  display: flex;
  flex-wrap: wrap;
  align-items: end;
  gap: 6px;
  margin: 7px 0;
}
[data-openkline-widget] [data-openkline-panel-form] [data-openkline-field] {
  flex: 0 1 140px;
}
[data-openkline-widget] [data-openkline-panel-subtitle] {
  display: block;
  margin: 9px 0 5px;
  color: var(--openkline-widget-muted);
  font-weight: 600;
}
[data-openkline-widget] [data-openkline-tool-grid] {
  display: grid;
  gap: 9px;
}
[data-openkline-widget] [data-openkline-tool-section] { min-width: 0; }
[data-openkline-widget] [data-openkline-tool-section] [data-openkline-panel-subtitle] { margin-block: 8px 5px; }
[data-openkline-widget] [data-openkline-tool-group-grid] { display: flex; flex-wrap: wrap; gap: 5px; }
[data-openkline-widget] [data-openkline-tool-group-grid] button { gap: 7px; min-height: 36px; }
[data-openkline-widget] [data-openkline-drawing-search],
[data-openkline-widget] [data-openkline-drawing-group] { width: min(100%, 360px); margin-block-end: 6px; }
[data-openkline-widget] [data-openkline-tool-grid] button[data-active="true"] {
  border-color: var(--openkline-widget-focus);
  background: color-mix(in srgb, var(--openkline-widget-focus) 18%, var(--openkline-widget-bg));
}
[data-openkline-widget] [data-openkline-object-row],
[data-openkline-widget] [data-openkline-watchlist-row],
[data-openkline-widget] [data-openkline-comparison-row] {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
  min-height: 32px;
  padding: 3px 0;
  /* Keep ≥3:1 non-text contrast after compositing onto panel (WCAG 1.4.11). */
  border-bottom: 1px solid color-mix(in srgb, var(--openkline-widget-border) 85%, transparent);
}
[data-openkline-widget] [data-openkline-object-row] > span,
[data-openkline-widget] [data-openkline-watchlist-row] > span,
[data-openkline-widget] [data-openkline-comparison-row] > span {
  flex: 1 1 120px;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
[data-openkline-widget] [data-openkline-object-search] {
  box-sizing: border-box;
  width: 100%;
  min-height: 36px;
  margin-bottom: 5px;
  padding: 5px 8px;
  border: 1px solid var(--openkline-widget-border);
  border-radius: 4px;
  background: var(--openkline-widget-bg);
  color: var(--openkline-widget-text);
  font: inherit;
}
[data-openkline-widget] [data-openkline-object-tree-list] {
  position: relative;
  max-height: min(52vh, 480px);
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-gutter: stable;
}
[data-openkline-widget] [data-openkline-object-tree-list] [data-openkline-object-row] {
  box-sizing: border-box;
  height: 34px;
  min-height: 34px;
  flex-wrap: nowrap;
}
[data-openkline-widget] [data-openkline-settings-grid],
[data-openkline-widget] [data-openkline-replay-grid] {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: 7px;
}
[data-openkline-widget] [data-openkline-settings-grid] [data-openkline-field],
[data-openkline-widget] [data-openkline-replay-grid] [data-openkline-field] {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 3px;
}
[data-openkline-widget] [data-openkline-panel-empty] {
  color: var(--openkline-widget-muted);
  padding: 4px 0;
}
[data-openkline-widget] [data-openkline-panel-error] {
  color: #fca5a5;
  margin-top: 5px;
}
[data-openkline-widget] [data-openkline-quote-stale],
[data-openkline-widget] [data-openkline-quote-error] {
  color: #fbbf24;
  font-size: 12px;
}
[data-openkline-widget] [data-openkline-quote-error] {
  color: #fca5a5;
}
@media (max-width: 640px) {
  [data-openkline-widget] [data-openkline-toolbar] {
    gap: 4px;
    padding: 5px;
  }
  [data-openkline-widget] [data-openkline-toolbar-group] { flex-wrap: nowrap; flex: 0 0 auto; padding-inline-end: 5px; }
  [data-openkline-widget] [data-openkline-toolbar-group="panels"] { margin-inline-start: 0; }
  [data-openkline-widget] [data-openkline-field] {
    flex: 1 1 auto;
  }
  [data-openkline-widget] [data-openkline-field] label {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }
  [data-openkline-widget] button,
  [data-openkline-widget] select,
  [data-openkline-widget] input {
    min-height: 44px;
    min-width: 44px;
  }
  [data-openkline-widget] [data-openkline-panel] {
    width: 100%;
  }
}
@container openkline-widget (max-width: 640px) {
  [data-openkline-widget] [data-openkline-toolbar] {
    flex-wrap: nowrap;
    overflow-x: auto;
    overflow-y: hidden;
    overscroll-behavior-x: contain;
    scrollbar-width: thin;
    min-height: 56px;
  }
  [data-openkline-widget] [data-openkline-toolbar] > button {
    flex: 0 0 auto;
  }
  [data-openkline-widget] [data-openkline-toolbar-group] { flex-wrap: nowrap; flex: 0 0 auto; padding-inline-end: 5px; }
  [data-openkline-widget] [data-openkline-toolbar-group="panels"] { margin-inline-start: 0; }
  [data-openkline-widget] [data-openkline-field] {
    flex: 0 0 auto;
  }
  [data-openkline-widget] [data-openkline-field] label {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }
  [data-openkline-widget] button,
  [data-openkline-widget] select,
  [data-openkline-widget] input {
    min-height: 44px;
    min-width: 44px;
  }
  [data-openkline-widget] [data-openkline-chart-grid][data-layout="two-horizontal"],
  [data-openkline-widget] [data-openkline-chart-grid][data-layout="four-grid"] {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: repeat(auto-fit, minmax(160px, 1fr));
  }
}
/* Keep shared design-system classes inside the owning Widget boundary. */
[data-openkline-widget] .ok-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--ok-space-2, 8px);
  min-height: 36px;
  padding: 0 var(--ok-space-3, 12px);
  border: 1px solid var(--ok-color-border-strong, #82968a);
  border-radius: var(--ok-radius-sm, 6px);
  color: var(--ok-color-text, #15251f);
  background: var(--ok-color-surface, #fff);
  font: inherit;
  cursor: pointer;
}
[data-openkline-widget] .ok-button:hover:not(:disabled) { background: var(--ok-color-surface-hover, #eaf2ee); }
[data-openkline-widget] .ok-button:disabled { opacity: .56; cursor: not-allowed; }
@media (max-width: 640px) {
  [data-openkline-widget] button.ok-button,
  [data-openkline-widget] button.ok-icon-button { min-height: 44px; min-width: 44px; }
}
@container openkline-widget (max-width: 640px) {
  [data-openkline-widget] button.ok-button,
  [data-openkline-widget] button.ok-icon-button { min-height: 44px; min-width: 44px; }
}
[data-openkline-widget] .ui-icon { display: inline-block; flex: 0 0 auto; vertical-align: middle; overflow: visible; }
[data-openkline-widget] .ui-icon--16 { width: 16px; height: 16px; }
[data-openkline-widget] .ui-icon--20 { width: 20px; height: 20px; }
[data-openkline-widget] .ui-icon--24 { width: 24px; height: 24px; }
[data-openkline-widget] .ui-icon--active,
[data-openkline-widget] .ui-icon--selected { color: var(--ok-color-accent, #2c8a75); }
[data-openkline-widget] .ui-icon--disabled { opacity: .42; }
[data-openkline-widget]:dir(rtl) .ui-icon[data-rtl-flip="true"] { transform: scaleX(-1); }
`;

export interface AcquireWidgetStylesOptions {
  readonly mode?: "inject" | "external";
  readonly nonce?: string;
}

/** Acquire a reference-counted Widget stylesheet for the owning Document. */
export function acquireWidgetStyles(document: Document, options: AcquireWidgetStylesOptions = {}): () => void {
  const mode = options.mode ?? "inject";
  if (mode === "external") {
    // Host owns stylesheet loading (link tag / bundled CSS). Nothing to release.
    return () => undefined;
  }
  let record = widgetStyleRegistry.get(document);
  if (record === undefined) {
    const existing = document.querySelector<HTMLStyleElement>(`style[${STYLE_MARKER}]`);
    if (existing !== null) {
      record = { element: existing, count: 1, owned: false };
    } else {
      const element = document.createElement("style");
      element.setAttribute(STYLE_MARKER, "");
      if (options.nonce !== undefined && options.nonce.length > 0) element.nonce = options.nonce;
      element.textContent = WIDGET_CSS;
      document.head.append(element);
      record = { element, count: 1, owned: true };
    }
    widgetStyleRegistry.set(document, record);
  } else {
    record.count += 1;
  }
  return () => {
    const current = widgetStyleRegistry.get(document);
    if (current === undefined) return;
    current.count -= 1;
    if (current.count > 0) return;
    widgetStyleRegistry.delete(document);
    if (current.owned) current.element.remove();
  };
}

export function countWidgetStyleElements(document: Document): number {
  return document.querySelectorAll(`style[${STYLE_MARKER}]`).length;
}
