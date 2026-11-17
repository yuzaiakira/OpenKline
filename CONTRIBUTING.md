# Contributing to OpenKline

OpenKline is developed locally and prepared for contribution through one
canonical public repository. Please preserve the framework-independent core and
keep public API changes documented. Visibility and publication remain owner
decisions; a pull request is not permission to publish packages or releases.

## Local workflow

1. Install the pinned dependency tree with `npm ci`.
2. Work from canonical `main` and configure the required Git identity described
   in [Git identity and canonical-main workflow](docs/development/git-main-consolidation.md).
3. Run `npm run typecheck` and the focused tests for your change.
4. Run `npm test`, `npm run test:browser`, and the relevant package or example
   checks before opening a change.
5. Update the relevant API, architecture, and verification documentation.
6. Use a Conventional Commit subject. Keep CI changes least-privilege and
   review them as untrusted-public-repository code.

Do not commit credentials, generated dependency directories, machine-specific
configuration, private market data, confidential URLs, copied proprietary code,
or unlicensed assets. Do not force-push or rewrite shared history. Git author
metadata is not a statement of copyright ownership or authority to license.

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
