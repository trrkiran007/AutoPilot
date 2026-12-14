# Events (Governed v1)

**Status:** Proposed. Two catalogues: (A) the **SSE** events a browser receives on `GET /api/v1/events`, and (B) the **internal domain events** written to the transactional outbox and consumed by workers. Both use one naming rule.

**Naming rule:** `<aggregate>.<change>`, lowercase, one dot, underscores allowed (`publish_job.updated`). The schema's `outbox_events.event_type` check enforces this. Control frames (`resync_required`) are not stored in the outbox and have no dot.

**Source of truth:** `contracts/openapi.yaml` (`/events`), `docs/01-discovery/frontend/frontend-architecture.md` section 6 (the FE event contract, `Gap` G-FE-01 and G-FE-11), `contracts/schema.sql` (`outbox_events`).

---

## 1. Transport and envelope

- **Endpoint:** `GET /api/v1/events?workspace_id={uuid}`. `text/event-stream`. Cookie session. One stream per workspace per browser, shared across tabs by the FE leader tab.
- **Frame:**

```
id: 184223
event: publish_job.updated
data: {"v":1,"type":"publish_job.updated","occurred_at":"2026-12-20T05:31:02Z","workspace_id":"3f2c...","correlation_id":"c3d1...","payload":{...}}

```

- `id` is the outbox sequence (`outbox_events.id`), monotonic within the tenant.
- `data.v` is the envelope version. Breaking payload changes bump it. Additive changes do not.
- **Ordering and staleness:** every payload that describes a resource carries `version` (the resource's optimistic-lock version). The client ignores any event whose `version` is not newer than its cached one (FE rule).
- **Heartbeat:** a comment frame `: ping` every 15 seconds. Not an event.
- **Resume:** the client sends `Last-Event-ID`. The server replays events with `id` greater than that value for the same tenant and workspace, from the last **5 minutes** (Proposed). Older gaps get `resync_required`, and the client refetches its queries.
- **Auth and scope:** the server filters every event by `tenant_id` and `workspace_id`. A session whose membership is revoked gets `membership.changed` (revoked) and the stream closes. A signed-out session gets `session.revoked` and closes.
- **Limits:** at most 2 open streams per session. Connect attempts are rate-limited (Proposed: 10 per minute per session).
- **Payload rule:** ids, states, counts and versions only. No captions, personal data, tokens, signed URLs or raw platform payloads. The client fetches details through the REST resource.
- **Relay:** a worker reads `outbox_events` in id order and pushes to the stream fan-out. It sets `published_at`. The `published_at` update is the only write a worker makes to the outbox (schema grants).

---

## 2. SSE catalogue (what the browser receives)

| Event | When | Payload (keys) | Producer | Consumers (client) | FE query to invalidate |
|---|---|---|---|---|---|
| `job.updated` | An async job changes state (`jobs` table: probe, ingest, export, deletion, disconnect) | `job_id`, `kind`, `state`, `progress` `{done,total}`, `result_ref`, `version` | jobs service | Job progress UI, ON-03 import progress (via `import.progress`), any screen that awaits a job | `['jobs', job_id]` |
| `publish_job.updated` | A publish job (one account target) changes state | `publish_job_id`, `publish_request_id`, `connected_account_id`, `content_item_id`, `state`, `previous_state`, `attempt_count`, `next_attempt_at`, `reason_code`, `version` | publish worker, reconciler, assisted-task service | CAL-01 chips, PUB-01 queue, PUB-02 timeline | `['publish-jobs']`, `['calendar']`, `['publish-jobs', id]` |
| `connection.health_changed` | A connection or account changes health (`active`, `needs_reauth`, `paused`, `revoked`), or token expiry is near | `connection_id`, `connected_account_ids`, `status`, `status_reason`, `token_expires_at`, `version` | token refresher, webhook worker, disconnect job | CH-01, CH-03, CC-01 failed-items widget | `['social','connections']`, `['social','accounts']` |
| `capability.snapshot_changed` | A new capability snapshot is stored for an account | `connected_account_id`, `snapshot_id`, `captured_at`, `changed_keys` (for example `["publish.reel"]`) | capability prober | CH-03 CapabilityMatrix, composer format picker | `['social','accounts',id,'capabilities']` |
| `approval.changed` | An approval request changes status, or a reviewer's decision lands | `approval_request_id`, `content_version_id`, `content_item_id`, `status`, `decided_by_kind`, `version` | approval service (including external decisions) | APR-01 queue, APR-02 review (shows the conflict banner if the version changed under an open review) | `['approvals']`, `['approvals', id]` |
| `content.version_changed` | A new content version is saved, or the item's current or approved version moves | `content_item_id`, `current_version_id`, `approved_version_id`, `status`, `version` | content service | CNT-02 (conflict banner if this is not the user's own save), CAL-01 | `['content', id]`, `['content']` |
| `pause.changed` | A pause is created, lifted or expires | `pause_id`, `scope_level`, `scope_id`, `workspace_id`, `state`, `affected_jobs`, `version` | pause service | CC-01 PauseControl, AUT-01 pause history, all publish screens (show paused state) | `['pauses']`, `['publish-jobs']` |
| `import.progress` | Brand knowledge ingestion moves (URL fetch, indexing) | `knowledge_source_id`, `brand_id`, `status`, `chunk_count`, `done`, `total` | ingest worker | ON-03 ImportProgress, BR-07 | `['knowledge', id]`, `['brands', id, 'knowledge-sources']` |
| `asset.changed` | An upload is verified (ready or rejected), or an asset is deleted | `asset_id`, `status`, `provenance`, `rejection_reason`, `version` | asset service | STU-03 library, CNT-02 media picker | `['assets']`, `['assets', id]` |
| `assisted_task.changed` | A manual publish task opens, is completed or expires | `assisted_task_id`, `publish_job_id`, `state`, `due_at`, `version` | assisted-task service | PUB-01, CC-01 (manual tasks), APR-02 | `['assisted-tasks']` |
| `escalation.opened` | An escalation is created (dead letter, unknown outcome, capability blocked, budget exhausted, tenant mismatch) | `escalation_id`, `reason_code`, `subject_type`, `subject_id`, `state` | escalation service | CC-01 attention widget, notification drawer | `['escalations']`, `['dashboard']` |
| `usage.threshold_reached` | A meter crosses 80% of cap, or reaches it | `meter`, `period`, `state` (`warning_80`, `exhausted`), `used`, `cap` | metering | BL-03 usage meter, overage notice, CC-01 | `['usage']`, `['tenant','entitlements']` |
| `membership.changed` | The caller's role changes, or membership is revoked | `membership_id`, `workspace_id`, `role`, `revoked` (bool) | members service | Client re-reads `/me`. If revoked, the stream closes and the scope is cleared (FE rule R3). | `['me']` |
| `session.revoked` | The caller's session is revoked (sign-out elsewhere, or security action) | `session_id`, `reason` (`signed_out`, `revoked_by_user`, `security`) | auth service | Client clears the query cache and signs out across tabs (BroadcastChannel) | none, the stream closes |
| `data_request.updated` | A DPDP request changes state | `data_request_id`, `kind`, `state`, `due_at`, `version` | data requests service | ST-05 privacy page | `['data-requests']` |
| `resync_required` | Last-Event-ID is older than the replay window, or the stream was over capacity | `reason` (`replay_window_exceeded`, `stream_restarted`) | stream server (control frame, not stored) | Client invalidates all queries for the workspace and reconnects with no `Last-Event-ID` | all for workspace |

