# Security and compliance

Seat: DevOps / Platform. Date: 2026-12-13. Labels: **Decided**, **Proposed**, **Gap**.
Blueprint sections used: §4 (policy), §6 (data), §7 (API security), §11 (integrations), §14 (security), §17 (risks), §21 (open decisions, Q-009).

**Important:** this is an engineering and operations view, not legal advice. Every legal reading below is marked **Gap** until counsel confirms it. Several sources were secondary (law-firm notes, commentary) rather than primary gazette text.

## 1. Threat model outline (STRIDE)

Trust boundaries: browser, API edge (WAF and ALB), API service, worker service, data stores (Postgres, Redis, S3), token vault (Secrets Manager and KMS), model gateway and LLM providers, platform APIs (Meta, LinkedIn, YouTube, WhatsApp), inbound webhooks, and the agency-to-client boundary.

| Category | Threat | Example in this product | Proposed control |
|---|---|---|---|
| **S**poofing | Forged webhook from a platform, or a forged user in another tenant's workspace | Attacker posts a fake Meta comment webhook for a tenant | HMAC signature check on every `/webhooks/{provider}` call, timestamp window, replay cache in Redis keyed by event ID (blueprint §7). Tenant resolved from the connected account record, never from the payload alone. |
| **T**ampering | Modified publish content after approval | Content edited between approval and publish | Approved content is a versioned, hash-pinned snapshot. The publish job references the version hash. Any change needs a new approval (blueprint §6). |
| **R**epudiation | "The AI published it" or "I never approved it" | Disputed approval or autonomous post | Immutable audit events with actor, model version, prompt version, policy decision ID and approval ID. Write-once storage (see §6). |
| **I**nformation disclosure | Cross-tenant read; agency staff seeing a client they should not | Query missing `tenant_id` filter; agency member sees another client's inbox | Tenant guard in the data layer, RLS on tenant tables, isolation test suite in CI (see `ci-cd-and-governance.md`), agency-client relationship checks on every read. Tokens never in responses or logs. |
| **D**enial of service | Webhook flood, expensive AI calls, scheduling bursts | A large account triggers thousands of generations | Per-tenant rate limits in Redis, AI quotas and budgets (blueprint §4), queue back-pressure, WAF rate rules, bounded retries. |
| **E**levation of privilege | Member escalates to admin; agent calls an unpermitted tool | A content-role user approves their own post; LLM output calls a publish tool | RBAC checked in the policy engine. Separation of duties: a creator cannot be the sole approver for their own content in regulated workflows (**Proposed**). Agents have an allow-list of tools; the policy engine decides, not the model (blueprint §8). |

### Special threats specific to this product

**OAuth and platform tokens.** Long-lived tokens are the highest-value asset. Threats: token theft from logs or a dump, a token from one tenant used against another, a token kept after the customer leaves. Controls: vault storage (§3), per-tenant scoping, revocation on disconnect and on tenant deletion, and a scan that alerts if a token-shaped string appears in logs.

**Webhooks.** Signature verification, replay defence, idempotent processing, and a dead-letter queue. Store raw payloads only as long as needed (blueprint §6), with a short default retention (Proposed 30 days).

**LLM prompt injection.** The biggest new class. Untrusted text reaches the model from inbox messages, comments, scraped-permitted web pages and trend sources, and uploaded brand documents. Controls (Proposed):
- Treat all retrieved and inbound text as data. Put it in a clearly delimited block, and never let it set the system prompt or the tool list.
- The model cannot execute actions. It returns a schema-validated proposal. The policy engine and the publish adapter decide.
- Tools available to an agent are an allow-list per role (blueprint §8). A reply draft cannot call a publish function.
- Output validation on every structured response, and a quality check that flags instructions to change tools, links or prices in drafts.
- Outbound links in generated content are checked against an allow-list or flagged for human review. Prevents phishing through the agent.
- AI workers run with no access to the token vault. They get a short-lived, scoped credential only when a publish step needs it, and the publish step is a separate service identity.
- A red-team prompt-injection test set is part of the eval gate (see `ci-cd-and-governance.md` §4).

**Agency-client boundary.** An agency user may manage many client workspaces. Controls (Proposed): a membership row per workspace; `agency_client_relationships` checked on every request; client-facing exports strip agency-internal notes; separate tokens per client account, never shared across clients; audit log of agency access to each client; agency staff offboarding removes all client access in one action.

**Insider and support access.** Support staff use a break-glass role with time-boxed access, reason capture and an audit event. No standing read access to tenant content in production (**Proposed**).

## 2. Identity and sessions

