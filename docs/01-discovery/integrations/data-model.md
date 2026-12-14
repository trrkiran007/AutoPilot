# Data model (integrations and publishing focus)

Seat: Backend/AI Engineer #2 (integrations + data). Status date: 2026-12-13.

Labels: **Decided** (blueprint §6 and the brief), **Proposed** (this design), **Gap** (open, with owner).

This refines blueprint §6. It does not cover brand, creative or billing tables in full. Those belong to other seats. Where those domains touch publishing, the link is shown.

## 1. Global rules

| Rule | Status | Detail |
|---|---|---|
| Every tenant-scoped row has `tenant_id uuid NOT NULL` | Decided (§6) | Indexed as the leading column of every common lookup index. |
| Primary keys are UUIDv7 (time-sortable) | Proposed | Helps index locality on large tables. **Gap:** confirm the Postgres extension or app-side generator. |
| Timestamps are `timestamptz`, UTC | Proposed | |
| Soft delete only where the blueprint asks for it. Audit and publish records are never deleted by application code. | Proposed | Deletion for data-subject requests is a separate job (section 7). |
| Versioned records use `(id, version)` with a `current_version_id` pointer on the parent | Decided (§6) | Applies to brand profiles, policies, prompts, content. |
| Secrets are never stored in ordinary tables | Decided (§6) | Only `vault_ref`. |

## 2. Tenant isolation and RLS

**Proposed approach.** Two layers, both on from day one:

1. **Application layer.** Every repository call takes a `TenantContext`. No query runs without a tenant filter. A lint or test checks this.
2. **PostgreSQL RLS.** Each tenant-scoped table has:

```sql
ALTER TABLE publish_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE publish_jobs FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON publish_jobs
  USING (tenant_id = current_setting('app.tenant_id', true)::uuid)
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid);
```

- The API sets `SET LOCAL app.tenant_id` per transaction from the authenticated session. Workers set it from the job payload. *(Superseded by ADR-0003 rule 4 and BP-SCHEMA-B15 §2.12: workers bind through the claim functions; `app.tenant_id` is ignored for workers.)*
- Agency-client access (one user, many client workspaces) is modelled as membership rows, not a shared tenant. RLS uses a `tenant_id` of the client workspace owner. **Decision needed:** whether an agency's client is a separate tenant or a workspace within the agency tenant. Blueprint §6 lists `agency_client_relationships` but does not settle it. Recommendation: separate tenant per client organisation, with an agency relationship row granting scoped membership. This keeps client data isolation provable.
- Cross-tenant tests in CI (blueprint §14): create two tenants, attempt each read and write as the other, expect zero rows or a denial.
- **Gap:** whether the managed Postgres service in the chosen cloud supports `FORCE ROW LEVEL SECURITY` and connection pooling with `SET LOCAL` (PgBouncer transaction mode). Owner: DevOps seat.

## 3. ERD (Mermaid)

Core entities for publishing, connections, approvals, inbox, metrics and audit. Brand, creative and billing entities are shown as stubs only.

