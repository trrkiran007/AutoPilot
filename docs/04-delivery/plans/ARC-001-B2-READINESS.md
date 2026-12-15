# ARC-001-B2 readiness plan (CI and toolchain wiring)

**Status:** Read-only reconnaissance by `bp-devops`, 2026-12-15. It is a plan, not an implementation. B2 is **not
dispatched**: it starts after B1 (PR #15) merges at its final head. Every B1 interface named here must be confirmed
at that head.
**Inputs:** spec `docs/03-build-pack/CONTRACT-PIPELINE-SPEC.md` (§2.6, §2.13, §2.14; AC-11, 37–39, 41, 43–47, 51,
58, 62); `.github/workflows/ci.yml` on `main` `f9defd2`; B1 at `49928f4`. The delivery lead spot-checked
`.nvmrc`, the eslint config and the TypeScript pin on `main`.

## 1. CI jobs

| Job | Trigger | Steps | ACs |
|---|---|---|---|
| `toolchain` (new; every other job `needs:` it) | PR and push | install, then `node scripts/verify-toolchain.mjs`. Exits 1 listing every mismatch | AC-58 |
| `ownership` (new) | PR (`opened`, `synchronize`, `edited`) | Compares the PR body's `Owner agent:` and `Handoff:` lines with `git diff --name-only merge-base...HEAD` and `.github/ownership.yaml`. Needs `fetch-depth: 0`. The body is passed through `env`, never interpolated into the script | AC-62 |
| `contracts` (new) | PR and push to `main` | `contracts:lint`, `contracts:check` and `contracts:drift`. Then generate twice into temp dirs and `diff -r` them against each other and the committed output. Then `git status --porcelain packages/contracts/src/generated` must be empty | AC-38, 39, 43, 51, 11 (Linux) |
| `contract-tests` (new, pending Q8) | PR and push | `pnpm --filter @brandpilot/contract-tests run qa:test` | QA-1 suite |
| `fresh-checkout` (new, pending Q12) | Nightly, plus PRs touching contracts or the lockfile | Digest-pinned `node:24` container: clean clone and install. Then `--network none` generate and check, and a reduced-`PATH` run | AC-44, 45, 46 |
| `verify`, `database suite`, `secret scan` | as today | Unchanged | — |

## 2. Toolchain check (AC-58)

- `.nvmrc`: exact patch (Q11) against `process.version`.
- `packageManager` `pnpm@11.20.0` against `pnpm --version`.
- TypeScript:
  - the root and the three apps use `~6.0.3`, and must become exact `6.0.3`;
  - the app pins need `Handoff:` lines from their owners;
  - the lockfile must resolve exactly one `typescript`.
- Generators (`@redocly/cli` 2.91.0, `openapi-typescript` 7.13.0, `orval` 8.53.0, `prettier` 3.10.2): the pin, the
  lockfile, the installed version and `MANIFEST.json`'s `generators[]` must all agree. Ranges, tags and URLs fail.
- The script path and its message format must match QA's mutation harness (`tests/contracts/drift.test.ts`, the
  `verify-toolchain.mjs` cases).

## 3. Ownership and import rules

- New files:
  - `.github/ownership.yaml`, whose shape follows QA's parser (`tests/contracts/repo.test.ts`, assumption A-10;
    confirm with `bp-qa`);
  - `scripts/verify-toolchain.mjs`;
  - `scripts/check-ownership.mjs`.
- AC-37: add `no-restricted-imports` to `eslint.config.mjs`, banning relative imports of
  `packages/contracts/src/generated/*` from `apps/web/src` and `apps/api/src`. Add the generated folder to
  `.prettierignore` and the ESLint ignores.
- **Blocker (Q10).** `CLAUDE.md` §3 does not yet give bp-devops the root configuration, `scripts/` or `.github/`
  outside `workflows/`. The owner adds the spec §2.14 rows first. Otherwise AC-62 fails on B2's own PR.

## 4. Failure-injection tests

They run in a throwaway checkout, never in the PR tree. Each planted violation must give exit 1 and a named
message:
- `.nvmrc` patch changed;
- `packageManager` changed;
- `~6.0.3` in one workspace;
- a second TypeScript in the lockfile;
- an orval pin changed without the lockfile;
- a `MANIFEST` mismatch;
- an optional property added to `Job` (AC-39);
- a one-byte edit to `zod.gen.ts`;
- an untracked generated file (AC-43);
- a relative generated import (AC-37);
- a wrong `Owner agent:` (must fail), and the same change with a `Handoff:` line (must pass);
- a file matching no ownership glob.

QA's suite already encodes most of these, so B2 mostly makes them pass, and adds unit cases for the ownership
parser.

## 5. Branch protection (a human applies it, after B2 merges)

- Require a PR, with 1 approval from the tech lead.
- Dismiss stale approvals.
- Require these checks, up to date with `main`: `toolchain`, `contracts`, `ownership`, `verify`,
  `database suite`, `secret scan`, and `contract-tests` if Q8 is accepted.
- No force-push or deletion.
- Apply to administrators.
- Require conversation resolution.

## 6. Files and conflicts

- **B2 touches:**
  - `.github/workflows/ci.yml` and `.github/ownership.yaml`;
  - `scripts/*`;
  - `.nvmrc`, `.gitattributes` and `.prettierignore`;
  - `eslint.config.mjs`, the root `package.json` and `pnpm-lock.yaml`;
  - the app `package.json` files, by handoff.
- **Conflicts:**
  - PR #15 touches the root `package.json`, `pnpm-lock.yaml` and `pnpm-workspace.yaml`;
  - PR #12 touches the lockfile, the workspace file and `tests/contracts/**`.
- **So B2 branches from `main` after #15 merges.**

## 7. Open items

Q8, and Q10 to Q13, in `OWNER-DECISION-QUEUE-2026-12-15.md`. Also confirm that SBOM, integration, isolation and eval
gates belong to later stories, not to B2.
