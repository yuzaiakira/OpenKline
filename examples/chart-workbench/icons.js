const paths = Object.freeze({
  brand: '<path d="M4 19V12h4v7M10 19V5h4v14M16 19V9h4v10"/><path d="m4 9 6-4 4 2 6-4"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  star: '<path d="m12 3 2.5 5.4 5.9.7-4.3 4.1 1.1 5.8-5.2-2.9-5.2 2.9 1.1-5.8L3.6 9.1l5.9-.7L12 3Z"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  chevronRight: '<path d="m9 6 6 6-6 6"/>',
  chevronLeft: '<path d="m15 6-6 6 6 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  search: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4 4"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>',
  edit: '<path d="m5 16 9.5-9.5 3 3L8 19H5v-3Z"/><path d="m13 8 3 3"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/>',
  moon: '<path d="M19 15.5A7.8 7.8 0 0 1 8.5 5 8.5 8.5 0 1 0 19 15.5Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/>',
  fullscreen: '<path d="M8 4H4v4M16 4h4v4M20 16v4h-4M4 16v4h4"/>',
  undo: '<path d="M9 7 4 12l5 5"/><path d="M5 12h8a6 6 0 0 1 6 6"/>',
  redo: '<path d="m15 7 5 5-5 5"/><path d="M19 12h-8a6 6 0 0 0-6 6"/>',
  save: '<path d="M5 4h12l2 2v14H5z"/><path d="M8 4v6h8V4M8 20v-6h8v6"/>',
  camera: '<path d="M4 7h4l1.5-2h5L16 7h4v12H4z"/><circle cx="12" cy="13" r="3.5"/>',
  bell: '<path d="M6 17h12l-1.5-2v-4a4.5 4.5 0 0 0-9 0v4L6 17Z"/><path d="M10 20h4"/>',
  compare: '<path d="M5 7h14M5 17h14"/><path d="m9 4-4 3 4 3M15 14l4 3-4 3"/>',
  chartCandles: '<path d="M5 4v16M12 3v18M19 6v12"/><rect x="3" y="8" width="4" height="6"/><rect x="10" y="7" width="4" height="8"/><rect x="17" y="10" width="4" height="5"/>',
  chartBars: '<path d="M5 4v16M12 4v16M19 4v16M2 9h6M9 14h6M16 7h6"/>',
  chartHollow: '<path d="M5 4v16M12 3v18M19 6v12"/><rect x="3" y="8" width="4" height="6"/><rect x="10" y="7" width="4" height="8"/><rect x="17" y="10" width="4" height="5"/>',
  chartHeikin: '<path d="M4 18 9 12l4 3 7-9"/><circle cx="4" cy="18" r="1.5"/><circle cx="9" cy="12" r="1.5"/><circle cx="13" cy="15" r="1.5"/><circle cx="20" cy="6" r="1.5"/>',
  chartLine: '<path d="m3 17 4-5 4 2 4-7 6 4"/>',
  chartArea: '<path d="m3 17 4-5 4 2 4-7 6 4v7H3Z"/><path d="m3 17 4-5 4 2 4-7 6 4"/>',
  chartBaseline: '<path d="M3 13h18"/><path d="m3 9 5 2 4-5 4 3 5-2"/>',
  cursor: '<path d="m5 3 4 16 3-5 5 3L5 3Z"/>',
  crosshair: '<path d="M12 3v18M3 12h18"/><circle cx="12" cy="12" r="2.5"/>',
  dot: '<circle cx="12" cy="12" r="3.5"/>',
  magic: '<path d="m5 19 9-9"/><path d="m14 4 1.3 2.7L18 8l-2.7 1.3L14 12l-1.3-2.7L10 8l2.7-1.3L14 4Z"/><path d="m19 14 .7 1.3L21 16l-1.3.7L19 18l-.7-1.3L17 16l1.3-.7L19 14Z"/>',
  eraser: '<path d="m5 15 8-9 6 5-8 9H7l-3-3 1-2Z"/><path d="m12 8 6 5M10 20h10"/>',
  line: '<path d="M4 18 19 6"/><circle cx="4" cy="18" r="1.5"/><circle cx="19" cy="6" r="1.5"/>',
  channel: '<path d="M4 17 16 5M8 21 20 9"/><path d="M4 17h4M16 5h4"/>',
  fan: '<path d="M4 19 20 5M4 19h16M4 19l11-14M4 19l5-14"/>',
  shape: '<rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="12" cy="12" r="3"/>',
  pattern: '<path d="m3 16 4-7 4 5 4-9 6 9"/><circle cx="3" cy="16" r="1.5"/><circle cx="7" cy="9" r="1.5"/><circle cx="11" cy="14" r="1.5"/><circle cx="15" cy="5" r="1.5"/><circle cx="21" cy="14" r="1.5"/>',
  wave: '<path d="M3 14c3-10 6 10 9 0s6-10 9 0"/>',
  measure: '<path d="M4 19 19 4"/><path d="M7 19H4v-3M19 7V4h-3M8 16l2 2M11 13l2 2M14 10l2 2"/>',
  positionLong: '<path d="M12 20V4M7 9l5-5 5 5M5 8h14M5 16h14"/>',
  positionShort: '<path d="M12 4v16M7 15l5 5 5-5M5 8h14M5 16h14"/>',
  volume: '<path d="M4 20V11M8 20V6M12 20V9M16 20V4M20 20V13"/>',
  vwap: '<path d="M4 18 9 7l3 7 4-10 4 14M3 20h18"/>',
  text: '<path d="M5 5h14M12 5v14M8 19h8"/>',
  note: '<path d="M5 4h14v12l-4 4H5z"/><path d="M9 9h6M9 13h4"/>',
  callout: '<path d="M4 5h16v10H9l-5 4z"/><path d="M8 9h8M8 12h5"/>',
  label: '<path d="M4 6h12l4 6-4 6H4z"/><circle cx="9" cy="12" r="1.5"/>',
  pin: '<path d="M8 4h8l-1 5 3 3-5 1-1 7-1-7-5-1 3-3-1-5Z"/>',
  table: '<rect x="4" y="5" width="16" height="14"/><path d="M4 10h16M4 15h16M10 5v14M15 5v14"/>',
  image: '<rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="m5 17 4-4 3 3 3-4 4 5"/>',
  comment: '<path d="M5 5h14v11H9l-4 4z"/><path d="M8 9h8M8 12h5"/>',
  sticker: '<path d="M6 4h9l4 4v12H6z"/><path d="M15 4v5h5M9 14h6"/>',
  eye: '<path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6Z"/><circle cx="12" cy="12" r="2.5"/>',
  eyeOff: '<path d="m4 4 16 16M9.5 6.4A10 10 0 0 1 12 6c5.5 0 9 6 9 6a17 17 0 0 1-3.3 3.8M6.3 8.2C4.2 9.8 3 12 3 12s3.5 6 9 6c.9 0 1.7-.1 2.5-.4"/>',
  lock: '<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v2"/>',
  unlock: '<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 7-3M12 14v2"/>',
  trash: '<path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13M10 10v7M14 10v7"/>',
  repeat: '<path d="M4 8h12l-3-3M20 16H8l3 3"/><path d="M16 8a4 4 0 0 1 4 4M8 16a4 4 0 0 1-4-4"/>',
  sort: '<path d="M5 6h14M5 12h10M5 18h6"/>',
  magnet: '<path d="M6 5v7a6 6 0 0 0 12 0V5M6 8h4M14 8h4"/>',
  infinity: '<path d="M7.5 8C4 8 4 16 7.5 16c2.5 0 4.1-4 4.5-4s2 4 4.5 4c3.5 0 3.5-8 0-8-2.5 0-4.1 4-4.5 4s-2-4-4.5-4Z"/>',
  panel: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M4 10h16"/>',
  sidebar: '<path d="M5 5h14v14H5zM15 5v14"/>',
  watchlist: '<path d="M7 5h13M7 12h13M7 19h13"/><circle cx="3.5" cy="5" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="19" r="1"/>',
  objectTree: '<path d="M6 5h12M6 12h12M6 19h12"/><circle cx="3" cy="5" r="1"/><circle cx="3" cy="12" r="1"/><circle cx="3" cy="19" r="1"/>',
  data: '<path d="M5 4h14v16H5zM8 8h8M8 12h8M8 16h5"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/>',
  calendar: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4M16 3v4M4 10h16"/>',
  more: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
  copy: '<rect x="8" y="7" width="11" height="12" rx="2"/><path d="M16 7V5H5v12h3"/>',
  expand: '<path d="M8 4H4v4M16 4h4v4M20 16v4h-4M4 16v4h4"/>',
  external: '<path d="M13 5h6v6M19 5l-8 8"/><path d="M18 13v5H5V5h5"/>',
  drag: '<circle cx="9" cy="5" r=".8"/><circle cx="15" cy="5" r=".8"/><circle cx="9" cy="12" r=".8"/><circle cx="15" cy="12" r=".8"/><circle cx="9" cy="19" r=".8"/><circle cx="15" cy="19" r=".8"/>',
  color: '<circle cx="12" cy="12" r="8"/><circle cx="9" cy="10" r="1"/><circle cx="14" cy="8" r="1"/><path d="M8 14c2 2 5 3 8 1"/>',
  lineStyle: '<path d="M4 8h4M11 8h2M17 8h3M4 16h16"/>',
  font: '<path d="M5 6h14M12 6v13M8 19h8M8 13h8"/>',
  check: '<path d="m5 12 4 4 10-10"/>',
  plusCircle: '<circle cx="12" cy="12" r="8.5"/><path d="M12 8v8M8 12h8"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  replay: '<path d="M5 8V4L2 7l3 3"/><path d="M5 7a8 8 0 1 1-1 9"/><path d="M11 9v6l5-3-5-3Z"/>',
  instrumentStock: '<circle cx="12" cy="12" r="8.5"/><path d="M7 15c2.5-4.8 5-5.8 7.3-3.1 1.2 1.4 2.2 1.5 3.7-.9"/>',
  instrumentIndex: '<path d="M4 17h16M5 14l4-4 3 2 5-6 2 2"/>',
  instrumentCrypto: '<path d="M9 5h4a3 3 0 0 1 0 6H9m0 0h5a3 3 0 0 1 0 6H9M9 3v18M6 5h3M6 19h3"/>',
  instrumentForex: '<path d="M4 8h13l-3-3M20 16H7l3 3"/><path d="m17 8 3 3-3 3"/>',
});