```mermaid
erDiagram
    TENANTS ||--o{ WORKSPACES : owns
    TENANTS ||--o{ MEMBERSHIPS : has
    USERS ||--o{ MEMBERSHIPS : holds
    WORKSPACES ||--o{ MEMBERSHIPS : scopes
    TENANTS ||--o{ AGENCY_CLIENT_RELATIONSHIPS : "agency side"
    TENANTS ||--o{ AGENCY_CLIENT_RELATIONSHIPS : "client side"

    WORKSPACES ||--o{ SOCIAL_CONNECTIONS : connects
    SOCIAL_CONNECTIONS ||--o{ CONNECTED_ACCOUNTS : exposes
    CONNECTED_ACCOUNTS ||--o{ CAPABILITY_SNAPSHOTS : "probed as"
    CONNECTED_ACCOUNTS ||--o{ PLATFORM_PERMISSIONS : "granted"
    SOCIAL_CONNECTIONS ||--|| TOKEN_VAULT_REFS : "secret held in vault"
    SOCIAL_CONNECTIONS ||--o{ WEBHOOK_SUBSCRIPTIONS : "subscribed"

    WORKSPACES ||--o{ CAMPAIGNS : runs
    CAMPAIGNS ||--o{ CONTENT_ITEMS : contains
    CONTENT_ITEMS ||--o{ CONTENT_VERSIONS : "versioned as"
    CONTENT_VERSIONS ||--o{ MEDIA_ASSET_LINKS : uses
    MEDIA_ASSETS ||--o{ MEDIA_ASSET_LINKS : "linked to"
    MEDIA_ASSETS ||--o{ ASSET_VARIANTS : "variant of"

    CONTENT_VERSIONS ||--o{ APPROVAL_REQUESTS : "submitted for"
    APPROVAL_REQUESTS ||--o{ APPROVAL_EVENTS : logs
    CONTENT_VERSIONS ||--o{ PUBLISH_JOBS : "scheduled as"
    CONNECTED_ACCOUNTS ||--o{ PUBLISH_JOBS : "target of"
    POLICY_RULES ||--o{ POLICY_DECISIONS : decides
    PUBLISH_JOBS ||--o{ POLICY_DECISIONS : "checked by"

    PUBLISH_JOBS ||--o{ PUBLISH_ATTEMPTS : "tried as"
    PUBLISH_JOBS ||--o| PLATFORM_POSTS : "produces"
    PUBLISH_JOBS ||--o| ASSISTED_TASKS : "falls back to"
    PLATFORM_POSTS ||--o{ POST_METRICS : measured
    PLATFORM_POSTS ||--o{ COMMENTS : receives
    PLATFORM_POSTS ||--o{ RECONCILIATION_EVENTS : "checked by"

    CONNECTED_ACCOUNTS ||--o{ INBOX_THREADS : "receives"
    INBOX_THREADS ||--o{ MESSAGES : contains
    COMMENTS }o--|| INBOX_THREADS : "may open"
    MESSAGES ||--o{ REPLY_DRAFTS : "answered by"
    REPLY_DRAFTS ||--o{ ESCALATION_EVENTS : "may escalate"

    WEBHOOK_EVENTS }o--|| SOCIAL_CONNECTIONS : "from"
    TENANTS ||--o{ AUDIT_EVENTS : "records"
    TENANTS ||--o{ USAGE_EVENTS : meters

    TENANTS {
        uuid id PK
        uuid tenant_id "same as id; for uniform RLS"
        text name
        text status
        timestamptz created_at
    }
    WORKSPACES {
        uuid id PK
        uuid tenant_id FK
        text name
        text autonomy_mode "copilot | assisted | controlled"
        jsonb quiet_hours
        timestamptz created_at
    }
    USERS {
        uuid id PK
        text email_hash
        text email_ciphertext
        text status
    }
    MEMBERSHIPS {
        uuid id PK
        uuid tenant_id FK
        uuid user_id FK
        uuid workspace_id FK
        text role
        timestamptz created_at
    }
    AGENCY_CLIENT_RELATIONSHIPS {
        uuid id PK
        uuid agency_tenant_id FK
        uuid client_tenant_id FK
        text scope
        timestamptz granted_at
        timestamptz revoked_at
    }
    SOCIAL_CONNECTIONS {
        uuid id PK
        uuid tenant_id FK
        uuid workspace_id FK
        text platform
        text status "active | needs_reauth | paused | revoked"
        uuid vault_ref_id FK
        timestamptz connected_at
        int version
    }
    CONNECTED_ACCOUNTS {
        uuid id PK
        uuid tenant_id FK
        uuid connection_id FK
        text external_account_id
        text account_type
        text display_name
        int version
    }
    PLATFORM_PERMISSIONS {
        uuid id PK
        uuid tenant_id FK
        uuid connected_account_id FK
        text scope_name
        text grant_status
        timestamptz granted_at
        timestamptz expires_at
    }
    TOKEN_VAULT_REFS {
        uuid id PK
        uuid tenant_id FK
        text vault_path
        text token_kind
        timestamptz expires_at
        timestamptz last_refreshed_at
        text last_refresh_result
    }
    CAPABILITY_SNAPSHOTS {
        uuid id PK
        uuid tenant_id FK
        uuid connected_account_id FK
        text platform
        jsonb capabilities
        jsonb granted_permissions
        text source
        timestamptz captured_at
        timestamptz expires_at
    }
    WEBHOOK_SUBSCRIPTIONS {
        uuid id PK
        uuid tenant_id FK
        uuid connection_id FK
        text platform
        text status
        timestamptz subscribed_at
    }
    CAMPAIGNS {
        uuid id PK
        uuid tenant_id FK
        uuid workspace_id FK
        text name
        date starts_on
        date ends_on
    }
    CONTENT_ITEMS {
        uuid id PK
        uuid tenant_id FK
        uuid campaign_id FK
        text content_type
        uuid current_version_id FK
        text status
    }
    CONTENT_VERSIONS {
        uuid id PK
        uuid tenant_id FK
        uuid content_item_id FK
        int version
        text caption
        jsonb platform_variants
        text content_hash
        text created_by_kind "human | agent"
        uuid created_by_ref
        timestamptz created_at
    }
    MEDIA_ASSETS {
        uuid id PK
        uuid tenant_id FK
        text r2_key
        text mime_type
        text sha256
        bigint size_bytes
        text retention_class
    }
    MEDIA_ASSET_LINKS {
        uuid id PK
        uuid tenant_id FK
        uuid content_version_id FK
        uuid media_asset_id FK
        int position
    }
    ASSET_VARIANTS {
        uuid id PK
        uuid tenant_id FK
        uuid media_asset_id FK
        text platform
        text format
        text r2_key
    }
    APPROVAL_REQUESTS {
        uuid id PK
        uuid tenant_id FK
        uuid content_version_id FK
        text status
        uuid requested_by
        timestamptz requested_at
    }
    APPROVAL_EVENTS {
        uuid id PK
        uuid tenant_id FK
        uuid approval_request_id FK
        text action
        uuid actor_id
        text note
        timestamptz occurred_at
    }
    POLICY_RULES {
        uuid id PK
        uuid tenant_id FK
        text rule_key
        int version
        jsonb definition
        timestamptz effective_from
    }
    POLICY_DECISIONS {
        uuid id PK
        uuid tenant_id FK
        uuid publish_job_id FK
        uuid policy_rule_id FK
        text decision "allow | block | require_approval | escalate"
        text reason_code
        timestamptz decided_at
    }
    PUBLISH_JOBS {
        uuid id PK
        uuid tenant_id FK
        uuid content_version_id FK
        uuid connected_account_id FK
        text idempotency_key
        text state
        timestamptz scheduled_for
        int attempt_count
    }
    PUBLISH_ATTEMPTS {
        uuid id PK
        uuid tenant_id FK
        uuid publish_job_id FK
        text status "sending | accepted | published | failed | unknown"
        text error_class
        text platform_code
        timestamptz started_at
        timestamptz finished_at
    }
    PLATFORM_POSTS {
        uuid id PK
        uuid tenant_id FK
        uuid publish_job_id FK
        uuid connected_account_id FK
        text platform_post_ref
        text source "automated | assisted"
        text state "live | deleted_on_platform | edited_on_platform | failed"
        timestamptz published_at
    }
    POST_METRICS {
        uuid id PK
        uuid tenant_id FK
        uuid platform_post_id FK
        text metric_name
        numeric value
        timestamptz as_of
        date partition_day
    }
    ASSISTED_TASKS {
        uuid id PK
        uuid tenant_id FK
        uuid publish_job_id FK
        text platform
        text action
        text state
        timestamptz due_at
        uuid assignee_id
    }
    RECONCILIATION_EVENTS {
        uuid id PK
        uuid tenant_id FK
        uuid platform_post_id FK
        text result
        timestamptz checked_at
    }
    INBOX_THREADS {
        uuid id PK
        uuid tenant_id FK
        uuid connected_account_id FK
        text platform
        text external_thread_id
        text status
        uuid assignee_id
    }
    MESSAGES {
        uuid id PK
        uuid tenant_id FK
        uuid inbox_thread_id FK
        text external_message_id
        text direction "in | out"
        text body_ciphertext
        timestamptz received_at
        timestamptz retain_until
    }
    COMMENTS {
        uuid id PK
        uuid tenant_id FK
        uuid platform_post_id FK
        uuid inbox_thread_id FK
        text external_comment_id
        text author_ref_hash
        text body_ciphertext
        timestamptz received_at
        timestamptz retain_until
    }
    REPLY_DRAFTS {
        uuid id PK
        uuid tenant_id FK
        uuid source_message_id FK
        text body
        text generated_by "agent | human"
        numeric confidence
        text state
    }
    ESCALATION_EVENTS {
        uuid id PK
        uuid tenant_id FK
        uuid reply_draft_id FK
        text reason_code
        timestamptz created_at
    }
    WEBHOOK_EVENTS {
        uuid id PK
        uuid tenant_id FK
        uuid connection_id FK
        text platform
        text dedupe_key
        text status
        bytea payload_ciphertext
        timestamptz received_at
        timestamptz payload_purge_at
    }
    AUDIT_EVENTS {
        uuid id PK
        uuid tenant_id FK
        text actor_kind "user | agent | system"
        uuid actor_ref
        text event_type
        text entity_type
        uuid entity_id
        jsonb detail
        timestamptz occurred_at
    }
    USAGE_EVENTS {
        uuid id PK
        uuid tenant_id FK
        text meter
        numeric quantity
        timestamptz occurred_at
        date partition_day
    }
```

