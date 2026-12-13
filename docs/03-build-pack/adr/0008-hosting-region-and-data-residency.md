# ADR-0008: Hosting, region and data residency

- **Status:** Proposed. The primary region choice (AWS Mumbai) is the report's recommendation (§8). The DR region and
  several service-availability checks are open Gaps (G-1, G-4, G-5).
- **Date:** 2026-12-13
- **Owner:** DevOps (full-time owner from week 1, B-05). Legal owns the DPDP position (G-A12).

## Context

The product holds brand content, customer uploads, and later end-customer personal data. Platform tokens are stored
securely (ADR-0012). The DPDP Act and Rules were notified in November 2025, and most obligations start about May 2027 per
secondary sources. The brief's "localisation" framing is not what the Rules say. Discovery found no general localisation
mandate. CERT-In directions require incident reporting within six hours and log retention of 180 days. Pilot is
Hyderabad-based.

Discovery's cost target is at most ₹400 per tenant at 500 tenants, fully loaded (review X-02). The infrastructure
estimate is ₹26 to 30k per month for the pilot, and about ₹1.3 lakh at 50 tenants.

## Decision drivers

1. Primary data and media stay in India, which removes most transfer questions and helps sales with agencies.
2. Managed services for a team with 0.5 to 1 DevOps FTE.
3. Service availability in the chosen region is verified, not assumed.
4. Cost per tenant inside the ₹400 target.
5. Object storage must not store personal data outside India.

## Options considered

### A. AWS ECS on Fargate, `ap-south-1` (Mumbai), with managed RDS, ElastiCache, S3 (chosen)
- **Pros:** all services in region; mature; VPC endpoints reduce NAT cost; team familiarity is not verified, but
  the choice matches most of BlueMount's other tooling (infrastructure plan §3 gives this as the reason).
- **Cons:** VPC, ALB and NAT design is the main cost trap.

### B. Google Cloud Run in `asia-south1` (Mumbai), with Cloud SQL and Memorystore
- **Pros:** very good for stateless containers; close to A.
- **Cons:** needs GCP skills the team may not have. Decision D-1 is due in week 1.

### C. AWS App Runner
- **Rejected.** The infrastructure plan records a public notice that App Runner closed to new customers from 2026-04-30,
  citing an AWS release-notes page via search summary. The report repeats this as fact. It is **not verified** on the live
  page (Gap G-1). Rejection stands unless the check shows otherwise.

### D. EKS or EC2-managed containers; Render; Railway; Fly.io; Azure
- EKS and EC2: too much operations for the team. Render and Railway: no India region. Fly.io: viable for stateless
  workers only. Azure: no stated advantage.

## Decision

Option **A**, with these rules.

1. **Primary:** `ap-south-1` for the application, RDS PostgreSQL (with pgvector, Multi-AZ, PITR), ElastiCache (Redis or
   Valkey), S3 (SSE-KMS, versioning, lifecycle), Secrets Manager with a KMS key per environment, ECR (immutable tags), and
   CloudFront for the static SPA. WAF is added before the pilot if budget allows.
2. **DR:** `ap-south-2` (Hyderabad) for **backup copies only** (RDS snapshot copies, S3 replication). No active traffic.
   Whether Fargate and RDS are available in `ap-south-2` is unverified (G-1). If not, DR is restore-to-`ap-south-1` plus
   a copy outside compute, and this rule is revised.
3. **Cloudflare R2** holds only non-personal, regenerable public assets (rendered variants, public CDN copies). It is not
   used for customer media. R2 has no confirmed India location (report X-12).
4. **Residency.** No end-customer personal data goes to a model provider until G-A12 and G-A7 close (ADR-0004). Logs keep
   personal data out, and CERT-In logs stay in `ap-south-1`.
5. **Environments:** three AWS accounts (dev, staging, prod) plus a security and logs account, one organisation,
   with SCPs that deny regions outside `ap-south-1` and `ap-south-2`.
6. **Retention (Proposed, pending counsel):** raw webhook payloads 30 days; generation prompts and outputs 180 days by
   default, configurable per tenant; audit events kept per plan and archived, never deleted by application code; deleted-
   account data removed within 30 days.
7. **Recovery tiers.** Pilot: RPO 24 h, RTO 8 h (business hours). Early launch (50 tenants): RPO 15 min, RTO 2 h. A restore
   drill runs before the pilot and quarterly after.

## Consequences

- Hyderabad DR depends on an unverified availability fact. Until G-1 closes, the DR design is a plan, not a commitment.
- Observability vendor data location (ADR-0013) decides whether a SaaS backend can hold logs with personal data. Until it
  does, the collector must redact before export.
- A GCP switch (option B) is a re-platform, not a config change. Decision D-1 closes this in week 1.
- The per-tenant cost target depends on NAT, log volume and RDS sizing. Each is measured in the AWS Pricing Calculator for `ap-south-1` before budget sign-off (infrastructure plan G-3).

## Revisit triggers

- G-1: Fargate or RDS is not in `ap-south-2`, or App Runner's status is confirmed differently on the live AWS page.
- Legal concludes BlueMount is or could become a Significant Data Fiduciary (G-A12).
- DPDP Rules or the restricted-country list change (monitor, per security doc §5).
- Measured cost per tenant at 50 tenants is above the ₹400 target at 500.
- An enterprise customer or agency contract requires a specific region or database-per-tenant.

## Links

- [Architecture §8 (hosting, residency, retention)](../../01-discovery/product/architecture.md)
- [Infrastructure plan §1 to §6 (hosting options, managed services, environments)](../../01-discovery/devops/infrastructure-plan.md)
- [Security and compliance §4 (RPO and RTO), §5 (DPDP), §6 (CERT-In)](../../01-discovery/devops/security-and-compliance.md)
- [Cost model (infrastructure) and target](../../01-discovery/devops/cost-model.md)
- [Discovery report §8, §9, §10](../../02-report/DISCOVERY-REPORT.md)
- [Cross-functional review X-02, X-12](../../02-report/CROSS-FUNCTIONAL-REVIEW.md)
- [ADR candidates ADR-007](../../01-discovery/product/adr-candidates.md)
