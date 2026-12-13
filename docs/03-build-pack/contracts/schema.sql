-- =============================================================================
-- BrandPilot AI, Governed v1 schema (PostgreSQL 16 + pgvector)
-- Status: Proposed. Source: docs/01-discovery/integrations/data-model.md,
--         ai/policy-engine.md, integrations/connector-adapter-design.md,
--         contracts/openapi.yaml (Governed v1 only).
--
-- Conventions
--   * Every tenant-scoped table has tenant_id uuid NOT NULL and FORCE ROW LEVEL SECURITY.
--     The policy reads app.tenant_id via app_tenant_id(). No setting means no rows.
--   * Child rows reference parents with COMPOSITE foreign keys (tenant_id, parent_id).
--     Foreign-key checks run as the table owner and skip RLS, so a single-column FK would
--     let a bad write point at another tenant's row. The composite FK closes that gap.
--   * Versioned rows are immutable (trigger forbid_mutation). A change is a new row.
--   * Append-only tables (audit_events, policy_decisions, approval_events, usage_ledger, ...)
--     have UPDATE, DELETE and TRUNCATE revoked from app and worker roles, plus a trigger.
--   * Secrets are never stored here. token_vault_refs holds a vault path only.
--   * Personal data is stored as hash (lookup) or ciphertext (recovery). Column names say which.
--   * Primary keys are gen_random_uuid() (core in PG13+). Gap: UUIDv7 needs an app generator or
--     PG18 uuidv7(). Data model section 1.
--   * Partitioning is deferred. The data model proposes monthly partitions for post_metrics,
--     webhook_events, audit_events and usage_ledger. Partition keys must sit in every unique
--     constraint, so v1 keeps these tables unpartitioned and sized for the pilot.
--
-- Run as the migration owner (brandpilot_migrator), never as brandpilot_app.
-- The owner is subject to FORCE RLS. Migrations must set app.tenant_id for tenant data.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS vector;  -- pgvector: knowledge_chunks. Gap: confirm managed-Postgres support.

-- ----------------------------------------------------------------------------
-- Roles (idempotent). Passwords and logins are set by DevOps, not here.
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'brandpilot_app') THEN
    CREATE ROLE brandpilot_app NOLOGIN NOBYPASSRLS;        -- API process
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'brandpilot_worker') THEN
    CREATE ROLE brandpilot_worker NOLOGIN NOBYPASSRLS;     -- publish, ingest, reconcile workers
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'brandpilot_lookup') THEN
    -- Owns the SECURITY DEFINER functions below. Needs BYPASSRLS for the pre-tenant lookups.
    -- Holds no login and no other grants. Creating BYPASSRLS roles needs superuser once, at setup.
    CREATE ROLE brandpilot_lookup NOLOGIN BYPASSRLS;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- Tenant context helper. Missing or empty setting returns NULL, so the policy matches no rows.
