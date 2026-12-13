# ADR-0013: Observability stack

- **Status:** Proposed. The OpenTelemetry-first design is Decided by the blueprint (§5: structured logs, traces, metrics,
  error reporting). The backend vendors are Proposed and depend on a data-location answer (Gap O-3 and G-4).
- **Date:** 2026-12-13
- **Owner:** DevOps, with Legal for the data-location question.

## Context

The blueprint requires traces, metrics, error reporting and dashboards. Logs must not carry personal data (DPDP, security
doc §5). The report's most important safety number is S3, duplicate publishes, which must stay at zero. Discovery proposed
Grafana Cloud and Sentry, but neither vendor's data location is confirmed for India, and log volume is the biggest unknown
(review X-02).

## Decision drivers

1. Redact personal data before it leaves BrandPilot's network.
2. Keep the backend swappable. Vendor lock-in should not reach application code.
3. Measure the SLIs S1 to S13 (observability §4) and page only on things a human must act on.
4. Keep log volume within a budget, so the cost target (₹400 per tenant) holds.
5. Audit records are not logs. They have their own store.

## Options considered

### A. Managed SaaS observability outside India
- **Cons:** logs may carry personal data (inbox text, phone numbers in error payloads) to a foreign processor before the
  DPDP position closes.

### B. Self-hosted collector with a backend in `ap-south-1` (for example CloudWatch or self-run Prometheus and Loki)
- **Pros:** data stays in India. Fits the residency rule.
- **Cons:** Prometheus, Loki and Tempo take DevOps time (observability §1). CloudWatch cost and features are not verified here.

### C. Managed backend in India, if the chosen backend has one
- Depends on the vendor. Not verified.

### D. OpenTelemetry SDK and Collector, with Grafana Cloud (metrics, logs, traces) and Sentry (errors) (report and observability doc)
- **Pros:** the lowest operating load. Free tier covers the pilot (10k series, 50 GB logs, 14-day retention, per the
  observability doc). The OTel layer keeps the backend swappable.
- **Cons:** data location is a Gap. Sentry data location and plan limits are a Gap.

## Decision

Adopt the **OpenTelemetry-first design** in all cases:

- OpenTelemetry Node SDK in the API, the worker, the scheduler, the webhook receiver, and the web app for browser traces
  (TypeScript, D-013).
- An **OpenTelemetry Collector** (an ECS service in `ap-south-1`) does the redaction and sampling before export. The
  collector is the only egress point for telemetry.
- **Backend:** Grafana Cloud and Sentry (option D) **only if** the data-location answer is acceptable by week 2 (G-4,
  O-3). If it is not, the backend becomes option B (CloudWatch or self-run stack in `ap-south-1`). The application code does not change.

**Redaction, in two places.**
- At the logger: a filter drops access tokens, refresh tokens, app secrets, webhook signatures in full, passwords, and
  Aadhaar, PAN or bank or card patterns. Raw message bodies are dropped by default.
- At the collector: hash emails, phone numbers and token-like strings in all exported telemetry (observability §6).
- Prompt and completion bodies are excluded from traces by default (ADR-0004).

**Correlation.** Every request and job carries a correlation ID, `tenant_id`, `workspace_id` and `publish_job_id` where relevant.
A publish is traced from `api.schedule` to `webhook.receive` using the job ID.

**Audit is separate.** Audit events go to an append-only table, optionally to S3 with Object Lock. Application logs are never the
only audit record (observability §3).

**Log budget (Proposed, to calibrate in the pilot).**
- Info-level logs sampled at the collector once volume passes a set threshold. Errors and warnings are never sampled.
- A per-tenant daily log volume alert, so one noisy tenant does not drive cost.
- Retention: application logs 30 days hot; security and access logs 180 days minimum (CERT-In, security doc §6); audit per
  the Legal schedule (Gap).

**Alerting.** Dashboards: four at pilot (publish health, connections and tokens, AI cost, platform RED and USE). SEV-1 pages
for any duplicate publish, suspected cross-tenant exposure, or pause failure. Paging tool is a Gap (O-5). Every alert has a runbook and an owner.

## Consequences

- The collector is a new component to run and monitor, and it is on the path for every telemetry signal.
- The team must agree the redaction list with Legal before any personal data flows (DPDP).
- Log volume and cost are measured in staging before the pilot. Without a measurement, the ₹400 target cannot be checked.
- Sentry is an error sink for the web app too. Its payloads go through the same redaction rules.

## Revisit triggers

- The data-location answer (G-4, O-3) is no, or unclear by week 2. Switch to option B.
- Monthly log volume exceeds the free tier or the budget in staging.
- The SLI targets (S1 to S13) are calibrated in the pilot and differ from the numbers here.
- A paging tool is chosen (O-5), or the on-call rota changes.

## Links

- [Observability and SLOs §1 to §8](../../01-discovery/devops/observability-and-slos.md)
- [Security and compliance §3, §5, §6](../../01-discovery/devops/security-and-compliance.md)
- [Architecture §11 (observability)](../../01-discovery/product/architecture.md)
- [Infrastructure plan §4 (CDN and telemetry), §11 (G-4)](../../01-discovery/devops/infrastructure-plan.md)
- [Discovery report §8 (observability row), R4](../../02-report/DISCOVERY-REPORT.md)
- [Cross-functional review X-02](../../02-report/CROSS-FUNCTIONAL-REVIEW.md)
- [ADR candidates ADR-012](../../01-discovery/product/adr-candidates.md)