Notes on the ERD:
- `AUDIT_EVENTS` has no update or delete grant for the application role. Enforced with `REVOKE UPDATE, DELETE` and a trigger. (Proposed; blueprint §4 requires immutability.)
- Brand entities (`brands`, `brand_profiles`, `brand_voice_versions`, `knowledge_chunks` with pgvector), creative briefs, billing (`subscriptions`, `invoices`, `plan_entitlements`) are out of scope here. Only the link points are shown. **Gap:** owner is the Brand and Billing seats.
- `CONTENT_VERSIONS` is the unit that gets approved and published. Publishing never points to a mutable content row. This closes the "approved text changed after approval" hole.

## 4. Key uniqueness and idempotency constraints

| Table | Constraint | Purpose |
|---|---|---|
| `publish_jobs` | `UNIQUE (tenant_id, connected_account_id, idempotency_key)` | Stops duplicate publish jobs (connector design §6) |
| `platform_posts` | `UNIQUE (connected_account_id, platform_post_ref)` where ref not null | Stops a platform post being recorded twice |
| `webhook_events` | `UNIQUE (tenant_id, platform, dedupe_key)` | Idempotent webhook ingestion |
| `post_metrics` | `UNIQUE (platform_post_id, metric_name, as_of)` | Idempotent metric snapshots |
| `messages` | `UNIQUE (tenant_id, external_message_id)` | Inbox deduplication |
| `comments` | `UNIQUE (tenant_id, external_comment_id)` | Inbox deduplication |
| `capability_snapshots` | `UNIQUE (connected_account_id, captured_at)` | One snapshot per probe time |
| `content_versions` | `UNIQUE (content_item_id, version)`; `content_hash` indexed | Versioned, immutable once approved |

