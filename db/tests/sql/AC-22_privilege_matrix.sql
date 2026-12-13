-- covers: AC-22
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-22 The privilege matrix (SPEC §2.9, §3.2): one table-driven test. Each row of `expected` is
-- (role, table, SELECT, INSERT, table-level UPDATE, DELETE, columns that carry a column-level UPDATE).
-- Cells the spec shows as "-" are absent from the list and therefore expected to be FALSE / empty.
\c - postgres
CREATE TEMP TABLE expected (role text, tbl text, sel boolean, ins boolean, upd boolean, del boolean, cols text[]);
INSERT INTO expected VALUES
 -- publish_jobs
 ('brandpilot_app',    'publish_jobs', true,  true,  false, false, ARRAY['state','version','next_attempt_at','last_error','policy_decision_id','assisted_task_id','platform_post_id']),
 ('brandpilot_worker', 'publish_jobs', true,  true,  false, false, ARRAY['state','version','attempt_count','next_attempt_at','last_error','policy_decision_id','assisted_task_id','platform_post_id']),
 ('brandpilot_guard',  'publish_jobs', true,  false, false, false, ARRAY['state','version','last_error','lease_owner','lease_until','next_attempt_at','platform_post_id']),
 -- publish_attempts
 ('brandpilot_app',    'publish_attempts', true, false, false, false, '{}'),
 ('brandpilot_worker', 'publish_attempts', true, true,  false, false, ARRAY['status','error_class','platform_code','finished_at','request_fingerprint']),
 ('brandpilot_guard',  'publish_attempts', true, false, false, false, ARRAY['status','finished_at']),
 -- platform_posts
 ('brandpilot_app',    'platform_posts', true, true, false, false, '{}'),
 ('brandpilot_worker', 'platform_posts', true, true, false, false, ARRAY['state','last_reconciled_at','platform_url','platform_post_ref']),
 ('brandpilot_guard',  'platform_posts', true, true, false, false, ARRAY['platform_post_ref']),
 -- reconciliation_events
 ('brandpilot_app',    'reconciliation_events', true, false, false, false, '{}'),
 ('brandpilot_worker', 'reconciliation_events', true, false, false, false, '{}'),
 ('brandpilot_guard',  'reconciliation_events', true, true,  false, false, '{}'),
 -- audit_events
 ('brandpilot_app',    'audit_events', true, true, false, false, '{}'),
 ('brandpilot_worker', 'audit_events', true, true, false, false, '{}'),
 ('brandpilot_guard',  'audit_events', true, true, false, false, '{}'),
 -- approval_requests
 ('brandpilot_app',    'approval_requests', true, true,  false, false, ARRAY['status','reviewers','decided_at','decided_by','policy_decision_id','version']),
 ('brandpilot_worker', 'approval_requests', true, false, false, false, '{}'),
 -- approval_events
 ('brandpilot_app',    'approval_events', true, true,  false, false, '{}'),
 ('brandpilot_worker', 'approval_events', true, false, false, false, '{}'),
 -- escalation_events
 ('brandpilot_app',    'escalation_events', true, true, false, false, ARRAY['state','resolved_at','resolved_by']),
 ('brandpilot_worker', 'escalation_events', true, true, false, false, ARRAY['state','resolved_at','resolved_by']),
 ('brandpilot_guard',  'escalation_events', true, true, false, false, ARRAY['state','resolved_at','resolved_by']),
 -- jobs
 ('brandpilot_app',    'jobs', true, true, false, true, ARRAY['state','version','error','finished_at']),
 ('brandpilot_worker', 'jobs', true, true, false, true, ARRAY['state','version','progress_done','progress_total','result','error','finished_at','lease_owner','lease_until','next_attempt_at']),
 -- outbox_events (baseline for app and worker; the guard may only INSERT)
 ('brandpilot_app',    'outbox_events', true,  true,  false, false, '{}'),
 ('brandpilot_worker', 'outbox_events', true,  true,  false, false, ARRAY['published_at']),
 ('brandpilot_guard',  'outbox_events', false, true,  false, false, '{}'),
 -- memberships and users (baseline for app and worker; the guard may only SELECT)
 ('brandpilot_app',    'memberships', true, true, true,  true,  '{}'),
 ('brandpilot_worker', 'memberships', true, true, true,  true,  '{}'),
 ('brandpilot_guard',  'memberships', true, false, false, false, '{}'),
 ('brandpilot_app',    'users', true, true, true, false, '{}'),
 ('brandpilot_guard',  'users', true, false, false, false, '{}');

-- the four tables the spec names, for every one of the four roles; a missing row means "all false"
CREATE TEMP TABLE grid AS
SELECT r.role, t.tbl,
       coalesce(e.sel, false) AS sel, coalesce(e.ins, false) AS ins, coalesce(e.upd, false) AS upd,
       coalesce(e.del, false) AS del, coalesce(e.cols, '{}') AS cols
  FROM unnest(ARRAY['brandpilot_app', 'brandpilot_worker', 'brandpilot_guard', 'brandpilot_operator']) AS r(role)
  CROSS JOIN (SELECT DISTINCT tbl FROM expected) t
  LEFT JOIN expected e ON e.role = r.role AND e.tbl = t.tbl
 -- baseline cells that §2.9 does not touch are not asserted for roles it does not mention
 WHERE NOT (r.role IN ('brandpilot_app', 'brandpilot_worker') AND t.tbl IN ('memberships', 'users', 'outbox_events') AND e.role IS NULL);

