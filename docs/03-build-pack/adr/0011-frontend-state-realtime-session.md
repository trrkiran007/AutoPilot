# ADR-0011: Frontend state, real-time updates and session

- **Status:** Proposed. The stack (React, TypeScript strict, Tailwind, shadcn) is Decided (blueprint §5, report §8). The
  state, real-time, session and workspace-switch design is Proposed.
- **Date:** 2026-12-13
- **Owner:** Frontend lead (FE #1 owns features and `packages/ui`; FE #2 owns `platform/*`).

## Context

The app is a logged-in, multi-scope workspace. Scope is a workspace; agency client scope comes in v1.1 (ADR-0009). Job
status, approvals and connection health change while a user watches. The most serious front-end risk is showing one
scope's data in another (frontend §5). Phones are a primary surface for approvals (report §8).

## Decision drivers

1. No tenant data leaks across a workspace switch, through the cache, a stream or a draft.
2. Approve, publish, pause and policy changes are never shown as done before the server confirms.
3. Mobile approval works on a phone on a weak network.
4. Session works with live updates and needs no tokens in JavaScript storage.
5. Small front-end team (two engineers, plus a contractor from week 5 per report §9).

## Options considered

### State

- **A. TanStack Query v5 for all server state, Zustand for UI-only state (chosen).** Caching, invalidation, polling, and
  scope-keyed cache fit the rules. Zustand holds panel and tab state only.
- **B. SWR.** Weaker mutation and invalidation model.
- **C. Global store with a scope selector.** Easy to leak across scopes. Rejected.

### Real-time

- **A. Server-Sent Events for server-to-browser events, with polling fallback (chosen).** One-way is enough. SSE is plain
  HTTP and works through CloudFront and the ALB with `Last-Event-ID` replay. `EventSource` uses the cookie session.
- **B. WebSocket.** A second lifecycle, sticky routing and a custom reconnect protocol, with no v1 benefit. Needed only for
  co-editing or inbox presence, neither in v1.
- **C. Polling only.** Simplest, but the approval and publish timelines need faster updates. Kept as the fallback.

### Session

- **A. HttpOnly, Secure, SameSite cookie session with a CSRF header on unsafe methods (chosen).** No tokens in JS storage.
- **B. Bearer tokens in memory.** Breaks `EventSource` auth and reloads. Rejected.

### Workspace in the URL

- **A. `/w/:workspaceSlug/...`, scope derived from the URL and `/me` memberships, cache reset on switch (chosen).**
- **B. Global scope store.** Rejected (see state, option C).

## Decision

**State and data.**
- TanStack Query v5 with a scope object in every key: `['scope', tenantId, workspaceId, ...]`. A key built without scope is a lint error.
- Query per resource, with stale and refetch values from frontend §3.2 (for example calendar `staleTime 0` with SSE
  invalidation; analytics five minutes).
- **No optimistic updates** for approve, reject, publish, schedule, retry, pause, autonomy or policy changes. These wait for
  the server. Optimistic updates are allowed only for low-risk UI state (pinning, filters).
- Every create or publish sends an `Idempotency-Key`, generated once per user intent and reused on retry (ADR-0006).
- Editor drafts are local, keyed by `(scope, itemId)`. Save sends the version it started from. A conflict shows a banner, never a silent overwrite.

**Workspace switch.** Derived from the URL, never stored separately. On switch: cancel in-flight requests for the old scope,
remove (not stale-mark) old-scope queries, close the old SSE stream and open one for the new workspace, reset drafts for the
old scope. No persisted cache (`persistQueryClient` is not used). Logout clears the cache, drafts and session storage and
broadcasts to other tabs.

**Real-time.**
- One stream per workspace per browser. One tab holds a Web Lock (`brandpilot-events-<workspaceId>`) and forwards events to
  other tabs by BroadcastChannel, tagged with the scope ID; receiving tabs ignore other scopes.
- Event endpoint `GET /api/v1/events?workspace=<slug>` (Gap G-FE-01, not yet in the blueprint OpenAPI).
- Events carry a `version`; a stale version is ignored. Complete resources are written directly, and others invalidate the scoped key.
- Failure: reconnect with backoff (1 s, 2 s, 4 s, capped at 30 s) and `Last-Event-ID`. Three failures in 60 s switches to polling
  (2 s backing off to 30 s) and shows "Updates may be delayed". Offline shows a banner.
- Mutations never wait for an event.

**Session and security.** Session cookie is HttpOnly, Secure, SameSite=Lax (security doc §2). Frames are refused
(`frame-ancestors 'none'`). Untrusted text (comments, drafts, brand content) renders as text only; no `dangerouslySetInnerHTML`.

**Media.** Signed S3 URLs expire at about 10 minutes (Proposed) and are stored with their expiry. They are re-signed, never reused across scopes.

**Shape.** Vite SPA for the logged-in app, with a separate marketing site. Typed API client from OpenAPI (ADR-0017). Responsive
web in v1, with approval screens designed for a phone first. Native apps are a later decision.

**Testing.** Playwright canary test: log in as a user with two workspaces, open an item in A, switch to B, and assert A's strings
are absent from the DOM and from every network response read in B.

## Consequences

- Every query key needs scope, which is enforced by lint. A reviewer must check new query keys.
- Live-update behaviour is a shared component, so FE #2 must finish the realtime client before the calendar uses it (fe-work-breakdown §3).
- Polling fallback costs more load in a degraded state. Measure it in the soak tests (report §5, weeks 9 and 13).
- CloudFront's behaviour with a long-lived streaming response is unverified (Gap for DevOps). If it fails, polling becomes the default.
- The mobile-first approval flow depends on this client and the external approver link (ADR-0018).

## Revisit triggers

- CloudFront or the ALB cannot hold SSE streams reliably (verified in staging). Make polling the default and drop SSE from v1.
- Inbox or co-editing is scheduled (v2), which may need WebSocket.
- A native app is decided.
- Any cross-scope leak found by the canary test or in pilot. That is a stop condition (report §5).

## Links

- [Frontend architecture §0 to §10](../../01-discovery/frontend/frontend-architecture.md)
- [Security and compliance §2 (sessions), §9 (checklist)](../../01-discovery/devops/security-and-compliance.md)
- [Architecture §6.2 (tenancy), §12 (containers)](../../01-discovery/product/architecture.md)
- [Discovery report §8 (frontend row), §9](../../02-report/DISCOVERY-REPORT.md)
- [Cross-functional review X-05 (inbox deferred), X-07](../../02-report/CROSS-FUNCTIONAL-REVIEW.md)
- [ADR candidates ADR-013](../../01-discovery/product/adr-candidates.md)
