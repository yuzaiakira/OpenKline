"use client";

import { useMemo, useState } from "react";
import { ObjectTreeVirtualList, type ObjectTreeVirtualAction, type ObjectTreeVirtualRow } from "../object-tree-virtual-list";
import styles from "../studio.module.css";

export function ObjectTreeListFixture() {
  const [listDisabled, setListDisabled] = useState(false);
  const [firstRowDisabled, setFirstRowDisabled] = useState(false);
  const [offscreenRowDisabled, setOffscreenRowDisabled] = useState(false);
  const [seriesActions, setSeriesActions] = useState(false);
  const [selectedKey, setSelectedKey] = useState("row-0");
  const [labelRevision, setLabelRevision] = useState(0);
  const [lastAction, setLastAction] = useState("none");
  const [mounted, setMounted] = useState(true);

  const rows = useMemo<readonly ObjectTreeVirtualRow[]>(() => Array.from({ length: 120 }, (_, index) => {
    const key = `row-${index}`;
    const common = {
      key,
      id: key,
      label: `${index === 0 && labelRevision > 0 ? "Updated " : ""}Object item ${index}`,
      detail: `Fixture ${index}`,
      selected: selectedKey === key,
      visible: true,
    };
    if (index === 0) return { ...common, kind: "drawing", disabled: firstRowDisabled, color: "#fbbf24" };
    if (index === 1) return {
      ...common,
      kind: "series",
      canRemove: seriesActions,
      color: seriesActions ? "#60a5fa" : undefined,
    };
    if (index === 2) return { ...common, kind: "indicator" };
    if (index === 50) return { ...common, kind: "drawing", disabled: offscreenRowDisabled };
    return { ...common, kind: "drawing" };
  }), [firstRowDisabled, labelRevision, offscreenRowDisabled, selectedKey, seriesActions]);

  const onAction = (action: ObjectTreeVirtualAction, row: ObjectTreeVirtualRow): void => {
    setLastAction(`${action}:${row.id}`);
    if (action === "select") setSelectedKey(row.key);
  };

  return (
    <section aria-label="Object Tree synchronization fixture">
      <h2>Object Tree synchronization fixture</h2>
      <button type="button" onClick={() => setListDisabled((value) => !value)}>Toggle list disabled</button>
      <button type="button" onClick={() => setFirstRowDisabled((value) => !value)}>Toggle first row disabled</button>
      <button type="button" onClick={() => setOffscreenRowDisabled((value) => !value)}>Toggle offscreen row disabled</button>
      <button type="button" onClick={() => setSeriesActions((value) => !value)}>Toggle series actions</button>
      <button type="button" onClick={() => setLabelRevision((value) => value + 1)}>Replace item labels</button>
      <button type="button" onClick={() => setSelectedKey("row-90")}>Select distant item</button>
      <button type="button" onClick={() => setMounted((value) => !value)}>{mounted ? "Unmount object list" : "Mount object list"}</button>
      <output data-testid="object-list-last-action" aria-live="polite">{lastAction}</output>
      {mounted ? <ObjectTreeVirtualList label="Virtual list fixture" className={styles.studioObjectList} rows={rows} disabled={listDisabled} onAction={onAction} /> : null}
    </section>
  );
}