## 5. Indexes (common access paths)

| Table | Index | Access path |
|---|---|---|
| `publish_jobs` | `(tenant_id, state, scheduled_for)` | Publish queue poll per tenant |
| `publish_jobs` | `(tenant_id, connected_account_id, scheduled_for)` | Per-account rate limit window |
| `publish_attempts` | `(tenant_id, status, started_at)` partial where status in (`sending`, `unknown`) | Reconciliation job |
| `platform_posts` | `(tenant_id, connected_account_id, published_at DESC)` | Calendar and history |
| `post_metrics` | `(tenant_id, platform_post_id, as_of)` | Analytics per post |
| `webhook_events` | `(tenant_id, status, received_at)` partial where status in (`received`, `failed`) | Worker pickup and retries |
| `messages` | `(tenant_id, inbox_thread_id, received_at)` | Thread view |
| `audit_events` | `(tenant_id, entity_type, entity_id, occurred_at)` | Audit trail per entity |
| `capability_snapshots` | `(connected_account_id, captured_at DESC)` | Latest snapshot lookup |

Every index above leads with `tenant_id` except where the table is globally partitioned (see section 6). **Proposed:** partial indexes for worker queues keep them small.

## 6. Partitioning and retention for high-volume tables

| Table | Partition | Expected growth (Proposed) | Reason |
|---|---|---|---|
| `post_metrics` | Range, monthly on `as_of` | Highest. Sized per platform polling frequency. | Analytics queries are time-bounded. Old months can be detached and archived. |
| `webhook_events` | Range, monthly on `received_at` | High during active webhooks. | Retention is short (section 7). Drop whole partitions. |
| `audit_events` | Range, monthly on `occurred_at` | Steady. | Immutable. Archive cold partitions to object storage with hash chain. |
| `usage_events` | Range, monthly on `occurred_at` | Steady. | Billing reconciliation. |
| `messages`, `comments` | Hash on `tenant_id` (or none in MVP) | Depends on inbox volume. | Start unpartitioned; add when needed. |

