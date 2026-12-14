-- covers: AC-20
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-20 TEMP is revoked (SPEC §2.9, §3.2, F-3): revoking it from the two roles alone would do
-- nothing while PUBLIC holds it, so PUBLIC must not hold it.
\c - bp_test_app
SELECT bp_test.expect_error('CREATE TEMP TABLE t (x int)', '42501', 'AC-20 app cannot create a temp table');
\c - bp_test_worker
SELECT bp_test.expect_error('CREATE TEMP TABLE t (x int)', '42501', 'AC-20 worker cannot create a temp table');
\c - bp_test_outsider
SELECT bp_test.expect_error('CREATE TEMP TABLE t (x int)', '42501', 'AC-20 an outsider cannot create a temp table');
\c - bp_test_operator
SELECT bp_test.expect_error('CREATE TEMP TABLE t (x int)', '42501', 'AC-20 an operator cannot create a temp table');

\c - postgres
SELECT bp_test.assert_true(NOT has_database_privilege(r, current_database(), 'TEMP'), 'AC-20 ' || r || ' holds no TEMP')
  FROM unnest(ARRAY['brandpilot_app', 'brandpilot_worker', 'brandpilot_lookup', 'brandpilot_guard', 'brandpilot_operator',
                    'bp_test_app', 'bp_test_worker', 'bp_test_operator', 'bp_test_outsider']) r;
SELECT bp_test.assert_true(NOT EXISTS (
         SELECT 1 FROM pg_database d, aclexplode(coalesce(d.datacl, acldefault('d', d.datdba))) a
          WHERE d.datname = current_database() AND a.grantee = 0 AND a.privilege_type = 'TEMPORARY'),
       'AC-20 the database ACL has no TEMPORARY privilege for PUBLIC');
SELECT bp_test.pass('AC-20');
