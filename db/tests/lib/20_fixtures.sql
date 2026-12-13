-- =============================================================================
-- lib/20_fixtures.sql  (SPEC §4.5 "Data")
-- Run as superuser (postgres) on bp_template AFTER up and validate.
-- session_replication_role = replica switches off every trigger (including the guard
-- triggers) and foreign-key checks, so fixtures can sit in states that the guards would
-- refuse to create. The file ends with an FK re-check and a state-coverage check.
--
-- ALL data is SYNTHETIC. IDs are deterministic: bp_test.u('<NAME>') = md5('bp-b15:<NAME>')::uuid
-- (see lib/10_helpers.sql), bp_test.jid('<NAME>') for `jobs`, bp_test.pa('<JOB>', n) for attempts.
-- Times are relative to the load's now(); a test that needs a tight window restamps the row
-- itself (AC-45, AC-46). Everything "live" is live for one hour, "expired" is expired 1 minute ago.
--
-- ID header (NAME -> what it is)
--   tA, tB                        tenants                  wsA1, wsA2 (tA), wsB1 (tB)   workspaces
--   uA_owner uA_admin uA2_admin uA_approver uA_editor uA_viewer uA_revoked   users of tA
--   uB_admin                      user of tB
--   CA_A1 CA_A2 CA_B1             connected accounts (instagram)
--   CI_A CV_A  CI_B CV_B          content item / version per tenant
--   AR_A_PENDING AR_A_APPROVED AR_A_REJECTED AR_B_APPROVED   approval requests
--   PR_A PR_B                     publish requests
--   JA_* (tA) JB_* (tB)           publish jobs, one per scenario (see the table below)
--   GA_* (tA) GB_QUEUED (tB)      generic `jobs` rows
--   PP_JA_PUBLISHED               the platform post of JA_PUBLISHED
--   ESC_*                         escalation events; RE_A_1 a reconciliation event; AE_A_1 an approval event
--   ELINK_A_PENDING ELINK_A_APPROVED  external approval links
-- =============================================================================
\set ON_ERROR_STOP 1
SET session_replication_role = replica;

-- ---------- tenants, workspaces, users, memberships ----------
INSERT INTO tenants (id, name) VALUES
  (bp_test.u('tA'), 'SYNTHETIC tenant A'), (bp_test.u('tB'), 'SYNTHETIC tenant B');
INSERT INTO workspaces (id, tenant_id, name, slug) VALUES
  (bp_test.u('wsA1'), bp_test.u('tA'), 'SYNTHETIC A1', 'synthetic-a1'),
  (bp_test.u('wsA2'), bp_test.u('tA'), 'SYNTHETIC A2', 'synthetic-a2'),
  (bp_test.u('wsB1'), bp_test.u('tB'), 'SYNTHETIC B1', 'synthetic-b1');

INSERT INTO users (id, email_hash, email_ciphertext, display_name)
SELECT bp_test.u(n), decode(md5('bp-b15-user:' || n), 'hex'), '\x00', 'SYNTHETIC ' || n
  FROM unnest(ARRAY['uA_owner', 'uA_admin', 'uA2_admin', 'uA_approver', 'uA_editor', 'uA_viewer',
                    'uA_revoked', 'uB_admin']) AS n;

INSERT INTO memberships (id, tenant_id, user_id, workspace_id, role, revoked_at)
SELECT bp_test.u('M_' || v.usr), bp_test.u(v.ten), bp_test.u(v.usr),
       CASE WHEN v.ws IS NULL THEN NULL ELSE bp_test.u(v.ws) END, v.role,
       CASE WHEN v.revoked THEN now() - interval '1 day' END
  FROM (VALUES
    ('uA_owner',    'tA', NULL::text, 'tenant_owner',    false),
    ('uA_admin',    'tA', 'wsA1',     'workspace_admin', false),
    ('uA2_admin',   'tA', 'wsA2',     'workspace_admin', false),
    ('uA_approver', 'tA', 'wsA1',     'approver',        false),
    ('uA_editor',   'tA', 'wsA1',     'editor',          false),
    ('uA_viewer',   'tA', 'wsA1',     'viewer',          false),
    ('uA_revoked',  'tA', 'wsA1',     'approver',        true),
    ('uB_admin',    'tB', 'wsB1',     'workspace_admin', false)
  ) AS v(usr, ten, ws, role, revoked);

