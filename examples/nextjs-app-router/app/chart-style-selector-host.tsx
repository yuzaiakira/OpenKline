"use client";

import { useEffect, useRef } from "react";
import {
  mountChartStyleSelector,
  type ChartStyleId,
  type ChartStyleSelector,
  type ChartStyleSettingValue,
} from "openkline/experimental/chart-styles";

interface ChartStyleSelectorHostProps {
  readonly value: ChartStyleId;
  readonly settings?: Readonly<Record<string, ChartStyleSettingValue>>;
  readonly theme: "light" | "dark";
  readonly direction?: "ltr" | "rtl";
  readonly label?: string;
  readonly onSelect: (style: ChartStyleId, settings: Readonly<Record<string, ChartStyleSettingValue>>) => void;
  readonly onSettingsChange?: (style: ChartStyleId, settings: Readonly<Record<string, ChartStyleSettingValue>>) => void;
}

export function ChartStyleSelectorHost(props: ChartStyleSelectorHostProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const selectorRef = useRef<ChartStyleSelector | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  useEffect(() => {
    const host = hostRef.current;
    if (host === null) return;
    const initial = propsRef.current;
    const selector = mountChartStyleSelector(host, {
      value: initial.value,
      settings: initial.settings,
      theme: initial.theme,
      direction: initial.direction,
      label: initial.label,
      storageKey: "openkline-application-chart-style-preferences-v1",
      onSelect: (style, settings) => propsRef.current.onSelect(style, settings),
      onSettingsChange: (style, settings) => propsRef.current.onSettingsChange?.(style, settings),
    });
    selectorRef.current = selector;
    return () => {
      selector.destroy();
      if (selectorRef.current === selector) selectorRef.current = null;
    };
  }, []);

  useEffect(() => {
    const selector = selectorRef.current;
    if (selector === null) return;
    selector.setValue(props.value, props.settings);
    selector.setTheme(props.theme);
    if (props.direction !== undefined) selector.setDirection(props.direction);
  }, [props.value, props.settings, props.theme, props.direction]);

  return <div ref={hostRef} className="openkline-chart-style-selector-host" aria-label={props.label ?? "Chart style"} />;
}
