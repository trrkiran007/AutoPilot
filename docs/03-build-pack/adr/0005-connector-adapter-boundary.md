# ADR-0005: Connector adapter boundary and capability matrix

- **Status:** Proposed. The requirement for an adapter and a capability matrix is Decided (blueprint §5, §11). The
  interface shape is the team's design and is not yet tested against Meta.
- **Date:** 2026-12-13
- **Owner:** Backend/AI engineer #2 (integrations). Permission-level gap G-A9 is due week 2.

## Context

Blueprint §11 requires a connector adapter, a capability matrix by platform, account type, permission and API version,
and a manual fallback where the API cannot act. Only Meta (Instagram and Facebook Pages, publish only) is in v1. Meta
Advanced Access depends on App Review and Business Verification (report §6). A customer's own account cannot be served
at Standard Access. LinkedIn, YouTube and the others are v1.1 or later.

The connector design doc (§2) and the architecture doc (§7) differ on the port. The architecture doc says inbox and
reply methods are absent in v1. The connector design doc includes `fetch_comments`, `fetch_messages`, `reply`, and
`parse_webhook` in its protocol. This ADR follows the architecture and report: inbox and reply are not in the v1 port.

## Decision drivers

1. Capabilities, not assumptions. The product never promises an action the platform has not granted and tested
   (blueprint §11; report §6).
2. Platform specifics live in one place only. No platform name appears outside `adapters/<platform>/`.
3. The policy engine cannot allow an action the port does not expose (ADR-0007).
4. Fail closed: an unknown capability is treated as unavailable.
5. Only official APIs and approved providers. No scraping or browser automation (D-011).

## Options considered

### A. One generic social API for all platforms
- **Cons:** hides platform differences that matter for publish correctness and for the capability snapshot. Rejected.

### B. Per-platform adapters behind a narrow capability port, with a capability snapshot per connected account (chosen)
- **Pros:** one place for platform quirks; the port is small enough to test with a fake; the snapshot lets the UI show
  exactly what is allowed; `manual` routes to the publish kit.
- **Cons:** each adapter needs its own error mapping and contract tests.

### C. Per-platform microservices
- **Cons:** operational load the team cannot carry. Rejected (modular monolith, ADR-0017).

## Decision

Option **B**. The v1 port is:

| Method | Purpose | v1 |
|---|---|---|
| `discover_capabilities(conn)` | Snapshot of what this account can do now | Yes |
| `publish(conn, req)` | Create and publish media, idempotent (ADR-0006) | Yes |
| `get_publish_status(conn, ref)` | Status of a submitted post | Yes |
| `find_by_job_key(conn, key)` | Reconciliation lookup (ADR-0006) | Yes, if Meta supports it (Gap G-A3) |
| `fetch_insights(conn, ref, window)` | Basic metrics, only where permission is granted | Yes, gated |
| `refresh_token(conn)` | Token lifecycle (ADR-0012) | Yes |
| `verify_webhook(headers, body)` and `parse_webhook(body)` | Signature, replay check, normalised event | Yes |
| `reply`, `fetch_comments`, `fetch_messages`, `read_inbox`, `send_message` | Inbox and replies | **No.** Absent from the port in v1, so the policy engine cannot allow them. |

**Capability snapshot.** Each connected account has a snapshot per capability:

- Statuses: `available`, `unavailable_permission`, `unavailable_account_type`, `unavailable_platform`,
  `pending_platform_approval`, `rate_limited`, `manual`, `unknown`.
- Only `available` permits an automated action. `unknown` counts as unavailable.
- Refreshed on connect, on any grant change, on a token refresh failure, on a platform deprecation notice, and at least daily.
- A static matrix (per platform and API version) seeds expectations. A probe result always overrides it.
- `manual` routes the action to an `assisted_tasks` row. The user copies the final caption and media, posts natively,
  and records the post URL. The adapter never acts through the UI (connector design §9).

**Media handoff.** Customer media goes to S3 in `ap-south-1` under per-object signed URLs. Meta fetches the file at
publish time, so the URL must stay valid through that window (minutes). R2 is not used for personal or customer media
(ADR-0008). The connector design doc's reference to a signed R2 URL is superseded here.

**Error taxonomy.** Adapters map platform errors into: retryable, rate-limited, terminal, needs-reauth, unknown
(reconcile before retry), permission, and policy (BrandPilot's own refusal, which never reaches the adapter). The
mapping table is versioned with the adapter.

**Webhooks.** Raw body is verified before any parse. Timestamp window is 5 minutes. Raw events are stored with a dedupe
key. The handler returns 200 quickly, and processing happens in a worker. A failed event is retried by the worker, not
by the platform.

## Consequences

- The port is smaller than the connector design doc. The doc must be updated to match this ADR, and its inbox methods move to a v2 ADR.
- Adding LinkedIn or YouTube in v1.1 adds an adapter, not a port change, unless a capability is new.
- Every adapter ships contract tests with recorded fixtures and passes the four checks in connector design §10.
- The UI copy for each capability state comes from the Integrations seat (frontend §7.1), not from the front end.
- The publish kit is built in v1, not deferred. It is the fallback that protects the pilot if Meta access slips (report §6, Option B).

## Revisit triggers

- Meta's current permission and access tier per capability is confirmed (G-A9, week 2), or differs from the matrix.
- Meta's duplicate-container lookup behaviour (G-A3, week 4) changes the port.
- A second platform is added for v1.1, or an inbox scope is approved for v2.
- A platform requires a capability the port does not have, which needs a new ADR, not a silent addition.

## Links

- [Architecture §7 (connector boundary, capability matrix)](../../01-discovery/product/architecture.md)
- [Connector adapter design §2 to §11](../../01-discovery/integrations/connector-adapter-design.md)
- [Platform capability matrix, Table B](../../01-discovery/integrations/platform-capability-matrix.md)
- [App review critical path](../../01-discovery/integrations/app-review-critical-path.md)
- [Discovery report §6 (platforms), §11 (B-03)](../../02-report/DISCOVERY-REPORT.md)
- [Cross-functional review X-05, X-12](../../02-report/CROSS-FUNCTIONAL-REVIEW.md)
- [ADR candidates ADR-005](../../01-discovery/product/adr-candidates.md)
