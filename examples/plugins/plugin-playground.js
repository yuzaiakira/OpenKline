import { createChart } from "../../dist/src/index.js";
import { createDesignButton, designSystemComponentCss } from "../../dist/src/design-system/components.js";
import { chartThemeForMode, designSystemTokenCss } from "../../dist/src/design-system/tokens.js";
import {
  createCloseOffsetIndicatorPlugin,
  createDependentCommandPlugin,
  createFailingExamplePlugin,
  createGuideOverlayPlugin,
  createMarkerDrawingPlugin,
  createPaletteDependencyPlugin,
  createPersistentCommandPlugin,
} from "./reference-plugins.js";

const sharedStyle = document.createElement("style");
sharedStyle.textContent = `${designSystemTokenCss}\n${designSystemComponentCss}`;
document.head.append(sharedStyle);

function makeCandles(offset) {
  const start = Date.UTC(2026, 0, 1);
  return Array.from({ length: 72 }, (_value, index) => {
    const close = offset + 3.2 * Math.sin(index / 5) + 1.5 * Math.cos(index / 13) + index * 0.025;
    const open = close - 0.35 * Math.cos(index / 3);
    return { time: start + index * 60_000, open, high: Math.max(open, close) + 0.8, low: Math.min(open, close) - 0.8, close, volume: 600 + index * 3 };
  });
}

const charts = [
  createChart(document.querySelector("#chart-a"), { autoSize: true, theme: chartThemeForMode("dark"), direction: "ltr" }),
  createChart(document.querySelector("#chart-b"), { autoSize: true, theme: chartThemeForMode("dark"), direction: "ltr" }),
];
charts.forEach((chart, index) => {
  chart.addCandlestickSeries({ id: `plugin-example-series-${index}`, title: index === 0 ? "DEMO A" : "DEMO B" })
    .setData(makeCandles(index === 0 ? 100 : 65));
});

const entries = [
  { id: "example.close-offset", name: "Custom indicator", description: "Registers a validated offset line, then adds a visible instance on install.", create: createCloseOffsetIndicatorPlugin },
  { id: "example.marker-drawing", name: "Custom drawing tool", description: "Registers a one-anchor price marker. Use the installed tool from the chart toolbar.", create: createMarkerDrawingPlugin, drawingType: "example-price-marker" },
  { id: "example.guide-overlay", name: "Custom overlay", description: "Returns pane-clipped line commands through the controlled overlay renderer.", create: createGuideOverlayPlugin },
  { id: "example.preferences", name: "Command and persistent settings", description: "Registers Ctrl+Shift+E and stores JSON settings in plugin-owned workspace state.", create: createPersistentCommandPlugin },
  { id: "example.palette-base", name: "Dependency provider", description: "A small plugin installed before a dependent command plugin.", create: createPaletteDependencyPlugin },
  { id: "example.palette-command", name: "Dependent command", description: "Requires example.palette-base at a compatible version.", create: createDependentCommandPlugin },
  { id: "example.activation-failure", name: "Activation rollback demonstration", description: "Intentionally fails after registration so cleanup and error handling are visible.", create: createFailingExamplePlugin, failure: true },
];

const list = document.querySelector("#plugin-list");
const status = document.querySelector("#plugin-status");
const commandList = document.querySelector("#command-list");
const labels = ["Chart A", "Chart B"];

function setStatus(message, failed = false) {
  status.textContent = message;
  status.dataset.kind = failed ? "error" : "info";
}

function actionButton(label, action, variant = "secondary") {
  const button = createDesignButton(document, { label, text: label, variant });
  button.addEventListener("click", action);
  return button;
}

function refresh() {
  for (const card of list.querySelectorAll("[data-plugin-id]")) {
    const entry = entries.find((item) => item.id === card.dataset.pluginId);
    if (entry === undefined) continue;
    charts.forEach((chart, index) => {
      const installed = chart.getPlugins().some((plugin) => plugin.id === entry.id);
      const state = card.querySelector(`[data-state="${index}"]`);
      if (state !== null) state.textContent = installed ? "Installed" : "Not installed";
      for (const button of card.querySelectorAll(`[data-chart="${index}"]`)) {
        if (button.dataset.action === "install") button.disabled = installed;
        if (button.dataset.action === "remove") button.disabled = !installed;
        if (button.dataset.action === "use-drawing") button.disabled = !installed;
      }
    });
  }
  const commands = charts.flatMap((chart, index) => chart.getCommands().map((command) => ({ ...command, chart: labels[index] })));
  commandList.replaceChildren(...(commands.length === 0
    ? [Object.assign(document.createElement("li"), { textContent: "No plugin commands installed." })]
    : commands.map((command) => {
        const item = document.createElement("li");
        item.textContent = `${command.chart} · ${command.title} · ${command.id}${command.shortcut === undefined ? "" : ` · ${command.shortcut}`}`;
        return item;
      })));
  charts.forEach((chart, index) => {
    document.querySelector(`#chart-${index === 0 ? "a" : "b"}-summary`).textContent = `${chart.getPlugins().length} installed · ${chart.getCommands().length} commands`;
  });
}

