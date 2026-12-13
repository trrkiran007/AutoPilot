# CI/CD and engineering governance

Seat: DevOps / Platform. Date: 2026-12-13. Labels: **Decided**, **Proposed**, **Gap**.
Blueprint sections used: §5, §10 (Foundation, weeks 1–2), §16 (governance), §14 (reliability), §20 (P0 items).

## 1. Repo layout

- **Decided (blueprint §16):** a dedicated BrandPilot AI repository under BlueMount ownership.
- **Proposed:** one **monorepo**. The API contract, the typed client and the UI must change together, and the team is small.

```
autopilot/
  apps/
    web/                 React + TS + Tailwind + shadcn
    api/                 FastAPI app (modular monolith: one package per domain)
    worker/              same codebase as api, separate entrypoint
  packages/
    contracts/           OpenAPI spec + generated TS client + JSON schemas for agent I/O
    prompts/             versioned prompt templates and eval sets
    connectors/          platform adapters with capability matrix (one folder per platform)
  infra/
    tofu/                modules/ and envs/{dev,staging,prod}/
  docs/                  ADRs, threat model, runbooks, release checklist
  .github/workflows/
  CODEOWNERS
```

- **Proposed:** `api` and `worker` ship from the same image with different commands. This keeps one dependency tree and one release.
- **Proposed:** the `connectors/` package must not import anything from `apps/`. Enforce with an import-linter rule. This keeps the connector boundary (blueprint §11) honest.

## 2. Branching and protection

- **Proposed: trunk-based.** `main` is always deployable. Feature branches live for under 3 days. Work is hidden behind feature flags where incomplete.
- **Protected `main`:** no direct pushes; at least 1 approving review (2 for `infra/`, `contracts/`, auth and tenancy code via CODEOWNERS); required status checks; linear history; squash merge only; signed commits recommended.
- **Proposed:** conventional commit titles, because they drive the changelog and release notes.
- **Releases:** semantic version tags on `main`, for example `v0.1.0-pilot`. Tags mark real shipped events only. This follows the team's tag policy.

## 3. PR checks (required)

| Check | Tool (Proposed) | Blocks merge? | Notes |
|---|---|---|---|
| Lint and format | ruff (Python), eslint and prettier (TS) | Yes | |
| Type check | mypy (strict on `api/domain`), tsc `--noEmit` | Yes | |
| Unit tests | pytest, vitest | Yes | Coverage floor on domain code, not global. Start at 70%. |
| Integration tests | pytest with Testcontainers (Postgres with pgvector, Redis) | Yes | Runs on every PR. Target under 10 min. |
| Tenant isolation tests | Dedicated suite: cross-tenant reads and writes must fail; RLS policy tests | Yes | Blueprint §14 asks for automated cross-tenant access tests. |
| Contract tests | Schemathesis against the OpenAPI spec; generated client diff check | Yes | Breaking change needs a version bump or an explicit override label. |
| Migration check | Alembic `upgrade head` on empty DB, plus the expand/contract linter | Yes | See §5. |
| AI eval gate | Golden-set eval for each changed prompt or model route (see §4) | Yes, for changed prompts | Non-blocking nightly for the full set. |
| SAST | Semgrep (+ CodeQL for Python and TS if on GitHub Advanced Security) | Yes on high severity | |
| Dependency scan | `pip-audit`, `npm audit` or osv-scanner | Yes on critical | |
| Container scan | Trivy on the built image | Yes on critical with a fix | |
| SBOM | Syft, CycloneDX output attached to the image | Generated, not blocking | Needed for enterprise and Agency buyers. |
| Secret scan | gitleaks on the diff and history (pre-commit plus CI) | Yes | Push protection on for the org. |
| IaC scan | tfsec or Checkov on `infra/` | Yes on high | |
| E2E | Playwright on staging for the golden path (register, brand, draft, approve, publish to a test account) | Required before a release tag, not every PR | |

- **Proposed:** a PR that touches only docs skips the heavy checks, but the secret scan still runs.

## 4. AI-specific gates

- **Proposed:** every prompt is a versioned file under `packages/prompts/` with an ID and a version. Prompt changes need an eval run in CI against a golden set (50 to 100 cases per agent role to start).
- **Proposed:** the gate fails if the quality score drops more than 2 points against the last released baseline, or if the schema-validity rate drops below 99%. Those thresholds are placeholders to calibrate in the Brand and AI foundation sprint.
- **Proposed:** model-route changes (switching a provider or model in the gateway) are a separate PR with the cost-per-task and latency delta in the description.
- **Gap:** who owns the golden sets and the human labelling. Owner: AI seat. Needed before weeks 3–4.

## 5. Migrations

- **Proposed:** Alembic, with expand and contract. Each release is backward compatible with the previous one, so a rollback does not need a schema rollback.
  1. Expand: add the nullable column or the new table. Deploy code that writes both.
  2. Backfill in a batched, resumable job, not in the migration transaction.
  3. Switch reads.
  4. Contract: drop the old column in a later release, after 7 days of no use.
- **Rules:** no data-destructive migration without a second reviewer and a verified backup restore in staging in the last 7 days. Index creation uses `CONCURRENTLY`. Every table with tenant data has `tenant_id` NOT NULL and an index that leads with it (blueprint §6).
- **Gap:** RLS rollout order. Enable it on one table first in staging, then extend. Owner: Backend.

