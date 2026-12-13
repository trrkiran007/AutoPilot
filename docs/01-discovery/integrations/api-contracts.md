# API contracts (/api/v1), seed for OpenAPI

Seat: Backend/AI Engineer #2 (integrations + data). Status date: 2026-12-13.

Labels: **Decided** (blueprint §7 resource families and rules), **Proposed** (this design), **Gap** (open).

This file lists the resources and key endpoints for the integrations and publishing domains. It is a seed for an OpenAPI 3.1 file, not the OpenAPI file itself. Brand, creative and billing endpoints are listed only by resource family.

## 1. Conventions

| Topic | Rule | Status |
|---|---|---|
| Base path | `/api/v1` | Decided (§7) |
| Auth | Bearer access token (OAuth 2.0 / OIDC-compatible session) | Decided (§7) |
| Tenant | Resolved from token and path; never trusted from a body field | Proposed |
| Authorisation | Role per workspace membership; scope checks per action | Decided (§7 role-based) |
| IDs | UUID strings | Proposed |
| Times | RFC 3339, UTC | Proposed |
| Correlation | `X-Correlation-Id` in and out; generated if absent | Decided (§7) |
| Idempotent writes | `Idempotency-Key` header on every POST that creates a job or a post | Proposed |
| Concurrency | `ETag` / `If-Match` on versioned resources (brand profile, content version, policy) | Proposed |
| Long-running work | `202 Accepted` with a job resource and `Location` header (section 4) | Decided (§7) |
| Pagination | Cursor-based: `?limit=` (max 100) and `?cursor=`; response includes `next_cursor` | Proposed |
| Filtering | `?filter[field]=value`, plus `?sort=` | Proposed |
| Error envelope | section 5 | Proposed |
| Versioning | URL major version only. Additive changes within v1. Breaking changes need v2. | Proposed |
| Rate limits | Headers `RateLimit-Limit`, `RateLimit-Remaining`, `RateLimit-Reset` | Proposed; **Gap:** draft IETF RateLimit header fields vs own scheme |

### Roles (Proposed; Owner: Product seat to confirm)

| Role | Scope | Can do (integrations and publishing) |
|---|---|---|
| `tenant_owner` | Tenant | Everything, including billing and connections |
| `workspace_admin` | Workspace | Connections, policies, autonomy mode, emergency pause |
| `approver` | Workspace | Approve and reject content versions |
| `editor` | Workspace | Create and edit content, request approval, schedule after approval |
| `inbox_agent` | Workspace | Read inbox, draft replies, request approval for replies |
| `viewer` | Workspace | Read only |
| `agency_operator` | Client tenant via relationship | Scoped to the relationship's permitted roles |

## 2. Resource list

