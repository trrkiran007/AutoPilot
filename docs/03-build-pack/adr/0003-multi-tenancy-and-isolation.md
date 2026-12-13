# ADR-0003: Multi-tenancy and isolation

- **Status:** Proposed. The RLS-on-every-table rule is a challenge to the blueprint's "where it fits" (§6), and the
  report adopts it (§8). Acceptance is pending the Architect's sign-off and the week-1 pooler test (Gap D6).
- **Date:** 2026-12-13
- **Owner:** Architect (design). Isolation suite owner is Gap G-A8, to be assigned by week 2 (QA with the backend lead).

## Context

The product is multi-tenant SaaS holding brand content, personal data of end customers (later), and platform tokens.
Cross-tenant leakage is the highest-severity risk (report R5, "Low / Critical"). Blueprint §14 requires automated
cross-tenant tests and §6 says RLS "where it fits". Agency client boundaries are the hardest case, and they are deferred
to v1.1 (ADR-0009).

## Decision drivers

1. Fail closed: a query without tenant context returns nothing and never leaks.
2. Provable isolation that a CI test can check, table by table, as the schema grows.
3. Lowest operating cost for a team of 0.5 to 1 DevOps and two backend engineers.
4. Works behind a transaction-mode connection pooler.
5. Agency boundary can be added later without a rewrite.

## Options considered

### A. Shared schema, `tenant_id` on every row, RLS enabled and forced on every tenant table

- **Pros:** one migration path; cheap; RLS is enforced by Postgres even when application code forgets a filter; the test
  matrix can introspect `pg_class.relrowsecurity` and fail CI for any gap.
- **Cons:** RLS mistakes are global. `SET LOCAL` must be used correctly behind a pooler. RLS policy performance needs
  indexes that lead with `tenant_id`.

### B. Schema per tenant

- **Pros:** good separation by namespace.
- **Cons:** migrations across hundreds of schemas; connection-pool pressure; poor fit for a small team. Rejected for v1.

### C. Database per tenant

- **Pros:** strongest separation.
- **Cons:** highest cost and provisioning load. Rejected for v1; kept as an enterprise-contract option.

## Decision

Option **A**, with these rules:

1. Every tenant-owned table has `tenant_id uuid NOT NULL`. Workspace-owned tables also have `workspace_id NOT NULL`. Both
   lead the common lookup indexes (data-model §5).
2. **RLS is enabled and forced on every tenant table**, with one policy:
   `USING (tenant_id = current_setting('app.tenant_id', true)::uuid)` and the same on `WITH CHECK`. Exemptions are a
   named list reviewed by the Architect. A CI check fails if a tenant table has no RLS and is not on the list.
3. The application connects as a **non-owner role without BYPASSRLS**. Migrations run under a separate owner role that
   cannot be the application role. A migration test asserts RLS is still forced after each migration.
4. Tenant context is set **per transaction**. It is never a session variable, so it is safe behind a
   transaction-mode pooler.
   - **API (app role):** `SET LOCAL app.tenant_id` (and `app.workspace_id`). The request-context wrapper refuses to
     change the tenant mid-transaction.
   - **Workers (BP-SCHEMA-B15 §2.12, B15-D-5):** the database ignores `app.tenant_id` for a worker session. The
     context is a database-owned execution context created by the claim function itself, or in a later transaction by
     `bind_publish_job`/`bind_job` with the claim's nonce. It confines the transaction to the job's tenant and to the
     claimed job, and cannot be switched or forged; a mismatching `app.tenant_id` raises `BP007`.
5. **Fail closed:** with no context set, `SELECT` returns zero rows and `INSERT` is rejected.
6. **Jobs** carry only the job ID (B-15, D-016, decided 2026-12-13; this replaces the earlier "tenant and workspace in
   the payload" rule). The worker resolves the tenant through a `SECURITY DEFINER` claim function owned by
   `brandpilot_lookup`; the claim binds the transaction to the job's tenant and the job before any other read (rule
   4; every later transaction on the job starts with a bind), and the worker verifies that the job and the rows it touches belong to
   that tenant and workspace before acting (ADR-0002; publish: `contracts/connector-interface.md` §5.5). A job whose
   tenant cannot be resolved or confirmed is not acted on. A job whose ownership check fails is **quarantined**, not
   held: no external call, release by a platform operator only, an audit row, an escalation `tenant_mismatch`, and an
   on-call page (`contracts/connector-interface.md` §5.3; the state and reason code are Gaps G-B15-4 and G-B15-2). The
   by-ID claim functions (Gap G-B15-1) are implemented by BP-SCHEMA-B15: one narrow `SECURITY DEFINER` function per
   table, worker only, pinned `search_path` ending in `pg_temp`; the worker role itself has no BYPASSRLS
   (`docs/DECISIONS.md`).
7. **Other layers** (catalogued in critical-risk-tests §2.1, L1–L10):
   - cache keys prefixed `t:{tenant_id}:`;
   - pgvector queries filter by tenant before ranking (filter-then-rank, verified with `EXPLAIN`);
   - object keys prefixed by tenant, public bucket access disabled, signed URLs per object with a short TTL (ADR-0008);
   - logs and traces carry the tenant ID but no cross-tenant aggregate is exposed to tenant users;
   - AI prompts are built only from the requesting tenant's rows (ADR-0004).
8. **Isolation suite** runs in CI on every PR that touches data or auth. It is data-driven: it reads every route from the
   OpenAPI document and every tenant table from the schema registry. A new route or table with no suite entry fails the
   build. A cross-tenant request returns **404**, not 403, and the body is byte-identical to "not found".

## Consequences

- Every repository call needs a `TenantContext`. Code review enforces this, backed by a lint or test check.
- Index design must lead with `tenant_id`, and partial indexes keep queues small (data-model §5).
- RLS and PgBouncer transaction mode must be verified in week 1 (Gap D6, owner DevOps). If the pooler breaks `SET LOCAL`,
  the fallback is direct connections or RDS Proxy with the same rules, and this ADR is revised.
- The isolation suite is a release gate and is maintained as an asset. The team must budget QA time for it (Gap G-T10).
- Agency access (v1.1) is a membership and relationship check layered on top. It does not change the RLS rule.

## Revisit triggers

- The week-1 pooler test fails and no compatible setup is found.
- An enterprise contract demands database-per-tenant isolation.
- An RLS policy performance problem appears at pilot load.
- The agency decision (ADR-0009) changes what `tenant_id` means.
- Any cross-tenant test failure in CI or production. This is a SEV-1 and triggers a review of this ADR.

## Links

- [Architecture §6 (multi-tenancy, isolation test suite)](../../01-discovery/product/architecture.md)
- [Data model §2 (RLS, pooler gap D6)](../../01-discovery/integrations/data-model.md)
- [Critical risk tests §2 (isolation layers L1 to L10)](../../01-discovery/qa/critical-risk-tests.md)
- [Decision log D-016 (B-15), Gap G-B15-1](../../DECISIONS.md)
- [CI/CD and governance (isolation gate)](../../01-discovery/devops/ci-cd-and-governance.md)
- [Frontend architecture §5 (scope and cache reset)](../../01-discovery/frontend/frontend-architecture.md)
- [Discovery report R5, §8](../../02-report/DISCOVERY-REPORT.md)
- [ADR candidates ADR-003](../../01-discovery/product/adr-candidates.md)
