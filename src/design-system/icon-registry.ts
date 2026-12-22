import { builtInDrawingTools } from "../drawings/geometry.js";

const paths: Readonly<Record<string, string>> = Object.freeze({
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
  chartCandles: '<path d="M5 4v16M12 3v18M19 6v12"/><rect x="3" y="8" width="4" height="6" fill="currentColor"/><rect x="10" y="7" width="4" height="8" fill="currentColor"/><rect x="17" y="10" width="4" height="5" fill="currentColor"/>',
  chartBars: '<path d="M5 4v16M12 4v16M19 4v16M2 9h6M9 14h6M16 7h6"/>',
  chartHollow: '<path d="M5 4v16M12 3v18M19 6v12"/><rect x="3" y="8" width="4" height="6"/><rect x="10" y="7" width="4" height="8"/><rect x="17" y="10" width="4" height="5"/>',
  chartHeikin: '<path d="M5 3v18M12 3v18M19 3v18"/><rect x="3" y="11" width="4" height="5" fill="currentColor"/><rect x="10" y="7" width="4" height="8" fill="none"/><rect x="17" y="5" width="4" height="6" fill="currentColor"/>',
  chartLine: '<path d="m3 17 4-5 4 2 4-7 6 4"/>',
  chartArea: '<path d="m3 17 4-5 4 2 4-7 6 4v7H3Z"/><path d="m3 17 4-5 4 2 4-7 6 4"/>',
  chartBaseline: '<path d="M3 13h18"/><path d="m3 9 5 2 4-5 4 3 5-2"/>',
  cursor: '<path d="m5 3 4 16 3-5 5 3L5 3Z"/>',
  crosshair: '<path d="M12 3v18M3 12h18"/><circle cx="12" cy="12" r="2.5"/>',
  dot: '<circle cx="12" cy="12" r="3.5"/>',
  circle: '<circle cx="12" cy="12" r="8"/>',
  magic: '<path d="m5 19 9-9"/><path d="m14 4 1.3 2.7L18 8l-2.7 1.3L14 12l-1.3-2.7L10 8l2.7-1.3L14 4Z"/><path d="m19 14 .7 1.3L21 16l-1.3.7L19 18l-.7-1.3L17 16l1.3-.7L19 14Z"/>',
  eraser: '<path d="m5 15 8-9 6 5-8 9H7l-3-3 1-2Z"/><path d="m12 8 6 5M10 20h10"/>',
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
  expand: '<path d="M4 10V4h6M14 4h6v6M20 14v6h-6M10 20H4v-6"/><path d="m4 4 6 6M20 4l-6 6M20 20l-6-6M4 20l6-6"/>',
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
  resize: '<path d="M4 20 20 4M13 4h7v7M4 13v7h7"/>',
  zoomIn: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 4 4M10.5 7v7M7 10.5h7"/>',
  zoomOut: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 4 4M7 10.5h7"/>',
  missing: '<circle cx="12" cy="12" r="8.5"/><path d="M9.5 9a2.6 2.6 0 1 1 4.5 1.8c-1.1 1-2 1.3-2 3M12 17.5h.01"/>',
});

