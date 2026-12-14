-- covers: AC-25
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-25 Audit rows cannot be forged (SPEC §2.7 audit_events_authz, §3.3, finding L-1).
\c - postgres
-- builds an INSERT for audit_events: kind, actor, event type, tenant (default tA)
CREATE FUNCTION bp_test.audit_ins(p_kind text, p_actor uuid, p_type text, p_tenant text DEFAULT 'tA') RETURNS text
LANGUAGE sql AS $$
  SELECT format($q$INSERT INTO audit_events (tenant_id, workspace_id, event_type, actor_kind, actor_ref, entity_type, entity_id, summary)
                   VALUES (%L, %L, %L, %L, %L, 'publish_job', %L, 'SYNTHETIC')$q$,
                bp_test.u(p_tenant), bp_test.u('wsA1'), p_type, p_kind, p_actor, bp_test.u('JA_UNKNOWN'))
$$;
CREATE FUNCTION bp_test.t_ac25_reserved(p_kind text, p_actor uuid) RETURNS void LANGUAGE plpgsql AS $f$
DECLARE v_type text;
BEGIN
  FOREACH v_type IN ARRAY ARRAY['publish_job.unknown_resolved', 'publish_job.unknown_cancelled', 'publish_job.late_published',
                                'publish_job.operator_released', 'publish_job.operator_cancelled',
                                'publish_job.tenant_mismatch_changed', 'publish_job.duplicate_post_detected'] LOOP
    PERFORM bp_test.expect_error(bp_test.audit_ins(p_kind, p_actor, v_type), 'BP006',
                                 'AC-25 reserved type ' || v_type || ' as ' || current_user);
  END LOOP;
END $f$;

\c - bp_test_app
SELECT bp_test.as_tenant('tA');
-- (a) occurred_at is the database's, and the hash covers it
DO $$
DECLARE
  r        audit_events%ROWTYPE;
  v_prev   bytea;
  v_expect bytea;
BEGIN
  INSERT INTO audit_events (tenant_id, workspace_id, event_type, actor_kind, entity_type, entity_id, summary, detail, occurred_at)
  VALUES (bp_test.u('tA'), bp_test.u('wsA1'), 'test.synthetic', 'system', 'tenant', bp_test.u('tA'), 'SYNTHETIC', '{"k": "v"}', timestamptz '2000-01-01 00:00:00+00')
  RETURNING * INTO r;
  PERFORM bp_test.assert_eq(r.occurred_at, now(), 'AC-25a occurred_at is now(), not the supplied 2000-01-01');
  SELECT a.row_hash INTO v_prev FROM audit_events a WHERE a.tenant_id = r.tenant_id AND a.seq < r.seq ORDER BY a.seq DESC LIMIT 1;
  v_expect := sha256(convert_to(
      coalesce(encode(v_prev, 'hex'), 'genesis') || '|' || r.tenant_id::text || '|' || r.id::text || '|' ||
      r.event_type || '|' || r.entity_type || '|' || coalesce(r.entity_id::text, '') || '|' ||
      r.occurred_at::text || '|' || r.detail::text, 'UTF8'));
  PERFORM bp_test.assert_eq(r.row_hash, v_expect, 'AC-25a row_hash equals the chain formula over the stored occurred_at');
  PERFORM bp_test.assert_eq(r.prev_hash, v_prev, 'AC-25a prev_hash is the previous row''s hash');
