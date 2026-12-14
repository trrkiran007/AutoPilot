-- =============================================================================
-- 0002_schema_b15.down.sql: reverse BP-SCHEMA-B15 (spec SCHEMA-B15-SPEC.md section 5.5)
-- For disaster recovery before the first pilot tenant only. From then on the policy is forward-only (D-7), and
-- running this file on a production database needs a bp-security sign-off.
-- Default mode refuses (BP900) when data written by the new schema would be lost or misrepresented.
-- SET brandpilot.b15_down_mode = 'map' maps quarantined jobs to failed_terminal and tenant_mismatch escalations to
-- dead_letter, writing one audit row schema.b15_down_mapped per mapped job. Future-scheduled or leased running
-- jobs rows are refused in every mode. The roles brandpilot_guard and brandpilot_operator are left in place.
-- Decision D-7 is enforced here (security review F-3, round 2 R2-1): when tenant data exists, down refuses in
-- EVERY mode unless brandpilot.b15_down_ack = 'reopens-security-gaps:<database name>' is set, because it re-opens
-- the gaps this migration closes. Map mode only says how quarantined rows are mapped; it is not that acknowledgement.
-- Decision D-7 owner condition (spec section 2.13): every down that passes the pre-flight first writes one permanent
-- row to bp_audit.schema_rollback_events (0001a), before it removes any protection, so the row exists if and only
-- if the down commits. A persisted acknowledgement (ALTER ROLE / DATABASE ... SET) is refused.
-- =============================================================================
SET lock_timeout = '5s';
SET statement_timeout = '15min';

BEGIN;
SET LOCAL idle_in_transaction_session_timeout = '0';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_attribute
                  WHERE attrelid = 'public.publish_attempts'::regclass AND attname = 'call_deadline_at'
                    AND NOT attisdropped) THEN
    RAISE EXCEPTION 'down_refused: 0002_schema_b15 is not applied' USING ERRCODE = 'BP900';
  END IF;
END $$;

-- Step 0 (spec section 2.13.4): the audit exists, the caller is not an application role, and the acknowledgement,
-- if any, is not a stored default.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                  WHERE n.nspname = 'bp_audit' AND p.proname = 'record_schema_rollback'
                    AND pg_get_userbyid(p.proowner) = 'brandpilot_audit_owner') THEN
    RAISE EXCEPTION 'down_refused: rollback_audit_missing: apply db/migrations/0001a_rollback_audit.up.sql first'
      USING ERRCODE = 'BP900';
  END IF;
  IF pg_has_role(session_user, 'brandpilot_app', 'MEMBER') OR pg_has_role(session_user, 'brandpilot_worker', 'MEMBER')
     OR pg_has_role(session_user, 'brandpilot_operator', 'MEMBER') THEN
    RAISE EXCEPTION 'down_refused: rollback not authorised for session user %', session_user USING ERRCODE = 'BP900';
  END IF;
  -- pg_settings does not list placeholder settings; stored defaults are read from pg_db_role_setting.
  IF EXISTS (SELECT 1 FROM pg_db_role_setting d, unnest(d.setconfig) c
                 WHERE c LIKE 'brandpilot.b15\_down\_ack=%'
                   AND d.setdatabase IN (0, (SELECT oid FROM pg_database WHERE datname = current_database()))) THEN
    RAISE EXCEPTION 'down_refused: acknowledgement persisted as a role or database default; it must be set in the session that runs down'
      USING ERRCODE = 'BP900';
  END IF;
END $$;

-- The migrator is subject to forced RLS; unforce the tables it reads or writes while it holds their locks.
-- Step 5 forces them again before commit.
ALTER TABLE publish_jobs NO FORCE ROW LEVEL SECURITY;
ALTER TABLE escalation_events NO FORCE ROW LEVEL SECURITY;
ALTER TABLE jobs NO FORCE ROW LEVEL SECURITY;
ALTER TABLE audit_events NO FORCE ROW LEVEL SECURITY;
ALTER TABLE tenants NO FORCE ROW LEVEL SECURITY;
ALTER TABLE publish_attempts NO FORCE ROW LEVEL SECURITY;

