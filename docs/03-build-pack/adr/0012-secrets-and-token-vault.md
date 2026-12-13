# ADR-0012: Secrets and connector token vault

- **Status:** Proposed. Keeping only vault references in ordinary tables is Decided (blueprint §6, §14). The store choice
  and rotation rules are Proposed. Owner is Gap G-A14 (DevOps, week 2).
- **Date:** 2026-12-13
- **Owner:** DevOps, with the backend lead for the token service.

## Context

Customer platform tokens (Meta page and account tokens) are the highest-value secret in the system. Losing one lets
someone publish as a customer. Platform app secrets, LLM provider keys, and database credentials are also secrets.
The database must not hold secret values that a compromised application role could read.

Discovery documents describe two storage designs for the same thing:

- the security doc §3 uses envelope encryption, with ciphertext in a vault table and a KMS data key per row;
- the infrastructure plan and data model use AWS Secrets Manager and store only `vault_path` references in tables.

This ADR picks one.

## Decision drivers

1. Secret values are not readable by the application database role.
2. Separate access per worker type. The AI workers have no token access.
3. Revocation on disconnect and tenant deletion actually destroys the secret.
4. Refresh is single-flight, and a failed refresh does not loop.
5. Manageable by one DevOps owner.

## Options considered

### A. Encrypted columns with an application key
- **Cons:** the application key is a single point of compromise. Rejected.

### B. KMS-backed secret store (AWS Secrets Manager, CMK per environment), with references only in the database (chosen)
- **Pros:** the secret value never sits in the application database. Versioning and rotation are built in. Access is by IAM
  role per worker. Destruction on disconnect is a real delete.
- **Cons:** cost per secret per month, and API calls on read. A short per-worker cache is needed to keep this cheap.

### C. Third-party vault product
- **Cons:** an extra data processor with an unclear India position, and a second operations surface. Rejected for v1.

## Decision

Option **B**.

- **Storage.** Each connection's token is one Secrets Manager secret per environment, encrypted with that environment's
  KMS key, at a path `tenants/{tenant_id}/connections/{connection_id}`. Refresh writes a new version. The old version is
  destroyed after a 24-hour grace period (data model §8).
- **Database.** `token_vault_refs` holds `vault_path`, version, expiry, scope list and last refresh result. It holds no
  secret value. The envelope-encryption design in security doc §3 is superseded for tokens. Its key-rotation rules still
  apply to the KMS key.
- **Access.** Separate IAM roles per worker. The publish worker reads publish tokens. The inbox worker (v2) reads inbox
  tokens. No AI worker can read any token. The Meta app secret is readable only by the API and the token-refresh role.
- **Refresh.** Scheduled at a fixed margin before expiry (7 days, Proposed). Single-flight per connection, using a Redis lock
  keyed on the connection ID. A revoked or invalid grant moves the connection to `needs_reauth`. It does not retry in a loop.
- **Revocation.** On disconnect or tenant deletion, the secret is deleted and the reference is removed. Destruction is audited
  without the value.
- **Alerts.** A token expiring in under 7 days alerts. A log scanner alerts on any token-shaped string in logs (security §1).
- **Rotation.** Platform app secrets every 90 days or on suspicion. KMS keys rotate automatically each year. A breach drill
  rotates app secrets and revokes sessions for a tenant within two hours, tested once before the pilot.
- **Caching.** Workers may cache a decrypted token in memory for one job, never on disk and never in logs.

## Consequences

- Secrets Manager cost scales with connected accounts. At pilot scale this is small. Include it in the cost model per tenant.
- Each token read is an API call. Latency is acceptable for publish, because the publish call itself dominates.
- Re-encrypting the vault on KMS rotation is not needed, because Secrets Manager manages the envelope.
- Meta token lifetimes and rules (long-lived user and page tokens) are open (Gap G-A11 and G6). The refresh margin may change.
- YouTube refresh-token behaviour in Testing mode is unverified (connector design §5). Applies when YouTube is added in v1.1.

## Revisit triggers

- Meta token lifetimes (checked against current docs) differ from the design.
- Secrets Manager cost per tenant exceeds the ₹400 target (ADR-0008).
- A platform issues tokens that cannot be refreshed without user action at a rate the pilot cannot support.
- A security review, or the external penetration test (G5), finds a gap in access separation.

## Links

- [Security and compliance §3 (secrets, envelope encryption), §9 (checklist)](../../01-discovery/devops/security-and-compliance.md)
- [Data model §8 (token vault references)](../../01-discovery/integrations/data-model.md)
- [Infrastructure plan §4 (Secrets Manager, KMS)](../../01-discovery/devops/infrastructure-plan.md)
- [Connector adapter design §5 (token handling)](../../01-discovery/integrations/connector-adapter-design.md)
- [Architecture §6.2 rule 8, §11](../../01-discovery/product/architecture.md)
- [Observability §7, runbook 10](../../01-discovery/devops/observability-and-slos.md)
- [ADR candidates ADR-009](../../01-discovery/product/adr-candidates.md)
