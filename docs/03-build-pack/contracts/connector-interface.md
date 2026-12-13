# Connector interface (Governed v1)

**Status:** Proposed. Derived from `docs/01-discovery/integrations/connector-adapter-design.md` and `platform-capability-matrix.md`. The backend language is decided (D-013, B-12: TypeScript with NestJS). The TypeScript interface in section 3 is **normative**. Section 1 is the language-neutral definition it must match. The Python `Protocol` was removed (section 2). The contract test suite runs against the TypeScript interface.

**Scope:** Instagram (Business or Creator) and Facebook Pages, publishing only. Comments, direct messages, replies, LinkedIn, YouTube, WhatsApp and the other platforms are **not** in this port. They return when they are scoped, and each adds its own adapter and permissions.

**Rules that bind every adapter**
1. The adapter executes or reports. It never decides approval, autonomy or content policy (the policy engine does).
2. Platform names appear only inside `adapters/<platform>/`.
3. Fail closed. An unknown capability is unavailable. An unmapped platform error is `unknown`, which means reconcile before retry. It is never `retryable`.
4. Tokens never cross this port. Adapters receive a `VaultHandle` and resolve the secret inside the vault client. No function returns a token.
5. A publish is never retried blindly. See section 5.

---

## 1. Language-neutral signatures

Types are written as `Name { fields }`. `?` marks optional. `Result<T, E>` means success or a typed error.

```
Platform        = "instagram" | "facebook_page"

ConnectionRef  { tenant_id: UUID, connection_id: UUID, platform: Platform, vault: VaultHandle }
AccountRef     { tenant_id: UUID, connected_account_id: UUID, platform: Platform,
                 external_account_id: String, vault: VaultHandle }
VaultHandle    { vault_path: String, token_kind: TokenKind, version: Int }      -- never a secret

OAuthStart     { requested_scopes: [String], login_path: LoginPath, state_nonce: String }
AuthorizeLink  { authorize_url: URL, expires_at: Timestamp }
OAuthGrant     { granted_scopes: [String], declined_scopes: [String],
                 accounts: [AccountInfo], token_expires_at: Timestamp?, vault: VaultHandle }
AccountInfo    { external_account_id: String, account_type: AccountType, display_name: String, handle: String? }

PublishRequest {
  idempotency_key: Hex64,                 -- server-derived; see section 5.1
  content_version_id: UUID,
  content_hash: Hex64,                    -- must match what was approved
  caption: String,                        -- already checked by quality gate
  hashtags: [String],
  media: [MediaRef],                      -- signed read URLs, valid for the call only
  format: PublishFormat,                  -- image | carousel | reel | story | video | text
  alt_text: [String]?,
  ai_disclosure: Bool,
  publish_at: Timestamp?                  -- platform-native schedule not used in v1 (Proposed)
}
MediaRef       { asset_id: UUID, sha256: Hex64, mime_type: String, signed_url: URL, provenance: Provenance }

PublishOutcome =
    Published    { platform_post_ref: String, platform_url: URL?, published_at: Timestamp }
  | NotProcessed { error: ConnectorError }     -- platform states the post was not created
  | Unknown      { error: ConnectorError }     -- may or may not have been created

ReconcileQuery { connected_account_id: UUID, content_hash: Hex64, format: PublishFormat,
                 media_sha256s: [Hex64], window_start: Timestamp, window_end: Timestamp }
ReconcileResult =
    Found       { platform_post_ref: String, platform_url: URL?, published_at: Timestamp, match_method: MatchMethod }
  | NotFound    { searched_until: Timestamp }
  | SearchFailed { error: ConnectorError }     -- NOT "not found". The job stays in reconciling.
MatchMethod    = "caption_hash" | "media_hash" | "platform_idempotency_key" | "caption_and_time"

CapabilitySnapshotDraft { source: SnapshotSource, account_type: AccountType,
                          granted_permissions: [String], capabilities: Map<CapabilityKey, Capability>,
                          platform_api_version: String, adapter_version: String,
                          unknown_reason: String? }

MetricsRequest  { platform_post_ref: String, metrics: [MetricName] }
MetricsResult   { as_of: Timestamp, values: Map<MetricName, MetricValue> }
MetricValue     = Number | { state: "unavailable_permission" | "unavailable_error" }

VerifyOutcome   = Valid | InvalidSignature | StaleTimestamp | Malformed
NormalisedEvent { event_type: String, external_event_id: String?, external_account_id: String,
                  occurred_at: Timestamp, dedupe_key: String }

TokenRefreshResult =
    Refreshed       { new_version: Int, expires_at: Timestamp }
  | TransientError  { retry_after_seconds: Int }
  | GrantRevoked    { reason_code: String }   -- moves the connection to needs_reauth

ConnectorError { class: ErrorClass, platform_code: String?, http_status: Int?, retry_after_seconds: Int?,
                 user_message: String }        -- user_message is safe, never a raw body
ErrorClass     = "retryable" | "rate_limited" | "terminal" | "needs_reauth" | "permission" | "unknown"
```