-- ---------- platform: connections, accounts, capability snapshots ----------
INSERT INTO social_connections (id, tenant_id, workspace_id, platform, login_path)
SELECT bp_test.u('SC_' || v.ws), bp_test.u(v.ten), bp_test.u(v.ws), 'instagram', 'instagram_login'
  FROM (VALUES ('tA', 'wsA1'), ('tA', 'wsA2'), ('tB', 'wsB1')) AS v(ten, ws);
INSERT INTO connected_accounts (id, tenant_id, workspace_id, connection_id, platform, external_account_id,
                                account_type, display_name)
SELECT bp_test.u(v.acct), bp_test.u(v.ten), bp_test.u(v.ws), bp_test.u('SC_' || v.ws), 'instagram',
       'SYNTH-IG-' || v.acct, 'business', 'SYNTHETIC ' || v.acct
  FROM (VALUES ('tA', 'wsA1', 'CA_A1'), ('tA', 'wsA2', 'CA_A2'), ('tB', 'wsB1', 'CA_B1')) AS v(ten, ws, acct);
INSERT INTO capability_snapshots (id, tenant_id, connected_account_id, platform, source, adapter_version,
                                  platform_api_version, account_type, capabilities, captured_at, expires_at)
SELECT bp_test.u('CS_' || v.acct), bp_test.u(v.ten), bp_test.u(v.acct), 'instagram', 'static_matrix',
       'synthetic-0', 'v0', 'business',
       '{"publish.image": {"status": "available"}, "publish.video": {"status": "unknown"}}'::jsonb,
       now(), now() + interval '1 day'
  FROM (VALUES ('tA', 'CA_A1'), ('tA', 'CA_A2'), ('tB', 'CA_B1')) AS v(ten, acct);

-- ---------- content and approvals ----------
INSERT INTO content_items (id, tenant_id, workspace_id, content_type, created_by_kind, current_version_id, approved_version_id)
VALUES (bp_test.u('CI_A'), bp_test.u('tA'), bp_test.u('wsA1'), 'post', 'user', bp_test.u('CV_A'), bp_test.u('CV_A')),
       (bp_test.u('CI_B'), bp_test.u('tB'), bp_test.u('wsB1'), 'post', 'user', bp_test.u('CV_B'), bp_test.u('CV_B'));
INSERT INTO content_versions (id, tenant_id, content_item_id, version, body, content_hash, created_by_kind) VALUES
  (bp_test.u('CV_A'), bp_test.u('tA'), bp_test.u('CI_A'), 1, '{}'::jsonb, md5('fx-a-1') || md5('fx-a-2'), 'user'),
  (bp_test.u('CV_B'), bp_test.u('tB'), bp_test.u('CI_B'), 1, '{}'::jsonb, md5('fx-b-1') || md5('fx-b-2'), 'user');

INSERT INTO approval_requests (id, tenant_id, workspace_id, content_item_id, content_version_id, content_hash,
                               status, requested_by, decided_at, decided_by)
SELECT bp_test.u(v.name), bp_test.u(v.ten), bp_test.u(v.ws), bp_test.u(v.ci), bp_test.u(v.cv),
       md5('fx-' || v.k || '-1') || md5('fx-' || v.k || '-2'), v.status, bp_test.u('uA_editor'),
       CASE WHEN v.status <> 'pending' THEN now() - interval '1 day' END,
       CASE WHEN v.status <> 'pending' THEN bp_test.u('uA_approver') END
  FROM (VALUES
    ('AR_A_PENDING',  'tA', 'wsA1', 'CI_A', 'CV_A', 'a', 'pending'),
    ('AR_A_APPROVED', 'tA', 'wsA1', 'CI_A', 'CV_A', 'a', 'approved'),
    ('AR_A_REJECTED', 'tA', 'wsA1', 'CI_A', 'CV_A', 'a', 'rejected'),
    ('AR_B_APPROVED', 'tB', 'wsB1', 'CI_B', 'CV_B', 'b', 'approved')
  ) AS v(name, ten, ws, ci, cv, k, status);

INSERT INTO approval_events (id, tenant_id, approval_request_id, action, actor_kind, actor_ref)
VALUES (bp_test.u('AE_A_1'), bp_test.u('tA'), bp_test.u('AR_A_PENDING'), 'requested', 'user', bp_test.u('uA_editor'));
INSERT INTO external_approval_links (id, tenant_id, approval_request_id, token_hash, recipient_label, expires_at)
VALUES (bp_test.u('ELINK_A_PENDING'),  bp_test.u('tA'), bp_test.u('AR_A_PENDING'),
        decode(md5('elink-pending'), 'hex'),  'SYNTHETIC reviewer 1', now() + interval '1 day'),
       (bp_test.u('ELINK_A_APPROVED'), bp_test.u('tA'), bp_test.u('AR_A_APPROVED'),
        decode(md5('elink-approved'), 'hex'), 'SYNTHETIC reviewer 2', now() + interval '1 day');

