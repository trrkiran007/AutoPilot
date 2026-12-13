# Infrastructure cost model (v1)

Seat: DevOps / Platform. Date: 2026-12-13. Labels: **Decided**, **Proposed**, **Gap**.
Scope: hosting, data stores, observability, Temporal (if chosen, shown separately), secrets, CDN, backups and support. **Excludes** LLM and generation costs, platform API fees, payment gateway fees, staff, and office costs.

## 1. Assumptions

| Assumption | Value | Status |
|---|---|---|
| Exchange rate | ₹88 per USD | **Gap**: use the live rate at budget approval. |
| Region | AWS ap-south-1 (Mumbai) for all active workloads; ap-south-2 for backups only | Proposed |
| Compute | ECS on Fargate, Linux x86 or Graviton (Graviton assumed cheaper, roughly 20% lower) | Proposed |
| Fargate unit prices | About $0.045 per vCPU-hour and $0.005 per GB-hour in Mumbai (planning value, **Gap: verify** on the AWS pricing page) | Gap |
| Postgres | RDS for PostgreSQL, Graviton instance classes, gp3 storage | Proposed |
| Redis | ElastiCache, small nodes | Proposed |
| Observability | Grafana Cloud Pro ($19 platform fee plus usage) from early launch; Sentry paid team plan from early launch | Gap: verify. Grafana pricing per [grafana.com/pricing](https://grafana.com/pricing/). |
| Temporal | **Not included** in the base case. Shown as an add-on in §5. | Proposed |
| Object storage | S3 standard in ap-south-1 for tenant data. R2 used only for public or regenerable assets, which is small in these scenarios. | Proposed |
| Support | AWS Business Support, assumed at about 10% of monthly AWS spend (**Gap**: verify the tier rule) | Proposed |
| Tax | Prices are before GST. Indian input GST on cloud services may be claimable by a GST-registered business. **Gap: CA to confirm.** | Gap |

Unit prices were not verified against live pricing pages in this pass. Treat every ₹ and USD figure below as **Proposed estimate, ±30%**, until the AWS Pricing Calculator run is done (Gap G-3 in `infrastructure-plan.md`).

## 2. Stage A: Pilot (1–5 tenants, 30 days, ZenStudios)

| Line item | Config | USD / month | ₹ / month |
|---|---|---|---|
| ECS Fargate, prod API | 2 tasks × 0.5 vCPU, 1 GB | 40 | 3,520 |
| ECS Fargate, prod worker | 1 task × 0.5 vCPU, 1 GB | 20 | 1,760 |
| ECS Fargate, staging | 1 API + 1 worker, scaled down outside working hours | 25 | 2,200 |
| RDS PostgreSQL, prod | db.t4g.medium, single-AZ, 50 GB gp3, PITR | 70 | 6,160 |
| RDS PostgreSQL, staging | db.t4g.small, single-AZ, 20 GB | 25 | 2,200 |
| ElastiCache Redis, prod | 1 small node | 12 | 1,060 |
| ALB | 2 load balancers (prod, staging), low LCU | 35 | 3,080 |
| NAT and VPC endpoints | Single NAT in prod; interface endpoints for ECR, Secrets Manager, Logs | 45 | 3,960 |
| S3, R2, data transfer | Under 50 GB stored; low egress | 5 | 440 |
| Secrets Manager and KMS | About 20 secrets; 1 KMS key per environment | 8 | 700 |
| CloudFront and Route 53 | Low traffic | 3 | 260 |
| Logs and metrics | CloudWatch Logs for infra; Grafana free tier | 5 | 440 |
| Sentry | Free or developer plan | 0 | 0 |
| Backups | Snapshot copies to ap-south-2, 14-day retention | 8 | 700 |
| ECR and misc | Image storage, CloudTrail | 5 | 440 |
| AWS support | Business tier, roughly 10% | 30 | 2,640 |
| **Total (estimate)** | | **≈ 336** | **≈ 29,600** |

- **Note:** the infrastructure plan's earlier rough figure of about ₹19,500 assumed lower NAT and support costs and no staging compute. The table above is the more conservative figure. **Proposed for planning: ≈ ₹26,000–30,000 per month.** Gap: reconcile after the pricing calculator run.
- **Cost-saving option (Proposed):** shut down staging compute outside working hours and drop the ALB for staging by using a single shared environment for demos only. Saves roughly ₹4,000 per month.
- **Excludes:** GitHub Team plan (about $4 per user per month, Gap: verify) and an email provider (Gap).

## 3. Stage B: Early launch (about 50 tenants)

| Line item | Config | USD / month | ₹ / month |
|---|---|---|---|
| ECS Fargate, prod API | 3 tasks × 1 vCPU, 2 GB (multi-AZ) | 120 | 10,560 |
| ECS Fargate, prod worker | 3 tasks × 1 vCPU, 2 GB | 120 | 10,560 |
| ECS Fargate, staging | Scaled down | 50 | 4,400 |
| RDS PostgreSQL, prod | db.r7g.large, Multi-AZ, 200 GB gp3, PITR 30 days | 380 | 33,440 |
| RDS PostgreSQL, staging | db.t4g.medium single-AZ | 70 | 6,160 |
| RDS cross-region snapshot copies | ap-south-2 | 25 | 2,200 |
| ElastiCache Redis, prod | 2 nodes, Multi-AZ | 50 | 4,400 |
| ALB and WAF | 2 ALBs, AWS WAF managed rules | 60 | 5,280 |
| NAT and VPC endpoints | 2 NAT gateways (one per AZ) plus endpoints | 90 | 7,920 |
| S3 storage and requests | About 500 GB, plus Object Lock audit bucket | 25 | 2,200 |
| S3 replication to DR | ap-south-2 | 10 | 880 |
| R2 (public or regenerable assets) | About 500 GB, low ops | 10 | 880 |
| CloudFront | Moderate traffic | 25 | 2,200 |
| Secrets Manager and KMS | About 40 secrets; keys | 12 | 1,060 |
| Observability: Grafana Cloud Pro | Platform fee plus metrics and logs at this scale | 200 | 17,600 |
| Sentry team plan | Team tier | 30 | 2,640 |
| CloudTrail, Config, GuardDuty | Security baseline across accounts | 40 | 3,520 |
| ECR, misc | Image storage and scanning | 10 | 880 |
| AWS support | Business tier, roughly 10% | 130 | 11,440 |
| **Total (estimate)** | | **≈ 1,457** | **≈ 128,000** |

- **Range (Proposed):** ₹1.0–1.4 lakh per month. The largest single uncertainty is observability log volume. Set a log budget and sampling policy before launch; it can drive the Grafana line by ±50%.
- **Excludes:** LLM and generation, Temporal (see §5), platform fees, payment fees.

## 4. Stage C: Growth (about 500 tenants)

| Line item | Config | USD / month | ₹ / month |
|---|---|---|---|
| ECS Fargate, prod API | 6 tasks × 2 vCPU, 4 GB, autoscaling | 540 | 47,520 |
| ECS Fargate, prod worker | 8 tasks × 2 vCPU, 4 GB, autoscaling by queue depth | 720 | 63,360 |
| ECS Fargate, staging and perf environment | Scaled, plus load-test bursts | 200 | 17,600 |
| RDS PostgreSQL, prod | db.r7g.2xlarge, Multi-AZ, 1 TB gp3, one read replica | 2,100 | 184,800 |
| RDS, staging | Mid-size | 150 | 13,200 |
| RDS DR copies | ap-south-2 snapshots | 60 | 5,280 |
| ElastiCache Redis | Cluster mode, 3 shards, replicas | 300 | 26,400 |
| ALB and WAF | Higher LCU and rules | 150 | 13,200 |
| NAT and VPC endpoints | Multi-AZ | 150 | 13,200 |
| S3 storage and requests | About 5 TB, audit bucket, lifecycle to Glacier Instant Retrieval | 150 | 13,200 |
| R2 (public assets) | About 2 TB, egress free | 40 | 3,520 |
| CloudFront | Higher egress for media | 150 | 13,200 |
| Secrets Manager and KMS | Scaled | 25 | 2,200 |
| Observability: Grafana Cloud | Logs and metrics, with sampling | 1,200 | 105,600 |
| Sentry business plan | Business tier | 100 | 8,800 |
| Security services | CloudTrail, Config, GuardDuty, Security Hub | 120 | 10,560 |
| ECR, misc | | 20 | 1,760 |
| AWS support | Business or Enterprise On-Ramp, roughly 10% | 700 | 61,600 |
| **Total (estimate)** | | **≈ 6,875** | **≈ 605,000** |

- **Range (Proposed):** ₹5–7 lakh per month. Largest levers: RDS sizing, observability volume, and whether a read replica is needed.
- **Cost per tenant at this stage:** about ₹1,200 per tenant per month before LLM costs. Against blueprint §12 prices (₹1,499 Starter, ₹3,999 Growth, ₹7,999 Professional) that is about 81%, 30% and 15% respectively. **Finding:** if the tenant mix is mostly Starter, hosting alone consumes most of the revenue. The 500-tenant case only works with a blended ARPU at or above Growth, or with more tenants per shared infrastructure. **Gap: validate the tenant mix and the AI cost model.**
- **Excludes:** LLM and generation costs, Temporal, platform API fees, payment fees.

## 5. Temporal add-on (if chosen)

- **Gap:** Temporal pricing sources conflicted in this pass. The official page lists tiers starting from Developer (pay as you go) and Business (about $500 per month, including 2.5M actions per [temporal.io/pricing](https://temporal.io/pricing)). Third-party summaries describe Essentials and different overage rates. Confirm before use.
- **Planning value:** Business tier at about $500 per month (₹44,000), plus actions beyond the included allowance. Estimate: at 1 publish or ingest event = 10 to 20 workflow actions, a pilot is well inside the included volume. At growth, plan for roughly ₹50,000 to ₹1 lakh per month.
- **Self-hosted Temporal:** no license cost, but it needs a persistence database and a visibility store on top of our existing RDS, plus at least 0.25 FTE of platform time. It does not reduce total cost at this team size.
- **Result (Proposed):** this add-on is excluded from the base case. The Q-006 recommendation (no Temporal in v1) avoids roughly ₹45,000 to ₹1 lakh per month and the operational load.

## 6. Summary table

| Stage | Tenants | Infra estimate (₹ / month) | Infra estimate (USD / month) | Notes |
|---|---|---|---|---|
| Pilot | 1–5 | ₹26,000–30,000 | ≈ 300–340 | Single-AZ, minimal staging |
| Early launch | ~50 | ₹1.0–1.4 lakh | ≈ 1,300–1,600 | Multi-AZ prod, observability dominant |
| Growth | ~500 | ₹5–7 lakh | ≈ 6,000–7,500 | Autoscaling, read replica, larger RDS |
| + Temporal (optional) | Any | + ₹45,000 to ₹1 lakh at growth | + ≈ 500 to 1,100 | Not in base case |

The figures in the infrastructure plan (§10) match this model: pilot ₹26,000–30,000, early launch about ₹1.3 lakh, growth about ₹6 lakh.

## 7. Cost controls (Proposed)

- AWS Budgets per account with alerts at 50%, 80% and 100% of plan, routed to the DevOps channel.
- Cost allocation tags on every resource: `env`, `service`, `tenant_pool` (never per-tenant resources, which explode cost). Monthly cost review.
- Right-size RDS every quarter from CloudWatch data. Use Graviton.
- NAT and data-transfer review monthly. Use VPC endpoints aggressively.
- Log budget: set a daily ingest cap on Grafana and sampling on high-volume spans. Owner: DevOps.
- Savings Plans or reserved instances only after 3 months of stable usage. Do not commit before then.

## 8. Decisions and gaps

| ID | Item | Status | Owner |
|---|---|---|---|
| CM-1 | Planning estimates ±30% until AWS Pricing Calculator run | Gap (G-3) | DevOps |
| CM-2 | Exchange rate and GST treatment | Gap | Finance / CA |
| CM-3 | Observability log budget | Proposed | DevOps |
| CM-4 | Temporal current tiers and Mumbai data location | Gap | Architect |
| CM-5 | Staging policy (scale to zero off-hours) | Proposed | DevOps |
| CM-6 | Pen test and external review budget (not in this model) | Gap | Business |
| CM-7 | Per-tenant hosting cost guardrail: target under 15% of blended ARPU | Proposed | Product + DevOps |

## Sources (checked 2026-12-13)

- Grafana Cloud pricing: https://grafana.com/pricing/
- Grafana Cloud free tier: https://grafana.com/products/cloud/free-tier
- Cloudflare R2 pricing (storage $0.015 per GB-month, Class A $4.50 and Class B $0.36 per million, no egress fee): https://developers.cloudflare.com/r2/pricing/
- Temporal pricing (conflicting sources, see §5): https://temporal.io/pricing

AWS unit prices were not fetched in this pass. They are planning values from memory and must be replaced with pricing-calculator figures.