| Area | Resource | Methods | Path | Auth / role |
|---|---|---|---|---|
| Connections | Social connections | GET, POST, GET one, DELETE | `/social/connections` | `workspace_admin` (write), `viewer` (read) |
| Connections | Connect start (OAuth) | POST | `/social/connections/oauth/start` | `workspace_admin` |
| Connections | OAuth callback | GET | `/social/connections/oauth/callback` | Public; state-bound |
| Connections | Connected accounts | GET, GET one | `/social/accounts` | `viewer` |
| Connections | Capability snapshots | GET (latest and history) | `/social/accounts/{id}/capabilities` | `viewer` |
| Connections | Capability probe | POST (job) | `/social/accounts/{id}/capabilities:probe` | `workspace_admin` |
| Connections | Reauthorise | POST | `/social/connections/{id}:reauthorize` | `workspace_admin` |
| Connections | Disconnect | POST | `/social/connections/{id}:disconnect` | `workspace_admin` |
| Content | Campaigns | GET, POST, PATCH | `/campaigns` | `editor` |
| Content | Content items | GET, POST, GET one, PATCH | `/content-items` | `editor` |
| Content | Content versions | GET, POST (new version) | `/content-items/{id}/versions` | `editor` |
| Content | Media assets | POST (upload link), GET, DELETE | `/assets` | `editor` |
| Approvals | Approval requests | POST, GET, GET one | `/approvals` | `editor` (create), `approver` (decide) |
| Approvals | Approval decision | POST | `/approvals/{id}:approve`, `/approvals/{id}:reject`, `/approvals/{id}:request-changes` | `approver` |
| Approvals | Approval events | GET | `/approval-events` | `viewer` |
| Policies | Policies | GET, POST (new version), GET one | `/policies` | `workspace_admin` |
| Policies | Emergency pause | POST, DELETE | `/policies/pauses` | `workspace_admin` (tenant, workspace, channel, or campaign scope) |
| Publishing | Publish jobs | GET, POST (202), GET one, POST cancel | `/publish-jobs` | `editor` (create after approval), `workspace_admin` (cancel) |
| Publishing | Publish attempts | GET | `/publish-jobs/{id}/attempts` | `viewer` |
| Publishing | Calendar | GET | `/calendar` | `viewer` |
| Publishing | Published posts | GET, GET one | `/published-posts` | `viewer` |
| Publishing | Assisted tasks | GET, POST complete | `/assisted-tasks`, `/assisted-tasks/{id}:complete` | `editor` |
| Inbox | Threads | GET, GET one | `/inbox/threads` | `inbox_agent`, `viewer` |
| Inbox | Messages | GET (in thread) | `/inbox/threads/{id}/messages` | `inbox_agent`, `viewer` |
| Inbox | Reply drafts | POST (generate, 202), GET, PATCH | `/reply-drafts` | `inbox_agent` |
| Inbox | Reply send | POST (202) | `/reply-drafts/{id}:send` | `approver` or policy-permitted autonomy |
| Inbox | Assignments | POST, DELETE | `/inbox/threads/{id}/assignments` | `workspace_admin`, `editor` |
| Insights | Metrics | GET | `/analytics/posts`, `/analytics/accounts` | `viewer` |
| Insights | Reports | POST (202), GET | `/reports` | `viewer` |
| Insights | Trends | GET | `/trends` | `viewer` (out of integrations scope; listed for completeness) |
| Jobs | Job status | GET | `/jobs/{id}` | Creator of job or `viewer` |
| Platform callbacks | Webhooks | POST, GET (handshake) | `/webhooks/{provider}` | Signature-verified; no user auth |
| Audit | Audit events | GET (read only; no write endpoint) | `/audit-events` | `workspace_admin`, `tenant_owner` |
| Usage | Usage events and meters | GET | `/usage` | `tenant_owner`, `workspace_admin` |

Blueprint §7 families that are out of this seat's scope (`/auth`, `/tenants`, `/workspaces`, `/members`, `/agency-clients`, `/brands`, `/brand-profiles`, `/brand-knowledge`, `/brand-rules`) are owned by other seats.

## 3. Key endpoint sketches

### 3.1 Connections

**POST `/api/v1/social/connections/oauth/start`** (Proposed)

Request:
```json
{ "platform": "instagram", "workspace_id": "3f2c...", "login_path": "instagram_login", "requested_scopes": ["instagram_business_basic", "instagram_business_content_publish"] }
```
Response `200`:
```json
{ "authorize_url": "https://...", "state_expires_at": "2026-12-13T10:15:00Z" }
```
Rules: `requested_scopes` must be a subset of the platform's approved scopes in the capability matrix. Requests for unapproved scopes are refused with `422 scope_not_approved` (prevents asking users for permissions the app cannot get).

**GET `/api/v1/social/accounts/{id}/capabilities`** (Proposed; reads the snapshot model in the connector design)

Response `200`:
```json
{
  "account_id": "a1...",
  "platform": "instagram",
  "captured_at": "2026-12-13T09:00:00Z",
  "expires_at": "2026-12-14T09:00:00Z",
  "granted_permissions": ["instagram_business_basic", "instagram_business_content_publish"],
  "capabilities": {
    "publish.image":    { "status": "available" },
    "publish.carousel": { "status": "available", "limit": { "items_max": 20 } },
    "publish.reel":     { "status": "available" },
    "publish.story":    { "status": "available" },
    "comments.read":    { "status": "unavailable_permission", "required": "instagram_business_manage_comments" },
    "comments.reply":   { "status": "unavailable_permission", "required": "instagram_business_manage_comments" },
    "dm.read":          { "status": "unavailable_platform" }
  }
}
```

**POST `/api/v1/social/accounts/{id}/capabilities:probe`** returns `202` with a job (section 4).

### 3.2 Publishing

**POST `/api/v1/publish-jobs`** (Proposed; `202 Accepted`)

Headers: `Idempotency-Key: <client key>` (required). The server also derives its own stable key (connector design §6).

