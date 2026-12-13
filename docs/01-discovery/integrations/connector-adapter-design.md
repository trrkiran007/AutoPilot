# Connector adapter design

Seat: Backend/AI Engineer #2 (integrations + data). Status date: 2026-12-13.

Labels: **Decided** (blueprint §5, §6, §7, §11, §14), **Proposed** (this design), **Gap** (open question with owner).

Language choice is not settled here. The blueprint picks FastAPI (§5). The brief notes that other BlueMount products use NestJS. The interface below is written as Python `Protocol`s, with types shown in Python. **Gap:** Architect seat decides the language. The shape transfers directly to TypeScript interfaces.

Platform facts referenced below are in `platform-capability-matrix.md`. This file does not restate them.

---

## 1. Principles

1. **Capabilities, not assumptions.** Every adapter reports what it can do for a given connected account, and the product gates actions on that report (Decided: §11, "show users exactly which capabilities are available").
2. **The adapter is the only code that knows platform specifics.** Publishing, policy and UI call the port. No platform name appears outside `adapters/<platform>/`.
3. **Adapters never make product decisions.** They do not decide approval, autonomy or content policy. The policy engine (§4 of blueprint) decides; the adapter executes or reports.
4. **Fail closed.** If a capability is unknown, it is treated as unavailable.
5. **Every outbound call is recorded** with correlation ID, tenant, connection, idempotency key and platform response code, without tokens or personal data.

## 2. Adapter interface

```python
# ports/social_connector.py  (Proposed)
from typing import Protocol, Literal, Sequence
from dataclasses import dataclass
from datetime import datetime

Platform = Literal["instagram", "facebook_page", "linkedin_org", "linkedin_member",
                   "youtube", "whatsapp", "x", "gbp", "pinterest", "threads"]

class SocialConnector(Protocol):
    platform: Platform

    # 1. capabilities
    async def discover_capabilities(self, conn: "ConnectionRef") -> "CapabilitySnapshot": ...

    # 2. publish (idempotent by key; see section 6)
    async def publish(self, conn: "ConnectionRef", req: "PublishRequest") -> "PublishResult": ...

    # 3. status of a previously submitted publish
    async def get_publish_status(self, conn: "ConnectionRef", ref: "PlatformPostRef") -> "PublishStatus": ...

    # 4. metrics
    async def fetch_metrics(self, conn: "ConnectionRef", ref: "PlatformPostRef",
                            window: "MetricWindow") -> "MetricBatch": ...

    # 5. inbound items (poll fallback when webhooks are unavailable)
    async def fetch_comments(self, conn: "ConnectionRef", ref: "PlatformPostRef",
                             cursor: str | None) -> "Page[InboundItem]": ...
    async def fetch_messages(self, conn: "ConnectionRef", cursor: str | None) -> "Page[InboundItem]": ...

    # 6. outbound reply (requires policy approval before this is called)
    async def reply(self, conn: "ConnectionRef", target: "ReplyTarget", req: "ReplyRequest") -> "ReplyResult": ...

    # 7. webhooks
    def verify_webhook(self, headers: dict, raw_body: bytes) -> "VerifyOutcome": ...
    def parse_webhook(self, raw_body: bytes) -> Sequence["NormalisedEvent"]: ...

    # 8. token lifecycle
    async def refresh_token(self, conn: "ConnectionRef") -> "TokenRefreshResult": ...
```

Supporting types (Proposed, summarised):

| Type | Key fields |
|---|---|
| `ConnectionRef` | `tenant_id`, `connection_id`, `platform`, `external_account_id`, `vault_ref` (never the token), `capability_snapshot_id` |
| `PublishRequest` | `idempotency_key`, `content_item_version_id`, `media_refs[]` (signed R2 URL or upload handle), `caption`, `format` (`image`, `carousel`, `video`, `reel`, `story`, `text`), `publish_at` (optional), `platform_options` (e.g. alt text, AI disclosure flag) |
| `PublishResult` | `status` (`accepted`, `published`, `rejected`, `unknown`), `platform_post_ref`, `platform_code`, `retry_after` |
| `CapabilitySnapshot` | see section 3 |
| `MetricBatch` | `platform_post_ref`, `metrics: {name: value}`, `as_of`, `source_latency`, `metric_definition_version` |
| `NormalisedEvent` | `event_type`, `external_event_id`, `external_account_id`, `occurred_at`, `payload_ref`, `dedupe_key` |

## 3. Capability snapshot model

A capability is the answer to "can this connection do X right now, under which permissions, with which limits?"

