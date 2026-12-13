-- covers: AC-31
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-31 Forbidden edges are rejected (SPEC §2.6, §3.4). Every ordered pair (from, to) of the 14 states
-- that is not an edge of §2.6, tried as the worker and as the app, each in its own sub-transaction.
--
-- A2: the order of checks (§0) puts BP005 (tenant_mismatch lock) before BP001. Every `quarantined` job
-- has last_error code tenant_mismatch (§2.5.1, AC-35), so a forbidden pair out of `quarantined` raises
-- BP005, not the BP001 the AC text says. This test follows the §0 order and says so in its labels.
\c - postgres
SELECT bp_test.assert_eq((SELECT count(*) FROM bp_test.edges), 44::bigint, 'AC-31 harness: bp_test.edges holds the 44 edges of §2.6');

CREATE FUNCTION bp_test.state_job(p_state text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
  SELECT bp_test.u(CASE p_state
    WHEN 'queued' THEN 'JA_DUE'               WHEN 'paused' THEN 'JA_PAUSED'          WHEN 'held' THEN 'JA_HELD'
    WHEN 'rate_limited' THEN 'JA_RATE_DUE'    WHEN 'needs_reauth' THEN 'JA_NEEDS_REAUTH'
    WHEN 'sending' THEN 'JA_SENDING_LIVE'     WHEN 'reconciling' THEN 'JA_RECONCILING'
    WHEN 'published' THEN 'JA_PUBLISHED'      WHEN 'failed_retryable' THEN 'JA_RETRY_DUE'
    WHEN 'failed_terminal' THEN 'JA_FT_PLAIN' WHEN 'unknown_needs_review' THEN 'JA_UNKNOWN'
    WHEN 'assisted_pending' THEN 'JA_ASSISTED' WHEN 'cancelled' THEN 'JA_CANCELLED'
    WHEN 'quarantined' THEN 'JA_QUARANTINED' END)
$$;

CREATE FUNCTION bp_test.t_ac31_pairs(p_label text) RETURNS integer LANGUAGE plpgsql AS $f$
DECLARE
  v_states text[] := ARRAY['queued', 'paused', 'held', 'rate_limited', 'needs_reauth', 'sending', 'reconciling',
                           'published', 'failed_retryable', 'failed_terminal', 'unknown_needs_review',
                           'assisted_pending', 'cancelled', 'quarantined'];
  s text;
  t text;
  n integer := 0;
BEGIN
  FOREACH s IN ARRAY v_states LOOP
    FOREACH t IN ARRAY v_states LOOP
      CONTINUE WHEN s = t;
      CONTINUE WHEN EXISTS (SELECT 1 FROM bp_test.edges e WHERE e.from_state = s AND e.to_state = t);
      n := n + 1;
      PERFORM bp_test.expect_error(
        format('UPDATE publish_jobs SET state = %L, version = version + 1 WHERE id = %L', t, bp_test.state_job(s)),
        CASE WHEN s = 'quarantined' THEN 'BP005' ELSE 'BP001' END,
        format('AC-31 %s: %s -> %s', p_label, s, t));
    END LOOP;
  END LOOP;
  RETURN n;
END $f$;

CREATE FUNCTION bp_test.pj_ins(p_state text, p_att integer, p_lease boolean, p_err text, p_tag text) RETURNS text
LANGUAGE sql AS $$
  SELECT format($q$INSERT INTO publish_jobs (id, tenant_id, workspace_id, publish_request_id, content_item_id, content_version_id,
                                            content_hash, approval_request_id, connected_account_id, format, state, attempt_count,
                                            idempotency_key, last_error, lease_owner, lease_until)
                   SELECT gen_random_uuid(), tenant_id, workspace_id, publish_request_id, content_item_id, content_version_id,
                          content_hash, approval_request_id, connected_account_id, format, %L, %s, %L, %L::jsonb, %s, %s
                     FROM publish_jobs WHERE id = %L$q$,
                p_state, p_att, md5(p_tag) || md5('k' || p_tag), p_err,
                CASE WHEN p_lease THEN quote_literal('synthetic-owner-insert-test') ELSE 'NULL' END,
                CASE WHEN p_lease THEN 'now() + interval ''1 hour''' ELSE 'NULL' END,
                bp_test.u('JA_DUE'))
$$;

CREATE FUNCTION bp_test.t_ac31_inserts(p_label text) RETURNS void LANGUAGE plpgsql AS $f$
DECLARE s text;
BEGIN
  -- a row may start only in queued or assisted_pending (BP001) and must start clean (BP003)
  FOREACH s IN ARRAY ARRAY['paused', 'held', 'rate_limited', 'needs_reauth', 'sending', 'reconciling', 'published',
                           'failed_retryable', 'failed_terminal', 'unknown_needs_review', 'cancelled', 'quarantined'] LOOP
    PERFORM bp_test.expect_error(bp_test.pj_ins(s, 0, false, NULL, p_label || s), 'BP001', format('AC-31 %s: insert starting in %s', p_label, s));
  END LOOP;
  PERFORM bp_test.expect_error(bp_test.pj_ins('queued', 1, false, NULL, p_label || 'a'), 'BP003', 'AC-31 ' || p_label || ': insert with attempt_count 1');
  PERFORM bp_test.expect_error(bp_test.pj_ins('queued', 0, true,  NULL, p_label || 'b'), 'BP003', 'AC-31 ' || p_label || ': insert with a lease');
  PERFORM bp_test.expect_error(bp_test.pj_ins('queued', 0, false, '{"code": "x"}', p_label || 'c'), 'BP003', 'AC-31 ' || p_label || ': insert with a last_error');
  PERFORM bp_test.assert_eq(bp_test.rows_affected(bp_test.pj_ins('queued', 0, false, NULL, p_label || 'd')), 1::bigint, 'AC-31 ' || p_label || ': a clean queued insert is allowed');
  PERFORM bp_test.assert_eq(bp_test.rows_affected(bp_test.pj_ins('assisted_pending', 0, false, NULL, p_label || 'e')), 1::bigint, 'AC-31 ' || p_label || ': a clean assisted_pending insert is allowed');
END $f$;

\c - bp_test_worker
SELECT bp_test.as_tenant('tA');
SELECT bp_test.t_ac31_pairs('worker') AS pairs_worker \gset
\echo AC-31: forbidden pairs covered as worker = :pairs_worker (expected 14*13 - 44 = 138)
SELECT bp_test.assert_eq(:pairs_worker, 138, 'AC-31 worker: every forbidden pair was covered');
BEGIN;
SELECT bp_test.t_ac31_inserts('w');
ROLLBACK;
-- same-state updates: open states are fine, terminal states are not
SELECT bp_test.assert_eq(bp_test.rows_affected(format('UPDATE publish_jobs SET version = version WHERE id = %L', bp_test.u('JA_DUE'))), 1::bigint, 'AC-31 same-state update of an open job is allowed');
SELECT bp_test.expect_error(format('UPDATE publish_jobs SET version = version WHERE id = %L', bp_test.u('JA_PUBLISHED')), 'BP002', 'AC-31 same-state update of a published job');
SELECT bp_test.expect_error(format('UPDATE publish_jobs SET version = version WHERE id = %L', bp_test.u('JA_CANCELLED')), 'BP002', 'AC-31 same-state update of a cancelled job');
SELECT bp_test.expect_error(format('UPDATE publish_jobs SET version = version WHERE id = %L', bp_test.u('JA_FT_PLAIN')), 'BP002', 'AC-31 same-state update of a failed_terminal job');
SELECT bp_test.expect_error(format('UPDATE publish_jobs SET version = version WHERE id = %L', bp_test.u('JA_QUARANTINED')), 'BP005', 'AC-31 same-state update of a quarantined job');

\c - bp_test_app
SELECT bp_test.as_tenant('tA');
SELECT bp_test.t_ac31_pairs('app') AS pairs_app \gset
\echo AC-31: forbidden pairs covered as app = :pairs_app (expected 138)
SELECT bp_test.assert_eq(:pairs_app, 138, 'AC-31 app: every forbidden pair was covered');
BEGIN;
SELECT bp_test.t_ac31_inserts('a');
ROLLBACK;
SELECT bp_test.expect_error(format('UPDATE publish_jobs SET version = version WHERE id = %L', bp_test.u('JA_PUBLISHED')), 'BP002', 'AC-31 app same-state update of a published job');

\c - postgres
SELECT bp_test.pass('AC-31');
