-- covers: AC-57
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-57 Role attributes (SPEC §3.7).
\c - postgres
SELECT bp_test.assert_true(NOT rolcanlogin AND NOT rolsuper AND NOT rolbypassrls AND NOT rolcreatedb AND NOT rolcreaterole, 'AC-57 ' || rolname || ' is NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE')
  FROM pg_roles WHERE rolname IN ('brandpilot_guard', 'brandpilot_operator');
SELECT bp_test.assert_eq((SELECT count(*) FROM pg_roles WHERE rolname IN ('brandpilot_guard', 'brandpilot_operator')), 2::bigint, 'AC-57 both roles exist');
SELECT bp_test.assert_true(rolbypassrls, 'AC-57 brandpilot_lookup is still BYPASSRLS') FROM pg_roles WHERE rolname = 'brandpilot_lookup';
SELECT bp_test.assert_true(NOT rolbypassrls, 'AC-57 ' || rolname || ' is still NOBYPASSRLS') FROM pg_roles WHERE rolname IN ('brandpilot_app', 'brandpilot_worker');
SELECT bp_test.pass('AC-57');
