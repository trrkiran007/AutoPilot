-- =============================================================================
-- lib/00_cluster_roles.sql  (SPEC §4.5 "Cluster roles")
-- Run as superuser (postgres), once per container, in the maintenance database.
-- Idempotent. Roles are cluster-wide, so they are created here and are NOT
-- dropped by the down migration (SPEC §2.1).
--
-- All names and passwords are SYNTHETIC. The logins have no password: the
-- container uses trust authentication and has no published port.
-- =============================================================================
\set ON_ERROR_STOP 1

DO $$
BEGIN
  -- Roles that the baseline would create (pre-created so its IF NOT EXISTS skips).
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'brandpilot_app') THEN
    CREATE ROLE brandpilot_app NOLOGIN NOSUPERUSER NOBYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'brandpilot_worker') THEN
    CREATE ROLE brandpilot_worker NOLOGIN NOSUPERUSER NOBYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'brandpilot_lookup') THEN
    CREATE ROLE brandpilot_lookup NOLOGIN BYPASSRLS;
  END IF;
  -- Roles that the migration would create (SPEC §2.1), pre-created for the same reason.
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'brandpilot_guard') THEN
    CREATE ROLE brandpilot_guard NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'brandpilot_operator') THEN
    CREATE ROLE brandpilot_operator NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
  END IF;
  -- The migrator: owns the tables and runs migrations.
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'brandpilot_migrator') THEN
    CREATE ROLE brandpilot_migrator LOGIN NOSUPERUSER CREATEROLE NOBYPASSRLS;
  END IF;

  -- Test logins.
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'bp_test_app') THEN
    CREATE ROLE bp_test_app LOGIN NOSUPERUSER NOBYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'bp_test_worker') THEN
    CREATE ROLE bp_test_worker LOGIN NOSUPERUSER NOBYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'bp_test_operator') THEN
    CREATE ROLE bp_test_operator LOGIN NOSUPERUSER NOBYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'bp_test_temp_worker') THEN
    CREATE ROLE bp_test_temp_worker LOGIN NOSUPERUSER NOBYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'bp_test_dual') THEN
    CREATE ROLE bp_test_dual LOGIN NOSUPERUSER NOBYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'bp_test_outsider') THEN
    CREATE ROLE bp_test_outsider LOGIN NOSUPERUSER NOBYPASSRLS;
  END IF;
END $$;

-- The migrator may run ALTER ... OWNER TO these two roles (SPEC F-2, §5.4).
GRANT brandpilot_lookup, brandpilot_guard TO brandpilot_migrator;

-- Test logins get exactly the memberships of SPEC §4.5. No more.
GRANT brandpilot_app      TO bp_test_app;
GRANT brandpilot_worker   TO bp_test_worker;
GRANT brandpilot_operator TO bp_test_operator;
GRANT brandpilot_worker   TO bp_test_temp_worker;
GRANT brandpilot_app      TO bp_test_dual;   -- F-4: member of both, so caller class is 'ambiguous'
GRANT brandpilot_worker   TO bp_test_dual;
-- bp_test_outsider: no memberships.
