import { DRAWING_ICON_CATALOG, ICON_NAMES, icon, iconRegistryCss } from "../../dist/src/design-system/icon-registry.js";
import { designSystemTokenCss, installDesignTheme } from "../../dist/src/design-system/tokens.js";

const tokenStyle = document.createElement("style");
tokenStyle.textContent = designSystemTokenCss + iconRegistryCss;
document.head.append(tokenStyle);

const catalog = document.querySelector("#icon-catalog");
const search = document.querySelector("#icon-search");
const category = document.querySelector("#icon-category");
const count = document.querySelector("#icon-count");
const themeToggle = document.querySelector("#theme-toggle");
let dark = true;

const general = ICON_NAMES.filter((name) => name !== "missing").map((name) => ({
  id: "ui:" + name,
  name,
  category: name.startsWith("chart") ? "Chart styles" : "General UI",
  iconId: name,
}));
const drawings = DRAWING_ICON_CATALOG.map((entry) => ({
  id: entry.canonicalType,
  name: entry.label,
  category: entry.category,
  iconId: entry.id,
}));
const allIcons = [...general, ...drawings];

for (const value of [...new Set(allIcons.map((entry) => entry.category))].sort()) {
  const option = document.createElement("option");
  option.value = value;
  option.textContent = value;
  category.append(option);
}

function escapeHtml(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

function card(entry) {
  const previews = [
    [16, "default", "16 default"],
    [20, "active", "20 active"],
    [24, "selected", "24 selected"],
    [20, "disabled", "20 disabled"],
  ];
  const previewMarkup = ["light", "dark"].map((theme) => previews.map(([size, state, label]) =>
    '<span class="preview-cell preview-' + theme + '" data-state="' + state + '" aria-hidden="true">'
    + icon(entry.iconId, "", "", { size, state }) + '<small>' + label + '</small></span>',
  ).join("")).join("");
  return '<article class="icon-card" data-name="' + escapeHtml(entry.name.toLowerCase()) + '" data-id="' + escapeHtml(entry.id.toLowerCase()) + '" data-category="' + escapeHtml(entry.category) + '">'
    + '<header class="icon-card-header"><strong>' + escapeHtml(entry.name) + '</strong><span class="icon-category">' + escapeHtml(entry.category) + '</span></header>'
    + '<code class="icon-id">' + escapeHtml(entry.id) + '</code><div class="preview-grid">' + previewMarkup + '</div></article>';
}

function render() {
  const query = search.value.trim().toLowerCase();
  const selectedCategory = category.value;
  const filtered = allIcons.filter((entry) => (selectedCategory === "all" || entry.category === selectedCategory)
    && (query === "" || (entry.name + " " + entry.id + " " + entry.category).toLowerCase().includes(query)));
  const groups = new Map();
  for (const entry of filtered) {
    if (!groups.has(entry.category)) groups.set(entry.category, []);
    groups.get(entry.category).push(entry);
  }
  catalog.innerHTML = [...groups].sort(([left], [right]) => left.localeCompare(right)).map(([label, entries]) =>
    '<section class="catalog-section"><header class="catalog-section-heading"><h2>' + escapeHtml(label) + '</h2><small>' + entries.length + ' icons</small></header><div class="catalog-grid">'
    + entries.map(card).join("") + '</div></section>',
  ).join("") || '<p role="status">No icons match this search.</p>';
  count.textContent = filtered.length + ' of ' + allIcons.length + ' icons';
}

search.addEventListener("input", render);
category.addEventListener("change", render);
themeToggle.addEventListener("click", () => {
  dark = !dark;
  installDesignTheme(document.documentElement, dark ? "dark" : "light");
  themeToggle.textContent = dark ? "Dark theme" : "Light theme";
  themeToggle.setAttribute("aria-pressed", String(dark));
});
render();