Operations (each adapter implements all of them; a capability that is not granted returns `unavailable_*`, never a silent no-op):

| # | Operation | Kind | Notes |
|---|---|---|---|
| 1 | `build_authorize_url(OAuthStart) -> AuthorizeLink` | pure | Requested scopes must be a subset of the approved scopes in the static matrix (else `scope_not_approved`). |
| 2 | `complete_oauth(code, state_nonce) -> Result<OAuthGrant, ConnectorError>` | I/O | Token goes to the vault. Returns handles only. |
| 3 | `discover_capabilities(AccountRef) -> Result<CapabilitySnapshotDraft, ConnectorError>` | I/O | A probe result always overrides the static matrix. |
| 4 | `publish(AccountRef, PublishRequest) -> PublishOutcome` | I/O | Passes `idempotency_key` to the platform where it is supported. Until verified (Gap G3), assume none. |
| 5 | `find_post(AccountRef, ReconcileQuery) -> ReconcileResult` | I/O | Used only by the reconciler. Read-only. |
| 6 | `fetch_metrics(AccountRef, MetricsRequest) -> Result<MetricsResult, ConnectorError>` | I/O | Only metrics the grant allows. Denied metrics are states, not zeros. |
| 7 | `verify_webhook(headers, raw_body, now) -> VerifyOutcome` | pure | Uses the app secret from config. Constant-time compare. Timestamp tolerance 5 minutes where the platform sends one. |
| 8 | `parse_webhook(raw_body) -> Result<[NormalisedEvent], Malformed>` | pure | Runs in the worker, not the request path. |
| 9 | `refresh_token(ConnectionRef) -> TokenRefreshResult` | I/O | Single-flight per connection (Redis lock). |
| 10 | `revoke_grant(ConnectionRef) -> Result<Unit, ConnectorError>` | I/O | Best effort on disconnect. Vault destruction happens regardless. |
| 11 | `deep_link(AccountRef) -> URL` | pure | Built from the stored external account id. Platform domain only. |
| 12 | `validate_platform_url(URL, AccountRef) -> Result<Unit, ValidationError>` | pure | Used when a person completes an assisted task. Host allow list plus handle check. |
| 13 | `map_error(platform_code, http_status, phase) -> ErrorClass` | pure | The versioned mapping table, section 4. Unmapped means `unknown`. |

Removed from the connector design's port for v1: `get_publish_status` (folded into `find_post`), `fetch_comments`, `fetch_messages`, `reply`.

---

## 2. Python Protocol (removed, 2026-12-13)

The Python `typing.Protocol` that stood here was removed under decision D-013 (B-12, TypeScript with NestJS). Keeping
two normative interfaces would let them drift, and the adapters are built in TypeScript only. The Python list of
operations matched the 13 operations in section 3 one for one, and the error classes are unchanged, so the port itself did
not change: only its language did. Section 1 remains the neutral source;
section 3 is normative. The removal is recorded in `docs/03-build-pack/RECONCILIATION-B12.md`.

---

## 3. TypeScript interface (normative)

