# Public monorepo surface

Phase 16.5.21 proposes one canonical public GitHub repository for OpenKline.
This is an architecture and disclosure classification, not a package-release
promise. A surface can be visible in the repository while remaining
experimental, internal, or excluded from npm archives.

| Surface | Location | Public classification | Initial npm/API status |
| --- | --- | --- | --- |
| Core chart and analysis engine | `src/`, including `core`, `renderer`, `indicators`, `drawings`, `datafeed`, `replay`, `workspace`, `klinescript`, and related engines | Supported library source | `openkline`; public contract is the protected Core root exports |
| React adapter | `packages/react/` | Supported integration | `@openkline/react`; protected exports, with Core/React/type peers |
| Studio application and helpers | `src/studio/`, `src/studio-entry.ts`, `examples/nextjs-app-router/`, Studio guides/tests | Public experimental/internal application surface | No alpha Studio package; 101 private helpers remain excluded from Core |
| Widget | `src/widget/`, `packages/widget/`, `examples/vanilla/widget-*`, integration examples, and Widget browser tests | Public experimental/embedded UI surface | Unpublished `@openkline/widget` candidate forwards the existing implementation through `openkline/experimental/widget`; no stability is implied |
| Research and execution | `src/research-execution/`, `src/optimization/`, `src/paper-trading/`, `src/portfolio-backtesting/`, related tests/docs | Public experimental/research surface | No separate alpha package; paper trading is simulated and no broker is supplied |
| Examples | `examples/vanilla/`, `examples/shared/`, Next example | Public examples; external data providers remain the provider's responsibility | Not included in Core/React tarballs |
| Documentation application | `examples/documentation/` and documentation build/verification scripts | Local static documentation and interactive reference app | Private app dependencies; not part of Core, React, or Widget package archives |
| Tests and verification | `tests/`, `scripts/`, `docker/`, `.github/` | Public engineering and CI support | Not runtime API; workflows must be hardened for untrusted PRs |
| Documentation and evidence | `docs/`, root community files | Public documentation/history, with historical evidence clearly labeled | Review local paths, identities, screenshots, and third-party attributions |

## Boundaries

- `src/index.ts` is the Core entry point. `packages/react` imports the Core
  package and React/type packages as peers. The experimental Widget candidate
  imports one Core subpath as a peer; it does not bundle Core. The root
  package's `files` list is the packaging boundary and is verified by
  `package:audit`, `package:consumer`, and `distribution:check`.
- Studio is a Next.js consumer/application, not a Core runtime dependency. The
  private Studio entry and helper modules must not leak into the Core archive.
- The Widget package candidate has one scoped CSS subpath and a declared CSS
  side effect. Its facade filters testing helpers from the candidate entry.
  Widget and research modules remain experimental; compatibility limits must
  be stated in API documentation. The Widget bridge does not add declarations
  to the protected `src/index.ts` root surface.
- The documentation app is a separate Vite/React static build. It reads the
  repository's first-party guides, generates an API index from Core
  declarations, and bundles its own React/Vite runtime. It is not imported by
  Core, the React adapter, Widget, or the Next.js application. Static routes
  and asset bases are checked for root and nested hosting paths.
- KlineScript is a restricted synchronous interpreter, not an OS-level
  sandbox. Trusted plugins are in-process code. Hosts handling untrusted users
  need a separately controlled process or Worker boundary.
- No repository surface supplies market data, exchange credentials, broker
  access, real-money execution, or financial advice.

## Required public documentation

README and guides must link to the package boundary, Studio setup, testing
matrix, API stability policy, experimental API policy, security reporting, and
support expectations. New public modules require API inventory review,
documentation, tests, provenance review, and an owner decision before being
described as supported.