## 6. Deployment

- **Proposed:** GitHub Actions with **OIDC into AWS** (no long-lived AWS keys in GitHub). One role per environment with least-privilege permissions.
- **Environments and approvals (Decided §16):** GitHub Environments for `dev` (auto), `staging` (auto on `main`) and `prod` (manual approval by a named release manager, and a second approver for schema changes).
- **Proposed:** ECS rolling deploys with circuit-breaker rollback enabled. Blue/green through CodeDeploy only once there is a real need.
- **Proposed:** the pipeline promotes the same image digest from staging to prod. It never rebuilds.
- **Proposed:** the deploy job runs the migration as a separate one-off ECS task before the new service version starts.

### Pipeline (GitHub Actions outline)

```mermaid
flowchart LR
  pr[Pull request] --> checks[Lint, types, unit,<br/>integration, tenant tests,<br/>contract, SAST, deps,<br/>secrets, IaC scan]
  checks --> build[Build image once<br/>tag = git SHA]
  build --> scan[Trivy + SBOM<br/>+ sign with cosign]
  scan --> push[Push to ECR]
  push --> stg[Deploy staging<br/>migrate, smoke, E2E golden path]
  stg --> gate{Release manager<br/>approval}
  gate --> prod[Deploy prod<br/>migrate, canary 10%, watch SLIs]
  prod --> done[Promote to 100%<br/>tag release]
  prod -. SLI breach .-> rb[Automatic rollback<br/>to previous digest]
```

- **Proposed:** canary at 10% for 15 minutes with SLI watch (publish success, 5xx rate, p95 latency). Auto-rollback if the SLI breaches.

## 7. Feature flags

- **Blueprint §16:** feature-flag incomplete platform capabilities.
- **Proposed:** the flag is a capability, not a page. Flags are keyed by `platform`, `capability`, `tenant`, `workspace`, `account`. Examples: `meta.publish.reels`, `meta.insights.read`, `linkedin.publish.text`, `ai.controlled_autopilot`.
- **Proposed:** the capability matrix (blueprint §11) is the source of truth for what the UI shows. A flag can turn a capability off but cannot make an unapproved capability appear. Platform approval state lives in data, not in a flag.
- **Proposed:** start with a database-backed flag table with an in-process cache (no vendor). Move to a managed flag service only if flag count or targeting needs grow. Do not add a vendor in week 1.
- **Rule:** every flag has an owner, an expiry date and a removal ticket. Flags older than 60 days are reviewed each sprint.
- **Kill switches (blueprint §2, §4):** emergency pause at tenant, workspace, channel and campaign level must be a runtime control in the same flag store, not a deploy. Test it in staging each release.

## 8. Rollback

- **Proposed:** three levels.
  1. **Application:** redeploy the previous image digest. Target: under 10 minutes.
  2. **Data:** forward-fix preferred. Restore from PITR only for data corruption, with a clear decision record.
  3. **Feature:** flip the flag off. Target: under 1 minute.
- **Rule:** publish jobs are the sensitive case. A rollback must not re-send posts. The idempotency key and the platform post ID prevent a duplicate after a retry (blueprint §17).

## 9. Release checklist (per release tag)

- [ ] All required checks green on the release commit.
- [ ] Staging golden-path E2E passed on the same image digest.
- [ ] Migrations are expand-only, or the contract step is approved and dated.
- [ ] Tenant isolation suite passed.
- [ ] Eval gate passed for every prompt or route changed since last release.
- [ ] Capability matrix and UI copy match what the platforms actually approved (no promise of unapproved features).
- [ ] Feature flags set for pilot tenants only, where applicable.
- [ ] Dashboards and alerts reviewed; on-call knows the release is going out.
- [ ] Rollback steps rehearsed in staging in the last 30 days.
- [ ] Release notes written and changelog updated.
- [ ] Tag created: only when the release really ships.

## 10. Environments and secrets in CI

- **Proposed:** no secrets in the repo, in GitHub variables or in images. Runtime secrets come from Secrets Manager via ECS task roles. CI uses OIDC only.
- **Proposed:** Meta, LinkedIn and YouTube app credentials exist separately in dev, staging and prod. Staging uses test users and test pages only.
- **Rule:** no real customer data in dev or CI. Seed data is generated.

## 11. Decisions and gaps

| ID | Item | Status | Owner |
|---|---|---|---|
| C-1 | Monorepo, trunk-based, protected main | Proposed | DevOps |
| C-2 | Required check list as in §3 | Proposed | DevOps + QA |
| C-3 | OIDC to AWS, GitHub Environments with approvals | Proposed | DevOps |
| C-4 | Eval gate thresholds (2-point drop, 99% schema validity) | Proposed, needs calibration | AI |
| C-5 | Golden set ownership and labelling | Gap | AI + Product |
| C-6 | Feature flag store: DB table first, no vendor | Proposed | Backend |
| C-7 | Release manager role and named approvers | Gap | Product (assign a person) |
| C-8 | GitHub plan (Team vs Enterprise) for required reviews, push protection and CodeQL | Gap | Business. Check the org plan. |

## Sources

No external sources were needed for this file. The tool choices are engineering judgement. Check the GitHub Actions and cosign documentation before wiring them up.