const aliases = Object.freeze({
  trendLine: "line", horizontalLine: "line", verticalLine: "line", ray: "line", extendedLine: "line", arrow: "line",
  fibonacci: "fan", fibFan: "fan", fibArc: "fan", fibonacciSpiral: "pattern", gann: "fan", pitchfork: "fan",
  rectangle: "shape", rotatedRectangle: "shape", ellipse: "shape", circle: "shape", triangle: "shape", polyline: "pattern",
  brush: "pattern", arc: "shape", curve: "pattern", doubleCurve: "pattern", forecast: "pattern", ruler: "measure",
  positionLong: "positionLong", positionShort: "positionShort", volumeProfile: "volume", vwap: "vwap", text: "text", note: "note",
  callout: "callout", label: "label", pin: "pin", table: "table", image: "image", comment: "comment", sticker: "sticker",
});

export const ICON_NAMES = Object.freeze(Object.keys(paths));

export const CATEGORY_ICON_IDS = Object.freeze({
  cursor: "cursor", trend: "line", channel: "channel", pitchfork: "fan", fibonacci: "fan", gann: "fan",
  pattern: "pattern", cyclic: "clock", forecast: "pattern", volume: "volume", measurement: "measure", shape: "shape", annotation: "text",
});

export function icon(name, className = "", label = "") {
  const path = paths[name] ?? paths.shape;
  const accessible = label === "" ? 'aria-hidden="true"' : `role="img" aria-label="${String(label).replaceAll('"', "&quot;")}"`;
  return `<svg class="ui-icon ${className}" data-icon-name="${String(name).replaceAll('"', "&quot;")}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" ${accessible}>${path}</svg>`;
}

export function iconForTool(type, category = "trend") {
  if (/channel|regression|pitchfork/i.test(type)) return "channel";
  if (/fibonacci|gann|pitchfan/i.test(type)) return "fan";
  if (/position|risk-reward/i.test(type)) return type.includes("short") ? "positionShort" : "positionLong";
  if (/volume|vwap/i.test(type)) return "volume";
  if (/text|note|comment|label|callout|signpost|sticker/i.test(type)) return "text";
  if (/pattern|wave|sine|cypher|drives/i.test(type)) return "pattern";
  if (/range|measure|ruler|zoom|time-cycles|cyclic/i.test(type)) return "measure";
  if (/rect|ellipse|circle|triangle|sector|image|pin/i.test(type)) return "shape";
  if (/line|ray|arrow|forecast|ghost-feed/i.test(type)) return "line";
  return CATEGORY_ICON_IDS[category] ?? "shape";
}

export function iconForInstrument(category = "Stock") {
  if (category === "Index") return "instrumentIndex";
  if (category === "Crypto") return "instrumentCrypto";
  if (category === "Forex") return "instrumentForex";
  return "instrumentStock";
}
