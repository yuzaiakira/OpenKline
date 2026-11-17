# Git identity and canonical-main workflow

OpenKline uses `main` as its only ongoing development branch. New commits must
be authored and committed as:

```text
Akira Yuzai <yuzai.akira@gmail.com>
```

Configure a checkout before creating commits, and require Git to refuse an
implicit machine identity:

```bash
git config --local user.name "Akira Yuzai"
git config --local user.email "yuzai.akira@gmail.com"
git config --local user.useConfigOnly true
git var GIT_AUTHOR_IDENT
git var GIT_COMMITTER_IDENT
```

The repository `.mailmap` maps the verified `Akira` name alias that already
uses the canonical owner email. It changes identity presentation in Git's
reports only; it does not rewrite history or alter commit IDs. The independent
contributor `Estanislao Falcón <estanislao_falcon8@techxtrend.org>` and GitHub's
merge identity remain attributed and are not mapped to the owner.

## Pre-consolidation recovery point

Before the main-branch consolidation, a complete bundle of all local and
fetched remote refs was written outside the checkout:

```text
/workspace/backups/openkline-pre-main-consolidation-20261117T215911Z.bundle
SHA-256: 79eae3015e37e4818b31c61e1550391f7f8da852b609ed02aafed1f0207293b6
```

It passed `git bundle verify`. The companion refs manifest is next to the
bundle at `/workspace/backups/openkline-pre-main-consolidation-20261117T215911Z.refs.txt`.
The backup is local to the owner-controlled environment and must not be copied
to a public repository.

To inspect or recover from the bundle:

```bash
git bundle verify /workspace/backups/openkline-pre-main-consolidation-20261117T215911Z.bundle
sha256sum -c /workspace/backups/openkline-pre-main-consolidation-20261117T215911Z.bundle.sha256
git bundle list-heads /workspace/backups/openkline-pre-main-consolidation-20261117T215911Z.bundle
git clone /workspace/backups/openkline-pre-main-consolidation-20261117T215911Z.bundle openkline-recovered
# Or fetch a selected ref into an existing recovery clone:
git -C openkline-recovered fetch \
  /workspace/backups/openkline-pre-main-consolidation-20261117T215911Z.bundle \
  refs/heads/work:refs/heads/recovered-work
```

The bundle is the recovery point for the pre-consolidation refs, including the
terminal implementation commit `681e5360c4e35e672874c2824a4bf5c4b8085cdb`.

## Branch and history policy

- Integrate `work` into `main` with a fast-forward when possible; use a normal
  merge only when a fast-forward is impossible. Never squash, reset, rebase, or
  force-push shared history as part of routine synchronization.
- Preserve `origin/main` and all commit attribution. A verified alias may be
  represented in `.mailmap`; genuine or unresolved contributors must remain
  credited.
- Inspect old branches with merge-base, graph counts, cherry-equivalent patch
  checks, and a functional diff before deleting them. Delete only a branch that
  is fully represented on the remote `main`, is not protected or required, and
  has no unresolved unique work.
- Keep repository visibility, licenses/notices, API baselines, packages, tags,
  and releases unchanged unless a separate owner-approved task authorizes them.

For normal development, start from a clean checkout of `main`, set its upstream
to `origin/main`, run the relevant build/type/test gates, and inspect
`git status --short --branch` before committing or pushing.
