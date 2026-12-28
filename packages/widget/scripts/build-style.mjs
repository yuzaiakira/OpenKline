import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const coreStyles = resolve(packageRoot, "../../dist/src/widget/styles.js");
const module = await import(pathToFileURL(coreStyles).href);
if (typeof module.WIDGET_CSS !== "string" || module.WIDGET_CSS.length === 0) {
  throw new Error("The built Widget stylesheet is unavailable");
}
const outputDirectory = resolve(packageRoot, "dist");
await mkdir(outputDirectory, { recursive: true });
await writeFile(resolve(outputDirectory, "style.css"), `${module.WIDGET_CSS.trim()}\n`, "utf8");
