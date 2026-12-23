"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { VirtualList } from "../../../dist/src/design-system/virtual-list.js";

export interface ObjectTreeVirtualRow {
  readonly key: string;
  readonly id: string;
  readonly label: string;
  readonly detail?: string;
  readonly kind: "series" | "indicator" | "drawing";
  readonly selected?: boolean;
  readonly visible?: boolean;
  readonly locked?: boolean;
  readonly color?: string;
  readonly canRemove?: boolean;
  readonly disabled?: boolean;
}

export type ObjectTreeVirtualAction = "select" | "toggle-visibility" | "toggle-lock" | "set-color" | "remove";

interface ObjectTreeVirtualListProps {
  readonly label: string;
  readonly rows: readonly ObjectTreeVirtualRow[];
  readonly className?: string;
  readonly disabled?: boolean;
  readonly onAction: (action: ObjectTreeVirtualAction, row: ObjectTreeVirtualRow) => void;
}

export function ObjectTreeVirtualList({ label, rows, className, disabled = false, onAction }: ObjectTreeVirtualListProps) {
  const [query, setQuery] = useState("");
  const viewportRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<VirtualList<ObjectTreeVirtualRow> | null>(null);
  const actionRef = useRef(onAction);
  const currentRowsRef = useRef<ReadonlyMap<string, ObjectTreeVirtualRow>>(new Map());
  actionRef.current = onAction;

  const normalizedQuery = query.trim().toLocaleLowerCase();
  const filteredRows = normalizedQuery.length === 0
    ? rows
    : rows.filter((row) => `${row.label} ${row.id} ${row.detail ?? ""}`.toLocaleLowerCase().includes(normalizedQuery));
  const selectedKey = filteredRows.find((row) => row.selected)?.key;
  currentRowsRef.current = new Map(filteredRows.map((row) => [row.key, row]));

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (viewport === null) return;
    const list = new VirtualList<ObjectTreeVirtualRow>(viewport, {
      keyOf: (row) => row.key,
      rowHeight: 40,
      overscan: 5,
      createRow: (document, row) => {
        const element = document.createElement("div");
        element.setAttribute("role", "listitem");
        const primary = document.createElement("button");
        primary.type = "button";
        primary.dataset.virtualListFocus = "";
        primary.dataset.objectVirtualAction = row.kind === "drawing" ? "select" : "toggle-visibility";
        const text = document.createElement("span");
        text.dataset.objectVirtualLabel = "";
        const detail = document.createElement("small");
        detail.dataset.objectVirtualDetail = "";
        primary.append(text, detail);
        element.append(primary);
        if (row.kind === "drawing") {
          for (const [action, title] of [["toggle-visibility", "Toggle visibility"], ["toggle-lock", "Toggle lock"], ["remove", "Remove"]] as const) {
            const button = document.createElement("button");
            button.type = "button";
            button.dataset.objectVirtualAction = action;
            button.title = title;
            button.textContent = action === "toggle-visibility" ? "Hide" : action === "toggle-lock" ? "Lock" : "Delete";
            element.append(button);
          }
        } else if (row.kind === "indicator" || row.canRemove === true) {
          const button = document.createElement("button");
          button.type = "button";
          button.dataset.objectVirtualAction = "remove";
          button.title = row.kind === "indicator" ? "Remove indicator" : "Remove series";
          button.textContent = "Remove";
          element.append(button);
        }
        if (row.color !== undefined) {
          const color = document.createElement("input");
          color.type = "color";
          color.dataset.objectVirtualAction = "set-color";
          color.title = `Set ${row.label} color`;
          color.addEventListener("input", () => {
            const current = currentRowsRef.current.get(row.key);
            if (current !== undefined) actionRef.current("set-color", { ...current, color: color.value });
          });
          element.append(color);
        }
        element.addEventListener("click", (event) => {
          const target = event.target instanceof HTMLElement
            ? event.target.closest<HTMLElement>("[data-object-virtual-action]")
            : null;
          const action = target?.dataset.objectVirtualAction as ObjectTreeVirtualAction | undefined;
          const current = currentRowsRef.current.get(row.key);
          if (action !== undefined && action !== "set-color" && current !== undefined) actionRef.current(action, current);
        });
        return element;
      },
      updateRow: (element, row) => {
        const signature = [row.label, row.detail ?? "", Boolean(row.selected), row.visible !== false, Boolean(row.locked), row.color ?? "", Boolean(disabled)].join("\u001f");
        if (element.dataset.objectVirtualSignature === signature) return;
        element.dataset.objectVirtualSignature = signature;
        element.dataset.objectVirtualRow = row.kind;
        element.dataset.objectId = row.id;
        if (row.kind === "drawing") element.dataset.drawingId = row.id;
        element.dataset.objectSelected = String(Boolean(row.selected));
        element.dataset.objectVisible = String(row.visible !== false);
        element.dataset.objectLocked = String(Boolean(row.locked));
        if (row.kind === "drawing") {
          element.dataset.drawingSelected = String(Boolean(row.selected));
          element.dataset.drawingVisible = String(row.visible !== false);
          element.dataset.drawingLocked = String(Boolean(row.locked));
        }
        const primary = element.querySelector<HTMLButtonElement>("[data-virtual-list-focus]");
        const text = element.querySelector<HTMLElement>("[data-object-virtual-label]");
        const detail = element.querySelector<HTMLElement>("[data-object-virtual-detail]");
        if (text !== null) text.textContent = row.label;
        if (detail !== null) detail.textContent = row.detail ?? "";
        if (primary !== null) {
          primary.disabled = disabled || row.disabled === true;
          primary.setAttribute("aria-label", row.kind === "drawing" ? `Select ${row.id}` : `${row.label}${row.detail ? `, ${row.detail}` : ""}`);
          primary.setAttribute("aria-current", row.selected ? "true" : "false");
        }
        for (const button of Array.from(element.querySelectorAll<HTMLButtonElement>("[data-object-virtual-action]"))) {
          const action = button.dataset.objectVirtualAction;
          button.disabled = disabled || row.disabled === true;
          if (action === "toggle-visibility") {
            button.textContent = row.visible === false ? "Show" : "Hide";
            button.setAttribute("aria-label", `${row.visible === false ? "Show" : "Hide"} ${row.label}`);
            button.setAttribute("aria-pressed", String(row.visible !== false));
          } else if (action === "toggle-lock") {
            button.textContent = row.locked ? "Unlock" : "Lock";
            button.setAttribute("aria-label", `${row.locked ? "Unlock" : "Lock"} ${row.label}`);
            button.setAttribute("aria-pressed", String(Boolean(row.locked)));
          } else if (action === "remove") button.setAttribute("aria-label", `Remove ${row.label}`);
        }
        const color = element.querySelector<HTMLInputElement>("input[data-object-virtual-action='set-color']");
        if (color !== null && row.color !== undefined) {
          color.value = row.color;
          color.disabled = disabled || row.disabled === true;
          color.setAttribute("aria-label", `${row.label} color`);
        }
      },
    });
    listRef.current = list;
    list.update(filteredRows, selectedKey);
    return () => {
      list.dispose();
      if (listRef.current === list) listRef.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    listRef.current?.update(filteredRows, selectedKey);
  }, [filteredRows, selectedKey]);

  return (
    <section className={className} aria-label={`${label} object list`}>
      <input
        id={`${label.replaceAll(" ", "-")}-object-search`}
        type="search"
        aria-label={`Search ${label}`}
        placeholder="Search objects"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <div ref={viewportRef} data-object-virtual-list="true" aria-label={label} />
      {filteredRows.length === 0 ? <p role="status">No objects match this search.</p> : null}
    </section>
  );
}