const drawingPaths: Readonly<Record<string, string>> = Object.freeze({
  "horizontal-line": '<path d="M3 12h18"/><circle cx="4" cy="12" r="1.6"/><circle cx="20" cy="12" r="1.6"/>',
  "vertical-line": '<path d="M12 3v18"/><circle cx="12" cy="4" r="1.6"/><circle cx="12" cy="20" r="1.6"/>',
  "trend-line": '<path d="M4 19 20 5"/><circle cx="4" cy="19" r="1.5"/><circle cx="20" cy="5" r="1.5"/>',
  ray: '<path d="M4 19 18 7M14 7h4v4"/><circle cx="4" cy="19" r="1.5"/>',
  "extended-line": '<path d="M3 20 21 4M3 16V20h4M17 4h4v4"/>',
  "parallel-channel": '<path d="M4 18 15 6M8 21 19 9M4 18h4M15 6h4"/><path d="M6 17 10 20" stroke-dasharray="1.5 2"/>',
  rectangle: '<rect x="4" y="5" width="16" height="14" rx="1"/><circle cx="4" cy="5" r="1"/><circle cx="20" cy="19" r="1"/>',
  "fibonacci-retracement": '<path d="M5 4v16M19 4v16M5 6h14M5 9h14M5 12h14M5 15h14M5 18h14"/><path d="M16 8h3M16 11h3M16 14h3M16 17h3" stroke-dasharray="1 2"/>',
  "fibonacci-extension": '<path d="M4 17 10 7l4 5 6-7M10 7h10M14 12h6M4 17h16"/><path d="M17 9h3M17 14h3" stroke-dasharray="1 2"/>',
  "price-range": '<path d="M7 5v14M17 5v14M7 6h10M7 18h10M12 8v8M10 10l2-2 2 2M10 14l2 2 2-2"/>',
  "date-range": '<path d="M5 6h14v12H5zM5 10h14M8 4v4M16 4v4M8 13h2M12 13h2M16 13h1"/>',
  "long-position": '<path d="M5 6h14M5 12h14M5 18h14M12 20V4M9 7l3-3 3 3"/><path d="M7 8v3M17 13v4" stroke-dasharray="1 2"/>',
  "short-position": '<path d="M5 6h14M5 12h14M5 18h14M12 4v16M9 17l3 3 3-3"/><path d="M7 13v3M17 7v3" stroke-dasharray="1 2"/>',
  text: '<path d="M5 5h14M12 5v14M8 19h8"/><path d="M8 9h8" stroke-dasharray="1 2"/>',
  "horizontal-ray": '<path d="M4 12h16M16 8l4 4-4 4"/><circle cx="4" cy="12" r="1.7"/>',
  "cross-line": '<path d="M12 3v18M3 12h18"/><circle cx="12" cy="12" r="3"/>',
  "info-line": '<path d="M4 18 20 6"/><circle cx="4" cy="18" r="1.5"/><circle cx="20" cy="6" r="1.5"/><path d="M12 8v4M12 15h.01"/>',
  "trend-angle": '<path d="M4 19h16M4 19 18 6"/><path d="M10 19a6 6 0 0 0-1.8-4.2"/><circle cx="4" cy="19" r="1.4"/>',
  arrow: '<path d="M4 19 18 5M12 5h6v6"/><path d="M4 19h5"/>',
  dot: '<circle cx="12" cy="12" r="4.2"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/>',
  "regression-channel": '<path d="M4 18 17 7M4 11 17 4M8 21 21 10"/><path d="M5 14 18 6" stroke-dasharray="1 2"/>',
  "regression-trend": '<path d="M4 18 20 6M4 14 20 2M4 22 20 10"/><path d="M4 14 20 6" stroke-dasharray="1.5 2"/>',
  "flat-top-channel": '<path d="M4 7h16M4 18 20 7M4 18h5"/><circle cx="4" cy="7" r="1"/><circle cx="4" cy="18" r="1"/>',
  "flat-bottom-channel": '<path d="M4 17h16M4 6 20 17M4 6h5"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="17" r="1"/>',
  pitchfork: '<path d="M4 18 12 7l8 11M12 7v13M4 18h16"/><circle cx="12" cy="7" r="1.5"/>',
  "inside-pitchfork": '<path d="M4 18 12 7l8 11M12 7v13M7 14h10"/><path d="M8 13 12 7l4 6" stroke-dasharray="1 2"/>',
  "schiff-pitchfork": '<path d="M4 17 13 7l7 11M13 7v13M4 17h16"/><path d="M7 13 13 7" stroke-dasharray="1 2"/>',
  "modified-schiff-pitchfork": '<path d="M5 14 13 7l7 11M13 7v13M5 14h15"/><circle cx="5" cy="14" r="1.4"/>',
  "rotated-rectangle": '<path d="m5 17 4-11 10 2-4 11z"/><circle cx="5" cy="17" r="1"/><circle cx="19" cy="8" r="1"/>',
  ellipse: '<ellipse cx="12" cy="12" rx="8" ry="5"/><path d="M12 4v16M4 12h16" stroke-dasharray="1 2"/>',
  circle: '<circle cx="12" cy="12" r="7"/><path d="M12 5v14M5 12h14" stroke-dasharray="1 2"/>',
  triangle: '<path d="m12 4 8 15H4z"/><circle cx="12" cy="4" r="1"/><circle cx="20" cy="19" r="1"/>',
  polyline: '<path d="m4 18 4-10 5 7 7-9"/><circle cx="4" cy="18" r="1.3"/><circle cx="8" cy="8" r="1.3"/><circle cx="13" cy="15" r="1.3"/><circle cx="20" cy="6" r="1.3"/>',
  path: '<path d="M4 17c3-10 5 5 8-3s5-5 8-7"/><circle cx="4" cy="17" r="1.3"/><circle cx="20" cy="7" r="1.3"/>',
  brush: '<path d="M4 17c2-7 4 5 7-3s5 5 9-7" stroke-width="2.8"/><path d="M4 20h6"/>',
  freehand: '<path d="M4 16c1-8 3 1 5-5s3 7 5 1 3 4 6-6"/><path d="M4 20h16" stroke-dasharray="1 2"/>',
  highlighter: '<path d="m5 16 9-10 5 5-9 10H5z"/><path d="m11 10 5 5M4 21h16" stroke-width="2.2"/>',
  arc: '<path d="M4 18a9 9 0 0 1 16-6"/><path d="M4 18h4M20 12v4"/><circle cx="4" cy="18" r="1.3"/>',
  curve: '<path d="M4 19c0-10 16-10 16-14"/><circle cx="4" cy="19" r="1.3"/><circle cx="20" cy="5" r="1.3"/>',
  "fibonacci-channel": '<path d="M4 18 18 5M7 21 21 8M4 18h3M18 5h3"/><path d="M6 17h14M8 15h11M10 13h8" stroke-dasharray="1 2"/>',
  "fibonacci-time-zones": '<path d="M4 4v16M7 4v16M11 4v16M17 4v16M20 4v16" stroke-dasharray="2 1.5"/><path d="M4 19h16"/>',
  "fibonacci-time-zone": '<path d="M5 4v16M9 4v16M15 4v16M20 4v16"/><path d="M5 7h4M9 10h6M15 13h5" stroke-dasharray="1 2"/>',
  "fibonacci-circles": '<circle cx="8" cy="12" r="3"/><circle cx="8" cy="12" r="6"/><circle cx="8" cy="12" r="9"/><path d="M8 3v18" stroke-dasharray="1 2"/>',
  "fibonacci-arcs": '<path d="M4 19a8 8 0 0 1 16 0M4 19a12 12 0 0 1 16-9M4 19a16 16 0 0 1 12-15"/><circle cx="4" cy="19" r="1.4"/>',
  "fibonacci-fan": '<path d="M4 19 20 5M4 19 20 10M4 19 20 14M4 19h16"/><circle cx="4" cy="19" r="1.5"/>',
  "fibonacci-wedge": '<path d="M4 18 12 6l8 12zM4 18l11-6M7 14l9 1"/><circle cx="12" cy="6" r="1"/>',
  "gann-fan": '<path d="M4 20 20 4M4 20 20 8M4 20 20 14M4 20h16"/><path d="M8 16 12 8M12 16l4-4" stroke-dasharray="1 2"/>',
  "gann-box": '<rect x="4" y="4" width="16" height="16"/><path d="M4 20 20 4M4 12h16M12 4v16M4 20 20 20M4 4l16 16"/>',
  abcd: '<path d="M4 7 10 17 15 9 20 18"/><circle cx="4" cy="7" r="1.4"/><circle cx="10" cy="17" r="1.4"/><circle cx="15" cy="9" r="1.4"/><circle cx="20" cy="18" r="1.4"/>',
  xabcd: '<path d="M3 7 8 15 12 5 16 17 21 9"/><circle cx="3" cy="7" r="1.2"/><circle cx="8" cy="15" r="1.2"/><circle cx="12" cy="5" r="1.2"/><circle cx="16" cy="17" r="1.2"/><circle cx="21" cy="9" r="1.2"/>',
  "head-and-shoulders": '<path d="M3 17 6 11 9 14 12 5 15 14 18 11 21 17"/><path d="M3 18h18" stroke-dasharray="2 2"/>',
  "triangle-pattern": '<path d="M4 5 20 18M4 19 20 7M4 5v14"/><circle cx="4" cy="5" r="1"/><circle cx="20" cy="18" r="1"/>',
  "elliott-wave-impulse": '<path d="M3 18 6 8l4 7 4-11 3 9 4-6"/><text x="3" y="22" font-size="4">1 2 3 4 5</text>',
  "elliott-wave-correction": '<path d="M4 6 9 15 14 9 20 18"/><text x="5" y="5" font-size="4">A</text><text x="10" y="20" font-size="4">B</text><text x="19" y="22" font-size="4">C</text>',
  "cyclic-lines": '<path d="M4 4v16M9 4v16M16 4v16M20 4v16"/><path d="M4 12h16" stroke-dasharray="1 2"/>',
  "date-price-range": '<path d="M5 5h14v14H5zM5 10h14M10 5v14M15 5v14"/><path d="M8 7h.01M8 16h.01"/>',
  ruler: '<path d="M4 18 18 4l3 3L7 21zM8 14l2 2M11 11l2 2M14 8l2 2"/>',
  "risk-reward": '<path d="M12 3v18M5 7h14M5 17h14M7 7v10M17 7v10"/><path d="m9 10 3-3 3 3M9 14l3 3 3-3"/>',
  "forecast-projection": '<path d="M4 18 10 11 14 14 20 5M14 5h6v6"/><path d="M14 18 20 12" stroke-dasharray="2 2"/>',
  "anchored-vwap": '<circle cx="5" cy="17" r="2"/><path d="M5 17 10 7l3 8 4-11 3 13M4 21h16"/><path d="M8 15h12" stroke-dasharray="1 2"/>',
  "anchored-text": '<path d="M4 5h14v10H9l-5 4zM8 9h6M8 12h4"/><circle cx="18" cy="17" r="2"/>',
  note: '<path d="M5 4h14v12l-4 4H5zM15 16v4M8 8h8M8 12h5"/>',
  callout: '<path d="M4 4h16v11H9l-5 5zM7 8h10M7 11h7"/><path d="M16 15v4" stroke-dasharray="1 2"/>',
  "price-label": '<path d="M4 6h12l4 6-4 6H4z"/><path d="M8 9h5M8 12h6M8 15h3"/><circle cx="16" cy="12" r="1"/>',
  "arrow-marker": '<path d="m4 12 12-7v4h4v6h-4v4z"/><circle cx="4" cy="12" r="1"/>',
  "flag-marker": '<path d="M5 21V4M6 5h12l-3 4 3 4H6"/><circle cx="5" cy="4" r="1"/>',
  "vertical-annotation-label": '<path d="M12 4v16M9 7l3-3 3 3M9 17l3 3 3-3"/><path d="M16 7h4M16 12h4M16 17h4"/>',
  "horizontal-annotation-label": '<path d="M4 12h16M7 9l-3 3 3 3M17 9l3 3-3 3"/><path d="M9 5v4M15 5v4M9 15v4M15 15v4"/>',
  "disjoint-channel": '<path d="M4 18 11 7M13 17 20 6M4 18h4M16 10h4"/><path d="M7 15 10 17M16 14 19 16" stroke-dasharray="1 2"/>',
  "double-curve": '<path d="M4 17c4-12 8 12 16-3M4 12c4-12 8 12 16-3"/><circle cx="4" cy="17" r="1"/><circle cx="20" cy="14" r="1"/>',
  "fibonacci-trend-time": '<path d="M4 18 20 5M6 4v16M11 4v16M19 4v16"/><path d="M6 18h5M11 13h8" stroke-dasharray="1 2"/>',
  "fibonacci-speed-resistance-fan": '<path d="M4 19 20 4M4 19 20 8M4 19 20 13M4 19h16"/><path d="M8 15 12 7M12 15l4-5M4 19h4" stroke-dasharray="1 2"/>',
  "fibonacci-speed-resistance-arcs": '<path d="M4 19a5 5 0 0 1 10 0M4 19a10 10 0 0 1 16-7M4 19a15 15 0 0 1 12-15"/><circle cx="4" cy="19" r="1.4"/>',
  "fibonacci-spiral": '<path d="M12 12c0-2 3-2 3 0s-3 4-6 2-2-7 2-9 10 1 10 7-5 11-12 10"/><circle cx="12" cy="12" r="1"/>',
  pitchfan: '<path d="M4 18 12 6l8 12M12 6v14M4 18h16M4 18 8 9M20 18 16 9"/><circle cx="12" cy="6" r="1.2"/>',
  "gann-square": '<rect x="4" y="4" width="16" height="16"/><path d="M4 20 20 4M12 4v16M4 12h16M4 4l16 16"/>',
  "gann-square-fixed": '<rect x="5" y="5" width="14" height="14"/><path d="M5 19 19 5M12 5v14M5 12h14M5 5l14 14"/><circle cx="12" cy="12" r="1.4"/>',
  cypher: '<path d="M3 6 8 16 12 5 16 16 21 8"/><path d="M8 16h8" stroke-dasharray="1 2"/><circle cx="12" cy="5" r="1.2"/>',
  "three-drives": '<path d="M3 17 7 8 11 16 15 6 20 18"/><circle cx="3" cy="17" r="1.2"/><circle cx="11" cy="16" r="1.2"/><circle cx="20" cy="18" r="1.2"/>',
  "time-cycles": '<circle cx="12" cy="12" r="8"/><path d="M12 4v16M4 12h16M6.5 6.5l11 11M17.5 6.5l-11 11" stroke-dasharray="2 2"/>',
  "sine-line": '<path d="M3 12c2-9 4-9 6 0s4 9 6 0 4-9 6 0"/><path d="M3 19h18" stroke-dasharray="1 2"/>',
  measure: '<path d="M4 19 19 4M7 19H4v-3M19 7V4h-3M8 15l2 2M11 12l2 2M14 9l2 2"/><path d="M5 5h5"/>',
  "bars-pattern": '<path d="M5 4v16M12 4v16M19 4v16M2 9h6M9 14h6M16 7h6"/><path d="M5 20h14" stroke-dasharray="1 2"/>',
  "ghost-feed": '<path d="M4 18 8 10 12 14 16 5 20 11" stroke-dasharray="3 2"/><circle cx="4" cy="18" r="1.2"/><circle cx="20" cy="11" r="1.2"/>',
  sector: '<path d="M12 12V4a8 8 0 0 1 8 8zM12 12 6 17M12 12H4a8 8 0 0 0 2 5"/><circle cx="12" cy="12" r="1.5"/>',
  "fixed-range-volume-profile": '<path d="M4 5v14M20 5v14M5 7h11v2H5zM5 11h14v2H5zM5 15h8v2H5z"/><path d="M17 12h3"/>',
  "anchored-volume-profile": '<circle cx="4" cy="18" r="1.5"/><path d="M5 7h8v2H5zM5 11h14v2H5zM5 15h10v2H5zM4 18V5"/>',
  "price-note": '<path d="M4 5h16v12H9l-5 3zM7 9h10M7 12h7"/><path d="M16 14h2"/>',
  pin: '<path d="M8 4h8l-1 5 3 3-5 1-1 7-1-7-5-1 3-3z"/><circle cx="12" cy="21" r="1"/>',
  table: '<rect x="4" y="5" width="16" height="14"/><path d="M4 10h16M4 15h16M10 5v14M15 5v14"/><circle cx="7" cy="7.5" r=".5"/>',
  comment: '<path d="M4 5h16v11H9l-5 4zM7 9h10M7 12h6"/><circle cx="17" cy="13" r=".7"/>',
  signpost: '<path d="M12 20V4M12 7h8l-2 3 2 3h-8M12 14H4l2 3-2 3h8"/><circle cx="12" cy="4" r="1"/>',
  image: '<rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="m5 17 4-4 3 3 3-4 4 5"/>',
  icon: '<path d="m12 3 2 6 6 1-5 4 1 7-4-4-4 4 1-7-5-4 6-1z"/><circle cx="12" cy="12" r="1.2"/>',
  sticker: '<path d="M6 4h8l4 4v12H6zM14 4v5h5M9 13h6M9 16h4"/><path d="m17 16 2 2"/>',
  "arrow-marks": '<path d="M4 18 10 12M7 12h3v3M10 9l6-6M13 3h3v3M14 20l6-6M17 14h3v3"/><circle cx="4" cy="18" r="1"/>',
});