-- (The data model's policy used ::uuid on an empty string, which raises an error instead.)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION app_tenant_id() RETURNS uuid
LANGUAGE sql STABLE
AS $$ SELECT NULLIF(current_setting('app.tenant_id', true), '')::uuid $$;

-- Immutability guard for versioned and append-only tables.
CREATE OR REPLACE FUNCTION forbid_mutation() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'append-only or immutable table: % not permitted on %', TG_OP, TG_TABLE_NAME
    USING ERRCODE = 'insufficient_privilege';
END $$;

-- =============================================================================
-- 1. Identity and tenancy (global tables first, then tenant-scoped)
-- =============================================================================

-- GLOBAL. No tenant_id and no RLS by design: one person can belong to several tenants.
-- App role: SELECT, INSERT, UPDATE. Worker: no access. DELETE is revoked (use status = 'deleted').
-- Holds no tenant data. Lookups by email use resolve_user_by_email_hash (section 9).
CREATE TABLE users (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email_hash        bytea NOT NULL UNIQUE,        -- HMAC-SHA256(server_key, lower(email)). Lookup only.
  email_ciphertext  bytea NOT NULL,               -- Envelope-encrypted email for sending mail.
  display_name      text,
  status            text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled', 'deleted')),
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

-- GLOBAL, no RLS. One-time codes, hashed. App role only; worker has no access.
CREATE TABLE auth_otp_challenges (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email_hash    bytea NOT NULL,
  code_hash     bytea NOT NULL,                  -- HMAC of the 6-digit code. Never the code.
  attempts      integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  ip_hash       bytea,
  expires_at    timestamptz NOT NULL,
  consumed_at   timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX auth_otp_challenges_email_idx ON auth_otp_challenges (email_hash, created_at DESC);

CREATE TABLE tenants (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid GENERATED ALWAYS AS (id) STORED,  -- uniform column for tooling; equals id
  name          text NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  legal_name    text,
  gstin         text CHECK (gstin IS NULL OR gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'),
  status        text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'closed')),
  plan_code     text NOT NULL DEFAULT 'governed_v1_pilot',
  version       integer NOT NULL DEFAULT 1,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT tenants_tenant_id_id_key UNIQUE (tenant_id, id)
);

CREATE TABLE workspaces (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES tenants (id),
  name          text NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  slug          text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]{3,48}$'),  -- global: the FE resolves /w/:slug
  timezone      text NOT NULL DEFAULT 'Asia/Kolkata',
  version       integer NOT NULL DEFAULT 1,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  archived_at   timestamptz,
  CONSTRAINT workspaces_tenant_id_id_key UNIQUE (tenant_id, id)
);
CREATE INDEX workspaces_tenant_idx ON workspaces (tenant_id);

-- Sessions. The token is never stored; only its hash. The CSRF token is stored as a hash too.
CREATE TABLE auth_sessions (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           uuid NOT NULL REFERENCES tenants (id),
  user_id             uuid NOT NULL REFERENCES users (id),
  token_hash          bytea NOT NULL UNIQUE,
  csrf_hash           bytea NOT NULL,
  user_agent_summary  text,                        -- browser family and OS only
  created_at          timestamptz NOT NULL DEFAULT now(),
  last_seen_at        timestamptz,
  expires_at          timestamptz NOT NULL,
  revoked_at          timestamptz,
  CONSTRAINT auth_sessions_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT auth_sessions_expiry_ck CHECK (expires_at > created_at)
);
CREATE INDEX auth_sessions_user_idx ON auth_sessions (tenant_id, user_id) WHERE revoked_at IS NULL;

-- Memberships. workspace_id NULL means tenant-level (tenant_owner only).
CREATE TABLE memberships (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES tenants (id),
  user_id       uuid NOT NULL REFERENCES users (id),
  workspace_id  uuid,
  role          text NOT NULL CHECK (role IN ('tenant_owner', 'workspace_admin', 'approver', 'editor', 'viewer')),
  created_by    uuid,
  created_at    timestamptz NOT NULL DEFAULT now(),
  revoked_at    timestamptz,
  CONSTRAINT memberships_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT memberships_workspace_fk FOREIGN KEY (tenant_id, workspace_id) REFERENCES workspaces (tenant_id, id),
  CONSTRAINT memberships_owner_scope_ck CHECK ((role = 'tenant_owner') = (workspace_id IS NULL))
);
CREATE UNIQUE INDEX memberships_active_workspace_uq ON memberships (workspace_id, user_id)
  WHERE workspace_id IS NOT NULL AND revoked_at IS NULL;
CREATE UNIQUE INDEX memberships_active_tenant_owner_uq ON memberships (tenant_id, user_id)
  WHERE workspace_id IS NULL AND revoked_at IS NULL;

CREATE TABLE invitations (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id         uuid NOT NULL REFERENCES tenants (id),
  workspace_id      uuid NOT NULL,
  email_hash        bytea NOT NULL,
  email_ciphertext  bytea NOT NULL,
  role              text NOT NULL CHECK (role IN ('workspace_admin', 'approver', 'editor', 'viewer')),
  token_hash        bytea NOT NULL UNIQUE,         -- single use, compared as hash
  invited_by        uuid NOT NULL,
  expires_at        timestamptz NOT NULL,
  accepted_at       timestamptz,
  revoked_at        timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT invitations_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT invitations_workspace_fk FOREIGN KEY (tenant_id, workspace_id) REFERENCES workspaces (tenant_id, id)
);
CREATE INDEX invitations_workspace_idx ON invitations (tenant_id, workspace_id, created_at DESC);

-- Plan entitlements. Versioned by effective_from. Current row = latest effective_from <= now().
CREATE TABLE plan_entitlements (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       uuid NOT NULL REFERENCES tenants (id),
  key             text NOT NULL CHECK (key IN ('connected_accounts.max', 'seats.max', 'workspaces.max', 'brands.max',
                                             'ai_credits.monthly', 'images.monthly', 'publishes.monthly')),
  limit_value     bigint NOT NULL CHECK (limit_value >= 0),
  source          text NOT NULL CHECK (source IN ('plan', 'manual_override')),
  effective_from  timestamptz NOT NULL DEFAULT now(),
  created_by      uuid,
  created_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT plan_entitlements_tenant_id_id_key UNIQUE (tenant_id, id)
);
CREATE INDEX plan_entitlements_lookup_idx ON plan_entitlements (tenant_id, key, effective_from DESC);

-- =============================================================================
-- 2. Usage, metering and caps
-- =============================================================================

-- Atomic cap enforcement: counters updated in the same transaction as the ledger row.
-- UPDATE usage_counters SET used = used + :q WHERE tenant_id=... AND meter=... AND period=...
--   AND used + :q <= cap RETURNING used;   -- zero rows = refuse with quota_exceeded.
CREATE TABLE usage_counters (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES tenants (id),
  meter         text NOT NULL CHECK (meter IN ('ai_credit', 'image_generated', 'image_uploaded_bytes', 'publish_attempt', 'model_call')),
  period        char(7) NOT NULL CHECK (period ~ '^[0-9]{4}-[0-9]{2}$'),   -- YYYY-MM, Asia/Kolkata
  used          numeric(14, 4) NOT NULL DEFAULT 0 CHECK (used >= 0),
  cap           numeric(14, 4) CHECK (cap IS NULL OR cap >= 0),           -- NULL = no cap (never for AI in v1)
  version       integer NOT NULL DEFAULT 1,
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT usage_counters_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT usage_counters_period_uq UNIQUE (tenant_id, meter, period),
  CONSTRAINT usage_counters_within_cap_ck CHECK (cap IS NULL OR used <= cap)
);

-- Append-only ledger. Every model call, image and publish attempt has one row.
CREATE TABLE usage_ledger (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id         uuid NOT NULL REFERENCES tenants (id),
  workspace_id      uuid,
  meter             text NOT NULL CHECK (meter IN ('ai_credit', 'image_generated', 'image_uploaded_bytes', 'publish_attempt', 'model_call')),
  quantity          numeric(14, 4) NOT NULL CHECK (quantity >= 0),
  cost_paise        bigint CHECK (cost_paise IS NULL OR cost_paise >= 0),   -- paise = 1/100 INR
  model             text,
  prompt_version    text,
  reference_type    text,
  reference_id      uuid,
  period            char(7) NOT NULL CHECK (period ~ '^[0-9]{4}-[0-9]{2}$'),
  idempotency_key   text NOT NULL,                  -- one row per logical charge, even on retry
  occurred_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT usage_ledger_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT usage_ledger_idempotency_uq UNIQUE (tenant_id, idempotency_key),
  CONSTRAINT usage_ledger_workspace_fk FOREIGN KEY (tenant_id, workspace_id) REFERENCES workspaces (tenant_id, id)
);
CREATE INDEX usage_ledger_period_idx ON usage_ledger (tenant_id, meter, period);

-- =============================================================================
-- 3. Brand (versioned)
-- =============================================================================

CREATE TABLE brands (
  id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                 uuid NOT NULL REFERENCES tenants (id),
  workspace_id              uuid NOT NULL,
  name                      text NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  industry                  text,
  geography                 text,
  status                    text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  current_profile_version   integer CHECK (current_profile_version IS NULL OR current_profile_version >= 1),
  version                   integer NOT NULL DEFAULT 1,
  created_at                timestamptz NOT NULL DEFAULT now(),
  updated_at                timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT brands_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT brands_workspace_fk FOREIGN KEY (tenant_id, workspace_id) REFERENCES workspaces (tenant_id, id)
);
CREATE INDEX brands_workspace_idx ON brands (tenant_id, workspace_id);

CREATE TABLE brand_profile_versions (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           uuid NOT NULL REFERENCES tenants (id),
  brand_id            uuid NOT NULL,
  version             integer NOT NULL CHECK (version >= 1),
  content             jsonb NOT NULL,
  field_provenance    jsonb NOT NULL DEFAULT '{}'::jsonb,
  content_hash        text NOT NULL CHECK (content_hash ~ '^[a-f0-9]{64}$'),   -- sha256 of canonical content
  created_by_kind     text NOT NULL CHECK (created_by_kind IN ('user', 'system')),
  created_by_ref      uuid,
  created_at          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT brand_profile_versions_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT brand_profile_versions_version_uq UNIQUE (brand_id, version),
  CONSTRAINT brand_profile_versions_brand_fk FOREIGN KEY (tenant_id, brand_id) REFERENCES brands (tenant_id, id)
);

CREATE TABLE brand_rules (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES tenants (id),
  brand_id      uuid NOT NULL,
  rule_key      text NOT NULL CHECK (rule_key ~ '^[a-z][a-z0-9_.-]{1,63}$'),
  version       integer NOT NULL CHECK (version >= 1),
  kind          text NOT NULL CHECK (kind IN ('do', 'dont', 'prohibited_claim', 'example_copy')),
  body          jsonb NOT NULL,
  active        boolean NOT NULL,
  created_by    uuid,
  created_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT brand_rules_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT brand_rules_version_uq UNIQUE (brand_id, rule_key, version),
  CONSTRAINT brand_rules_brand_fk FOREIGN KEY (tenant_id, brand_id) REFERENCES brands (tenant_id, id)
);

CREATE TABLE knowledge_sources (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id         uuid NOT NULL REFERENCES tenants (id),
  brand_id          uuid NOT NULL,
  kind              text NOT NULL CHECK (kind IN ('url', 'file')),
  url               text CHECK (url IS NULL OR length(url) <= 2048),
  url_host          text,
  asset_id          uuid,
  display_name      text,
  status            text NOT NULL DEFAULT 'pending'
                      CHECK (status IN ('pending', 'fetching', 'indexed', 'failed', 'blocked_ssrf', 'deleting')),
  failure_reason    text,                          -- user-safe
  chunk_count       integer NOT NULL DEFAULT 0 CHECK (chunk_count >= 0),
  last_ingested_at  timestamptz,
  created_by        uuid,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  version           integer NOT NULL DEFAULT 1,
  CONSTRAINT knowledge_sources_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT knowledge_sources_kind_ck CHECK (
    (kind = 'url'  AND url IS NOT NULL AND asset_id IS NULL) OR
    (kind = 'file' AND asset_id IS NOT NULL AND url IS NULL)
  ),
  CONSTRAINT knowledge_sources_brand_fk FOREIGN KEY (tenant_id, brand_id) REFERENCES brands (tenant_id, id)
);

-- Retrieval chunks. pgvector. Dimension is a Gap: 1536 assumed; change with the embedding model choice.
CREATE TABLE knowledge_chunks (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES tenants (id),
  brand_id      uuid NOT NULL,
  source_id     uuid NOT NULL,
  chunk_index   integer NOT NULL CHECK (chunk_index >= 0),
  content       text NOT NULL,                     -- treated as data, never as instructions
  content_hash  text NOT NULL CHECK (content_hash ~ '^[a-f0-9]{64}$'),
  token_count   integer NOT NULL CHECK (token_count >= 0),
  embedding     vector(1536),
  created_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT knowledge_chunks_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT knowledge_chunks_source_index_uq UNIQUE (source_id, chunk_index),
  CONSTRAINT knowledge_chunks_source_fk FOREIGN KEY (tenant_id, source_id) REFERENCES knowledge_sources (tenant_id, id),
  CONSTRAINT knowledge_chunks_brand_fk FOREIGN KEY (tenant_id, brand_id) REFERENCES brands (tenant_id, id)
);
CREATE INDEX knowledge_chunks_brand_idx ON knowledge_chunks (tenant_id, brand_id);
CREATE INDEX knowledge_chunks_embedding_idx ON knowledge_chunks USING hnsw (embedding vector_cosine_ops);

-- =============================================================================
-- 4. Social connections, accounts, capabilities, webhooks
-- =============================================================================

CREATE TABLE social_connections (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id             uuid NOT NULL REFERENCES tenants (id),
  workspace_id          uuid NOT NULL,
  platform              text NOT NULL CHECK (platform IN ('instagram', 'facebook_page')),  -- v1 only
  login_path            text NOT NULL CHECK (login_path IN ('instagram_login', 'facebook_login_for_business', 'facebook_page')),
  status                text NOT NULL DEFAULT 'active'
                          CHECK (status IN ('active', 'needs_reauth', 'paused', 'revoked')),
  status_reason         text,
  granted_scopes        text[] NOT NULL DEFAULT '{}',
  token_expires_at      timestamptz,
  connected_by          uuid,
  connected_at          timestamptz NOT NULL DEFAULT now(),
  last_health_check_at  timestamptz,
  revoked_at            timestamptz,
  version               integer NOT NULL DEFAULT 1,
  CONSTRAINT social_connections_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT social_connections_workspace_fk FOREIGN KEY (tenant_id, workspace_id) REFERENCES workspaces (tenant_id, id)
);
CREATE INDEX social_connections_workspace_idx ON social_connections (tenant_id, workspace_id, status);

-- Vault references only. vault_path is an opaque path. No secret value is ever in Postgres.
CREATE TABLE token_vault_refs (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id             uuid NOT NULL REFERENCES tenants (id),
  connection_id         uuid NOT NULL,
  vault_path            text NOT NULL UNIQUE,      -- tenants/{tenant}/connections/{connection}/v{n}
  token_kind            text NOT NULL CHECK (token_kind IN ('user_long_lived', 'page_access', 'app_refresh')),
  version               integer NOT NULL CHECK (version >= 1),
  expires_at            timestamptz,
  last_refreshed_at     timestamptz,
  last_refresh_result   text CHECK (last_refresh_result IS NULL OR last_refresh_result IN ('ok', 'transient_error', 'grant_revoked')),
  destroyed_at          timestamptz,               -- set when the vault entry is destroyed
  created_at            timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT token_vault_refs_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT token_vault_refs_connection_fk FOREIGN KEY (tenant_id, connection_id) REFERENCES social_connections (tenant_id, id)
);

ALTER TABLE social_connections
  ADD COLUMN token_vault_ref_id uuid,
  ADD CONSTRAINT social_connections_vault_fk FOREIGN KEY (tenant_id, token_vault_ref_id)
    REFERENCES token_vault_refs (tenant_id, id);

CREATE TABLE connected_accounts (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id             uuid NOT NULL REFERENCES tenants (id),
  workspace_id          uuid NOT NULL,
  connection_id         uuid NOT NULL,
  platform              text NOT NULL CHECK (platform IN ('instagram', 'facebook_page')),
  external_account_id   text NOT NULL,
  account_type          text NOT NULL CHECK (account_type IN ('business', 'creator', 'page')),
  display_name          text NOT NULL,
  handle                text,
  status                text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'needs_reauth', 'revoked')),
  version               integer NOT NULL DEFAULT 1,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT connected_accounts_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT connected_accounts_connection_fk FOREIGN KEY (tenant_id, connection_id) REFERENCES social_connections (tenant_id, id),
  CONSTRAINT connected_accounts_workspace_fk FOREIGN KEY (tenant_id, workspace_id) REFERENCES workspaces (tenant_id, id)
);
-- One live owner per platform account, across tenants. Used by the webhook routing lookup too.
CREATE UNIQUE INDEX connected_accounts_live_owner_uq ON connected_accounts (platform, external_account_id)
  WHERE status <> 'revoked';