-- Step 1: pre-flight.
DO $$
DECLARE
  v_mode text := coalesce(nullif(current_setting('brandpilot.b15_down_mode', true), ''), 'refuse');
  v_n    bigint;
BEGIN
  IF v_mode NOT IN ('refuse', 'map') THEN
    RAISE EXCEPTION 'invalid argument: brandpilot.b15_down_mode must be refuse or map' USING ERRCODE = '22023';
  END IF;
  IF v_mode = 'refuse' THEN
    SELECT count(*) INTO v_n FROM publish_jobs WHERE state = 'quarantined';
    IF v_n > 0 THEN
      RAISE EXCEPTION 'down_refused: publish_jobs has % quarantined row(s), which the default mode cannot keep (map mode is described in SCHEMA-B15-SPEC.md section 5.5)', v_n
        USING ERRCODE = 'BP900';
    END IF;
    SELECT count(*) INTO v_n FROM escalation_events WHERE reason_code = 'tenant_mismatch';
    IF v_n > 0 THEN
      RAISE EXCEPTION 'down_refused: escalation_events has % tenant_mismatch row(s), which the default mode cannot keep (map mode is described in SCHEMA-B15-SPEC.md section 5.5)', v_n
        USING ERRCODE = 'BP900';
    END IF;
  END IF;
  SELECT count(*) INTO v_n FROM jobs
   WHERE state = 'queued' AND (scheduled_for > now() OR next_attempt_at > now());
  IF v_n > 0 THEN
    RAISE EXCEPTION 'down_refused: jobs has % queued row(s) scheduled in the future', v_n USING ERRCODE = 'BP900';
  END IF;
  SELECT count(*) INTO v_n FROM jobs WHERE state = 'running' AND lease_owner IS NOT NULL;
  IF v_n > 0 THEN
    RAISE EXCEPTION 'down_refused: jobs has % running row(s) holding a lease', v_n USING ERRCODE = 'BP900';
  END IF;
  -- D-7: forward-only once tenant data exists.
  SELECT (SELECT count(*) FROM tenants) + (SELECT count(*) FROM publish_attempts) INTO v_n;
  IF v_n > 0 THEN
    IF coalesce(current_setting('brandpilot.b15_down_ack', true), '') <> 'reopens-security-gaps:' || current_database() THEN
      RAISE EXCEPTION 'down_refused: tenant data exists (% tenants and attempts) and policy D-7 is forward-only. Down would re-open: G-B15-1 (no by-ID claims), G-B15-2 and G-B15-4 (no tenant_mismatch reason or quarantine), G-B15-3 (no publish.video key), G-B15-5 (sweep ignores scheduled_for), G-B15-6 (unpinned search_path), G-B15-7 (TEMPORARY for PUBLIC, broad lookup UPDATE, worker DELETE on attempts), G-B15-9 (no jobs lease), G-B15-10 (mutable attempts and reconciliation rows), G-B15-11 (no per-attempt deadline), G-B15-12 and G-B15-14 (no state-machine or tenant-mismatch guard), G-B15-13 (no unknown-outcome cancel), L-1 (forgeable re-send authorisation), L-2 to L-4 (unguarded resolution, late Published and cancel), and PR #3 F-1 and F-2 (forgeable tenant_mismatch, worker-written leases). Running it needs bp-security sign-off (SCHEMA-B15-SPEC.md section 5.5).', v_n
        USING ERRCODE = 'BP900';
    END IF;
    RAISE WARNING 'BP_SECURITY_ALERT b15_down_with_tenant_data: re-opening G-B15-1 to G-B15-7, G-B15-9 to G-B15-14, L-1 to L-4 and PR #3 F-1 and F-2 on database % (mode %)', current_database(), v_mode;
  END IF;
  -- Step 1b (D-7): the permanent record, before any protection is removed.
  PERFORM bp_audit.record_schema_rollback(v_mode, jsonb_build_object(
    'tenants', (SELECT count(*) FROM tenants),
    'publish_attempts', (SELECT count(*) FROM publish_attempts),
    'quarantined_jobs', (SELECT count(*) FROM publish_jobs WHERE state = 'quarantined'),
    'tenant_mismatch_escalations', (SELECT count(*) FROM escalation_events WHERE reason_code = 'tenant_mismatch')));
