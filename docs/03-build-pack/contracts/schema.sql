-- =============================================================================
-- BrandPilot AI, Governed v1 schema (PostgreSQL 16 + pgvector)
-- Status: Proposed. Includes BP-SCHEMA-B15 (db/migrations/0002_schema_b15.*.sql; spec
--         docs/03-build-pack/SCHEMA-B15-SPEC.md). Source: docs/01-discovery/integrations/data-model.md,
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
-- Run as the migration owner (brandpilot_migrator), never as brandpilot_app. The migrator must own the database
-- (section 16 revokes TEMPORARY from PUBLIC) and be a member of brandpilot_lookup and brandpilot_guard.
-- This file is the state after db/migrations/0001_baseline.sql plus every later migration; the drift check
-- (spec AC-58) proves both routes build the same database.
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
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'brandpilot_guard') THEN
    -- Owns the tenant-context SECURITY DEFINER writers. NOBYPASSRLS: they run under the caller's app.tenant_id.
    CREATE ROLE brandpilot_guard NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'brandpilot_operator') THEN
    -- Platform on-call. Granted to named staff logins by DevOps. Only the three operator functions.
    CREATE ROLE brandpilot_operator NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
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

-- Caller class for the guard triggers (BP-SCHEMA-B15, spec section 2.2). Inside a SECURITY DEFINER function
-- current_user is the function's owner, so guard-owned functions are recognised as 'guard' and nothing else can
-- claim to be one. A login role must belong to exactly one of app, worker and operator; a role in two of them
-- (or a superuser, which is a member of every role) is 'ambiguous', and every guarded write by it is refused.
CREATE OR REPLACE FUNCTION bp_caller_class() RETURNS text
LANGUAGE sql STABLE
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT CASE
    WHEN current_user = 'brandpilot_guard' THEN 'guard'
    WHEN current_user = 'brandpilot_lookup' THEN 'lookup'
    ELSE (SELECT CASE count(*) WHEN 0 THEN 'other' WHEN 1 THEN max(v.cls) ELSE 'ambiguous' END
            FROM (VALUES ('brandpilot_app', 'app'), ('brandpilot_worker', 'worker'),
                         ('brandpilot_operator', 'operator')) AS v (rol, cls)
           WHERE pg_has_role(current_user, v.rol, 'MEMBER'))
  END
$$;

-- Propagation delay after an attempt's call deadline (Proposed 60 s, Gaps G-A3 and G7). The judge time of an
-- attempt is J = call_deadline_at + bp_publish_propagation_delay(). Changing it is a migration.
CREATE OR REPLACE FUNCTION bp_publish_propagation_delay() RETURNS interval
LANGUAGE sql IMMUTABLE
SET search_path = pg_catalog, public, pg_temp
AS $$ SELECT interval '60 seconds' $$;

-- The capability keys the API contract lists (openapi.yaml CapabilitySnapshot.capabilities), plus publish.video
-- (G-B15-3; contract proposal P-010 item 5). A snapshot may store no other key. comments.* and dm.read are out of v1
-- (connector-interface.md section 6.1) but stay storable, because the contract lists them.
CREATE OR REPLACE FUNCTION bp_capability_keys_known(p_capabilities jsonb) RETURNS boolean
LANGUAGE sql IMMUTABLE
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT CASE
    WHEN p_capabilities IS NULL THEN true
    WHEN jsonb_typeof(p_capabilities) <> 'object' THEN false
    ELSE NOT EXISTS (
      SELECT 1
        FROM jsonb_object_keys(p_capabilities) AS k (key)
       WHERE k.key NOT IN ('publish.image', 'publish.carousel', 'publish.reel', 'publish.story', 'publish.video',
                           'publish.text', 'comments.read', 'comments.reply', 'dm.read', 'insights.read'))
  END
$$;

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
  CONSTRAINT capability_snapshots_account_fk FOREIGN KEY (tenant_id, connected_account_id) REFERENCES connected_accounts (tenant_id, id),
  CONSTRAINT capability_snapshots_keys_ck CHECK (bp_capability_keys_known(capabilities))   -- v1 keys only (G-B15-3)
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
  reason_code     text NOT NULL CONSTRAINT escalation_events_reason_code_ck
                    CHECK (reason_code IN ('dead_letter', 'capability_blocked', 'budget_exhausted', 'quality_escalate',
                                           'override_rate_alarm', 'unknown_outcome', 'tenant_mismatch')),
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
  state                 text NOT NULL DEFAULT 'queued' CONSTRAINT publish_jobs_state_ck CHECK (state IN (
                          'queued', 'paused', 'held', 'rate_limited', 'needs_reauth', 'sending', 'reconciling',
                          'published', 'failed_retryable', 'failed_terminal', 'unknown_needs_review',
                          'assisted_pending', 'cancelled', 'quarantined')),   -- quarantined: G-B15-4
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
-- Reconciler scheduler: sending jobs whose lease expired, and reconciling jobs.
CREATE INDEX publish_jobs_reconcile_due_idx ON publish_jobs (lease_until) WHERE state IN ('sending', 'reconciling');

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
  call_deadline_at    timestamptz NOT NULL,        -- started_at + maxCallSeconds in force (G-B15-11); immutable
  CONSTRAINT publish_attempts_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT publish_attempts_call_deadline_ck
    CHECK (call_deadline_at > started_at AND call_deadline_at <= started_at + interval '900 seconds'),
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

-- D-5 (spec section 2.14.6, N3): bound means confined; refused in a transaction with an execution context.
CREATE OR REPLACE FUNCTION resolve_user_by_email_hash(p_email_hash bytea)
RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM worker_execution_contexts c
              WHERE c.xact_id = pg_current_xact_id_if_assigned() AND c.backend_pid = pg_backend_pid()) THEN
    RAISE EXCEPTION 'worker_context_violation: resolve_user_by_email_hash is not available in a bound transaction' USING ERRCODE = 'BP007';
  END IF;
  RETURN (SELECT u.id FROM users u WHERE u.email_hash = p_email_hash AND u.status = 'active');
END $$;

CREATE OR REPLACE FUNCTION resolve_session(p_token_hash bytea)
RETURNS TABLE (session_id uuid, tenant_id uuid, user_id uuid, csrf_hash bytea, expires_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM worker_execution_contexts c
              WHERE c.xact_id = pg_current_xact_id_if_assigned() AND c.backend_pid = pg_backend_pid()) THEN
    RAISE EXCEPTION 'worker_context_violation: resolve_session is not available in a bound transaction' USING ERRCODE = 'BP007';
  END IF;
  RETURN QUERY
  SELECT s.id, s.tenant_id, s.user_id, s.csrf_hash, s.expires_at
  FROM auth_sessions s
  WHERE s.token_hash = p_token_hash AND s.revoked_at IS NULL AND s.expires_at > now();
END $$;

-- Memberships across all tenants for the signed-in user (drives /me and the workspace picker).
CREATE OR REPLACE FUNCTION memberships_for_user(p_user_id uuid)
RETURNS TABLE (tenant_id uuid, membership_id uuid, workspace_id uuid, workspace_slug text, role text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM worker_execution_contexts c
              WHERE c.xact_id = pg_current_xact_id_if_assigned() AND c.backend_pid = pg_backend_pid()) THEN
    RAISE EXCEPTION 'worker_context_violation: memberships_for_user is not available in a bound transaction' USING ERRCODE = 'BP007';
  END IF;
  RETURN QUERY
  SELECT m.tenant_id, m.id, m.workspace_id, w.slug, m.role
  FROM memberships m
  LEFT JOIN workspaces w ON w.tenant_id = m.tenant_id AND w.id = m.workspace_id
  WHERE m.user_id = p_user_id AND m.revoked_at IS NULL;
END $$;

-- Webhook routing. The payload gives only the platform account id, so the tenant must be found here.
-- D-5 (spec section 2.14.4, F3): webhook routing runs before any claim, so a bound transaction is refused.
CREATE OR REPLACE FUNCTION resolve_connected_account(p_platform text, p_external_account_id text)
RETURNS TABLE (tenant_id uuid, connected_account_id uuid, connection_id uuid, workspace_id uuid)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM worker_execution_contexts c
              WHERE c.xact_id = pg_current_xact_id_if_assigned() AND c.backend_pid = pg_backend_pid()) THEN
    RAISE EXCEPTION 'worker_context_violation: resolve_connected_account runs before a claim' USING ERRCODE = 'BP007';
  END IF;
  RETURN QUERY
  SELECT ca.tenant_id, ca.id, ca.connection_id, ca.workspace_id
  FROM connected_accounts ca
  WHERE ca.platform = p_platform AND ca.external_account_id = p_external_account_id
    AND ca.status <> 'revoked';
END $$;

-- Invitation acceptance. The invitee is not yet a member, so the tenant is unknown before this lookup.
CREATE OR REPLACE FUNCTION resolve_invitation(p_token_hash bytea)
RETURNS TABLE (invitation_id uuid, tenant_id uuid, workspace_id uuid, role text, email_hash bytea,
               expires_at timestamptz, accepted_at timestamptz, revoked_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM worker_execution_contexts c
              WHERE c.xact_id = pg_current_xact_id_if_assigned() AND c.backend_pid = pg_backend_pid()) THEN
    RAISE EXCEPTION 'worker_context_violation: resolve_invitation is not available in a bound transaction' USING ERRCODE = 'BP007';
  END IF;
  RETURN QUERY
  SELECT i.id, i.tenant_id, i.workspace_id, i.role, i.email_hash, i.expires_at, i.accepted_at, i.revoked_at
  FROM invitations i
  WHERE i.token_hash = p_token_hash;
END $$;

-- External approver link. The token arrives in the URL path; only its hash is looked up.
CREATE OR REPLACE FUNCTION resolve_external_link(p_token_hash bytea)
RETURNS TABLE (link_id uuid, tenant_id uuid, approval_request_id uuid, expires_at timestamptz,
               used_at timestamptz, revoked_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM worker_execution_contexts c
              WHERE c.xact_id = pg_current_xact_id_if_assigned() AND c.backend_pid = pg_backend_pid()) THEN
    RAISE EXCEPTION 'worker_context_violation: resolve_external_link is not available in a bound transaction' USING ERRCODE = 'BP007';
  END IF;
  RETURN QUERY
  SELECT l.id, l.tenant_id, l.approval_request_id, l.expires_at, l.used_at, l.revoked_at
  FROM external_approval_links l
  WHERE l.token_hash = p_token_hash;
END $$;

-- Worker dispatch: the scheduler's safety-net sweep. Leases due publish jobs across tenants with SKIP LOCKED,
-- with the same claimable predicate and effect as claim_publish_job (BP-SCHEMA-B15, spec section 2.4.4).
-- The sweep binds nothing; the worker then binds each job it acts on with bind_publish_job (spec section 2.12;
-- app.tenant_id is ignored for workers). A job held for a tenant mismatch is
-- skipped, never raised on, so one bad row cannot stop the sweep for every tenant (security review F-1); the
-- sweep warns BP_SECURITY_ALERT for it instead.
CREATE OR REPLACE FUNCTION lease_due_publish_jobs(p_limit integer, p_owner text, p_lease_seconds integer)
RETURNS TABLE (job_id uuid, tenant_id uuid, workspace_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  v_held record;
BEGIN
  IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'invalid argument: p_limit must be between 1 and 100' USING ERRCODE = '22023';
  END IF;
  IF p_owner IS NULL OR p_owner !~ '^[A-Za-z0-9_-]{22,128}$' THEN
    RAISE EXCEPTION 'invalid argument: p_owner must be a nonce of 22 to 128 characters [A-Za-z0-9_-]' USING ERRCODE = '22023';
  END IF;
  IF p_lease_seconds IS NULL OR p_lease_seconds NOT BETWEEN 30 AND 600 THEN
    RAISE EXCEPTION 'invalid argument: p_lease_seconds must be between 30 and 600' USING ERRCODE = '22023';
  END IF;
  -- D-5: sweeps run in their own transaction and bind nothing; they also clear finished contexts.
  PERFORM bp_claim_begin(false, 1000);
  FOR v_held IN
    SELECT pj.id, pj.tenant_id
    FROM publish_jobs pj
    WHERE (pj.state IN ('queued', 'rate_limited')
           OR (pj.state = 'failed_retryable' AND pj.attempt_count < pj.max_attempts))
      AND (pj.next_attempt_at IS NULL OR pj.next_attempt_at <= now())
      AND (pj.scheduled_for IS NULL OR pj.scheduled_for <= now())
      AND pj.last_error ->> 'code' = 'tenant_mismatch'
    ORDER BY pj.id
    LIMIT 10
  LOOP
    RAISE WARNING 'BP_SECURITY_ALERT tenant_mismatch_due_skipped job=% tenant=%', v_held.id, v_held.tenant_id;
  END LOOP;
  RETURN QUERY
  WITH due AS (
    SELECT pj.id
    FROM publish_jobs pj
    WHERE (pj.state IN ('queued', 'rate_limited')
           OR (pj.state = 'failed_retryable' AND pj.attempt_count < pj.max_attempts))
      AND (pj.next_attempt_at IS NULL OR pj.next_attempt_at <= now())
      AND (pj.scheduled_for IS NULL OR pj.scheduled_for <= now())
      AND (pj.lease_until IS NULL OR pj.lease_until < now())
      AND coalesce(pj.last_error ->> 'code', '') <> 'tenant_mismatch'
    ORDER BY pj.scheduled_for NULLS FIRST, pj.created_at
    LIMIT p_limit
    FOR UPDATE SKIP LOCKED
  )
  UPDATE publish_jobs pj
     SET lease_owner = bp_lease_digest(p_owner),
         lease_until = now() + make_interval(secs => p_lease_seconds),
         state = 'queued',
         version = CASE WHEN pj.state = 'queued' THEN pj.version ELSE pj.version + 1 END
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
  lease_owner         text,                        -- claim nonce (G-B15-9); set only by claim_job
  lease_until         timestamptz,
  next_attempt_at     timestamptz,
  scheduled_for       timestamptz,
  CONSTRAINT jobs_tenant_id_id_key UNIQUE (tenant_id, id),
  CONSTRAINT jobs_workspace_fk FOREIGN KEY (tenant_id, workspace_id) REFERENCES workspaces (tenant_id, id),
  CONSTRAINT jobs_lease_ck CHECK ((lease_owner IS NULL) = (lease_until IS NULL))
);
CREATE INDEX jobs_due_idx ON jobs (scheduled_for, next_attempt_at) WHERE state = 'queued';
CREATE INDEX jobs_running_lease_idx ON jobs (lease_until) WHERE state = 'running';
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
-- ALTER ... OWNER TO needs the new owner to hold CREATE on the schema (PostgreSQL 15+, finding F-2); it is
-- revoked again at the end of section 16.6.
GRANT CREATE ON SCHEMA public TO brandpilot_lookup;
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
-- Schema bp_audit (the permanent rollback audit) is installed by db/migrations/0001a_rollback_audit.up.sql, run by
-- a superuser; that file is its contract (spec sections 2.13 and 2.14.1). It is not created here.
-- =============================================================================

-- =============================================================================
-- 16. BP-SCHEMA-B15: claims, guards, append-only retry records, state machine (spec SCHEMA-B15-SPEC.md)
--     Identical to db/migrations/0002_schema_b15.up.sql step 8b.
-- =============================================================================

-- ----------------------------------------------------------------------------
-- 16.0 Worker execution context (decision D-5 owner condition; spec section 2.12).
--      One context per transaction, created by a claim or a bind in the same statement as the lease check, and
--      written only by the lookup-owned functions below. In a worker session app_tenant_id() is the bound tenant,
--      never app.tenant_id.
-- ----------------------------------------------------------------------------

CREATE UNLOGGED TABLE worker_execution_contexts (
  xact_id        xid8 PRIMARY KEY,                 -- pg_current_xact_id() of the bound transaction
  backend_pid    integer NOT NULL,
  kind           text NOT NULL CHECK (kind IN ('publish_job', 'job')),
  publish_job_id uuid,
  job_id         text,
  tenant_id      uuid NOT NULL,                    -- read from the job by the definer function, never the caller's
  workspace_id   uuid,
  owner_digest   text NOT NULL,                    -- bp_lease_digest(nonce); the nonce itself is never stored
  bound_at       timestamptz NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT worker_execution_contexts_job_ck CHECK (
    (kind = 'publish_job' AND publish_job_id IS NOT NULL AND job_id IS NULL)
    OR (kind = 'job' AND job_id IS NOT NULL AND publish_job_id IS NULL))
);
ALTER TABLE worker_execution_contexts ENABLE ROW LEVEL SECURITY;
ALTER TABLE worker_execution_contexts FORCE ROW LEVEL SECURITY;
-- Deny-all: only the owner (brandpilot_lookup, BYPASSRLS) reads or writes it, through the functions below.
CREATE POLICY worker_execution_contexts_deny ON worker_execution_contexts USING (false) WITH CHECK (false);
REVOKE ALL ON worker_execution_contexts FROM PUBLIC;