- **Decided (blueprint §14):** secure sessions, MFA options, least-privilege roles.
- **Proposed:** OIDC-compatible auth. Start with a managed identity provider or a well-tested library, not a homegrown password store. Gap: build or buy (Architect and Backend decide). MFA via TOTP and passkeys for admin and agency owner roles at minimum.
- **Proposed:** session cookies HttpOnly, Secure, SameSite=Lax; CSRF tokens for state-changing requests from the browser.

## 3. Secrets, token encryption and rotation

| Item | Control (Proposed) |
|---|---|
| Platform app secrets (Meta, LinkedIn, YouTube) | Secrets Manager per environment, read only by the API and worker task roles. Rotated every 90 days or on suspicion. |
| Customer OAuth tokens | Envelope encryption: a per-row data key encrypted by a KMS key scoped to the environment. Ciphertext stored in `token_vault_refs` or a vault table. Only the worker that publishes or refreshes can decrypt. Access logged. |
| KMS keys | One customer-managed key per environment, automatic annual rotation enabled. Key policy restricts use to named roles. |
| Database credentials | RDS IAM authentication or Secrets Manager with automatic rotation. |
| LLM and research API keys | Secrets Manager. Per-provider keys so a leak is contained. Spend caps set at the provider. |
| CI credentials | None long-lived. GitHub OIDC to AWS roles (see CI/CD doc). |

**Rotation rules (Proposed):**
- Refresh tokens and access tokens: refresh before expiry; rotate on every refresh where the platform issues a new one. Revoke on disconnect.
- A failed refresh moves the connection to `needs_reconnect` and notifies the owner. It does not retry in a loop (triggers a platform lockout risk).
- Re-encrypt the vault when the KMS key is rotated (envelope means only the data key is re-wrapped).
- Breach drill: rotate all app secrets and revoke all sessions for a tenant within 2 hours. Test once before pilot.

**Gap:** the exact Meta token lifetimes and the rules for long-lived user tokens and page tokens must be checked against the current Meta documentation before the token design is final. Owner: Integrations.

## 4. Backups, DR, RPO and RTO

| Tier | RPO (max data loss) | RTO (max downtime) | Mechanism |
|---|---|---|---|
| Pilot (30 days, 1–5 tenants) | 24 h | 8 h (business hours) | RDS automated backups, 14-day retention; daily snapshot copy to ap-south-2; S3 versioning. Manual restore runbook. |
| Early launch (50 tenants) | 15 min | 2 h | RDS PITR, 30-day retention; cross-region snapshot copies in ap-south-2; S3 replication to ap-south-2 with Object Lock for audit bucket. |
| Growth (500 tenants) | 5 min | 1 h | As above plus a warm standby database in ap-south-2 or Aurora Global Database, if the business case supports it. |

- **Proposed:** restore drill quarterly and before pilot. Measure real RTO. A backup not restored in 90 days is not a backup.
- **Proposed:** the audit bucket uses S3 Object Lock in compliance mode for the retention period. Retention period: **Gap** (Legal).
- **Gap:** the DR region choice is Proposed as ap-south-2 to keep data in India. Confirm Fargate and RDS availability there before the DR design is final.

## 5. India DPDP Act 2023 and DPDP Rules 2025

