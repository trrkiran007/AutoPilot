-- =============================================================================
-- lib/15_pre_up_fixtures.sql  (SPEC §4.5 "Pre-up fixtures")
-- Run as superuser on a copy of the BASELINE (database bp_preup), before up.
-- Uses only baseline columns. Triggers and FK checks are off (replica mode), so the
-- file is self-consistent by construction and ends with an FK re-check.
--
-- Content (all SYNTHETIC):
--   * tenant tP / workspace wsP1, one connected account, one approved content version
--   * JP_FT      publish job, failed_terminal, last_error code tenant_mismatch (the
--                interim state, SPEC §2.6 and D-6), attempt_count 1
--   * JP_RETRY   publish job, failed_retryable, attempt_count 2
--   * PRE_PA_1..3  the 3 publish_attempts with the KNOWN started_at values used by
--                  AC-29's backfill check (see bp_test.pre_up_attempts below)
--   * JOBP_RUNNING one `jobs` row in state running (baseline has no lease columns)
-- =============================================================================
\set ON_ERROR_STOP 1
SET session_replication_role = replica;

INSERT INTO tenants (id, name) VALUES (bp_test.u('tP'), 'SYNTHETIC pre-up tenant');
INSERT INTO workspaces (id, tenant_id, name, slug)
VALUES (bp_test.u('wsP1'), bp_test.u('tP'), 'SYNTHETIC pre-up workspace', 'synthetic-pre-up-ws');
INSERT INTO social_connections (id, tenant_id, workspace_id, platform, login_path)
VALUES (bp_test.u('SCP'), bp_test.u('tP'), bp_test.u('wsP1'), 'instagram', 'instagram_login');
INSERT INTO connected_accounts (id, tenant_id, workspace_id, connection_id, platform, external_account_id,
                                account_type, display_name)
VALUES (bp_test.u('CA_P1'), bp_test.u('tP'), bp_test.u('wsP1'), bp_test.u('SCP'), 'instagram',
        'SYNTH-IG-PRE', 'business', 'SYNTHETIC pre-up account');
INSERT INTO content_items (id, tenant_id, workspace_id, content_type, created_by_kind)
VALUES (bp_test.u('CI_P'), bp_test.u('tP'), bp_test.u('wsP1'), 'post', 'user');
INSERT INTO content_versions (id, tenant_id, content_item_id, version, body, content_hash, created_by_kind)
VALUES (bp_test.u('CV_P'), bp_test.u('tP'), bp_test.u('CI_P'), 1, '{}'::jsonb,
        md5('pre-up-a') || md5('pre-up-b'), 'user');
INSERT INTO approval_requests (id, tenant_id, workspace_id, content_item_id, content_version_id, content_hash,
                               status, decided_at)
VALUES (bp_test.u('AR_P'), bp_test.u('tP'), bp_test.u('wsP1'), bp_test.u('CI_P'), bp_test.u('CV_P'),
        md5('pre-up-a') || md5('pre-up-b'), 'approved', now());
INSERT INTO publish_requests (id, tenant_id, workspace_id, content_item_id, content_version_id, content_hash,
                              approval_request_id, client_idempotency_key, request_hash)
VALUES (bp_test.u('PR_P'), bp_test.u('tP'), bp_test.u('wsP1'), bp_test.u('CI_P'), bp_test.u('CV_P'),
        md5('pre-up-a') || md5('pre-up-b'), bp_test.u('AR_P'), 'synthetic-pre-up-key', '\x00');

INSERT INTO publish_jobs (id, tenant_id, workspace_id, publish_request_id, content_item_id, content_version_id,
                          content_hash, approval_request_id, connected_account_id, format, state,
                          attempt_count, idempotency_key, last_error)
SELECT bp_test.u(v.name), bp_test.u('tP'), bp_test.u('wsP1'), bp_test.u('PR_P'), bp_test.u('CI_P'),
       bp_test.u('CV_P'), md5('pre-up-a') || md5('pre-up-b'), bp_test.u('AR_P'), bp_test.u('CA_P1'),
       'image', v.state, v.att, md5(v.name) || md5('k' || v.name), v.err::jsonb
  FROM (VALUES
    ('JP_FT',    'failed_terminal',  1, '{"code": "tenant_mismatch", "category": "integrity"}'),
    ('JP_RETRY', 'failed_retryable', 2, '{"code": "rate", "category": "retryable"}')
  ) AS v(name, state, att, err);

-- Known started_at values. AC-29 expects call_deadline_at = started_at + 900 s for each.
INSERT INTO publish_attempts (id, tenant_id, publish_job_id, attempt_no, status, started_at, finished_at)
VALUES
  (bp_test.u('PRE_PA_1'), bp_test.u('tP'), bp_test.u('JP_FT'),    1, 'failed', timestamptz '2026-01-01 10:00:00+00',   timestamptz '2026-01-01 10:00:05+00'),
  (bp_test.u('PRE_PA_2'), bp_test.u('tP'), bp_test.u('JP_RETRY'), 1, 'failed', timestamptz '2026-01-02 11:30:15+00',   timestamptz '2026-01-02 11:30:20+00'),
  (bp_test.u('PRE_PA_3'), bp_test.u('tP'), bp_test.u('JP_RETRY'), 2, 'failed', timestamptz '2026-01-03 12:45:30.5+00', timestamptz '2026-01-03 12:45:35+00');

INSERT INTO jobs (id, tenant_id, workspace_id, kind, state, created_by_kind, started_at)
VALUES (bp_test.jid('JOBP_RUNNING'), bp_test.u('tP'), bp_test.u('wsP1'), 'capability_probe', 'running',
        'system', now());

RESET session_replication_role;

-- Reference table for the test (AC-29): the ids and the started_at values above.
CREATE TABLE bp_test.pre_up_attempts (id uuid PRIMARY KEY, started_at timestamptz NOT NULL);
GRANT SELECT ON bp_test.pre_up_attempts TO PUBLIC;
INSERT INTO bp_test.pre_up_attempts
SELECT id, started_at FROM publish_attempts WHERE tenant_id = bp_test.u('tP');

-- Self-consistency: every foreign key of every row loaded above must resolve.
SELECT bp_test.check_fixture_fks();
