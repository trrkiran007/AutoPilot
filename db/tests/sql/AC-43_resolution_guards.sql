-- covers: AC-43
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-43 Resolution guards (SPEC §3.5, L-2, D-3). The successful actors (owner, admin, approver) run on
-- a fresh database each in sh/AC-43_resolver_roles.sh; this file holds every refusal.
\c - bp_test_app
SELECT bp_test.as_tenant('tA');
SELECT bp_test.expect_error(format('SELECT * FROM resolve_unknown_publish_job(%L, 0, %L, %L, NULL, %L)', bp_test.u('JA_DUE'), bp_test.u('uA_admin'), o, 'a note here'), 'BP409', 'AC-43 JA_DUE outcome ' || o)
  FROM unnest(ARRAY['not_published']) o;
SELECT bp_test.expect_error(format('SELECT * FROM resolve_unknown_publish_job(%L, 0, %L, %L, %L, %L)', bp_test.u('JA_DUE'), bp_test.u('uA_admin'), 'published', 'https://example.invalid/p/1', 'a note here'), 'BP409', 'AC-43 JA_DUE published');
SELECT bp_test.expect_error(format('SELECT * FROM resolve_unknown_publish_job(%L, 2, %L, %L, NULL, %L)', bp_test.u('JA_UNKNOWN'), bp_test.u('uA_admin'), 'not_published', 'a note here'), 'BP409', 'AC-43 expected count 2');
SELECT bp_test.expect_error(format('SELECT * FROM resolve_unknown_publish_job(%L, 2, %L, %L, NULL, %L)', bp_test.u('JA_UNKNOWN_EXHAUSTED'), bp_test.u('uA_admin'), 'not_published', 'a note here'), 'BP409', 'AC-43 exhausted job, not_published');
SELECT bp_test.expect_error(format('SELECT * FROM resolve_unknown_publish_job(%L, 1, %L, %L, NULL, %L)', bp_test.u('JA_UNKNOWN'), bp_test.u(a), 'not_published', 'a note here'), 'BP403', 'AC-43 actor ' || a)
  FROM unnest(ARRAY['uA_editor', 'uA_viewer', 'uA_revoked', 'uA2_admin', 'uB_admin']) a;
-- argument validation (the actor is valid, so only the argument can fail)
SELECT bp_test.expect_error(format('SELECT * FROM resolve_unknown_publish_job(%L, 1, %L, %L, NULL, %L)', bp_test.u('JA_UNKNOWN'), bp_test.u('uA_admin'), 'maybe', 'a note here'), '22023', 'AC-43 outcome maybe');
SELECT bp_test.expect_error(format('SELECT * FROM resolve_unknown_publish_job(%L, 1, %L, %L, NULL, %L)', bp_test.u('JA_UNKNOWN'), bp_test.u('uA_admin'), 'not_published', 'ok'), '22023', 'AC-43 note ok is too short');
SELECT bp_test.expect_error(format('SELECT * FROM resolve_unknown_publish_job(%L, 1, %L, %L, NULL, %L)', bp_test.u('JA_UNKNOWN'), bp_test.u('uA_admin'), 'published', 'a note here'), '22023', 'AC-43 published without a URL');
SELECT bp_test.expect_error(format('SELECT * FROM resolve_unknown_publish_job(%L, 1, %L, %L, %L, %L)', bp_test.u('JA_UNKNOWN'), bp_test.u('uA_admin'), 'not_published', 'https://example.invalid/p/1', 'a note here'), '22023', 'AC-43 not_published with a URL');
-- tenant isolation: another tenant's job, and no context, give zero rows
SELECT bp_test.assert_eq((SELECT count(*) FROM resolve_unknown_publish_job(bp_test.u('JB_UNKNOWN'), 1, bp_test.u('uA_admin'), 'not_published', NULL, 'a note here')), 0::bigint, 'AC-43 other tenant job');
SELECT bp_test.no_tenant();
SELECT bp_test.assert_eq((SELECT count(*) FROM resolve_unknown_publish_job(bp_test.u('JA_UNKNOWN'), 1, bp_test.u('uA_admin'), 'not_published', NULL, 'a note here')), 0::bigint, 'AC-43 no tenant context');
\c - bp_test_worker
SELECT bp_test.as_tenant('tA');
SELECT bp_test.expect_error(format('SELECT * FROM resolve_unknown_publish_job(%L, 1, %L, %L, NULL, %L)', bp_test.u('JA_UNKNOWN'), bp_test.u('uA_admin'), 'not_published', 'a note here'), '42501', 'AC-43 worker cannot call');
\c - postgres
SELECT bp_test.assert_eq(state, 'unknown_needs_review', 'AC-43 the job did not move') FROM publish_jobs WHERE id = bp_test.u('JA_UNKNOWN');
SELECT bp_test.assert_eq(count(*), 0::bigint, 'AC-43 no resolution audit row was written') FROM audit_events WHERE entity_id = bp_test.u('JA_UNKNOWN') AND event_type = 'publish_job.unknown_resolved';
SELECT bp_test.pass('AC-43');