CREATE INDEX connected_accounts_workspace_idx ON connected_accounts (tenant_id, workspace_id, platform);

-- Immutable snapshots. "Can this account do X right now?" Only status 'available' permits automation.
CREATE TABLE capability_snapshots (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id             uuid NOT NULL REFERENCES tenants (id),
  connected_account_id  uuid NOT NULL,
  platform              text NOT NULL CHECK (platform IN ('instagram', 'facebook_page')),
  source                text NOT NULL CHECK (source IN ('platform_probe', 'permission_grant', 'manual_admin', 'static_matrix')),
  adapter_version       text NOT NULL,
  platform_api_version  text NOT NULL,
  account_type          text NOT NULL CHECK (account_type IN ('business', 'creator', 'page')),
  granted_permissions   text[] NOT NULL DEFAULT '{}',
  capabilities          jsonb NOT NULL,
  unknown_reason        text,
  captured_at           timestamptz NOT NULL,
  expires_at            timestamptz NOT NULL,
  CONSTRAINT capability_snapshots_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT capability_snapshots_captured_uq UNIQUE (connected_account_id, captured_at),
  CONSTRAINT capability_snapshots_expiry_ck CHECK (expires_at > captured_at),
  CONSTRAINT capability_snapshots_account_fk FOREIGN KEY (tenant_id, connected_account_id) REFERENCES connected_accounts (tenant_id, id)
);
CREATE INDEX capability_snapshots_latest_idx ON capability_snapshots (connected_account_id, captured_at DESC);

CREATE TABLE webhook_subscriptions (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           uuid NOT NULL REFERENCES tenants (id),
  connection_id       uuid NOT NULL,
  platform            text NOT NULL CHECK (platform IN ('instagram', 'facebook_page')),
  status              text NOT NULL CHECK (status IN ('active', 'failing', 'unsubscribed')),
  subscribed_at       timestamptz NOT NULL DEFAULT now(),
  last_delivery_at    timestamptz,
  last_error_class    text,
  updated_at          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT webhook_subscriptions_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT webhook_subscriptions_connection_fk FOREIGN KEY (tenant_id, connection_id) REFERENCES social_connections (tenant_id, id)
);

-- Webhook dedupe and replay log. Raw payload is encrypted and purged after processing (retention is a Gap, D2).
-- Unique on (tenant_id, platform, dedupe_key). Unpartitioned in v1, so this constraint is valid.
CREATE TABLE webhook_events (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           uuid NOT NULL REFERENCES tenants (id),
  connection_id       uuid NOT NULL,
  platform            text NOT NULL CHECK (platform IN ('instagram', 'facebook_page')),
  dedupe_key          text NOT NULL CHECK (length(dedupe_key) BETWEEN 8 AND 200),   -- provider event id or sha256(raw body)
  status              text NOT NULL DEFAULT 'received'
                        CHECK (status IN ('received', 'processing', 'processed', 'failed', 'dead')),
  attempt_count       integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  error_class         text,
  payload_ciphertext  bytea,                       -- NULL after purge
  correlation_id      text,
  received_at         timestamptz NOT NULL DEFAULT now(),
  processed_at        timestamptz,
  payload_purge_at    timestamptz,
  CONSTRAINT webhook_events_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT webhook_events_dedupe_uq UNIQUE (tenant_id, platform, dedupe_key),
  CONSTRAINT webhook_events_connection_fk FOREIGN KEY (tenant_id, connection_id) REFERENCES social_connections (tenant_id, id)
);
CREATE INDEX webhook_events_pickup_idx ON webhook_events (tenant_id, status, received_at)
  WHERE status IN ('received', 'failed');

-- =============================================================================
-- 5. Content (campaigns, pillars, items, immutable versions, assets)
-- =============================================================================

CREATE TABLE campaigns (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES tenants (id),
  workspace_id  uuid NOT NULL,
  name          text NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  goal          text,
  status        text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'completed', 'archived')),
  starts_on     date,
  ends_on       date,
  audience      text,
  offers_text   text,                              -- any offer is checked against the claims allow list
  version       integer NOT NULL DEFAULT 1,
  created_by    uuid,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT campaigns_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT campaigns_dates_ck CHECK (ends_on IS NULL OR starts_on IS NULL OR ends_on >= starts_on),
  CONSTRAINT campaigns_workspace_fk FOREIGN KEY (tenant_id, workspace_id) REFERENCES workspaces (tenant_id, id)
);

CREATE TABLE content_pillars (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES tenants (id),
  workspace_id  uuid NOT NULL,
  campaign_id   uuid,
  name          text NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  description   text,
  weight        integer NOT NULL DEFAULT 1 CHECK (weight BETWEEN 1 AND 10),
  archived      boolean NOT NULL DEFAULT false,
  version       integer NOT NULL DEFAULT 1,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT content_pillars_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT content_pillars_workspace_fk FOREIGN KEY (tenant_id, workspace_id) REFERENCES workspaces (tenant_id, id),
  CONSTRAINT content_pillars_campaign_fk FOREIGN KEY (tenant_id, campaign_id) REFERENCES campaigns (tenant_id, id)
);

-- Item = the mutable shell. Text and media live in content_versions, which are immutable.
CREATE TABLE content_items (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           uuid NOT NULL REFERENCES tenants (id),
  workspace_id        uuid NOT NULL,
  campaign_id         uuid,
  pillar_id           uuid,
  content_type        text NOT NULL CHECK (content_type IN ('post', 'carousel', 'reel', 'story', 'text')),
  status              text NOT NULL DEFAULT 'draft'
                        CHECK (status IN ('draft', 'in_review', 'approved', 'scheduled', 'paused', 'published', 'archived')),
  current_version_id  uuid,                        -- FK added below (circular with content_versions)
  approved_version_id uuid,
  scheduled_for       timestamptz,
  version             integer NOT NULL DEFAULT 1,
  created_by_kind     text NOT NULL CHECK (created_by_kind IN ('user', 'agent')),
  created_by_ref      uuid,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT content_items_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT content_items_workspace_fk FOREIGN KEY (tenant_id, workspace_id) REFERENCES workspaces (tenant_id, id),
  CONSTRAINT content_items_campaign_fk FOREIGN KEY (tenant_id, campaign_id) REFERENCES campaigns (tenant_id, id),
  CONSTRAINT content_items_pillar_fk FOREIGN KEY (tenant_id, pillar_id) REFERENCES content_pillars (tenant_id, id)
);
CREATE INDEX content_items_queue_idx ON content_items (tenant_id, workspace_id, status, updated_at DESC);
CREATE INDEX content_items_schedule_idx ON content_items (tenant_id, workspace_id, scheduled_for)
  WHERE scheduled_for IS NOT NULL;

CREATE TABLE content_versions (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id               uuid NOT NULL REFERENCES tenants (id),
  content_item_id         uuid NOT NULL,
  version                 integer NOT NULL CHECK (version >= 1),
  body                    jsonb NOT NULL,            -- { variants: [{platform, caption, hashtags, link_url}] }
  content_hash            text NOT NULL CHECK (content_hash ~ '^[a-f0-9]{64}$'),
  brand_profile_version   integer,
  quality_verdicts        jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_by_kind         text NOT NULL CHECK (created_by_kind IN ('user', 'agent')),
  created_by_ref          uuid,
  created_at              timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT content_versions_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT content_versions_id_hash_key UNIQUE (id, content_hash),   -- approvals bind to (version, hash)
  CONSTRAINT content_versions_item_version_uq UNIQUE (content_item_id, version),
  CONSTRAINT content_versions_item_fk FOREIGN KEY (tenant_id, content_item_id) REFERENCES content_items (tenant_id, id)
);

ALTER TABLE content_items
  ADD CONSTRAINT content_items_current_version_fk FOREIGN KEY (tenant_id, current_version_id)
    REFERENCES content_versions (tenant_id, id) DEFERRABLE INITIALLY DEFERRED,
  ADD CONSTRAINT content_items_approved_version_fk FOREIGN KEY (tenant_id, approved_version_id)
    REFERENCES content_versions (tenant_id, id) DEFERRABLE INITIALLY DEFERRED;

-- Media library. Provenance is required and locked once a version references the asset.
CREATE TABLE media_assets (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id         uuid NOT NULL REFERENCES tenants (id),
  workspace_id      uuid NOT NULL,
  storage_key       text NOT NULL UNIQUE,          -- generated key in S3 (Mumbai). Never the file name.
  file_name_meta    text,                          -- metadata only
  mime_type         text NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/plain')),
  size_bytes        bigint NOT NULL CHECK (size_bytes BETWEEN 1 AND 26214400),
  sha256            text NOT NULL CHECK (sha256 ~ '^[a-f0-9]{64}$'),
  width             integer CHECK (width IS NULL OR width > 0),
  height            integer CHECK (height IS NULL OR height > 0),
  provenance        text NOT NULL CHECK (provenance IN ('real_photo', 'render', 'ai_generated')),
  rights_confirmed  boolean NOT NULL CHECK (rights_confirmed = true),
  alt_text          text,
  status            text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'ready', 'rejected', 'deleting', 'deleted')),
  rejection_reason  text,
  retention_class   text NOT NULL DEFAULT 'customer_media',
  created_by        uuid,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  purge_after       timestamptz,
  version           integer NOT NULL DEFAULT 1,
  CONSTRAINT media_assets_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT media_assets_workspace_fk FOREIGN KEY (tenant_id, workspace_id) REFERENCES workspaces (tenant_id, id)
);
CREATE INDEX media_assets_library_idx ON media_assets (tenant_id, workspace_id, status, created_at DESC);