-- Lease owners are stored as the SHA-256 of the claim's nonce (spec section 2.14.3, F2): reading lease_owner never
-- reveals a nonce, so binding needs proof of it.
CREATE OR REPLACE FUNCTION bp_lease_digest(p_nonce text) RETURNS text
LANGUAGE sql IMMUTABLE
SET search_path = pg_catalog, public, pg_temp
AS $$ SELECT encode(sha256(convert_to(p_nonce, 'UTF8')), 'hex') $$;

-- True in a session whose login is a worker (also inside every definer function it calls). Superusers are not.
CREATE OR REPLACE FUNCTION bp_is_worker_session() RETURNS boolean
LANGUAGE sql STABLE
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT pg_has_role(session_user, 'brandpilot_worker', 'MEMBER')
         AND NOT coalesce((SELECT r.rolsuper FROM pg_roles r WHERE r.rolname = session_user), false)
$$;

-- The current transaction's own context; nothing else is ever visible through these.
CREATE OR REPLACE FUNCTION bp_bound_tenant() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT c.tenant_id FROM worker_execution_contexts c
   WHERE c.xact_id = pg_current_xact_id_if_assigned() AND c.backend_pid = pg_backend_pid()
$$;

CREATE OR REPLACE FUNCTION bp_worker_context()
RETURNS TABLE (kind text, publish_job_id uuid, job_id text, tenant_id uuid, workspace_id uuid, owner_digest text)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
  SELECT c.kind, c.publish_job_id, c.job_id, c.tenant_id, c.workspace_id, c.owner_digest
    FROM worker_execution_contexts c
   WHERE c.xact_id = pg_current_xact_id_if_assigned() AND c.backend_pid = pg_backend_pid()
$$;

-- Tenant context for RLS (spec section 2.12.3). Kept LANGUAGE sql and unpinned so that it is inlined into the
-- policies (follow-up B15-F6c).
CREATE OR REPLACE FUNCTION app_tenant_id() RETURNS uuid
LANGUAGE sql STABLE
AS $$ SELECT CASE WHEN bp_is_worker_session() THEN bp_bound_tenant()
                  ELSE NULLIF(current_setting('app.tenant_id', true), '')::uuid END $$;
COMMENT ON FUNCTION app_tenant_id() IS 'Tenant context for RLS. Worker sessions: the execution context bound by a claim or bind (spec section 2.12). Other sessions: SET LOCAL app.tenant_id.';

-- Checks every guarded write and guard call from a worker session (spec section 2.12.5), in order: app.tenant_id
-- mismatch, no context, not the bound job. Returns the bound lease digest, or null outside a worker session.
CREATE OR REPLACE FUNCTION bp_assert_worker_context(p_publish_job_id uuid, p_job_id text) RETURNS text
LANGUAGE plpgsql STABLE
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  c       record;
  v_found boolean;
  v_guc   text := nullif(current_setting('app.tenant_id', true), '');
BEGIN
  IF NOT bp_is_worker_session() THEN
    RETURN NULL;
  END IF;
  SELECT * INTO c FROM bp_worker_context();
  v_found := FOUND;
  IF v_guc IS NOT NULL
     AND (NOT v_found OR v_guc !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          OR v_guc::uuid IS DISTINCT FROM c.tenant_id) THEN
    RAISE WARNING 'BP_SECURITY_ALERT worker_context_violation: app.tenant_id % differs from the bound tenant % (session user %)',
      v_guc, CASE WHEN v_found THEN c.tenant_id::text ELSE 'none' END, session_user;
    RAISE EXCEPTION 'worker_context_violation: app.tenant_id differs from the bound tenant' USING ERRCODE = 'BP007';
  END IF;
  IF NOT v_found THEN
    RAISE EXCEPTION 'worker_context_violation: no execution context; claim or bind the job first' USING ERRCODE = 'BP007';
  END IF;
  IF (p_publish_job_id IS NOT NULL AND (c.kind <> 'publish_job' OR c.publish_job_id IS DISTINCT FROM p_publish_job_id))
     OR (p_job_id IS NOT NULL AND (c.kind <> 'job' OR c.job_id IS DISTINCT FROM p_job_id)) THEN
    RAISE EXCEPTION 'worker_context_violation: not the bound job' USING ERRCODE = 'BP007';
  END IF;
  RETURN c.owner_digest;
END $$;

-- Shared start of every claim, bind and sweep (owner brandpilot_lookup; not executable by anyone else).
CREATE OR REPLACE FUNCTION bp_claim_begin(p_require_worker boolean, p_cleanup integer) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  IF p_require_worker AND NOT bp_is_worker_session() THEN
    RAISE EXCEPTION 'worker_context_violation: claims and binds run in a worker session' USING ERRCODE = 'BP007';
  END IF;
  IF EXISTS (SELECT 1 FROM worker_execution_contexts c
              WHERE c.xact_id = pg_current_xact_id_if_assigned() AND c.backend_pid = pg_backend_pid()) THEN
    RAISE EXCEPTION 'worker_context_violation: transaction already bound' USING ERRCODE = 'BP007';
  END IF;
  IF p_cleanup > 0 THEN
    -- Contexts of finished transactions never match again; remove some of them.
    DELETE FROM worker_execution_contexts w
     WHERE w.xact_id IN (SELECT x.xact_id FROM worker_execution_contexts x
                          WHERE x.xact_id < pg_snapshot_xmin(pg_current_snapshot())
                          LIMIT p_cleanup FOR UPDATE SKIP LOCKED);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION bind_publish_job(p_job_id uuid, p_owner text)