```ts
// adapters/port.ts  (Normative; TypeScript strict mode)
export type Platform = "instagram" | "facebook_page";
export type PublishFormat = "image" | "carousel" | "reel" | "story" | "video" | "text";
export type ErrorClass = "retryable" | "rate_limited" | "terminal" | "needs_reauth" | "permission" | "unknown";
export type CapabilityStatus =
  | "available" | "unavailable_permission" | "unavailable_account_type"
  | "unavailable_platform" | "pending_review" | "rate_limited" | "unknown";

export interface VaultHandle {
  readonly vaultPath: string;            // opaque; never a secret
  readonly tokenKind: "user_long_lived" | "page_access" | "app_refresh";
  readonly version: number;
}

export interface AccountRef {
  readonly tenantId: string;             // UUID
  readonly connectedAccountId: string;   // UUID
  readonly platform: Platform;
  readonly externalAccountId: string;
  readonly vault: VaultHandle;
}

export interface ConnectorError {
  readonly errorClass: ErrorClass;
  readonly userMessage: string;          // safe text only
  readonly platformCode?: string;
  readonly httpStatus?: number;
  readonly retryAfterSeconds?: number;
}

export type PublishOutcome =
  | { kind: "published"; platformPostRef: string; publishedAt: string; platformUrl?: string }
  | { kind: "not_processed"; error: ConnectorError }
  | { kind: "unknown"; error: ConnectorError };

export type ReconcileResult =
  | { kind: "found"; platformPostRef: string; publishedAt: string;
      matchMethod: "caption_hash" | "media_hash" | "platform_idempotency_key" | "caption_and_time"; platformUrl?: string }
  | { kind: "not_found"; searchedUntil: string }
  | { kind: "search_failed"; error: ConnectorError };        // never treated as not_found

export interface Capability {
  readonly status: CapabilityStatus;
  readonly requiredScope?: string;
  readonly limit?: Readonly<Record<string, number | string>>;
}

export interface CapabilitySnapshotDraft {
  readonly source: "platform_probe" | "permission_grant" | "manual_admin" | "static_matrix";
  readonly accountType: "business" | "creator" | "page";
  readonly grantedPermissions: readonly string[];
  readonly capabilities: Readonly<Record<string, Capability>>;
  readonly platformApiVersion: string;
  readonly adapterVersion: string;
  readonly unknownReason?: string;
}

export interface PublishRequest {
  readonly idempotencyKey: string;       // 64 hex
  readonly contentVersionId: string;
  readonly contentHash: string;
  readonly caption: string;
  readonly hashtags: readonly string[];
  readonly mediaSha256s: readonly string[];
  readonly mediaUrls: readonly string[]; // signed, short-lived, this call only
  readonly format: PublishFormat;
  readonly aiDisclosure: boolean;
  readonly altText?: readonly string[];
}

export interface SocialConnector {
  readonly platform: Platform;
  readonly adapterVersion: string;

  buildAuthorizeUrl(requestedScopes: readonly string[], stateNonce: string): { authorizeUrl: string; expiresAt: string };
  completeOAuth(code: string, stateNonce: string): Promise<OAuthGrant | ConnectorError>;
  discoverCapabilities(account: AccountRef): Promise<CapabilitySnapshotDraft | ConnectorError>;
  publish(account: AccountRef, req: PublishRequest): Promise<PublishOutcome>;
  findPost(account: AccountRef, query: ReconcileQuery): Promise<ReconcileResult>;
  fetchMetrics(account: AccountRef, platformPostRef: string, metrics: readonly string[]): Promise<MetricsResult | ConnectorError>;
  verifyWebhook(headers: Readonly<Record<string, string>>, rawBody: Uint8Array, nowEpochSeconds: number): VerifyOutcome;
  parseWebhook(rawBody: Uint8Array): { ok: true; events: NormalisedEvent[] } | { ok: false; reason: "malformed" };
  refreshToken(account: AccountRef): Promise<TokenRefreshResult>;
  revokeGrant(account: AccountRef): Promise<void | ConnectorError>;
  deepLink(account: AccountRef): string;
  validatePlatformUrl(url: string, account: AccountRef): { ok: true } | { ok: false; reason: string };
  mapError(platformCode: string | undefined, httpStatus: number | undefined,
           phase: "pre_send" | "send" | "reconcile" | "refresh"): ErrorClass;
}
```

Other shapes (`OAuthGrant`, `ReconcileQuery`, `MetricsResult`, `VerifyOutcome`, `NormalisedEvent`, `TokenRefreshResult`) mirror section 1.

---

## 4. Error taxonomy

Each adapter has one mapping table per platform API version. The table is versioned with the adapter, and each row cites the platform's error reference (Gap: rows to be filled from the Meta error pages before the adapter is built).

