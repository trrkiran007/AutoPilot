-- covers: AC-66
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-66 Without a context, a worker sees and writes nothing (SPEC §2.12.3, §3.8), whatever app.tenant_id says.
\c - postgres
SELECT bp_test.snap_take('ac66', 'publish_jobs', ARRAY[bp_test.u('JA_DUE')::text, bp_test.u('JB_DUE')::text]);
SELECT count(*) AS esc_before FROM escalation_events \gset

CREATE FUNCTION bp_test.t_ac66(p_label text) RETURNS void LANGUAGE plpgsql AS $f$
BEGIN
  PERFORM bp_test.assert_eq((SELECT count(*) FROM publish_jobs),       0::bigint, p_label || ' publish_jobs');
  PERFORM bp_test.assert_eq((SELECT count(*) FROM publish_attempts),   0::bigint, p_label || ' publish_attempts');
  PERFORM bp_test.assert_eq((SELECT count(*) FROM tenants),            0::bigint, p_label || ' tenants');
  PERFORM bp_test.assert_eq((SELECT count(*) FROM escalation_events),  0::bigint, p_label || ' escalation_events');
  PERFORM bp_test.assert_eq((SELECT count(*) FROM jobs),               0::bigint, p_label || ' jobs');
  PERFORM bp_test.assert_eq((SELECT count(*) FROM audit_events),       0::bigint, p_label || ' audit_events');
  PERFORM bp_test.assert_eq((SELECT count(*) FROM platform_posts),     0::bigint, p_label || ' platform_posts');
  PERFORM bp_test.assert_eq(bp_test.e04(bp_test.u('JA_DUE')), 0::bigint, p_label || ' an UPDATE of JA_DUE touches zero rows');
  PERFORM bp_test.assert_eq(bp_test.e04(bp_test.u('JB_DUE')), 0::bigint, p_label || ' an UPDATE of JB_DUE touches zero rows');
  PERFORM bp_test.expect_error(format($q$INSERT INTO escalation_events (tenant_id, workspace_id, reason_code, subject_type, subject_id)
                                          VALUES (%L, %L, 'unknown_outcome', 'publish_job', %L)$q$, bp_test.u('tA'), bp_test.u('wsA1'), bp_test.u('JA_DUE')),
                               '42501', p_label || ' INSERT escalation_events for tA');
  PERFORM bp_test.expect_error(format($q$INSERT INTO escalation_events (tenant_id, workspace_id, reason_code, subject_type, subject_id)
                                          VALUES (%L, %L, 'unknown_outcome', 'publish_job', %L)$q$, bp_test.u('tB'), bp_test.u('wsB1'), bp_test.u('JB_DUE')),
                               '42501', p_label || ' INSERT escalation_events for tB');
  PERFORM bp_test.expect_error(format($q$SELECT * FROM record_late_published(%L, 'ref-66', NULL)$q$, bp_test.pa('JA_FT_PLAIN', 1)),
                               'BP007', p_label || ' record_late_published of a tA attempt');
  PERFORM bp_test.expect_error(format($q$SELECT * FROM record_reconcile_event(%L, %L, 'needs_human', NULL, NULL, '{}'::jsonb)$q$,
                                      bp_test.u('JA_RECONCILING'), bp_test.nonce('n1')), 'BP007', p_label || ' record_reconcile_event');
END $f$;

-- (a) the AC: app.tenant_id = tA and no claim
\c - bp_test_worker
SELECT bp_test.as_tenant('tA');
SELECT bp_test.t_ac66('AC-66 GUC=tA, no claim:');
-- (b) the same with tB, with an empty value and with no value at all: the GUC is not a way in
SELECT bp_test.as_tenant('tB');
SELECT bp_test.t_ac66('AC-66 GUC=tB, no claim:');
\c - bp_test_worker
SELECT bp_test.t_ac66('AC-66 no GUC, no claim:');
SELECT bp_test.no_tenant();
SELECT bp_test.t_ac66('AC-66 empty GUC, no claim:');
-- (c) an explicit transaction changes nothing
BEGIN;
SELECT bp_test.as_tenant('tA');
SELECT bp_test.t_ac66('AC-66 GUC=tA inside BEGIN, no claim:');
ROLLBACK;
-- (d) the login that is a member of app AND worker is a worker session as well (strict reading)
\c - bp_test_dual
SELECT bp_test.as_tenant('tA');
SELECT bp_test.assert_eq((SELECT count(*) FROM publish_jobs), 0::bigint, 'AC-66 dual login: no publish_jobs');
SELECT bp_test.assert_eq((SELECT count(*) FROM tenants), 0::bigint, 'AC-66 dual login: no tenants');

\c - postgres
SELECT bp_test.assert_unchanged('ac66');
SELECT bp_test.assert_eq((SELECT count(*) FROM escalation_events), :esc_before::bigint, 'AC-66 no escalation row was written');
SELECT bp_test.pass('AC-66');
