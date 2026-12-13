# Record for B-13, B-14, B-15 and the agent model assignments (story BP-B13-15)

- **Decisions:** D-014 (B-13), D-015 (B-14), D-016 (B-15) and D-017 (agent models) in `docs/DECISIONS.md`, decided by
  the **product owner** on 2026-12-13. The architect (`bp-architect`) recorded them and edited the build pack; it did
  not make them.
- **What the owner accepted:** the three Proposed items of P-009 (zod, Vitest everywhere, ADR-0002 job identity and
  claiming). P-009 is kept and marked accepted and superseded.
- **Where the owner went further than P-009:** zod covers API boundaries, configuration, model outputs, webhooks and
  inter-service messages (P-009 named only model output). B-15 adds **tenant-ownership verification** and the
  **account-state re-check** to the claim rule.
- **Not approved by these decisions:** application scaffolding. `apps/` stays blocked on B-01, B-04 and D-01.
- **Base:** this branch was cut from `bp/B-12-typescript-reconciliation` (PR #1, commit `1379e4d`). PR #1 merged into
  `main` (`b8c8b26`) while this story was in progress, with an identical tree, so this PR targets `main`. The files
  below are exactly `git diff --stat bp/B-12-typescript-reconciliation...HEAD`, which equals the diff against `main`.

## 1. Files changed

| File | What changed | Why |
|---|---|---|
| `.claude/agents/bp-architect.md` | `model: opus` added to the frontmatter. | D-017. |
| `.claude/agents/bp-security.md` | `model: opus` added. | D-017. |
| `.claude/agents/bp-reviewer.md` | `model: opus` added. | D-017. |
| `.claude/agents/bp-backend.md` | `model: sonnet` added. | D-017 (implementation agent). |
| `.claude/agents/bp-ai-engineer.md` | `model: sonnet` added. | D-017 (implementation agent). |
| `.claude/agents/bp-integrations.md` | `model: sonnet` added. | D-017 (implementation agent). |
| `.claude/agents/bp-frontend-content.md` | `model: sonnet` added. | D-017 (implementation agent). |
| `.claude/agents/bp-frontend-platform.md` | `model: sonnet` added. | D-017 (implementation agent). |
| `.claude/agents/bp-qa.md` | `model: sonnet` added. | D-017. |
| `.claude/agents/bp-devops.md` | `model: sonnet` added. | D-017. |
| `.claude/agents/bp-ux.md` | `model: sonnet` added. | D-017. |
| `CLAUDE.md` | §2: P-009 "Proposed" sentence replaced by B-13, B-14, B-15 as Decided (D-014 to D-016), with a line that they do not approve scaffolding; D-013 test line notes the narrowing to Vitest; new **Models (D-017)** rule (assignments, Haiku only for explicitly delegated low-risk mechanical tasks and never for architecture, security, review, contracts, tenancy, publishing, policy or prompts, the agent `model` field is authoritative). The scaffolding block is unchanged. | Agents read `CLAUDE.md` first; it must state what is decided. |
| `docs/DECISIONS.md` | Decided rows D-014 (B-13), D-015 (B-14), D-016 (B-15), each with the owner's wording verbatim, and D-017 (models). D-013 stack test row notes the narrowing. P-009 marked accepted and superseded, not deleted. Scaffolding note restates that B-01, B-04 and D-01 still block and that these decisions are not scaffolding approval. New section "Gaps raised by D-016" with G-B15-1 to G-B15-3. | Record the owner's decisions and the gaps they expose. |
| `docs/03-build-pack/adr/0001-backend-language-and-framework.md` | Decision notes B-13 and B-14. Test runner section is Decided (B-14) instead of Proposed (P-009); the Jest fallback now needs an owner decision. Consequences: job claiming Decided by B-15; zod Decided by B-13 across all boundaries. Revisit trigger and links updated. | The ADR called these Proposed. |
| `docs/03-build-pack/adr/0002-workflow-orchestration.md` | "Job identity and claiming" marked Decided (B-15) instead of Proposed. Adds that tenant and workspace are never taken from the payload, a bullet on tenant-ownership verification and the account-state re-check (principle only), and both checks in the list of steps an implementation must not skip, pointing at `connector-interface.md` §5.5. Notes Gap G-B15-1. Consequences and links updated. The executor choice stays Proposed. | B-15 is broader than P-009. The procedure itself stays in the contract and is not restated. |
| `docs/03-build-pack/adr/0003-multi-tenancy-and-isolation.md` | Item 6 said jobs carry `tenant_id` and `workspace_id` in the payload. Now: jobs carry only the ID (B-15); the worker resolves the tenant through a `SECURITY DEFINER` claim function, sets context, and verifies ownership before acting. Link to D-016 added. | It contradicted B-15. |
| `docs/03-build-pack/adr/0004-model-gateway-and-provider-strategy.md` | Structured output: zod is Decided (B-13) instead of Proposed (P-009). Link added. | The ADR called it Proposed. |
| `docs/03-build-pack/adr/0006-publish-idempotency-and-reconciliation.md` | Procedure step 1 notes that B-15 makes the claim by ID and adds tenant-ownership, idempotency and account-state checks, normative in `connector-interface.md` §5.5. | Its claim step predates B-15. |
| `docs/03-build-pack/adr/0017-modular-monolith-and-api-contract.md` | API contract: runtime validation at the API boundary (and configuration, webhooks, inter-service messages) uses zod (B-13); OpenAPI stays the contract. Link added. | B-13 names API boundaries. |
| `docs/03-build-pack/adr/README.md` | ADR-0002 index row: job identity and claiming Decided (B-15). | Index matches the ADR. |
| `docs/03-build-pack/contracts/connector-interface.md` | §5.2: new rules for the account-state re-check and tenant ownership, pointing at §5.5. §5.3: `queued` → `sending` guard now lists the §5.5 checks; new guard rows for `queued` → `paused`, `held`, `needs_reauth`, `assisted_pending`, `rate_limited`, with the schema columns that trigger them. New **§5.5 Dispatch procedure** (normative): ID-only payload, atomic by-ID claim, tenant set and ownership confirmed, idempotency verified under the lease, reconcile before retry, policy/pause/account-state re-check, intent written with the re-check in one transaction, outcome. §9: G-B15-1 to G-B15-3. | B-15 elements missing from §5: tenant ownership, idempotency verification under the lease, and the account/connection state re-check (connection and account active, token reference usable, capability `available`) had edges in the diagram but no guards or order. |
| `docs/04-delivery/CLAUDE-CODE-DELIVERY-PLAN.md` | §2: one line on the model policy (D-017). | Where agents are introduced. |
| `docs/04-delivery/SPRINT-PLAYBOOK.md` | §2 Dispatch: one line that agents run on their definition's `model` and Haiku only as `CLAUDE.md` allows. | Where agents are dispatched. |
| `docs/04-delivery/STATUS.md` | Blocker table: B-13/B-14/B-15 and the model assignments shown as decided, noting they do not unblock scaffolding. | Decisions are listed there. |
| `docs/03-build-pack/RECORD-B13-B15.md` | This record. | Story deliverable. |

`docs/03-build-pack/contracts/openapi.yaml` and `docs/03-build-pack/contracts/schema.sql` are **byte-identical** to
`bp/B-12-typescript-reconciliation`. Every column, state and function named in §5.5 was checked against `schema.sql`.

## 2. Gaps raised

These need a schema change, which this story does not make. Each is in `docs/DECISIONS.md` and in
`connector-interface.md` §9. §5.5 says what the worker does until each closes (fail closed).

| ID | Gap | Interim behaviour |
|---|---|---|
| G-B15-1 | No by-ID claim function. Under forced RLS and `NOBYPASSRLS` on `brandpilot_worker`, a worker cannot read a job from an ID-only payload. Only `lease_due_publish_jobs` (batch) exists; none for `jobs` or `approval_requests`. ADR-0002 also names `workflow_runs`, which `schema.sql` does not define. | Publish workers call `lease_due_publish_jobs` and treat the BullMQ message as a wake-up. No worker reads without RLS. |
| G-B15-2 | `escalation_events.reason_code` has no value for a tenant-ownership mismatch. | Job moves to `held`, no adapter call, treated as a `CLAUDE.md` §7 stop condition. |
| G-B15-3 | `publish_jobs.format` allows `video`, but §6 has no `publish.video` capability key. | A `video` job fails the capability check and goes to `assisted_pending`. |

## 3. Not changed

- `docs/01-discovery/` and `docs/02-report/`: historical.
- `docs/03-build-pack/RECONCILIATION-B12.md`: the B-12 record; it correctly describes P-009 as Proposed at that time.