RETURNS TABLE (job_id uuid, tenant_id uuid, workspace_id uuid, state text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  c worker_execution_contexts%ROWTYPE;
BEGIN
  IF p_job_id IS NULL THEN
    RAISE EXCEPTION 'invalid argument: p_job_id is null' USING ERRCODE = '22023';
  END IF;
  IF p_owner IS NULL OR p_owner !~ '^[A-Za-z0-9_-]{22,128}$' THEN
    RAISE EXCEPTION 'invalid argument: p_owner must be a nonce of 22 to 128 characters [A-Za-z0-9_-]' USING ERRCODE = '22023';
  END IF;
  IF NOT bp_is_worker_session() THEN
    RAISE EXCEPTION 'worker_context_violation: claims and binds run in a worker session' USING ERRCODE = 'BP007';
  END IF;
  SELECT * INTO c FROM worker_execution_contexts w
   WHERE w.xact_id = pg_current_xact_id_if_assigned() AND w.backend_pid = pg_backend_pid();
  IF FOUND THEN
    IF c.kind = 'publish_job' AND c.publish_job_id = p_job_id AND c.owner_digest = bp_lease_digest(p_owner) THEN
      RETURN QUERY SELECT pj.id, pj.tenant_id, pj.workspace_id, pj.state FROM publish_jobs pj WHERE pj.id = p_job_id;
      RETURN;
    END IF;
    RAISE EXCEPTION 'worker_context_violation: transaction already bound' USING ERRCODE = 'BP007';
  END IF;
  PERFORM bp_claim_begin(true, 100);
  RETURN QUERY
  WITH j AS (
    SELECT pj.id, pj.tenant_id, pj.workspace_id, pj.state
      FROM publish_jobs pj
     WHERE pj.id = p_job_id AND pj.lease_owner = bp_lease_digest(p_owner) AND pj.lease_until > clock_timestamp()
       FOR NO KEY UPDATE
  ), ctx AS (
    INSERT INTO worker_execution_contexts (xact_id, backend_pid, kind, publish_job_id, tenant_id, workspace_id, owner_digest)
    SELECT pg_current_xact_id(), pg_backend_pid(), 'publish_job', j.id, j.tenant_id, j.workspace_id, bp_lease_digest(p_owner) FROM j
    RETURNING 1
  )
  SELECT j.id, j.tenant_id, j.workspace_id, j.state FROM j;
END $$;

CREATE OR REPLACE FUNCTION bind_job(p_job_id text, p_owner text)
RETURNS TABLE (job_id text, tenant_id uuid, workspace_id uuid, kind text, version integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  c worker_execution_contexts%ROWTYPE;
BEGIN
  IF p_job_id IS NULL OR p_job_id !~ '^job_[0-9A-Za-z]{10,40}$' THEN
    RAISE EXCEPTION 'invalid argument: p_job_id must be a job_ id' USING ERRCODE = '22023';
  END IF;
  IF p_owner IS NULL OR p_owner !~ '^[A-Za-z0-9_-]{22,128}$' THEN
    RAISE EXCEPTION 'invalid argument: p_owner must be a nonce of 22 to 128 characters [A-Za-z0-9_-]' USING ERRCODE = '22023';
  END IF;
  IF NOT bp_is_worker_session() THEN
    RAISE EXCEPTION 'worker_context_violation: claims and binds run in a worker session' USING ERRCODE = 'BP007';
  END IF;
  SELECT * INTO c FROM worker_execution_contexts w
   WHERE w.xact_id = pg_current_xact_id_if_assigned() AND w.backend_pid = pg_backend_pid();
  IF FOUND THEN
    IF c.kind = 'job' AND c.job_id = p_job_id AND c.owner_digest = bp_lease_digest(p_owner) THEN
      RETURN QUERY SELECT j.id, j.tenant_id, j.workspace_id, j.kind, j.version FROM jobs j WHERE j.id = p_job_id;
      RETURN;
    END IF;
    RAISE EXCEPTION 'worker_context_violation: transaction already bound' USING ERRCODE = 'BP007';
  END IF;
  PERFORM bp_claim_begin(true, 100);
  RETURN QUERY
  WITH j AS (
    SELECT x.id, x.tenant_id, x.workspace_id, x.kind, x.version
      FROM jobs x
     WHERE x.id = p_job_id AND x.state = 'running' AND x.lease_owner = bp_lease_digest(p_owner)
       AND x.lease_until > clock_timestamp()
       FOR NO KEY UPDATE
  ), ctx AS (
    INSERT INTO worker_execution_contexts (xact_id, backend_pid, kind, job_id, tenant_id, workspace_id, owner_digest)
    SELECT pg_current_xact_id(), pg_backend_pid(), 'job', j.id, j.tenant_id, j.workspace_id, bp_lease_digest(p_owner) FROM j
    RETURNING 1
  )
  SELECT j.id, j.tenant_id, j.workspace_id, j.kind, j.version FROM j;
END $$;

-- ----------------------------------------------------------------------------
-- 16.1 Claim and scheduler functions (owner brandpilot_lookup; spec section 2.4).
--      The state sets are fixed here and are never a parameter. Zero rows look the same for every reason.
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION claim_publish_job(p_job_id uuid, p_owner text, p_lease_seconds integer)
RETURNS TABLE (job_id uuid, tenant_id uuid, workspace_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp
AS $$
#variable_conflict use_column
BEGIN
  IF p_job_id IS NULL THEN
    RAISE EXCEPTION 'invalid argument: p_job_id is null' USING ERRCODE = '22023';
  END IF;
  IF p_owner IS NULL OR p_owner !~ '^[A-Za-z0-9_-]{22,128}$' THEN
    RAISE EXCEPTION 'invalid argument: p_owner must be a nonce of 22 to 128 characters [A-Za-z0-9_-]' USING ERRCODE = '22023';
  END IF;
  IF p_lease_seconds IS NULL OR p_lease_seconds NOT BETWEEN 30 AND 600 THEN
    RAISE EXCEPTION 'invalid argument: p_lease_seconds must be between 30 and 600' USING ERRCODE = '22023';
  END IF;
  PERFORM bp_claim_begin(true, 100);
  RETURN QUERY
  WITH due AS (
    SELECT pj.id
    FROM publish_jobs pj
    WHERE pj.id = p_job_id
      AND (pj.state IN ('queued', 'rate_limited')
           OR (pj.state = 'failed_retryable' AND pj.attempt_count < pj.max_attempts))
      AND (pj.next_attempt_at IS NULL OR pj.next_attempt_at <= now())
      AND (pj.scheduled_for IS NULL OR pj.scheduled_for <= now())
      AND (pj.lease_until IS NULL OR pj.lease_until < now())
      AND coalesce(pj.last_error ->> 'code', '') <> 'tenant_mismatch'
    FOR UPDATE SKIP LOCKED
  ), claimed AS (
  UPDATE publish_jobs pj
     SET lease_owner = bp_lease_digest(p_owner),
         lease_until = now() + make_interval(secs => p_lease_seconds),
         state = 'queued',
         version = CASE WHEN pj.state = 'queued' THEN pj.version ELSE pj.version + 1 END
   FROM due
   WHERE pj.id = due.id
  RETURNING pj.id, pj.tenant_id, pj.workspace_id
  ), ctx AS (
    -- D-5: the execution context is created in the same statement as the lease (spec section 2.12.4).
    INSERT INTO worker_execution_contexts (xact_id, backend_pid, kind, publish_job_id, tenant_id, workspace_id, owner_digest)
    SELECT pg_current_xact_id(), pg_backend_pid(), 'publish_job', c.id, c.tenant_id, c.workspace_id, bp_lease_digest(p_owner) FROM claimed c
    RETURNING 1
  )
  SELECT c.id, c.tenant_id, c.workspace_id FROM claimed c;
END $$;

CREATE OR REPLACE FUNCTION claim_reconcile_job(p_job_id uuid, p_owner text, p_lease_seconds integer)
RETURNS TABLE (job_id uuid, tenant_id uuid, workspace_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp
AS $$
#variable_conflict use_column
BEGIN
  IF p_job_id IS NULL THEN
    RAISE EXCEPTION 'invalid argument: p_job_id is null' USING ERRCODE = '22023';
  END IF;
  IF p_owner IS NULL OR p_owner !~ '^[A-Za-z0-9_-]{22,128}$' THEN
    RAISE EXCEPTION 'invalid argument: p_owner must be a nonce of 22 to 128 characters [A-Za-z0-9_-]' USING ERRCODE = '22023';
  END IF;
  IF p_lease_seconds IS NULL OR p_lease_seconds NOT BETWEEN 30 AND 600 THEN
    RAISE EXCEPTION 'invalid argument: p_lease_seconds must be between 30 and 600' USING ERRCODE = '22023';
  END IF;
  PERFORM bp_claim_begin(true, 100);
  RETURN QUERY
  WITH due AS (
    SELECT pj.id
    FROM publish_jobs pj
    WHERE pj.id = p_job_id
      AND ((pj.state = 'reconciling'
            AND (pj.lease_until IS NULL OR pj.lease_until < now())
            AND (pj.next_attempt_at IS NULL OR pj.next_attempt_at <= now()))
        OR (pj.state = 'sending' AND pj.lease_until < now()))
      AND coalesce(pj.last_error ->> 'code', '') <> 'tenant_mismatch'
    FOR UPDATE SKIP LOCKED
  ), claimed AS (
  UPDATE publish_jobs pj
     SET lease_owner = bp_lease_digest(p_owner),
         lease_until = now() + make_interval(secs => p_lease_seconds),
         state = 'reconciling',
         version = CASE WHEN pj.state = 'reconciling' THEN pj.version ELSE pj.version + 1 END
   FROM due
   WHERE pj.id = due.id
  RETURNING pj.id, pj.tenant_id, pj.workspace_id
  ), ctx AS (
    -- D-5: the execution context is created in the same statement as the lease (spec section 2.12.4).
    INSERT INTO worker_execution_contexts (xact_id, backend_pid, kind, publish_job_id, tenant_id, workspace_id, owner_digest)
    SELECT pg_current_xact_id(), pg_backend_pid(), 'publish_job', c.id, c.tenant_id, c.workspace_id, bp_lease_digest(p_owner) FROM claimed c
    RETURNING 1
  )
  SELECT c.id, c.tenant_id, c.workspace_id FROM claimed c;
END $$;

CREATE OR REPLACE FUNCTION claim_job(p_job_id text, p_owner text, p_lease_seconds integer)
RETURNS TABLE (job_id text, tenant_id uuid, workspace_id uuid, kind text, claimed_version integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp
AS $$
#variable_conflict use_column
BEGIN
  IF p_job_id IS NULL OR p_job_id !~ '^job_[0-9A-Za-z]{10,40}$' THEN
    RAISE EXCEPTION 'invalid argument: p_job_id must be a job_ id' USING ERRCODE = '22023';
  END IF;
  IF p_owner IS NULL OR p_owner !~ '^[A-Za-z0-9_-]{22,128}$' THEN
    RAISE EXCEPTION 'invalid argument: p_owner must be a nonce of 22 to 128 characters [A-Za-z0-9_-]' USING ERRCODE = '22023';
  END IF;
  IF p_lease_seconds IS NULL OR p_lease_seconds NOT BETWEEN 30 AND 600 THEN
    RAISE EXCEPTION 'invalid argument: p_lease_seconds must be between 30 and 600' USING ERRCODE = '22023';
  END IF;
  PERFORM bp_claim_begin(true, 100);
  RETURN QUERY
  WITH due AS (
    SELECT j.id
    FROM jobs j
    WHERE j.id = p_job_id
      AND j.state = 'queued'
      AND (j.next_attempt_at IS NULL OR j.next_attempt_at <= now())
      AND (j.scheduled_for IS NULL OR j.scheduled_for <= now())
      AND (j.lease_until IS NULL OR j.lease_until < now())
    FOR UPDATE SKIP LOCKED
  ), claimed AS (
  UPDATE jobs j
     SET state = 'running',
         started_at = now(),
         lease_owner = bp_lease_digest(p_owner),
         lease_until = now() + make_interval(secs => p_lease_seconds),
         version = j.version + 1
   FROM due
   WHERE j.id = due.id
  RETURNING j.id, j.tenant_id, j.workspace_id, j.kind, j.version
  ), ctx AS (
    INSERT INTO worker_execution_contexts (xact_id, backend_pid, kind, job_id, tenant_id, workspace_id, owner_digest)
    SELECT pg_current_xact_id(), pg_backend_pid(), 'job', c.id, c.tenant_id, c.workspace_id, bp_lease_digest(p_owner) FROM claimed c
    RETURNING 1
  )
  SELECT c.id, c.tenant_id, c.workspace_id, c.kind, c.version FROM claimed c;
END $$;

CREATE OR REPLACE FUNCTION sweep_expired_job_leases(p_limit integer)
RETURNS TABLE (job_id text, tenant_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp
AS $$
#variable_conflict use_column
BEGIN
  IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 500 THEN
    RAISE EXCEPTION 'invalid argument: p_limit must be between 1 and 500' USING ERRCODE = '22023';
  END IF;
  PERFORM bp_claim_begin(false, 0);
  RETURN QUERY
  WITH due AS (
    SELECT j.id
    FROM jobs j
    WHERE j.state = 'running' AND j.lease_until < now()
    ORDER BY j.lease_until
    LIMIT p_limit
    FOR UPDATE SKIP LOCKED
  )
  UPDATE jobs j
     SET state = 'failed',
         error = '{"code": "interrupted"}'::jsonb,
         finished_at = now(),
         lease_owner = NULL,
         lease_until = NULL,
         version = j.version + 1
   FROM due
   WHERE j.id = due.id
  RETURNING j.id, j.tenant_id;
END $$;

CREATE OR REPLACE FUNCTION due_reconcile_job_ids(p_limit integer)
RETURNS SETOF uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 500 THEN
    RAISE EXCEPTION 'invalid argument: p_limit must be between 1 and 500' USING ERRCODE = '22023';
  END IF;
  PERFORM bp_claim_begin(false, 0);
  RETURN QUERY
  SELECT pj.id
  FROM publish_jobs pj
  WHERE ((pj.state = 'reconciling'
          AND (pj.lease_until IS NULL OR pj.lease_until < now())
          AND (pj.next_attempt_at IS NULL OR pj.next_attempt_at <= now()))
      OR (pj.state = 'sending' AND pj.lease_until < now()))
    AND coalesce(pj.last_error ->> 'code', '') <> 'tenant_mismatch'
  ORDER BY pj.lease_until NULLS FIRST, pj.id
  LIMIT p_limit;
END $$;

-- Platform operators find a held job's tenant here, then SET LOCAL app.tenant_id and call an operator function.
CREATE OR REPLACE FUNCTION operator_locate_publish_job(p_job_id uuid)
RETURNS TABLE (job_id uuid, tenant_id uuid, workspace_id uuid, state text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp
AS $$
#variable_conflict use_column
BEGIN
-- D-5 (spec section 2.14.6, N3): bound means confined.
  IF EXISTS (SELECT 1 FROM worker_execution_contexts c
              WHERE c.xact_id = pg_current_xact_id_if_assigned() AND c.backend_pid = pg_backend_pid()) THEN
    RAISE EXCEPTION 'worker_context_violation: operator_locate_publish_job is not available in a bound transaction' USING ERRCODE = 'BP007';
  END IF;
  IF p_job_id IS NULL THEN
    RAISE EXCEPTION 'invalid argument: p_job_id is null' USING ERRCODE = '22023';
  END IF;
  RETURN QUERY
  SELECT pj.id, pj.tenant_id, pj.workspace_id, pj.state
  FROM publish_jobs pj
  WHERE pj.id = p_job_id
    AND pj.state IN ('quarantined', 'unknown_needs_review', 'failed_terminal');
END $$;

-- ----------------------------------------------------------------------------
-- 16.2 Trigger functions (spec section 2.7). All SECURITY INVOKER except the tenant-mismatch watch:
--      they identify the writer from current_user, which a definer function would replace with its owner.
-- ----------------------------------------------------------------------------

-- Baseline trigger helpers get a pinned search_path too (security review F-6, round 2 R2-5). app_tenant_id() is left unpinned
-- on purpose: a SET clause stops the planner inlining it into every RLS policy (follow-up in DECISIONS.md).
ALTER FUNCTION forbid_mutation() SET search_path = pg_catalog, public, pg_temp;
ALTER FUNCTION chain_append_only_row() SET search_path = pg_catalog, public, pg_temp;
ALTER FUNCTION touch_updated_at() SET search_path = pg_catalog, public, pg_temp;
ALTER FUNCTION media_assets_lock_provenance() SET search_path = pg_catalog, public, pg_temp;
ALTER FUNCTION chain_policy_decision_row() SET search_path = pg_catalog, public, pg_temp;

-- publish_jobs state machine (connector-interface.md section 5.3; spec section 2.6).
CREATE OR REPLACE FUNCTION publish_jobs_transition_guard() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_class    text := bp_caller_class();
  v_path     text := '';
  v_who      text;
  v_edge     text;
  v_allowed  text[];
  v_locked   boolean;
  v_latest   uuid;
  v_deadline timestamptz;
  v_reserved boolean;
  v_nonce    text;
BEGIN
  IF v_class = 'guard' THEN
    v_path := coalesce(current_setting('brandpilot.transition_path', true), '');
  END IF;
  -- D-5 (spec section 2.12.5): a worker writes only inside its execution context, and only its bound job.
  IF v_class = 'worker' THEN
    v_nonce := bp_assert_worker_context(CASE WHEN TG_OP = 'UPDATE' THEN OLD.id END, NULL);
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.state NOT IN ('queued', 'assisted_pending') THEN
      RAISE EXCEPTION 'illegal_transition: a publish job cannot start in state %', NEW.state USING ERRCODE = 'BP001';
    END IF;
    IF v_class NOT IN ('app', 'worker') THEN
      RAISE EXCEPTION 'transition_not_permitted: caller class % may not create publish jobs', v_class USING ERRCODE = 'BP002';
    END IF;
    IF NEW.attempt_count <> 0 OR NEW.lease_owner IS NOT NULL OR NEW.lease_until IS NOT NULL
       OR NEW.platform_post_id IS NOT NULL OR NEW.last_error IS NOT NULL THEN
      RAISE EXCEPTION 'transition_guard_failed: a new publish job has no attempts, lease, post or error' USING ERRCODE = 'BP003';
    END IF;
    RETURN NEW;
  END IF;

  -- Tenant-mismatch lock (G-B15-14). Warn first: a WARNING reaches the server log even if the statement fails.
  v_locked := coalesce(OLD.last_error ->> 'code', '') = 'tenant_mismatch'
              AND NOT (v_class = 'guard'
                       AND ((OLD.state = 'quarantined'
                             AND ((v_path = 'operator_release' AND NEW.state = 'queued')
                               OR (v_path = 'operator_cancel' AND NEW.state = 'cancelled')))
                         -- D-6 (owner, 2026-12-14): a held failed_terminal job leaves only by an operator release.
                         OR (OLD.state = 'failed_terminal' AND v_path = 'operator_release' AND NEW.state = 'queued')));
  IF v_locked THEN
    RAISE WARNING 'BP_SECURITY_ALERT tenant_mismatch_change job=% tenant=% caller=% attempted_state=%',
      OLD.id, OLD.tenant_id, v_class, NEW.state;
  END IF;

  -- BP004: columns that never change, or change only on one edge.
  IF (NEW.id, NEW.tenant_id, NEW.workspace_id, NEW.publish_request_id, NEW.content_item_id, NEW.content_version_id,
      NEW.content_hash, NEW.approval_request_id, NEW.connected_account_id, NEW.format, NEW.idempotency_key,
      NEW.max_attempts, NEW.scheduled_for, NEW.created_at)
     IS DISTINCT FROM
     (OLD.id, OLD.tenant_id, OLD.workspace_id, OLD.publish_request_id, OLD.content_item_id, OLD.content_version_id,
      OLD.content_hash, OLD.approval_request_id, OLD.connected_account_id, OLD.format, OLD.idempotency_key,
      OLD.max_attempts, OLD.scheduled_for, OLD.created_at) THEN
    RAISE EXCEPTION 'immutable_column: a publish job''s identity, target, slot and limits never change' USING ERRCODE = 'BP004';
  END IF;
  IF NEW.attempt_count IS DISTINCT FROM OLD.attempt_count AND NOT (OLD.state = 'queued' AND NEW.state = 'sending') THEN
    RAISE EXCEPTION 'immutable_column: attempt_count changes only on queued -> sending' USING ERRCODE = 'BP004';
  END IF;
  IF NEW.platform_post_id IS DISTINCT FROM OLD.platform_post_id
     AND NOT (OLD.platform_post_id IS NULL AND NEW.state = 'published' AND OLD.state <> 'published') THEN
    RAISE EXCEPTION 'immutable_column: platform_post_id is set once, on the edge into published' USING ERRCODE = 'BP004';
  END IF;

  IF v_locked THEN
    RAISE EXCEPTION 'tenant_mismatch_locked: job % is held for a tenant-ownership mismatch', OLD.id USING ERRCODE = 'BP005';
  END IF;

  -- D-5: out of a leased state, the worker must hold the lease it was bound with (closes B15-F2w).
  IF v_class = 'worker' AND OLD.state IN ('queued', 'sending', 'reconciling')
     AND OLD.lease_owner IS DISTINCT FROM v_nonce THEN
    RAISE EXCEPTION 'transition_guard_failed: lease held by another claim' USING ERRCODE = 'BP003';
  END IF;

  -- Reserved error codes (security review F-1): only the quarantine edge E03, by the worker, may set one.
  v_reserved := coalesce(NEW.last_error ->> 'code', '') IN ('tenant_mismatch')
                AND (NEW.last_error ->> 'code') IS DISTINCT FROM (OLD.last_error ->> 'code');

  v_who := CASE v_class WHEN 'worker' THEN 'W' WHEN 'app' THEN 'A' WHEN 'lookup' THEN 'L'
                        WHEN 'guard' THEN 'G:' || v_path ELSE '?' END;

  -- Same-state updates.
  IF NEW.state = OLD.state THEN
    IF OLD.state IN ('published', 'cancelled', 'failed_terminal', 'quarantined') THEN
      RAISE EXCEPTION 'transition_not_permitted: a % job is not updated', OLD.state USING ERRCODE = 'BP002';
    END IF;
    IF v_reserved THEN
      RAISE EXCEPTION 'forged_record: last_error.code % is set only by quarantine (E03)', NEW.last_error ->> 'code'
        USING ERRCODE = 'BP006';
    END IF;
    -- Back-off (security round 2, R2-3): while a job waits in rate_limited or failed_retryable, its next_attempt_at
    -- may only move later, so that clearing it cannot skip the wait before E06.
    IF v_who IN ('A', 'W') AND OLD.state IN ('rate_limited', 'failed_retryable')
       AND OLD.next_attempt_at IS NOT NULL
       AND (NEW.next_attempt_at IS NULL OR NEW.next_attempt_at < OLD.next_attempt_at) THEN
      RAISE EXCEPTION 'transition_guard_failed: next_attempt_at of a waiting job only moves later' USING ERRCODE = 'BP003';
    END IF;
    -- Leases (security review F-2): only the claim functions start or move a lease; the call lease after E01 is
    -- set by publish_attempts_set_call_lease from the attempt's own deadline.
    IF v_who IN ('A', 'W')
       AND (NEW.lease_owner, NEW.lease_until) IS NOT DISTINCT FROM (OLD.lease_owner, OLD.lease_until) THEN
      RETURN NEW;
    END IF;
    IF v_who = 'G:call_lease' AND OLD.state = 'sending' AND NEW.lease_owner IS NOT DISTINCT FROM OLD.lease_owner
       AND (NEW.state, NEW.version, NEW.attempt_count, NEW.next_attempt_at, NEW.last_error, NEW.policy_decision_id,
            NEW.assisted_task_id, NEW.platform_post_id)
           IS NOT DISTINCT FROM
           (OLD.state, OLD.version, OLD.attempt_count, OLD.next_attempt_at, OLD.last_error, OLD.policy_decision_id,
            OLD.assisted_task_id, OLD.platform_post_id) THEN
      RETURN NEW;
    END IF;
    IF v_who = 'L'
       AND (NEW.version, NEW.attempt_count, NEW.next_attempt_at, NEW.last_error, NEW.policy_decision_id,
            NEW.assisted_task_id, NEW.platform_post_id)
           IS NOT DISTINCT FROM
           (OLD.version, OLD.attempt_count, OLD.next_attempt_at, OLD.last_error, OLD.policy_decision_id,
            OLD.assisted_task_id, OLD.platform_post_id) THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'transition_not_permitted: caller class % may not make this update', v_class USING ERRCODE = 'BP002';
  END IF;

  v_edge := CASE
    WHEN OLD.state = 'queued' AND NEW.state = 'sending' THEN 'E01'
    WHEN OLD.state = 'queued' AND NEW.state = 'reconciling' THEN 'E02'
    WHEN OLD.state IN ('queued', 'reconciling') AND NEW.state = 'quarantined' THEN 'E03'
    WHEN OLD.state = 'queued' AND NEW.state IN ('paused', 'held', 'rate_limited', 'needs_reauth', 'assisted_pending') THEN 'E04'
    WHEN OLD.state IN ('paused', 'held', 'needs_reauth') AND NEW.state = 'queued' THEN 'E05'
    WHEN OLD.state IN ('rate_limited', 'failed_retryable') AND NEW.state = 'queued' THEN 'E06'
    WHEN OLD.state = 'held' AND NEW.state = 'assisted_pending' THEN 'E07'
    WHEN OLD.state IN ('queued', 'paused', 'held', 'rate_limited', 'needs_reauth') AND NEW.state = 'cancelled' THEN 'E08'
    WHEN OLD.state = 'sending' AND NEW.state = 'published' THEN 'E09'
    WHEN OLD.state = 'sending' AND NEW.state IN ('failed_retryable', 'rate_limited', 'failed_terminal', 'needs_reauth',
                                                 'assisted_pending') THEN 'E10'
    WHEN OLD.state = 'sending' AND NEW.state = 'reconciling' THEN 'E11'
    WHEN OLD.state = 'reconciling' AND NEW.state = 'published' THEN 'E12'
    WHEN OLD.state = 'reconciling' AND NEW.state = 'unknown_needs_review' THEN 'E13'
    WHEN OLD.state = 'failed_retryable' AND NEW.state = 'failed_terminal' THEN 'E14'
    WHEN OLD.state = 'unknown_needs_review' AND NEW.state = 'published' THEN 'E15'
    WHEN OLD.state = 'unknown_needs_review' AND NEW.state = 'queued' THEN 'E16'
    WHEN OLD.state = 'unknown_needs_review' AND NEW.state = 'cancelled' THEN 'E17'
    WHEN OLD.state = 'failed_terminal' AND NEW.state = 'published' THEN 'E18'
    WHEN OLD.state = 'failed_terminal' AND NEW.state = 'queued'
         AND coalesce(OLD.last_error ->> 'code', '') = 'tenant_mismatch' THEN 'E23'
    WHEN OLD.state = 'quarantined' AND NEW.state IN ('queued', 'cancelled') THEN 'E19'
    WHEN OLD.state = 'assisted_pending' AND NEW.state = 'published' THEN 'E20'
    WHEN OLD.state = 'assisted_pending' AND NEW.state = 'cancelled' THEN 'E21'
    WHEN OLD.state IN ('queued', 'paused', 'held', 'rate_limited', 'needs_reauth', 'failed_retryable')
         AND NEW.state = 'published' THEN 'E22'
  END;
  IF v_edge IS NULL THEN
    RAISE EXCEPTION 'illegal_transition: % -> % is not an edge of the publish state machine', OLD.state, NEW.state
      USING ERRCODE = 'BP001';
  END IF;

  v_allowed := CASE v_edge
    WHEN 'E01' THEN ARRAY['W']
    WHEN 'E02' THEN ARRAY['W']
    WHEN 'E03' THEN ARRAY['W']
    WHEN 'E04' THEN ARRAY['A', 'W']
    WHEN 'E05' THEN ARRAY['A', 'W']
    WHEN 'E06' THEN ARRAY['L', 'W']
    WHEN 'E07' THEN ARRAY['A', 'W']
    WHEN 'E08' THEN ARRAY['A', 'W']
    WHEN 'E09' THEN ARRAY['W', 'G:late_published']
    WHEN 'E10' THEN ARRAY['W']
    WHEN 'E11' THEN ARRAY['W', 'L']
    WHEN 'E12' THEN ARRAY['W', 'G:late_published']
    WHEN 'E13' THEN ARRAY['W']
    WHEN 'E14' THEN ARRAY['W']
    WHEN 'E15' THEN ARRAY['G:resolve_published', 'G:late_published']
    WHEN 'E16' THEN ARRAY['G:resolve_not_published']
    WHEN 'E17' THEN ARRAY['G:cancel_unknown', 'G:operator_cancel']
    WHEN 'E18' THEN ARRAY['G:late_published']
    WHEN 'E19' THEN CASE NEW.state WHEN 'queued' THEN ARRAY['G:operator_release'] ELSE ARRAY['G:operator_cancel'] END
    WHEN 'E20' THEN ARRAY['A']
    WHEN 'E21' THEN ARRAY['A', 'W']
    WHEN 'E22' THEN ARRAY['G:late_published']
    WHEN 'E23' THEN ARRAY['G:operator_release']
  END;
  IF NOT (v_who = ANY (v_allowed)) THEN
    RAISE EXCEPTION 'transition_not_permitted: % (% -> %) is not permitted for caller class % path %',
      v_edge, OLD.state, NEW.state, v_class, nullif(v_path, '') USING ERRCODE = 'BP002';
  END IF;

  IF v_reserved AND v_edge <> 'E03' THEN
    RAISE EXCEPTION 'forged_record: last_error.code % is set only by quarantine (E03)', NEW.last_error ->> 'code'
      USING ERRCODE = 'BP006';
  END IF;

  -- BP003: conditions the database can check.
  IF v_edge = 'E01' THEN
    -- clock_timestamp(), not now(): a transaction that began before the lease expired cannot send after it.
    IF OLD.lease_owner IS NULL OR OLD.lease_until IS NULL OR OLD.lease_until <= clock_timestamp() THEN
      RAISE EXCEPTION 'transition_guard_failed: E01 needs a live claim lease' USING ERRCODE = 'BP003';
    END IF;
    IF (NEW.lease_owner, NEW.lease_until) IS DISTINCT FROM (OLD.lease_owner, OLD.lease_until) THEN
      RAISE EXCEPTION 'transition_guard_failed: E01 keeps the claim lease; the attempt row sets the call lease'
        USING ERRCODE = 'BP003';
    END IF;
    IF OLD.scheduled_for IS NOT NULL AND OLD.scheduled_for > now() THEN
      RAISE EXCEPTION 'transition_guard_failed: E01 before the scheduled slot' USING ERRCODE = 'BP003';
    END IF;
    IF NEW.attempt_count <> OLD.attempt_count + 1 OR NEW.attempt_count > NEW.max_attempts THEN
      RAISE EXCEPTION 'transition_guard_failed: E01 raises attempt_count by exactly one, up to max_attempts' USING ERRCODE = 'BP003';
    END IF;
    IF OLD.platform_post_id IS NOT NULL
       OR EXISTS (SELECT 1 FROM platform_posts pp WHERE pp.tenant_id = OLD.tenant_id AND pp.publish_job_id = OLD.id) THEN
      RAISE EXCEPTION 'transition_guard_failed: a post is already recorded for this job' USING ERRCODE = 'BP003';
    END IF;
    IF OLD.attempt_count > 0 THEN
      -- v1: after an attempt, only a person's not_published resolution for the latest attempt, recorded at or after
      -- its judge time J = call_deadline_at + propagation delay, allows a send.
      -- No reconciliation_events row of any result counts (connector-interface.md section 5.8 is not active).
      SELECT pa.id, pa.call_deadline_at INTO v_latest, v_deadline
        FROM publish_attempts pa
       WHERE pa.tenant_id = OLD.tenant_id AND pa.publish_job_id = OLD.id AND pa.attempt_no = OLD.attempt_count;
      IF v_latest IS NULL OR NOT EXISTS (
           SELECT 1 FROM audit_events ae
            WHERE ae.tenant_id = OLD.tenant_id
              AND ae.event_type = 'publish_job.unknown_resolved'
              AND ae.entity_type = 'publish_job'
              AND ae.entity_id = OLD.id
              AND ae.detail ->> 'outcome' = 'not_published'
              AND ae.detail ->> 'publish_attempt_id' = v_latest::text
              AND ae.occurred_at >= v_deadline + bp_publish_propagation_delay()) THEN
        RAISE EXCEPTION 'transition_guard_failed: no human re-send authorisation refers to the latest attempt'
          USING ERRCODE = 'BP003';
      END IF;
    END IF;
  ELSIF v_edge IN ('E02', 'E13') THEN
    IF OLD.attempt_count = 0 THEN
      RAISE EXCEPTION 'transition_guard_failed: % needs an attempt to reconcile', v_edge USING ERRCODE = 'BP003';
    END IF;
  ELSIF v_edge = 'E03' THEN
    IF coalesce(NEW.last_error ->> 'code', '') <> 'tenant_mismatch' THEN
      RAISE EXCEPTION 'transition_guard_failed: quarantine needs last_error.code = tenant_mismatch' USING ERRCODE = 'BP003';
    END IF;
  ELSIF v_edge = 'E06' THEN
    IF OLD.state = 'failed_retryable' AND OLD.attempt_count >= OLD.max_attempts THEN
      RAISE EXCEPTION 'transition_guard_failed: attempts exhausted' USING ERRCODE = 'BP003';
    END IF;
    IF v_who = 'W' AND OLD.next_attempt_at IS NOT NULL AND OLD.next_attempt_at > now() THEN
      RAISE EXCEPTION 'transition_guard_failed: E06 before next_attempt_at' USING ERRCODE = 'BP003';
    END IF;
  ELSIF v_edge = 'E11' THEN
    IF v_who = 'L' AND NOT (OLD.lease_until < now()) THEN
      RAISE EXCEPTION 'transition_guard_failed: the send lease has not expired' USING ERRCODE = 'BP003';
    END IF;
  ELSIF v_edge = 'E16' THEN
    IF OLD.attempt_count >= OLD.max_attempts THEN
      RAISE EXCEPTION 'transition_guard_failed: attempts exhausted' USING ERRCODE = 'BP003';
    END IF;
  ELSIF v_edge IN ('E19', 'E23') THEN
    IF NEW.state = 'queued' AND NEW.last_error IS NOT NULL THEN
      RAISE EXCEPTION 'transition_guard_failed: a released job has its error cleared' USING ERRCODE = 'BP003';
    END IF;
  END IF;

  -- Post rule P: an edge into published needs this job's post, of the right source, recorded first.
  IF v_edge IN ('E09', 'E12', 'E15', 'E18', 'E20', 'E22') THEN
    IF NEW.platform_post_id IS NULL OR NOT EXISTS (
         SELECT 1 FROM platform_posts pp
          WHERE pp.id = NEW.platform_post_id AND pp.tenant_id = NEW.tenant_id AND pp.publish_job_id = NEW.id
            AND pp.source = CASE WHEN v_edge = 'E20' THEN 'assisted' ELSE 'automated' END) THEN
      RAISE EXCEPTION 'transition_guard_failed: published needs this job''s platform post recorded first' USING ERRCODE = 'BP003';
    END IF;
  END IF;

  -- Every state change by the app or the worker releases the lease, except E01, which keeps the claim lease until
  -- the attempt row sets the call lease (security review F-2). The claim functions set their own lease.
  IF v_who IN ('A', 'W') AND v_edge <> 'E01' THEN
    NEW.lease_owner := NULL;
    NEW.lease_until := NULL;
  ELSIF v_who IN ('A', 'W') AND (NEW.lease_owner, NEW.lease_until) IS DISTINCT FROM (OLD.lease_owner, OLD.lease_until) THEN
    RAISE EXCEPTION 'transition_guard_failed: only the claim functions set a lease' USING ERRCODE = 'BP003';
  END IF;

  RETURN NEW;
END $$;

-- Commit-time half of E01: the intent row is written in the same transaction as queued -> sending.
CREATE OR REPLACE FUNCTION publish_jobs_sending_has_intent() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  IF NOT EXISTS (
       SELECT 1 FROM publish_attempts pa
        WHERE pa.tenant_id = NEW.tenant_id AND pa.publish_job_id = NEW.id AND pa.attempt_no = NEW.attempt_count
          AND pa.status = 'sending' AND pa.started_at = now()) THEN
    RAISE EXCEPTION 'transition_guard_failed: job % entered sending without its intent row in the same transaction', NEW.id
      USING ERRCODE = 'BP003';
  END IF;
  RETURN NULL;
END $$;

-- G-B15-14: a permitted change to a tenant_mismatch job is audited and raises an alert. SECURITY DEFINER (owner
-- brandpilot_guard) so it may write the reserved audit type; it runs under the caller's app.tenant_id, so a
-- context that does not match the job fails RLS and the whole update rolls back.
CREATE OR REPLACE FUNCTION publish_jobs_tenant_mismatch_watch() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_path text := coalesce(current_setting('brandpilot.transition_path', true), '');
BEGIN
  INSERT INTO audit_events (tenant_id, workspace_id, event_type, actor_kind, actor_ref, entity_type, entity_id,
                            summary, detail)
  VALUES (NEW.tenant_id, NEW.workspace_id, 'publish_job.tenant_mismatch_changed', 'system', NULL, 'publish_job', NEW.id,
          'State or error of a job held for a tenant mismatch changed',
          jsonb_build_object('old_state', OLD.state, 'new_state', NEW.state,
                             'old_error_code', OLD.last_error ->> 'code', 'new_error_code', NEW.last_error ->> 'code',
                             'path', v_path, 'db_session_user', session_user));
  PERFORM pg_notify('bp_security_alert',
                    jsonb_build_object('kind', 'tenant_mismatch_change', 'job_id', NEW.id, 'tenant_id', NEW.tenant_id,
                                       'old_state', OLD.state, 'new_state', NEW.state, 'path', v_path)::text);
  RETURN NULL;
END $$;

-- The call lease (security review F-2). When the worker inserts the intent row of the send that E01 started, the
-- job's lease becomes D + margin, where D is that attempt's call_deadline_at and the margin is the Proposed 30 s
-- (connector-interface.md section 5.6, G7). SECURITY DEFINER (owner brandpilot_guard), so that the worker itself
-- holds no UPDATE on the lease columns. It runs under the caller's app.tenant_id, like every guard function.
CREATE OR REPLACE FUNCTION publish_attempts_set_call_lease() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  PERFORM set_config('brandpilot.transition_path', 'call_lease', true);
  UPDATE publish_jobs pj
     SET lease_until = NEW.call_deadline_at + interval '30 seconds'
   WHERE pj.tenant_id = NEW.tenant_id AND pj.id = NEW.publish_job_id AND pj.state = 'sending'
     AND pj.attempt_count = NEW.attempt_no AND pj.lease_owner IS NOT NULL;
  PERFORM set_config('brandpilot.transition_path', '', true);
  RETURN NULL;
END $$;

-- publish_attempts: history. Intent rows come from the worker; the start time is the database's.
CREATE OR REPLACE FUNCTION publish_attempts_guard() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_class text := bp_caller_class();
  v_state text;
  v_count integer;
BEGIN
  IF v_class = 'worker' THEN
    PERFORM bp_assert_worker_context(NEW.publish_job_id, NULL);   -- D-5
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF v_class <> 'worker' THEN
      RAISE EXCEPTION 'transition_not_permitted: only the worker writes attempt intent rows' USING ERRCODE = 'BP002';
    END IF;
    NEW.started_at := now();
    IF NEW.status <> 'sending' OR NEW.finished_at IS NOT NULL THEN
      RAISE EXCEPTION 'transition_guard_failed: an attempt starts as sending, unfinished' USING ERRCODE = 'BP003';
    END IF;
    SELECT pj.state, pj.attempt_count INTO v_state, v_count
      FROM publish_jobs pj
     WHERE pj.tenant_id = NEW.tenant_id AND pj.id = NEW.publish_job_id;
    IF v_state IS DISTINCT FROM 'sending' OR v_count IS DISTINCT FROM NEW.attempt_no THEN
      RAISE EXCEPTION 'transition_guard_failed: the attempt must follow queued -> sending with attempt_no = attempt_count'
        USING ERRCODE = 'BP003';
    END IF;
    RETURN NEW;
  END IF;

  IF (NEW.id, NEW.tenant_id, NEW.publish_job_id, NEW.attempt_no, NEW.started_at, NEW.call_deadline_at)
     IS DISTINCT FROM (OLD.id, OLD.tenant_id, OLD.publish_job_id, OLD.attempt_no, OLD.started_at, OLD.call_deadline_at)
     OR (OLD.request_fingerprint IS NOT NULL AND NEW.request_fingerprint IS DISTINCT FROM OLD.request_fingerprint)
     OR (OLD.finished_at IS NOT NULL AND NEW.finished_at IS DISTINCT FROM OLD.finished_at) THEN
    RAISE EXCEPTION 'immutable_column: an attempt''s identity, start and deadline never change' USING ERRCODE = 'BP004';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
       (OLD.status = 'sending' AND NEW.status IN ('accepted', 'published', 'failed', 'unknown'))
    OR (OLD.status = 'accepted' AND NEW.status IN ('published', 'failed', 'unknown'))
    OR (OLD.status IN ('unknown', 'failed') AND NEW.status = 'published')) THEN
    RAISE EXCEPTION 'illegal_transition: attempt status % -> % is not allowed', OLD.status, NEW.status USING ERRCODE = 'BP001';
  END IF;
  IF v_class NOT IN ('worker', 'guard') THEN
    RAISE EXCEPTION 'transition_not_permitted: caller class % may not update attempts', v_class USING ERRCODE = 'BP002';
  END IF;
  RETURN NEW;
END $$;

-- platform_posts: an automated post comes only from the worker or a guard function; an assisted post from the app.
CREATE OR REPLACE FUNCTION platform_posts_guard() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_class text := bp_caller_class();
BEGIN
  IF v_class = 'worker' THEN
    PERFORM bp_assert_worker_context(NEW.publish_job_id, NULL);   -- D-5
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF (NEW.source = 'automated' AND v_class NOT IN ('worker', 'guard'))
       OR (NEW.source = 'assisted' AND v_class <> 'app') THEN
      RAISE EXCEPTION 'forged_record: caller class % may not record a % post', v_class, NEW.source USING ERRCODE = 'BP006';
    END IF;
    RETURN NEW;
  END IF;
  IF (NEW.tenant_id, NEW.workspace_id, NEW.connected_account_id, NEW.publish_job_id, NEW.content_version_id, NEW.source,
      NEW.published_at)
     IS DISTINCT FROM
     (OLD.tenant_id, OLD.workspace_id, OLD.connected_account_id, OLD.publish_job_id, OLD.content_version_id, OLD.source,
      OLD.published_at)
     OR (OLD.platform_post_ref IS NOT NULL AND NEW.platform_post_ref IS DISTINCT FROM OLD.platform_post_ref) THEN
    RAISE EXCEPTION 'immutable_column: a recorded post''s identity, source and time never change' USING ERRCODE = 'BP004';
  END IF;
  RETURN NEW;
END $$;

-- audit_events (L-1): occurred_at is the database's; actor_kind is limited by caller class; the authorisation and
-- the other reserved types are written only by guard functions. Fires before audit_events_chain (name order).
CREATE OR REPLACE FUNCTION audit_events_authz() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_class text := bp_caller_class();
BEGIN
  NEW.occurred_at := now();
  -- F-1: INSERT ... OVERRIDING SYSTEM VALUE would let a writer choose seq and reorder the hash chain.
  NEW.seq := nextval(pg_get_serial_sequence('public.audit_events', 'seq'));
  IF v_class = 'worker' THEN
    PERFORM bp_assert_worker_context(NULL, NULL);   -- D-5
  END IF;
  IF v_class = 'guard' THEN
    RETURN NEW;
  END IF;
  IF NEW.event_type IN ('publish_job.unknown_resolved', 'publish_job.unknown_cancelled', 'publish_job.late_published',
                        'publish_job.operator_released', 'publish_job.operator_cancelled',
                        'publish_job.tenant_mismatch_changed', 'publish_job.duplicate_post_detected') THEN
    RAISE EXCEPTION 'forged_record: % is written only by a guard function', NEW.event_type USING ERRCODE = 'BP006';
  END IF;
  IF v_class = 'app' AND NEW.actor_kind IN ('user', 'system', 'external') THEN
    IF NEW.actor_kind = 'user' AND (NEW.actor_ref IS NULL OR NOT EXISTS (
         SELECT 1 FROM memberships m JOIN users u ON u.id = m.user_id
          WHERE m.tenant_id = NEW.tenant_id AND m.user_id = NEW.actor_ref AND m.revoked_at IS NULL
            AND u.status = 'active')) THEN
      RAISE EXCEPTION 'forged_record: actor_ref is not an active member of the tenant' USING ERRCODE = 'BP006';
    END IF;
    RETURN NEW;
  ELSIF v_class = 'worker' AND NEW.actor_kind IN ('agent', 'system') THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'forged_record: actor_kind % is not allowed for caller class %', NEW.actor_kind, v_class
    USING ERRCODE = 'BP006';
END $$;

-- approval_events: only the app records decisions; occurred_at is the database's; the actor must fit.
CREATE OR REPLACE FUNCTION approval_events_authz() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_class text := bp_caller_class();
BEGIN
  NEW.occurred_at := now();
  IF v_class <> 'app' THEN
    RAISE EXCEPTION 'forged_record: caller class % may not record approval events', v_class USING ERRCODE = 'BP006';
  END IF;
  IF NEW.actor_kind = 'user' AND (NEW.actor_ref IS NULL OR NOT EXISTS (
       SELECT 1 FROM memberships m JOIN users u ON u.id = m.user_id
        WHERE m.tenant_id = NEW.tenant_id AND m.user_id = NEW.actor_ref AND m.revoked_at IS NULL
          AND u.status = 'active')) THEN
    RAISE EXCEPTION 'forged_record: actor_ref is not an active member of the tenant' USING ERRCODE = 'BP006';
  END IF;
  IF NEW.actor_kind = 'external' AND (NEW.external_link_id IS NULL OR NOT EXISTS (
       SELECT 1 FROM external_approval_links l
        WHERE l.tenant_id = NEW.tenant_id AND l.id = NEW.external_link_id
          AND l.approval_request_id = NEW.approval_request_id)) THEN
    RAISE EXCEPTION 'forged_record: the external link does not belong to this approval request' USING ERRCODE = 'BP006';
  END IF;
  RETURN NEW;
END $$;

-- approval_requests: the binding to the exact approved text never changes; decided requests stay decided.
CREATE OR REPLACE FUNCTION approval_requests_guard() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public, pg_temp
AS $$
BEGIN
  IF (NEW.tenant_id, NEW.workspace_id, NEW.content_item_id, NEW.content_version_id, NEW.content_hash, NEW.requested_at,
      NEW.requested_by)
     IS DISTINCT FROM
     (OLD.tenant_id, OLD.workspace_id, OLD.content_item_id, OLD.content_version_id, OLD.content_hash, OLD.requested_at,
      OLD.requested_by) THEN
    RAISE EXCEPTION 'immutable_column: an approval request''s binding never changes' USING ERRCODE = 'BP004';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status
     AND NOT (OLD.status = 'pending' OR (OLD.status = 'approved' AND NEW.status IN ('superseded', 'withdrawn'))) THEN
    RAISE EXCEPTION 'illegal_transition: approval status % -> % is not allowed', OLD.status, NEW.status USING ERRCODE = 'BP001';
  END IF;
  RETURN NEW;
END $$;

-- jobs (generic): claimed only through claim_job; version moves with the state and only with it (spec 2.7).
CREATE OR REPLACE FUNCTION jobs_transition_guard() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_class text := bp_caller_class();
  v_nonce text;
BEGIN
  IF v_class = 'worker' THEN
    v_nonce := bp_assert_worker_context(NULL, CASE WHEN TG_OP = 'UPDATE' THEN OLD.id END);   -- D-5
    IF TG_OP = 'UPDATE' AND OLD.state = 'running' AND OLD.lease_owner IS DISTINCT FROM v_nonce THEN
      RAISE EXCEPTION 'transition_guard_failed: lease held by another claim' USING ERRCODE = 'BP003';
    END IF;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.state <> 'queued' THEN
      RAISE EXCEPTION 'illegal_transition: a job cannot start in state %', NEW.state USING ERRCODE = 'BP001';
    END IF;
    IF v_class NOT IN ('app', 'worker') THEN
      RAISE EXCEPTION 'transition_not_permitted: caller class % may not create jobs', v_class USING ERRCODE = 'BP002';
    END IF;
    IF NEW.lease_owner IS NOT NULL OR NEW.lease_until IS NOT NULL OR NEW.started_at IS NOT NULL
       OR NEW.finished_at IS NOT NULL OR NEW.version <> 1 THEN
      RAISE EXCEPTION 'transition_guard_failed: a new job has no lease, start, finish, and version 1' USING ERRCODE = 'BP003';
    END IF;
    RETURN NEW;
  END IF;

  IF (NEW.id, NEW.tenant_id, NEW.workspace_id, NEW.kind, NEW.created_by_kind, NEW.created_by_ref, NEW.correlation_id,
      NEW.created_at, NEW.expires_at, NEW.scheduled_for)
     IS DISTINCT FROM
     (OLD.id, OLD.tenant_id, OLD.workspace_id, OLD.kind, OLD.created_by_kind, OLD.created_by_ref, OLD.correlation_id,
      OLD.created_at, OLD.expires_at, OLD.scheduled_for)
     OR (NEW.started_at IS DISTINCT FROM OLD.started_at AND NOT (OLD.state = 'queued' AND NEW.state = 'running')) THEN
    RAISE EXCEPTION 'immutable_column: a job''s identity, kind, schedule and start never change' USING ERRCODE = 'BP004';
  END IF;

  IF NEW.state = OLD.state THEN
    IF OLD.state NOT IN ('queued', 'running') OR v_class NOT IN ('app', 'worker') THEN
      RAISE EXCEPTION 'transition_not_permitted: caller class % may not update a % job', v_class, OLD.state
        USING ERRCODE = 'BP002';
    END IF;
    IF NEW.version <> OLD.version THEN
      RAISE EXCEPTION 'transition_guard_failed: version changes only with the state' USING ERRCODE = 'BP003';
    END IF;
    IF OLD.state = 'running'
       AND (NEW.lease_owner IS DISTINCT FROM OLD.lease_owner
            OR (NEW.lease_until IS DISTINCT FROM OLD.lease_until AND OLD.lease_owner IS NULL)) THEN
      RAISE EXCEPTION 'transition_guard_failed: only the lease holder extends a running job''s lease' USING ERRCODE = 'BP003';
    END IF;
    RETURN NEW;
  END IF;

  IF NOT ((OLD.state = 'queued' AND NEW.state IN ('running', 'cancelled'))
       OR (OLD.state = 'running' AND NEW.state IN ('succeeded', 'failed', 'partially_succeeded', 'cancelled'))) THEN
    RAISE EXCEPTION 'illegal_transition: job % -> % is not allowed', OLD.state, NEW.state USING ERRCODE = 'BP001';
  END IF;
  IF (OLD.state = 'queued' AND NEW.state = 'running' AND v_class <> 'lookup')
     OR (OLD.state = 'queued' AND NEW.state = 'cancelled' AND v_class NOT IN ('app', 'worker'))
     OR (OLD.state = 'running' AND NOT (v_class = 'worker' OR (v_class = 'lookup' AND NEW.state = 'failed'))) THEN
    RAISE EXCEPTION 'transition_not_permitted: job % -> % is not permitted for caller class %', OLD.state, NEW.state, v_class
      USING ERRCODE = 'BP002';
  END IF;
  IF NEW.version <> OLD.version + 1 THEN
    RAISE EXCEPTION 'transition_guard_failed: a state change raises version by exactly one' USING ERRCODE = 'BP003';
  END IF;
  IF OLD.state = 'queued' AND NEW.state = 'running'
     AND (NEW.lease_owner IS NULL OR NEW.lease_until IS NULL OR NEW.started_at IS DISTINCT FROM now()) THEN
    RAISE EXCEPTION 'transition_guard_failed: a claim sets the lease and the start time' USING ERRCODE = 'BP003';
  END IF;
  IF OLD.state = 'running' AND (NEW.lease_owner IS NOT NULL OR NEW.lease_until IS NOT NULL) THEN
    RAISE EXCEPTION 'transition_guard_failed: leaving running clears the lease' USING ERRCODE = 'BP003';
  END IF;
  RETURN NEW;
END $$;

-- ----------------------------------------------------------------------------
-- 16.3 Guard functions (owner brandpilot_guard, NOBYPASSRLS; spec section 2.8). They run under RLS with the
--      caller's app.tenant_id, so a job of another tenant is simply not visible (zero rows).
-- ----------------------------------------------------------------------------

-- The resolve-unknown authorisation writer (L-1, L-2). not_published authorises exactly one re-send.
CREATE OR REPLACE FUNCTION resolve_unknown_publish_job(p_job_id uuid, p_expected_attempt_count integer,
                                                       p_actor_user_id uuid, p_outcome text,
                                                       p_platform_post_url text, p_note text)
RETURNS TABLE (job_id uuid, state text, publish_attempt_id uuid, audit_event_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  j         publish_jobs%ROWTYPE;
  a         publish_attempts%ROWTYPE;
  v_audit   uuid;
  v_post    uuid;
  v_state   text;
BEGIN
  -- D-5 (spec section 2.14.6, N3): bound means confined.
  IF EXISTS (SELECT 1 FROM bp_worker_context()) THEN
    RAISE EXCEPTION 'worker_context_violation: resolve_unknown_publish_job is not available in a bound transaction' USING ERRCODE = 'BP007';
  END IF;
  IF p_job_id IS NULL OR p_expected_attempt_count IS NULL OR p_actor_user_id IS NULL OR p_outcome IS NULL
     OR p_note IS NULL THEN
    RAISE EXCEPTION 'invalid argument: required argument is null' USING ERRCODE = '22023';
  END IF;
  IF p_outcome NOT IN ('published', 'not_published') THEN
    RAISE EXCEPTION 'invalid argument: outcome must be published or not_published' USING ERRCODE = '22023';
  END IF;
  IF length(p_note) NOT BETWEEN 3 AND 1000 THEN
    RAISE EXCEPTION 'invalid argument: note must be 3 to 1000 characters' USING ERRCODE = '22023';
  END IF;
  IF p_outcome = 'published'
     AND (p_platform_post_url IS NULL OR length(p_platform_post_url) > 2048 OR p_platform_post_url !~ '^https://') THEN
    RAISE EXCEPTION 'invalid argument: published needs an https platform post URL' USING ERRCODE = '22023';
  END IF;
  IF p_outcome = 'not_published' AND p_platform_post_url IS NOT NULL THEN
    RAISE EXCEPTION 'invalid argument: not_published takes no URL' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO j FROM publish_jobs pj WHERE pj.id = p_job_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN;
  END IF;
  IF j.state <> 'unknown_needs_review' OR j.attempt_count <> p_expected_attempt_count
     OR coalesce(j.last_error ->> 'code', '') = 'tenant_mismatch'
     OR (p_outcome = 'not_published' AND j.attempt_count >= j.max_attempts) THEN
    RAISE EXCEPTION 'state_conflict: job % cannot be resolved in its current state', j.id USING ERRCODE = 'BP409';
  END IF;
  -- Resolver set (decision D-3, Proposed): tenant_owner, or workspace_admin or approver of the job's workspace.
  IF NOT EXISTS (
       SELECT 1 FROM users u JOIN memberships m ON m.user_id = u.id
        WHERE u.id = p_actor_user_id AND u.status = 'active' AND m.tenant_id = j.tenant_id AND m.revoked_at IS NULL
          AND (m.role = 'tenant_owner' OR (m.workspace_id = j.workspace_id AND m.role IN ('workspace_admin', 'approver')))) THEN
    RAISE EXCEPTION 'actor_not_authorised: the user may not resolve this job' USING ERRCODE = 'BP403';
  END IF;
  SELECT * INTO a FROM publish_attempts pa
   WHERE pa.tenant_id = j.tenant_id AND pa.publish_job_id = j.id AND pa.attempt_no = j.attempt_count;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'state_conflict: job % has no latest attempt to resolve', j.id USING ERRCODE = 'BP409';
  END IF;

  PERFORM set_config('brandpilot.transition_path',
                     CASE p_outcome WHEN 'published' THEN 'resolve_published' ELSE 'resolve_not_published' END, true);

  INSERT INTO audit_events (tenant_id, workspace_id, event_type, actor_kind, actor_ref, entity_type, entity_id,
                            summary, detail)
  VALUES (j.tenant_id, j.workspace_id, 'publish_job.unknown_resolved', 'user', p_actor_user_id, 'publish_job', j.id,
          'Unknown publish outcome resolved: ' || p_outcome,
          jsonb_build_object('outcome', p_outcome, 'publish_attempt_id', a.id, 'attempt_no', a.attempt_no,
                             'note', p_note))
  RETURNING id INTO v_audit;

  IF p_outcome = 'published' THEN
    INSERT INTO platform_posts (tenant_id, workspace_id, connected_account_id, publish_job_id, content_version_id,
                                source, platform_url, published_at)
    VALUES (j.tenant_id, j.workspace_id, j.connected_account_id, j.id, j.content_version_id, 'automated',
            p_platform_post_url, a.started_at)
    RETURNING id INTO v_post;
    INSERT INTO outbox_events (tenant_id, workspace_id, event_type, aggregate_type, aggregate_id, payload)
    VALUES (j.tenant_id, j.workspace_id, 'platform_post.recorded', 'platform_post', v_post,
            jsonb_build_object('platform_post_id', v_post, 'publish_job_id', j.id,
                               'connected_account_id', j.connected_account_id, 'source', 'automated',
                               'published_at', a.started_at));
    UPDATE publish_attempts pa SET status = 'published', finished_at = coalesce(pa.finished_at, now())
     WHERE pa.id = a.id AND pa.status <> 'published';
    UPDATE publish_jobs pj
       SET state = 'published', platform_post_id = v_post, lease_owner = NULL, lease_until = NULL,
           version = pj.version + 1
     WHERE pj.id = j.id;
    v_state := 'published';
  ELSE
    UPDATE publish_jobs pj
       SET state = 'queued', lease_owner = NULL, lease_until = NULL, next_attempt_at = NULL, version = pj.version + 1
     WHERE pj.id = j.id;
    v_state := 'queued';
  END IF;

  INSERT INTO reconciliation_events (tenant_id, publish_job_id, publish_attempt_id, platform_post_id, result, detail)
  VALUES (j.tenant_id, j.id, a.id, v_post, 'resolved', jsonb_build_object('outcome', p_outcome, 'audit_event_id', v_audit));

  UPDATE escalation_events e
     SET state = 'resolved', resolved_at = now(), resolved_by = p_actor_user_id
   WHERE e.tenant_id = j.tenant_id AND e.subject_type = 'publish_job' AND e.subject_id = j.id
     AND e.reason_code IN ('unknown_outcome', 'dead_letter') AND e.state <> 'resolved';

  INSERT INTO outbox_events (tenant_id, workspace_id, event_type, aggregate_type, aggregate_id, payload)
  VALUES (j.tenant_id, j.workspace_id, 'publish_job.state_changed', 'publish_job', j.id,
          jsonb_build_object('publish_job_id', j.id, 'publish_request_id', j.publish_request_id,
                             'previous_state', j.state, 'state', v_state, 'attempt_no', j.attempt_count,
                             'reason_code', 'human_resolution', 'version', j.version + 1));

  PERFORM set_config('brandpilot.transition_path', '', true);
  RETURN QUERY SELECT j.id, v_state, a.id, v_audit;
END $$;

-- Outcome (c) of a human resolution, by a tenant admin (L-4). Not called by the API until the contract PR.
CREATE OR REPLACE FUNCTION cancel_unknown_publish_job(p_job_id uuid, p_expected_attempt_count integer,
                                                      p_actor_user_id uuid, p_reason text)
RETURNS TABLE (job_id uuid, state text, audit_event_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  j       publish_jobs%ROWTYPE;
  v_audit uuid;
BEGIN
  -- D-5 (spec section 2.14.6, N3): bound means confined.
  IF EXISTS (SELECT 1 FROM bp_worker_context()) THEN
    RAISE EXCEPTION 'worker_context_violation: cancel_unknown_publish_job is not available in a bound transaction' USING ERRCODE = 'BP007';
  END IF;
  IF p_job_id IS NULL OR p_expected_attempt_count IS NULL OR p_actor_user_id IS NULL OR p_reason IS NULL THEN
    RAISE EXCEPTION 'invalid argument: required argument is null' USING ERRCODE = '22023';
  END IF;
  IF length(p_reason) NOT BETWEEN 3 AND 500 THEN
    RAISE EXCEPTION 'invalid argument: reason must be 3 to 500 characters' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO j FROM publish_jobs pj WHERE pj.id = p_job_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN;
  END IF;
  IF j.state <> 'unknown_needs_review' OR j.attempt_count <> p_expected_attempt_count
     OR coalesce(j.last_error ->> 'code', '') = 'tenant_mismatch' THEN
    RAISE EXCEPTION 'state_conflict: job % cannot be cancelled in its current state', j.id USING ERRCODE = 'BP409';
  END IF;
  -- Cancel set (decision D-3, Proposed): tenant_owner, or workspace_admin of the job's workspace.
  IF NOT EXISTS (
       SELECT 1 FROM users u JOIN memberships m ON m.user_id = u.id
        WHERE u.id = p_actor_user_id AND u.status = 'active' AND m.tenant_id = j.tenant_id AND m.revoked_at IS NULL
          AND (m.role = 'tenant_owner' OR (m.workspace_id = j.workspace_id AND m.role = 'workspace_admin'))) THEN
    RAISE EXCEPTION 'actor_not_authorised: the user may not cancel this job' USING ERRCODE = 'BP403';
  END IF;

  PERFORM set_config('brandpilot.transition_path', 'cancel_unknown', true);
  INSERT INTO audit_events (tenant_id, workspace_id, event_type, actor_kind, actor_ref, entity_type, entity_id,
                            summary, detail)
  VALUES (j.tenant_id, j.workspace_id, 'publish_job.unknown_cancelled', 'user', p_actor_user_id, 'publish_job', j.id,
          'Unknown publish outcome cancelled',
          jsonb_build_object('reason', p_reason, 'attempt_no', j.attempt_count))
  RETURNING id INTO v_audit;
  UPDATE publish_jobs pj SET state = 'cancelled', version = pj.version + 1 WHERE pj.id = j.id;
  UPDATE escalation_events e
     SET state = 'resolved', resolved_at = now(), resolved_by = p_actor_user_id
   WHERE e.tenant_id = j.tenant_id AND e.subject_type = 'publish_job' AND e.subject_id = j.id
     AND e.reason_code IN ('unknown_outcome', 'dead_letter') AND e.state <> 'resolved';
  INSERT INTO outbox_events (tenant_id, workspace_id, event_type, aggregate_type, aggregate_id, payload)
  VALUES (j.tenant_id, j.workspace_id, 'publish_job.state_changed', 'publish_job', j.id,
          jsonb_build_object('publish_job_id', j.id, 'publish_request_id', j.publish_request_id,
                             'previous_state', j.state, 'state', 'cancelled', 'attempt_no', j.attempt_count,
                             'reason_code', 'human_cancel', 'version', j.version + 1));
  PERFORM set_config('brandpilot.transition_path', '', true);
  RETURN QUERY SELECT j.id, 'cancelled'::text, v_audit;
END $$;

-- The reconciler's only writer of reconciliation_events (G-B15-10). It changes no state. Nothing reads a
-- missing_on_platform row to permit a send (connector-interface.md section 5.8 is not active).
CREATE OR REPLACE FUNCTION record_reconcile_event(p_job_id uuid, p_owner text, p_result text,
                                                  p_search_started_at timestamptz, p_platform_post_id uuid,
                                                  p_detail jsonb)
RETURNS TABLE (reconciliation_event_id uuid, checked_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  j         publish_jobs%ROWTYPE;
  a         publish_attempts%ROWTYPE;
  v_checked timestamptz;
  v_post    uuid;
  v_id      uuid;
BEGIN
  IF p_job_id IS NULL OR p_result IS NULL OR p_detail IS NULL THEN
    RAISE EXCEPTION 'invalid argument: required argument is null' USING ERRCODE = '22023';
  END IF;
  IF p_owner IS NULL OR p_owner !~ '^[A-Za-z0-9_-]{22,128}$' THEN
    RAISE EXCEPTION 'invalid argument: p_owner must be a nonce of 22 to 128 characters [A-Za-z0-9_-]' USING ERRCODE = '22023';
  END IF;
  IF p_result NOT IN ('matched', 'missing_on_platform', 'drift', 'needs_human') THEN
    RAISE EXCEPTION 'invalid argument: result % is not written by the reconciler', p_result USING ERRCODE = '22023';
  END IF;
  IF jsonb_typeof(p_detail) <> 'object' OR octet_length(p_detail::text) > 4096 THEN
    RAISE EXCEPTION 'invalid argument: detail must be a JSON object of at most 4096 bytes' USING ERRCODE = '22023';
  END IF;
  -- D-5: the bound job, with the bound claim's nonce.
  IF bp_is_worker_session() AND bp_assert_worker_context(p_job_id, NULL) IS DISTINCT FROM bp_lease_digest(p_owner) THEN
    RAISE EXCEPTION 'worker_context_violation: p_owner is not the bound claim' USING ERRCODE = 'BP007';
  END IF;

  SELECT * INTO j FROM publish_jobs pj WHERE pj.id = p_job_id FOR UPDATE;
  IF NOT FOUND OR j.state <> 'reconciling' OR j.lease_owner IS DISTINCT FROM bp_lease_digest(p_owner)
     OR j.lease_until IS NULL OR j.lease_until <= now() THEN
    RETURN;
  END IF;
  SELECT * INTO a FROM publish_attempts pa
   WHERE pa.tenant_id = j.tenant_id AND pa.publish_job_id = j.id AND pa.attempt_no = j.attempt_count;
  IF NOT FOUND THEN
    RETURN;
  END IF;

  IF p_result = 'missing_on_platform' THEN
    IF p_search_started_at IS NULL THEN
      RAISE EXCEPTION 'invalid argument: missing_on_platform needs the search start time' USING ERRCODE = '22023';
    END IF;
    IF p_search_started_at < a.call_deadline_at + bp_publish_propagation_delay() THEN
      RAISE EXCEPTION 'search started before judge time' USING ERRCODE = '22023';
    END IF;
    IF p_search_started_at > clock_timestamp() THEN
      RAISE EXCEPTION 'search start in the future' USING ERRCODE = '22023';
    END IF;
    v_checked := p_search_started_at;
  ELSE
    v_checked := now();
  END IF;
  IF p_result IN ('matched', 'drift') THEN
    IF p_platform_post_id IS NULL OR NOT EXISTS (
         SELECT 1 FROM platform_posts pp
          WHERE pp.id = p_platform_post_id AND pp.tenant_id = j.tenant_id AND pp.publish_job_id = j.id) THEN
      RAISE EXCEPTION 'invalid argument: % needs a post recorded for this job', p_result USING ERRCODE = '22023';
    END IF;
    v_post := p_platform_post_id;
  END IF;

  INSERT INTO reconciliation_events (tenant_id, publish_job_id, publish_attempt_id, platform_post_id, result, detail,
                                     checked_at)
  VALUES (j.tenant_id, j.id, a.id, v_post, p_result, p_detail, v_checked)
  RETURNING id INTO v_id;
  RETURN QUERY SELECT v_id, v_checked;
END $$;

-- A late Published is always recorded (round 2 L3, L-3). Jobs held for a tenant mismatch, cancelled jobs and
-- assisted jobs keep their state; the post and attempt outcome are still recorded.
CREATE OR REPLACE FUNCTION record_late_published(p_attempt_id uuid, p_platform_post_ref text, p_platform_url text)
RETURNS TABLE (job_id uuid, outcome text, platform_post_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  a        publish_attempts%ROWTYPE;
  j        publish_jobs%ROWTYPE;
  pp       platform_posts%ROWTYPE;
  v_post   uuid;
  v_locked boolean;
  v_kept   boolean;
  v_kind   text;
  v_bjob   uuid;
BEGIN
  IF p_attempt_id IS NULL OR p_platform_post_ref IS NULL OR length(p_platform_post_ref) NOT BETWEEN 1 AND 256 THEN
    RAISE EXCEPTION 'invalid argument: attempt id and platform post ref are required' USING ERRCODE = '22023';
  END IF;
  IF p_platform_url IS NOT NULL AND (length(p_platform_url) > 2048 OR p_platform_url !~ '^https://') THEN
    RAISE EXCEPTION 'invalid argument: platform URL must be https' USING ERRCODE = '22023';
  END IF;

  -- D-5: a worker records a late result only inside an execution context of the attempt's tenant (RLS), and, when
  -- bound to a publish job, only for that job's attempt.
  IF bp_is_worker_session() THEN
    PERFORM bp_assert_worker_context(NULL, NULL);
    SELECT c.kind, c.publish_job_id INTO v_kind, v_bjob FROM bp_worker_context() c;
  END IF;
  SELECT * INTO a FROM publish_attempts x WHERE x.id = p_attempt_id;
  IF NOT FOUND THEN
    RETURN;
  END IF;
  IF v_kind = 'publish_job' AND v_bjob IS DISTINCT FROM a.publish_job_id THEN
    RAISE EXCEPTION 'worker_context_violation: not the bound job' USING ERRCODE = 'BP007';
  END IF;
  SELECT * INTO j FROM publish_jobs pj WHERE pj.tenant_id = a.tenant_id AND pj.id = a.publish_job_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN;
  END IF;
  PERFORM set_config('brandpilot.transition_path', 'late_published', true);

  SELECT * INTO pp FROM platform_posts x WHERE x.tenant_id = j.tenant_id AND x.publish_job_id = j.id;
  IF FOUND THEN
    -- A person resolved this attempt as published (post without a ref, attempt published): the late result is the
    -- same post, so the ref is filled in once and nothing is alerted (security review F-4).
    IF pp.platform_post_ref IS NULL AND a.status = 'published' THEN
      UPDATE platform_posts x SET platform_post_ref = p_platform_post_ref WHERE x.id = pp.id;
      PERFORM set_config('brandpilot.transition_path', '', true);
      RETURN QUERY SELECT j.id, 'already_recorded'::text, pp.id;
      RETURN;
    END IF;
    IF pp.platform_post_ref IS NOT DISTINCT FROM p_platform_post_ref THEN
      PERFORM set_config('brandpilot.transition_path', '', true);
      RETURN QUERY SELECT j.id, 'already_recorded'::text, pp.id;
      RETURN;
    END IF;
    -- Two posts for one job: a CLAUDE.md section 7 stop condition.
    INSERT INTO audit_events (tenant_id, workspace_id, event_type, actor_kind, actor_ref, entity_type, entity_id,
                              summary, detail)
    VALUES (j.tenant_id, j.workspace_id, 'publish_job.duplicate_post_detected', 'system', NULL, 'publish_job', j.id,
            'A second platform post was reported for one publish job',
            jsonb_build_object('publish_attempt_id', a.id, 'existing_platform_post_id', pp.id,
                               'existing_ref', pp.platform_post_ref, 'new_ref', p_platform_post_ref));
    INSERT INTO escalation_events (tenant_id, workspace_id, reason_code, subject_type, subject_id)
    VALUES (j.tenant_id, j.workspace_id, 'dead_letter', 'publish_job', j.id);
    RAISE WARNING 'BP_SECURITY_ALERT duplicate_post job=% tenant=%', j.id, j.tenant_id;
    PERFORM set_config('brandpilot.transition_path', '', true);
    RETURN QUERY SELECT j.id, 'duplicate_post'::text, pp.id;
    RETURN;
  END IF;

  INSERT INTO platform_posts (tenant_id, workspace_id, connected_account_id, publish_job_id, content_version_id,
                              source, platform_post_ref, platform_url, published_at)
  VALUES (j.tenant_id, j.workspace_id, j.connected_account_id, j.id, j.content_version_id, 'automated',
          p_platform_post_ref, p_platform_url, now())
  RETURNING id INTO v_post;
  INSERT INTO outbox_events (tenant_id, workspace_id, event_type, aggregate_type, aggregate_id, payload)
  VALUES (j.tenant_id, j.workspace_id, 'platform_post.recorded', 'platform_post', v_post,
          jsonb_build_object('platform_post_id', v_post, 'publish_job_id', j.id,
                             'connected_account_id', j.connected_account_id, 'source', 'automated',
                             'published_at', now()));
  UPDATE publish_attempts x SET status = 'published', finished_at = coalesce(x.finished_at, now())
   WHERE x.id = a.id AND x.status <> 'published';

  v_locked := coalesce(j.last_error ->> 'code', '') = 'tenant_mismatch';
  v_kept := v_locked OR j.state IN ('quarantined', 'cancelled', 'assisted_pending', 'published');

  INSERT INTO audit_events (tenant_id, workspace_id, event_type, actor_kind, actor_ref, entity_type, entity_id,
                            summary, detail)
  VALUES (j.tenant_id, j.workspace_id, 'publish_job.late_published', 'system', NULL, 'publish_job', j.id,
          'A late Published result was recorded',
          jsonb_build_object('publish_attempt_id', a.id, 'platform_post_id', v_post, 'job_state', j.state,
                             'state_kept', v_kept));

  IF v_kept THEN
    IF v_locked THEN
      RAISE WARNING 'BP_SECURITY_ALERT late_published_on_mismatch job=% tenant=%', j.id, j.tenant_id;
    END IF;
    PERFORM set_config('brandpilot.transition_path', '', true);
    RETURN QUERY SELECT j.id, 'recorded_state_kept'::text, v_post;
    RETURN;
  END IF;

  UPDATE publish_jobs pj
     SET state = 'published', platform_post_id = v_post, lease_owner = NULL, lease_until = NULL,
         version = pj.version + 1
   WHERE pj.id = j.id;
  UPDATE escalation_events e
     SET state = 'resolved', resolved_at = now()
   WHERE e.tenant_id = j.tenant_id AND e.subject_type = 'publish_job' AND e.subject_id = j.id
     AND e.reason_code IN ('unknown_outcome', 'dead_letter') AND e.state <> 'resolved';
  INSERT INTO outbox_events (tenant_id, workspace_id, event_type, aggregate_type, aggregate_id, payload)
  VALUES (j.tenant_id, j.workspace_id, 'publish_job.state_changed', 'publish_job', j.id,
          jsonb_build_object('publish_job_id', j.id, 'publish_request_id', j.publish_request_id,
                             'previous_state', j.state, 'state', 'published', 'attempt_no', a.attempt_no,
                             'reason_code', 'late_published', 'version', j.version + 1));
  PERFORM set_config('brandpilot.transition_path', '', true);
  RETURN QUERY SELECT j.id, 'published'::text, v_post;
END $$;

-- Platform operator: release a quarantined job after investigation (G-B15-4). Audited; alerts through the watch.
CREATE OR REPLACE FUNCTION operator_release_quarantined_job(p_job_id uuid, p_operator_ref text, p_reason text)
RETURNS TABLE (job_id uuid, state text, audit_event_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  j       publish_jobs%ROWTYPE;
  v_audit uuid;
BEGIN
  -- D-5 (spec section 2.14.6, N3): bound means confined.
  IF EXISTS (SELECT 1 FROM bp_worker_context()) THEN
    RAISE EXCEPTION 'worker_context_violation: operator_release_quarantined_job is not available in a bound transaction' USING ERRCODE = 'BP007';
  END IF;
  IF p_job_id IS NULL OR p_operator_ref IS NULL OR length(p_operator_ref) NOT BETWEEN 2 AND 128
     OR p_reason IS NULL OR length(p_reason) NOT BETWEEN 3 AND 500 THEN
    RAISE EXCEPTION 'invalid argument: job id, operator ref (2-128) and reason (3-500) are required' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO j FROM publish_jobs pj WHERE pj.id = p_job_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN;
  END IF;
  -- D-6 (owner, 2026-12-14): a failed_terminal job held for a tenant mismatch is a permanent stop unless platform
  -- staff release it here (E23), with the same audit as a quarantine release.
  IF NOT (j.state = 'quarantined'
          OR (j.state = 'failed_terminal' AND coalesce(j.last_error ->> 'code', '') = 'tenant_mismatch')) THEN
    RAISE EXCEPTION 'state_conflict: job % is not quarantined or held failed_terminal', j.id USING ERRCODE = 'BP409';
  END IF;
  PERFORM set_config('brandpilot.transition_path', 'operator_release', true);
  UPDATE publish_jobs pj
     SET state = 'queued', last_error = NULL, lease_owner = NULL, lease_until = NULL, next_attempt_at = NULL,
         version = pj.version + 1
   WHERE pj.id = j.id;
  INSERT INTO audit_events (tenant_id, workspace_id, event_type, actor_kind, actor_ref, entity_type, entity_id,
                            summary, detail)
  VALUES (j.tenant_id, j.workspace_id, 'publish_job.operator_released', 'system', NULL, 'publish_job', j.id,
          'Platform operator released a held job',
          jsonb_build_object('operator_ref', p_operator_ref, 'reason', p_reason, 'db_session_user', session_user,
                             'previous_state', j.state, 'last_error', j.last_error))
  RETURNING id INTO v_audit;
  INSERT INTO outbox_events (tenant_id, workspace_id, event_type, aggregate_type, aggregate_id, payload)
  VALUES (j.tenant_id, j.workspace_id, 'publish_job.state_changed', 'publish_job', j.id,
          jsonb_build_object('publish_job_id', j.id, 'publish_request_id', j.publish_request_id,
                             'previous_state', j.state, 'state', 'queued', 'attempt_no', j.attempt_count,
                             'reason_code', 'operator_release', 'version', j.version + 1));
  PERFORM set_config('brandpilot.transition_path', '', true);
  RETURN QUERY SELECT j.id, 'queued'::text, v_audit;
END $$;

-- Platform operator: cancel a quarantined job, or an unknown outcome (the interim runbook path).
CREATE OR REPLACE FUNCTION operator_cancel_publish_job(p_job_id uuid, p_operator_ref text, p_reason text)
RETURNS TABLE (job_id uuid, state text, audit_event_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  j       publish_jobs%ROWTYPE;
  v_audit uuid;
BEGIN
  -- D-5 (spec section 2.14.6, N3): bound means confined.
  IF EXISTS (SELECT 1 FROM bp_worker_context()) THEN
    RAISE EXCEPTION 'worker_context_violation: operator_cancel_publish_job is not available in a bound transaction' USING ERRCODE = 'BP007';
  END IF;
  IF p_job_id IS NULL OR p_operator_ref IS NULL OR length(p_operator_ref) NOT BETWEEN 2 AND 128
     OR p_reason IS NULL OR length(p_reason) NOT BETWEEN 3 AND 500 THEN
    RAISE EXCEPTION 'invalid argument: job id, operator ref (2-128) and reason (3-500) are required' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO j FROM publish_jobs pj WHERE pj.id = p_job_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN;
  END IF;
  IF j.state NOT IN ('quarantined', 'unknown_needs_review') THEN
    RAISE EXCEPTION 'state_conflict: job % is not quarantined or awaiting review', j.id USING ERRCODE = 'BP409';
  END IF;
  PERFORM set_config('brandpilot.transition_path', 'operator_cancel', true);
  UPDATE publish_jobs pj
     SET state = 'cancelled', lease_owner = NULL, lease_until = NULL, version = pj.version + 1
   WHERE pj.id = j.id;
  INSERT INTO audit_events (tenant_id, workspace_id, event_type, actor_kind, actor_ref, entity_type, entity_id,
                            summary, detail)
  VALUES (j.tenant_id, j.workspace_id, 'publish_job.operator_cancelled', 'system', NULL, 'publish_job', j.id,
          'Platform operator cancelled a job',
          jsonb_build_object('operator_ref', p_operator_ref, 'reason', p_reason, 'previous_state', j.state,
                             'db_session_user', session_user))
  RETURNING id INTO v_audit;
  -- A quarantined job already alerts through publish_jobs_tenant_mismatch_watch; an unknown outcome alerts here
  -- (security review, condition on D-4).
  IF j.state = 'unknown_needs_review' THEN
    PERFORM pg_notify('bp_security_alert',
                      jsonb_build_object('kind', 'operator_cancel_unknown', 'job_id', j.id, 'tenant_id', j.tenant_id,
                                         'old_state', j.state, 'new_state', 'cancelled',
                                         'path', 'operator_cancel')::text);
  END IF;
  UPDATE escalation_events e
     SET state = 'resolved', resolved_at = now()
   WHERE e.tenant_id = j.tenant_id AND e.subject_type = 'publish_job' AND e.subject_id = j.id
     AND e.reason_code IN ('unknown_outcome', 'dead_letter') AND e.state <> 'resolved';
  INSERT INTO outbox_events (tenant_id, workspace_id, event_type, aggregate_type, aggregate_id, payload)
  VALUES (j.tenant_id, j.workspace_id, 'publish_job.state_changed', 'publish_job', j.id,
          jsonb_build_object('publish_job_id', j.id, 'publish_request_id', j.publish_request_id,
                             'previous_state', j.state, 'state', 'cancelled', 'attempt_no', j.attempt_count,
                             'reason_code', 'operator_cancel', 'version', j.version + 1));
  PERFORM set_config('brandpilot.transition_path', '', true);
  RETURN QUERY SELECT j.id, 'cancelled'::text, v_audit;
END $$;

-- ----------------------------------------------------------------------------
-- 16.4 Security self-check (spec section 2.10). Runs at the end of every migration. Raises BP901.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION security_self_check() RETURNS void
LANGUAGE plpgsql
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  r record;
BEGIN
  -- 1. Forced RLS and a policy on every tenant table.
  FOR r IN
    SELECT c.oid, c.relname, c.relrowsecurity, c.relforcerowsecurity
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = 'tenant_id' AND NOT a.attisdropped
    WHERE n.nspname = 'public' AND c.relkind = 'r'
  LOOP
    IF NOT (r.relrowsecurity AND r.relforcerowsecurity) THEN
      RAISE EXCEPTION 'security_self_check_failed: RLS not forced on table %', r.relname USING ERRCODE = 'BP901';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid = r.oid) THEN
      RAISE EXCEPTION 'security_self_check_failed: no RLS policy on table %', r.relname USING ERRCODE = 'BP901';
    END IF;
  END LOOP;

  -- 2-4. SECURITY DEFINER functions: pinned search_path, not PUBLIC, owned by lookup or guard.
  FOR r IN
    SELECT p.oid::regprocedure AS fn, p.proconfig, p.proacl, pg_get_userbyid(p.proowner) AS owner
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prosecdef
  LOOP
    IF r.proconfig IS DISTINCT FROM ARRAY['search_path=pg_catalog, public, pg_temp'] THEN
      RAISE EXCEPTION 'security_self_check_failed: definer function % has no pinned search_path', r.fn USING ERRCODE = 'BP901';
    END IF;
    IF r.proacl IS NULL OR EXISTS (SELECT 1 FROM aclexplode(r.proacl) x
                                    WHERE x.grantee = 0 AND x.privilege_type = 'EXECUTE') THEN
      RAISE EXCEPTION 'security_self_check_failed: definer function % is executable by PUBLIC', r.fn USING ERRCODE = 'BP901';
    END IF;
    IF r.owner NOT IN ('brandpilot_lookup', 'brandpilot_guard') THEN
      RAISE EXCEPTION 'security_self_check_failed: definer function % is owned by %', r.fn, r.owner USING ERRCODE = 'BP901';
    END IF;
  END LOOP;

  -- 5-6. No CREATE on public and no TEMPORARY, except for the migrator (which owns the database).
  FOR r IN SELECT rolname FROM pg_roles WHERE rolname LIKE 'brandpilot\_%' AND rolname <> 'brandpilot_migrator' LOOP
    IF has_schema_privilege(r.rolname, 'public', 'CREATE') THEN
      RAISE EXCEPTION 'security_self_check_failed: % holds CREATE on schema public', r.rolname USING ERRCODE = 'BP901';
    END IF;
    IF has_database_privilege(r.rolname, current_database(), 'TEMPORARY') THEN
      RAISE EXCEPTION 'security_self_check_failed: % holds TEMPORARY on the database', r.rolname USING ERRCODE = 'BP901';
    END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_database d, aclexplode(coalesce(d.datacl, acldefault('d', d.datdba))) x
              WHERE d.datname = current_database() AND x.grantee = 0 AND x.privilege_type = 'TEMPORARY') THEN
    RAISE EXCEPTION 'security_self_check_failed: PUBLIC holds TEMPORARY on the database' USING ERRCODE = 'BP901';
  END IF;

  -- 7. App and worker never bypass RLS and never own a table.
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname IN ('brandpilot_app', 'brandpilot_worker') AND rolbypassrls) THEN
    RAISE EXCEPTION 'security_self_check_failed: app or worker role has BYPASSRLS' USING ERRCODE = 'BP901';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
              WHERE n.nspname = 'public'
                AND pg_get_userbyid(c.relowner) IN ('brandpilot_app', 'brandpilot_worker')) THEN
    RAISE EXCEPTION 'security_self_check_failed: app or worker role owns a relation' USING ERRCODE = 'BP901';
  END IF;

  -- 8. Guard and operator roles: no login, no superuser, no BYPASSRLS.
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname IN ('brandpilot_guard', 'brandpilot_operator')
                                      AND (rolbypassrls OR rolcanlogin OR rolsuper)) THEN
    RAISE EXCEPTION 'security_self_check_failed: guard or operator role has LOGIN, SUPERUSER or BYPASSRLS'
      USING ERRCODE = 'BP901';
  END IF;

  -- 9. Trigger functions that identify the caller must be SECURITY INVOKER.
  IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
              WHERE n.nspname = 'public' AND p.prosecdef
                AND p.proname IN ('publish_jobs_transition_guard', 'publish_jobs_sending_has_intent',
                                  'publish_attempts_guard', 'platform_posts_guard', 'audit_events_authz',
                                  'approval_events_authz', 'approval_requests_guard', 'jobs_transition_guard',
                                  'bp_caller_class')) THEN
    RAISE EXCEPTION 'security_self_check_failed: a caller-identifying trigger function is SECURITY DEFINER'
      USING ERRCODE = 'BP901';
  END IF;

  -- 10. Every function of the schema (definer, invoker or trigger), except extension members, pins search_path.
  --     app_tenant_id() is the one exception: a SET clause would stop it being inlined into the RLS policies
  --     (follow-up B15-F6c in DECISIONS.md).
  FOR r IN
    SELECT p.oid::regprocedure AS fn
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname <> 'app_tenant_id'
      AND NOT EXISTS (SELECT 1 FROM pg_depend d
                       WHERE d.classid = 'pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e')
      AND (p.proconfig IS NULL OR NOT ('search_path=pg_catalog, public, pg_temp' = ANY (p.proconfig)))
  LOOP
    RAISE EXCEPTION 'security_self_check_failed: function % has no pinned search_path', r.fn USING ERRCODE = 'BP901';
  END LOOP;

  -- 11. D-5: the execution-context table is the lookup role's alone (spec section 2.13.5).
  IF NOT EXISTS (
       SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relname = 'worker_execution_contexts'
          AND pg_get_userbyid(c.relowner) = 'brandpilot_lookup' AND c.relrowsecurity AND c.relforcerowsecurity
          AND NOT EXISTS (SELECT 1 FROM aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) x
                           WHERE x.grantee <> c.relowner)) THEN
    RAISE EXCEPTION 'security_self_check_failed: worker_execution_contexts is missing, not owned by brandpilot_lookup, not forced, or granted to another role'
      USING ERRCODE = 'BP901';
  END IF;

  -- 12. D-7: when the rollback audit (0001a) is installed, it is intact and nobody reaches its owner (spec
  --     sections 2.13.5 and 2.14.1). Down refuses without it.
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'bp_audit') THEN
    -- No member at all, so no role reaches the owner directly or transitively.
    FOR r IN SELECT pg_get_userbyid(a.member) AS member FROM pg_auth_members a
              WHERE a.roleid = (SELECT oid FROM pg_roles WHERE rolname = 'brandpilot_audit_owner') LOOP
      RAISE EXCEPTION 'security_self_check_failed: role % is a member of brandpilot_audit_owner', r.member
        USING ERRCODE = 'BP901';
    END LOOP;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'brandpilot_audit_owner' AND NOT rolcanlogin
                      AND NOT rolsuper AND NOT rolbypassrls AND NOT rolcreaterole AND NOT rolcreatedb) THEN
      RAISE EXCEPTION 'security_self_check_failed: brandpilot_audit_owner can log in or holds a privileged attribute'
        USING ERRCODE = 'BP901';
    END IF;
    -- Each failure names the broken property and brandpilot_audit_owner (spec section 2.14.1, AC-89).
    IF NOT EXISTS (SELECT 1 FROM pg_namespace n
                    WHERE n.nspname = 'bp_audit' AND pg_get_userbyid(n.nspowner) = 'brandpilot_audit_owner') THEN
      RAISE EXCEPTION 'security_self_check_failed: schema bp_audit is not owned by brandpilot_audit_owner' USING ERRCODE = 'BP901';
    END IF;
    IF EXISTS (SELECT 1 FROM pg_namespace n, aclexplode(coalesce(n.nspacl, acldefault('n', n.nspowner))) x
                WHERE n.nspname = 'bp_audit' AND x.grantee NOT IN (n.nspowner, 'brandpilot_migrator'::regrole)) THEN
      RAISE EXCEPTION 'security_self_check_failed: schema bp_audit (owner brandpilot_audit_owner) grants privileges to another role' USING ERRCODE = 'BP901';
    END IF;
    IF to_regclass('bp_audit.schema_rollback_events') IS NULL
       OR (SELECT pg_get_userbyid(c.relowner) FROM pg_class c WHERE c.oid = to_regclass('bp_audit.schema_rollback_events'))
          <> 'brandpilot_audit_owner' THEN
      RAISE EXCEPTION 'security_self_check_failed: bp_audit.schema_rollback_events is missing or not owned by brandpilot_audit_owner' USING ERRCODE = 'BP901';
    END IF;
    IF EXISTS (SELECT 1 FROM pg_class c, aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) x
                WHERE c.oid = to_regclass('bp_audit.schema_rollback_events') AND x.grantee <> c.relowner
                  AND NOT (x.grantee = 'brandpilot_migrator'::regrole AND x.privilege_type = 'SELECT')) THEN
      RAISE EXCEPTION 'security_self_check_failed: bp_audit.schema_rollback_events (owner brandpilot_audit_owner) grants more than SELECT to the migrator' USING ERRCODE = 'BP901';
    END IF;
    FOR r IN SELECT t.tgname FROM unnest(ARRAY['schema_rollback_events_immutable', 'schema_rollback_events_no_truncate',
                                               'schema_rollback_events_only_with_down']) AS t(tgname)
              WHERE NOT EXISTS (SELECT 1 FROM pg_trigger g
                                 WHERE g.tgrelid = to_regclass('bp_audit.schema_rollback_events')
                                   AND g.tgname = t.tgname AND g.tgenabled = 'O') LOOP
      RAISE EXCEPTION 'security_self_check_failed: trigger % on bp_audit.schema_rollback_events (owner brandpilot_audit_owner) is missing or not enabled', r.tgname
        USING ERRCODE = 'BP901';
    END LOOP;
    IF NOT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                    WHERE n.nspname = 'bp_audit' AND p.proname = 'record_schema_rollback' AND p.prosecdef
                      AND pg_get_userbyid(p.proowner) = 'brandpilot_audit_owner') THEN
      RAISE EXCEPTION 'security_self_check_failed: bp_audit.record_schema_rollback is missing, not SECURITY DEFINER or not owned by brandpilot_audit_owner' USING ERRCODE = 'BP901';
    END IF;
    IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace,
                      aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) x
                WHERE n.nspname = 'bp_audit' AND p.proname = 'record_schema_rollback'
                  AND x.grantee NOT IN (p.proowner, 'brandpilot_migrator'::regrole)) THEN
      RAISE EXCEPTION 'security_self_check_failed: bp_audit.record_schema_rollback (owner brandpilot_audit_owner) is executable by another role' USING ERRCODE = 'BP901';
    END IF;
  END IF;

  -- 13. D-5 (spec section 2.14.6, N4): every SECURITY DEFINER function, whatever its owner, that a bound session can
  --     reach (brandpilot_worker, and every role a non-superuser worker login can reach) is on the allowlist and
  --     refers to the execution context.
  FOR r IN
    WITH bound_roles AS (
      SELECT 'brandpilot_worker'::name AS rolname
      UNION
      SELECT g.rolname
        FROM pg_roles l
        JOIN pg_roles g ON pg_has_role(l.oid, g.oid, 'MEMBER')
       WHERE l.rolcanlogin AND NOT l.rolsuper AND pg_has_role(l.oid, 'brandpilot_worker', 'MEMBER'))
    SELECT DISTINCT p.oid::regprocedure AS fn
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE p.prosecdef
      AND n.nspname NOT IN ('pg_catalog', 'information_schema')
      AND EXISTS (SELECT 1 FROM bound_roles b WHERE has_function_privilege(b.rolname, p.oid, 'EXECUTE'))
      AND (p.oid::regprocedure::text NOT IN (
            'claim_publish_job(uuid,text,integer)', 'claim_reconcile_job(uuid,text,integer)',
            'claim_job(text,text,integer)', 'bind_publish_job(uuid,text)', 'bind_job(text,text)',
            'lease_due_publish_jobs(integer,text,integer)', 'sweep_expired_job_leases(integer)',
            'due_reconcile_job_ids(integer)', 'resolve_connected_account(text,text)', 'bp_bound_tenant()',
            'bp_worker_context()', 'record_reconcile_event(uuid,text,text,timestamp with time zone,uuid,jsonb)',
            'record_late_published(uuid,text,text)', 'resolve_session(bytea)', 'memberships_for_user(uuid)',
            'resolve_user_by_email_hash(bytea)', 'resolve_invitation(bytea)', 'resolve_external_link(bytea)',
            'operator_locate_publish_job(uuid)',
            'resolve_unknown_publish_job(uuid,integer,uuid,text,text,text)',
            'cancel_unknown_publish_job(uuid,integer,uuid,text)', 'operator_release_quarantined_job(uuid,text,text)',
            'operator_cancel_publish_job(uuid,text,text)')
           OR (p.proname NOT IN ('bp_bound_tenant', 'bp_worker_context')
               AND p.prosrc !~ '(worker_execution_contexts|bp_worker_context|bp_claim_begin|bp_assert_worker_context)'))
  LOOP
    RAISE EXCEPTION 'security_self_check_failed: a bound session can execute %, which is not on the execution-context allowlist', r.fn
      USING ERRCODE = 'BP901';
  END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- 16.5 Triggers (spec section 2.7)