END $$;

-- Step 4a: triggers first, so that the guards do not block the mapping.
DROP TRIGGER publish_jobs_transition_guard ON publish_jobs;
DROP TRIGGER publish_jobs_sending_has_intent ON publish_jobs;
DROP TRIGGER publish_jobs_tenant_mismatch_watch ON publish_jobs;
DROP TRIGGER publish_attempts_guard ON publish_attempts;
DROP TRIGGER publish_attempts_set_call_lease ON publish_attempts;
DROP TRIGGER publish_attempts_no_delete ON publish_attempts;
DROP TRIGGER publish_attempts_no_truncate ON publish_attempts;
DROP TRIGGER reconciliation_events_no_mutation ON reconciliation_events;
DROP TRIGGER reconciliation_events_no_truncate ON reconciliation_events;
DROP TRIGGER platform_posts_guard ON platform_posts;
DROP TRIGGER audit_events_authz ON audit_events;
DROP TRIGGER approval_events_authz ON approval_events;
DROP TRIGGER approval_events_no_truncate ON approval_events;
DROP TRIGGER approval_requests_guard ON approval_requests;
DROP TRIGGER jobs_transition_guard ON jobs;

-- Step 2: map mode. In refuse mode no row matches (step 1).
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN SELECT * FROM publish_jobs WHERE state = 'quarantined' ORDER BY created_at, id LOOP
    INSERT INTO audit_events (tenant_id, workspace_id, event_type, actor_kind, actor_ref, entity_type, entity_id,
                              summary, detail)
    VALUES (r.tenant_id, r.workspace_id, 'schema.b15_down_mapped', 'system', NULL, 'publish_job', r.id,
            'Schema rollback mapped a quarantined job to failed_terminal',
            jsonb_build_object('original_state', r.state, 'new_state', 'failed_terminal', 'last_error', r.last_error,
                               'version', r.version,
                               'mapped_escalation_ids',
                               coalesce((SELECT jsonb_agg(e.id ORDER BY e.id) FROM escalation_events e
                                          WHERE e.tenant_id = r.tenant_id AND e.subject_type = 'publish_job'
                                            AND e.subject_id = r.id AND e.reason_code = 'tenant_mismatch'),
                                        '[]'::jsonb),
                               'db_session_user', session_user));
    UPDATE publish_jobs SET state = 'failed_terminal', version = version + 1 WHERE id = r.id;
  END LOOP;
  UPDATE escalation_events SET reason_code = 'dead_letter' WHERE reason_code = 'tenant_mismatch';
END $$;

