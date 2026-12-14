-- covers: AC-76
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-76 Guard functions refuse a mismatched context (SPEC §2.12.5, §3.8). JA_RECON = JA_RECONCILING and
-- JA_RECON2 = JA_RECON_FOR_MARKER (two claimable reconciling jobs of tA, §4.5).
\c - postgres
SELECT bp_test.snap_take('ac76', 'publish_jobs', ARRAY[bp_test.u('JA_RECON_FOR_MARKER')::text, bp_test.u('JB_RECONCILING')::text, bp_test.u('JA_FT_PLAIN')::text]);
SELECT count(*) AS recon_before FROM reconciliation_events \gset


\c - bp_test_worker
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_reconcile_job(bp_test.u('JA_RECONCILING'), bp_test.nonce('n1'), 60)), 1::bigint, 'AC-76 bound to JA_RECON');

SELECT bp_test.expect_error(format($q$SELECT * FROM record_reconcile_event(%L, %L, 'needs_human', NULL, NULL, '{}'::jsonb)$q$, bp_test.u('JA_RECON_FOR_MARKER'), bp_test.nonce('n1')),
                            'BP007', 'AC-76 record_reconcile_event of another job (JA_RECON2)', 'worker_context_violation');
SELECT bp_test.expect_error(format($q$SELECT * FROM record_reconcile_event(%L, %L, 'needs_human', NULL, NULL, '{}'::jsonb)$q$, bp_test.u('JA_RECONCILING'), bp_test.nonce('n2')),
                            'BP007', 'AC-76 record_reconcile_event with another nonce', 'worker_context_violation');
SELECT bp_test.expect_error(format($q$SELECT * FROM record_late_published(%L, 'ref-76', NULL)$q$, bp_test.pa('JA_FT_PLAIN', 1)),
                            'BP007', 'AC-76 record_late_published of an attempt of another tA job', 'worker_context_violation');
SELECT bp_test.assert_eq((SELECT count(*) FROM record_late_published(bp_test.pa('JB_RECONCILING', 1), 'ref-76', NULL)), 0::bigint,
                         'AC-76 record_late_published of a tB attempt returns zero rows');
-- a tB attempt that is also the one of a job with an open escalation
SELECT bp_test.assert_eq((SELECT count(*) FROM record_late_published(bp_test.pa('JB_UNKNOWN', 1), 'ref-76', NULL)), 0::bigint,
                         'AC-76 record_late_published of the tB JB_UNKNOWN attempt returns zero rows');

-- the control: the bound job, the bound nonce
SELECT bp_test.assert_eq((SELECT count(*) FROM record_reconcile_event(bp_test.u('JA_RECONCILING'), bp_test.nonce('n1'), 'needs_human', NULL, NULL, '{}'::jsonb)), 1::bigint,
                         'AC-76 control: the bound job and nonce are accepted');

-- GUC switched to tB while bound to tA: every one of them raises BP007, including the tB attempt, which was zero rows
SELECT set_config('app.tenant_id', bp_test.u('tB')::text, false);
SELECT bp_test.expect_error(format($q$SELECT * FROM record_reconcile_event(%L, %L, 'needs_human', NULL, NULL, '{}'::jsonb)$q$, bp_test.u('JA_RECON_FOR_MARKER'), bp_test.nonce('n1')),
                            'BP007', 'AC-76 GUC=tB: record_reconcile_event of another job', 'worker_context_violation');
SELECT bp_test.expect_error(format($q$SELECT * FROM record_reconcile_event(%L, %L, 'needs_human', NULL, NULL, '{}'::jsonb)$q$, bp_test.u('JA_RECONCILING'), bp_test.nonce('n2')),
                            'BP007', 'AC-76 GUC=tB: record_reconcile_event with another nonce', 'worker_context_violation');
SELECT bp_test.expect_error(format($q$SELECT * FROM record_reconcile_event(%L, %L, 'needs_human', NULL, NULL, '{}'::jsonb)$q$, bp_test.u('JA_RECONCILING'), bp_test.nonce('n1')),
                            'BP007', 'AC-76 GUC=tB: even the bound job and nonce', 'worker_context_violation: app.tenant_id differs from the bound tenant');
SELECT bp_test.expect_error(format($q$SELECT * FROM record_late_published(%L, 'ref-76', NULL)$q$, bp_test.pa('JA_FT_PLAIN', 1)),
                            'BP007', 'AC-76 GUC=tB: record_late_published of a tA attempt', 'worker_context_violation');
SELECT bp_test.expect_error(format($q$SELECT * FROM record_late_published(%L, 'ref-76', NULL)$q$, bp_test.pa('JB_RECONCILING', 1)),
                            'BP007', 'AC-76 GUC=tB: record_late_published of a tB attempt', 'worker_context_violation');
-- back to the bound tenant: allowed again
SELECT set_config('app.tenant_id', bp_test.u('tA')::text, false);
SELECT bp_test.assert_eq((SELECT count(*) FROM record_late_published(bp_test.pa('JB_RECONCILING', 1), 'ref-76', NULL)), 0::bigint,
                         'AC-76 GUC back to tA: the tB attempt is zero rows again, not an error');
ROLLBACK;

-- an unbound worker calling the guard functions: BP007, whatever the GUC says
SELECT bp_test.as_tenant('tA');
SELECT bp_test.expect_error(format($q$SELECT * FROM record_reconcile_event(%L, %L, 'needs_human', NULL, NULL, '{}'::jsonb)$q$, bp_test.u('JA_RECONCILING'), bp_test.nonce('n1')),
                            'BP007', 'AC-76 unbound, GUC=tA: record_reconcile_event', 'worker_context_violation');
SELECT bp_test.expect_error(format($q$SELECT * FROM record_late_published(%L, 'ref-76', NULL)$q$, bp_test.pa('JA_FT_PLAIN', 1)),
                            'BP007', 'AC-76 unbound, GUC=tA: record_late_published', 'worker_context_violation');

-- worker bound to a generic job: record_late_published must still stay inside the job's tenant (zero rows for tB)
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_job(bp_test.jid('GA_QUEUED'), bp_test.nonce('n5'), 60)), 1::bigint, 'AC-76 bound to a generic job (tA)');
SELECT bp_test.assert_eq((SELECT count(*) FROM record_late_published(bp_test.pa('JB_RECONCILING', 1), 'ref-76', NULL)), 0::bigint,
                         'AC-76 a job-kind context in tA: a tB attempt is invisible');
ROLLBACK;

\c - postgres
SELECT bp_test.assert_eq((SELECT count(*) FROM reconciliation_events), :recon_before::bigint, 'AC-76 no reconciliation event was written (the control was rolled back)');

-- regression: the app, under its own tenant, still resolves
\c - bp_test_app
SELECT bp_test.as_tenant('tA');
SELECT bp_test.assert_eq((SELECT state FROM resolve_unknown_publish_job(bp_test.u('JA_UNKNOWN'), 1, bp_test.u('uA_admin'), 'not_published', NULL, 'checked the page')),
                         'queued', 'AC-76 regression: resolve_unknown_publish_job works for the app under app.tenant_id = tA');

\c - postgres
SELECT bp_test.assert_unchanged('ac76');
SELECT bp_test.pass('AC-76');
