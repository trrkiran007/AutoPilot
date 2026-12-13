# ADR-0009: Agency tenancy model

- **Status:** Deferred to v1.1. No decision is made in v1. Design partners that are agencies get one tenant per client
  (report §3, cross-functional review X-04).
- **Date:** 2026-12-13
- **Owner:** Architect. Decision due before the v1.1 agency build starts (about week 17).

## Context

Agencies manage several client brands. The blueprint and the Frontend stories assume client workspaces sit inside the
agency's tenant (review X-04). The data model and the connector design assume one tenant per client, with an agency
relationship row granting scoped membership. The architecture doc (§6.2, rule 5) says the agency organisation is a tenant
with client workspaces underneath, which is a third reading.

The decision has real consequences. It affects isolation (ADR-0003), the RLS policy, billing roll-up (ADR-0010), and the
frontend scope model (ADR-0011).

Decisions log D-008 lists "agency client workspaces" as Decided (blueprint). The report defers it. This ADR follows the
report. D-008 needs an update or an explicit note.

## Decision drivers

1. Isolation a test can prove. A client's data must not be visible to another client or to agency staff without membership (L10, critical-risk-tests §2.1).
2. Agency convenience: cross-client views, one invoice and one agency login.
3. Revocation takes effect at once when a client is removed.
4. Build cost for v1.1 with one more backend engineer (report §9).

## Options considered

### A. One tenant per client; agency relationship row grants scoped membership
- **Pros:** isolation maps to the tenant boundary, which RLS already enforces. Lowest risk. Matches the data model
  recommendation and the isolation suite.
- **Cons:** cross-client views need a relationship-aware query path, and a billing roll-up needs a parent account that
  spans tenants. Both need careful design.

### B. Workspaces inside the agency's tenant; RLS checks membership inside the tenant
- **Pros:** simpler cross-client views and billing; one tenant to query.
- **Cons:** isolation depends on membership checks inside one tenant. RLS on `tenant_id` no longer separates clients. Weaker
  and harder to test. This is the reading that frontend §2 assumes.

### C. Hybrid: an agency parent account owns billing and staff; each client is a tenant with membership
- **Pros:** keeps A's isolation and gives agencies a single login and invoice.
- **Cons:** the most design work; the parent account must not become a route to read client data.

## Decision (deferred)

No decision in v1. Options A and C are the leading candidates. Option B is not preferred because it weakens the isolation
proof, which is the top risk in the report (R5).

Before the v1.1 build, the Architect will decide between A and C and record the result in this ADR. The record must say:

- how an agency user's membership is granted and revoked, and revocation latency;
- which queries cross client tenants (cross-client views), and how they are audited;
- how billing rolls up without granting cross-tenant reads;
- the change to the frontend scope model (ADR-0011).

## Consequences (v1)

- v1 design-partner agencies get one tenant per client. No agency roll-up is shipped.
- The v1 schema must not preclude A or C. Keep `tenant_id` on every row, and do not put client-level logic in the tenant
  table. Any `agency_*` table is deferred.
- The frontend's client switcher stays out of v1.
- Documents that say "agency is a workspace under the tenant" (architecture §6.2, frontend §2) must be read as v1.1 intent only.

## Revisit triggers

- Start of the v1.1 agency build (about week 17).
- The first paid agency design partner asks for cross-client reporting or single-invoice billing.
- Pilot finds agency users need one login across clients earlier than v1.1.
- Any L10 failure in the isolation suite.

## Links

- [Discovery report §3, §4 (agency out of v1), §11](../../02-report/DISCOVERY-REPORT.md)
- [Cross-functional review X-04](../../02-report/CROSS-FUNCTIONAL-REVIEW.md)
- [Data model §2 (agency relationship decision)](../../01-discovery/integrations/data-model.md)
- [Architecture §6.2 rule 5](../../01-discovery/product/architecture.md)
- [Frontend architecture §2 and §5](../../01-discovery/frontend/frontend-architecture.md)
- [Security and compliance §1 (agency-client boundary)](../../01-discovery/devops/security-and-compliance.md)
- [Decision log D-008](../../DECISIONS.md)
