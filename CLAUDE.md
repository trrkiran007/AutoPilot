# BrandPilot AI ("AutoPilot") — rules for Claude Code

BrandPilot AI is multi-tenant SaaS for AI-assisted, human-governed social media operations,
aimed at Indian SMEs. Claude Code agents build it under human review. Read
`docs/04-delivery/CLAUDE-CODE-DELIVERY-PLAN.md` for how the team works,
`docs/04-delivery/SPRINT-PLAYBOOK.md` for the day-to-day flow, and
`docs/04-delivery/AI-TEAM-OPERATING-MODEL.md` for work packages, orchestration modes, WIP limits and metrics
(proposed; adopted on merge; it changes no decision).

## 1. Sources of truth, in order of precedence

1. `docs/DECISIONS.md`: what business has decided
2. `docs/02-report/CROSS-FUNCTIONAL-REVIEW.md`: settled conflicts X-01 to X-25
3. `docs/03-build-pack/`: PRD, backlog, ADRs, contracts, Definition of Done
4. `docs/01-discovery/`: background. **Never** build from a seat document where it conflicts with 1–3.

**Scope is Governed v1** (report §4). If a story or idea isn't in it, don't build it. Ask instead.

## 2. Stack

- **Decided (D-013, B-12): TypeScript end to end.** NestJS API, BullMQ workers, React + Vite +
  Tailwind + shadcn/ui web, PostgreSQL 16 with pgvector, Redis, OpenAPI 3.1 contract, Docker and
  OpenTofu. Tests: Vitest or Jest, plus Playwright for end to end (narrowed to Vitest by B-14
  below). The full table is in
  `docs/DECISIONS.md` D-013.
- **Decided (2026-12-13, product owner):**
  - **B-13 (D-014):** zod for runtime validation at API boundaries, configuration, model outputs,
    webhooks and inter-service messages.
  - **B-14 (D-015):** Vitest is the one test runner across the TypeScript monorepo (Playwright for
    end to end).
  - **B-15 (D-016):** background job payloads carry only the job ID. Workers load and atomically
    claim the job in PostgreSQL, verify idempotency and tenant ownership, re-check policy, pause and
    account state before any external call, and reconcile before retrying an uncertain publish. The
    publish procedure is `docs/03-build-pack/contracts/connector-interface.md` §5.
  - These decisions do **not** approve scaffolding (see the next rule).
- **Scaffolding gate closed (2026-12-14):** B-01 (D-018, Governed v1), B-04 (D-019, delivery option D) and D-01
  (D-020, human tech lead at 0.5 FTE) are Decided in `docs/DECISIONS.md`. Sprint 0 may scaffold `apps/` (api, worker,
  web) within Governed v1, following `docs/04-delivery/STATUS.md`. Nothing outside Governed v1 is authorised.
- The API contract is `docs/03-build-pack/contracts/openapi.yaml`, and the database is
  `docs/03-build-pack/contracts/schema.sql`. Code is generated from these and must not drift from
  them.
- **Models (D-017).** The `model` field in each `.claude/agents/bp-*.md` definition is authoritative;
  don't override it when dispatching.
  - **Opus:** `bp-architect`, `bp-security`, `bp-reviewer`.
  - **Sonnet:** `bp-backend`, `bp-ai-engineer`, `bp-integrations`, `bp-frontend-content`,
    `bp-frontend-platform`, `bp-qa`, `bp-devops`, `bp-ux`.
  - **Haiku:** only when the delivery lead explicitly delegates a low-risk mechanical task (for
    example reformatting, renames, link fixes). Never for architecture, security, review, contracts,
    tenancy, publishing, policy or prompts.
  - This governs which model builds the product. The product's own model use is ADR-0004.
- AI calls go only through the model gateway (ADR-0004). Model IDs are `claude-haiku-5-5`,
  `claude-sonnet-5-5` and `claude-opus-5-5`. When working on the gateway or any Claude API code,
  load the `claude-api` skill first.

## 3. Repository layout and ownership

One writer per area at a time. An agent writes only inside its own areas.

