# Contributing to OpenKline

OpenKline is developed locally and prepared for contribution through one
canonical public repository. Please preserve the framework-independent core and
keep public API changes documented. Visibility and publication remain owner
decisions; a pull request is not permission to publish packages or releases.

## Local workflow

1. Install the pinned dependency tree with `npm ci`.
2. Check out `staging` and do all ongoing implementation and integration work
   there. Commit and push completed changes to `origin/staging`.
3. Keep `main` as the stable, approved baseline. Do not merge `staging` into
   `main` unless the project owner explicitly authorizes that merge.
4. Do not create additional branches unless the project owner requests one.
5. Configure the required Git identity and follow the branch, history, and
   recovery guidance in [Git and branch workflow](docs/development/git-main-consolidation.md).
6. Run `npm run typecheck` and focused tests, then run `npm test`,
   `npm run test:browser`, and relevant package or example checks before
   proposing a change.
7. Update relevant API, architecture, and verification documentation. Use a
   Conventional Commit subject. Keep CI changes least-privilege and review
   them as untrusted-public-repository code.

Do not commit credentials, generated dependency directories, machine-specific
configuration, private market data, confidential URLs, copied proprietary code,
or unlicensed assets. Do not force-push or rewrite shared history. Git author
metadata is not a statement of copyright ownership or authority to license.

## Commercial independence and third-party material

Implement OpenKline functionality independently. External projects may inform
high-level architecture research, general concepts, feature discovery, and
industry practices. Do not copy or translate source code, shaders, source-level
algorithms, tests, documentation, icons, graphics, or distinctive interface
designs. Do not add a third-party package or internal module as a dependency
without owner approval.

Before adding or adapting any third-party code, font, icon, image, dataset,
documentation, or generated asset, record its origin, version, license, required
notices, modifications, and redistribution status in the private provenance
review. Preserve notices required for material that remains in the project.
Stop and request owner/legal review when commercial rights or obligations are
unclear. A dependency scanner or successful package build is not commercial
clearance. Keep OpenKline branding, public APIs, components, renderer behavior,
examples, and user experience independently designed.

## Scope and tests

The KlineScript interpreter is intentionally a restricted DSL. New language
features must include grammar, checker, runtime-limit, negative, and numerical
tests. Changes to trusted TypeScript plugins must not be described as adding
KlineScript sandboxing. Browser compatibility claims require the corresponding
Playwright project to run with its official managed browser.

Use `npm run release:check` for the complete local gate. Before a public API
change, run `npm run api:inventory` and `npm run api:diagnostics`, document the
contract, and obtain owner approval for additive or breaking changes. If an environment
cannot launch a browser project, record that as blocked rather than replacing
it with an unapproved system browser.

## Pull requests and CI

Keep pull requests focused and include tests, evidence, and documentation. CI
must treat pull-request code as untrusted: do not expose repository secrets,
use `pull_request_target` to run checkout code, or broaden workflow permissions
without owner review. The current WebKit workflow is a compatibility lane, not
proof that all browser/device or accessibility gates are complete.
