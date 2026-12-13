# ADR-0018: Identity, authentication and the no-account approval link

- **Status:** Proposed. Build-or-buy is a Gap (SEC-11, Architect). Secure sessions and MFA options are Decided (blueprint §14).
- **Date:** 2026-12-13
- **Owner:** Architect with the backend lead. Legal reviews the approval-link consent wording.

## Context

Blueprint §14 requires secure sessions, MFA options and least-privilege roles. The product has fixed roles in v1: owner,
approver, creator (report §4). Invitations use those roles. Client approvers, who often have no account, approve on a phone
(report §3; personas and jobs). The report's Governed v1 includes an expiring, audited approval link that needs no login (report §8,
"Approvals without an account", Proposed for SMEs).

The team should not build a password store. The security doc says to start with a managed identity provider or a well-tested
library (§2).

## Decision drivers

1. No homegrown password storage.
2. Sessions that work with SSE and survive page reloads (ADR-0011).
3. MFA for owner, admin and agency-owner roles.
4. Client approval without an account, without giving the approver access to anything else.
5. Each approval action is audited with the actor and the link used.

## Options considered

### Identity provider

- **A. A managed identity provider with a data-processing agreement and an acceptable India or transfer position (preferred direction).**
  Lowest risk. The provider is another processor and must be in the sub-processor list (security §9).
- **B. A self-hosted open-source identity server.** Operations load the team cannot carry. Rejected for v1.
- **C. A homegrown password store.** Rejected.

### Sessions

- **A. Server-side session with an HttpOnly, Secure, SameSite=Lax cookie, CSRF header on unsafe methods (chosen; ADR-0011).**
- **B. Bearer tokens in browser storage.** Rejected.

### Approval without an account

- **A. An expiring, single-purpose, audited link that needs no login (chosen, Proposed).**
- **B. Require the approver to create an account.** Blocks the phone-first approver and fails the report's UX goal.
- **C. Approve by email reply.** Cannot carry an audit trail reliably. Rejected.

## Decision

**Identity.** Option A, selected by the Architect in week 2 from the vendors that meet the residency rule (ADR-0008). Until
then, the build does not store passwords. MFA (TOTP and passkeys) is required for owner, admin and agency-owner roles.

**Sessions.** Cookie session as in ADR-0011. The session store is server side, with rotation on login and on privilege change,
and revocation of all sessions for a tenant in the breach drill (ADR-0012).

**Roles.** Owner, approver, creator. Roles are checked in the policy engine (ADR-0007, stage 2). Separation of duties: a creator
is not the sole approver of their own content in regulated workflows (security doc §1, Proposed).

**Approval link (`/a/:token`).**
- A random token, stored hashed. Single purpose: view one approval request and record one decision.
- Expires (default 72 hours, Proposed) and can be revoked by the workspace.
- Grants no access to any other resource. The page is a separate entry chunk (frontend §2).
- Every view and decision is an audit event with the token ID, IP range (not full address, per privacy), and user agent.
- The approver confirms identity by name and a consent statement. Wording is a Legal gap.
- Token never appears in logs (ADR-0013) or in analytics.

## Consequences

- The approval link is a bearer credential for one action. It is the highest-risk public surface in v1 and needs a dedicated
  security test (rate limit, expiry, single use per decision, no enumeration).
- An identity vendor adds a processor. It must be in the DPA and sub-processor list before the pilot takes data.
- MFA adds support load for owners who lose devices. The recovery process needs a runbook.

## Revisit triggers

- The identity-provider decision (SEC-11) selects a vendor outside the residency rule.
- Agencies need single sign-on across clients (v1.1, ADR-0009).
- A breach or abuse report on the approval link. Shorten its lifetime or require sign-in.
- The external penetration test (G5) finds issues with either the session design or the approval link.

## Links

- [Security and compliance §1 (threats), §2 (identity and sessions), §9 (checklist)](../../01-discovery/devops/security-and-compliance.md)
- [Frontend architecture §2 (routes, `/a/:token`), §5 (scope), §6](../../01-discovery/frontend/frontend-architecture.md)
- [Discovery report §3 (client approver), §4, §8](../../02-report/DISCOVERY-REPORT.md)
- [Personas and jobs (client approver)](../../01-discovery/ux/personas-and-jobs.md)
- [Architecture §9 (identity module)](../../01-discovery/product/architecture.md)