-- Step 4b: functions (the trigger functions, guard functions and lookup functions added by up).
DROP FUNCTION publish_jobs_transition_guard();
DROP FUNCTION publish_jobs_sending_has_intent();
DROP FUNCTION publish_jobs_tenant_mismatch_watch();
DROP FUNCTION publish_attempts_guard();
DROP FUNCTION publish_attempts_set_call_lease();
DROP FUNCTION platform_posts_guard();
DROP FUNCTION audit_events_authz();
DROP FUNCTION approval_events_authz();
DROP FUNCTION approval_requests_guard();
DROP FUNCTION jobs_transition_guard();
DROP FUNCTION claim_publish_job(uuid, text, integer);
DROP FUNCTION claim_reconcile_job(uuid, text, integer);
DROP FUNCTION claim_job(text, text, integer);
DROP FUNCTION sweep_expired_job_leases(integer);
DROP FUNCTION due_reconcile_job_ids(integer);
DROP FUNCTION operator_locate_publish_job(uuid);
DROP FUNCTION resolve_unknown_publish_job(uuid, integer, uuid, text, text, text);
DROP FUNCTION cancel_unknown_publish_job(uuid, integer, uuid, text);
DROP FUNCTION record_reconcile_event(uuid, text, text, timestamptz, uuid, jsonb);
DROP FUNCTION record_late_published(uuid, text, text);
DROP FUNCTION operator_release_quarantined_job(uuid, text, text);
DROP FUNCTION operator_cancel_publish_job(uuid, text, text);
DROP FUNCTION security_self_check();
DROP FUNCTION bind_publish_job(uuid, text);
DROP FUNCTION bind_job(text, text);
DROP FUNCTION bp_claim_begin(boolean, integer);
DROP FUNCTION bp_assert_worker_context(uuid, text);
DROP FUNCTION bp_worker_context();
CREATE OR REPLACE FUNCTION app_tenant_id() RETURNS uuid
LANGUAGE sql STABLE
AS $$ SELECT NULLIF(current_setting('app.tenant_id', true), '')::uuid $$;
COMMENT ON FUNCTION app_tenant_id() IS 'Tenant context for RLS. Set per transaction with SET LOCAL app.tenant_id.';
DROP FUNCTION bp_bound_tenant();
DROP FUNCTION bp_is_worker_session();
DROP FUNCTION bp_lease_digest(text);
DROP TABLE worker_execution_contexts;
ALTER FUNCTION forbid_mutation() RESET search_path;
ALTER FUNCTION chain_append_only_row() RESET search_path;
ALTER FUNCTION touch_updated_at() RESET search_path;
ALTER FUNCTION media_assets_lock_provenance() RESET search_path;
ALTER FUNCTION chain_policy_decision_row() RESET search_path;

-- Step 4c: indexes, constraints and columns.
DROP INDEX publish_jobs_reconcile_due_idx;
DROP INDEX jobs_due_idx;
DROP INDEX jobs_running_lease_idx;

ALTER TABLE capability_snapshots DROP CONSTRAINT capability_snapshots_keys_ck;
ALTER TABLE jobs DROP CONSTRAINT jobs_lease_ck;
ALTER TABLE publish_attempts DROP CONSTRAINT publish_attempts_call_deadline_ck;
ALTER TABLE publish_attempts DROP CONSTRAINT IF EXISTS publish_attempts_call_deadline_nn_ck;

ALTER TABLE publish_jobs ADD CONSTRAINT publish_jobs_state_check CHECK (state IN (
                          'queued', 'paused', 'held', 'rate_limited', 'needs_reauth', 'sending', 'reconciling',
                          'published', 'failed_retryable', 'failed_terminal', 'unknown_needs_review',
                          'assisted_pending', 'cancelled'));
ALTER TABLE publish_jobs DROP CONSTRAINT publish_jobs_state_ck;
ALTER TABLE escalation_events ADD CONSTRAINT escalation_events_reason_code_check
  CHECK (reason_code IN ('dead_letter', 'capability_blocked', 'budget_exhausted',
                         'quality_escalate', 'override_rate_alarm', 'unknown_outcome'));
ALTER TABLE escalation_events DROP CONSTRAINT escalation_events_reason_code_ck;

ALTER TABLE jobs
  DROP COLUMN lease_owner,
  DROP COLUMN lease_until,
  DROP COLUMN next_attempt_at,
  DROP COLUMN scheduled_for;
ALTER TABLE publish_attempts DROP COLUMN call_deadline_at;

DROP FUNCTION bp_capability_keys_known(jsonb);
DROP FUNCTION bp_publish_propagation_delay();
DROP FUNCTION bp_caller_class();

-- Step 4d: the seven baseline definer functions, textually identical to 0001_baseline.sql section 9.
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

-- Step 4e: grants. Column-level grants first (named one by one), then every table, sequence and schema privilege
-- of the BrandPilot roles, then the baseline's grant statements again, so the ACLs match the baseline's order.
REVOKE UPDATE (state, version, next_attempt_at, last_error, policy_decision_id, assisted_task_id, platform_post_id)
  ON publish_jobs FROM brandpilot_app;