export interface DrawingIconCatalogEntry {
  readonly id: string;
  readonly canonicalType: string;
  readonly label: string;
  readonly category: string;
  readonly minPoints: number;
  readonly maxPoints: number;
}

export type IconShapeTag = "path" | "circle" | "rect" | "ellipse" | "text";
export interface IconShape {
  readonly tag: IconShapeTag;
  readonly attributes: Readonly<Record<string, string>>;
  readonly text?: string;
}

const canonicalToolById = new Map<string, (typeof builtInDrawingTools)[number]>();
const iconIdByToolType = new Map<string, string>();
for (const tool of builtInDrawingTools) {
  const canonicalType = tool.canonicalType ?? tool.type;
  iconIdByToolType.set(tool.type, "drawing-" + canonicalType);
  if (tool.aliasOf === undefined) canonicalToolById.set(canonicalType, tool);
}

const missingDrawingIcons = [...canonicalToolById.keys()].filter((type) => drawingPaths[type] === undefined);
const staleDrawingIcons = Object.keys(drawingPaths).filter((type) => !canonicalToolById.has(type));
if (missingDrawingIcons.length > 0 || staleDrawingIcons.length > 0) {
  throw new Error("OpenKline drawing icon registry mismatch. Missing: " + missingDrawingIcons.join(", ") + "; stale: " + staleDrawingIcons.join(", "));
}

