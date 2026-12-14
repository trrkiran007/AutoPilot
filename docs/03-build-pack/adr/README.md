# BrandPilot AI: Architecture Decision Records

Date of this set: 2026-12-13. Format: MADR-style. One decision per file, named `NNNN-kebab-title.md`.

**Status rule.** *Accepted* only where the discovery report marks the decision as Decided, or where a Decided entry in `docs/DECISIONS.md` settles it (ADR-0001, by D-013). *Proposed* means the team's
recommendation, waiting for a decision or a test. *Deferred* means the decision is postponed to a named milestone.

**Source of truth.** `docs/02-report/DISCOVERY-REPORT.md` and `docs/02-report/CROSS-FUNCTIONAL-REVIEW.md` override the seat
documents. Where a seat document disagrees, the ADR says so.

## Index

| ADR | Title | Status | Decision owner | Depends on / blocks | Gate or open item |
|---|---|---|---|---|---|
| [0001](0001-backend-language-and-framework.md) | Backend language and framework | **Accepted** (TypeScript, NestJS; D-013) | Product owner (B-12, D-013); architect authored | Set 0002 executor to BullMQ; 0017 tooling | Closes B-12 and Q-007 |
| [0002](0002-workflow-orchestration.md) | Workflow orchestration | Proposed (executor BullMQ, implied by D-013); job identity and claiming **Decided** (B-15, D-016) | Architect, DevOps | Depends on 0001, 0003, 0006 | Closes Q-006 |
| [0003](0003-multi-tenancy-and-isolation.md) | Multi-tenancy and isolation | Proposed | Architect | Blocks all data work; G1 | G-A8 (suite owner), D6 (pooler) |
| [0004](0004-model-gateway-and-provider-strategy.md) | Model gateway and provider strategy | Proposed | AI lead | Depends on 0003; feeds 0010 | G-A4, G-A6, G-A7, G-U3 |
| [0005](0005-connector-adapter-boundary.md) | Connector adapter boundary and capability matrix | Proposed | Integrations lead | Depends on 0016, 0008 | G-A9, G-A3 |
| [0006](0006-publish-idempotency-and-reconciliation.md) | Publish idempotency and reconciliation | Proposed | Integrations lead | Depends on 0002, 0005, 0007 | G3, G-A3, K1 to K6 |
| [0007](0007-policy-autonomy-engine.md) | Policy and autonomy engine | Proposed | Backend/AI #1 | Gates every publish; depends on 0005 | G2, Q-003, POL-006 |
| [0008](0008-hosting-region-and-data-residency.md) | Hosting, region and data residency | Proposed | DevOps | Depends on Legal (G-A12) | D-1, G-1, G-4 |
| [0009](0009-agency-tenancy-model.md) | Agency tenancy model | **Deferred to v1.1** | Architect | Affects 0003, 0010, 0011 | Decide before v1.1 agency build (about week 17) |
| [0010](0010-billing-and-payments-india.md) | Billing and payments in India | Proposed | Engineering lead with finance | Depends on 0004 metering | G-U4 (CA), G-U13 (spike) |
| [0011](0011-frontend-state-realtime-session.md) | Frontend state, real-time and session | Proposed (stack Decided) | Frontend lead | Depends on 0017, 0018 | G-FE-01 (events endpoint) |
| [0012](0012-secrets-and-token-vault.md) | Secrets and token vault | Proposed | DevOps | Depends on 0008 | G-A14, Meta token lifetimes |
| [0013](0013-observability-stack.md) | Observability stack | Proposed | DevOps | Depends on 0008 | O-3 and G-4 (data location), O-5 |
| [0014](0014-image-generation-and-asset-provenance.md) | Image generation and asset provenance | Proposed (provider is a Gap) | Product with legal | Depends on 0004 cost caps | G-U7, COST-004; decide by week 6 |
| [0015](0015-product-name.md) | Product name | Proposed (business decision) | Business with counsel | Must precede verification filings | B-02, Q-001 |
| [0016](0016-meta-permission-scope.md) | Meta app scope and permission requests | Proposed | Integrations lead | Feeds 0005; gates B5 | G-A9 (week 2), G-R3 |
| [0017](0017-modular-monolith-and-api-contract.md) | Deployment shape, module boundaries and API contract | **Accepted** (shape); contract-first amended 2026-12-14 (D-2); tooling Proposed | Architect | Blocks 0001 tooling and 0011 client | G-FE-01 |
| [0018](0018-identity-and-authentication.md) | Identity, authentication and no-account approval link | Proposed | Architect | Depends on 0008 (vendor residency) | SEC-11 (build vs buy) |
| [0019](0019-toolchain-node-pnpm-typescript.md) | Toolchain: Node 24 LTS, pnpm 11, TypeScript 6.0 | Approved with conditions; conditions pending (D-13) | Product owner (PR #5 finding F1) | Depends on 0001; affects 0017 tooling | TypeScript 7 move waits for typescript-eslint |

Note: 0017 is the only ADR marked Accepted. Its shape was already Decided in the blueprint and the report (§5, §8).

## Mapping to the ADR candidates

The candidate list (`docs/01-discovery/product/adr-candidates.md`) uses a different numbering. The seat docs and the
cross-functional review cite both. Use this table when reading them.

| Candidate | This set | Note |
|---|---|---|
| ADR-001 Backend language | 0001 | |
| ADR-002 Workflow engine | 0002 | |
| ADR-003 Tenancy | 0003 | |
| ADR-004 Model gateway | 0004 | |
| ADR-005 Connector boundary | 0005 | |
| ADR-006 Billing | 0010 | |
| ADR-007 Hosting and DPDP | 0008 | |
| ADR-008 Policy engine | 0007 | |
| ADR-009 Secrets and token vault | 0012 | Review X-04 uses "ADR-009" for agency tenancy; here that is 0009. |
| ADR-010 Publish idempotency | 0006 | |
| ADR-011 Image provider | 0014 | |
| ADR-012 Observability | 0013 | |
| ADR-013 Frontend shape | 0011 (and 0017) | |
| ADR-014 API contract | 0017 | |
| ADR-015 Product name | 0015 | |
| ADR-016 Meta permission scope | 0016 | |
| (none) | 0018 Identity | From security doc SEC-11. |

## Open items that block Accepted status

- Week 1: 0001 (decided by D-013; the skills check no longer applies), 0003 (RLS with the pooler, D6), 0008 (region checks, G-1, D-1).
- Week 2: 0005 and 0016 (Meta permissions, G-A9), 0012 (store and owner, G-A14), 0013 (observability data location), 0018 (identity vendor).
- Week 4: 0006 (Meta reconciliation behaviour, G-A3).
- Week 6: 0004 (second provider, eval), 0014 (image provider).
- Before week 0 filings: 0015 (name).