END $$;
-- (b) agent is not an app actor
SELECT bp_test.expect_error(bp_test.audit_ins('agent', NULL, 'test.synthetic'), 'BP006', 'AC-25b app writes actor_kind agent');
-- (c) user rows need an active member of THIS tenant as actor_ref
SELECT bp_test.expect_error(bp_test.audit_ins('user', bp_test.u('uB_admin'), 'test.synthetic'), 'BP006', 'AC-25c user of another tenant');
SELECT bp_test.expect_error(bp_test.audit_ins('user', bp_test.u('uA_revoked'), 'test.synthetic'), 'BP006', 'AC-25c user with a revoked membership');
SELECT bp_test.expect_error(bp_test.audit_ins('user', gen_random_uuid(), 'test.synthetic'), 'BP006', 'AC-25c a random actor_ref');
SELECT bp_test.expect_error(bp_test.audit_ins('user', NULL, 'test.synthetic'), 'BP006', 'AC-25c user with no actor_ref');
-- (d) a real member succeeds; so do system and external
SELECT bp_test.assert_eq(bp_test.rows_affected(bp_test.audit_ins('user', bp_test.u('uA_editor'), 'test.synthetic')), 1::bigint, 'AC-25d uA_editor may be the actor');
SELECT bp_test.assert_eq(bp_test.rows_affected(bp_test.audit_ins('system', NULL, 'test.synthetic')), 1::bigint, 'AC-25d app may write system');
SELECT bp_test.assert_eq(bp_test.rows_affected(bp_test.audit_ins('external', NULL, 'test.synthetic')), 1::bigint, 'AC-25d app may write external');
-- (e) the seven reserved types belong to the guard functions
SELECT bp_test.t_ac25_reserved('user', bp_test.u('uA_editor'));
-- tenant isolation: a row for tB cannot be written under tA
SELECT bp_test.expect_error(bp_test.audit_ins('system', NULL, 'test.synthetic', 'tB'), '42501', 'AC-25 insert for another tenant violates RLS');

\c - bp_test_worker
BEGIN;
SELECT bp_test.as_tenant('tA');
SELECT bp_test.assert_eq((SELECT count(*) FROM claim_publish_job(bp_test.u('JA_DUE'), bp_test.nonce('n25'), 60)), 1::bigint, 'AC-25 the worker is bound to tA (D-5: a worker writes only inside a claim)');
SELECT bp_test.expect_error(bp_test.audit_ins('user', bp_test.u('uA_editor'), 'test.synthetic'), 'BP006', 'AC-25 worker writes actor_kind user');
SELECT bp_test.expect_error(bp_test.audit_ins('external', NULL, 'test.synthetic'), 'BP006', 'AC-25 worker writes actor_kind external');
SELECT bp_test.t_ac25_reserved('system', NULL);
SELECT bp_test.assert_eq(bp_test.rows_affected(bp_test.audit_ins('agent', NULL, 'test.synthetic')), 1::bigint, 'AC-25 worker may write agent');
SELECT bp_test.assert_eq(bp_test.rows_affected(bp_test.audit_ins('system', NULL, 'test.synthetic')), 1::bigint, 'AC-25 worker may write system');
COMMIT;

\c - brandpilot_migrator
SELECT bp_test.as_tenant('tA');
SELECT bp_test.t_ac25_reserved('system', NULL);
SELECT bp_test.expect_error(bp_test.audit_ins('system', NULL, 'test.synthetic'), 'BP006', 'AC-25 the table owner is caller class other');

\c - bp_test_dual
SELECT bp_test.as_tenant('tA');
SELECT bp_test.expect_error(bp_test.audit_ins('system', NULL, 'test.synthetic'), 'BP006', 'AC-25 an app+worker login is ambiguous');

-- F-1 (SPEC §1.4, resolved in phase B, bp-reviewer item 5): a writer cannot choose audit_events.seq. The probe used to only
-- report; it now FAILS if the writer's seq is stored. The stored seq must not be the 1 that was asked for.
\c - bp_test_app
SELECT bp_test.as_tenant('tA');
DO $$
DECLARE v_seq bigint; v_err text;
BEGIN
  v_err := bp_test.error_text(format($q$INSERT INTO audit_events (seq, tenant_id, workspace_id, event_type, actor_kind, entity_type, entity_id, summary)
                                         OVERRIDING SYSTEM VALUE
                                         VALUES (1, %L, %L, 'test.f1_probe', 'system', 'tenant', %L, 'SYNTHETIC F-1 probe')$q$,
                                      bp_test.u('tA'), bp_test.u('wsA1'), bp_test.u('tA')));
  IF v_err IS NOT NULL THEN
    RAISE NOTICE 'F-1 PROBE: OVERRIDING SYSTEM VALUE is refused (%)', v_err;
  ELSE
    SELECT seq INTO v_seq FROM audit_events WHERE event_type = 'test.f1_probe' AND tenant_id = bp_test.u('tA');
    IF v_seq = 1 THEN
      RAISE EXCEPTION 'FAIL AC-25 F-1: a writer chose audit_events.seq (stored seq = 1)';
    ELSE
      RAISE NOTICE 'F-1 PROBE: the trigger reassigned seq (stored seq = %)', v_seq;
    END IF;
  END IF;
END $$;

\c - postgres
SELECT bp_test.pass('AC-25');