export const DRAWING_ICON_CATALOG: readonly DrawingIconCatalogEntry[] = Object.freeze(
  [...canonicalToolById.values()].map((tool) => Object.freeze({
    id: "drawing-" + (tool.canonicalType ?? tool.type),
    canonicalType: tool.canonicalType ?? tool.type,
    label: tool.name ?? tool.type,
    category: tool.category ?? "trend",
    minPoints: tool.minPoints,
    maxPoints: tool.maxPoints,
  })),
);

export const ICON_NAMES = Object.freeze(Object.keys(paths));
export const DRAWING_ICON_NAMES = Object.freeze(DRAWING_ICON_CATALOG.map((entry) => entry.id));
export const CATEGORY_ICON_IDS: Readonly<Record<string, string>> = Object.freeze({
  cursor: "cursor",
  trend: "drawing-trend-line",
  channel: "drawing-parallel-channel",
  pitchfork: "drawing-pitchfork",
  fibonacci: "drawing-fibonacci-retracement",
  gann: "drawing-gann-fan",
  pattern: "drawing-abcd",
  cyclic: "drawing-cyclic-lines",
  forecast: "drawing-forecast-projection",
  volume: "drawing-fixed-range-volume-profile",
  measurement: "drawing-measure",
  shape: "drawing-rectangle",
  annotation: "drawing-anchored-text",
});