INSERT INTO publish_requests (id, tenant_id, workspace_id, content_item_id, content_version_id, content_hash,
                              approval_request_id, client_idempotency_key, request_hash)
VALUES (bp_test.u('PR_A'), bp_test.u('tA'), bp_test.u('wsA1'), bp_test.u('CI_A'), bp_test.u('CV_A'),
        md5('fx-a-1') || md5('fx-a-2'), bp_test.u('AR_A_APPROVED'), 'synthetic-key-a-0001', '\x00'),
       (bp_test.u('PR_B'), bp_test.u('tB'), bp_test.u('wsB1'), bp_test.u('CI_B'), bp_test.u('CV_B'),
        md5('fx-b-1') || md5('fx-b-2'), bp_test.u('AR_B_APPROVED'), 'synthetic-key-b-0001', '\x00');

-- ---------- publish jobs ----------
-- One row per scenario. sched/nxt/lease are offsets from now(); lease NULL = no lease.
-- last_status = status of the LATEST attempt (earlier attempts are 'failed').
CREATE TEMP TABLE fx_jobs (
  name text, ten text, state text, sched interval, nxt interval, att int, maxatt int,
  err text, lease interval, last_status text
);
INSERT INTO fx_jobs VALUES
 ('JA_DUE',                'A', 'queued',               NULL, NULL, 0, 3, NULL, NULL, NULL),
 ('JA_FUTURE',             'A', 'queued',               interval '1 hour', NULL, 0, 3, NULL, NULL, NULL),
 ('JA_SOON',               'A', 'queued',               interval '1 hour', NULL, 0, 3, NULL, NULL, NULL),
 ('JA_NOT_DUE',            'A', 'rate_limited',         NULL, interval '1 hour', 0, 3, NULL, NULL, NULL),
 ('JA_RATE_DUE',           'A', 'rate_limited',         NULL, interval '-1 minute', 0, 3, NULL, NULL, NULL),
 ('JA_RETRY_DUE',          'A', 'failed_retryable',     NULL, interval '-1 minute', 1, 3, '{"code": "retryable", "category": "retryable"}', NULL, 'failed'),
 ('JA_RETRY_EXHAUSTED',    'A', 'failed_retryable',     NULL, interval '-1 minute', 3, 3, '{"code": "retryable", "category": "retryable"}', NULL, 'failed'),
 ('JA_LEASED',             'A', 'queued',               NULL, NULL, 0, 3, NULL, interval '1 hour', NULL),
 ('JA_EXPIRED_LEASE',      'A', 'queued',               NULL, NULL, 0, 3, NULL, interval '-1 minute', NULL),
 ('JA_FUTURE_CLAIMED',     'A', 'queued',               interval '1 hour', NULL, 0, 3, NULL, interval '1 hour', NULL),
 ('JA_AT_MAX',             'A', 'queued',               NULL, NULL, 3, 3, NULL, interval '1 hour', 'unknown'),
 ('JA_SENDING_LIVE',       'A', 'sending',              NULL, NULL, 1, 3, NULL, interval '1 hour', 'sending'),
 ('JA_SENDING_EXPIRED',    'A', 'sending',              NULL, NULL, 1, 3, NULL, interval '-1 minute', 'sending'),
 ('JA_RECONCILING',        'A', 'reconciling',          NULL, NULL, 1, 3, NULL, NULL, 'unknown'),
 ('JA_RECONCILING_NOT_DUE','A', 'reconciling',          NULL, interval '1 hour', 1, 3, NULL, NULL, 'unknown'),
 ('JA_RECON_FOR_MARKER',   'A', 'reconciling',          NULL, NULL, 1, 3, NULL, NULL, 'unknown'),
 ('JA_UNKNOWN',            'A', 'unknown_needs_review', NULL, NULL, 1, 3, '{"code": "unknown_outcome", "category": "unknown"}', NULL, 'unknown'),
 ('JA_UNKNOWN_EXHAUSTED',  'A', 'unknown_needs_review', NULL, NULL, 3, 3, '{"code": "unknown_outcome", "category": "unknown"}', NULL, 'unknown'),
 ('JA_LATE_QUEUED',        'A', 'queued',               NULL, NULL, 1, 3, NULL, NULL, 'unknown'),
 ('JA_FT_MISMATCH',        'A', 'failed_terminal',      NULL, NULL, 1, 3, '{"code": "tenant_mismatch", "category": "integrity"}', NULL, 'failed'),
 ('JA_QUARANTINED',        'A', 'quarantined',          NULL, NULL, 1, 3, '{"code": "tenant_mismatch", "category": "integrity"}', NULL, 'unknown'),
 ('JA_FT_PLAIN',           'A', 'failed_terminal',      NULL, NULL, 1, 3, '{"code": "terminal", "category": "terminal"}', NULL, 'failed'),
 ('JA_PUBLISHED',          'A', 'published',            NULL, NULL, 1, 3, NULL, NULL, 'published'),
 ('JA_CANCELLED',          'A', 'cancelled',            NULL, NULL, 0, 3, NULL, NULL, NULL),
 ('JA_CANCELLED_AFTER_SEND','A','cancelled',            NULL, NULL, 1, 3, NULL, NULL, 'unknown'),
 ('JA_ASSISTED',           'A', 'assisted_pending',     NULL, NULL, 0, 3, NULL, NULL, NULL),
 ('JA_PAUSED',             'A', 'paused',               NULL, NULL, 0, 3, NULL, NULL, NULL),
 ('JA_HELD',               'A', 'held',                 NULL, NULL, 0, 3, NULL, NULL, NULL),
 ('JA_NEEDS_REAUTH',       'A', 'needs_reauth',         NULL, NULL, 0, 3, NULL, NULL, NULL),
 ('JB_DUE',                'B', 'queued',               NULL, NULL, 0, 3, NULL, NULL, NULL),
 ('JB_FUTURE',             'B', 'queued',               interval '1 hour', NULL, 0, 3, NULL, NULL, NULL),
 ('JB_RECONCILING',        'B', 'reconciling',          NULL, NULL, 1, 3, NULL, NULL, 'unknown'),
 ('JB_UNKNOWN',            'B', 'unknown_needs_review', NULL, NULL, 1, 3, '{"code": "unknown_outcome", "category": "unknown"}', NULL, 'unknown');

