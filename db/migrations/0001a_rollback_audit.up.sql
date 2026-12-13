-- =============================================================================
-- 0001a_rollback_audit.up.sql: permanent rollback audit (BP-SCHEMA-B15, decision D-7 owner condition)
-- Spec: docs/03-build-pack/SCHEMA-B15-SPEC.md section 2.13. Forward-only: there is no down file, and no later
-- down migration alters, drops or revokes anything it creates. Apply after 0001_baseline.sql. 0002_schema_b15's
-- down refuses without it. Run it as a superuser (it refuses otherwise): no role, the migrator included, may be a
-- member of brandpilot_audit_owner (spec section 2.14.1). This file is the contract for schema bp_audit;
-- contracts/schema.sql, which the migrator loads, does not include it.
-- =============================================================================
SET lock_timeout = '5s';

BEGIN;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'bp_audit') THEN
    RAISE EXCEPTION 'down_refused: 0001a already applied' USING ERRCODE = 'BP900';
  END IF;
  IF NOT (SELECT r.rolsuper FROM pg_roles r WHERE r.rolname = current_user) THEN
    RAISE EXCEPTION 'down_refused: 0001a must be installed by a superuser (spec section 2.14.1)' USING ERRCODE = 'BP900';
  END IF;
END $$;

-- Owner of the permanent rollback audit (spec sections 2.13 and 2.14.1). NOLOGIN, and no role is a member of it,
-- the migrator included. Installed by a superuser: a non-superuser that creates a role keeps ADMIN on it.
DO $$
DECLARE
  m record;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'brandpilot_audit_owner') THEN
    CREATE ROLE brandpilot_audit_owner NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOINHERIT;
  END IF;
  ALTER ROLE brandpilot_audit_owner NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOINHERIT;
  -- Remove every existing membership, whoever granted it.
  FOR m IN SELECT pg_get_userbyid(a.member) AS member, pg_get_userbyid(a.grantor) AS grantor
             FROM pg_auth_members a WHERE a.roleid = 'brandpilot_audit_owner'::regrole LOOP
    EXECUTE format('REVOKE brandpilot_audit_owner FROM %I GRANTED BY %I CASCADE', m.member, m.grantor);
  END LOOP;
END $$;

CREATE SCHEMA bp_audit AUTHORIZATION brandpilot_audit_owner;
SET ROLE brandpilot_audit_owner;
REVOKE ALL ON SCHEMA bp_audit FROM PUBLIC;

CREATE TABLE bp_audit.schema_rollback_events (
  id                          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  recorded_at                 timestamptz NOT NULL,
  txn_started_at              timestamptz NOT NULL,
  xact_id                     xid8 NOT NULL,
  migration                   text NOT NULL CHECK (migration = '0002_schema_b15'),
  database_name               text NOT NULL,
  session_user_name           text NOT NULL,
  current_user_name           text NOT NULL,
  backend_pid                 integer NOT NULL,
  client_addr                 inet,
  application_name            text,
  mode                        text NOT NULL CHECK (mode IN ('refuse', 'map')),
  acknowledged                boolean NOT NULL,
  ack_value                   text,
  ack_source                  text,
  tenant_count                bigint NOT NULL CHECK (tenant_count >= 0),
  publish_attempt_count       bigint NOT NULL CHECK (publish_attempt_count >= 0),
  quarantined_jobs            bigint NOT NULL CHECK (quarantined_jobs >= 0),
  tenant_mismatch_escalations bigint NOT NULL CHECK (tenant_mismatch_escalations >= 0),
  -- OIDs of the 0002 objects present when the writer ran; all must be gone at commit (spec section 2.14.6, N1).
  b15_objects                 jsonb NOT NULL,
  CONSTRAINT schema_rollback_events_ack_ck CHECK (acknowledged = (ack_value IS NOT NULL)),
  CONSTRAINT schema_rollback_events_xact_uq UNIQUE (xact_id)
);
REVOKE ALL ON bp_audit.schema_rollback_events FROM PUBLIC;

-- Insert-only: no UPDATE, DELETE or TRUNCATE, whoever holds the privilege (BP008).
CREATE FUNCTION bp_audit.forbid_rollback_audit_change() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, bp_audit, pg_temp
AS $$
BEGIN
  RAISE EXCEPTION 'rollback_audit_immutable: % is not permitted on the rollback audit', TG_OP USING ERRCODE = 'BP008';
END $$;
REVOKE ALL ON FUNCTION bp_audit.forbid_rollback_audit_change() FROM PUBLIC;
CREATE TRIGGER schema_rollback_events_immutable BEFORE UPDATE OR DELETE ON bp_audit.schema_rollback_events
  FOR EACH ROW EXECUTE FUNCTION bp_audit.forbid_rollback_audit_change();