| Path | Owner agent |
|---|---|
| `docs/03-build-pack/adr/`, `docs/03-build-pack/contracts/`, `packages/contracts/` | `bp-architect` |
| `packages/db/` (migrations) | `bp-architect` writes; `bp-backend` proposes |
| `db/migrations/` (interim, until scaffolding moves it to `packages/db/`; B15-D-10, Decided 2026-12-14) | `bp-architect` |
| `db/tests/` | `bp-qa` |
| `apps/api/src/modules/{tenancy,auth,brands,campaigns,content,approvals,policy,audit,metering,members}` | `bp-backend` |
| `apps/api/src/modules/{gateway,generation,quality}`, `evals/` | `bp-ai-engineer` |
| `apps/api/src/modules/{connectors,publishing,webhooks,publish-kit}`, `apps/worker/` | `bp-integrations` |
| `apps/web/src/features/{home,calendar,editor,approvals,publishing,pause,audit}` | `bp-frontend-content` |
| `apps/web/src/{app,features/{auth,onboarding,brands,channels,settings,usage}}` | `bp-frontend-platform` |
| `apps/web/src/ui/` (shared components), `design/` | `bp-ux` specifies; a frontend agent builds |
| `tests/`, `apps/*/test/`, `e2e/` | `bp-qa` |
| `infra/`, `.github/workflows/`, `ops/runbooks/` | `bp-devops` |
| `docs/04-delivery/STATUS.md` | `delivery-lead` (the main session) |
| `apps/api/src/platform/` (cross-cutting API infrastructure: contract binding, request and response validation, error envelope) | `bp-backend` |
| `apps/api/package.json` | `bp-backend` |
| `apps/web/package.json` | `bp-frontend-platform` |
| `apps/worker/package.json` | `bp-integrations` |
| Root configuration: `package.json`, `pnpm-workspace.yaml`, `.nvmrc`, `.gitattributes`, `.gitignore`, `.prettierrc.json`, `.prettierignore`, `eslint.config.mjs`, `tsconfig.base.json`, `scripts/`, `.github/ownership.yaml` | `bp-devops` |
| `pnpm-lock.yaml` | whoever changes a `package.json` they own, in the same PR; otherwise `bp-devops` |
| `apps/api/src/{main.ts,app.module.ts,app.setup.ts,health.controller.ts}`, `apps/api/{tsconfig.json,tsconfig.build.json}` (the API shell) | `bp-backend` |
| `apps/web/{index.html,vite.config.ts,tsconfig.json}`, `apps/web/src/{App.tsx,main.tsx,index.css,vite-env.d.ts}` (the web shell) | `bp-frontend-platform` |
| `apps/*/vitest*.mts` (which tests run is QA's decision, not the implementer's) | `bp-qa` |
| `apps/*/src/**/*.spec.{ts,tsx}` (tests kept beside the code; this rule beats any area row, including the platform folder) | `bp-qa` |
| `docs/03-build-pack/{CONTRACT-PIPELINE-SPEC.md,SCHEMA-B15-SPEC.md,RECONCILIATION-B12.md,RECORD-B13-B15.md,README.md}` | `bp-architect` |
| `docs/03-build-pack/evidence/` (new files only; past evidence is never edited) | `bp-architect` |
| `docs/03-build-pack/wireframes/` | `bp-ux` |
| `docs/03-build-pack/{PRD.md,BACKLOG.md,DEFINITION-OF-DONE.md}`, `docs/04-delivery/` (except the status file, above) | `delivery-lead` (the main session) |
| `docs/00-inputs/`, `docs/01-discovery/`, `docs/02-report/` (history: **read-only**; nobody edits them, and the owner rules on any exception) | `delivery-lead` (the main session) |
| `CLAUDE.md`, `README.md`, `docs/DECISIONS.md`, `.claude/agents/` (each agent's model and tools, D-017; no agent edits its own definition) | `owner` (the human product owner; every merge is by the human tech lead, D-020). Agents and the delivery lead only propose changes, in a PR the owner approves and the tech lead merges |
| Cross-area writes | only with a `Handoff:` line in the PR body naming the path, the owning agent and the reason; checked in CI (path-ownership job) |

## 4. Rules for every agent

1. **One story per branch, worktree and PR.** The branch is named `bp/<story-id>-<slug>`. Fill in
   the PR template from the playbook §3.
2. **Never merge, never push to `main`, never force-push.** The human tech lead (D-020) holds final technical and
   merge authority and merges every PR.
3. **Never use production credentials, real customer tokens or real personal data.** Use test
   accounts and synthetic data, labelled `SYNTHETIC`.
4. **Never submit anything to Meta, Google, LinkedIn, customers or counsel.** Prepare drafts in
   `docs/` for a person to send.
5. **Platform APIs are never coded from memory.** Cite the docs URL and the date you checked it in
   the PR, and test against recorded fixtures.
6. **Don't edit a test to make code pass.** Changing a test needs a stated reason and `bp-qa`
   agreement. **Every removed or weakened assertion is listed in the PR and in the agent's report** (or the report
   says "none"); silently dropping one is a defect (D-019).
