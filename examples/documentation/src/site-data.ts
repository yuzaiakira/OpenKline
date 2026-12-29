import pagesJson from "../site-pages.json";
import examplesJson from "../examples.json";

export interface DocumentationPage {
  readonly id: string;
  readonly path: string;
  readonly group: string;
  readonly title: string;
  readonly summary: string;
  readonly source?: string;
  readonly kind?: "api" | "examples" | "playground" | "troubleshooting";
}

export interface DocumentationExample {
  readonly id: string;
  readonly slug: string;
  readonly title: string;
  readonly description: string;
  readonly group: string;
  readonly style: string;
  readonly indicators?: readonly string[];
  readonly volume?: boolean;
  readonly secondSeries?: boolean;
  readonly framework?: string;
}

export const pages = pagesJson as DocumentationPage[];
export const examples = examplesJson as DocumentationExample[];
export const navigationGroups = [...new Set(pages.map((page) => page.group))];
export const docsBase = import.meta.env.BASE_URL.endsWith("/") ? import.meta.env.BASE_URL : `${import.meta.env.BASE_URL}/`;

export function routeHref(path: string): string {
  const clean = path.replace(/^\/+|\/+$/g, "");
  return clean.length === 0 ? docsBase : `${docsBase}${clean}/`;
}

export function currentRoute(): string {
  const path = decodeURIComponent(window.location.pathname);
  const withoutBase = path.startsWith(docsBase) ? path.slice(docsBase.length) : path.replace(/^\/+/, "");
  return withoutBase.replace(/\/+$/, "");
}

export function exampleForRoute(path: string): DocumentationExample | undefined {
  const prefix = "examples/";
  if (!path.startsWith(prefix)) return undefined;
  return examples.find((example) => path === `${prefix}${example.slug}`);
}

export function resolveMarkdownTarget(target: string, sourcePath?: string): string | null {
  if (target.startsWith("#")) return target;
  if (/^https?:\/\//i.test(target) || target.startsWith("mailto:")) return target;
  if (sourcePath === undefined) return null;
  const [filePart, hash = ""] = target.split("#", 2);
  if (filePart.length === 0) return `#${hash}`;
  const rootRelative = filePart.startsWith("/") ? filePart.slice(1) : new URL(filePart, `https://docs.invalid/${sourcePath}`).pathname.slice(1);
  const normalized = rootRelative.replace(/\/+/g, "/").replace(/^\/+/, "");
  if (!normalized.startsWith("docs/architecture/") && !normalized.startsWith("docs/guides/") && !normalized.startsWith("docs/api/") && !normalized.startsWith("docs/klinescript/")) return null;
  if (!normalized.endsWith(".md")) return null;
  return `${routeHref(`reference/${normalized.replace(/\.md$/, "")}`)}${hash.length > 0 ? `#${hash}` : ""}`;
}