**Renamed in this contract.** The FE architecture doc used `job.updated` for publish-job state. This file splits it: `job.updated` is for the async `jobs` table, and `publish_job.updated` is for publish state. The FE should update section 6.2 (Gap G-FE-11 is closed by the publish-state contract in `connector-interface.md` section 5).

**Not streamed.** Calendar entries are not a separate event. They are derived from `publish_job.updated` and `content.version_changed`. Policy decisions, audit events and metrics are fetched on navigation, not pushed, to keep the stream small.

---

## 3. Internal domain events (outbox and workers)

Written in the same transaction as the state change (transactional outbox). Consumers are workers or services. The SSE relay maps a subset of these to the browser events in section 2 (for example `publish_job.state_changed` becomes `publish_job.updated`, and `pause.created` or `pause.lifted` both become `pause.changed`). A row not in the mapping is not streamed.

| Event | Payload (keys) | Producer | Consumers | Notes |
|---|---|---|---|---|
| `brand.profile_version_created` | `brand_id`, `version`, `content_hash` | brand service | audit writer; quality gate (marks drafts that cite an older version as `stale_brand_context`) | Immutable version. |
| `brand.rule_changed` | `brand_id`, `rule_key`, `version`, `active` | brand service | audit writer; quality gate | |
| `knowledge.source_status_changed` | `knowledge_source_id`, `brand_id`, `status`, `chunk_count`, `failure_reason` | ingest worker | SSE relay (`import.progress`); audit writer | `blocked_ssrf` is audited with the host only. |
| `content.version_saved` | `content_item_id`, `content_version_id`, `content_hash`, `created_by_kind` | content service | quality gate; SSE relay | Runs checks synchronously on save, and this event records the result. |
| `content.quality_checked` | `content_version_id`, `verdicts` (check, verdict, reason codes) | quality gate | approval service (blocks submit on `block`); SSE relay | `escalate` routes to a person. |
| `approval.requested` | `approval_request_id`, `content_version_id`, `reviewer_ids` | approval service | notifier (email, in-app); audit writer | |
| `approval.decided` | `approval_request_id`, `status`, `content_version_id`, `actor_kind`, `actor_ref` | approval service | publish gate (approved versions become schedulable); notifier; audit writer; SSE relay | Carries the decision actor, never the note text. |
| `approval.superseded` | `approval_request_id`, `replaced_by_content_version_id` | content service | approval service (closes pending request); audit writer | A newer version was saved while a request was open. |
| `approval.external_link_issued` | `approval_request_id`, `external_link_id`, `expires_at` | approval service | audit writer | The token is never in the payload. |
| `approval.external_link_used` | `approval_request_id`, `external_link_id`, `decision` | external approval service | approval service (records decision); audit writer | |
| `approval.external_link_revoked` | `approval_request_id`, `external_link_id` | approval service | audit writer | |
| `policy.decision_recorded` | `decision_id`, `action`, `subject_type`, `subject_id`, `result`, `reason_code` | policy engine | audit writer (adds `policy_decision_id` to the side effect's audit event) | Written before every side effect. |
| `pause.created` | `pause_id`, `scope_level`, `scope_id`, `workspace_id`, `until` | pause service | publish dispatcher (stops dequeuing in scope); SSE relay; audit writer; notifier (tenant pause notifies owner) | Dispatch stops within 5 s of the pause commit (`connector-interface.md` §5.4, NFR-PAUSE-01). |
| `pause.lifted` | `pause_id`, `scope_level`, `scope_id`, `lifted_by_kind` | pause service | publish dispatcher (moves `paused` jobs to `queued` after re-check); SSE relay; audit writer | |
| `publish.requested` | `publish_request_id`, `publish_job_ids`, `content_version_id`, `approval_request_id` | publish service | dispatcher (queues); audit writer | |
| `publish_job.state_changed` | `publish_job_id`, `publish_request_id`, `previous_state`, `state`, `attempt_no`, `reason_code`, `version` | publish worker, reconciler, assisted-task service, and the database guard functions (human resolution, late `Published`, operator release or cancel; BP-SCHEMA-B15) | SSE relay (`publish_job.updated`); escalation service; notifier; metrics | Single source for every state transition in `connector-interface.md` section 5. |
| `publish_attempt.started` | `publish_attempt_id`, `publish_job_id`, `attempt_no` | publish worker | reconciler (watches `sending` rows past lease) | Written before the platform call. |
| `publish_attempt.finished` | `publish_attempt_id`, `publish_job_id`, `status`, `error_class`, `platform_code` | publish worker | reconciler (on `unknown`); usage metering (`publish_attempt` meter); audit writer | `platform_code` only. |
| `reconcile.completed` | `publish_job_id`, `result` (`matched`, `missing_on_platform`, `needs_human`), `match_method`, `checked_at` | reconciler | publish worker (moves job); audit writer | `SearchFailed` produces no event of this kind. |
| `platform_post.recorded` | `platform_post_id`, `publish_job_id` (or null), `connected_account_id`, `source` (`automated`, `assisted`), `published_at` | publish worker, assisted-task service, and the database guard functions `resolve_unknown_publish_job` (`published`) and `record_late_published`, which write it in the same transaction as the post (BP-SCHEMA-B15) | metrics fetcher (schedules post metrics); SSE relay (`publish_job.updated` for automated); audit writer | |
| `platform_post.reconciled` | `platform_post_id`, `state` (`live`, `deleted_on_platform`, `edited_on_platform`, `failed`), `checked_at` | reconciler (daily) | audit writer; escalation (on drift) | Drift is reported, never auto-corrected. |
| `assisted_task.opened` | `assisted_task_id`, `publish_job_id`, `content_version_id`, `due_at`, `reason_code` | assisted-task service | notifier; SSE relay (`assisted_task.changed`) | Payload pinned to one version. |
| `assisted_task.completed` | `assisted_task_id`, `platform_post_id`, `completed_by_kind`, `completed_by_ref` | assisted-task service | publish job state (moves to `published`); SSE relay; audit writer | URL is checked before this event is written. |
| `assisted_task.expired` | `assisted_task_id`, `due_at` | assisted-task scheduler | escalation service (to workspace admin); SSE relay | |
| `escalation.opened` | `escalation_id`, `reason_code`, `subject_type`, `subject_id`, `workspace_id` | escalation service | notifier; SSE relay (`escalation.opened`); audit writer | |
| `escalation.resolved` | `escalation_id`, `resolved_by_kind`, `resolved_by_ref` | escalation service | SSE relay; audit writer | Escalations are never auto-resolved by a model. |
| `capability.snapshot_recorded` | `connected_account_id`, `snapshot_id`, `changed_keys` | capability prober | publish dispatcher (re-checks queued and held jobs whose format changed); SSE relay; audit writer | |
| `connection.health_changed` | `connection_id`, `status`, `reason_code` | token refresher, webhook worker, disconnect job | publish dispatcher (holds jobs for `needs_reauth`); SSE relay; notifier; audit writer | |
| `connection.disconnect_requested` | `connection_id`, `requested_by_ref` | connections service | disconnect job; audit writer | |
| `connection.disconnected` | `connection_id`, `vault_paths_destroyed` (count) | disconnect job | audit writer (no personal data); SSE relay | Vault destruction is confirmed before this event is written. |
| `webhook.received` | `webhook_event_id`, `platform`, `dedupe_key` | webhook endpoint | webhook worker | Raw body is in the encrypted row, not in the event. |
| `webhook.processed` | `webhook_event_id`, `platform`, `events_applied` | webhook worker | audit writer (optional, sampled) | |
| `webhook.failed` | `webhook_event_id`, `platform`, `error_class`, `attempt_count` | webhook worker | webhook worker (retry); escalation service once dead | |
| `usage.recorded` | `usage_ledger_id`, `meter`, `quantity`, `period`, `cost_paise` | metering service | cap check consumers (threshold); SSE relay on threshold | Written in the same transaction as the counter update. |
| `usage.threshold_reached` | `meter`, `period`, `state` (`warning_80`, `exhausted`), `used`, `cap` | metering service | SSE relay; notifier; generation gateway (refuses on `exhausted`) | |
| `metrics.fetched` | `platform_post_id`, `as_of`, `state_summary` (count of values vs states) | metrics fetcher | analytics read model | Values stored in `post_metrics`. Not audited (routine read). |
| `data_request.opened` | `data_request_id`, `kind`, `subject_relation` | data requests service | data request worker (creates job); audit writer | No personal data. |
| `data_request.completed` | `data_request_id`, `kind`, `result_job_id` | data request worker | SSE relay (`data_request.updated`); audit writer | |
| `invitation.accepted` | `invitation_id`, `workspace_id`, `membership_id`, `role` | members service | SSE relay (`membership.changed` to the new member's other sessions); audit writer | |
| `membership.role_changed` | `membership_id`, `workspace_id`, `old_role`, `new_role` | members service | SSE relay (`membership.changed`); audit writer | Last tenant owner guard is applied before this event. |
| `membership.revoked` | `membership_id`, `workspace_id` | members service | SSE relay (`membership.changed` with `revoked`, then close); audit writer | |
| `session.revoked` | `session_id`, `reason` | auth service | SSE relay (`session.revoked`, then close) | |
| `audit.exported` | `export_job_id`, `workspace_id`, `from`, `to`, `row_count` | audit service | audit writer (the export itself is an event) | |
| `job.state_changed` | `job_id`, `kind`, `state`, `version` | jobs service | SSE relay (`job.updated`) | |

---

## 4. Consumer rules (all workers)

1. **Idempotent consumers.** Each consumer keys its effect on the outbox `id` (or the aggregate version), so a redelivered event does nothing twice.
2. **No cross-tenant reads.** A consumer sets `app.tenant_id` from the event row before any read or write (schema section 9, `lease_due_publish_jobs` shows the pattern).
3. **Ordering.** Per aggregate, events are consumed in `version` order. A consumer that receives a lower version than it has applied skips the event and logs it.
4. **Failure.** A consumer retries with backoff. After the cap, the event goes to a dead-letter table and opens an `escalation.opened` (`reason_code` `dead_letter`).
5. **Payload hygiene.** Events carry ids, states and counts. Personal data, tokens, signed URLs and content text never appear in an event. The audit writer adds the human-readable summary from the source row, not from the event.

---

## 5. Open items

| # | Item | Owner | Closes when |
|---|---|---|---|
| E1 | Replay window (5 minutes proposed) against the SSE load test | Backend and DevOps | Load test on the week 9 and 13 soak runs |
| E2 | Whether `publish_job.updated` needs a per-target and a per-request event | Frontend and backend | FE confirms the CAL-01 and PUB-01 data needs |
| E3 | Push for the Command Centre (G-FE-01 event endpoint, now specified here) | Architect | Accept this file in the week 1 or 2 ADR |
| E4 | Dead-letter table for failed consumers | Backend | Schema change in the next migration |
