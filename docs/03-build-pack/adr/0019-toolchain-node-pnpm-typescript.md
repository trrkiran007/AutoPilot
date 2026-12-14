# ADR-0019: Toolchain: Node 24 LTS, pnpm 11 workspaces, TypeScript 6.0

- **Status:** Approved with conditions; conditions pending (product owner, 2026-12-14, as ARC-001 decision D-13).
  Owner's ruling, verbatim: "Conditional approval. Verify exact pinned Node, pnpm, TypeScript and generator versions
  in CI." The condition is met when the CI `toolchain` job (CONTRACT-PIPELINE-SPEC §2.13, AC-58) passes with its
  mutation cases and the owner has reviewed it; until then this ADR is not Accepted. Raised by `bp-reviewer` finding
  F1 on PR #5 (OPS-001a monorepo scaffold), which merged with these choices in place.
- **Date:** 2026-12-14
- **Owner:** Architect (`bp-architect`) authored this record. Decision owner: the product owner, with the human tech
  lead (D-020).

## Context

D-013 settles TypeScript end to end, NestJS, React and Vite, but names no runtime major, package manager or
TypeScript major. PR #5 chose them from the delivery brief and listed them openly. `DECISIONS.md` and the ADRs mention
neither pnpm nor Node 24; pnpm appears only in a discovery seat document. A runtime major and a package manager are
hard to reverse once code, lockfiles, CI caches and container images depend on them, so the reviewer asked for a
record (F1).

What PR #5 pinned, at `4b6a9a7`:

| Item | Pin | Where |
|---|---|---|
| Node | 24 (LTS line) | `.nvmrc`; `engines.node` `>=24 <25` |
| pnpm | 11.20.0 | `packageManager` (Corepack); workspaces `apps/*`, `packages/*` |
| TypeScript | `~6.0.3` | root and each package |
| typescript-eslint | 8.75.0 | root; peers TypeScript `>=4.8.4 <6.1.0` |

TypeScript 7.0 is the current `latest` on npm (7.0.2 on 2026-12-14). typescript-eslint 8.75 does not support it, so
moving to 7 now would break `pnpm lint`.

## Decision drivers

1. A supported runtime for the life of Governed v1 and the pilot.
2. Reproducible installs in CI and on a fresh checkout (frozen lockfile; one package-manager version for everyone).
3. Workspace support for `apps/*` and `packages/*`, including `packages/contracts` (ARC-001).
4. Lint and typecheck must work together: the TypeScript version must be one typescript-eslint supports.
5. Supply-chain safety by default.

## Options considered

### Runtime
- **Node 24 LTS (chosen).** The active LTS line; supported well past the pilot. NestJS 12 needs `>= 20`.
- Node 22 LTS: older line, shorter remaining support. No reason to start a new product on it.

### Package manager
- **pnpm 11 workspaces, pinned through `packageManager` and Corepack (chosen).** Strict `node_modules` (no phantom
  dependencies), content-addressed store, fast frozen-lockfile installs in CI. pnpm 11 blocks dependency install
  scripts unless listed (`allowBuilds`), which reduces install-time supply-chain risk.
- npm workspaces: hoisted `node_modules` allows phantom dependencies; no script blocking by default.
- Yarn (Berry): capable, but PnP adds friction with NestJS and Vite tooling; no team history with it.

### TypeScript major
- **TypeScript 6.0.x, pinned `~6.0` (chosen for now).** Supported by typescript-eslint 8.75 (`<6.1.0`).
- TypeScript 7: current, faster compiler, but typescript-eslint does not support it yet, so lint breaks.
- TypeScript 6.1 or later 6.x: also outside typescript-eslint's range today.

## Decision (proposed)

- **Node 24 LTS**, from `.nvmrc`, pinned to an exact version (owner condition, D-13); `engines.node` `>=24 <25`.
  Patch upgrades and moving to the next LTS are their own PRs.
- **pnpm 11.x**, exact version in `packageManager`, run through Corepack; `pnpm install --frozen-lockfile` in CI.
  Dependency install scripts stay blocked unless listed with a reason in `pnpm-workspace.yaml`.
- **TypeScript 6.0.x**, pinned to one exact version (for example `6.0.3`, replacing `~6.0.3`) in every package, one
  version across the monorepo (owner condition, D-13).
- **CI verifies all pins** (owner condition, D-13): a `toolchain` job fails on any difference between the pinned and
  the running Node, pnpm and TypeScript versions, or the pinned and installed contract generators.
  The contract generators are `openapi-typescript@7.13.0` and `orval@8.53.0` (preferred, ARC-001 D-3; final lock not
  yet approved).
- **TypeScript upgrade policy:** move to 7 (or to 6.1+) only when the installed typescript-eslint declares support
  for it, in one PR that upgrades both, runs lint, typecheck, test and build, and regenerates the contract outputs
  (ARC-001) to show they still typecheck. A tool that peers an older TypeScript (for example `openapi-typescript`,
  which peers `^5.x`) may be allowed explicitly, with a comment, only with the proof the owner required for D-12:
  byte-identical output under both compilers, type-level tests and runtime client tests
  (CONTRACT-PIPELINE-SPEC §2.12). Compiler success alone is not enough.

## Consequences

- Every developer and agent runs `corepack enable`; the pnpm version cannot drift between machines.
- The TypeScript 7 compiler speed-up waits for typescript-eslint. Revisit when it adds support.
- Version pins of NestJS 12, React 19, Vite 8 and Tailwind 4 are pins within decided choices (D-013), not new
  decisions, and are not recorded here.

## Revisit triggers

- typescript-eslint releases support for TypeScript 7.
- Node 24 nears the end of its LTS window, or a dependency needs a newer runtime.
- pnpm 12 changes lockfile or workspace behaviour.

## Links

- [Decision log D-013 (stack)](../../DECISIONS.md)
- [ADR-0001 (backend language and framework)](0001-backend-language-and-framework.md)
- [ADR-0017 (API contract tooling)](0017-modular-monolith-and-api-contract.md)
- [Contract pipeline spec (ARC-001)](../CONTRACT-PIPELINE-SPEC.md)