export const iconRegistryCss = `
.ui-icon { display: inline-block; flex: 0 0 auto; vertical-align: middle; overflow: visible; }
.ui-icon--16 { width: 16px; height: 16px; }
.ui-icon--20 { width: 20px; height: 20px; }
.ui-icon--24 { width: 24px; height: 24px; }
.ui-icon--active, .ui-icon--selected { color: var(--ok-color-accent, #2c8a75); }
.ui-icon--disabled { opacity: .42; }
:dir(rtl) .ui-icon[data-rtl-flip="true"] { transform: scaleX(-1); }
@media (prefers-reduced-motion: reduce) { .ui-icon { transition: none !important; } }
`;

const escaped = (value: string): string => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll("\"", "&quot;").replaceAll("'", "&#39;");
const directionalIcons = new Set(["chevronLeft", "chevronRight", "undo", "redo", "external", "compare"]);
const missingDiagnostics = new Set<string>();
const iconShapeCache = new Map<string, readonly IconShape[]>();
const supportedShapeAttributes = new Set(["d", "cx", "cy", "r", "x", "y", "width", "height", "rx", "ry", "fill", "stroke", "stroke-width", "stroke-dasharray", "font-size"]);

function pathForIcon(name: string): string | undefined {
  if (paths[name] !== undefined) return paths[name];
  if (name.startsWith("drawing-")) return drawingPaths[name.slice("drawing-".length)];
  return undefined;
}