Request:
```json
{
  "content_version_id": "cv_...",
  "targets": [
    { "connected_account_id": "a1...", "format": "reel", "platform_options": { "ai_disclosure": false } }
  ],
  "publish_at": "2026-12-20T05:30:00Z",
  "approval_request_id": "ar_..."
}
```

Response `202`:
```json
{
  "job": {
    "id": "pj_...",
    "state": "queued",
    "targets": [{ "connected_account_id": "a1...", "state": "queued", "publish_job_id": "pj_..." }],
    "links": { "self": "/api/v1/jobs/job_...", "publish_jobs": "/api/v1/publish-jobs/pj_..." }
  }
}
```

Validation (returns `422` before queueing):
- `content_version_id` must be approved (`approval_request` in `approved` state). Policy check runs before queue; a block returns `409 policy_blocked` with a reason code.
- Each target's `format` must be in that account's latest capability snapshot as `available`. Otherwise `409 capability_unavailable`, and the response suggests `assisted` fallback.
- `publish_at` must fall within the workspace's posting windows and not in quiet hours. Otherwise `422 outside_posting_window`.

**GET `/api/v1/publish-jobs/{id}`**: returns state per target: `queued`, `sending`, `published`, `failed_retryable`, `failed_terminal`, `needs_reauth`, `rate_limited`, `unknown_needs_review`, `assisted_pending`, `cancelled`.

**POST `/api/v1/publish-jobs/{id}:cancel`** (Proposed): allowed only while `queued` or `rate_limited`. `409 not_cancellable` once `sending`.

**POST `/api/v1/assisted-tasks/{id}:complete`** (Proposed):
```json
{ "platform_post_url": "https://www.instagram.com/p/...", "completed_at": "2026-12-20T05:40:00Z" }
```
Server validates the URL host against the platform's domain allowlist and that the account handle matches. Response `200` with the created `platform_post` id.

### 3.3 Inbox

**POST `/api/v1/reply-drafts`** (Proposed; `202`): generates a draft for a message or comment. Request: `{ "source_message_id": "msg_...", "intent": "answer_question" }`. The draft is never sent by this call.

**POST `/api/v1/reply-drafts/{id}:send`** (Proposed; `202`): enforces the policy engine and capability check (`comments.reply` or `dm.send`). If the capability is unavailable, returns `409 capability_unavailable` and creates an assisted task for a human to answer in the native app.

### 3.4 Approvals

**POST `/api/v1/approvals`**: `{ "content_version_id": "cv_...", "reviewers": ["user_..."] }` returns `201`.

**POST `/api/v1/approvals/{id}:approve`**: body `{ "note": "...", "version_seen": "cv_..." }`. The `version_seen` must equal the request's version. Otherwise `409 version_changed` (prevents approving text that was edited after review).

### 3.5 Pause

**POST `/api/v1/policies/pauses`** (Proposed):
```json
{ "scope": "channel", "scope_id": "a1...", "reason": "platform incident", "until": null }
```
Scopes: `tenant`, `workspace`, `channel` (connected account), `campaign`. Publishing for pauses in scope stops at the next dispatch point; in-flight `sending` jobs are allowed to finish and reconcile.

## 4. Async job resource

All long-running operations return `202 Accepted` with a `Location` header pointing to `/api/v1/jobs/{id}`.

```json
{
  "id": "job_01J...",
  "kind": "capability_probe",
  "state": "running",
  "progress": { "done": 1, "total": 3 },
  "created_at": "2026-12-13T09:00:00Z",
  "updated_at": "2026-12-13T09:00:04Z",
  "started_at": "2026-12-13T09:00:01Z",
  "finished_at": null,
  "result": null,
  "error": null,
  "links": { "self": "/api/v1/jobs/job_01J..." }
}
```

- `state` values: `queued`, `running`, `succeeded`, `failed`, `cancelled`, `partially_succeeded`.
- `result` is set on `succeeded` and `partially_succeeded`. `error` is set on `failed` and uses the error envelope (section 5).
- Clients poll `GET /jobs/{id}` with exponential backoff. **Proposed:** support `Prefer: wait=10` (a short long-poll, up to 10 seconds). **Gap:** no SSE or WebSocket in v1 scope; decide whether the Command Centre needs push. Owner: frontend seat.
- Jobs are retained for 30 days, then purged. Results needing longer retention are stored on their owning resource.

## 5. Error envelope