CREATE TRIGGER schema_rollback_events_no_truncate BEFORE TRUNCATE ON bp_audit.schema_rollback_events
  FOR EACH STATEMENT EXECUTE FUNCTION bp_audit.forbid_rollback_audit_change();

-- A record commits only if every 0002 object it recorded was removed in its transaction (spec sections 2.14.2 and
-- 2.14.6, N1). Objects are compared by OID, so a rename does not count as a removal.
CREATE FUNCTION bp_audit.require_completed_down() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, bp_audit, pg_temp
AS $$
DECLARE
  o jsonb := NEW.b15_objects;
BEGIN
  IF EXISTS (SELECT 1 FROM jsonb_array_elements_text(o -> 'triggers') x JOIN pg_trigger t ON t.oid = x::oid)
     OR EXISTS (SELECT 1 FROM jsonb_array_elements_text(o -> 'functions') x JOIN pg_proc p ON p.oid = x::oid)
     OR EXISTS (SELECT 1 FROM jsonb_array_elements_text(o -> 'relations') x JOIN pg_class c ON c.oid = x::oid)
     OR EXISTS (SELECT 1 FROM pg_attribute a
                 WHERE a.attrelid = (o -> 'column' ->> 0)::oid AND a.attnum = (o -> 'column' ->> 1)::smallint
                   AND NOT a.attisdropped) THEN
    RAISE EXCEPTION 'down_refused: a rollback record needs a completed 0002 down in the same transaction'
      USING ERRCODE = 'BP900';
  END IF;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION bp_audit.require_completed_down() FROM PUBLIC;
CREATE CONSTRAINT TRIGGER schema_rollback_events_only_with_down AFTER INSERT ON bp_audit.schema_rollback_events
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION bp_audit.require_completed_down();

-- The only writer. Called by 0002_schema_b15.down.sql after its pre-flight and before it removes any protection,
-- so a committed down leaves exactly one row (spec section 2.14.6 N1 for the residual). It reads the acknowledgement itself.
CREATE FUNCTION bp_audit.record_schema_rollback(p_mode text, p_counts jsonb) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, bp_audit, pg_temp
AS $$
DECLARE
  v_ack    text := nullif(current_setting('brandpilot.b15_down_ack', true), '');
  v_source text;
  v_ok     boolean;
  v_id     bigint;
  k        text;
  v_trg    jsonb;
  v_n      bigint;
  v_fns    oid[];
  v_rel    oid;
  v_colrel oid;
  v_colnum smallint;
