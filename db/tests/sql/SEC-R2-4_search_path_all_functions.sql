-- covers: SEC-R2-4
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- SEC-R2-4 / SPEC AC-64 (round 6) Every function in public that is not an extension member, except app_tenant_id(), pins
-- search_path = pg_catalog, public, pg_temp, and security_self_check() item 10 enforces it: an unpinned function makes the
-- self-check raise BP901 naming it. Both probes run in a transaction that is rolled back.
\c - postgres
SELECT bp_test.assert_eq(count(*), 0::bigint, 'SEC-R2-4 every non-extension function except app_tenant_id pins search_path')
  FROM pg_proc p
 WHERE p.pronamespace = 'public'::regnamespace AND p.prokind = 'f' AND p.proname <> 'app_tenant_id'
   AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e')
   AND NOT (p.proconfig @> ARRAY['search_path=pg_catalog, public, pg_temp']);
SELECT bp_test.assert_true(count(*) >= 20, 'SEC-R2-4 the check looked at many functions (' || count(*) || ')')
  FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.prokind = 'f' AND p.proconfig @> ARRAY['search_path=pg_catalog, public, pg_temp'];

\c - postgres
SELECT bp_test.helpers_to_workers(false);   -- self-check item 13 (round 9: no definer helper for the worker logins)
\c - brandpilot_migrator
SELECT security_self_check();
-- (a) the spec's probe: reset an existing invoker trigger function
BEGIN;
ALTER FUNCTION chain_policy_decision_row() RESET search_path;
SELECT bp_test.expect_error('SELECT security_self_check()', 'BP901', 'SEC-R2-4 self-check names a function whose search_path was reset', 'security_self_check_failed');
SELECT bp_test.assert_true(bp_test.error_text('SELECT security_self_check()') LIKE '%chain_policy_decision_row%', 'SEC-R2-4 the message names chain_policy_decision_row: ' || bp_test.error_text('SELECT security_self_check()'));
ROLLBACK;
-- (b) a function added without a pinned search_path (invoker, not a trigger)
BEGIN;
CREATE FUNCTION bp_test_unpinned() RETURNS integer LANGUAGE sql AS 'SELECT 1';
SELECT bp_test.expect_error('SELECT security_self_check()', 'BP901', 'SEC-R2-4 self-check fails on a newly added unpinned function', 'security_self_check_failed');
SELECT bp_test.assert_true(bp_test.error_text('SELECT security_self_check()') LIKE '%bp_test_unpinned%', 'SEC-R2-4 the message names bp_test_unpinned');
ROLLBACK;
-- (c) the exception: app_tenant_id is allowed to be unpinned, and the check passes again after the rollbacks
SELECT security_self_check();
SELECT bp_test.assert_true(NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname IN ('bp_test_unpinned')), 'SEC-R2-4 clean-up: the probe function is gone');
SELECT bp_test.assert_true((SELECT proconfig @> ARRAY['search_path=pg_catalog, public, pg_temp'] FROM pg_proc WHERE proname = 'chain_policy_decision_row'), 'SEC-R2-4 clean-up: chain_policy_decision_row is pinned again');
SELECT bp_test.pass('SEC-R2-4');