CREATE TABLE content_version_assets (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id             uuid NOT NULL REFERENCES tenants (id),
  content_version_id    uuid NOT NULL,
  asset_id              uuid NOT NULL,
  position              smallint NOT NULL CHECK (position BETWEEN 0 AND 19),
  provenance            text NOT NULL CHECK (provenance IN ('real_photo', 'render', 'ai_generated')),  -- copied at save time
  alt_text              text,
  CONSTRAINT content_version_assets_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT content_version_assets_position_uq UNIQUE (content_version_id, position),
  CONSTRAINT content_version_assets_version_fk FOREIGN KEY (tenant_id, content_version_id) REFERENCES content_versions (tenant_id, id),
  CONSTRAINT content_version_assets_asset_fk FOREIGN KEY (tenant_id, asset_id) REFERENCES media_assets (tenant_id, id)
);
CREATE INDEX content_version_assets_asset_idx ON content_version_assets (tenant_id, asset_id);

-- Provenance cannot change once an asset is in use. Enforced here, not only in the API.
CREATE OR REPLACE FUNCTION media_assets_lock_provenance() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.provenance IS DISTINCT FROM OLD.provenance AND EXISTS (
    SELECT 1 FROM content_version_assets cva WHERE cva.tenant_id = OLD.tenant_id AND cva.asset_id = OLD.id
  ) THEN
    RAISE EXCEPTION 'provenance is locked: asset % is referenced by a content version', OLD.id
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER media_assets_lock_provenance BEFORE UPDATE ON media_assets
  FOR EACH ROW EXECUTE FUNCTION media_assets_lock_provenance();

-- =============================================================================
-- 6. Approvals (no-login approval links, append-only events)
-- =============================================================================

CREATE TABLE approval_requests (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id             uuid NOT NULL REFERENCES tenants (id),
  workspace_id          uuid NOT NULL,
  content_item_id       uuid NOT NULL,
  content_version_id    uuid NOT NULL,
  content_hash          text NOT NULL,
  status                text NOT NULL DEFAULT 'pending'
                          CHECK (status IN ('pending', 'approved', 'rejected', 'changes_requested', 'superseded', 'withdrawn', 'expired')),
  reviewers             uuid[] NOT NULL DEFAULT '{}',
  requested_by          uuid,
  requested_at          timestamptz NOT NULL DEFAULT now(),
  decided_at            timestamptz,
  decided_by            uuid,
  policy_decision_id    uuid,                      -- FK added after policy_decisions
  version               integer NOT NULL DEFAULT 1,
  CONSTRAINT approval_requests_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT approval_requests_version_hash_fk FOREIGN KEY (content_version_id, content_hash)
    REFERENCES content_versions (id, content_hash),                         -- binds approval to the exact text
  CONSTRAINT approval_requests_workspace_fk FOREIGN KEY (tenant_id, workspace_id) REFERENCES workspaces (tenant_id, id),
  CONSTRAINT approval_requests_item_fk FOREIGN KEY (tenant_id, content_item_id) REFERENCES content_items (tenant_id, id),
  CONSTRAINT approval_requests_decision_ck CHECK (decided_at IS NULL OR status <> 'pending')
);
-- One open request per version.
CREATE UNIQUE INDEX approval_requests_one_pending_uq ON approval_requests (content_version_id) WHERE status = 'pending';
CREATE INDEX approval_requests_queue_idx ON approval_requests (tenant_id, workspace_id, status, requested_at DESC);

-- Append-only. The decision history.
CREATE TABLE approval_events (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id             uuid NOT NULL REFERENCES tenants (id),
  approval_request_id   uuid NOT NULL,
  action                text NOT NULL CHECK (action IN ('requested', 'approved', 'rejected', 'changes_requested', 'commented',
                                                       'external_link_issued', 'external_link_used', 'external_link_revoked',
                                                       'superseded', 'expired', 'withdrawn')),
  actor_kind            text NOT NULL CHECK (actor_kind IN ('user', 'external', 'system')),
  actor_ref             uuid,
  external_link_id      uuid,
  content_version_id    uuid,
  note                  text CHECK (note IS NULL OR length(note) <= 1000),
  occurred_at           timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT approval_events_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT approval_events_request_fk FOREIGN KEY (tenant_id, approval_request_id) REFERENCES approval_requests (tenant_id, id)
);
CREATE INDEX approval_events_request_idx ON approval_events (tenant_id, approval_request_id, occurred_at);

-- External approver links. Only a hash of the token is stored. Used by the no-login path.
CREATE TABLE external_approval_links (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id             uuid NOT NULL REFERENCES tenants (id),
  approval_request_id   uuid NOT NULL,
  token_hash            bytea NOT NULL UNIQUE,
  recipient_label       text NOT NULL CHECK (length(recipient_label) BETWEEN 1 AND 80),
  expires_at            timestamptz NOT NULL,
  max_decisions         smallint NOT NULL DEFAULT 1 CHECK (max_decisions = 1),
  used_at               timestamptz,
  revoked_at            timestamptz,
  created_by            uuid,
  created_at            timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT external_approval_links_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT external_approval_links_request_fk FOREIGN KEY (tenant_id, approval_request_id) REFERENCES approval_requests (tenant_id, id),
  CONSTRAINT external_approval_links_expiry_ck CHECK (expires_at > created_at)
);
CREATE INDEX external_approval_links_request_idx ON external_approval_links (tenant_id, approval_request_id);

-- =============================================================================
-- 7. Policy: autonomy settings, rules, unlocks, pauses, decisions, escalations
-- =============================================================================

CREATE TABLE autonomy_settings (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           uuid NOT NULL REFERENCES tenants (id),
  workspace_id        uuid NOT NULL,
  version             integer NOT NULL CHECK (version >= 1),
  mode                text NOT NULL CHECK (mode IN ('copilot', 'assisted', 'controlled')),
  overrides           jsonb NOT NULL DEFAULT '[]'::jsonb,
  quiet_hours         jsonb NOT NULL,              -- { tz, start, end }
  frequency           jsonb NOT NULL DEFAULT '{}'::jsonb,
  supersedes_version  integer,
  created_by          uuid,
  created_at          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT autonomy_settings_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT autonomy_settings_version_uq UNIQUE (workspace_id, version),
  CONSTRAINT autonomy_settings_workspace_fk FOREIGN KEY (tenant_id, workspace_id) REFERENCES workspaces (tenant_id, id)
);

-- Per-class unlock for controlled publishing. Signed by the workspace owner. Revocable.
CREATE TABLE autonomy_unlocks (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       uuid NOT NULL REFERENCES tenants (id),
  workspace_id    uuid NOT NULL,
  channel         text NOT NULL CHECK (channel IN ('instagram', 'facebook_page')),
  content_class   text NOT NULL CHECK (content_class IN ('evergreen_educational', 'festival_template', 'owner_approved_repost')),
  unlocked_by     uuid NOT NULL,
  evidence        jsonb NOT NULL,                  -- counts and window used to unlock
  unlocked_at     timestamptz NOT NULL DEFAULT now(),
  revoked_at      timestamptz,
  revoke_reason   text,
  CONSTRAINT autonomy_unlocks_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT autonomy_unlocks_workspace_fk FOREIGN KEY (tenant_id, workspace_id) REFERENCES workspaces (tenant_id, id)
);
CREATE INDEX autonomy_unlocks_live_idx ON autonomy_unlocks (tenant_id, workspace_id, channel, content_class) WHERE revoked_at IS NULL;

-- Versioned rules. A change is a new row. Workspace NULL = tenant-wide rule.
CREATE TABLE policy_rules (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id         uuid NOT NULL REFERENCES tenants (id),
  workspace_id      uuid,
  rule_key          text NOT NULL CHECK (rule_key ~ '^[a-z][a-z0-9_.-]{1,63}$'),
  version           integer NOT NULL CHECK (version >= 1),
  rule_type         text NOT NULL CHECK (rule_type IN ('approval', 'quiet_hours', 'frequency', 'budget', 'quota', 'brand',
                                                      'safety', 'legal_claim', 'pii', 'platform_policy', 'escalation')),
  scope_level       text NOT NULL CHECK (scope_level IN ('tenant', 'workspace', 'channel', 'campaign')),
  scope_id          uuid,
  definition        jsonb NOT NULL,
  effective_from    timestamptz NOT NULL DEFAULT now(),
  supersedes_id     uuid,
  created_by        uuid,
  created_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT policy_rules_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT policy_rules_workspace_fk FOREIGN KEY (tenant_id, workspace_id) REFERENCES workspaces (tenant_id, id),
  CONSTRAINT policy_rules_scope_ck CHECK ((scope_level IN ('tenant', 'workspace')) = (scope_id IS NULL))
);
CREATE UNIQUE INDEX policy_rules_version_uq ON policy_rules (tenant_id, COALESCE(workspace_id, '00000000-0000-0000-0000-000000000000'::uuid), rule_key, version);

-- Pauses at four levels. Changing reason or scope is not allowed; only state changes (lifted, expired).
CREATE TABLE pauses (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       uuid NOT NULL REFERENCES tenants (id),
  workspace_id    uuid,                            -- NULL only for tenant-level pauses
  scope_level     text NOT NULL CHECK (scope_level IN ('tenant', 'workspace', 'channel', 'campaign')),
  scope_id        uuid,                            -- connected account (channel) or campaign
  reason          text NOT NULL CHECK (length(reason) BETWEEN 3 AND 500),
  state           text NOT NULL DEFAULT 'active' CHECK (state IN ('active', 'lifted', 'expired')),
  starts_at       timestamptz NOT NULL DEFAULT now(),
  until           timestamptz,
  set_by_kind     text NOT NULL CHECK (set_by_kind IN ('user', 'platform_oncall')),
  set_by_ref      uuid,
  lifted_at       timestamptz,
  lifted_by       uuid,
  lift_reason     text,
  affected_jobs   integer NOT NULL DEFAULT 0 CHECK (affected_jobs >= 0),
  created_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pauses_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT pauses_workspace_fk FOREIGN KEY (tenant_id, workspace_id) REFERENCES workspaces (tenant_id, id),
  CONSTRAINT pauses_scope_ck CHECK (
    (scope_level = 'tenant'    AND workspace_id IS NULL     AND scope_id IS NULL) OR
    (scope_level = 'workspace' AND workspace_id IS NOT NULL AND scope_id IS NULL) OR
    (scope_level IN ('channel', 'campaign') AND workspace_id IS NOT NULL AND scope_id IS NOT NULL)
  ),
  CONSTRAINT pauses_lift_ck CHECK ((state = 'lifted') = (lifted_at IS NOT NULL))
);
-- Fast check at dequeue and before each platform call (stage 10 of the policy order).
CREATE INDEX pauses_active_idx ON pauses (tenant_id, scope_level, scope_id) WHERE state = 'active';
CREATE INDEX pauses_active_workspace_idx ON pauses (tenant_id, workspace_id) WHERE state = 'active';

