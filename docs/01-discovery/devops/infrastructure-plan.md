# Infrastructure plan (v1)

Seat: DevOps / Platform. Date: 2026-12-13. Status labels: **Decided**, **Proposed**, **Gap**.
Blueprint sections used: §5 (architecture), §6 (data), §14 (security/reliability), §16 (governance), §17 (risks), §20 (next steps), §21 (open decisions).

## 1. Summary

- **Proposed:** Run v1 on **AWS `ap-south-1` (Mumbai)** with **ECS on Fargate**, **RDS for PostgreSQL** (pgvector enabled), **ElastiCache for Redis**, **S3 `ap-south-1`** for tenant media and documents, **Secrets Manager + KMS** for secrets and token encryption, and **CloudFront** as CDN. Use **OpenTofu** for infrastructure as code and **GitHub Actions** with OIDC into AWS for CI/CD.
- **Proposed:** Do **not** use AWS App Runner. Public reporting says AWS closed App Runner to new customers from 2026-04-30 (see §3). Starting on it would be a dead end.
- **Proposed:** Keep the primary store, blobs, backups and logs of personal data in India. Use **Hyderabad `ap-south-2` as the DR region** rather than a non-Indian region. That keeps data in India end to end, and the pilot is Hyderabad-based.
- **Proposed:** Use **Cloudflare R2 only for non-personal, regenerable assets** (for example, rendered creative variants and public CDN copies), not as the system of record for tenant media, until residency is settled (Q-009). R2 has no egress fees, but it does not offer an India region choice that we have confirmed, so any R2 data is cross-border storage by default. See §4.
- **Proposed:** **Defer Temporal.** Start with Postgres-backed durable jobs (outbox plus a worker queue on Redis or Postgres). Revisit at a defined trigger (§5). This answers blueprint decision Q-006.
- **Gap:** Every price in this document is a planning estimate. The AWS, Temporal and Grafana list prices were not verified against the live pricing pages in this pass. Owner: DevOps. Close by running the AWS Pricing Calculator for `ap-south-1` before budget sign-off.

## 2. Requirements that drive the choice

| Requirement | Source | Implication |
|---|---|---|
| Multi-tenant, tenant_id on every row, RLS where it fits | §6 | Managed Postgres with RLS support and PITR. |
| pgvector for brand knowledge retrieval | §5 | Managed Postgres must support the `vector` extension. RDS and Aurora PostgreSQL do. |
| Dockerised API and worker services | §5 | Container platform. |
| Durable jobs, idempotent publish, bounded retries | §14 | Queue or workflow service with persistence. |
| Secrets and encrypted tokens, restricted service access | §14 | Secret manager with KMS. |
| Team of 0.5–1 DevOps FTE | §10 | Managed services everywhere. No self-run Kubernetes, no self-run Temporal cluster. |
| Indian customers, Hyderabad pilot | §13 | India region for latency and residency. |
| Separate dev, staging, prod | §16 | Three AWS accounts under one AWS Organization. |

## 3. Hosting options compared