INSERT INTO publish_jobs (id, tenant_id, workspace_id, publish_request_id, content_item_id, content_version_id,
                          content_hash, approval_request_id, connected_account_id, format, state, scheduled_for,
                          next_attempt_at, attempt_count, max_attempts, idempotency_key, last_error,
                          lease_owner, lease_until)
SELECT bp_test.u(f.name),
       bp_test.u('t' || f.ten), bp_test.u('ws' || f.ten || '1'), bp_test.u('PR_' || f.ten),
       bp_test.u('CI_' || f.ten), bp_test.u('CV_' || f.ten),
       md5('fx-' || lower(f.ten) || '-1') || md5('fx-' || lower(f.ten) || '-2'),
       bp_test.u('AR_' || f.ten || '_APPROVED'), bp_test.u('CA_' || f.ten || '1'),
       'image', f.state, now() + f.sched, now() + f.nxt, f.att, f.maxatt,
       md5(f.name) || md5('k:' || f.name), f.err::jsonb,
       CASE WHEN f.lease IS NOT NULL THEN bp_lease_digest('synthetic-owner-' || lower(f.name)) END,
       now() + f.lease
  FROM fx_jobs f;

-- Attempts: attempt n of a job with `att` attempts. Defaults are well in the past; a few jobs
-- have the exact timeline the ACs describe (J = call_deadline_at + 60 s).
INSERT INTO publish_attempts (id, tenant_id, publish_job_id, attempt_no, status, started_at, finished_at,
                              call_deadline_at)