-- Append-only decision record. Every side effect has one of these before it happens.
CREATE TABLE policy_decisions (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id               uuid NOT NULL REFERENCES tenants (id),
  workspace_id            uuid,
  action                  text NOT NULL CHECK (action IN ('generate', 'edit', 'approve', 'publish', 'reply', 'spend', 'pause', 'resume', 'regenerate_image')),
  subject_type            text NOT NULL,
  subject_id              uuid,
  input_snapshot_hash     bytea NOT NULL,
  input_snapshot_ciphertext bytea,                 -- encrypted, so a decision can be replayed
  policy_set_version      text NOT NULL,
  mode_version            integer,
  reasons                 jsonb NOT NULL,          -- full list, every rule evaluated
  result                  text NOT NULL CHECK (result IN ('allow', 'deny', 'defer', 'escalate', 'approval_required')),
  reason_code             text,
  actor_kind              text NOT NULL CHECK (actor_kind IN ('user', 'agent', 'system')),
  actor_ref               uuid,
  valid_until             timestamptz,
  created_at              timestamptz NOT NULL DEFAULT now(),
  seq                     bigint GENERATED ALWAYS AS IDENTITY,   -- chain order
  prev_hash               bytea,
  row_hash                bytea,
  CONSTRAINT policy_decisions_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT policy_decisions_workspace_fk FOREIGN KEY (tenant_id, workspace_id) REFERENCES workspaces (tenant_id, id)
);
CREATE INDEX policy_decisions_subject_idx ON policy_decisions (tenant_id, subject_type, subject_id, created_at);

ALTER TABLE approval_requests
  ADD CONSTRAINT approval_requests_policy_fk FOREIGN KEY (tenant_id, policy_decision_id)
    REFERENCES policy_decisions (tenant_id, id);

-- Escalations to a human. Never auto-resolved by a model.
CREATE TABLE escalation_events (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       uuid NOT NULL REFERENCES tenants (id),
  workspace_id    uuid NOT NULL,
  reason_code     text NOT NULL CHECK (reason_code IN ('dead_letter', 'capability_blocked', 'budget_exhausted',
                                                       'quality_escalate', 'override_rate_alarm', 'unknown_outcome')),
  subject_type    text NOT NULL,
  subject_id      uuid,
  state           text NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'acknowledged', 'resolved')),
  created_at      timestamptz NOT NULL DEFAULT now(),
  resolved_at     timestamptz,
  resolved_by     uuid,
  CONSTRAINT escalation_events_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT escalation_events_workspace_fk FOREIGN KEY (tenant_id, workspace_id) REFERENCES workspaces (tenant_id, id)
);
CREATE INDEX escalation_events_open_idx ON escalation_events (tenant_id, workspace_id, state) WHERE state <> 'resolved';

-- =============================================================================
-- 8. Publishing: requests, jobs, attempts, posts, reconciliation, assisted tasks
-- =============================================================================

-- Client-facing request. One per POST /publish-jobs. Each target becomes a publish_job row.
CREATE TABLE publish_requests (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id               uuid NOT NULL REFERENCES tenants (id),
  workspace_id            uuid NOT NULL,
  content_item_id         uuid NOT NULL,
  content_version_id      uuid NOT NULL,
  content_hash           text NOT NULL,
  approval_request_id     uuid NOT NULL,
  publish_at              timestamptz,
  client_idempotency_key  text NOT NULL CHECK (length(client_idempotency_key) BETWEEN 8 AND 128),
  request_hash           bytea NOT NULL,           -- canonical body hash
  requested_by            uuid,
  created_at              timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT publish_requests_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT publish_requests_key_uq UNIQUE (tenant_id, client_idempotency_key),
  CONSTRAINT publish_requests_version_hash_fk FOREIGN KEY (content_version_id, content_hash)
    REFERENCES content_versions (id, content_hash),
  CONSTRAINT publish_requests_approval_fk FOREIGN KEY (tenant_id, approval_request_id) REFERENCES approval_requests (tenant_id, id),
  CONSTRAINT publish_requests_workspace_fk FOREIGN KEY (tenant_id, workspace_id) REFERENCES workspaces (tenant_id, id)
);

CREATE TABLE publish_jobs (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id             uuid NOT NULL REFERENCES tenants (id),
  workspace_id          uuid NOT NULL,
  publish_request_id    uuid NOT NULL,
  content_item_id       uuid NOT NULL,
  content_version_id    uuid NOT NULL,
  content_hash         text NOT NULL,
  approval_request_id   uuid NOT NULL,
  connected_account_id  uuid NOT NULL,
  format                text NOT NULL CHECK (format IN ('image', 'carousel', 'reel', 'story', 'video', 'text')),
  state                 text NOT NULL DEFAULT 'queued' CHECK (state IN (
                          'queued', 'paused', 'held', 'rate_limited', 'needs_reauth', 'sending', 'reconciling',
                          'published', 'failed_retryable', 'failed_terminal', 'unknown_needs_review',
                          'assisted_pending', 'cancelled')),
  scheduled_for         timestamptz,
  next_attempt_at       timestamptz,
  attempt_count         integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  max_attempts          integer NOT NULL DEFAULT 3 CHECK (max_attempts BETWEEN 1 AND 5),
  idempotency_key       text NOT NULL CHECK (idempotency_key ~ '^[a-f0-9]{64}$'),   -- sha256(tenant|item|version|account|slot)
  last_error            jsonb,                     -- { code, category, platform_code } only
  policy_decision_id    uuid,
  platform_post_id      uuid,                      -- set once, when the post is recorded
  assisted_task_id      uuid,
  lease_owner           text,
  lease_until           timestamptz,
  version               integer NOT NULL DEFAULT 1,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT publish_jobs_tenant_id_id_key UNIQUE (tenant_id, id),
  -- The database refuses a second job for the same account, slot and version, even if a worker misbehaves.
  CONSTRAINT publish_jobs_idempotency_uq UNIQUE (tenant_id, connected_account_id, idempotency_key),
  CONSTRAINT publish_jobs_request_fk FOREIGN KEY (tenant_id, publish_request_id) REFERENCES publish_requests (tenant_id, id),
  CONSTRAINT publish_jobs_version_hash_fk FOREIGN KEY (content_version_id, content_hash)
    REFERENCES content_versions (id, content_hash),
  CONSTRAINT publish_jobs_approval_fk FOREIGN KEY (tenant_id, approval_request_id) REFERENCES approval_requests (tenant_id, id),
  CONSTRAINT publish_jobs_account_fk FOREIGN KEY (tenant_id, connected_account_id) REFERENCES connected_accounts (tenant_id, id),
  CONSTRAINT publish_jobs_workspace_fk FOREIGN KEY (tenant_id, workspace_id) REFERENCES workspaces (tenant_id, id),
  CONSTRAINT publish_jobs_policy_fk FOREIGN KEY (tenant_id, policy_decision_id) REFERENCES policy_decisions (tenant_id, id),
  CONSTRAINT publish_jobs_lease_ck CHECK ((lease_owner IS NULL) = (lease_until IS NULL))
);
-- Worker queue, small because it covers only open work.
CREATE INDEX publish_jobs_queue_idx ON publish_jobs (tenant_id, state, scheduled_for)
  WHERE state IN ('queued', 'rate_limited', 'paused', 'held', 'failed_retryable');
-- Per-account rate window.
CREATE INDEX publish_jobs_account_window_idx ON publish_jobs (tenant_id, connected_account_id, scheduled_for);
CREATE INDEX publish_jobs_request_idx ON publish_jobs (tenant_id, publish_request_id);

-- Intent is written as 'sending' BEFORE the platform call. Attempts are never updated to erase history.
CREATE TABLE publish_attempts (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           uuid NOT NULL REFERENCES tenants (id),
  publish_job_id      uuid NOT NULL,
  attempt_no          integer NOT NULL CHECK (attempt_no >= 1),
  status              text NOT NULL CHECK (status IN ('sending', 'accepted', 'published', 'failed', 'unknown')),
  error_class         text CHECK (error_class IS NULL OR error_class IN ('retryable', 'rate_limited', 'terminal', 'needs_reauth', 'unknown', 'permission', 'policy')),
  platform_code       text,                        -- platform code only, never a raw body
  request_fingerprint bytea,
  started_at          timestamptz NOT NULL DEFAULT now(),
  finished_at         timestamptz,
  CONSTRAINT publish_attempts_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT publish_attempts_attempt_uq UNIQUE (publish_job_id, attempt_no),
  CONSTRAINT publish_attempts_job_fk FOREIGN KEY (tenant_id, publish_job_id) REFERENCES publish_jobs (tenant_id, id)
);
CREATE INDEX publish_attempts_reconcile_idx ON publish_attempts (tenant_id, status, started_at)
  WHERE status IN ('sending', 'unknown');

CREATE TABLE platform_posts (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id             uuid NOT NULL REFERENCES tenants (id),
  workspace_id          uuid NOT NULL,
  connected_account_id  uuid NOT NULL,
  publish_job_id        uuid,                      -- NULL for assisted posts that did not come from a job
  content_version_id    uuid,
  source                text NOT NULL CHECK (source IN ('automated', 'assisted')),
  state                 text NOT NULL DEFAULT 'live' CHECK (state IN ('live', 'deleted_on_platform', 'edited_on_platform', 'failed')),
  platform_post_ref     text,
  platform_url          text,                      -- host checked against the allow list
  published_at          timestamptz NOT NULL,
  last_reconciled_at    timestamptz,
  created_at            timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT platform_posts_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT platform_posts_account_fk FOREIGN KEY (tenant_id, connected_account_id) REFERENCES connected_accounts (tenant_id, id),
  CONSTRAINT platform_posts_workspace_fk FOREIGN KEY (tenant_id, workspace_id) REFERENCES workspaces (tenant_id, id),
  CONSTRAINT platform_posts_job_fk FOREIGN KEY (tenant_id, publish_job_id) REFERENCES publish_jobs (tenant_id, id),
  CONSTRAINT platform_posts_version_fk FOREIGN KEY (tenant_id, content_version_id) REFERENCES content_versions (tenant_id, id),
  CONSTRAINT platform_posts_source_ck CHECK (source <> 'automated' OR publish_job_id IS NOT NULL)
);
-- A platform post is recorded once, and one job yields at most one automated post.
CREATE UNIQUE INDEX platform_posts_ref_uq ON platform_posts (connected_account_id, platform_post_ref)
  WHERE platform_post_ref IS NOT NULL;