| Class | Meaning | Examples (platform-agnostic) | Publish job result | Re-send allowed? | Reconcile first? | API `code` (category) |
|---|---|---|---|---|---|---|
| `retryable` | Transient, not processed. | Platform 5xx returned **before** processing is confirmed; network error before the request left. | `failed_retryable` | Yes, after backoff | **Yes** (every re-send does) | `unavailable` (`platform`), retryable |
| `rate_limited` | Platform quota or budget. | Per-account publish limit reached; app-level throttle. | `rate_limited` | Yes, after `retry_after` | **Yes** | `platform_rate_limited` (`rate_limited`) |
| `terminal` | Will never succeed as sent. | Caption or media rejected by platform policy; format unsupported for account type; file too large. | `failed_terminal` | No | n/a | `platform_rejected` (`platform`) |
| `needs_reauth` | Credentials or grant no longer valid. | Token revoked or expired; permission removed; user removed from page. | `needs_reauth` (job held); connection `needs_reauth` | No, until a new grant | n/a | `connection_needs_reauth` (`auth`) |
| `permission` | Action not granted to this app or account. | Platform says a permission is missing for this action. | `assisted_pending`; capability snapshot set to `unavailable_permission` | No automated retry | n/a | `capability_unavailable` (`conflict`) with `fallback: assisted` |
| `unknown` | Outcome not known. Post may exist. | Timeout after the request was sent; 5xx after the send; connection reset mid-request; any **unmapped** code. | `sending` to `reconciling`, then `unknown_needs_review` if not found | **Never blindly** | **Yes, mandatory** | `unknown_outcome_open` (`platform`) |

Plus the BrandPilot-internal class, which is not returned by an adapter:

| Class | Meaning | Handling |
|---|---|---|
| `policy` | Refused by BrandPilot's own policy (pause, approval missing, window, quota). | Checked before the adapter is called. Recorded on the policy decision. Never reaches `publish`. |

**Mapping rules (Proposed)**
- A platform code that is not in the table maps to `unknown`. Fail closed: unknown is reconciled, not retried.
- A `retryable` mapping must cite the platform's own "not processed" guarantee. Without one, map to `unknown`. (This is the main defence against duplicate posts.)
- `map_error` is pure. Its table is tested with recorded fixtures for each row (connector design section 10).
- Messages are user-safe. Raw response bodies, tokens and personal data never leave the adapter.

---

## 5. Publish state machine

### 5.1 Keys and intent

- **Job key (per account target):** `idempotency_key = sha256(tenant_id | content_item_id | content_version_id | connected_account_id | scheduled_slot)`. A new approved version gets a new key. The database refuses a second job with the same `(tenant_id, connected_account_id, idempotency_key)`.
- **Intent first:** a `publish_attempts` row is written with `status = sending` **before** the adapter is called. The row is updated once with the outcome. Attempts are never deleted.
- **Attempt count:** incremented when `sending` starts. The default cap is 3. Reaching the cap from a failed or unknown path moves the job to `failed_terminal` and opens an escalation (`dead_letter`).

### 5.2 Rules that shape the diagram

- **Reconcile before any re-send.** If `attempt_count > 0`, dispatch goes to `reconciling` first, whatever the previous error class. The reconciler searches the platform (`find_post`). `Found` records the post and moves to `published`. `NotFound` moves to `queued` (if attempts remain) or `failed_terminal`. `SearchFailed` keeps the job in `reconciling`. It is never read as "not found".
- **Reconcile window (Proposed 30 minutes from the attempt start).** If the window passes with no match and no successful search, the job becomes `unknown_needs_review`. Only a person (`:resolve-unknown`) moves it on.
- **Pause and approval re-check at dequeue.** The dispatcher re-evaluates policy at dequeue and again immediately before the platform call. A deny for a pause moves the job to `paused`. Any other deny moves it to `held`.
- **Account state re-check at dequeue (D-016, B-15).** At dequeue and again immediately before the platform call, the dispatcher re-reads the connection, the account, the token reference and the latest capability snapshot (§5.5 step 6). A connection or token that is not usable moves the job to `needs_reauth`. A capability that is no longer `available` moves it to `assisted_pending`. The adapter is not called in either case.
- **Tenant ownership (D-016, B-15).** The worker acts on a job only after confirming that the job, its account and its connection belong to the tenant and workspace it set in `app.tenant_id` (§5.5 step 3). A mismatch never reaches the adapter.
- **The whole dequeue order is §5.5.** Every dispatch, first send or retry, follows it.
- **In-flight sends finish.** A pause does not interrupt `sending`. The outcome is recorded and then the pause applies to the next step.
- **Crash during send.** A `sending` row whose lease has expired is treated as `unknown` (see the `sending -> reconciling` edge).