**Status and dates (checked 2026-12-13):** the DPDP Rules were notified in November 2025 ([Legal500 analysis](https://www.legal500.com/intelligence/india/privacy/a-closer-look-at-the-dpdp-rules-2025); [Storyboard18 summary](https://www.storyboard18.com/amp/digital/breaking-govt-notifies-final-dpdp-rules-sets-staggered-rollout-with-key-obligations-for-data-fiduciaries-84201.htm)). Secondary sources say the operational obligations take effect in stages, with most substantive duties about **18 months after notification**, which puts the date at around **May 2027**. Sources disagree on rule numbers for breach reporting. **Gap: confirm the staging against the gazette text (MeitY) before we rely on any date.**

Our role: for tenants' customer data (inbox messages, lead forms, customer names) we are most likely a **data processor** on behalf of the business tenant (the data fiduciary). For account data (users, billing contacts) we are the **data fiduciary**. **Gap: Legal to confirm the role split and the DPA template.**

| Obligation | What it means for BrandPilot (Proposed control) | Timing (per secondary sources; verify) |
|---|---|---|
| **Notice and consent** (ss. 5–6) | Clear notice at sign-up and in the lead-capture path; purpose-specific consent for marketing messages; records of consent with timestamp and version. | Substantive obligation from the 18-month window. Build it in the foundation sprint anyway. |
| **Purpose limitation** (s. 6) | Use inbox and lead data only for the stated purpose. Model training on customer data is prohibited unless the purpose is stated and consented. | Same |
| **Data minimisation** | Collect only what the connectors need. Do not store full inbox histories beyond the retention policy. | Same |
| **Security safeguards** (s. 8(5); Rules on reasonable security) | Encryption at rest and in transit, access control, logging, monitoring, backup, and the controls in this document. | Same |
| **Breach intimation** (s. 8(6)) | Notify the Data Protection Board and each affected data principal. Initial intimation without delay; detailed report within 72 hours. | Same window. Some sources cite Rule 7 or Rule 10; verify. |
| **Retention and erasure** (s. 8(7)) | Erase personal data when the purpose is served, unless retention is required by law. Publish a retention schedule per data class. | Same |
| **Children's data** (s. 9) | Verifiable parental consent for under-18 data. Product should not target or track children. Blueprint has no child audience, so block self-declared minors where possible and add an age gate for any consumer-facing lead form. | Same |
| **Significant Data Fiduciary** (s. 10) | Designated by the Central Government based on volume and sensitivity. Would bring DPIA, audits and a data protection officer. Watch the threshold. | Designation is by notification; monitor |
| **Data principal rights** (ss. 11–14) | Access, correction, erasure, grievance redressal, nomination. Needs a self-serve export and a delete flow per tenant user and per lead. Grievance officer contact published. | Same |
| **Cross-border transfer** (s. 16) | Transfers are permitted except to countries restricted by notification, and sector rules still apply. Keeping data in India removes most of the risk. | Monitor the restricted-country list |
| **Penalties** | Schedule to the Act sets penalties in crores, including large amounts for security-safeguard and breach-notification failures. **Gap: quote the exact amounts from the primary text.** | Enforced from the commencement date |

**Consent Manager (Rules):** a registered consent manager framework is phased in. We are not expected to be one. **Gap:** confirm whether it applies to us.

**Log retention under DPDP rules:** the Rules require security logs and some personal-data records to be kept for a fixed period for investigation (secondary sources: one year). **Gap: verify the period and scope.**

**Data residency (blueprint Q-009):** DPDP does not require storage in India for all data, but CERT-In and most enterprise and agency buyers will ask. **Proposed:** keep all primary data in ap-south-1 and DR in ap-south-2. This keeps the answer simple for sales.

## 6. CERT-In incident reporting and logs

Source (checked 2026-12-13): CERT-In Directions of 28 April 2022, effective 27 June 2022, summarised in [Linklaters (May 2022)](https://www.linklaters.com/en/insights/blogs/digilinks/2022/may/india-new-and-onerous-cyber-security-framework-and-breach-reporting-obligations) and related commentary.

- **Decided (external rule):** report listed cyber incidents to CERT-In within **6 hours** of noticing them or being told of them. Designate a point of contact.
- **Proposed:** the incident runbook (`observability-and-slos.md` §8, item 12) has a 2-hour internal triage target, so the 6-hour clock is not spent deciding who decides. Legal and the security lead are named in the runbook.
- **Logs:** the Directions require logs of ICT systems to be kept for **180 days** and synced to NTP. Commentary says the logs must be available within India, but the FAQs appear to relax this to copies that can be produced on request. **Gap: counsel to confirm. Proposed: keep logs in ap-south-1 to remove the question.**
- **Proposed:** enable NTP sync (AWS Time Sync Service is default on EC2 and Fargate hosts), CloudTrail in all accounts, RDS and ALB access logs, and application audit logs, all retained 180 days minimum.
- **Gap:** the Directions list which incidents are reportable. Map them to our systems (e.g., compromised account, data breach, unauthorised access) in the runbook. Owner: Security + Legal.

## 7. GST implications for billing (for the billing seat)

- **Gap (CA to confirm):** SaaS supplied to Indian businesses is generally 18% GST (services classification to confirm). Export of services to customers outside India may be zero-rated under a LUT, subject to conditions. Invoices must carry the GST invoice fields.
- **Proposed:** keep the GST rate and customer state on the invoice record. Store the GSTIN when the buyer provides it. This matters for agency clients and for B2B invoices.
- The payment rails (UPI autopay limits, card recurring mandates) are a billing-seat decision. Do not store card data in our systems; use the gateway's tokens only.

## 8. Platform terms that govern our data handling

These are **Gap** items. Each must be checked against the live terms before the connector build starts. Owner: Integrations with Legal.

- **Meta (Facebook, Instagram, WhatsApp Business):** Platform Terms and Developer Policies cover data use, deletion on user request (a data deletion callback or instructions URL is typically required), restrictions on sharing and selling data, Business Verification, app review for each permission, and periodic Data Use Checkups. Permissions and access tiers decide what we can read and publish (blueprint §11).
- **Google and YouTube:** API Services User Data Policy, including the Limited Use requirements. Restricted scopes typically require an independent security assessment before production access. Quota extension requests have their own review.
- **LinkedIn:** developer agreement and API terms that limit use to approved products and organisation permissions.
- **Common expectations across platforms (Proposed):** store tokens encrypted, delete data on disconnect or request, publish a privacy policy that names the platform data, do not use platform data to train general-purpose models, and log access for audit.
- **Our own rule (Decided, from D-011):** official APIs and approved providers only. No scraping, no browser automation.

## 9. Security controls checklist (pre-pilot)

Pre-pilot means the 30-day ZenStudios pilot in blueprint §13 and the week 16 gate in §10.

- [ ] Threat model reviewed and signed off by the Architect and Security lead.
- [ ] Cross-tenant isolation tests pass in CI and in staging (including agency-client boundary cases).
- [ ] RLS enabled on all tenant-scoped tables that are queried by the API, or a documented exception for each.
- [ ] Webhook signature verification and replay defence tested with recorded provider samples.
- [ ] Token vault encryption verified; token-shaped strings absent from logs in a 24-hour soak.
- [ ] Secrets in Secrets Manager only; no long-lived CI keys; rotation procedure rehearsed.
- [ ] Prompt-injection test set run; approval gate verified for all pilot posts (no autonomous publish).
- [ ] Emergency pause tested at tenant, workspace, channel and campaign level.
- [ ] Audit events written for generation, edits, approvals, policy decisions, publication and replies; spot-checked.
- [ ] Backups restored in staging; measured RTO and RPO recorded.
- [ ] Dependency, container and secret scans clean on the release commit.
- [ ] Penetration test or external security review scoped and booked (**Gap:** budget and vendor).
- [ ] Privacy notice, consent capture, data subject request flow, and grievance contact published.
- [ ] DPA template and sub-processor list (AWS, Grafana, Sentry, LLM providers, email provider) ready.
- [ ] CERT-In point of contact and incident runbook tested in a tabletop exercise.
- [ ] Platform data deletion callback and privacy URLs configured for each app.
- [ ] Incident and breach contact tree published internally.

## 10. Decisions and gaps

| ID | Item | Status | Owner |
|---|---|---|---|
| SEC-1 | Threat model as above | Proposed | Architect + DevOps |
| SEC-2 | Envelope encryption for tokens, KMS per environment | Proposed | DevOps + Backend |
| SEC-3 | RPO/RTO tiers in §4 | Proposed | DevOps + Product |
| SEC-4 | All primary data in India (ap-south-1), DR in ap-south-2 | Proposed (answers Q-009 in part) | DevOps + Legal |
| SEC-5 | DPDP role split (processor vs fiduciary) and DPA | Gap | Legal |
| SEC-6 | DPDP timing and penalty amounts from primary text | Gap | Legal |
| SEC-7 | CERT-In log location and reportable incident mapping | Gap | Legal + Security |
| SEC-8 | Log and audit retention periods | Gap | Legal |
| SEC-9 | Meta, Google and LinkedIn data terms check | Gap | Integrations + Legal |
| SEC-10 | Pen test vendor and budget | Gap | Business |
| SEC-11 | Auth build vs buy | Gap | Architect |

## Sources (checked 2026-12-13)

- DPDP Rules, Legal500 analysis: https://www.legal500.com/intelligence/india/privacy/a-closer-look-at-the-dpdp-rules-2025
- DPDP Rules, Storyboard18 summary: https://www.storyboard18.com/amp/digital/breaking-govt-notifies-final-dpdp-rules-sets-staggered-rollout-with-key-obligations-for-data-fiduciaries-84201.htm
- DPDP Rules, PIB release (Nov 2025): https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf
- CERT-In Directions 2022, Linklaters commentary: https://www.linklaters.com/en/insights/blogs/digilinks/2022/may/india-new-and-onerous-cyber-security-framework-and-breach-reporting-obligations
- CERT-In Directions 2022, Internet Society brief: https://www.internetsociety.org/resources/doc/2022/internet-impact-brief-india-cert-in-cybersecurity-directions-2022/

Primary texts (DPDP Act 2023, DPDP Rules 2025 gazette, CERT-In Directions dated 28 April 2022) were not read directly. Treat every date and rule number here as Gap until checked.