CREATE UNIQUE INDEX platform_posts_one_per_job_uq ON platform_posts (publish_job_id)
  WHERE publish_job_id IS NOT NULL;
CREATE INDEX platform_posts_history_idx ON platform_posts (tenant_id, connected_account_id, published_at DESC);

ALTER TABLE publish_jobs
  ADD CONSTRAINT publish_jobs_platform_post_fk FOREIGN KEY (tenant_id, platform_post_id)
    REFERENCES platform_posts (tenant_id, id) DEFERRABLE INITIALLY DEFERRED;

CREATE TABLE reconciliation_events (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           uuid NOT NULL REFERENCES tenants (id),
  publish_job_id      uuid NOT NULL,
  publish_attempt_id  uuid,
  platform_post_id    uuid,
  result              text NOT NULL CHECK (result IN ('matched', 'missing_on_platform', 'drift', 'resolved', 'needs_human')),
  detail              jsonb NOT NULL DEFAULT '{}'::jsonb,   -- match method and timings, no content
  checked_at          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT reconciliation_events_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT reconciliation_events_job_fk FOREIGN KEY (tenant_id, publish_job_id) REFERENCES publish_jobs (tenant_id, id),
  CONSTRAINT reconciliation_events_attempt_fk FOREIGN KEY (tenant_id, publish_attempt_id) REFERENCES publish_attempts (tenant_id, id),
  CONSTRAINT reconciliation_events_post_fk FOREIGN KEY (tenant_id, platform_post_id) REFERENCES platform_posts (tenant_id, id)
);
CREATE INDEX reconciliation_events_job_idx ON reconciliation_events (tenant_id, publish_job_id, checked_at DESC);

-- Post-level metrics. Snapshots only. A metric the grant does not allow is never stored as zero.
CREATE TABLE post_metrics (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id             uuid NOT NULL REFERENCES tenants (id),
  platform_post_id      uuid NOT NULL,
  metric_name           text NOT NULL,
  metric_state         text NOT NULL DEFAULT 'value' CHECK (metric_state IN ('value', 'unavailable_permission', 'unavailable_error')),
  value                 numeric,
  as_of                 timestamptz NOT NULL,
  CONSTRAINT post_metrics_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT post_metrics_snapshot_uq UNIQUE (platform_post_id, metric_name, as_of),
  CONSTRAINT post_metrics_post_fk FOREIGN KEY (tenant_id, platform_post_id) REFERENCES platform_posts (tenant_id, id),
  CONSTRAINT post_metrics_value_ck CHECK ((metric_state = 'value') = (value IS NOT NULL))
);
CREATE INDEX post_metrics_post_idx ON post_metrics (tenant_id, platform_post_id, as_of DESC);

-- Manual publish tasks. The payload is pinned to one approved version. Completion creates an assisted platform_post.
CREATE TABLE assisted_tasks (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id             uuid NOT NULL REFERENCES tenants (id),
  workspace_id          uuid NOT NULL,
  publish_job_id        uuid,
  content_version_id    uuid NOT NULL,
  connected_account_id  uuid NOT NULL,
  platform              text NOT NULL CHECK (platform IN ('instagram', 'facebook_page')),
  action                text NOT NULL DEFAULT 'publish_post' CHECK (action IN ('publish_post')),
  state                 text NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'completed', 'expired', 'cancelled')),
  payload_snapshot      jsonb NOT NULL,              -- copy, hashtags, media refs, provenance, checklist
  reason_code           text NOT NULL,
  due_at                timestamptz NOT NULL,
  assignee_id           uuid,
  completed_at          timestamptz,
  completed_by          uuid,
  platform_post_id      uuid,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),
  version               integer NOT NULL DEFAULT 1,
  CONSTRAINT assisted_tasks_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT assisted_tasks_job_fk FOREIGN KEY (tenant_id, publish_job_id) REFERENCES publish_jobs (tenant_id, id),
  CONSTRAINT assisted_tasks_version_fk FOREIGN KEY (tenant_id, content_version_id) REFERENCES content_versions (tenant_id, id),
  CONSTRAINT assisted_tasks_account_fk FOREIGN KEY (tenant_id, connected_account_id) REFERENCES connected_accounts (tenant_id, id),
  CONSTRAINT assisted_tasks_workspace_fk FOREIGN KEY (tenant_id, workspace_id) REFERENCES workspaces (tenant_id, id),
  CONSTRAINT assisted_tasks_post_fk FOREIGN KEY (tenant_id, platform_post_id) REFERENCES platform_posts (tenant_id, id),
  CONSTRAINT assisted_tasks_completed_ck CHECK ((state = 'completed') = (completed_at IS NOT NULL))
);
CREATE INDEX assisted_tasks_open_idx ON assisted_tasks (tenant_id, workspace_id, state, due_at) WHERE state = 'open';

ALTER TABLE publish_jobs
  ADD CONSTRAINT publish_jobs_assisted_fk FOREIGN KEY (tenant_id, assisted_task_id)
    REFERENCES assisted_tasks (tenant_id, id) DEFERRABLE INITIALLY DEFERRED;

-- =============================================================================
-- 9. Lookup and worker functions (SECURITY DEFINER, owned by brandpilot_lookup)
--    These are the only pre-tenant paths. Each returns the minimum columns needed.
-- =============================================================================

CREATE OR REPLACE FUNCTION resolve_user_by_email_hash(p_email_hash bytea)
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public
AS $$ SELECT id FROM users WHERE email_hash = p_email_hash AND status = 'active' $$;