REVOKE UPDATE (state, version, attempt_count, next_attempt_at, last_error, policy_decision_id, assisted_task_id,
               platform_post_id)
  ON publish_jobs FROM brandpilot_worker;
REVOKE UPDATE (state, version, last_error, lease_owner, lease_until, next_attempt_at, platform_post_id)
  ON publish_jobs FROM brandpilot_guard;
REVOKE UPDATE (lease_owner, lease_until, state, version, updated_at) ON publish_jobs FROM brandpilot_lookup;
REVOKE UPDATE (status, error_class, platform_code, finished_at, request_fingerprint) ON publish_attempts
  FROM brandpilot_worker;
REVOKE UPDATE (status, finished_at) ON publish_attempts FROM brandpilot_guard;
REVOKE UPDATE (state, last_reconciled_at, platform_url, platform_post_ref) ON platform_posts FROM brandpilot_worker;
REVOKE UPDATE (platform_post_ref) ON platform_posts FROM brandpilot_guard;
REVOKE UPDATE (status, reviewers, decided_at, decided_by, policy_decision_id, version) ON approval_requests
  FROM brandpilot_app;
REVOKE UPDATE (state, resolved_at, resolved_by) ON escalation_events
  FROM brandpilot_app, brandpilot_worker, brandpilot_guard;
REVOKE UPDATE (state, version, error, finished_at) ON jobs FROM brandpilot_app;
REVOKE UPDATE (state, version, progress_done, progress_total, result, error, finished_at)
  ON jobs FROM brandpilot_worker;
REVOKE UPDATE (state, version, started_at, finished_at, error) ON jobs FROM brandpilot_lookup;

REVOKE ALL ON ALL TABLES IN SCHEMA public
  FROM brandpilot_app, brandpilot_worker, brandpilot_lookup, brandpilot_guard, brandpilot_operator;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public
  FROM brandpilot_app, brandpilot_worker, brandpilot_lookup, brandpilot_guard, brandpilot_operator;
REVOKE ALL ON SCHEMA public FROM brandpilot_guard, brandpilot_operator;
REVOKE ALL ON FUNCTION resolve_user_by_email_hash(bytea), resolve_session(bytea),
  memberships_for_user(uuid), resolve_connected_account(text, text), resolve_invitation(bytea),
  resolve_external_link(bytea), lease_due_publish_jobs(integer, text, integer)
  FROM brandpilot_app, brandpilot_worker, brandpilot_guard, brandpilot_operator;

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

REVOKE ALL ON FUNCTION resolve_user_by_email_hash(bytea), resolve_session(bytea),
  memberships_for_user(uuid), resolve_connected_account(text, text), resolve_invitation(bytea),
  resolve_external_link(bytea), lease_due_publish_jobs(integer, text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION resolve_user_by_email_hash(bytea), resolve_session(bytea),
  memberships_for_user(uuid), resolve_connected_account(text, text), resolve_invitation(bytea),
  resolve_external_link(bytea), lease_due_publish_jobs(integer, text, integer) TO brandpilot_app, brandpilot_worker;


DO $$
BEGIN
  EXECUTE format('GRANT TEMPORARY ON DATABASE %I TO PUBLIC', current_database());
END $$;

-- Step 5: force RLS again and run the baseline's only self-check.
ALTER TABLE publish_jobs FORCE ROW LEVEL SECURITY;
ALTER TABLE escalation_events FORCE ROW LEVEL SECURITY;
ALTER TABLE jobs FORCE ROW LEVEL SECURITY;
ALTER TABLE audit_events FORCE ROW LEVEL SECURITY;
ALTER TABLE tenants FORCE ROW LEVEL SECURITY;
ALTER TABLE publish_attempts FORCE ROW LEVEL SECURITY;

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


DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
              WHERE n.nspname = 'public'
                AND pg_get_userbyid(p.proowner) IN ('brandpilot_guard', 'brandpilot_operator')) THEN
    RAISE EXCEPTION 'down check failed: a guard or operator role still owns a function' USING ERRCODE = 'BP900';
  END IF;
END $$;

COMMIT;
