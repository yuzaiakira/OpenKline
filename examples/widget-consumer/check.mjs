import assert from "node:assert/strict";
import { createOpenKlineWidget, WIDGET_CSS } from "../../dist/src/widget/index.js";

assert.equal(typeof createOpenKlineWidget, "function", "the local ESM Widget entry imports without a browser global");
assert.equal(typeof WIDGET_CSS, "string", "the internal Widget CSS contract is available to an embedding host");
assert.ok(WIDGET_CSS.includes("data-openkline-widget"), "the CSS is scoped to the Widget root");
process.stdout.write("Local ESM Widget consumer import passed; no React or Studio import is required.\n");