6a. **QA authors tests independently** from the acceptance criteria, before seeing the implementation, and commits
   them before merging the fix branch, so the history shows they were written blind (D-019).
6b. **Concurrency:** at most 3–4 implementer agents at once, each in its own isolated worktree, one writer per area
   (§3). Contracts change first, in their own PR (D-019).
7. **Tenant safety:**
   - every tenant table has `tenant_id` and forced RLS
   - every API request sets `app.tenant_id` in the transaction; worker transactions start with a claim or `bind_*` instead (the database ignores `app.tenant_id` for workers, BP-SCHEMA-B15 §2.12)
   - caches, vector search and object-storage keys are scoped by tenant
8. **Publishing safety:**
   - every publish carries a job key
   - reconcile before any retry
   - pause is checked at dispatch and takes effect within 5 seconds
9. **Every screen handles Loading, Success, Empty, Error and Offline/disconnected**, using the
   shared state primitives.
10. **If you're unsure, stop and ask.** Return the question to the delivery lead. Don't guess a
    product, design or legal decision.
10a. **Check for other writers before you write.** Before dispatching or writing to a story branch, the delivery
   lead checks the other live Claude Code sessions, every worktree (`git worktree list`) and unpushed local commits
   on that branch. If another session holds it, don't write: coordinate through the owner. The 3–4 writer cap in 6b
   counts writers across all sessions.
10b. **Rulings live in `docs/DECISIONS.md`.** An owner ruling quoted only in a PR body must be recorded there
   in a reviewed PR before other work relies on it.
11. **Update the story's state** in your final report: done, blocked (with the question), or needs
    review.
12. **Interim contract review (owner ruling on PR #8, 2026-12-14).** Until ARC-001 B1's
    `contracts:lint` enforces spec AC-65, every PR that changes
    `docs/03-build-pack/contracts/openapi.yaml` must include an independent manual review by someone
    other than its author, titled "D-4 structural review (interim rule)". It records pass or fail for
    each of these, and must not rely on `inventory.mjs` for them:
    - (a) object nodes with `properties` but no `type`
    - (b) composition wrappers carrying `additionalProperties`
    - (c) composition wrappers carrying `x-bp-object-class`, and class/value agreement
    - (d) `allOf` with a closed branch

## 5. PRs that also need `bp-security` and line-by-line human review

Any change to:

- auth, sessions, invitations, roles
- tenancy, RLS, migrations
- the token vault or OAuth
- connectors, webhooks
- publishing, reconciliation, the outbox
- the policy engine, pause, approvals, audit
- URL or file ingestion (SSRF)
- prompts or the model gateway
- metering or quotas

## 6. Commands

Node 24 LTS (`.nvmrc`) and pnpm (pinned by `packageManager`; run `corepack enable`). Run from the repo root.

| Task | Command |
|---|---|
| Install (CI uses the frozen lockfile) | `pnpm install --frozen-lockfile` |
| Lint (ESLint, then Prettier check) | `pnpm lint` |
| Format | `pnpm format` |
| Typecheck | `pnpm typecheck` |
| Unit tests (Vitest, all packages) | `pnpm test` |
| One package's tests | `pnpm --filter @brandpilot/api test` |
| Build | `pnpm build` |
| Dependency audit | `pnpm audit --prod --audit-level high` |
| Database suite (needs Docker; 119 tests) | `db/tests/run.sh all` (or `pnpm db:test`) |
| Lint the API contract (Redocly, baseline, exceptions) | `pnpm contracts:lint` |
| Regenerate the contract output (lints first; commit with the contract) | `pnpm contracts:generate` |
| Check `MANIFEST.json` against the contract, pins and generated files (no generation) | `pnpm contracts:check` |
| Generate twice in temp dirs; both must match each other and `src/generated/` | `pnpm contracts:drift` |
| Run the API (after build) | `PORT=3000 pnpm --filter @brandpilot/api start`, then `GET /api/v1/health` |

*Not wired yet:* integration, isolation suite, e2e and eval gate. Each is added by the story
that creates what it tests.

## 7. Stop conditions: tell the human immediately

- Any cross-tenant data access, in a test or anywhere else.
- Any duplicate or wrong-account publish in a test.
- A pause that doesn't stop dispatch.
- A secret or credential committed or printed in a log.
