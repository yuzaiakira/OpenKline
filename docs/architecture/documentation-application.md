# Documentation application

Status: local static documentation application implemented and verified for
root and nested hosting paths. It is an application example, not a package
export or a release commitment.

## Runtime and build boundary

`examples/documentation/` is a private Vite and React application. It imports
the existing local Core package for chart previews; it does not add a runtime
dependency to Core and does not import Studio or Terminal application code.
Its dependency lockfile is scoped to the documentation directory.

`npm run docs:dev` serves the local application at
`http://127.0.0.1:4210/`. `npm run docs:build` creates a static Vite build.
`npm run docs:verify` runs the documentation TypeScript check, build, static
route generation, and link/reference validation. The build supports the
`OPENKLINE_DOCS_BASE` variable for a hosting prefix; the browser base-path check
covers `/`, `/openkline/`, and `/products/charts/openkline/`.

## Content pipeline

The build preparation script assembles the current first-party documentation
and route data. The API index is generated with the repository TypeScript
compiler from `src/index.ts`; `npm run docs:api:check` detects stale generated
reference data. Search data is local and generated at build time. The app does
not load remote fonts, analytics, tracking scripts, or runtime CDNs.

The navigation, heading table of contents, breadcrumbs, previous/next links,
search, light/dark theme, and Persian RTL copy are application-shell features.
Financial time direction remains a chart option. Code blocks keep LTR
direction when the surrounding documentation is RTL.

## Interactive surfaces

The home route mounts a real OpenKline chart with deterministic data. The
Playground creates and owns its chart instance, indicators, drawing state,
simulation timer, and listeners. Dataset and configuration changes update the
existing chart when the supported Core contract allows it. Leaving the
Playground disposes its chart and timer. Imported configuration is validated
against the app-local schema before it is applied; it does not import Core
workspace documents, plugin code, credentials, or executable strings.

The example gallery uses shared preview and code-template infrastructure.
Only a selected example preview initializes. The API reference is generated
from actual root exports and declaration signatures; private renderer and
internal module paths are excluded.

## Hosting and compatibility boundaries

Static nested routes are emitted for static hosts that do not provide
application-level rewrites. The build's `base` setting scopes scripts, styles,
icons, and content JSON beneath a deployment prefix. SSR is not required for
the documentation application; the separate packaged Next.js consumer
verifies SSR and hydration for the React integration. Browser Worker runtime
verification is performed against installed tarballs, not inferred from the
documentation app build.

Automated browser/accessibility checks cover available Chromium layouts and
representative English LTR, Persian RTL, light, dark, mobile, search, API,
example, and Playground states. Physical devices and screen readers are not
represented by browser emulation or automated axe results.

## Review commands

```sh
npm run docs:dev
npm run docs:verify
npm run docs:basepaths
npm run docs:examples:check
```

The app and generated content remain outside Core, React, and Widget tarball
allowlists. Package archives remain unpublished candidates and retain their
separate owner-controlled licensing and release gates.