| Option | India region status (checked 2026-12-13) | Fit for a 0.5–1 FTE team | Verdict |
|---|---|---|---|
| **AWS ECS Fargate, ap-south-1 Mumbai** | Available. Fargate availability in ap-south-2 was **not verified** in this pass. | Good. Mature. Managed Postgres, Redis, S3, KMS and Secrets Manager are all in the region. Needs a VPC, ALB and NAT design, which is the main cost trap. | **Proposed (recommended)** |
| AWS App Runner | Mumbai (ap-south-1) was added in Nov 2023 ([AWS What's New](https://aws.amazon.com/about-aws/whats-new/2023/11/aws-app-runner-london-mumbai-paris-regions)). Hyderabad support was **not found**. Public notice says App Runner closed to new customers from 2026-04-30 ([AWS App Runner release notes](https://docs.aws.amazon.com/apprunner/latest/relnotes/relnotes.html), per search summary; **Gap: confirm on the live page**). | Simplest for a small team, but closed to new customers. | **Rejected** (closed to new adoption) |
| AWS ECS on EC2 or EKS | Same regions as Fargate. | More control, more toil. EKS adds a control-plane burden we cannot staff. | Rejected for v1 |
| **Google Cloud Run, asia-south1 Mumbai** | Listed in the [Cloud Run locations page](https://docs.cloud.google.com/run/docs/locations) as Tier 1 pricing region. asia-south2 Delhi is listed, but several page versions mark it invitation-only (**Gap: confirm**). | Very good for stateless containers. Cloud SQL for PostgreSQL and Memorystore for Redis are in India. The team would need GCP skills. | **Proposed alternative** if the team knows GCP. Same architecture as AWS, with a different vendor. |
| Azure India (Central India, South India) | Available. Not researched in detail in this pass. | Container Apps and Flexible Server with pgvector are possible. | Not chosen. No stated advantage for us. **Gap** if the company has an Azure agreement. |
| Fly.io | Mumbai (`bom`) is on its [regions list](https://fly.io/docs/reference/regions). | Good for a small team. Fly Postgres is self-managed, so it does not meet the managed-DB need. | Viable for stateless workers only. Rejected as the primary platform. |
| Render | No India region. Frankfurt, Singapore, Oregon, Ohio per third-party summaries. | Easy to run. | Rejected on residency. |
| Railway | No India region. Singapore is the nearest. | Easy to run. | Rejected on residency. |

**Why AWS over GCP for v1:** the blueprint already names Cloudflare R2 and S3-style object storage, and most BlueMount products are not on GCP. This is a **Proposed** choice. If the Architect or team has more GCP experience, GCP is a credible alternative with almost the same design. **Decision needed: D-1.**

## 4. Managed services

| Need | Proposed service | Notes |
|---|---|---|
| PostgreSQL + pgvector | **RDS for PostgreSQL** in ap-south-1. Multi-AZ from early launch. PITR on. | Aurora PostgreSQL is an option at growth stage. Confirm pgvector version on RDS during the foundation sprint. |
| Redis | **ElastiCache for Redis (or Valkey)**. | Used for rate limiting, cache and short-lived locks. Not the system of record. |
| Object storage (media, documents) | **S3, ap-south-1**, with SSE-KMS, versioning, lifecycle rules and signed URLs. | Keeps tenant media in India. |
| Object storage (R2 alternative) | **Cloudflare R2.** Standard storage $0.015 per GB-month, 10 GB-month free, Class A $4.50 and Class B $0.36 per million operations, no egress fee ([Cloudflare R2 pricing](https://developers.cloudflare.com/r2/pricing/), checked 2026-12-13). | Saves on egress when assets are served to the public. Does not give an India location guarantee, and that matters for personal data. **Use for public or regenerable assets only (Proposed).** |
| Secrets | **AWS Secrets Manager**, KMS CMK per environment. | Tokens are stored as encrypted rows or secrets, with only references in tables (§6). |
| CDN | **CloudFront** in front of the web app and signed media URLs. | Has India edge locations. |
| Container registry | **Amazon ECR** with image scanning and immutable tags. | |
| Load balancer and WAF | **ALB**. AWS WAF with managed rules once there are real users (before the pilot, if the budget allows). | Webhook endpoints need an allow-list strategy for Meta source ranges, verified at build time. |
| DNS and TLS | Route 53 and ACM. | |
| Email | **Gap.** Need a transactional email provider (for invites and approval notifications) in India or with a DPA. | Owner: Platform. |

## 5. Workflow engine decision (Temporal vs Celery vs Postgres queue)

Blueprint §5 says Temporal "for durable multi-step workflows; Celery is a simpler alternative". §21 asks whether Temporal is needed from day one (Q-006).

**Proposed: no Temporal in v1.** The reasons are:

1. **Team size.** Temporal is a second durable system to run and understand. Self-hosting needs a persistence store plus a visibility store, and Temporal Cloud is a paid external service. Either is heavy for 0.5–1 DevOps FTE in weeks 1–16.
2. **Workload shape.** v1 workflows are short and linear: generate, check, approve, schedule, publish, retry. None are long-running multi-week processes. Publish jobs are naturally idempotent with a job key (blueprint §6).
3. **Pricing uncertainty.** Temporal's pricing pages were inconsistent in this pass. One source describes Essentials and a $50 per million Actions overage. The official page lists Developer and Business tiers with a Business entry at about $500 per month ([Temporal pricing](https://temporal.io/pricing), checked 2026-12-13). **Gap: confirm the current tiers and Mumbai data location before any Temporal decision.**

**v1 approach (Proposed):**
- Transactional outbox in Postgres. Every job is written in the same transaction as its state change.
- A worker pool that claims jobs with `SELECT ... FOR UPDATE SKIP LOCKED`, or a Postgres-backed library such as Procrastinate, or Celery on Redis if the team already knows it. **Decide the library in the foundation sprint.** Do not run two queues.
- Publish jobs carry a stable idempotency key and platform post id. Retries are bounded and go to a dead-letter state with a visible UI status.

**Trigger to revisit Temporal (Proposed):** any of these, sustained for two months:
- Workflows that wait for human approval for more than 7 days and must survive deploys cleanly.
- More than 3 engineers writing new workflow types, with frequent retry and compensation logic.
- Job throughput above about 50 publish jobs per second at peak, or saga-style compensation across more than 3 external systems.

Until then the cost of Temporal exceeds its benefit. This challenges blueprint §5 as optimistic for the team size.

## 6. Environment topology

| Env | Purpose | AWS account | Data | Scale |
|---|---|---|---|---|
| **dev** | Engineer sandboxes and PR preview | `autopilot-dev` | Synthetic only. No real Meta tokens. | Single-AZ, scaled to zero where possible |
| **staging** | Integration, contract tests, pilot rehearsal, Meta sandbox or test users | `autopilot-staging` | Synthetic and anonymised. Never a copy of prod personal data. | Same shape as prod, smaller |
| **prod** | Pilot and then customers | `autopilot-prod` | Real | Multi-AZ, PITR, deletion protection |
| **shared-security / logs** | Central CloudTrail, GuardDuty, log archive | `autopilot-security` | Audit logs | Locked down |

- **Decided (governance, blueprint §16):** separate dev, staging and prod with explicit secrets and deployment approvals.
- **Proposed:** one AWS Organization with the accounts above. Control Tower is probably too heavy for v1. Use AWS Organizations plus SCPs (deny region outside ap-south-1 and ap-south-2, deny disabling CloudTrail).
- **Proposed:** a second AWS region (ap-south-2 Hyderabad) is used **only** for backup copies and DR, not for active traffic, from early launch.

## 7. Deployment diagram

```mermaid
flowchart LR
  user[Browser / mobile web] --> cf[CloudFront CDN]
  cf --> webS3[S3 static web build]
  user --> waf[AWS WAF]
  waf --> alb[ALB]
  meta[Meta / LinkedIn / YouTube webhooks] --> alb
  alb --> api[ECS Fargate: API service<br/>FastAPI, 2+ tasks]
  api --> pg[(RDS PostgreSQL + pgvector<br/>Multi-AZ, PITR)]
  api --> redis[(ElastiCache Redis)]
  api --> s3[(S3 ap-south-1<br/>tenant media, KMS)]
  api --> sm[Secrets Manager + KMS]
  worker[ECS Fargate: worker service<br/>publish, ingest, AI jobs] --> pg
  worker --> redis
  worker --> s3
  worker --> sm
  worker --> gw[Model gateway<br/>outbound to LLM providers]
  worker --> platforms[Platform adapters<br/>Meta Graph API, etc.]
  api --> otel[OpenTelemetry Collector]
  worker --> otel
  otel --> obs[Grafana Cloud / Sentry]
  pg -. cross-region snapshot copy .-> dr[(DR: ap-south-2<br/>backups only)]
  s3 -. replication .-> dr
```

Notes: the model gateway and platform adapters make outbound calls only from the worker subnet. The API does not call LLM providers directly (blueprint §5).

## 8. Networking

- **Proposed:** VPC per environment, with public subnets only for ALB, and private subnets for ECS, RDS and Redis.
- **Proposed:** VPC endpoints for S3, ECR, Secrets Manager, CloudWatch Logs and KMS, to avoid NAT data charges. NAT is the largest hidden cost of a small Fargate estate.
- **Gap:** egress IP allow-listing. Some platform APIs and LLM providers may want fixed IPs. Decide with the Integrations seat.

## 9. Infrastructure as code and container build

- **Proposed:** **OpenTofu** (or Terraform, if the company already has a license). Modules: network, data (RDS, Redis, S3), compute (ECS services), edge (CloudFront, WAF), security (KMS, IAM, Secrets), observability.
- **Proposed:** remote state in S3 with DynamoDB locking (or the S3 native lock), one state per environment per stack. Plan on every PR, apply only from the protected pipeline.
- **Proposed:** one Dockerfile per service, multi-stage, non-root, pinned base image digest. The same image is promoted from staging to prod. Build once, promote the digest.
- **Proposed:** Python services built with `uv` or pinned `pip-tools` lock files.

## 10. Cost and team load

Full numbers are in `cost-model.md`. Summary: pilot about ₹26,000–30,000 per month, early launch about ₹1.3 lakh, growth about ₹6 lakh, excluding LLM and staff. The growth-stage hosting cost per tenant is high relative to the Starter price, so the blended ARPU must be at least Growth-level. **Gap: validate.**

Ops load for one DevOps FTE (Proposed): IaC, CI/CD, observability, backups, secrets rotation, on-call tooling and security hygiene come to about 0.5 FTE in the foundation phase. Connector work (Meta app review, permission reviews, token lifecycle) is not DevOps, but it does land on the platform seat. Be explicit about that.

## 11. Decisions and gaps

| ID | Item | Status | Owner / how to close |
|---|---|---|---|
| D-1 | AWS Mumbai + ECS Fargate for v1 vs GCP Cloud Run | Proposed | Architect + DevOps. Decide in week 1. |
| D-2 | Temporal deferred; Postgres outbox plus worker queue | Proposed (answers Q-006) | Architect. Ratify with the trigger list in §5. |
| D-3 | R2 only for non-personal assets; S3 ap-south-1 for tenant data | Proposed | DevOps + Legal (Q-009). |
| D-4 | Hyderabad ap-south-2 as DR only | Proposed | DevOps. |
| G-1 | Fargate availability in ap-south-2 and App Runner closure status | Gap | DevOps. Check AWS Regional Services List and the App Runner docs page. |
| G-2 | Cloud Run asia-south2 invitation-only status | Gap | DevOps, only if GCP is chosen. |
| G-3 | Current live prices (AWS, Temporal, Grafana) | Gap | DevOps. Run AWS Pricing Calculator. |
| G-4 | Grafana Cloud data location (India or not) | Gap | DevOps. Ask Grafana sales or check the data-residency doc. |
| G-5 | Transactional email provider with India data option | Gap | Platform. |
| G-6 | Egress IP needs for platform APIs | Gap | Integrations. |

## Sources (checked 2026-12-13)

- Cloudflare R2 pricing: https://developers.cloudflare.com/r2/pricing/
- Temporal pricing: https://temporal.io/pricing (conflicting third-party summaries; treat as Gap)
- Grafana Cloud pricing: https://grafana.com/pricing/ and free tier https://grafana.com/products/cloud/free-tier
- Cloud Run locations: https://docs.cloud.google.com/run/docs/locations
- AWS App Runner Mumbai expansion (Nov 2023): https://aws.amazon.com/about-aws/whats-new/2023/11/aws-app-runner-london-mumbai-paris-regions
- AWS App Runner release notes (closure notice, via search summary): https://docs.aws.amazon.com/apprunner/latest/relnotes/relnotes.html
- Fly.io regions: https://fly.io/docs/reference/regions
- Render regions: https://render.com/docs/regions