```mermaid
stateDiagram-v2
    [*] --> queued : request accepted
    [*] --> assisted_pending : delivery assisted

    queued --> reconciling : attempt_count greater than 0
    queued --> sending : dispatch and policy re-check allow
    queued --> paused : pause in scope
    queued --> held : policy re-check denies for another reason
    queued --> rate_limited : platform quota reached before send
    queued --> needs_reauth : connection needs reauth
    queued --> assisted_pending : capability lost before send
    queued --> cancelled : cancelled by user

    paused --> queued : pause lifted and re-checked
    paused --> cancelled : cancelled by user
    held --> queued : re-evaluated and allowed
    held --> assisted_pending : capability lost
    held --> cancelled : cancelled by user
    rate_limited --> queued : retry_after elapsed
    rate_limited --> cancelled : cancelled by user
    needs_reauth --> queued : new grant recorded
    needs_reauth --> cancelled : cancelled by user

    sending --> published : platform accepted and post ref recorded
    sending --> failed_retryable : not processed (documented)
    sending --> rate_limited : rate limited before processing
    sending --> failed_terminal : terminal platform rejection
    sending --> needs_reauth : grant invalid
    sending --> assisted_pending : permission missing for action
    sending --> reconciling : unknown outcome or lease lost

    reconciling --> published : find_post found the post
    reconciling --> queued : not found and attempts remain
    reconciling --> failed_terminal : not found and attempts exhausted
    reconciling --> unknown_needs_review : window passed with no match

    failed_retryable --> queued : backoff elapsed
    failed_retryable --> failed_terminal : attempts exhausted

    unknown_needs_review --> published : person confirms with a post URL
    unknown_needs_review --> queued : person confirms not published

    assisted_pending --> published : manual post completed and URL validated
    assisted_pending --> cancelled : task expired or cancelled

    published --> [*]
    failed_terminal --> [*]
    cancelled --> [*]
```

### 5.3 Transition table

| From | To | Guard and side effects |
|---|---|---|
| (new) | `queued` | Request accepted. Policy decision `allow` or `approval_required` already satisfied. Outbox `publish_job.state_changed`. |
| (new) | `assisted_pending` | Target `delivery: assisted`. Creates `assisted_tasks` row pinned to the approved version. |
| `queued` | `sending` | §5.5 steps 1–7 passed: lease held by this worker, tenant ownership confirmed, idempotency verified, `attempt_count = 0`, policy re-check `allow`, account state usable. `attempt_count` +1. `publish_attempts` row `sending` written **before** the call, in the same transaction as the transition. |
| `queued` | `reconciling` | `attempt_count > 0`. Reconcile first, always. |
| `queued` | `paused` | Policy re-check denies for a pause in scope, or `connected_accounts.status` / `social_connections.status` is `paused`. Lease released. |
| `queued` | `held` | Policy re-check denies for any other reason, or tenant ownership could not be confirmed (§5.5 step 3; escalation reason is Gap G-B15-2). Lease released. |
| `queued` | `needs_reauth` | Account state re-check: connection or account `status` is `needs_reauth` or `revoked`, `social_connections.token_vault_ref_id` is null, the referenced `token_vault_refs` row has `destroyed_at` set, `last_refresh_result = 'grant_revoked'`, or `expires_at` (or `social_connections.token_expires_at`) is in the past. Lease released. |
| `queued` | `assisted_pending` | Account state re-check: the latest `capability_snapshots` row for the account is missing, expired (`expires_at <= now()`), or `publish.<format>` is not `available`. Creates the `assisted_tasks` row pinned to the approved version. Lease released. |
| `queued` | `rate_limited` | The per-account rate window or `limit.daily_publish_limit` is reached before the send. `next_attempt_at` set. Lease released. |
| `queued`, `held`, `paused`, `rate_limited`, `needs_reauth` | `cancelled` | Allowed only before `sending`. Otherwise `409 not_cancellable`. |
| `sending` | `published` | `PublishOutcome.Published`. Creates one `platform_posts` row (`source automated`), sets `publish_jobs.platform_post_id`. Unique index blocks a second. |
| `sending` | `failed_retryable` | `NotProcessed` with a documented guarantee. |
| `sending` | `reconciling` | `Unknown`, or lease expired while `sending`. |
| `sending` | `rate_limited` / `needs_reauth` / `failed_terminal` / `assisted_pending` | Error class `rate_limited` / `needs_reauth` / `terminal` / `permission`. The permission path also writes a new capability snapshot (`unavailable_permission`). |
| `reconciling` | `published` | `find_post` returned `Found`. Records `reconciliation_events` `matched`. |
| `reconciling` | `queued` / `failed_terminal` | `NotFound` with attempts remaining, or exhausted. |
| `reconciling` | `unknown_needs_review` | Window passed with no match. Escalation `unknown_outcome` opened. |
| `reconciling` | `reconciling` (stays) | `SearchFailed`. The search is retried on the next reconcile tick. The job does not move on a failed search. |
| `unknown_needs_review` | `published` | `:resolve-unknown` with `outcome: published` and a URL that passes `validate_platform_url`. Audit event with the reviewer. |
| `unknown_needs_review` | `queued` | `:resolve-unknown` with `outcome: not_published`. Next dispatch still reconciles (`attempt_count > 0`). |
| `failed_retryable` | `queued` | Backoff elapsed (`next_attempt_at`). If attempts are exhausted, `failed_terminal` instead. |
| `assisted_pending` | `published` | `:complete` on the assisted task. URL host and handle checked. Creates `platform_posts` with `source assisted`. |

