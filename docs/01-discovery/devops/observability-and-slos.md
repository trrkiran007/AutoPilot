# Observability and SLOs

Seat: DevOps / Platform. Date: 2026-12-13. Labels: **Decided**, **Proposed**, **Gap**.
Blueprint sections used: §5 (OpenTelemetry), §14 (observability, load), §17 (duplicate posts, failures), §18 (alerts tested).

## 1. Stack

- **Decided (blueprint §5):** structured logs, OpenTelemetry traces, metrics, error reporting and dashboards.
- **Proposed:** instrument with the **OpenTelemetry SDK** in FastAPI and the worker, and in the web app for traces that start in the browser. Export through an **OpenTelemetry Collector** running as a sidecar or as a small ECS service. The Collector can redact fields and drop noisy spans before they cost money.
- **Proposed backend: Grafana Cloud** for metrics, logs and traces. Pricing checked 2026-12-13 on [grafana.com/pricing](https://grafana.com/pricing/): free tier with 10k active series, 50 GB logs and 14-day retention ([free tier](https://grafana.com/products/cloud/free-tier)). Pro is a $19 monthly platform fee plus usage, with metrics from about $6.50 per 1k series and logs at about $0.40 per GB written (third-party summaries, so verify).
- **Proposed error tracking: Sentry** for exceptions in API, worker and web. Sentry's free tier covers the pilot; a paid team plan is likely from early launch. **Gap: verify Sentry plan limits.**
- **Why not Datadog:** the list-price model per host, per log and per custom metric is expensive at this scale, and a small team cannot easily control cardinality. Revisit only if the company already has a Datadog contract.
- **Why not self-host Prometheus, Loki and Tempo:** it is cheap on paper but takes the same DevOps time as the rest of the platform. Not for v1.
- **Gap: data location of Grafana Cloud and Sentry.** Logs can contain personal data (inbox messages, names, phone numbers in error payloads). Owner: DevOps with Legal. Until this is answered, the Collector must **drop or hash** message bodies, tokens, emails and phone numbers before export (see §6).

## 2. Correlation and tracing

- **Proposed:** each request has a `correlation_id` (accepted from `X-Request-Id` or generated), a `tenant_id`, a `workspace_id`, and a `workflow_run_id` or `publish_job_id` where relevant. These go on every log line and span. Blueprint §7 asks for correlation IDs.
- **Proposed:** a publish job is traced end-to-end: `api.schedule` → `job.enqueue` → `worker.claim` → `policy.check` → `platform.publish` → `webhook.receive`. Use the job ID as the trace linking key, so a support case can be traced from a single ID.
- **Proposed:** AI calls are child spans of the workflow step, with attributes: `model`, `provider`, `prompt_version`, `input_tokens`, `output_tokens`, `cost_usd`, `latency_ms`, `tenant_id`. No prompt or completion text in traces by default.

## 3. Logging rules

- **Proposed:** JSON logs, UTC timestamps, one event per line, levels used consistently.
- **Must not log:** access tokens, refresh tokens, app secrets, webhook signatures in full, passwords, Aadhaar, PAN, bank or card data, raw message bodies by default. Use a redaction filter in the logger plus a Collector processor as a second line.
- **Audit events are not logs.** Blueprint §4 and §6 need immutable audit events for generation, edits, approvals, policy decisions, publication and replies. They go to a separate append-only table, and optionally to S3 with Object Lock (WORM). Application logs must not be the only audit record.
- **Log retention (Proposed):**
  - Application logs: 30 days hot in Grafana, then expire.
  - Security and access logs (auth events, admin actions, CloudTrail): 180 days minimum, with the CERT-In log rule in mind (see `security-and-compliance.md`).
  - Audit events: per the Legal retention schedule (**Gap**; owner Legal).

## 4. Metrics and SLIs

Each SLI is measured at the point the user or the platform experiences it, not at the process. Targets are **Proposed** and are for the pilot unless stated.

| # | SLI | Definition | Pilot target (30 days) | GA target | Source metric |
|---|---|---|---|---|---|
| S1 | **Publish success rate** | Publish jobs that reach `published` ÷ publish jobs that reached `due` and were not cancelled or paused by a human. Platform-side rejections counted separately as `rejected_by_platform`. | ≥ 98% | ≥ 99.5% | `publish_jobs_total{state}` |
| S2 | **Publish timeliness** | Time from scheduled time to actual publish, p95 | ≤ 2 min p95 | ≤ 60 s p95 | `publish_latency_seconds` |
| S3 | **Duplicate publish rate** | Platform posts created per content version. Must be 0. | 0 | 0 (any value is a sev-1 review) | `platform_posts_duplicate_total` |
| S4 | **Queue depth and lag** | Jobs due but unclaimed for more than 60 s | Alert at 50 jobs or 60 s oldest | Same | `queue_oldest_due_age_seconds`, `queue_depth` |
| S5 | **Token-expiry pipeline** | % of connections with a token expiring in under 14 days that have a refresh attempt and a user notification | 100% of expiring tokens notified 14 days ahead | Same | `token_expiry_days_remaining`, `token_refresh_total{result}` |
| S6 | **Connection health** | % of connected accounts with a healthy capability snapshot refreshed in last 24 h | ≥ 95% | ≥ 99% | `capability_snapshot_age_seconds` |
| S7 | **Webhook lag** | Time from provider event timestamp to processed state, p95; and webhook signature failures | p95 ≤ 60 s; signature failures alert on any spike | p95 ≤ 30 s | `webhook_lag_seconds`, `webhook_signature_fail_total` |
| S8 | **Webhook processing success** | Processed without error or moved to retry or DLQ | ≥ 99.5% | ≥ 99.9% | `webhook_events_total{outcome}` |
| S9 | **Model latency** | p50 and p95 per model route and per task type | p95 under the route budget (set per route, Gap until AI seat sets it) | Same | `ai_latency_seconds{model,task}` |
| S10 | **Model cost per tenant** | Cost per tenant per day against that tenant's plan allowance | Alert at 80% of allowance, hard stop at 100% | Same | `ai_cost_usd{tenant,model}` |
| S11 | **Policy decision errors** | Policy engine failures (fail-closed decisions) | 0 unexplained | Same | `policy_errors_total` |
| S12 | **API availability** | Successful (non-5xx) responses ÷ total, excluding client 4xx | 99.5% monthly | 99.9% monthly | `http_requests_total{status}` |
| S13 | **Inbox ingest freshness** (from Phase 12) | Time from a permitted inbound event to visible in inbox | p95 ≤ 60 s | Same | `inbox_ingest_lag_seconds` |

**Notes on S1 and S3:**
- S1 must separate platform errors from our errors. A Meta outage is not our failure, but a failure we caused is. The count of `rejected_by_platform` should be reported beside S1, not hidden in it.
- S3 is the most important safety number in the product (blueprint §17: duplicate posts). Any non-zero value pages a human.

## 5. Error budgets and SLO policy

- **Proposed:** an error budget is calculated monthly for S1, S2 and S12. For example, 99.5% availability gives about 3.6 hours of budget per 30 days.
- **Proposed policy:**
  - Budget more than 50% spent in a month: freeze non-critical feature releases and do reliability work.
  - Budget exhausted: freeze all releases except fixes, until a review is done.
- **Proposed:** the pilot does not need a formal SLO program. It needs the SLIs measured and dashboards visible, plus a weekly 15-minute review.
- **Gap:** the publish SLO depends on Meta's own publish latency and rate limits, which are not under our control. Owner: Integrations seat to document platform rate limits per account.

## 6. Dashboards

- **Proposed, four dashboards only at pilot:**
  1. **Publish health:** S1, S2, S3, S4, queue depth by platform and by tenant, retries, dead-letter count.
  2. **Connections and tokens:** S5, S6, token expiry buckets, refresh failures, webhook lag and failures (S7, S8).
  3. **AI:** S9, S10, token use, cost per tenant per day, fallback use, schema validation failures.
  4. **Platform (RED and USE):** API and worker request rate, error rate, duration, DB connections, Redis memory, ECS task health, RDS CPU and storage.
- **Proposed:** a tenant-level view for support, filtered by `tenant_id`, with personal data excluded.
- **Proposed PII processor:** the Collector's `transform` or `redaction` processor hashes emails, phone numbers and token-like strings in all exported telemetry.

## 7. Alerting and on-call

Principles: page only for things a human must act on now. Everything else goes to a channel or a ticket.

| Severity | Example | Route | Response target |
|---|---|---|---|
| **SEV-1** | Any duplicate publish (S3 > 0); cross-tenant data exposure suspected; publish success below 90% for 15 min; API down 5 min; DB unavailable | Page primary on-call, and the security lead for data exposure | Acknowledge 15 min, mitigate 1 h |
| **SEV-2** | Publish success below 98% for 30 min; queue oldest age above 5 min; webhook signature failure spike; token refresh failures above threshold; AI cost hits 100% for a tenant | Page during business hours; ticket and channel out of hours | Acknowledge 1 h |
| **SEV-3** | Single tenant token expiring in 7 days; eval regression in a non-prod run; disk at 70% | Ticket | Next business day |

- **Proposed on-call for a small team:**
  - Primary and secondary rotation across the two engineers who have prod access. DevOps is one of them.
  - Business hours IST, 09:00 to 21:00, weekdays, for pilot. Out-of-hours coverage for SEV-1 only, with a clear decision that the pilot does not promise 24/7 support.
  - Tooling: Grafana alerting to a paging tool. **Gap:** choose the paging tool. Opsgenie is no longer a sensible choice for a new setup; PagerDuty or Grafana OnCall are options. Owner: DevOps.
- **Proposed:** every alert has a runbook link and an owner. An alert without a runbook is deleted, not left in place.
- **Proposed:** alert quality is reviewed monthly. Target is fewer than 2 pages per on-call week.

## 8. Runbooks (v1 list)

Each runbook lives in `docs/runbooks/`, with an owner and a last-tested date.

1. **Publish failure spike** (platform-side versus our side, how to tell, how to pause a channel).
2. **Duplicate publish suspected** (stop publishing for the tenant, pull the job and platform post IDs, reconcile, notify the tenant).
3. **Emergency pause**: tenant, workspace, channel, campaign. Must work without a deploy (blueprint §4).
4. **Token expiry and refresh failure** (how to notify the customer, reconnect flow, what the platform permits).
5. **Platform rate limit or app-review block** (back off, capability matrix update, customer message).
6. **Webhook signature failure or replay storm** (rotate the provider secret, drain DLQ, idempotency check).
7. **Queue backlog** (scale workers, check dead-letter, check downstream outage).
8. **AI provider outage or cost spike** (failover route, per-tenant cap, budget alert).
9. **Database failover and restore from PITR** (RDS Multi-AZ, restore drill, RPO and RTO in `security-and-compliance.md`).
10. **Secret rotation** (app secrets, KMS key, token vault re-encryption).
11. **Data subject request**: export and erase for a tenant user (DPDP principal rights).
12. **Security incident and CERT-In report** (6-hour clock, who decides, what to send).
13. **Breach notification to the Data Protection Board and affected principals** (DPDP; 72-hour detailed report, with the initial intimation sent without delay).
14. **Release rollback** (image digest rollback, flag off, migration forward-fix).
15. **Tenant offboarding and deletion** (including platform token revocation).
16. **Backup restore test** (quarterly).

## 9. Load and failure testing

- **Proposed (blueprint §14):** load tests model the real mix: generation calls (rate-limited by model), asset uploads, scheduling bursts at the top of the hour, webhook floods, analytics reads and inbox activity. Not just page loads.
- **Proposed:** chaos drills in staging before pilot: kill a worker mid-publish, drop Redis, fail an LLM route, return 429 from a mock platform, expire a token. Each drill must produce the expected SLI, alert and runbook step.
- **Operational Quality pillar:** the team already has a discipline for this. Run after major milestones only (per team practice), with a pre-pilot run in week 15.

## 10. Decisions and gaps

| ID | Item | Status | Owner |
|---|---|---|---|
| O-1 | OpenTelemetry + Grafana Cloud + Sentry | Proposed | DevOps |
| O-2 | PII redaction at Collector and in logger | Proposed | DevOps + Legal |
| O-3 | Grafana and Sentry data location | Gap | DevOps + Legal |
| O-4 | SLI targets (S1–S13) | Proposed, calibrate in pilot | Product + DevOps |
| O-5 | Paging tool choice | Gap | DevOps |
| O-6 | Per-route model latency budgets | Gap | AI |
| O-7 | Platform rate-limit documentation per account type | Gap | Integrations |

## Sources (checked 2026-12-13)

- Grafana Cloud pricing: https://grafana.com/pricing/
- Grafana Cloud Free tier: https://grafana.com/products/cloud/free-tier
- Grafana third-party pricing summary (used for Pro figures; verify): https://dev.to/beton/grafana-pricing-teardown-2026-ic