SELECT bp_test.pa(f.name, n.n), bp_test.u('t' || f.ten), bp_test.u(f.name), n.n,
       CASE WHEN n.n = f.att THEN f.last_status ELSE 'failed' END,
       s.started, CASE WHEN n.n < f.att OR f.last_status NOT IN ('sending') THEN s.started + interval '5 seconds' END,
       s.started + s.dl
  FROM fx_jobs f
  CROSS JOIN LATERAL generate_series(1, f.att) AS n(n)
  CROSS JOIN LATERAL (
    SELECT CASE f.name
             WHEN 'JA_UNKNOWN'          THEN now() - interval '65 minutes'
             WHEN 'JA_RECONCILING'      THEN now() - interval '5 minutes'
             WHEN 'JA_RECON_FOR_MARKER' THEN now() - interval '15 minutes'
             WHEN 'JA_SENDING_EXPIRED'  THEN now() - interval '20 minutes'
             WHEN 'JA_SENDING_LIVE'     THEN now() - interval '1 minute'
             ELSE now() - interval '3 hours' + n.n * interval '10 minutes'
           END AS started,
           CASE f.name
             WHEN 'JA_UNKNOWN'          THEN interval '5 minutes'      -- deadline = now() - 60 min
             WHEN 'JA_RECONCILING'      THEN interval '270 seconds'    -- deadline = now() - 30 s
             WHEN 'JA_RECON_FOR_MARKER' THEN interval '5 minutes'      -- deadline = now() - 10 min
             WHEN 'JA_SENDING_EXPIRED'  THEN interval '2 minutes'
             ELSE interval '120 seconds'
           END AS dl
  ) s
 WHERE f.att > 0;

-- The one platform post of JA_PUBLISHED.
INSERT INTO platform_posts (id, tenant_id, workspace_id, connected_account_id, publish_job_id, content_version_id,
                            source, platform_post_ref, platform_url, published_at)
VALUES (bp_test.u('PP_JA_PUBLISHED'), bp_test.u('tA'), bp_test.u('wsA1'), bp_test.u('CA_A1'), bp_test.u('JA_PUBLISHED'),
        bp_test.u('CV_A'), 'automated', 'ref-published-1', 'https://www.instagram.com/p/SYNTHETIC0/',
        now() - interval '2 hours');
UPDATE publish_jobs SET platform_post_id = bp_test.u('PP_JA_PUBLISHED') WHERE id = bp_test.u('JA_PUBLISHED');

-- ---------- escalations and a reconciliation event ----------
INSERT INTO escalation_events (id, tenant_id, workspace_id, reason_code, subject_type, subject_id)
VALUES (bp_test.u('ESC_JA_UNKNOWN'),           bp_test.u('tA'), bp_test.u('wsA1'), 'unknown_outcome', 'publish_job', bp_test.u('JA_UNKNOWN')),
       (bp_test.u('ESC_JA_UNKNOWN_EXHAUSTED'), bp_test.u('tA'), bp_test.u('wsA1'), 'unknown_outcome', 'publish_job', bp_test.u('JA_UNKNOWN_EXHAUSTED')),
       (bp_test.u('ESC_JA_QUARANTINED'),       bp_test.u('tA'), bp_test.u('wsA1'), 'tenant_mismatch', 'publish_job', bp_test.u('JA_QUARANTINED')),
       (bp_test.u('ESC_JB_UNKNOWN'),           bp_test.u('tB'), bp_test.u('wsB1'), 'unknown_outcome', 'publish_job', bp_test.u('JB_UNKNOWN'));
INSERT INTO reconciliation_events (id, tenant_id, publish_job_id, publish_attempt_id, result, checked_at)
VALUES (bp_test.u('RE_A_1'), bp_test.u('tA'), bp_test.u('JA_UNKNOWN'), bp_test.pa('JA_UNKNOWN', 1), 'needs_human',
        now() - interval '30 minutes');

-- ---------- generic jobs ----------
INSERT INTO jobs (id, tenant_id, workspace_id, kind, state, created_by_kind, started_at, finished_at,
                  scheduled_for, next_attempt_at, lease_owner, lease_until, version)
SELECT bp_test.jid(v.name), bp_test.u('t' || v.ten), bp_test.u('ws' || v.ten || '1'), 'capability_probe', v.state,
       'system',
       CASE WHEN v.state IN ('running', 'succeeded') THEN now() - interval '10 minutes' END,
       CASE WHEN v.state = 'succeeded' THEN now() - interval '5 minutes' END,
       now() + v.sched, now() + v.nxt,
       CASE WHEN v.lease IS NOT NULL THEN bp_lease_digest('synthetic-owner-' || lower(v.name)) END,
       now() + v.lease, 1
  FROM (VALUES
    ('GA_QUEUED',          'A', 'queued',    NULL::interval, NULL::interval, NULL::interval),
    ('GA_FUTURE',          'A', 'queued',    interval '1 hour', NULL, NULL),
    ('GA_SOON',            'A', 'queued',    interval '1 hour', NULL, NULL),
    ('GA_BACKOFF',         'A', 'queued',    NULL, interval '1 hour', NULL),
    ('GA_RUNNING_LEASED',  'A', 'running',   NULL, NULL, interval '1 hour'),
    ('GA_RUNNING_EXPIRED', 'A', 'running',   NULL, NULL, interval '-1 minute'),
    ('GA_SUCCEEDED',       'A', 'succeeded', NULL, NULL, NULL),
    ('GB_QUEUED',          'B', 'queued',    NULL, NULL, NULL)
  ) AS v(name, ten, state, sched, nxt, lease);