```
capability_snapshots
  id, tenant_id, connection_id, platform
  captured_at, expires_at
  source                         -- 'platform_probe' | 'permission_grant' | 'manual_admin' | 'static_matrix'
  adapter_version, platform_api_version
  granted_permissions[]          -- exact scope names as returned by the platform
  account_type                   -- e.g. 'business', 'creator', 'org_page', 'channel'
  capabilities jsonb             -- { "publish.image": {"status": "available", "limit": {...}}, ... }
  unknown_reason                 -- set when a probe failed
```

Rules (Proposed):

- Capability status values: `available`, `unavailable_permission`, `unavailable_account_type`, `unavailable_platform`, `pending_review`, `rate_limited`, `unknown`.
- Only `available` allows the policy engine to permit an automated action. `unknown` is treated as `unavailable`.
- A snapshot is refreshed on: connect, every grant change, token refresh failure, a platform deprecation notice, and at least daily.
- The UI reads the latest snapshot. Users see "Posts to Instagram: available. Replies to comments: not yet approved (Assisted)."
- A static matrix per platform and API version (from `platform-capability-matrix.md`) seeds expected capabilities. A probe result always overrides it.

## 4. Error taxonomy

| Class | Meaning | Examples (platform-agnostic) | Handling |
|---|---|---|---|
| **Retryable** | Transient. Retry with backoff and jitter, bounded attempts. | 5xx, timeouts, connection reset, platform rate-limit with `retry_after` | Retry in the publish worker. After max attempts, move to dead letter and alert. |
| **Rate-limited** | Retryable, but budget-aware. | Platform quota or per-account cap reached | Pause that connection's queue until the window resets. Do not retry sooner. Surface in UI as "Waiting for platform limit." |
| **Terminal** | The request will never succeed as sent. | Content rejected by platform policy, unsupported media format, caption too long, unsupported format for account type | Mark the publish job `failed_terminal`. Do not retry. Show the platform message to the reviewer. Create a human task. |
| **Needs re-auth** | Credentials are no longer valid. | Token revoked, expired refresh token, permission removed, user removed from the page | Mark the connection `needs_reauth`. Pause all jobs for that connection. Notify the account owner. Do not retry until a new grant. |
| **Unknown** | The outcome is not known. The publish may or may not have happened. | Timeout after the request was sent, 5xx after a publish call | **Reconcile before retrying** (section 6). Never blind-retry a publish. |
| **Permission** | Capability is not granted. | Platform returns a permission error for an action | Update the capability snapshot to `unavailable_permission`. Route the action to assisted fallback. Not a retry. |
| **Policy** | BrandPilot's own refusal. | Quiet hours, approval missing, brand check failed | Not a platform error. The policy engine blocks before the adapter is called. |

Each platform adapter maps its own error codes into these classes in one table per adapter. The mapping table is versioned with the adapter.

## 5. Token handling

- Tokens are stored in the token vault only. Ordinary tables hold `vault_ref`, expiry, scope list, and last refresh result.
- `refresh_token` is called by a scheduled job at a fixed margin before expiry (for Meta long-lived tokens, the 60-day lifetime in the capability matrix; margin is Proposed at 7 days).
- Refresh failure with a revoked or invalid grant is `needs_reauth`, not a retry.
- Refresh is single-flight per connection: a lock keyed on `connection_id` in Redis, so two workers never refresh at once.
- **Gap:** YouTube refresh-token behaviour in unverified or Testing mode was not verified. Owner: integration lead. Close by reading Google's OAuth refresh-token expiry rules before the YouTube adapter is built.

## 6. Publish idempotency (no duplicate posts)

Blueprint §6 and §17 require this. Proposed design:

