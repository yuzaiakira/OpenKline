export type DesignButtonVariant = "primary" | "secondary" | "quiet" | "danger";

export interface DesignButtonOptions {
  readonly label: string;
  readonly text?: string;
  readonly variant?: DesignButtonVariant;
  readonly disabled?: boolean;
}

export function createDesignButton(document: Document, options: DesignButtonOptions): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `ok-button ok-button--${options.variant ?? "secondary"}`;
  button.setAttribute("aria-label", options.label);
  button.textContent = options.text ?? options.label;
  button.disabled = options.disabled ?? false;
  return button;
}

export function createDesignPanel(document: Document, label: string): HTMLElement {
  const panel = document.createElement("section");
  panel.className = "ok-panel";
  panel.setAttribute("aria-label", label);
  return panel;
}

export function createDesignDialog(document: Document, label: string): HTMLDialogElement {
  const dialog = document.createElement("dialog");
  dialog.className = "ok-dialog";
  dialog.setAttribute("aria-label", label);
  return dialog;
}

export const designSystemComponentCss = `
.ok-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--ok-space-2, 8px);
  min-height: 36px;
  padding: 0 var(--ok-space-3, 12px);
  border: 1px solid var(--ok-color-border, #d4dfd9);
  border-radius: var(--ok-radius-sm, 6px);
  color: var(--ok-color-text, #15251f);
  background: var(--ok-color-surface, #fff);
  font: inherit;
  cursor: pointer;
  transition: background var(--ok-motion-fast, 120ms ease), border-color var(--ok-motion-fast, 120ms ease), color var(--ok-motion-fast, 120ms ease);
}
.ok-button:hover:not(:disabled) { background: var(--ok-color-surface-hover, #eaf2ee); }
.ok-button:disabled { opacity: .56; cursor: not-allowed; }
.ok-button:focus-visible, .ok-icon-button:focus-visible, .ok-field:focus-visible, .ok-menu-item:focus-visible {
  outline: 2px solid var(--ok-color-focus, #087d69);
  outline-offset: 2px;
}
.ok-button--primary { border-color: var(--ok-color-accent, #126b59); color: var(--ok-color-text-on-accent, #fff); background: var(--ok-color-accent, #126b59); font-weight: 650; }
.ok-button--primary:hover:not(:disabled) { background: var(--ok-color-accent-strong, #0b5547); }
.ok-button--quiet { border-color: transparent; background: transparent; }
.ok-button--danger { color: var(--ok-color-negative, #cc514b); }
.ok-icon-button { display: inline-grid; place-items: center; width: 36px; min-width: 36px; height: 36px; padding: 0; border: 1px solid transparent; border-radius: var(--ok-radius-sm, 6px); color: var(--ok-color-text-muted, #52655d); background: transparent; cursor: pointer; }
.ok-icon-button:hover { color: var(--ok-color-text, #15251f); background: var(--ok-color-surface-hover, #eaf2ee); }
.ok-panel { min-width: 0; border: 1px solid var(--ok-color-border, #d4dfd9); border-radius: var(--ok-radius-md, 10px); background: var(--ok-color-surface, #fff); color: var(--ok-color-text, #15251f); }
.ok-menu { display: grid; min-width: 184px; gap: 2px; padding: var(--ok-space-1, 4px); border: 1px solid var(--ok-color-border-strong, #a9bbb1); border-radius: var(--ok-radius-md, 10px); background: var(--ok-color-surface-raised, #fff); box-shadow: 0 14px 36px rgb(12 27 21 / 18%); }
.ok-menu-item { display: flex; align-items: center; min-height: 36px; padding: 0 var(--ok-space-3, 12px); border: 0; border-radius: var(--ok-radius-sm, 6px); color: var(--ok-color-text, #15251f); background: transparent; text-align: start; font: inherit; cursor: pointer; }
.ok-menu-item:hover, .ok-menu-item[aria-current="true"] { background: var(--ok-color-surface-hover, #eaf2ee); }
.ok-field { min-height: 38px; width: 100%; padding: 0 var(--ok-space-3, 12px); border: 1px solid var(--ok-color-border-strong, #a9bbb1); border-radius: var(--ok-radius-sm, 6px); color: var(--ok-color-text, #15251f); background: var(--ok-color-surface, #fff); font: inherit; }
.ok-dialog { width: min(520px, calc(100vw - 32px)); max-height: min(80vh, 720px); padding: var(--ok-space-6, 24px); border: 1px solid var(--ok-color-border-strong, #a9bbb1); border-radius: var(--ok-radius-lg, 16px); color: var(--ok-color-text, #15251f); background: var(--ok-color-surface-raised, #fff); box-shadow: 0 24px 70px rgb(12 27 21 / 22%); }
.ok-dialog::backdrop { background: var(--ok-color-scrim, rgb(12 27 21 / 48%)); }
.ok-drawer { min-width: 0; max-width: min(440px, 100vw); height: 100%; overflow: auto; border-inline-start: 1px solid var(--ok-color-border, #d4dfd9); background: var(--ok-color-surface, #fff); color: var(--ok-color-text, #15251f); }
@media (prefers-reduced-motion: reduce) { .ok-button { transition: none; } }
`;
