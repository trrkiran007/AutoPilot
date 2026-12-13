# Build pack: Governed v1

This pack is what the development team builds from once business says Go. It is scoped to
**Governed v1** as defined in `docs/02-report/DISCOVERY-REPORT.md` §4. Where documents disagree,
this is the order of precedence:

1. `docs/02-report/CROSS-FUNCTIONAL-REVIEW.md` (conflicts X-01 to X-25)
2. the discovery report
3. this pack
4. the seat documents in `docs/01-discovery/`

## Start here

| Read first if you are… | File |
|---|---|
| Anyone | [PRD.md](PRD.md): 116 FR and NFR IDs, each mapped to acceptance scenarios |
| Engineering lead or planner | [BACKLOG.md](BACKLOG.md): 206 sized stories across every seat, week-by-week load, capacity verdict (§5) |
| Anyone finishing a story or passing a gate | [DEFINITION-OF-DONE.md](DEFINITION-OF-DONE.md): definitions of ready and done by discipline, gates G1–G5 |
| Architect or backend | [adr/](adr/README.md): 18 ADRs. 0001 and 0017 are Accepted (0017 for shape only), 0009 is Deferred, the rest are Proposed. |
| Backend or frontend | [contracts/openapi.yaml](contracts/openapi.yaml): OpenAPI 3.1, 91 paths and 118 operations. Validated with `openapi-spec-validator`. |
| Backend or DevOps | [contracts/schema.sql](contracts/schema.sql): PostgreSQL 16, 49 tables. FORCE RLS on every tenant table, with a self-check that fails the migration if any table is missing it. Composite tenant foreign keys and hash-chained, append-only audit. 21 isolation and immutability checks passed on a throwaway PG 16.4 (pgvector was stubbed as bytea). |
| Integrations | [contracts/connector-interface.md](contracts/connector-interface.md): the adapter interface (TypeScript, normative), error taxonomy, and publish state machine (reconcile before retry) |
| Frontend or backend | [contracts/events.md](contracts/events.md): domain events and the client event catalogue. v1 uses polling, per review X-25. |
| Frontend or UX | [wireframes/](wireframes/README.md): which wireframes are in v1, and the changes from review |
| QA | `docs/01-discovery/qa/`: acceptance criteria (Given/When/Then), risk tests, AI quality gates |

## Before week 1 (open Gaps that block building)

- **B-12 / ADR-0001:** decided 2026-12-13 (D-013): TypeScript with NestJS. The contracts are language-neutral.
  Scaffolding still waits for B-01, B-04 and D-01.
- **G-R1:** the engineering lead re-sizes the 30 largest backend and integration stories. The
  backlog is a first pass, accurate to about ±30%.
- **ADR-0018 / G-FE-03:** the session and MFA model.
- **ADR-0014:** the image-generation provider and its commercial-use terms in India.
- Rate-limit scheme, billing and invoice contracts (v1 invoices are manual), DPDP retention values,
  and the embedding model and its dimension are left as Gaps in the contracts.
- Meta webhook and idempotency behaviour must be checked against the live docs. The connector
  design assumes publishing is **not** idempotent.