export function isDirectionalIcon(name: string): boolean {
  return directionalIcons.has(name);
}

/** Return validated, static SVG primitives for framework renderers such as React. */
export function getIconShapes(name: string): readonly IconShape[] {
  const cached = iconShapeCache.get(name);
  if (cached !== undefined) return cached;
  const markup = pathForIcon(name);
  if (markup === undefined) throw new Error("OpenKline icon registry: unknown icon identifier '" + name + "'.");
  const shapePattern = /<(path|circle|rect|ellipse)\s+([^>]*)\/>|<text\s+([^>]*)>([^<]*)<\/text>/g;
  const parsed: IconShape[] = [];
  let end = 0;
  for (const match of markup.matchAll(shapePattern)) {
    const index = match.index ?? 0;
    if (markup.slice(end, index).trim() !== "") throw new Error("OpenKline icon registry: invalid SVG primitive sequence for '" + name + "'.");
    const tag = (match[1] ?? "text") as IconShapeTag;
    const rawAttributes = match[2] ?? match[3] ?? "";
    const attributes: Record<string, string> = {};
    let cursor = 0;
    for (const attribute of rawAttributes.matchAll(/([a-z][a-z0-9-]*)="([^"]*)"/gi)) {
      const attributeIndex = attribute.index ?? 0;
      if (rawAttributes.slice(cursor, attributeIndex).trim() !== "") throw new Error("OpenKline icon registry: malformed SVG attributes for '" + name + "'.");
      const key = attribute[1]!;
      if (!supportedShapeAttributes.has(key)) throw new Error("OpenKline icon registry: unsupported SVG attribute '" + key + "'.");
      attributes[key] = attribute[2]!;
      cursor = attributeIndex + attribute[0].length;
    }
    if (rawAttributes.slice(cursor).trim() !== "") throw new Error("OpenKline icon registry: malformed SVG attributes for '" + name + "'.");
    parsed.push(Object.freeze({ tag, attributes: Object.freeze(attributes), ...(match[4] === undefined ? {} : { text: match[4] }) }));
    end = index + match[0].length;
  }
  if (end !== markup.length || parsed.length === 0) throw new Error("OpenKline icon registry: unsupported SVG content for '" + name + "'.");
  const result = Object.freeze(parsed);
  iconShapeCache.set(name, result);
  return result;
}