-- ----------------------------------------------------------------------------
CREATE TRIGGER publish_jobs_transition_guard BEFORE INSERT OR UPDATE ON publish_jobs
  FOR EACH ROW EXECUTE FUNCTION publish_jobs_transition_guard();
CREATE CONSTRAINT TRIGGER publish_jobs_sending_has_intent AFTER UPDATE ON publish_jobs
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW WHEN (NEW.state = 'sending' AND OLD.state <> 'sending')
  EXECUTE FUNCTION publish_jobs_sending_has_intent();
CREATE TRIGGER publish_jobs_tenant_mismatch_watch AFTER UPDATE ON publish_jobs
  FOR EACH ROW WHEN ((OLD.state IS DISTINCT FROM NEW.state OR OLD.last_error IS DISTINCT FROM NEW.last_error)
                     AND ((OLD.last_error ->> 'code') = 'tenant_mismatch' OR (NEW.last_error ->> 'code') = 'tenant_mismatch'))
  EXECUTE FUNCTION publish_jobs_tenant_mismatch_watch();
CREATE TRIGGER publish_attempts_guard BEFORE INSERT OR UPDATE ON publish_attempts
  FOR EACH ROW EXECUTE FUNCTION publish_attempts_guard();
CREATE TRIGGER publish_attempts_set_call_lease AFTER INSERT ON publish_attempts
  FOR EACH ROW EXECUTE FUNCTION publish_attempts_set_call_lease();
