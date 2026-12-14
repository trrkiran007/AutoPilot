-- covers: AC-21
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-21 The lookup role's grants are narrow (SPEC §2.9, §3.2).
\c - postgres
SELECT bp_test.assert_eq(
  ARRAY(SELECT a.attname::text FROM pg_attribute a
         WHERE a.attrelid = 'public.publish_jobs'::regclass AND a.attnum > 0 AND NOT a.attisdropped
           AND has_column_privilege('brandpilot_lookup', a.attrelid, a.attnum, 'UPDATE') ORDER BY 1),
  ARRAY['lease_owner', 'lease_until', 'state', 'updated_at', 'version'],
  'AC-21 lookup UPDATE columns on publish_jobs');
SELECT bp_test.assert_eq(
  ARRAY(SELECT a.attname::text FROM pg_attribute a
         WHERE a.attrelid = 'public.jobs'::regclass AND a.attnum > 0 AND NOT a.attisdropped
           AND has_column_privilege('brandpilot_lookup', a.attrelid, a.attnum, 'UPDATE') ORDER BY 1),
  ARRAY['error', 'finished_at', 'lease_owner', 'lease_until', 'started_at', 'state', 'version'],
  'AC-21 lookup UPDATE columns on jobs');

-- The one exception is the table the lookup role OWNS (SPEC §2.12.2, D-5): an owner holds every privilege on its own table. It is exempt from the
-- statements below on that ground and no other, and nothing else may be owned by the lookup role.
SELECT bp_test.assert_eq(ARRAY(SELECT c.relname::text FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p')
                                AND pg_get_userbyid(c.relowner) = 'brandpilot_lookup' ORDER BY 1),
                         ARRAY['worker_execution_contexts'], 'AC-21 the lookup role owns exactly one table: the execution-context table');
-- no table-level UPDATE anywhere, no INSERT, no DELETE anywhere, and UPDATE only on those two tables
SELECT bp_test.assert_true(NOT has_table_privilege('brandpilot_lookup', c.oid, 'UPDATE'), 'AC-21 lookup has no table-level UPDATE on ' || c.relname)
  FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p') AND c.relname <> 'worker_execution_contexts';
SELECT bp_test.assert_true(NOT has_table_privilege('brandpilot_lookup', c.oid, 'INSERT') AND NOT has_table_privilege('brandpilot_lookup', c.oid, 'DELETE')
                           AND NOT has_table_privilege('brandpilot_lookup', c.oid, 'TRUNCATE'),
                           'AC-21 lookup has no INSERT, DELETE or TRUNCATE on ' || c.relname)
  FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p') AND c.relname <> 'worker_execution_contexts';
SELECT bp_test.assert_true(NOT has_any_column_privilege('brandpilot_lookup', c.oid, 'INSERT'), 'AC-21 lookup has no column INSERT on ' || c.relname)
  FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p') AND c.relname <> 'worker_execution_contexts';
SELECT bp_test.assert_true(NOT has_any_column_privilege('brandpilot_lookup', c.oid, 'UPDATE'), 'AC-21 lookup has no UPDATE on ' || c.relname)
  FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p')
   AND c.relname NOT IN ('publish_jobs', 'jobs', 'worker_execution_contexts');
-- it can read what its functions need, including jobs
SELECT bp_test.assert_true(has_table_privilege('brandpilot_lookup', t, 'SELECT'), 'AC-21 lookup can SELECT ' || t)
  FROM unnest(ARRAY['users', 'auth_sessions', 'memberships', 'workspaces', 'connected_accounts', 'external_approval_links',
                    'invitations', 'publish_jobs', 'jobs']) t;
SELECT bp_test.pass('AC-21');