-- ---------- audit trail: hash-chained by the fixture ----------
-- Same formula as chain_append_only_row() in the baseline.
CREATE FUNCTION bp_test.fx_audit(p_tenant uuid, p_ws uuid, p_type text, p_kind text, p_actor uuid,
                                 p_etype text, p_eid uuid, p_detail jsonb, p_at timestamptz) RETURNS uuid
LANGUAGE plpgsql AS $$
DECLARE
  v_id   uuid := gen_random_uuid();
  v_prev bytea;
BEGIN
  SELECT row_hash INTO v_prev FROM audit_events WHERE tenant_id = p_tenant ORDER BY seq DESC LIMIT 1;
  INSERT INTO audit_events (id, tenant_id, workspace_id, event_type, actor_kind, actor_ref, entity_type, entity_id,
                            summary, detail, occurred_at, prev_hash, row_hash)
  VALUES (v_id, p_tenant, p_ws, p_type, p_kind, p_actor, p_etype, p_eid, 'SYNTHETIC fixture row', p_detail, p_at,
          v_prev,
          sha256(convert_to(
            coalesce(encode(v_prev, 'hex'), 'genesis') || '|' || p_tenant::text || '|' || v_id::text || '|' ||
            p_type || '|' || p_etype || '|' || coalesce(p_eid::text, '') || '|' || p_at::text || '|' ||
            p_detail::text, 'UTF8')));
  RETURN v_id;
END $$;

SELECT bp_test.fx_audit(bp_test.u('tA'), bp_test.u('wsA1'), 'fixture.seeded', 'system', NULL, 'tenant',
                        bp_test.u('tA'), '{"note": "SYNTHETIC"}'::jsonb, now() - interval '1 day');
SELECT bp_test.fx_audit(bp_test.u('tB'), bp_test.u('wsB1'), 'fixture.seeded', 'system', NULL, 'tenant',
                        bp_test.u('tB'), '{"note": "SYNTHETIC"}'::jsonb, now() - interval '1 day');
-- The authorisations that JA_AT_MAX, JA_UNKNOWN_EXHAUSTED and JA_LATE_QUEUED imply (SPEC §4.5).
-- Each refers to a real attempt and is stamped 10 min after that attempt's call_deadline_at (judge time J = deadline + 60 s; spec a12a34a).
SELECT bp_test.fx_audit(bp_test.u('tA'), bp_test.u('wsA1'), 'publish_job.unknown_resolved', 'user',
         bp_test.u('uA_approver'), 'publish_job', bp_test.u(v.name),
         jsonb_build_object('outcome', 'not_published', 'publish_attempt_id', bp_test.pa(v.name, v.att)::text,
                            'attempt_no', v.att, 'note', 'SYNTHETIC'),
         a.call_deadline_at + interval '10 minutes')
  FROM (VALUES ('JA_AT_MAX', 3), ('JA_UNKNOWN_EXHAUSTED', 2), ('JA_LATE_QUEUED', 1)) AS v(name, att)
  JOIN publish_attempts a ON a.id = bp_test.pa(v.name, v.att);

RESET session_replication_role;

-- ---------- self-checks ----------
SELECT bp_test.check_fixture_fks();
DO $$
DECLARE v_missing text;
BEGIN
  SELECT string_agg(s, ', ') INTO v_missing
    FROM unnest(ARRAY['queued', 'paused', 'held', 'rate_limited', 'needs_reauth', 'sending', 'reconciling',
                      'published', 'failed_retryable', 'failed_terminal', 'unknown_needs_review',
                      'assisted_pending', 'cancelled', 'quarantined']) AS s
   WHERE NOT EXISTS (SELECT 1 FROM publish_jobs WHERE state = s);
  IF v_missing IS NOT NULL THEN
    RAISE EXCEPTION 'fixtures: no publish job in state(s): %', v_missing;
  END IF;
END $$;