CREATE TRIGGER publish_attempts_no_delete BEFORE DELETE ON publish_attempts
  FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER publish_attempts_no_truncate BEFORE TRUNCATE ON publish_attempts
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER reconciliation_events_no_mutation BEFORE UPDATE OR DELETE ON reconciliation_events
  FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER reconciliation_events_no_truncate BEFORE TRUNCATE ON reconciliation_events
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER platform_posts_guard BEFORE INSERT OR UPDATE ON platform_posts
  FOR EACH ROW EXECUTE FUNCTION platform_posts_guard();
CREATE TRIGGER audit_events_authz BEFORE INSERT ON audit_events
  FOR EACH ROW EXECUTE FUNCTION audit_events_authz();
CREATE TRIGGER approval_events_authz BEFORE INSERT ON approval_events
  FOR EACH ROW EXECUTE FUNCTION approval_events_authz();
CREATE TRIGGER approval_events_no_truncate BEFORE TRUNCATE ON approval_events
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER approval_requests_guard BEFORE UPDATE ON approval_requests
  FOR EACH ROW EXECUTE FUNCTION approval_requests_guard();
CREATE TRIGGER jobs_transition_guard BEFORE INSERT OR UPDATE ON jobs
  FOR EACH ROW EXECUTE FUNCTION jobs_transition_guard();