/** Construct an SVG icon with DOM APIs so hosts never need dynamic SVG injection. */
export function createIconElement(
  document: Document,
  name: string,
  className = "",
  label = "",
  options: { readonly size?: 16 | 20 | 24; readonly state?: "default" | "active" | "selected" | "disabled" } = {},
): SVGSVGElement {
  const size = options.size ?? 20;
  const state = options.state ?? "default";
  if (![16, 20, 24].includes(size)) throw new Error("OpenKline icon registry: unsupported icon size.");
  if (!["default", "active", "selected", "disabled"].includes(state)) throw new Error("OpenKline icon registry: unsupported icon state.");
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.classList.add("ui-icon", `ui-icon--${size}`, `ui-icon--${state}`);
  for (const token of className.trim().split(/\s+/u)) if (token !== "") svg.classList.add(token);
  svg.setAttribute("data-icon-name", name);
  svg.setAttribute("data-icon-state", state);
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.7");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  if (isDirectionalIcon(name)) svg.setAttribute("data-rtl-flip", "true");
  if (label === "") {
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
  } else {
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", label);
  }
  for (const shape of getIconShapes(name)) {
    const element = document.createElementNS("http://www.w3.org/2000/svg", shape.tag);
    for (const [attribute, value] of Object.entries(shape.attributes)) element.setAttribute(attribute, value);
    if (shape.text !== undefined) element.append(document.createTextNode(shape.text));
    svg.append(element);
  }
  return svg;
}