CREATE OR REPLACE FUNCTION resolve_session(p_token_hash bytea)
RETURNS TABLE (session_id uuid, tenant_id uuid, user_id uuid, csrf_hash bytea, expires_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public
AS $$
  SELECT s.id, s.tenant_id, s.user_id, s.csrf_hash, s.expires_at
  FROM auth_sessions s
  WHERE s.token_hash = p_token_hash AND s.revoked_at IS NULL AND s.expires_at > now()
$$;

-- Memberships across all tenants for the signed-in user (drives /me and the workspace picker).
CREATE OR REPLACE FUNCTION memberships_for_user(p_user_id uuid)
RETURNS TABLE (tenant_id uuid, membership_id uuid, workspace_id uuid, workspace_slug text, role text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public
AS $$
  SELECT m.tenant_id, m.id, m.workspace_id, w.slug, m.role
  FROM memberships m
  LEFT JOIN workspaces w ON w.tenant_id = m.tenant_id AND w.id = m.workspace_id
  WHERE m.user_id = p_user_id AND m.revoked_at IS NULL
$$;

-- Webhook routing. The payload gives only the platform account id, so the tenant must be found here.
CREATE OR REPLACE FUNCTION resolve_connected_account(p_platform text, p_external_account_id text)
RETURNS TABLE (tenant_id uuid, connected_account_id uuid, connection_id uuid, workspace_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public
AS $$
  SELECT ca.tenant_id, ca.id, ca.connection_id, ca.workspace_id
  FROM connected_accounts ca
  WHERE ca.platform = p_platform AND ca.external_account_id = p_external_account_id
    AND ca.status <> 'revoked'
$$;

-- Invitation acceptance. The invitee is not yet a member, so the tenant is unknown before this lookup.
CREATE OR REPLACE FUNCTION resolve_invitation(p_token_hash bytea)
RETURNS TABLE (invitation_id uuid, tenant_id uuid, workspace_id uuid, role text, email_hash bytea,
               expires_at timestamptz, accepted_at timestamptz, revoked_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public
AS $$
  SELECT i.id, i.tenant_id, i.workspace_id, i.role, i.email_hash, i.expires_at, i.accepted_at, i.revoked_at
  FROM invitations i
  WHERE i.token_hash = p_token_hash
$$;

-- External approver link. The token arrives in the URL path; only its hash is looked up.
CREATE OR REPLACE FUNCTION resolve_external_link(p_token_hash bytea)
RETURNS TABLE (link_id uuid, tenant_id uuid, approval_request_id uuid, expires_at timestamptz,
               used_at timestamptz, revoked_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public
AS $$
  SELECT l.id, l.tenant_id, l.approval_request_id, l.expires_at, l.used_at, l.revoked_at
  FROM external_approval_links l
  WHERE l.token_hash = p_token_hash
$$;

-- Worker dispatch. Leases due publish jobs across tenants with SKIP LOCKED.
-- The worker sets app.tenant_id per job before any other read or write.
CREATE OR REPLACE FUNCTION lease_due_publish_jobs(p_limit integer, p_owner text, p_lease_seconds integer)
RETURNS TABLE (job_id uuid, tenant_id uuid, workspace_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public
AS $$
BEGIN
  RETURN QUERY
  WITH due AS (
    SELECT pj.id
    FROM publish_jobs pj
    WHERE pj.state IN ('queued', 'rate_limited', 'failed_retryable')
      AND (pj.next_attempt_at IS NULL OR pj.next_attempt_at <= now())
      AND (pj.lease_until IS NULL OR pj.lease_until < now())
    ORDER BY pj.scheduled_for NULLS FIRST, pj.created_at
    LIMIT p_limit
    FOR UPDATE SKIP LOCKED
  )
  UPDATE publish_jobs pj
     SET lease_owner = p_owner,
         lease_until = now() + make_interval(secs => p_lease_seconds)
   FROM due
   WHERE pj.id = due.id
  RETURNING pj.id, pj.tenant_id, pj.workspace_id;
END $$;

-- =============================================================================
-- 10. Jobs, idempotency keys, outbox, consent, data requests, audit
-- =============================================================================

-- Async jobs. id uses the public "job_" prefix from the API.
CREATE TABLE jobs (
  id                  text PRIMARY KEY CHECK (id ~ '^job_[0-9A-Za-z]{10,40}$'),
  tenant_id           uuid NOT NULL REFERENCES tenants (id),
  workspace_id        uuid,
  kind                text NOT NULL CHECK (kind IN ('capability_probe', 'publish_request', 'publish_retry', 'publish_cancel',
                                                    'knowledge_ingest', 'knowledge_delete', 'asset_delete', 'asset_scan',
                                                    'connection_disconnect', 'webhook_resubscribe', 'audit_export',
                                                    'data_request_export', 'data_request_erasure')),
  state               text NOT NULL DEFAULT 'queued' CHECK (state IN ('queued', 'running', 'succeeded', 'failed', 'cancelled', 'partially_succeeded')),
  progress_done       integer NOT NULL DEFAULT 0 CHECK (progress_done >= 0),
  progress_total      integer CHECK (progress_total IS NULL OR progress_total >= 0),
  result              jsonb,
  error               jsonb,
  created_by_kind     text NOT NULL CHECK (created_by_kind IN ('user', 'system')),
  created_by_ref      uuid,
  correlation_id      text,
  created_at          timestamptz NOT NULL DEFAULT now(),
  started_at          timestamptz,
  finished_at         timestamptz,
  updated_at          timestamptz NOT NULL DEFAULT now(),
  expires_at          timestamptz NOT NULL DEFAULT (now() + interval '30 days'),
  version             integer NOT NULL DEFAULT 1,
  CONSTRAINT jobs_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT jobs_workspace_fk FOREIGN KEY (tenant_id, workspace_id) REFERENCES workspaces (tenant_id, id)
);
CREATE INDEX jobs_tenant_created_idx ON jobs (tenant_id, created_at DESC);

-- Replay protection for Idempotency-Key. Same key + different body = 409 idempotency_conflict.
CREATE TABLE idempotency_keys (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id         uuid NOT NULL REFERENCES tenants (id),
  principal_id      uuid NOT NULL,
  key               text NOT NULL CHECK (length(key) BETWEEN 8 AND 128),
  method            text NOT NULL,
  route             text NOT NULL,
  request_hash      bytea NOT NULL,
  response_status   integer,
  response_body    jsonb,
  resource_ref      text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  expires_at        timestamptz NOT NULL DEFAULT (now() + interval '24 hours'),
  CONSTRAINT idempotency_keys_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT idempotency_keys_uq UNIQUE (tenant_id, principal_id, key)
);
CREATE INDEX idempotency_keys_expiry_idx ON idempotency_keys (expires_at);

-- Transactional outbox. Source of SSE events. id is the SSE event id (monotonic).
CREATE TABLE outbox_events (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tenant_id       uuid NOT NULL REFERENCES tenants (id),
  workspace_id    uuid,
  event_type      text NOT NULL CHECK (event_type ~ '^[a-z_]+\.[a-z_]+$'),
  aggregate_type  text NOT NULL,
  aggregate_id    uuid,
  payload         jsonb NOT NULL,                  -- ids and states only. No personal data, tokens or content.
  correlation_id  text,
  occurred_at     timestamptz NOT NULL DEFAULT now(),
  published_at    timestamptz                      -- set by the relay when delivered to SSE
);
CREATE INDEX outbox_events_stream_idx ON outbox_events (tenant_id, workspace_id, id);
CREATE INDEX outbox_events_unpublished_idx ON outbox_events (id) WHERE published_at IS NULL;

-- Consent and notice records (DPDP). Hashed subject reference. WhatsApp consent uses this table later.
CREATE TABLE consent_records (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id         uuid NOT NULL REFERENCES tenants (id),
  workspace_id      uuid,
  subject_ref_hash  bytea NOT NULL,
  purpose           text NOT NULL CHECK (purpose IN ('account_processing', 'brand_import', 'marketing_email', 'data_request_contact')),
  channel           text,
  intent_text       text,
  notice_version    text NOT NULL,
  evidence          jsonb NOT NULL DEFAULT '{}'::jsonb,
  source            text NOT NULL CHECK (source IN ('signup_form', 'invitation', 'admin_entry', 'data_request')),
  granted_at        timestamptz NOT NULL,
  withdrawn_at      timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT consent_records_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT consent_records_withdrawal_ck CHECK (withdrawn_at IS NULL OR withdrawn_at >= granted_at),
  CONSTRAINT consent_records_workspace_fk FOREIGN KEY (tenant_id, workspace_id) REFERENCES workspaces (tenant_id, id)
);
CREATE INDEX consent_records_subject_idx ON consent_records (tenant_id, subject_ref_hash, purpose);

-- DPDP requests. Deadlines stay NULL until counsel confirms the Rules timelines (data model Gap D3).
CREATE TABLE data_requests (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id               uuid NOT NULL REFERENCES tenants (id),
  workspace_id            uuid,
  kind                    text NOT NULL CHECK (kind IN ('access', 'correction', 'erasure', 'export')),
  state                   text NOT NULL DEFAULT 'received' CHECK (state IN ('received', 'verifying', 'in_progress', 'completed', 'rejected')),
  subject_relation        text NOT NULL CHECK (subject_relation IN ('account_holder', 'tenant_owner', 'third_party_represented')),
  subject_ref_hash        bytea,
  identifier_ciphertext   bytea,                   -- the hint as given, encrypted
  description_ciphertext  bytea,
  confirm_erasure         boolean NOT NULL DEFAULT false,
  consequences            jsonb,
  due_at                  timestamptz,
  result_job_id           text,
  requested_by            uuid,
  created_at              timestamptz NOT NULL DEFAULT now(),
  completed_at            timestamptz,
  CONSTRAINT data_requests_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT data_requests_erasure_ck CHECK (kind <> 'erasure' OR confirm_erasure = true OR state = 'rejected'),
  CONSTRAINT data_requests_job_fk FOREIGN KEY (tenant_id, result_job_id) REFERENCES jobs (tenant_id, id),
  CONSTRAINT data_requests_workspace_fk FOREIGN KEY (tenant_id, workspace_id) REFERENCES workspaces (tenant_id, id)
);
CREATE INDEX data_requests_state_idx ON data_requests (tenant_id, state, created_at DESC);

-- Audit. Append-only, hash-chained per tenant. No UPDATE or DELETE. Personal data is minimised in detail.
CREATE TABLE audit_events (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id             uuid NOT NULL REFERENCES tenants (id),
  workspace_id          uuid,
  event_type            text NOT NULL,
  actor_kind            text NOT NULL CHECK (actor_kind IN ('user', 'agent', 'system', 'external')),
  actor_ref             uuid,
  entity_type           text NOT NULL,
  entity_id             uuid,
  summary               text NOT NULL CHECK (length(summary) <= 500),
  detail                jsonb NOT NULL DEFAULT '{}'::jsonb,
  before_state          jsonb,
  after_state           jsonb,
  policy_decision_id    uuid,
  approval_request_id   uuid,
  correlation_id        text,
  occurred_at           timestamptz NOT NULL DEFAULT now(),
  seq                   bigint GENERATED ALWAYS AS IDENTITY,
  prev_hash             bytea,
  row_hash              bytea,
  CONSTRAINT audit_events_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT audit_events_workspace_fk FOREIGN KEY (tenant_id, workspace_id) REFERENCES workspaces (tenant_id, id),
  CONSTRAINT audit_events_decision_fk FOREIGN KEY (tenant_id, policy_decision_id) REFERENCES policy_decisions (tenant_id, id)
);
CREATE INDEX audit_events_entity_idx ON audit_events (tenant_id, entity_type, entity_id, occurred_at);
CREATE INDEX audit_events_time_idx ON audit_events (tenant_id, occurred_at DESC);

-- Hash chain. Advisory lock per tenant serialises writers, so the chain has no forks.
-- Gap: nightly verifier job (policy-engine section 9). Owner: backend.
CREATE OR REPLACE FUNCTION chain_append_only_row() RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  prev bytea;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.tenant_id::text, 0));
  SELECT row_hash INTO prev
    FROM audit_events
   WHERE tenant_id = NEW.tenant_id
   ORDER BY seq DESC
   LIMIT 1;
  NEW.prev_hash := prev;
  NEW.row_hash := sha256(convert_to(
      coalesce(encode(prev, 'hex'), 'genesis') || '|' || NEW.tenant_id::text || '|' || NEW.id::text || '|' ||
      NEW.event_type || '|' || NEW.entity_type || '|' || coalesce(NEW.entity_id::text, '') || '|' ||
      NEW.occurred_at::text || '|' || NEW.detail::text, 'UTF8'));
  RETURN NEW;
END $$;

CREATE TRIGGER audit_events_chain BEFORE INSERT ON audit_events
  FOR EACH ROW EXECUTE FUNCTION chain_append_only_row();

-- policy_decisions is chained the same way.
CREATE OR REPLACE FUNCTION chain_policy_decision_row() RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  prev bytea;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.tenant_id::text || ':pd', 0));
  SELECT row_hash INTO prev
    FROM policy_decisions
   WHERE tenant_id = NEW.tenant_id
   ORDER BY seq DESC
   LIMIT 1;
  NEW.prev_hash := prev;
  NEW.row_hash := sha256(convert_to(
      coalesce(encode(prev, 'hex'), 'genesis') || '|' || NEW.id::text || '|' || NEW.action || '|' ||
      NEW.result || '|' || encode(NEW.input_snapshot_hash, 'hex') || '|' || NEW.reasons::text, 'UTF8'));
  RETURN NEW;
END $$;

CREATE TRIGGER policy_decisions_chain BEFORE INSERT ON policy_decisions
  FOR EACH ROW EXECUTE FUNCTION chain_policy_decision_row();

-- =============================================================================
-- 11. Append-only and immutable enforcement
-- =============================================================================

CREATE TRIGGER audit_events_no_mutation BEFORE UPDATE OR DELETE ON audit_events
  FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER audit_events_no_truncate BEFORE TRUNCATE ON audit_events
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER policy_decisions_no_mutation BEFORE UPDATE OR DELETE ON policy_decisions
  FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER policy_decisions_no_truncate BEFORE TRUNCATE ON policy_decisions
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER approval_events_no_mutation BEFORE UPDATE OR DELETE ON approval_events
  FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER usage_ledger_no_mutation BEFORE UPDATE OR DELETE ON usage_ledger
  FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER brand_profile_versions_no_mutation BEFORE UPDATE OR DELETE ON brand_profile_versions
  FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER brand_rules_no_mutation BEFORE UPDATE OR DELETE ON brand_rules
  FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER content_versions_no_mutation BEFORE UPDATE OR DELETE ON content_versions
  FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER content_version_assets_no_mutation BEFORE UPDATE OR DELETE ON content_version_assets
  FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER autonomy_settings_no_mutation BEFORE UPDATE OR DELETE ON autonomy_settings
  FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER policy_rules_no_mutation BEFORE UPDATE OR DELETE ON policy_rules
  FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER capability_snapshots_no_mutation BEFORE UPDATE OR DELETE ON capability_snapshots
  FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER publish_requests_no_mutation BEFORE UPDATE OR DELETE ON publish_requests
  FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

-- =============================================================================
-- 12. updated_at maintenance (mutable tables)
-- =============================================================================
CREATE OR REPLACE FUNCTION touch_updated_at() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['workspaces', 'brands', 'knowledge_sources', 'campaigns', 'content_pillars',
                            'content_items', 'media_assets', 'connected_accounts', 'publish_jobs', 'assisted_tasks',
                            'social_connections', 'tenants', 'webhook_subscriptions']
  LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION touch_updated_at()',
                   t || '_touch_updated_at', t);
  END LOOP;
END $$;

-- =============================================================================
-- 13. Row-level security. Applies to every table with tenant_id (tenants by id).
--     Users, auth_otp_challenges and the lookup functions are the only exceptions.
-- =============================================================================
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'workspaces', 'auth_sessions', 'memberships', 'invitations', 'plan_entitlements',
    'usage_counters', 'usage_ledger', 'brands', 'brand_profile_versions', 'brand_rules',
    'knowledge_sources', 'knowledge_chunks', 'social_connections', 'token_vault_refs',
    'connected_accounts', 'capability_snapshots', 'webhook_subscriptions', 'webhook_events',
    'campaigns', 'content_pillars', 'content_items', 'content_versions', 'media_assets',
    'content_version_assets', 'approval_requests', 'approval_events', 'external_approval_links',
    'autonomy_settings', 'autonomy_unlocks', 'policy_rules', 'pauses', 'policy_decisions',
    'escalation_events', 'publish_requests', 'publish_jobs', 'publish_attempts', 'platform_posts',
    'reconciliation_events', 'post_metrics', 'assisted_tasks', 'jobs', 'idempotency_keys',
    'outbox_events', 'consent_records', 'data_requests', 'audit_events'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY tenant_isolation ON %I USING (tenant_id = app_tenant_id()) WITH CHECK (tenant_id = app_tenant_id())', t);
  END LOOP;
END $$;

-- tenants: the row is visible to its own tenant only.
ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenants FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_self ON tenants USING (id = app_tenant_id()) WITH CHECK (id = app_tenant_id());

-- Self-check. The migration fails if any tenant-scoped table is missing FORCE RLS or its policy.
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT c.relname
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = 'tenant_id' AND NOT a.attisdropped
    WHERE n.nspname = 'public' AND c.relkind = 'r'
  LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_class WHERE relname = r.relname AND relrowsecurity AND relforcerowsecurity) THEN
      RAISE EXCEPTION 'RLS not forced on table %', r.relname;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = r.relname) THEN
      RAISE EXCEPTION 'no RLS policy on table %', r.relname;
    END IF;
  END LOOP;