Partition keys must be in every unique constraint on that table (PostgreSQL rule). Hence `post_metrics` and `webhook_events` uniqueness includes `as_of` or `received_at`, or the dedupe key is checked in a separate indexed table. **Decision needed:** adopt a separate `webhook_dedupe` table (small, unpartitioned, TTL-trimmed) to avoid partition-key uniqueness limits. Proposed: yes.

## 7. Retention and DPDP Act 2023

### 7.1 What the law says (verified from secondary sources; primary text not fetched)

- DPDP Rules, 2025 were notified in November 2025. Sources disagree on the date: 13 November (Bar & Bench, Mondaq) or 14 November (PIB, SCC Online). **Gap:** confirm the gazette date from the official text.
- Rules 1, 2 and 17 to 21 were in force immediately. **Verified** (S21 PIB backgrounder, plus secondary summaries; https://pib.gov.in/PressReleasePage.aspx?PRID=2190655, checked 2026-12-13).
- Rules 3, 5 to 16, 22 and 23 (consent, notice, data-fiduciary obligations, retention and erasure) take effect 18 months after publication, which the sources place on **13 May 2027**. **Gap:** confirm exact date from the gazette.
- Rule 4 (consent managers) was reported as effective one year after publication. **Gap:** not verified as in force.
- **Retention periods** for personal data, webhook payloads and inbox data were not found in the sources read. The only figure seen (seven years for consent-manager records) is from one secondary source and applies to a different party. **Gap:** owner is legal counsel. Do not set retention numbers until counsel confirms.

### 7.2 Proposed retention classes (pending counsel)

| Data class | Examples | Proposed default | Notes |
|---|---|---|---|
| Raw webhook payloads | `webhook_events.payload_ciphertext` | 30 days after processing, then purge payload, keep dedupe key and status | Payload may contain names and comments. Purge is partition drop where possible. |
| Inbox personal data | `messages.body_ciphertext`, `comments.body_ciphertext`, `author_ref_hash` | Until the thread is closed plus a configurable period, default 180 days; user or tenant can purge earlier | Personal data of third parties (commenters). Data minimisation: store the reply context, not the full thread, where possible. |
| Reply drafts | `reply_drafts` | Same as the thread they relate to | |
| Publish history | `publish_jobs`, `publish_attempts`, `platform_posts` | Life of the tenant plus a defined period for dispute | No personal data beyond the account handle. Keep for audit. |
| Audit events | `audit_events` | Defined by counsel; must survive the tenant's deletion request where the law requires a record | Immutable. Personal data inside `detail` must be minimised. |
| Post metrics | `post_metrics` | Aggregated after a defined period; raw for the analytics window | Account-level metrics are not personal data on their own. Confirm with counsel. |
| Tokens | `token_vault_refs`, vault secret | Deleted on disconnect or tenant deletion; the vault entry is destroyed, not just unlinked | Rotation policy per blueprint §14. |
| Media assets | `media_assets` | Customer-controlled, with deletion on tenant deletion | `retention_class` column (Proposed). |

### 7.3 Data subject and tenant deletion

- A deletion request (from the tenant or a data principal, through the tenant) triggers a job that: deletes or purges inbox personal data, purges webhook payloads, destroys vault secrets for disconnected accounts, and writes an audit event recording the request and completion without the personal data itself.
- Deletion of the tenant's content and publish history follows the retention class above, subject to counsel's view on the audit obligation.
- **Gap:** the DPDP data-principal request process (timelines and format) is in the Rules and not yet read. Owner: legal counsel.

### 7.4 Consent and notice (Proposed)

- Inbox data about commenters is processed on the basis that the commenter contacted the business publicly or privately. **Gap:** legal basis must be confirmed by counsel; this is not settled in the blueprint.
- WhatsApp opt-in records (`consent_records`, not in the ERD above) hold: contact hash, business name shown, intent text, timestamp, source channel, and withdrawal. This is required by WhatsApp rules (S13) and is also a DPDP consent record. Add `consent_records` to the model before the WhatsApp adapter ships.

## 8. Token vault references

- `token_vault_refs` holds a path or ID in the secret manager (for example `vault_path = tenants/{tenant_id}/connections/{connection_id}/v{n}`). It holds no secret value.
- Vault access is by service identity per worker type. The publish worker can read publish tokens; the inbox worker can read inbox tokens; neither can read the Meta app secret.
- Refresh writes a new vault version and updates `last_refreshed_at`. The old version is destroyed after a grace period (Proposed: 24 hours).
- **Gap:** choice of secret manager (cloud provider). Owner: DevOps seat.

## 9. Open items

| # | Item | Owner | Status |
|---|---|---|---|
| D1 | Agency client tenancy: separate tenant per client vs workspace | Architect + Product | Decision needed |
| D2 | Retention periods and legal basis for inbox personal data | Legal counsel | Gap |
| D3 | Confirm DPDP gazette date and Rule 4 status | Legal counsel | Gap |
| D4 | Partition-key uniqueness: adopt `webhook_dedupe` table | Architect | Proposed |
| D5 | Secret manager choice | DevOps | Gap |
| D6 | Whether RLS works with the connection pooler | DevOps | Gap |
| D7 | `consent_records` table for WhatsApp and DPDP | Backend | Proposed; add before WhatsApp |

## 10. Sources

- DPDP Rules, 2025 PIB backgrounder, checked 2026-12-13: https://pib.gov.in/PressReleasePage.aspx?PRID=2190655
- Secondary commentary on DPDP timeline (Bar & Bench, SCC Online, Mondaq), checked 2026-12-13 through search snippets only.
- Platform data facts: see `platform-capability-matrix.md`.