-- ----------------------------------------------------------------------------
-- 16.6 Ownership. ALTER ... OWNER TO needs the new owner to hold CREATE on the schema (PostgreSQL 15+, finding
--      F-2), so it is granted for these statements only and revoked straight after.
-- ----------------------------------------------------------------------------
GRANT CREATE ON SCHEMA public TO brandpilot_lookup, brandpilot_guard;
ALTER TABLE worker_execution_contexts OWNER TO brandpilot_lookup;
ALTER FUNCTION bp_bound_tenant() OWNER TO brandpilot_lookup;
ALTER FUNCTION bp_worker_context() OWNER TO brandpilot_lookup;
ALTER FUNCTION bp_claim_begin(boolean, integer) OWNER TO brandpilot_lookup;
ALTER FUNCTION bind_publish_job(uuid, text) OWNER TO brandpilot_lookup;
ALTER FUNCTION bind_job(text, text) OWNER TO brandpilot_lookup;
ALTER FUNCTION claim_publish_job(uuid, text, integer) OWNER TO brandpilot_lookup;
ALTER FUNCTION claim_reconcile_job(uuid, text, integer) OWNER TO brandpilot_lookup;
ALTER FUNCTION claim_job(text, text, integer) OWNER TO brandpilot_lookup;
ALTER FUNCTION sweep_expired_job_leases(integer) OWNER TO brandpilot_lookup;
ALTER FUNCTION due_reconcile_job_ids(integer) OWNER TO brandpilot_lookup;
ALTER FUNCTION operator_locate_publish_job(uuid) OWNER TO brandpilot_lookup;
ALTER FUNCTION publish_jobs_tenant_mismatch_watch() OWNER TO brandpilot_guard;
ALTER FUNCTION publish_attempts_set_call_lease() OWNER TO brandpilot_guard;
ALTER FUNCTION resolve_unknown_publish_job(uuid, integer, uuid, text, text, text) OWNER TO brandpilot_guard;
ALTER FUNCTION cancel_unknown_publish_job(uuid, integer, uuid, text) OWNER TO brandpilot_guard;
ALTER FUNCTION record_reconcile_event(uuid, text, text, timestamptz, uuid, jsonb) OWNER TO brandpilot_guard;
ALTER FUNCTION record_late_published(uuid, text, text) OWNER TO brandpilot_guard;
ALTER FUNCTION operator_release_quarantined_job(uuid, text, text) OWNER TO brandpilot_guard;
ALTER FUNCTION operator_cancel_publish_job(uuid, text, text) OWNER TO brandpilot_guard;
REVOKE CREATE ON SCHEMA public FROM brandpilot_lookup, brandpilot_guard;