Terminal states: `published`, `failed_terminal`, `cancelled`. Each emits a final `publish_job.state_changed`.

### 5.4 Pause and reauth propagation

- Pause checks run at dequeue and before the call. The target is under 60 seconds (Proposed SLO).
- A connection that goes `needs_reauth` moves every open job for its accounts to `needs_reauth`. Reauthorisation moves them back to `queued`, and the next dispatch reconciles where needed.


### 5.5 Dispatch procedure (normative, D-016 / B-15)

This is the order every publish worker follows when it takes a job. It implements the owner's decision B-15 (D-016):
the payload carries only the job ID; the worker loads and atomically claims the job in PostgreSQL, verifies idempotency
and tenant ownership, re-checks policy, pause and account state before the platform call, and reconciles before
retrying an uncertain outcome. Column and state names are those in `contracts/schema.sql`. Skipping or reordering a step
is a defect, and the kill-point tests (INT-016) cover each one.

1. **Take the ID only.** The BullMQ payload is the `publish_jobs.id` and nothing the worker trusts besides it. A payload
   that carries anything else is rejected and logged, not acted on. The BullMQ job is a hint to look; Postgres decides.
2. **Claim atomically.** Resolve the job's `tenant_id` and `workspace_id` and take the lease in one statement through a
   `SECURITY DEFINER` function owned by `brandpilot_lookup`, which sets `lease_owner` and `lease_until` only if the row
   is in a dispatchable state (`queued`, `rate_limited`, `failed_retryable`, with `next_attempt_at` due) and its lease is
   free or expired. Zero rows means another worker has it, or it is finished, paused or cancelled: complete the BullMQ
   job and do nothing. A claimed `rate_limited` or `failed_retryable` row first takes its §5.3 edge to `queued`
   (backoff or `retry_after` elapsed) and then continues. **Gap G-B15-1:** `schema.sql` has only `lease_due_publish_jobs` (a batch of due jobs), not a
   by-ID claim. Until the by-ID function exists, the worker calls `lease_due_publish_jobs` and processes what it is
   given, treating the BullMQ message as a wake-up only. It never reads `publish_jobs` without RLS.
3. **Set the tenant and confirm ownership.** `SET LOCAL app.tenant_id` to the tenant the claim returned, then re-read the
   job under RLS in the same transaction. Proceed only if all of these hold: the row is visible; `publish_jobs.tenant_id`
   and `workspace_id` equal what the claim returned; the `connected_accounts` row for `connected_account_id` is visible
   with the same `tenant_id` and `workspace_id`; and its `social_connections` row (`connection_id`) is visible with the
   same `tenant_id` and `workspace_id`. Any mismatch: release the lease, move the job to `held`, do not call the adapter,
   and treat it as a stop condition (`CLAUDE.md` §7, cross-tenant access). The escalation reason code for this case is
   Gap G-B15-2.