```json
{
  "error": {
    "code": "capability_unavailable",
    "message": "This account cannot post reels yet. Post it manually or wait for approval.",
    "category": "conflict",
    "retryable": false,
    "retry_after_seconds": null,
    "correlation_id": "c3d1...",
    "details": {
      "connected_account_id": "a1...",
      "capability": "publish.reel",
      "fallback": "assisted"
    },
    "docs_url": null
  }
}
```

Rules (Proposed):
- `code` is a stable, documented snake_case string. Messages are user-safe and never include tokens, personal data or raw platform payloads.
- `category` in `validation`, `auth`, `forbidden`, `not_found`, `conflict`, `policy`, `rate_limited`, `platform`, `internal`. Mirrors the connector error taxonomy (`retryable`, `terminal`, `needs_reauth`, `unknown`) for platform errors surfaced here.
- `details` is typed per `code`. Platform raw codes appear as `platform_code` only, never raw response bodies.
- `retry_after_seconds` is set for `rate_limited` and retryable platform errors.

Common codes for this area: `validation_failed`, `scope_not_approved`, `policy_blocked`, `approval_required`, `version_changed`, `capability_unavailable`, `outside_posting_window`, `not_cancellable`, `connection_needs_reauth`, `platform_rate_limited`, `platform_rejected`, `paused`, `idempotency_conflict`.

`idempotency_conflict` (`409`) is returned when the same `Idempotency-Key` is reused with a different body.

## 6. Pagination

Request: `GET /api/v1/publish-jobs?limit=25&cursor=eyJ...&filter[state]=queued&sort=-scheduled_for`

Response:
```json
{
  "data": [ { "id": "pj_..." } ],
  "page": { "limit": 25, "next_cursor": "eyJ...", "has_more": true }
}
```

- Cursors are opaque, signed, and tied to the sort key. Changing the filter with the same cursor returns `422`.
- Inbox and metrics endpoints use the same shape.

## 7. Webhook endpoints

| Method | Path | Purpose | Auth |
|---|---|---|---|
| GET | `/webhooks/{provider}` | Subscription handshake / verification challenge | Provider verify token (per platform) |
| POST | `/webhooks/{provider}` | Receive events | Provider signature on raw body; timestamp tolerance; dedupe |

Rules (Decided §7; mechanics Proposed in connector design §8):
- `{provider}` is an allowlist (`meta`, `linkedin`, `youtube`, `whatsapp`, and later others). Unknown providers `404`.
- Response is `200` on accepted (including duplicates). `401` on bad signature. `400` on malformed body after verification. No response body content that echoes the event.
- The endpoint never calls the platform and never runs domain logic inline.
- The webhook body is not logged. Logs record `provider`, `dedupe_key`, `status` and `correlation_id`.

Platform-facing webhook URLs are per environment. Each webhook subscription is a resource in the admin API:

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/v1/social/connections/{id}/webhook-subscriptions` | List subscriptions and health |
| POST | `/api/v1/social/connections/{id}/webhook-subscriptions:resubscribe` | Re-subscribe after failure (202) |

## 8. OpenAPI seed notes

- Use OpenAPI 3.1 with a `components/schemas/Error` matching section 5, and a shared `components/parameters/IdempotencyKey`.
- Model the `202` job response as a reusable `JobAccepted` schema, referenced by every async endpoint.
- `security`: `bearerAuth` on all `/api/v1` paths except OAuth callback and webhooks, which declare `security: []` and document their own verification.
- Generate typed client contracts from this file (blueprint §7). **Gap:** client language and tool, owner: frontend seat.
- Contract tests (blueprint §16) run against the OpenAPI file: every documented `code` is exercised once.

## 9. Open items

| # | Item | Owner | Status |
|---|---|---|---|
| A1 | Final role names and permission matrix | Product seat | Proposed |
| A2 | Push (SSE/WebSocket) for Command Centre | Frontend seat | Gap |
| A3 | Rate-limit header scheme | Architect seat | Gap |
| A4 | Whether `/policies/pauses` is a separate resource or a field on workspace/channel | Architect seat | Proposed as separate |
| A5 | Versioned content: whether `version_seen` is a version ID or a content hash | Backend | Proposed: version ID plus hash in response |

## 10. Sources

Platform facts that shape these contracts (capabilities, scope names, token lifetimes, rate limits) are sourced in `platform-capability-matrix.md`, checked 2026-12-13. Contracts here are design decisions, not platform facts.