-- ----------------------------------------------------------------------------
-- 16.7 Grants (spec section 2.9). Table-level UPDATE becomes column-level; DELETE goes from history tables.
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  -- TEMPORARY comes from PUBLIC by default, so it is revoked there (finding F-3).
  EXECUTE format('REVOKE TEMPORARY ON DATABASE %I FROM PUBLIC', current_database());
END $$;

GRANT USAGE ON SCHEMA public TO brandpilot_operator;

REVOKE UPDATE, DELETE ON publish_jobs FROM brandpilot_app, brandpilot_worker;
GRANT UPDATE (state, version, next_attempt_at, last_error, policy_decision_id, assisted_task_id, platform_post_id)
  ON publish_jobs TO brandpilot_app;
GRANT UPDATE (state, version, attempt_count, next_attempt_at, last_error, policy_decision_id, assisted_task_id,
              platform_post_id)
  ON publish_jobs TO brandpilot_worker;
GRANT SELECT ON publish_jobs TO brandpilot_guard;
GRANT UPDATE (state, version, last_error, lease_owner, lease_until, next_attempt_at, platform_post_id)
  ON publish_jobs TO brandpilot_guard;

REVOKE INSERT, UPDATE, DELETE ON publish_attempts FROM brandpilot_app;
REVOKE UPDATE, DELETE ON publish_attempts FROM brandpilot_worker;
GRANT UPDATE (status, error_class, platform_code, finished_at, request_fingerprint) ON publish_attempts TO brandpilot_worker;
GRANT SELECT ON publish_attempts TO brandpilot_guard;
GRANT UPDATE (status, finished_at) ON publish_attempts TO brandpilot_guard;

