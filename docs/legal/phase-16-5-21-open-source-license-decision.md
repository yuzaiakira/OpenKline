# Phase 16.5.21 — Open-source license decision

Status: **RECOMMENDATION ONLY — NOT ADOPTED.** This record recommends
Apache-2.0 for the project-authored OpenKline work, subject to explicit owner
approval, qualified legal review, chain-of-title confirmation, and a final
copyright-holder statement. It does not create a license grant, add a root
`LICENSE`, add a `NOTICE`, change either npm manifest, or authorize publication.

## Owner policy change

The one-repository open-source policy supplied for Phase 16.5.21 supersedes the
previous custom Source-Available direction. The former restrictions are now
**SUPERSEDED, INACTIVE, AND NOT ADOPTED**. The historical proposal remains in
[`openkline-source-available-license-proposal.md`](./openkline-source-available-license-proposal.md)
for traceability only; it has no legal effect and must not be presented as the
current policy. Its companion Phase 16.5.20 dossiers and notice manifest are
historical review records, not effective terms.

## Recommendation: Apache-2.0

Apache-2.0 is the preferred candidate for project-authored code and
documentation because it is an OSI-approved, SPDX-identifiable permissive
license with an express patent license, a clear NOTICE mechanism, and familiar
commercial and community contribution terms. It does not grant trademark
rights, and it requires preservation of copyright, license, and NOTICE notices.
Third-party code remains under its own license; Apache-2.0 must never be used
to relicense dependencies, generated vendor code, or assets whose ownership is
not established.

MIT remains a viable alternative when the owner wants the shortest permissive
text and does not need Apache-2.0's express patent language. MIT still requires
copyright and permission notices, does not grant trademark rights, and leaves
patent-risk wording less explicit. Neither choice resolves ownership,
contributor assignment, third-party notices, data rights, or trademark review.

| Decision point | Apache-2.0 | MIT | Phase 16.5.21 conclusion |
| --- | --- | --- | --- |
| OSI/SPDX identity | Yes / `Apache-2.0` | Yes / `MIT` | Both acceptable; Apache preferred |
| Patent language | Express contributor patent license and termination | No express patent grant | Apache reduces ambiguity |
| Notice burden | Preserve license, copyright, and applicable NOTICE text | Preserve copyright and permission text | Both need a reviewed attribution process |
| Trademark | No grant | No grant | Owner/legal decision remains required |
| Commercial use | Permitted by the license | Permitted by the license | Must not be narrowed by project policy |
| Third-party compatibility | Must preserve compatible notices and license terms | Same | Audit all 70 inventory rows and assets |

## Adoption gate (not performed)

The owner and counsel must record, in an owner-controlled decision, all of the
following before adoption:

1. The authorized copyright holder and chain of title for source, tests,
   documentation, examples, generated evidence, and contributions.
2. Whether Apache-2.0 or MIT is selected and the exact copyright line/year.
3. The scope of project-authored material versus excluded third-party code,
   market data, brands, fonts, screenshots, and generated artifacts.
4. The reviewed attribution/NOTICE plan for every dependency that will be
   redistributed, including any future Studio or Next.js distribution.
5. Patent, trademark, export, privacy, data-provider, and jurisdictional
   positions, plus a contributor agreement or DCO policy if counsel requires
   one.

Only after those decisions may the owner add a standard root `LICENSE`, any
verified `NOTICE`, SPDX/copyright metadata to `package.json` and
`packages/react/package.json`, and regenerate package evidence at the exact
release commit. The existing `LICENSE-APACHE-2.0.PROPOSED` is retained as
historical draft material and is not an active license file.

## Scope recommendation

The canonical repository may publish the complete source tree after the audit
and approvals, but the first npm scope remains `openkline` and
`@openkline/react`. Studio/Next, Widget, and Research Execution source may be
publicly visible as experimental or internal surfaces without creating alpha
npm packages. Public source visibility does not imply API stability, support,
financial advice, broker integration, or permission to redistribute third-party
materials.
