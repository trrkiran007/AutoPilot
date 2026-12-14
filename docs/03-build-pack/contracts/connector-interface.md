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
  /** Hard timeout for one whole publish call, every sub-call included. Sizes the job lease (section 5.6). */
  readonly maxCallSeconds: number;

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
- **Attempt count:** incremented when `sending` starts. The default cap is 3 (`max_attempts`). Reaching the cap from a failed or unknown path moves the job to `failed_terminal` and opens an escalation (`dead_letter`).
- **Latest attempt:** the job's `publish_attempts` row with `attempt_no = publish_jobs.attempt_count`. With `attempt_count = 0` there is none.
- **Attempt deadline and judge time (review round 2, M2, M3).** Each attempt has a *call deadline*
  `D = started_at + maxCallSeconds`, where `started_at` is the database time stamped by the step 7 transaction (it is
  earlier than the commit, so anchoring on it shortens the call's window and never lengthens it; §5.6). No platform
  sub-call of that attempt starts or runs after `D`. The attempt's *judge time* is `J = D + propagation delay`; nothing
  may conclude "not on the platform" for the attempt before `J`. `maxCallSeconds` must be the value **in force when the
  attempt started**, so it is stored on the attempt (`publish_attempts.call_deadline_at`, added by BP-SCHEMA-B15,
  G-B15-11). Where that migration is not yet applied, every computation of `D` uses the fixed ceiling `MAX_CALL_SECONDS_CEILING` (900 s) instead of
  the adapter's current value; an adapter whose `maxCallSeconds` exceeds the ceiling refuses to start. A deploy that
  lowers `maxCallSeconds` therefore cannot shorten the wait for an attempt already running. **The ceiling may only
  increase** (review round 3, L-c): 900 s is a floor, a configured value below it is ignored (the effective ceiling is
  `max(configured, 900 s)`), and a change that raises it is never rolled back while attempts started under it can still
  be judged. Migration `0002_schema_b15` backfills existing attempts with `started_at + 900 s`, the ceiling in force.
- **v1: no automatic re-send after an attempt (review round 3, delivery-lead decision).** **No automatic re-send
  follows an attempt.** BP-SCHEMA-B15 closes Gap G-B15-10 (`reconciliation_events` insert-only, written only through
  definer functions), which makes such a re-send *possible*; it does not make it active. Activating it is a separate
  owner decision and contract change (§5.8). A first attempt
  (`attempt_count = 0`) sends normally. Once a job has an attempt, a further send needs a **human re-send
  authorisation** for its latest attempt: the `audit_events` row that `:resolve-unknown` with `outcome: not_published`
  writes (`event_type = 'publish_job.unknown_resolved'`, `actor_kind = 'user'`, `entity_id` = the job,
  `detail.outcome = 'not_published'`, `detail.publish_attempt_id` = the latest attempt's `id`, `occurred_at >= J` of
  that attempt). `audit_events` is append-only and hash-chained (UPDATE, DELETE and TRUNCATE revoked, chain
  trigger), so the authorisation cannot be rewritten. Since BP-SCHEMA-B15 only `resolve_unknown_publish_job` can write
  it (`audit_events_authz`, L-1), and the `queued` → `sending` trigger checks it in the database.
- **One send per human resolution.** The send it authorises inserts a new attempt (`attempt_no` + 1), which becomes the
  latest attempt; the authorisation then refers to an older attempt and no longer counts. Another send needs another
  reconcile, another `unknown_needs_review` and another human decision. `max_attempts` still bounds the total.
- **Target behaviour (not active in v1):** automatic re-send after a *clean reconcile* marker, specified in §5.8.
  G-B15-10 (closed by BP-SCHEMA-B15) is its precondition, not its activation: it becomes active only through a separate
  owner decision and contract change.

### 5.2 Rules that shape the diagram

- **Reconcile before any re-send.** If the job has a latest attempt and no human re-send authorisation for it, dispatch goes to `reconciling` first, whatever the previous error class. The reconciler searches the platform (`find_post`). `Found` records the post and moves to `published`, at any time. A search that **started** before the attempt's judge time `J` writes no `reconciliation_events` row and changes nothing. In v1, `NotFound` from a search that started at or after `J` moves the job to `unknown_needs_review` (escalation `unknown_outcome`), whatever `attempt_count`; it records a `missing_on_platform` row as information only, never as permission to send. `SearchFailed` keeps the job in `reconciling`. It is never read as "not found".
- **A human resolution allows exactly one more send (v1).** From `unknown_needs_review` a person chooses one of three outcomes through the existing flow: **(a)** `published`, with the platform post reference or URL; **(b)** `not_published`, which authorises exactly one re-send: the job returns to `queued` and then `sending` through §5.5 steps 1–7 like a first send (lease, policy, pause, account and schedule re-checked immediately before the call, `attempt_count` + 1, intent row written before the call); only offered while `attempt_count < max_attempts`; **(c)** cancel, by a platform operator or a tenant admin. There is no `reconciling` → `sending` edge: the reconciler never sends.
- **Reconcile window (Proposed 30 minutes from the attempt start; must be at least `J - started_at`, see G7).** If the window passes and no successful search (started at or after `J`) has completed for the latest attempt, the job also becomes `unknown_needs_review`. In v1 every non-`Found` outcome after `J` ends in `unknown_needs_review`, so the window and `NotFound` guards cannot disagree; `Found` always wins.
- **A late `Published` is always recorded (review round 2, L3).** If an adapter call returns `Published` after its lease was lost, or after the job moved on (`reconciling`, `unknown_needs_review`, `failed_terminal`), the worker still records the post (§5.5 step 8). It is the strongest evidence against a resend and does not depend on `find_post`.
- **Pause and approval re-check at dequeue.** The dispatcher re-evaluates policy at dequeue and again immediately before the platform call. A deny for a pause moves the job to `paused`. Any other deny moves it to `held`.
- **Account state re-check at dequeue (D-016, B-15).** At dequeue and again immediately before the platform call, the dispatcher re-reads the connection, the account, the token reference and the latest capability snapshot (§5.5 step 6). A connection or token that is not usable moves the job to `needs_reauth`. A capability that is no longer `available` moves it to `assisted_pending`. The adapter is not called in either case.
- **Tenant ownership (D-016, B-15).** The worker and the reconciler act on a job only after confirming that the job, its account and its connection belong to the tenant and workspace of its execution context, which the claim or bind established (§5.5 step 3; `SCHEMA-B15-SPEC.md` §2.12). The worker never sets `app.tenant_id`: for worker sessions the database ignores it. A mismatch is an integrity event, not a policy outcome: the job is **quarantined** (it never goes to `held`, which policy re-evaluation and users can leave), and the adapter is never called.
- **Not before the slot.** A job is never claimed or sent before `scheduled_for` (null means "as soon as approved").
- **The whole dequeue order is §5.5.** Every dispatch, first send or retry, follows it.
- **In-flight sends finish.** A pause does not interrupt `sending`. The outcome is recorded and then the pause applies to the next step.
- **Leases belong to the claim functions (BP-SCHEMA-B15, security review F-2).** Only `claim_publish_job`,
  `claim_reconcile_job` and `lease_due_publish_jobs` start a lease; the worker holds no `UPDATE` on `lease_owner` or
  `lease_until`. Every state change by the app or the worker releases the lease, except `queued` → `sending`, which
  keeps the claim lease (checked against `clock_timestamp()`) until the attempt intent row sets the call lease
  `D + margin`. The worker still fences every write with `WHERE lease_owner = bp_lease_digest(<its nonce>)` (the
  column holds the digest, never the nonce; `SCHEMA-B15-SPEC.md` §2.14.3), because the database cannot tell which
  worker holds a live lease.
- **Crash during send.** A `sending` row whose lease has expired is treated as `unknown` (see the `sending -> reconciling` edge). Step 7 sets the lease to the attempt's call deadline plus a margin, so it cannot expire while a live call is in flight (§5.6), and the reconciler does not judge the attempt before its judge time `J` (§5.1).

```mermaid
stateDiagram-v2
    [*] --> queued : request accepted
    [*] --> assisted_pending : delivery assisted

    queued --> reconciling : latest attempt has no human re-send authorisation
    queued --> sending : checks pass on a first send, or once after a human re-send authorisation
    queued --> quarantined : tenant ownership not confirmed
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
    quarantined --> queued : platform operator releases after investigation
    quarantined --> cancelled : platform operator cancels
    failed_terminal --> queued : platform operator releases a tenant_mismatch job (E23, D-6)

    sending --> published : platform accepted and post ref recorded, or late Published recorded
    sending --> failed_retryable : not processed (documented)
    sending --> rate_limited : rate limited before processing
    sending --> failed_terminal : terminal platform rejection
    sending --> needs_reauth : grant invalid
    sending --> assisted_pending : permission missing for action
    sending --> reconciling : unknown outcome or lease lost

    reconciling --> published : find_post found the post, or late Published recorded
    reconciling --> unknown_needs_review : search after judge time found nothing, or window passed with no successful search
    reconciling --> quarantined : tenant ownership not confirmed

    failed_retryable --> queued : backoff elapsed
    failed_retryable --> failed_terminal : attempts exhausted

    unknown_needs_review --> published : person confirms with a post URL, or late Published recorded
    failed_terminal --> published : late Published recorded for one of its attempts
    queued --> published : late Published recorded for an earlier attempt
    paused --> published : late Published recorded
    held --> published : late Published recorded
    rate_limited --> published : late Published recorded
    needs_reauth --> published : late Published recorded
    failed_retryable --> published : late Published recorded
    unknown_needs_review --> queued : person resolves not published, authorising one re-send
    unknown_needs_review --> cancelled : operator or tenant admin cancels

    assisted_pending --> published : manual post completed and URL validated
    assisted_pending --> cancelled : task expired or cancelled

    published --> [*]
    failed_terminal --> [*]
    cancelled --> [*]
```

`quarantined` is a value of `publish_jobs.state` in `schema.sql` since BP-SCHEMA-B15 (G-B15-4, database half). It is
not yet a value of `PublishJobState` in `openapi.yaml`: that is contract proposal P-010 item 2 in `docs/DECISIONS.md`. Until that
merges, `openapi.yaml` cannot report the state; no API code exists yet, and P-010 merges before any API story that
returns publish jobs (`SCHEMA-B15-SPEC.md` §5.6). The interim rule in §5.3 applies only to a database
where migration `0002_schema_b15` is not applied.

### 5.3 Transition table

| From | To | Guard and side effects |
|---|---|---|
| (new) | `queued` | Request accepted. Policy decision `allow` or `approval_required` already satisfied. Outbox `publish_job.state_changed`. |
| (new) | `assisted_pending` | Target `delivery: assisted`. Creates `assisted_tasks` row pinned to the approved version. |
| `queued` | `sending` | §5.5 steps 1–7 passed: lease held by this claim's nonce and confirmed long enough for the call (§5.6), tenant ownership confirmed, idempotency verified, `scheduled_for` null or `<= now()`, `attempt_count < max_attempts`, and **either** `attempt_count = 0` **or** a human re-send authorisation refers to the latest attempt (§5.1), policy re-check `allow`, account state usable. `attempt_count` +1. `publish_attempts` row `sending` written **before** the call, in the same transaction as the transition. |
| `queued` | `reconciling` | The job has a latest attempt with no human re-send authorisation, or step 4 found an uncertain attempt. Reconcile first, always. |
| `queued`, `reconciling` | `quarantined` | Tenant ownership could not be confirmed (§5.5 step 3). No adapter call, no vault read, no retry. Same transaction: lease released; `audit_events` row (`actor_kind = 'system'`, the job ID, the claimed tenant and workspace, which check failed: `workspace`, `account` or `connection`); `escalation_events` row with `reason_code = 'tenant_mismatch'` (G-B15-2). On-call is paged (`CLAUDE.md` §7). **Interim, only where migration `0002_schema_b15` is not applied:** `failed_terminal` with `last_error = {"code": "tenant_mismatch", "category": "integrity"}` (terminal, so no user or policy edge leaves it), escalation `reason_code = 'dead_letter'` with the audit row carrying `reason: tenant_mismatch`. Such a row is a permanent stop for users, policy and workers. Only authorised platform staff release it, through `operator_release_quarantined_job` (edge E23, B15-D-6, decided 2026-12-14; row `failed_terminal` → `queued` below); otherwise the content is published through a new job (new version or slot). **Interim guard (review round 2, L1):** the database does not yet block a transition out of `failed_terminal` (Gap G-B15-12), so `:retry` and `:resolve-unknown` return `409 conflict` for any job in `failed_terminal` or `quarantined`. Detecting a later change needs a database trigger (Gap G-B15-14); until then, the code path that changes a job's state raises an alert if `last_error.code = 'tenant_mismatch'`, and a periodic audit query (Proposed every 5 minutes) compares every append-only `audit_events` row carrying `reason: tenant_mismatch` with the job's current `state` and `last_error` and pages on-call if the job is no longer `failed_terminal` with that code. `failed_terminal` is left only by the late-`Published` correction below, or, for a `tenant_mismatch` job, by the operator release (E23). |
| `failed_terminal` (with `last_error.code = 'tenant_mismatch'`) | `queued` | **E23, B15-D-6. Platform operator only**, through `operator_release_quarantined_job` after the incident is closed; never through the tenant API, a worker or a policy re-evaluation (the database raises `BP005` for every other path). Audit row `publish_job.operator_released` with the operator reference and `previous_state = failed_terminal`. A released job re-runs §5.5 from step 1. |
| `quarantined` | `queued` / `cancelled` | **Platform operator only**, through the operator runbook, never through the tenant API or a policy re-evaluation. Audit row with the operator and the reason. A released job re-runs §5.5 from step 1. |
| `queued` | `paused` | Policy re-check denies for a pause in scope, or `connected_accounts.status` / `social_connections.status` is `paused`. Lease released. |
| `queued` | `held` | Policy re-check denies for any other (policy) reason. Lease released. Never used for a tenant mismatch. |
| `queued` | `needs_reauth` | Account state re-check: connection or account `status` is `needs_reauth` or `revoked`, `social_connections.token_vault_ref_id` is null, the referenced `token_vault_refs` row has `destroyed_at` set, `last_refresh_result = 'grant_revoked'`, `expires_at` (or `social_connections.token_expires_at`) is in the past, or either expiry is null and the platform token check (§5.5 step 6) did not confirm the token. Lease released. |
| `queued` | `assisted_pending` | Account state re-check: the latest `capability_snapshots` row for the account is missing, expired (`expires_at <= now()`), or `publish.<format>` is not `available`. Creates the `assisted_tasks` row pinned to the approved version. Lease released. |
| `queued` | `rate_limited` | The per-account rate window or `limit.daily_publish_limit` is reached before the send. `next_attempt_at` set. Lease released. |
| `queued`, `held`, `paused`, `rate_limited`, `needs_reauth` | `cancelled` | Allowed only before `sending`. Otherwise `409 not_cancellable`. |
| `unknown_needs_review` | `cancelled` | Outcome (c) of a human resolution: a platform operator or a tenant admin cancels. Audit row with the actor and the reason; the `unknown_outcome` escalation is resolved. `openapi.yaml` `:cancel` does not yet accept this state (Gap G-B15-13); until it does, only a platform operator cancels, through the operator runbook. |
| `sending` | `published` | `PublishOutcome.Published`. Creates one `platform_posts` row (`source automated`), sets `publish_jobs.platform_post_id`. Unique index blocks a second. |
| `sending`, `reconciling`, `unknown_needs_review`, `failed_terminal`, and `queued`, `paused`, `held`, `rate_limited`, `needs_reauth`, `failed_retryable` (edge E22 in `SCHEMA-B15-SPEC.md` §2.6, L-3) | `published` | **Late `Published` (round 2, L3):** written only by the database function `record_late_published`. an adapter call for one of the job's attempts returned `Published` after its lease was lost or the job moved on. Recorded by attempt ID, not under the lease: the attempt outcome, one `platform_posts` row and `platform_post_id`, an audit row, and any open `unknown_outcome` or `dead_letter` escalation resolved with the reason. A job in `quarantined` (or the interim `failed_terminal` with `tenant_mismatch`) records the post and attempt outcome but keeps its state for the operator. If the `platform_posts` insert conflicts with a row already recorded for the job, two posts exist: a `CLAUDE.md` §7 stop condition, escalation and page. |
| `sending` | `failed_retryable` | `NotProcessed` with a documented guarantee. |
| `sending` | `reconciling` | `Unknown`, or lease expired while `sending` (§5.6). |
| `sending` | `rate_limited` / `needs_reauth` / `failed_terminal` / `assisted_pending` | Error class `rate_limited` / `needs_reauth` / `terminal` / `permission`. The permission path also writes a new capability snapshot (`unavailable_permission`). |
| `reconciling` | `published` | `find_post` returned `Found`. Records `reconciliation_events` `matched`. |
| `reconciling` | `unknown_needs_review` | **v1:** `find_post` returned `NotFound` for a search that started at or after the latest attempt's judge time `J` (§5.1), whatever `attempt_count`; or the reconcile window passed with no successful search. Records `reconciliation_events` (`missing_on_platform` with `checked_at` = the search start, information only; or `needs_human` for the window). Escalation `unknown_outcome`. Lease released. (The target `reconciling` → `queued` / `failed_terminal` rows are in §5.8, not active in v1.) |
| `reconciling` | `reconciling` (stays) | `SearchFailed`, or the search started before `J` (§5.6); neither writes a `reconciliation_events` row. The search is retried on the next reconcile tick. |
| `unknown_needs_review` | `published` | `:resolve-unknown` with `outcome: published` and a URL that passes `validate_platform_url`. Audit event with the reviewer. |
| `unknown_needs_review` | `queued` | Outcome (b): `:resolve-unknown` with `outcome: not_published`, only while `attempt_count < max_attempts` (otherwise `409 conflict`; the person chooses `published` or cancel). Second policy check. Same transaction: the human re-send authorisation in `audit_events` (§5.1) with the reviewer; `reconciliation_events` `resolved` for the latest attempt; escalation resolved. The next dispatch sends exactly once through §5.5. |
| `failed_retryable` | `queued` | Backoff elapsed (`next_attempt_at`). If attempts are exhausted, `failed_terminal` instead. The next dispatch reconciles first; in v1 a `NotFound` then goes to `unknown_needs_review`, so even a documented not-processed failure is re-sent only after a person decides. `:retry` follows the same path (its `openapi.yaml` text, "returns to `queued`", is Gap G-B15-13). |
| `assisted_pending` | `published` | `:complete` on the assisted task. URL host and handle checked. Creates `platform_posts` with `source assisted`. |

Terminal states: `published`, `failed_terminal`, `cancelled`. Each emits a final `publish_job.state_changed`. `failed_terminal` has two exits: the late-`Published` correction, so the record matches the platform, and, for a `tenant_mismatch` job only, the operator release E23 (B15-D-6).

### 5.4 Pause and reauth propagation

- Pause checks run at dequeue and immediately before the call. **Requirement: at most 5 s from the pause commit to the
  last new `queued` → `sending` transition in its scope** (`CLAUDE.md` §4.8, P-007, NFR-PAUSE-01, acceptance A-11
  S11.1). The step 7 re-check runs in the same transaction as the intent row with the job row locked, so a pause
  committed before that transaction is always seen. A pause committed after it is an in-flight send (§5.2). Dequeue
  latency counts toward the 5 s too: a job leased before the pause must not wait more than 5 s between step 6 and
  step 7, or it re-runs step 6.
- Test: a kill-point style test (added to INT-016 and the A-11 gate) commits a pause while 50 jobs are between claim and
  step 7 and asserts that no job enters `sending` more than 5 s after the pause commit.
- A connection that goes `needs_reauth` moves every open job for its accounts to `needs_reauth`. Reauthorisation moves them back to `queued`, and the next dispatch reconciles where needed.

### 5.5 Dispatch procedure (normative, D-016 / B-15)

This is the order every publish worker follows when it takes a job. It implements the owner's decision B-15 (D-016):
the payload carries only the job ID; the worker loads and atomically claims the job in PostgreSQL, verifies idempotency
and tenant ownership, re-checks policy, pause and account state before the platform call, and reconciles before
retrying an uncertain outcome. Column and state names are those in `contracts/schema.sql`. Skipping or reordering a step
is a defect, and the kill-point tests (INT-016) cover each one. The reconciler follows steps 1–3 for jobs in
`reconciling` before it calls `find_post`.

1. **Take the ID only.** The BullMQ payload is the `publish_jobs.id` and nothing the worker trusts besides it. A payload
   that carries anything else is rejected and logged, not acted on. Log the rejected payload's keys and byte size only,
   never its values (they may carry a caption or personal data). The BullMQ job is a hint to look; Postgres decides.
2. **Claim atomically.** Resolve the job's `tenant_id` and `workspace_id` and take the lease in one statement through a
   `SECURITY DEFINER` function owned by `brandpilot_lookup`, which sets `lease_owner` and `lease_until` only if the row
   is in a dispatchable state (`queued`, `rate_limited`, `failed_retryable`), `next_attempt_at` is null or due,
   **`scheduled_for` is null or `<= now()`**, and its lease is free or expired. The worker generates a fresh random nonce
   for this claim (at least 128 bits), never a hostname or worker name; `lease_owner` stores its digest
   (`bp_lease_digest`), never the nonce, and the lease length follows §5.6.
   **Binding requirement (B15-R9, N2).** The nonce is sent only as a bound parameter (extended protocol), never inside
   SQL text, and is never logged or put in an error, metric or trace. Each worker deployment uses its own database
   login, not shared with the API, operator tooling or any other service. *Residual:* a nonce sent as a literal is
   visible in `pg_stat_activity` to other sessions of the same login and to any role with `pg_read_all_stats` or
   `pg_monitor` (monitoring agents, which may ship query samples to an external APM), and in server logs on error; a
   session that reads it can bind the job within its tenant. Bound parameters are logged too (`DETAIL: parameters:`)
   whenever `log_statement` or `log_min_duration_statement` logs the statement. **DevOps requirements (L3):** worker
   logins run with `log_parameter_max_length = 0` (`ALTER ROLE <worker login> SET …`), and monitoring roles'
   query-text sampling is off or redacted for worker logins. Workers must not run with those exposures; where one
   cannot be removed, the deployment's residual record says so. Code review of the worker and DevOps configuration
   enforce this rule; the database cannot.
   Zero rows means another worker has it, or it is not due, finished, paused or cancelled: complete the BullMQ job and do
   nothing. A claimed `rate_limited` or `failed_retryable` row first takes its §5.3 edge to `queued` (backoff or
   `retry_after` elapsed) and then continues. The claim is `claim_publish_job(job_id, nonce, lease_seconds)` (G-B15-1, closed by
   BP-SCHEMA-B15); the reconciler uses `claim_reconcile_job`, and the scheduler's sweep `lease_due_publish_jobs`. Both
   publish claims check `scheduled_for` (G-B15-5). On a database without migration `0002_schema_b15`, the worker calls
   `lease_due_publish_jobs`, treats the BullMQ message as a wake-up only, and after step 3 releases the lease of a job
   with `scheduled_for > now()`, with nothing else done. It never reads
   `publish_jobs` without RLS.
3. **Confirm ownership in the bound context.** The claim itself binds the transaction to the job and its tenant
   (`SCHEMA-B15-SPEC.md` §2.12, B15-D-5): RLS then shows the worker that tenant only, and only that job may be
   changed. The worker does **not** set `app.tenant_id`; for a worker session it is ignored, and a mismatching value
   raises `BP007`. Every **later** transaction on the job (the step 7 intent transaction, the step 8 result
   transaction, a reconcile) starts with `bind_publish_job(job_id, nonce)` (or `bind_job` for a generic job), which
   proves the nonce and re-establishes the context; zero rows means the lease is lost, so stop. Re-read the
   job under RLS in the same transaction. Proceed only if all of these hold: the row is visible; `publish_jobs.tenant_id`
   and `workspace_id` equal what the claim returned; the `connected_accounts` row for `connected_account_id` is visible
   with the same `tenant_id` and `workspace_id`; and its `social_connections` row (`connection_id`) is visible with the
   same `tenant_id` and `workspace_id`. Any mismatch is a **quarantine** (§5.3 row `queued`, `reconciling` →
   `quarantined`): release the lease, make no adapter call and no vault read, do not retry, write the audit and
   escalation rows in the same transaction, and page on-call (`CLAUDE.md` §7 stop condition). Record only which check
   failed and that the row was "not visible under this tenant". Never write another tenant's IDs into this tenant's
   rows or logs; they are what RLS hides anyway.
   **If the job row itself is not visible (review round 2, L2)**, it cannot be quarantined under RLS: an update would
   change zero rows. The worker then updates nothing, writes no tenant row, and emits a security event (structured log
   and metric `publish_job_not_visible`) carrying only the job ID, and pages on-call. The page is deduplicated on the
   job ID, because the lease will expire and the job may be claimed and fail the same way again. A platform operator
   moves the job through the operator path.
   *What this check catches:* the composite foreign keys already force the job, the account and the connection into one
   tenant, so in practice it catches a **workspace** mismatch (the `publish_jobs` and `connected_accounts` workspace
   foreign keys are independent) or a bug in RLS or in context setting. A passing step 3 is not, on its own, proof of
   cross-tenant isolation; the isolation suite is.
4. **Verify idempotency.** Under the lease: `lease_owner` is the digest of this claim's nonce; `state` is still the state the claim
   saw; `platform_post_id` is null and no `platform_posts` row exists for this `publish_job_id`
   (`platform_posts_one_per_job_uq`); `idempotency_key` is present (`publish_jobs_idempotency_uq` keeps it unique per
   account). If a post is already recorded for the job, or the latest attempt is `sending` or `unknown` with no human
   re-send authorisation, the previous outcome is uncertain or already final: go to step 5's reconcile branch. The
   reconciler, not the worker, moves the job to `published`. (Earlier attempts need no check: by step 7, each one had a
   human re-send authorisation before the next attempt was written.)
5. **Reconcile before any retry.** If `attempt_count > 0` and no human re-send authorisation refers to the latest
   attempt (§5.1), or step 4 found an uncertain attempt, move `queued` → `reconciling` and stop (§5.2). If the
   latest attempt has one and `attempt_count < max_attempts`, continue to step 6: this is the one send that resolution
   allows. A worker never sends again on a job whose latest attempt has no confirmed outcome. (Target, §5.8: a fresh
   clean-reconcile marker would also allow one send, but only after a separate owner decision activates §5.8.)
6. **Re-check policy, pause and account state.** Evaluate the dispatch checkpoint of the policy engine (ADR-0007), which
   writes a `policy_decisions` row (`action = 'publish'`) before the side effect, and read the account state:
   - pause in scope (`pauses` active at tenant, workspace, channel or campaign level) → `paused`; other deny → `held`;
   - `connected_accounts.status` and `social_connections.status` must both be `active` (`paused` → `paused`;
     `needs_reauth` or `revoked` → `needs_reauth`);
   - the token must be usable: `social_connections.token_vault_ref_id` set, and that `token_vault_refs` row has no
     `destroyed_at`, `last_refresh_result` is not `grant_revoked`, and neither its `expires_at` nor
     `social_connections.token_expires_at` has passed → otherwise `needs_reauth`. The worker checks the reference only;
     it never reads the secret (rule 4);
   - **a null expiry means "unknown", not "never expires".** If either `token_vault_refs.expires_at` or
     `social_connections.token_expires_at` is null, the worker validates the token with the platform before the send:
     in this interface that is `discoverCapabilities(account)` (§3), which calls the platform with the token and writes
     a fresh capability snapshot. Any `ConnectorError`, a timeout, or any result other than a usable grant → fail
     closed to `needs_reauth`. The check is done once per claim, in step 6; step 7 accepts the snapshot it wrote;
   - the latest `capability_snapshots` row for the account exists, has `expires_at > now()`, and has
     `publish.<format>` = `available` (§6.2) → otherwise `assisted_pending`;
   - the per-account rate window and `limit.daily_publish_limit` have room → otherwise `rate_limited`.
   Each failing branch releases the lease, follows the §5.3 row, and calls no adapter.
   **Logging rule:** logs, errors, metrics and audit detail carry `token_vault_ref_id` only. They never carry a token,
   a vault path or any `vault_path` value, or a platform URL that includes a token (for example a query string with
   `access_token=`).
7. **Write intent, then call.** In one transaction, which starts with `bind_publish_job` unless it is the claim's own
   transaction (step 3), with the job row locked: run the step 6 checks again (this is the
   "immediately before the platform call" re-check of §5.2), re-check `scheduled_for` (null or `<= now()`) and, if the
   job has a latest attempt, that a human re-send authorisation refers to it; then transition `queued` → `sending` conditional on
   `state = 'queued'`, `lease_owner` = the digest of this claim's nonce (`bp_lease_digest`, `SCHEMA-B15-SPEC.md` §2.14.3; the nonce itself is never stored) and `lease_until > clock_timestamp()` (the database checks the wall clock, not the transaction start), increment `attempt_count`, insert
   the `publish_attempts` row (`status = 'sending'`, `attempt_no` = the new count, `started_at = now()`), whose insert
   makes the database set `lease_until = D + margin` (`publish_attempts_set_call_lease`), where `D = started_at + maxCallSeconds` (§5.1, §5.6), and write the outbox event. The
   statement returns `D - clock_timestamp()`, the time left to the deadline; the worker starts its local monotonic timer
   **before** sending that statement, so its local deadline is never later than `D`. If the conditional update changes
   zero rows, the lease is lost: stop without calling. If the transaction (lock wait included) runs longer than the
   step 7 budget (Proposed 2 s, which also serves the 5 s pause rule), roll back and re-run from step 6. Commit, then
   call the adapter, aborting at the local deadline. A pause that lands after this commit
   is an in-flight send and finishes (§5.2).
8. **Record the outcome** per §5.3, from `sending`, in a transaction that starts with `bind_publish_job` (a late
   `Published` after the lease is lost goes through `record_late_published` instead). An unknown outcome or a lost lease goes to `reconciling`, never back
   to `queued`. A `Published` outcome is recorded even if the lease was lost or the job has moved on: the worker writes
   it by attempt ID (§5.3 late-`Published` row), never drops it.

### 5.6 Lease and call duration (review round 1, S2; anchored in round 2, M2, M3)

The lease must outlive every platform call made under it, and nothing may judge an attempt while its call can still
produce a post. Otherwise the reconciler can see an expired lease on a `sending` row, search, find nothing yet (the
first call is still running), and let a second send through: two posts.

- **Each adapter declares `maxCallSeconds`**: the hard timeout for one whole `publish` call, including every sub-call
  of a multi-call sequence (media container creation, processing polls, the publish call). It is a ceiling, not an
  estimate, and it may not exceed `MAX_CALL_SECONDS_CEILING` (Proposed 900 s).
- **One deadline per attempt, on the database clock.** `D = started_at + maxCallSeconds`, where `started_at` is the
  attempt row's `now()` in the step 7 transaction (transaction start, so earlier than the commit) and `maxCallSeconds`
  is the value in force for that attempt (stored as `publish_attempts.call_deadline_at`, Gap G-B15-11; until then,
  `MAX_CALL_SECONDS_CEILING` for every attempt, so a deploy that lowers an adapter's value never shortens a wait).
- **The worker enforces `D` without trusting its own clock.** The step 7 statement returns `D - clock_timestamp()`.
  The worker reads its local monotonic clock at `W0` **before** sending that statement and sets its local deadline to
  `W0 + (D - clock_timestamp())`. Since the statement runs after `W0`, the local deadline is at or before `D`. Before
  every platform sub-call the worker checks that the sub-call's own timeout ends before the local deadline; if not, it
  does not start it. The abort signal fires at the local deadline.
- **Lease length.** The claim lease (step 2) only has to cover steps 3–7; its length is within the claim function's
  fixed range (G-B15-1). Step 7's attempt row then sets `lease_until = D + margin` (in the database) (margin Proposed 30 s, covering monotonic-clock
  drift over at most `MAX_CALL_SECONDS_CEILING` and the time to record the outcome). The lease therefore covers the
  whole call by construction, whatever the call's length; it never needs to be extended past `D + margin`, because
  no call runs past `D`.
- **Heartbeat (lease confirmation).** While a call is in flight the worker confirms every 30 s, or every third of the
  remaining time if shorter, with `SELECT 1 FROM publish_jobs WHERE id = $job AND lease_owner = bp_lease_digest($nonce) AND state =
  'sending' AND lease_until > now()`. A failed confirmation (zero rows or no answer) means the lease cannot be
  confirmed: the worker starts no further sub-call, records nothing on the job except a `Published` outcome if one
  arrives (step 8), and leaves the job to the reconciler.
- **The step 7 transaction has a budget** (Proposed 2 s, lock wait included). Over budget, it rolls back and re-runs
  from step 6. This bounds the gap between `started_at` and the call's start, and serves the 5 s pause rule (§5.4).
- **The reconciler waits for the judge time.** It does not judge an attempt before `J = D + propagation delay`
  (Proposed 60 s, Gap G-A3). A search that **started** before `J` writes no `reconciliation_events` row and keeps the
  job in `reconciling`. An expired lease on a `sending` row moves it to `reconciling` only after
  `D + margin`.

**The bound, and why it prevents a lease-expiry double post.** For attempt *n*:

1. Every platform sub-call of attempt *n* starts after the step 7 commit, which is after `started_at_n`, and ends by the
   local deadline, which is at or before `D_n`. So all of attempt *n*'s platform activity lies inside
   `[started_at_n, D_n]`. Anchoring on `started_at` (the earlier of the two candidate times) can only shorten the call's
   usable window by the step 7 duration, at most the 2 s budget; it can never let the call run past `D_n`.
2. `lease_until = D_n + margin > D_n`, so the lease cannot expire while attempt *n* can still make a call, and no other
   worker can claim the job in that time.
3. In v1, attempt *n + 1* needs a human re-send authorisation for attempt *n* (§5.1), given only from
   `unknown_needs_review`, which is entered only after a search that started at or after `J_n = D_n + propagation
   delay`, or after the reconcile window, which is at least `J_n - started_at_n` long (G7); the authorisation itself
   must be dated at or after `J_n`. So attempt *n + 1*'s first sub-call starts after `J_n`: after attempt *n* ended,
   and after a post it created has had the propagation delay to become visible to `find_post` and to the person. (The
   §5.8 target gives the same bound through the marker's `checked_at >= J_n`.)
4. If attempt *n* produced a post that the search still missed, a late `Published` reply is recorded (step 8), and the
   `platform_posts_one_per_job_uq` index turns a second post into a recorded stop condition rather than a silent one.

**Residual risk.** A process frozen (for example a VM pause) between its last deadline check and its network write
could write after `D_n`. The margin and the propagation delay absorb a freeze up to their sum (90 s Proposed). A longer
freeze is not prevented by this design; it is detected by the reconciler, the late-`Published` rule and the unique
index, and is a case in the kill-point matrix (K1–K6). A platform-side idempotency key (G3), where one exists, closes it.

### 5.7 The generic `jobs` table (review round 1, S5; completed in round 2, N1, L4)

Every `jobs` kind follows the claim principle: ID-only payload, atomic by-ID claim (Gap G-B15-1), tenant set and
ownership confirmed (steps 1–3), and idempotency verified (step 4: the row is still in the state the claim set, and the
side effect was not already recorded in `result`). **A kind that calls an external service** (a social platform, a
model provider through the gateway, a customer-supplied URL, or a third-party scanner) **also runs the full pre-call
checks** immediately before each external call: the account and token re-check of step 6 for the account it touches,
the policy and pause check where ADR-0007 defines a checkpoint for that action, and a progress or intent write before
the call, so that a crash is recovered by re-checking rather than by repeating the call blindly.

**Lease (G-B15-9, closed by BP-SCHEMA-B15).** `jobs` now has `lease_owner`, `lease_until`, `next_attempt_at` and
`scheduled_for`; `claim_job` claims a due `queued` job by ID (J1) and `sweep_expired_job_leases` moves a `running` job
whose lease expired to `failed` with `error.code = 'interrupted'`. A swept job is still never re-run automatically.
The rule below described the system before the migration and is kept for a database where it is not applied:

- The claim is the conditional transition `queued` → `running` (`UPDATE jobs SET state = 'running', started_at =
  now(), version = version + 1 WHERE id = $id AND state = 'queued'` under tenant context). Exactly one worker wins.
- A `running` job is **never re-run automatically**. Without a lease, "its worker died" cannot be told apart from "its
  worker is still calling out". A sweep moves a `running` job older than its kind's ceiling to `failed` with
  `error.code = 'interrupted'`; a re-run is a new job, created by a person or by the owning service after it has
  re-read the external state.
- **The completion write is fenced** (review round 3, N1): the worker records `result`, `error` and the final state with
  `UPDATE jobs SET … , version = version + 1 WHERE id = $id AND state = 'running' AND version = $claimed_version`. Zero
  rows means the job was swept or changed: the worker discards its result, logs the job ID, and makes no further
  external call. Each kind's sweep ceiling is its longest external call plus 5 minutes, and at least 15 minutes
  (Proposed). A person who creates a re-run of a swept job accepts that the external call may happen twice; for
  `capability_probe` and `connection_disconnect` that is idempotent, and `knowledge_ingest` is metered through the
  gateway either way.
- No story that runs a `jobs` worker merges before BP-SCHEMA-B15, because without G-B15-1 a worker cannot load a `jobs`
  row from its ID at all.

Every value of `jobs.kind` in `schema.sql`:

| `jobs.kind` | External call | Checks before each external call (besides steps 1–4) |
|---|---|---|
| `capability_probe` | Yes: platform API | Account and token state (step 6). Read-only on the platform, so no pause check. |
| `connection_disconnect` | Yes: platform (`revokeGrant`) | Re-read that the connection still exists and the disconnect was not cancelled. Runs whatever the account state, because revoking is its purpose. Vault destruction happens regardless (§1 op 10). |
| `webhook_resubscribe` | Yes: platform API | Account and token state (step 6). |
| `knowledge_ingest` | Yes: customer-supplied URLs (SSRF rules) and the model gateway | Re-read that the knowledge source is still active; the gateway's policy and budget check (ADR-0004). |
| `asset_scan` | Yes, if the scanner is a third-party service | Re-read that the asset still exists and is not deleted. If the scanner is first-party, no external call. |
| `publish_request` | No: creates `publish_jobs` rows in our database | None. Publishing itself follows §5.5. |
| `publish_retry` | No: moves the publish job through §5.3 | None. The publish worker runs §5.5; this job never calls an adapter. |
| `publish_cancel` | No | None. Cancellation follows the §5.3 `cancelled` row. |
| `knowledge_delete` | No: our database and first-party object storage | Re-read that the request is still valid and not cancelled before each delete. |
| `asset_delete` | No: first-party object storage | Re-read that the request is still valid and not cancelled before each delete. |
| `audit_export` | No: first-party object storage | None. |
| `data_request_export` | No: first-party object storage | None. |
| `data_request_erasure` | No: our database, first-party object storage and the vault | Re-read that the request is still valid before each delete. If erasure must revoke a platform grant, it enqueues a `connection_disconnect` job and never calls the platform itself. |

A new kind is added to this table, with its checks, in the same PR that adds the kind to `schema.sql`.

### 5.8 Target: automatic re-send after a clean reconcile (NOT ACTIVE IN v1)

**Status: target behaviour, not active in v1.** Its precondition, Gap G-B15-10, is closed by BP-SCHEMA-B15
(`reconciliation_events` insert-only, `missing_on_platform` rows written only through the reconciler's definer function,
`publish_attempts.started_at` and `call_deadline_at` immutable). That does **not** activate it: activation is a separate
owner decision and contract change, and no database object reads a `missing_on_platform` row to permit a send. Until
then §5.1–§5.5 apply as written: after an attempt,
only a human resolution allows a send. No interim trust rule exists. Review round 3 showed that any rule which checks a
mutable marker can be fooled by an `UPDATE` (a double post) or can strand a job, so none is used.

- **Clean reconcile.** A `reconciliation_events` row for the job with `result = 'missing_on_platform'` and
  `publish_attempt_id` = the latest attempt's `id`, whose `checked_at` is the **time the platform search started**:
  the reconciler reads `clock_timestamp()` from the database immediately before it calls `find_post` and writes that
  value explicitly. It counts only if `J <= checked_at <= now()` and `checked_at` is no older than the clean-reconcile
  TTL (Proposed 10 minutes, G7). A search that started before `J` writes no row.
- **One send per clean reconcile.** The send it allows inserts a new attempt, which becomes the latest attempt, so the
  marker no longer counts. A stale marker sends the job back to `reconciling`, which searches again.
- **Transitions that change when the target is active:**
  - `queued` → `sending` also allowed when the latest attempt has a fresh clean reconcile (in addition to a human
    re-send authorisation);
  - `reconciling` → `queued`: `NotFound` from a search that started at or after `J`, `attempt_count < max_attempts`;
    same transaction: the marker, lease released, job re-enqueued by ID. A successful search wins over the window;
  - `reconciling` → `failed_terminal`: as above, attempts exhausted; escalation `dead_letter`;
  - `reconciling` → `unknown_needs_review` then needs the window to pass with **no** successful search, which keeps it
    mutually exclusive with the two rows above.
- **The §5.6 bound still holds**, through `checked_at >= J_n`: attempt *n + 1* cannot start before `J_n`.

Activating the target is a contract change to this section and needs `bp-security` review.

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
    "publish.video":    { "status": "unavailable_platform" },
    "publish.story":    { "status": "unavailable_account_type" },
    "publish.text":     { "status": "unavailable_platform" },
    "insights.read":    { "status": "unavailable_permission", "required": "instagram_manage_insights" }
  },
  "unknown_reason": null,
  "captured_at": "2026-12-20T09:00:00Z",
  "expires_at": "2026-12-21T09:00:00Z"
}
```

Capability keys in v1: `publish.image`, `publish.carousel`, `publish.reel`, `publish.story`, `publish.video`, `publish.text`, `insights.read` (`publish.video` added by BP-SCHEMA-B15, G-B15-3, decision D-2; `capability_snapshots_keys_ck` rejects any other key). Comments and DM keys are out of v1. Their absence is not "unavailable"; the product does not show them.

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
| G7 | Reconcile window length (30 minutes is Proposed), and the clean-reconcile TTL (10 minutes), lease margin (30 s) and propagation delay (60 s), also Proposed (§5.1, §5.6, §5.8). Tune the window together with the 900 s ceiling: in v1 `J` is about 16 minutes after the attempt starts, so a 30-minute window and a 15-minute reconcile tick leave at most one search between `J` and the window, and many unknown outcomes will reach a person (fail-safe). The window must never be shorter than `J - started_at` | Backend and QA | Tuned with the kill-point matrix. |
| G-B15-1 | No by-ID claim function, so a worker cannot load a job from an ID-only payload under forced RLS (§5.5 step 2) | Architect + Security | `schema.sql` adds the `SECURITY DEFINER` claim functions (Proposed design in `docs/DECISIONS.md`). **Closed by BP-SCHEMA-B15:** `claim_publish_job`, `claim_reconcile_job` and `claim_job`. `workflow_runs` is not in v1 (D-1, Proposed). |
| G-B15-2 | No escalation reason code for a tenant-ownership mismatch (§5.5 step 3) | Architect + Security | `escalation_events.reason_code` gains `tenant_mismatch`. **Closed by BP-SCHEMA-B15** (`escalation_events_reason_code_ck`). |
| G-B15-3 | Job format `video` has no `publish.video` capability key, so it always fails closed (§5.5 step 6, §6) | Architect + Integrations | `schema.sql` and §6 agree. **Closed by BP-SCHEMA-B15:** `publish.video` in §6.1 and `capability_snapshots_keys_ck` (D-2, Proposed). |
| G-B15-4 | No `quarantined` value in `publish_jobs.state` or `PublishJobState`, so a tenant mismatch cannot be quarantined yet (§5.3, §5.5 step 3). Interim: `failed_terminal` with `last_error.code = 'tenant_mismatch'` | Architect + Security | `schema.sql` and `openapi.yaml` add the state with operator-only exits. **Database half closed by BP-SCHEMA-B15** (state, operator-only exits E19). **API half open:** `PublishJobState` gains `quarantined` in contract proposal P-010 item 2. |
| G-B15-5 | `lease_due_publish_jobs` ignores `scheduled_for` (§5.5 step 2). Interim: the worker checks it after step 3 and releases the lease | Architect | The function checks `scheduled_for IS NULL OR scheduled_for <= now()`. **Closed by BP-SCHEMA-B15.** |
| G-B15-6 | `SECURITY DEFINER` functions use `search_path = pg_catalog, public`, without `pg_temp` last, so temp tables can shadow relations | Architect + Security | Every definer function pins `search_path = pg_catalog, public, pg_temp`. **Closed by BP-SCHEMA-B15**; `security_self_check()` enforces it. |
| G-B15-7 | `brandpilot_lookup` has `UPDATE` on every column of `publish_jobs`, and app and worker roles can create temp tables | Architect + Security | Grant narrowed to the claim columns; `TEMP` revoked. **Closed by BP-SCHEMA-B15**: column-level grants; `TEMPORARY` revoked from `PUBLIC`. |
| G-B15-8 | `openapi.yaml` (pause operation, line 1447) still says the pause target is under 60 seconds; §5.4 requires 5 s | Architect | `openapi.yaml` says 5 s. **Open:** contract proposal P-010 item 1 in `docs/DECISIONS.md` (`openapi.yaml` is changed only in its own PR). |
| G-B15-9 | The generic `jobs` table has no `lease_owner`, `lease_until`, `next_attempt_at` or `scheduled_for`, so neither a lease nor the Proposed `claim_job` is possible (§5.7). Interim: claim by the conditional `queued` → `running` transition; a `running` job is never re-run automatically | Architect + Security | `schema.sql` adds the columns and `claim_job`. **Closed by BP-SCHEMA-B15**, with `sweep_expired_job_leases`. |
| G-B15-10 | `reconciliation_events` and `publish_attempts` are not append-only: app and worker can `UPDATE` (and app can `DELETE`) them, so a clean-reconcile marker or an attempt's `started_at` can be changed after the fact (§5.1). Interim: no marker is trusted; no automatic re-send after an attempt (§5.1), only a human resolution | Architect + Security | `reconciliation_events` is insert-only (REVOKE UPDATE, DELETE; no-mutation trigger), `missing_on_platform` rows are written only through a reconciler or `:resolve-unknown` definer function, and `publish_attempts.started_at` and `call_deadline_at` are immutable. **Closed by BP-SCHEMA-B15.** This does not activate automatic re-send (§5.8): that is a separate owner decision. |
| G-B15-11 | `publish_attempts` does not record the call deadline, so `maxCallSeconds` is not fixed per attempt (§5.1, §5.6). Interim: `D` uses `MAX_CALL_SECONDS_CEILING` (900 s Proposed) | Architect | `publish_attempts.call_deadline_at` exists, is set in step 7 and is immutable. **Closed by BP-SCHEMA-B15** (backfill `started_at + 900 s`). |
| G-B15-12 | Nothing in the database blocks a transition out of `failed_terminal` (or the future `quarantined`), and `openapi.yaml` `:resolve-unknown` documents no `409` for them (`:retry` already has `409 conflict` for "not retryable in the current state") (§5.3). Interim: the API returns `409 conflict` for them | Architect + Security | A transition trigger allows only the operator path and the late-`Published` correction; `openapi.yaml` documents the `409`. **Database half closed by BP-SCHEMA-B15** (`publish_jobs_transition_guard`). **API half open:** the `409` on `:resolve-unknown`, contract proposal P-010 item 3. |
| G-B15-13 | `openapi.yaml` does not describe the v1 human-gated retry: `:cancel` (line 2411) does not accept `unknown_needs_review`, and `:retry` (line 2436) says a not-found reconcile "returns to `queued`" (§5.3) | Architect | `:cancel` accepts `unknown_needs_review` for operators and tenant admins; `:retry` and `:resolve-unknown` describe the v1 rule. **Database half closed by BP-SCHEMA-B15** (`cancel_unknown_publish_job`, `operator_cancel_publish_job`). **API half open:** contract proposal P-010 item 4. |
| G-B15-14 | No database trigger records or blocks a change to a `tenant_mismatch` job, so the alert depends on the code path and a sweep (§5.3) | Architect + Security | A trigger on `publish_jobs` writes an audit row and raises an alert on any change to `state` or `last_error` of such a job (with G-B15-12). **Closed by BP-SCHEMA-B15** (`publish_jobs_tenant_mismatch_watch`, `BP005` lock). |