4. **Verify idempotency.** Under the lease: `lease_owner` is this worker; `state` is still the state the claim saw;
   `platform_post_id` is null and no `platform_posts` row exists for this `publish_job_id`
   (`platform_posts_one_per_job_uq`); `idempotency_key` is present (`publish_jobs_idempotency_uq` keeps it unique per
   account). If a post is already recorded for the job, or any `publish_attempts` row for it is `sending` or `unknown`,
   the previous outcome is uncertain or already final: go to step 5's reconcile branch. The reconciler, not the worker,
   moves the job to `published`.
5. **Reconcile before any retry.** If `attempt_count > 0`, or step 4 found an uncertain attempt, move `queued` →
   `reconciling` and stop (§5.2). The reconciler alone decides whether a new send is allowed. A worker never sends again
   on a job whose earlier attempt has no confirmed outcome.
6. **Re-check policy, pause and account state.** Evaluate the dispatch checkpoint of the policy engine (ADR-0007), which
   writes a `policy_decisions` row (`action = 'publish'`) before the side effect, and read the account state:
   - pause in scope (`pauses` active at tenant, workspace, channel or campaign level) → `paused`; other deny → `held`;
   - `connected_accounts.status` and `social_connections.status` must both be `active` (`paused` → `paused`;
     `needs_reauth` or `revoked` → `needs_reauth`);
   - the token must be usable: `social_connections.token_vault_ref_id` set, and that `token_vault_refs` row has no
     `destroyed_at`, `last_refresh_result` is not `grant_revoked`, and neither it nor `social_connections.token_expires_at`
     has passed → otherwise `needs_reauth`. The worker checks the reference only; it never reads the secret (rule 4);
   - the latest `capability_snapshots` row for the account exists, has `expires_at > now()`, and has
     `publish.<format>` = `available` (§6.2) → otherwise `assisted_pending`;
   - the per-account rate window and `limit.daily_publish_limit` have room → otherwise `rate_limited`.
   Each failing branch releases the lease, follows the §5.3 row, and calls no adapter.
7. **Write intent, then call.** In one transaction, with the job row locked: run the step 6 checks again (this is the
   "immediately before the platform call" re-check of §5.2), then transition `queued` → `sending` conditional on
   `state = 'queued'` and `lease_owner` = this worker, increment `attempt_count`, insert the `publish_attempts` row
   (`status = 'sending'`, `attempt_no` = the new count), and write the outbox event. Commit, then call the adapter. A
   pause that lands after this commit is an in-flight send and finishes (§5.2).
8. **Record the outcome** per §5.3, from `sending`. An unknown outcome or a lost lease goes to `reconciling`, never back
   to `queued`.

The generic `jobs` table follows steps 1–3 with its own states (`queued` → `running`). It has no by-ID claim function
either (Gap G-B15-1).

---

## 6. Capability snapshot

### 6.1 Shape

```json
{
  "id": "uuid",
  "connected_account_id": "uuid",
  "platform": "instagram",
  "source": "platform_probe",
  "adapter_version": "1.0.0",
  "platform_api_version": "v23.0",
  "account_type": "business",
  "granted_permissions": ["instagram_business_basic", "instagram_business_content_publish"],
  "capabilities": {
    "publish.image":    { "status": "available" },
    "publish.carousel": { "status": "available", "limit": { "items_max": 20 } },
    "publish.reel":     { "status": "available" },
    "publish.story":    { "status": "unavailable_account_type" },
    "publish.text":     { "status": "unavailable_platform" },
    "insights.read":    { "status": "unavailable_permission", "required": "instagram_manage_insights" }
  },
  "unknown_reason": null,
  "captured_at": "2026-12-20T09:00:00Z",
  "expires_at": "2026-12-21T09:00:00Z"
}
```

Capability keys in v1: `publish.image`, `publish.carousel`, `publish.reel`, `publish.story`, `publish.text`, `insights.read`. Comments and DM keys are out of v1. Their absence is not "unavailable"; the product does not show them.

