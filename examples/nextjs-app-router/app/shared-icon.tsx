import { createElement } from "react";
import { getIconShapes, isDirectionalIcon } from "../../../dist/src/design-system/icon-registry.js";

export function OpenKlineIcon({
  name,
  size = 16,
  label,
  state = "default",
  className = "",
}: {
  readonly name: string;
  readonly size?: 16 | 20 | 24;
  readonly label?: string;
  readonly state?: "default" | "active" | "selected" | "disabled";
  readonly className?: string;
}) {
  const shapes = getIconShapes(name);
  return <svg className={`ui-icon ui-icon--${size} ui-icon--${state} ${className}`} data-icon-name={name} data-icon-state={state} data-rtl-flip={isDirectionalIcon(name) ? "true" : undefined} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" role={label === undefined ? undefined : "img"} aria-label={label} aria-hidden={label === undefined ? "true" : undefined} focusable="false">{shapes.map((shape, index) => {
    const attributes: Record<string, string | number> = { key: index };
    for (const [name, value] of Object.entries(shape.attributes)) {
      const reactName = name.replace(/-([a-z])/g, (_match, letter: string) => letter.toUpperCase());
      attributes[reactName] = value;
    }
    return createElement(shape.tag, attributes, shape.text);
  })}</svg>;
}