BEGIN
  IF NOT pg_has_role(session_user, 'brandpilot_migrator', 'MEMBER')
     OR pg_has_role(session_user, 'brandpilot_app', 'MEMBER')
     OR pg_has_role(session_user, 'brandpilot_worker', 'MEMBER')
     OR pg_has_role(session_user, 'brandpilot_operator', 'MEMBER') THEN
    RAISE EXCEPTION 'down_refused: rollback not authorised for session user %', session_user USING ERRCODE = 'BP900';
  END IF;
  IF p_mode IS NULL OR p_mode NOT IN ('refuse', 'map') THEN
    RAISE EXCEPTION 'invalid argument: p_mode must be refuse or map' USING ERRCODE = '22023';
  END IF;
  IF p_counts IS NULL OR jsonb_typeof(p_counts) <> 'object'
     OR (SELECT array_agg(x ORDER BY x) FROM jsonb_object_keys(p_counts) x)
        IS DISTINCT FROM ARRAY['publish_attempts', 'quarantined_jobs', 'tenant_mismatch_escalations', 'tenants'] THEN
    RAISE EXCEPTION 'invalid argument: p_counts needs exactly tenants, publish_attempts, quarantined_jobs and tenant_mismatch_escalations'
      USING ERRCODE = '22023';
  END IF;
  FOREACH k IN ARRAY ARRAY['publish_attempts', 'quarantined_jobs', 'tenant_mismatch_escalations', 'tenants'] LOOP
    IF jsonb_typeof(p_counts -> k) <> 'number' OR (p_counts ->> k) !~ '^[0-9]+$' THEN
      RAISE EXCEPTION 'invalid argument: count % must be a non-negative integer', k USING ERRCODE = '22023';
    END IF;
  END LOOP;

  v_ok := v_ack IS NOT DISTINCT FROM 'reopens-security-gaps:' || current_database();
  -- pg_settings does not list placeholder settings, so the source is derived: a stored role or database default
  -- is refused (here and by the down's step 0), which leaves this session (SET, SET LOCAL or its own connection
  -- options).
  IF EXISTS (SELECT 1 FROM pg_db_role_setting d, unnest(d.setconfig) c
              WHERE c LIKE 'brandpilot.b15\_down\_ack=%'
                AND d.setdatabase IN (0, (SELECT oid FROM pg_database WHERE datname = current_database()))) THEN
    RAISE EXCEPTION 'down_refused: acknowledgement persisted as a role or database default' USING ERRCODE = 'BP900';
  END IF;
  IF v_ok THEN
    v_source := 'session';
  END IF;

  -- 0002 must be applied now: record its objects by OID; the deferred trigger requires them gone at commit
  -- (spec section 2.14.6, N1).
  SELECT coalesce(jsonb_agg(t.oid::bigint ORDER BY t.oid), '[]'::jsonb), count(*)
    INTO v_trg, v_n
    FROM pg_trigger t
    JOIN (VALUES ('publish_jobs', 'publish_jobs_transition_guard'), ('publish_jobs', 'publish_jobs_sending_has_intent'),
                 ('publish_jobs', 'publish_jobs_tenant_mismatch_watch'), ('publish_attempts', 'publish_attempts_guard'),
                 ('publish_attempts', 'publish_attempts_set_call_lease'), ('publish_attempts', 'publish_attempts_no_delete'),
                 ('publish_attempts', 'publish_attempts_no_truncate'),
                 ('reconciliation_events', 'reconciliation_events_no_mutation'),
                 ('reconciliation_events', 'reconciliation_events_no_truncate'), ('platform_posts', 'platform_posts_guard'),
                 ('audit_events', 'audit_events_authz'), ('approval_events', 'approval_events_authz'),
                 ('approval_events', 'approval_events_no_truncate'), ('approval_requests', 'approval_requests_guard'),
                 ('jobs', 'jobs_transition_guard')) v(tbl, tg)
      ON t.tgrelid = to_regclass('public.' || v.tbl) AND t.tgname = v.tg;
  v_fns := ARRAY[to_regprocedure('public.security_self_check()'), to_regprocedure('public.bp_lease_digest(text)'),
                 to_regprocedure('public.bp_claim_begin(boolean, integer)'),
                 to_regprocedure('public.claim_publish_job(uuid, text, integer)'),
                 to_regprocedure('public.bind_publish_job(uuid, text)')]::oid[];
  v_rel := to_regclass('public.worker_execution_contexts');
  SELECT a.attrelid, a.attnum INTO v_colrel, v_colnum FROM pg_attribute a
   WHERE a.attrelid = to_regclass('public.publish_attempts') AND a.attname = 'call_deadline_at' AND NOT a.attisdropped;
  IF v_n <> 15 OR array_position(v_fns, NULL) IS NOT NULL OR v_rel IS NULL OR v_colrel IS NULL THEN
    RAISE EXCEPTION 'down_refused: 0002_schema_b15 is not applied' USING ERRCODE = 'BP900';
  END IF;

  INSERT INTO bp_audit.schema_rollback_events
    (recorded_at, txn_started_at, xact_id, migration, database_name, session_user_name, current_user_name,
     backend_pid, client_addr, application_name, mode, acknowledged, ack_value, ack_source, tenant_count,
     publish_attempt_count, quarantined_jobs, tenant_mismatch_escalations, b15_objects)
  VALUES
    (clock_timestamp(), now(), pg_current_xact_id(), '0002_schema_b15', current_database(), session_user,
     -- Inside this definer function current_user is its owner; the caller's role is the session's SET ROLE
     -- setting, or the session user when none is set.
     CASE WHEN current_setting('role') = 'none' THEN session_user::text ELSE current_setting('role') END,
     pg_backend_pid(), inet_client_addr(), left(current_setting('application_name', true), 64), p_mode, v_ok,
     CASE WHEN v_ok THEN v_ack END, CASE WHEN v_ok THEN v_source END,
     (p_counts ->> 'tenants')::bigint, (p_counts ->> 'publish_attempts')::bigint,
     (p_counts ->> 'quarantined_jobs')::bigint, (p_counts ->> 'tenant_mismatch_escalations')::bigint,
     jsonb_build_object('triggers', v_trg,
                        'functions', (SELECT jsonb_agg(f::bigint ORDER BY f) FROM unnest(v_fns) f),
                        'relations', jsonb_build_array(v_rel::bigint),
                        'column', jsonb_build_array(v_colrel::bigint, v_colnum)))
  RETURNING id INTO v_id;

  PERFORM pg_notify('bp_security_alert', json_build_object('kind', 'schema_rollback', 'id', v_id,
                                                           'database', current_database())::text);
  RAISE WARNING 'BP_SECURITY_ALERT schema_rollback id=% database=% acknowledged=%', v_id, current_database(), v_ok;
  RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION bp_audit.record_schema_rollback(text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION bp_audit.record_schema_rollback(text, jsonb) TO brandpilot_migrator;
GRANT SELECT ON bp_audit.schema_rollback_events TO brandpilot_migrator;
GRANT USAGE ON SCHEMA bp_audit TO brandpilot_migrator;

RESET ROLE;

COMMIT;