Per-key `required` names the scope a status depends on. Clients use it for the "needs this permission" hint. It is not a promise that the scope can be granted.

### 6.2 Rules

- Status values: `available`, `unavailable_permission`, `unavailable_account_type`, `unavailable_platform`, `pending_review`, `rate_limited`, `unknown`.
- **Only `available` permits an automated action.** Anything else, including a missing key, is unavailable. (Fail closed.)
- A snapshot is taken on connect, on every grant change, on token-refresh failure, on a platform deprecation notice, and at least daily.
- A probe result always overrides the static matrix. The static matrix seeds expected values only.
- Rows are immutable. A change is a new snapshot. `UNIQUE (connected_account_id, captured_at)` stops two snapshots at the same instant.
- The publish limit is read at runtime (`limit.daily_publish_limit`), because the platform documents both 100 and 50 (Gap G5). Do not hard-code it.
- The snapshot's `expires_at` is set by the adapter (Proposed: 24 hours). A snapshot past expiry is `unknown` for policy purposes.

### 6.3 Where it is read

- `create_publish_request` checks `publish.<format>` for each `delivery: api` target.
- The dispatcher re-checks at dequeue, because a snapshot can change between request and send.
- The UI reads the latest snapshot. Users see "Posts to Instagram: available" or "Not yet approved for Reels. Post it manually (publish kit)."

---

## 7. Webhooks (summary)

- Route: `POST /webhooks/{provider}`, where `provider` is `meta` in v1 (contracts/openapi.yaml).
- Order: read raw body, verify signature on raw bytes, check timestamp, store with `dedupe_key` (unique per tenant, platform and key), return 200. Processing runs in a worker.
- Tenant comes from `resolve_connected_account(platform, external_account_id)` (schema section 9). The request path never calls the platform.
- `verify_webhook` is constant-time. The Meta verification details (header name, algorithm, handshake parameters) are **Gap G2**, to be read from the Meta webhook page before the adapter is built.

---

## 8. Test requirements for every adapter (blueprint section 16)

1. Capability discovery returns a snapshot, or a typed error. Never an empty map that reads as "all unavailable" without a reason.
2. `publish` against a fake that enforces the key: a repeated key returns the existing post, not a second one.
3. `find_post` distinguishes `NotFound` from `SearchFailed`, with a fixture for each.
4. `verify_webhook` rejects a tampered body and an old timestamp.
5. `map_error` covers every documented class. Any unmapped code tested returns `unknown`.
6. Kill-point matrix K1 to K6 (`docs/01-discovery/qa/critical-risk-tests.md`): crash before the call, after the call and before the response, timeout, duplicate job, pause during send, token revoked mid-job. All must end in one post or in `unknown_needs_review`. None may end in two posts.

---

## 9. Open items

| # | Item | Owner | Closes when |
|---|---|---|---|
| G1 | Language: Python or TypeScript | Architect | **Closed 2026-12-13** by D-013 (B-12): TypeScript. The Python `Protocol` was removed. |
| G2 | Meta webhook signature header and handshake parameters | Integration lead | Read Meta webhook docs before the adapter is built. |
| G3 | Which platforms honour a client idempotency key | Integration lead | Tested against the sandbox. Until then, assume none. |
| G4 | YouTube refresh-token rules | Integration lead | Out of v1. Needed before a YouTube adapter. |
| G5 | Instagram daily publish limit, 100 or 50 | Integration lead | Read `content_publishing_limit` at runtime and confirm. |
| G6 | Page and system user token lifetimes | Integration lead | Platform token pages. |
| G7 | Reconcile window length (30 minutes is Proposed) | Backend and QA | Tuned with the kill-point matrix. |
| G-B15-1 | No by-ID claim function, so a worker cannot load a job from an ID-only payload under forced RLS (§5.5 step 2) | Architect | `schema.sql` adds the `SECURITY DEFINER` claim functions. See `docs/DECISIONS.md`. |
| G-B15-2 | No escalation reason code for a tenant-ownership mismatch (§5.5 step 3) | Architect + Security | `escalation_events.reason_code` gains a value. See `docs/DECISIONS.md`. |
| G-B15-3 | Job format `video` has no `publish.video` capability key, so it always fails closed (§5.5 step 6, §6) | Architect + Integrations | `schema.sql` and §6 agree. See `docs/DECISIONS.md`. |