REVOKE UPDATE, DELETE ON platform_posts FROM brandpilot_app, brandpilot_worker;
GRANT UPDATE (state, last_reconciled_at, platform_url, platform_post_ref) ON platform_posts TO brandpilot_worker;
GRANT SELECT, INSERT ON platform_posts TO brandpilot_guard;
GRANT UPDATE (platform_post_ref) ON platform_posts TO brandpilot_guard;

REVOKE INSERT, UPDATE, DELETE ON reconciliation_events FROM brandpilot_app, brandpilot_worker;
GRANT SELECT, INSERT ON reconciliation_events TO brandpilot_guard;

GRANT SELECT, INSERT ON audit_events TO brandpilot_guard;

REVOKE UPDATE, DELETE ON approval_requests FROM brandpilot_app;
REVOKE INSERT, UPDATE, DELETE ON approval_requests FROM brandpilot_worker;
GRANT UPDATE (status, reviewers, decided_at, decided_by, policy_decision_id, version) ON approval_requests TO brandpilot_app;

REVOKE INSERT ON approval_events FROM brandpilot_worker;

REVOKE UPDATE, DELETE ON escalation_events FROM brandpilot_app, brandpilot_worker;
GRANT UPDATE (state, resolved_at, resolved_by) ON escalation_events TO brandpilot_app, brandpilot_worker;
GRANT SELECT, INSERT ON escalation_events TO brandpilot_guard;
GRANT UPDATE (state, resolved_at, resolved_by) ON escalation_events TO brandpilot_guard;

REVOKE UPDATE ON jobs FROM brandpilot_app, brandpilot_worker;
GRANT UPDATE (state, version, error, finished_at) ON jobs TO brandpilot_app;
GRANT UPDATE (state, version, progress_done, progress_total, result, error, finished_at, lease_owner, lease_until,
              next_attempt_at)
  ON jobs TO brandpilot_worker;

GRANT INSERT ON outbox_events TO brandpilot_guard;
GRANT SELECT ON memberships, users TO brandpilot_guard;
GRANT USAGE ON SEQUENCE audit_events_seq_seq, outbox_events_id_seq TO brandpilot_guard;

REVOKE UPDATE ON publish_jobs FROM brandpilot_lookup;
GRANT UPDATE (lease_owner, lease_until, state, version, updated_at) ON publish_jobs TO brandpilot_lookup;
GRANT SELECT ON jobs TO brandpilot_lookup;
GRANT UPDATE (lease_owner, lease_until, state, version, started_at, finished_at, error) ON jobs TO brandpilot_lookup;

-- Function privileges. Definer functions are never executable by PUBLIC (self-check item 3).
REVOKE ALL ON FUNCTION claim_publish_job(uuid, text, integer), claim_reconcile_job(uuid, text, integer),
  claim_job(text, text, integer), sweep_expired_job_leases(integer), due_reconcile_job_ids(integer),
  operator_locate_publish_job(uuid), publish_jobs_tenant_mismatch_watch(), publish_attempts_set_call_lease(),
  resolve_unknown_publish_job(uuid, integer, uuid, text, text, text), cancel_unknown_publish_job(uuid, integer, uuid, text),
  record_reconcile_event(uuid, text, text, timestamptz, uuid, jsonb), record_late_published(uuid, text, text),
  operator_release_quarantined_job(uuid, text, text), operator_cancel_publish_job(uuid, text, text),
  security_self_check(), bp_bound_tenant(), bp_worker_context(), bp_claim_begin(boolean, integer),
  bind_publish_job(uuid, text), bind_job(text, text)
  FROM PUBLIC;
-- D-5: every role whose queries meet the RLS policies may evaluate app_tenant_id(); it shows a session only its own
-- transaction's context. bp_claim_begin is called only by the lookup-owned functions.
GRANT EXECUTE ON FUNCTION bp_bound_tenant()
  TO brandpilot_app, brandpilot_worker, brandpilot_guard, brandpilot_operator, brandpilot_migrator;
GRANT EXECUTE ON FUNCTION bp_worker_context() TO brandpilot_worker, brandpilot_guard;
GRANT EXECUTE ON FUNCTION bind_publish_job(uuid, text), bind_job(text, text) TO brandpilot_worker;
REVOKE EXECUTE ON FUNCTION lease_due_publish_jobs(integer, text, integer) FROM brandpilot_app;
-- D-5 (spec section 2.14.4, F3): API-only lookups bypass RLS and ignore the execution context; the worker has none.
REVOKE EXECUTE ON FUNCTION resolve_session(bytea), memberships_for_user(uuid), resolve_user_by_email_hash(bytea),
  resolve_invitation(bytea), resolve_external_link(bytea) FROM brandpilot_worker;
GRANT EXECUTE ON FUNCTION claim_publish_job(uuid, text, integer), claim_reconcile_job(uuid, text, integer),
  claim_job(text, text, integer), sweep_expired_job_leases(integer), due_reconcile_job_ids(integer),
  record_reconcile_event(uuid, text, text, timestamptz, uuid, jsonb), record_late_published(uuid, text, text)
  TO brandpilot_worker;
GRANT EXECUTE ON FUNCTION resolve_unknown_publish_job(uuid, integer, uuid, text, text, text),
  cancel_unknown_publish_job(uuid, integer, uuid, text)
  TO brandpilot_app;
GRANT EXECUTE ON FUNCTION operator_locate_publish_job(uuid), operator_release_quarantined_job(uuid, text, text),
  operator_cancel_publish_job(uuid, text, text)
  TO brandpilot_operator;

SELECT security_self_check();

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
