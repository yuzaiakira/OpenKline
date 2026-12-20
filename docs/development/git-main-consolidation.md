# Git identity and branch workflow

OpenKline uses two permanent branches:

- `main` is the stable, owner-approved project baseline.
- `staging` is the active development and integration branch.

All ongoing implementation tasks must start from `staging`, make their changes
directly there, and push completed commits to `origin/staging`. Keep `main`
unchanged during ordinary development. Merge `staging` into `main` only after
the project owner explicitly authorizes that merge. Do not create additional
branches unless the owner requests one.

## Starting work

```bash
git fetch origin
git switch staging
git pull --ff-only origin staging
npm ci
```

Before committing, check `git status --short --branch` and run the relevant
build, type, test, API, and package checks. Push completed work with
`git push origin staging`. Do not force-push or rewrite shared history.

## Git identity

Use the repository owner's canonical identity for owner-authored commits:

```text
Akira Yuzai <yuzai.akira@gmail.com>
```

Configure and verify it before committing when needed:

```bash
git config --local user.name "Akira Yuzai"
git config --local user.email "yuzai.akira@gmail.com"
git config --local user.useConfigOnly true
git var GIT_AUTHOR_IDENT
git var GIT_COMMITTER_IDENT
```

The `.mailmap` normalizes verified owner aliases in Git reports. It does not
rewrite history or change commit IDs. Preserve contributor attribution and do
not map an identity unless it is verified.

## Recovery and branch cleanup

Before a future branch consolidation or deletion, confirm the worktree is
clean and create a Git bundle outside the checkout with all refs, including
fetched remote refs and tags. Verify the bundle before changing branches:

```bash
git bundle create /path/outside/checkout/openkline-recovery.bundle --all
git bundle verify /path/outside/checkout/openkline-recovery.bundle
```

Compare branch ancestry, unique commits, and file-level changes before
integrating work. Preserve unique or uncertain work. Delete a local or remote
branch only after confirming that its useful commits are represented on the
intended permanent branch and that it is not protected or required. Keep tags,
release history, visibility, licensing, publication policy, and API baselines
unchanged unless a separate owner-approved task authorizes a change.