function warnMissingToolIcon(type: string): void {
  const env = (globalThis as typeof globalThis & { process?: { env?: { NODE_ENV?: string } } }).process?.env?.NODE_ENV;
  if (env === "production" || missingDiagnostics.has(type)) return;
  missingDiagnostics.add(type);
  console.warn("OpenKline icon registry: no dedicated icon for drawing tool '" + type + "'. Add it to the shared registry.");
}

export function icon(name: string, className = "", label = "", options: { readonly size?: 16 | 20 | 24; readonly state?: "default" | "active" | "selected" | "disabled" } = {}): string {
  const body = pathForIcon(name);
  if (body === undefined) throw new Error("OpenKline icon registry: unknown icon identifier '" + name + "'.");
  const state = options.state ?? "default";
  const size = options.size ?? 20;
  if (!["default", "active", "selected", "disabled"].includes(state)) throw new Error("OpenKline icon registry: unsupported icon state.");
  if (![16, 20, 24].includes(size)) throw new Error("OpenKline icon registry: unsupported icon size.");
  const accessible = label === "" ? 'aria-hidden="true" focusable="false"' : 'role="img" aria-label="' + escaped(label) + '"';
  const flip = directionalIcons.has(name) ? ' data-rtl-flip="true"' : "";
  return '<svg class="ui-icon ui-icon--' + size + ' ui-icon--' + state + ' ' + escaped(className).trim() + '" data-icon-name="' + escaped(name) + '" data-icon-state="' + state + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"' + flip + " " + accessible + ">" + body + "</svg>";
}

export function iconForTool(type: string, category = "trend"): string {
  const id = iconIdByToolType.get(type);
  if (id !== undefined) return id;
  warnMissingToolIcon(type);
  void category;
  return "missing";
}

export function iconForInstrument(category = "Stock"): string {
  if (category === "Index") return "instrumentIndex";
  if (category === "Crypto") return "instrumentCrypto";
  if (category === "Forex") return "instrumentForex";
  return "instrumentStock";
}