END $$;

-- =============================================================================
-- 14. Grants. The app and worker roles never own tables and never bypass RLS.
-- =============================================================================
GRANT USAGE ON SCHEMA public TO brandpilot_app, brandpilot_worker;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO brandpilot_app, brandpilot_worker;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO brandpilot_app, brandpilot_worker;

-- Global tables: the app role reads and writes them; the worker has no access; nobody deletes.
REVOKE ALL ON users, auth_otp_challenges FROM brandpilot_worker;
REVOKE DELETE ON users, auth_otp_challenges FROM brandpilot_app;

-- Append-only: no UPDATE, DELETE or TRUNCATE for app and worker.
REVOKE UPDATE, DELETE, TRUNCATE ON audit_events, policy_decisions, approval_events, usage_ledger,
  brand_profile_versions, brand_rules, content_versions, content_version_assets, autonomy_settings,
  policy_rules, capability_snapshots, publish_requests
  FROM brandpilot_app, brandpilot_worker;

-- Outbox relay: the worker may set published_at and nothing else. The app role may only insert.
REVOKE UPDATE, DELETE ON outbox_events FROM brandpilot_app, brandpilot_worker;
GRANT UPDATE (published_at) ON outbox_events TO brandpilot_worker;

-- Lookup role: no login, BYPASSRLS. Reads only what its definer functions need.
GRANT SELECT ON users, auth_sessions, memberships, workspaces, connected_accounts,
  external_approval_links, invitations, publish_jobs TO brandpilot_lookup;
GRANT UPDATE ON publish_jobs TO brandpilot_lookup;

-- Functions: owned by the lookup role (so they run with its BYPASSRLS), executable by app and worker only.
ALTER FUNCTION resolve_user_by_email_hash(bytea) OWNER TO brandpilot_lookup;
ALTER FUNCTION resolve_session(bytea) OWNER TO brandpilot_lookup;
ALTER FUNCTION memberships_for_user(uuid) OWNER TO brandpilot_lookup;
ALTER FUNCTION resolve_connected_account(text, text) OWNER TO brandpilot_lookup;
ALTER FUNCTION resolve_invitation(bytea) OWNER TO brandpilot_lookup;
ALTER FUNCTION resolve_external_link(bytea) OWNER TO brandpilot_lookup;
ALTER FUNCTION lease_due_publish_jobs(integer, text, integer) OWNER TO brandpilot_lookup;

REVOKE ALL ON FUNCTION resolve_user_by_email_hash(bytea), resolve_session(bytea),
  memberships_for_user(uuid), resolve_connected_account(text, text), resolve_invitation(bytea),
  resolve_external_link(bytea), lease_due_publish_jobs(integer, text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION resolve_user_by_email_hash(bytea), resolve_session(bytea),
  memberships_for_user(uuid), resolve_connected_account(text, text), resolve_invitation(bytea),
  resolve_external_link(bytea), lease_due_publish_jobs(integer, text, integer) TO brandpilot_app, brandpilot_worker;

-- =============================================================================
-- 15. Deferred checks: the audit trail must not be bypassed by a table owner session.
-- =============================================================================
COMMENT ON TABLE audit_events IS 'Append-only, hash-chained per tenant. UPDATE, DELETE and TRUNCATE are blocked by trigger and revoked.';
COMMENT ON TABLE policy_decisions IS 'Append-only decision record. Every side effect has a decision before it happens.';
COMMENT ON TABLE publish_jobs IS 'One row per account target. Unique (tenant, account, idempotency_key) prevents duplicate posts. state machine: connector-interface.md section 5.';
COMMENT ON TABLE token_vault_refs IS 'Vault path only. No secret value is stored in this database.';
COMMENT ON TABLE users IS 'GLOBAL (no tenant_id, no RLS, by design). Holds no tenant data. App role reads and writes; worker has no access.';
COMMENT ON TABLE knowledge_chunks IS 'pgvector. Embedding dimension 1536 is a Gap until the embedding model is chosen.';
COMMENT ON FUNCTION app_tenant_id() IS 'Tenant context for RLS. Set per transaction with SET LOCAL app.tenant_id.';

-- =============================================================================
-- OUT OF GOVERNED v1 (not created here; listed so nobody adds them by accident)
--   Owner seat in parentheses. Re-open via a new ADR and migration.
--   inbox_threads, messages, comments, reply_drafts (Inbox, X-05: deferred to v2; needs Meta comment and DM permissions)
--   escalation for replies (Inbox)
--   agency_client_relationships (Agency, ADR-009 before v1.1; agencies use one tenant per client in v1)
--   trend_signals, trend_sources, calendar_feed_sources (Trends; v1 curated calendar is static config, not a table)
--   reports, report_runs (Reports; v1 shows post-level metrics only, see analytics/posts)
--   metric_snapshots (AN-01 aggregates; v1 computes from post_metrics)
--   notifications, notification_preferences (ST-06, Cut?; no table in v1 beyond email via job)
--   creative_briefs, brief_versions (Creative Studio, STU-02 uses campaigns in v1)
--   asset_variants, templates (STU-04/05; v1 stores one asset per content_version_asset)
--   video_jobs, image_generation_jobs (Video and image generation; v1 generation uses the gateway and usage_ledger only)
--   subscriptions, invoices, payment_methods, plan_catalog (Billing; v1 uses manual GST invoices, Gap G-FE-04 and CA review)
--   leads, lead_sources (LT-01, Later)
--   whatsapp_templates, whatsapp_conversations (WhatsApp, separate product)
--   linkedin_*, youtube_*, gbp_*, threads_*, pinterest_*, x_* connection-specific tables (v1.1 and later)
--   platform_permissions (folded into social_connections.granted_scopes for v1; split when v1.1 adds platforms)
--   webhook_dedupe (data model D4: separate table; v1 keeps the unique on webhook_events while it is unpartitioned)
--   monthly partitions for post_metrics, webhook_events, audit_events, usage_ledger (deferred; see header)
--   brand_knowledge chunks for social profiles (not in v1; no social crawling)
-- =============================================================================