function install(entry, chartIndex) {
  try {
    charts[chartIndex].installPlugin(entry.create());
    if (entry.id === "example.close-offset") charts[chartIndex].addIndicator("EXAMPLE_CLOSE_OFFSET", { id: "example-close-offset", pane: "main", parameters: { offset: 1 } });
    setStatus(`${entry.name} installed on ${labels[chartIndex]}.`);
    refresh();
  } catch (error) {
    setStatus(`${entry.name} could not be installed: ${error instanceof Error ? error.message : String(error)}`, true);
    refresh();
  }
}

function remove(entry, chartIndex) {
  try {
    charts[chartIndex].uninstallPlugin(entry.id);
    setStatus(`${entry.name} removed from ${labels[chartIndex]}.`);
    refresh();
  } catch (error) {
    setStatus(`${entry.name} could not be removed: ${error instanceof Error ? error.message : String(error)}`, true);
  }
}

for (const entry of entries) {
  const card = document.createElement("article");
  card.className = "plugin-card";
  card.dataset.pluginId = entry.id;
  const heading = document.createElement("div");
  heading.className = "plugin-copy";
  const title = document.createElement("h3");
  title.textContent = entry.name;
  const id = document.createElement("code");
  id.textContent = entry.id;
  const description = document.createElement("p");
  description.textContent = entry.description;
  const meta = document.createElement("div");
  meta.className = "plugin-meta";
  meta.append(title, id, description);
  heading.append(meta);
  const actions = document.createElement("div");
  actions.className = "plugin-actions";
  charts.forEach((_chart, chartIndex) => {
    const statusLine = document.createElement("span");
    statusLine.className = "plugin-state";
    statusLine.dataset.state = String(chartIndex);
    statusLine.textContent = "Not installed";
    actions.append(statusLine);
    const installButton = actionButton(`Install on ${labels[chartIndex]}`, () => install(entry, chartIndex), "primary");
    installButton.dataset.action = "install";
    installButton.dataset.chart = String(chartIndex);
    actions.append(installButton);
    if (entry.drawingType !== undefined) {
      const drawingButton = actionButton(`Use on ${labels[chartIndex]}`, () => {
        try { charts[chartIndex].startDrawing(entry.drawingType); setStatus(`Click a candle in ${labels[chartIndex]} to place the marker.`); }
        catch (error) { setStatus(error instanceof Error ? error.message : String(error), true); }
      });
      drawingButton.dataset.action = "use-drawing";
      drawingButton.dataset.chart = String(chartIndex);
      actions.append(drawingButton);
    }
    const removeButton = actionButton(`Remove from ${labels[chartIndex]}`, () => remove(entry, chartIndex), "danger");
    removeButton.dataset.action = "remove";
    removeButton.dataset.chart = String(chartIndex);
    actions.append(removeButton);
  });
  card.append(heading, actions);
  list.append(card);
}

document.querySelector("#run-command").addEventListener("click", () => {
  try { setStatus(`Command result: ${JSON.stringify(charts[0].executeCommand("example.preferences.cycle"))}`); refresh(); }
  catch (error) { setStatus(error instanceof Error ? error.message : String(error), true); }
});
document.querySelector("#copy-state").addEventListener("click", () => {
  try {
    const saved = charts[0].serializeWorkspace();
    const state = saved.plugins.find((plugin) => plugin.id === "example.preferences");
    if (state === undefined || !charts[1].getPlugins().some((plugin) => plugin.id === state.id)) throw new Error("Install the settings plugin on both charts first.");
    charts[1].restorePluginState(state.id, state.state);
    setStatus("Restored Chart A plugin state on Chart B from the saved workspace document.");
  } catch (error) {
    setStatus(error instanceof Error ? error.message : String(error), true);
  }
});
document.querySelector("#theme-choice").addEventListener("change", (event) => {
  const theme = event.currentTarget.value;
  document.documentElement.dataset.theme = theme;
  charts.forEach((chart) => chart.setOptions({ theme: chartThemeForMode(theme) }));
});

refresh();
globalThis.__openklinePluginPlayground = { charts, entries };
window.addEventListener("pagehide", () => charts.forEach((chart) => chart.destroy()), { once: true });
