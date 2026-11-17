# Security policy

Status: **Public-repository preparation.** This policy describes the current
engineering boundary; it is not a response-time guarantee or a substitute for
owner-controlled GitHub security settings.

## Scope

The KlineScript compiler accepts source text and produces a validated,
restricted synchronous interpreter program. It does not evaluate JavaScript
source and exposes no filesystem, network, DOM, browser-global, Node-global,
prototype, or host-callback capability to scripts. Resource limits cover source
size, tokens, AST complexity, declarations, lookback, input bars, counted
operations, per-bar work, and output points.

KlineScript is not an OS-level sandbox. A synchronous JavaScript runtime cannot
hard-preempt arbitrary JavaScript or impose a heap cap. Applications executing
hostile or untrusted user scripts must add a separately controlled process or
Worker termination boundary and must treat the trusted TypeScript plugin SDK as
a different, in-process trust class.

## Reporting

Please do not publish an exploitable security issue with reproduction details
before the maintainer has had an opportunity to investigate. Use the
repository's GitHub security reporting channel when it is enabled, or contact
the project owner through the repository before opening a public issue. Include
the affected commit, a minimal reproduction, impact, and any required runtime
conditions. Do not include credentials or private market data.

There is currently no promise of a stable release or a guaranteed response
time. Once the repository is public, the owner should enable GitHub private
vulnerability reporting/security advisories, secret scanning with push
protection, Dependabot, and CodeQL. Until those channels are enabled, contact
the project owner through the repository without publishing exploit details.
Never paste credentials, tokens, private market data, customer information, or
confidential URLs into an issue or this repository. The current support
baseline and known compatibility blockers are recorded in
[`SUPPORT.md`](SUPPORT.md) and the Phase 16.5.21 readiness report.

## Public CI and release security

Actions should use least-privilege `permissions`, pinned action SHAs, no secrets
in untrusted pull-request jobs, no `pull_request_target` checkout of untrusted
code, bounded timeouts, and reviewed artifact retention. npm publication must
use owner-approved trusted publishing/provenance and a protected release
environment. These administrative settings are not enabled by this checkout.