1. **Stable job key.** `publish_job.idempotency_key = hash(tenant_id, content_item_id, content_item_version_id, connection_id, scheduled_slot)`. The same approved version to the same connection in the same slot has one key. Re-approval of a new version gets a new key.
2. **Record the intent before the call.** `publish_attempts` row is written `status = 'sending'` before the adapter is called.
3. **Pass the key to the platform** where it supports one. Where it does not, rely on step 4.
4. **Reconcile before retry.** If the outcome is unknown, the reconciler looks for the post on the platform (by caption hash, media hash, time window, and the platform's list endpoint) before the job is re-sent. If found, record `published` with the platform ref. If not found after the reconcile window, mark `unknown_needs_review` and create a human task. Never auto-retry an unknown publish without this check.
5. **Unique constraint** in PostgreSQL on `(connection_id, idempotency_key)` for `platform_posts`, so the database refuses a second row even if the worker misbehaves.

**Gap:** which platforms honour a client-supplied idempotency key. Not verified in this pass. Owner: integration lead. Until verified, assume none.

## 7. Reconciliation job

- Runs every 15 minutes for publish attempts in `sending` or `unknown` state older than 5 minutes.
- Runs daily for `platform_posts` in `published` state: refetch status and compare. Detects posts deleted on the platform, edited on the platform, or failed after publish.
- Runs on every connection refresh: detects accounts removed from a page or workspace.
- Output: `reconciliation_events` table (tenant-scoped), with `result` in `{matched, missing_on_platform, drift, resolved, needs_human}`.
- Metrics: count of unknown outcomes, reconciliation latency, count of duplicates prevented (unique-constraint hits).

## 8. Webhook ingestion

Blueprint §7 requires signature verification, replay defence and idempotent processing. Proposed pipeline:

```
POST /webhooks/{provider}
  1. Read raw body (no JSON parse before verify)
  2. Look up provider adapter; verify signature with adapter.verify_webhook(headers, raw_body)
       - reject 401 on bad signature; log without body
  3. Replay check: timestamp in header within tolerance (Proposed: 5 minutes); reject if outside
  4. Store raw payload in webhook_events (encrypted at rest; retention per data model file)
       - status = 'received'; dedupe_key = provider event ID or hash(raw_body)
       - unique (provider, dedupe_key) -> duplicate returns 200 and stops
  5. Acknowledge quickly with 200 (platforms retry on slow or non-2xx responses)
  6. Enqueue processing job with webhook_event_id
  7. Worker: parse_webhook -> normalised events -> apply to domain (inbox, status, metrics)
       - each domain write is idempotent on external_event_id
       - marks webhook_events.status = 'processed' or 'failed' with error class
```

Rules:
- Verification uses the platform's documented method. Meta uses a signed header on the raw body. **Gap:** exact header and algorithm for each platform, to be read from each platform's webhook page before the adapter is built.
- Subscription handshake (verify token challenge) is a separate GET handler on the same route. **Gap:** confirm per platform.
- Webhook processing never calls the platform synchronously in the request path.
- A failed webhook is retried by the worker, not by the platform. After the max count, it goes to dead letter.

## 9. Assisted and manual fallback flow

Blueprint §11 requires a fallback when an API cannot perform an action. Proposed flow:

```
Action requested (e.g. publish to LinkedIn, reply to Instagram comment)
  |
  v
Policy engine: is the action permitted for this channel + autonomy mode?
  |-- no  -> blocked; audit event; human sees reason
  v
Capability check (latest snapshot)
  |-- available   -> adapter executes (sections 2 to 7)
  |-- unavailable -> assisted fallback
  v
Assisted fallback
  1. Create `assisted_tasks` row: tenant, connection, platform, action, approved payload (version-pinned), due time, owner
  2. Show in Approvals / Inbox as "Post manually on LinkedIn" with copy, media download, and a deep link to the page's publish screen
  3. Human performs the action in the native app
  4. Human records completion: pastes the platform URL or post ID (validated format) and confirms
  5. System creates platform_posts row with source = 'assisted', no automated metrics unless later connected
  6. Audit event: who completed, when, which URL
```

Rules (Proposed):
- The assisted path never performs a platform action on a human's behalf through UI automation or scraping. This follows the AdPilot lesson in the brief and blueprint §2.
- The deep link is built from the stored connection's account ID. It is shown only after a link-safety check. (The link is a plain URL to the platform's own domain; no tokens in the URL, per the privacy rules.)
- Assisted posts are tracked in the same `platform_posts` table with `source = 'assisted'`, so analytics can tell automated from manual results.
- Escalation: an assisted task unresolved after its due time goes to the workspace admin.

## 10. Adapter contract tests

Required by blueprint §16 (contract tests for integrations). Proposed:

- Recorded (VCR-style) fixtures for each platform endpoint, refreshed on each platform API version change.
- Each adapter must pass: capability discovery returns a snapshot; publish is idempotent on repeat with the same key (against a fake that enforces it); webhook verify rejects a tampered body and an old timestamp; error mapping covers every documented class.
- A sandbox or test account per platform in CI where the platform allows it. **Gap:** which platforms offer usable sandboxes for publish. Owner: QA engineer.

## 11. Open items

| # | Item | Owner | How to close |
|---|---|---|---|
| G1 | Language for the adapter layer (Python vs TypeScript) | Architect seat | Decision record |
| G2 | Per-platform webhook signature and handshake details | Integration lead | Read each platform's webhook page before each adapter |
| G3 | Which platforms honour idempotency keys | Integration lead | Read publish reference pages; test |
| G4 | YouTube refresh-token rules in Testing mode | Integration lead | Google OAuth docs |
| G5 | Instagram publish rate limit (100 vs 50) | Integration lead | Read `content_publishing_limit` at runtime; confirm figure |
| G6 | Platform token lifetimes for Facebook Page tokens and WhatsApp system user tokens | Integration lead | Platform token pages |

## 12. Sources

Checked 2026-12-13. Platform sources listed in `platform-capability-matrix.md`. Design items above are Proposed unless marked Decided.
