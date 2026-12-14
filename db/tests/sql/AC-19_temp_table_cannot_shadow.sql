-- covers: AC-19
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-19 A temporary table cannot shadow a table inside a definer function (SPEC §3.2, G-B15-6).
-- The test logins are given TEMPORARY on this throw-away database only, to build the attack.
\c - postgres
DO $$ BEGIN
  EXECUTE format('GRANT TEMPORARY ON DATABASE %I TO bp_test_temp_worker, bp_test_app', current_database());
END $$;

\c - bp_test_temp_worker
SELECT bp_test.as_tenant('tA');
CREATE TEMP TABLE publish_jobs (LIKE public.publish_jobs);
INSERT INTO pg_temp.publish_jobs SELECT (jsonb_populate_record(NULL::public.publish_jobs, bp_test.pj_json(bp_test.u('JA_DUE'))::jsonb)).*;
UPDATE pg_temp.publish_jobs SET id = bp_test.u('X_TEMP'), idempotency_key = md5('x') || md5('y');
CREATE TEMP TABLE memberships (LIKE public.memberships);
INSERT INTO pg_temp.memberships SELECT (jsonb_populate_record(NULL::public.memberships, bp_test.su(format('SELECT to_jsonb(t)::text FROM memberships t WHERE user_id = %L', bp_test.u('uA_viewer')))::jsonb)).*;
UPDATE pg_temp.memberships SET role = 'workspace_admin';

SELECT bp_test.assert_eq((SELECT count(*) FROM pg_temp.publish_jobs WHERE id = bp_test.u('X_TEMP')), 1::bigint, 'AC-19 the decoy row exists in the temp table');
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('X_TEMP'), bp_test.nonce('n1'), 60)), 0::bigint,
                         'AC-19 a row that exists only in the temp table is not claimable');
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n1'), 60)), 1::bigint,
                         'AC-19 the real row is claimed');
\c - postgres
SELECT bp_test.assert_eq(lease_owner, bp_lease_digest(bp_test.nonce('n1')), 'AC-19 the real JA_DUE is the one that was leased')
  FROM publish_jobs WHERE id = bp_test.u('JA_DUE');

-- the app shadows memberships so that uA_viewer looks like a workspace_admin
\c - bp_test_app
SELECT bp_test.as_tenant('tA');
CREATE TEMP TABLE memberships (LIKE public.memberships);
INSERT INTO pg_temp.memberships SELECT * FROM public.memberships WHERE user_id = bp_test.u('uA_viewer');
UPDATE pg_temp.memberships SET role = 'workspace_admin';
CREATE TEMP TABLE users (LIKE public.users);
INSERT INTO pg_temp.users SELECT * FROM public.users WHERE id = bp_test.u('uA_viewer');
SELECT bp_test.expect_error(format('SELECT * FROM cancel_unknown_publish_job(%L, 1, %L, %L)', bp_test.u('JA_UNKNOWN'), bp_test.u('uA_viewer'), 'reason'),
                            'BP403', 'AC-19 cancel_unknown_publish_job ignores the temp memberships');
SELECT bp_test.expect_error(format('SELECT * FROM resolve_unknown_publish_job(%L, 1, %L, %L, NULL, %L)', bp_test.u('JA_UNKNOWN'), bp_test.u('uA_viewer'), 'not_published', 'checked it'),
                            'BP403', 'AC-19 resolve_unknown_publish_job ignores the temp memberships');
\c - postgres
SELECT bp_test.assert_eq(state, 'unknown_needs_review', 'AC-19 JA_UNKNOWN untouched') FROM publish_jobs WHERE id = bp_test.u('JA_UNKNOWN');
SELECT bp_test.pass('AC-19');