SELECT bp_test.assert_true(has_table_privilege(role, tbl, 'SELECT') = sel, format('AC-22 %s SELECT on %s should be %s', role, tbl, sel)) FROM grid;
SELECT bp_test.assert_true(has_table_privilege(role, tbl, 'INSERT') = ins, format('AC-22 %s INSERT on %s should be %s', role, tbl, ins)) FROM grid;
SELECT bp_test.assert_true(has_table_privilege(role, tbl, 'UPDATE') = upd, format('AC-22 %s table-level UPDATE on %s should be %s', role, tbl, upd)) FROM grid;
SELECT bp_test.assert_true(has_table_privilege(role, tbl, 'DELETE') = del, format('AC-22 %s DELETE on %s should be %s', role, tbl, del)) FROM grid;
SELECT bp_test.assert_true(NOT has_table_privilege(role, tbl, 'TRUNCATE'), format('AC-22 %s has TRUNCATE on %s', role, tbl)) FROM grid;
SELECT bp_test.assert_eq(
         CASE WHEN upd THEN '{}'::text[]
              ELSE ARRAY(SELECT a.attname::text FROM pg_attribute a
                          WHERE a.attrelid = ('public.' || g.tbl)::regclass AND a.attnum > 0 AND NOT a.attisdropped
                            AND has_column_privilege(g.role, a.attrelid, a.attnum, 'UPDATE') ORDER BY 1) END,
         ARRAY(SELECT c FROM unnest(g.cols) c ORDER BY 1),
         format('AC-22 %s column-level UPDATE on %s', g.role, g.tbl))
  FROM grid g;

-- PUBLIC and the operator: nothing at all, on any table of the schema
SELECT bp_test.assert_true(NOT has_table_privilege('brandpilot_operator', c.oid, p) AND (p NOT IN ('SELECT', 'INSERT', 'UPDATE', 'REFERENCES') OR NOT has_any_column_privilege('brandpilot_operator', c.oid, p)),
                           format('AC-22 operator holds %s on %s', p, c.relname))
  FROM pg_class c, unnest(ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) p
 WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p', 'v');
SELECT bp_test.assert_true(NOT EXISTS (SELECT 1 FROM aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a WHERE a.grantee = 0),
                           'AC-22 PUBLIC holds a table privilege on ' || c.relname)
  FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p');
SELECT bp_test.assert_true(NOT EXISTS (SELECT 1 FROM pg_attribute a, aclexplode(a.attacl) x WHERE a.attrelid = c.oid AND x.grantee = 0),
                           'AC-22 PUBLIC holds a column privilege on ' || c.relname)
  FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p');
-- the operator holds USAGE on the schema and EXECUTE on exactly the three operator functions
SELECT bp_test.assert_true(has_schema_privilege('brandpilot_operator', 'public', 'USAGE'), 'AC-22 operator has USAGE on public');
SELECT bp_test.assert_true(has_function_privilege('brandpilot_operator', f::regprocedure, 'EXECUTE'), 'AC-22 operator can EXECUTE ' || f)
  FROM unnest(ARRAY['operator_release_quarantined_job(uuid,text,text)', 'operator_cancel_publish_job(uuid,text,text)',
                    'operator_locate_publish_job(uuid)']) f;
SELECT bp_test.assert_true(NOT has_function_privilege('brandpilot_operator', p.oid, 'EXECUTE'),
                           'AC-22 operator can execute the definer function ' || p.proname)
  FROM pg_proc p
 WHERE p.pronamespace = 'public'::regnamespace AND p.prosecdef
   AND p.proname NOT IN ('operator_release_quarantined_job', 'operator_cancel_publish_job', 'operator_locate_publish_job', 'bp_bound_tenant');
-- SPEC §2.12.3 (phase 2): bp_bound_tenant() is the one definer function the operator may execute besides its own three, because the operator's
-- queries meet the same RLS policies. PUBLIC may not.
SELECT bp_test.assert_true(has_function_privilege('brandpilot_operator', 'bp_bound_tenant()', 'EXECUTE') AND NOT has_function_privilege('public', 'bp_bound_tenant()', 'EXECUTE'),
                           'AC-22 operator can execute bp_bound_tenant(), PUBLIC cannot');
-- sequences: the guard may use those of the tables it inserts into
SELECT bp_test.assert_true(has_sequence_privilege('brandpilot_guard', 'public.audit_events_seq_seq', 'USAGE'), 'AC-22 guard has USAGE on the audit_events sequence');
SELECT bp_test.assert_true(has_sequence_privilege('brandpilot_guard', 'public.outbox_events_id_seq', 'USAGE'), 'AC-22 guard has USAGE on the outbox_events sequence');
SELECT bp_test.pass('AC-22');
