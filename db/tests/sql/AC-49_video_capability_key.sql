-- covers: AC-49
-- template: bp_template
\set ON_ERROR_STOP 1
\set VERBOSITY verbose
SET client_min_messages = notice;

-- AC-49 The video capability key (SPEC D-2, G-B15-3). The variant is detected from the database:
-- bp_capability_keys_known('{"publish.video": {}}') true = recommended variant, false = drop-video variant.
\c - postgres
SELECT bp_capability_keys_known('{"publish.video": {}}'::jsonb) AS video_known \gset
\echo AC-49: video_known = :video_known (t = recommended variant, f = drop-video variant)
SELECT bp_test.assert_true(bp_capability_keys_known('{"publish.image": {}}'::jsonb), 'AC-49 publish.image is known');
SELECT bp_test.assert_true(NOT bp_capability_keys_known('{"publish.gif": {}}'::jsonb), 'AC-49 publish.gif is not known');

-- INSERT text for capability_snapshots with a single capability key
CREATE FUNCTION bp_test.cap_ins(p_key text) RETURNS text LANGUAGE sql AS $$
  SELECT format($q$INSERT INTO capability_snapshots (tenant_id, connected_account_id, platform, source, adapter_version, platform_api_version, account_type, capabilities, captured_at, expires_at)
                   VALUES (%L, %L, 'instagram', 'static_matrix', 'synthetic-0', 'v0', 'business', jsonb_build_object(%L, jsonb_build_object('status', 'available')), now(), now() + interval '1 day')$q$,
                bp_test.u('tA'), bp_test.u('CA_A1'), p_key)
$$;
\c - bp_test_app
SELECT bp_test.as_tenant('tA');
SELECT bp_test.expect_error(bp_test.cap_ins('publish.gif'), '23514', 'AC-49 publish.gif is refused');
SELECT bp_test.assert_eq(bp_test.rows_affected(bp_test.cap_ins('publish.image')), 1::bigint, 'AC-49 publish.image is accepted');
\c - postgres
DO $$
DECLARE v_known boolean := bp_capability_keys_known('{"publish.video": {}}'::jsonb); f text;
BEGIN
  IF v_known THEN
    PERFORM bp_test.assert_eq(bp_test.rows_affected(bp_test.cap_ins('publish.video')), 1::bigint, 'AC-49 recommended: publish.video accepted');
    FOR f IN SELECT unnest(ARRAY['image', 'carousel', 'reel', 'story', 'video', 'text']) LOOP
      PERFORM bp_test.assert_true(bp_capability_keys_known(jsonb_build_object('publish.' || f, '{}'::jsonb)), 'AC-49 publish.' || f || ' is a known key');
    END LOOP;
  ELSE
    PERFORM bp_test.expect_error(bp_test.cap_ins('publish.video'), '23514', 'AC-49 drop-video: publish.video refused');
    PERFORM bp_test.expect_error(format($q$INSERT INTO publish_jobs (tenant_id, workspace_id, publish_request_id, content_item_id, content_version_id, content_hash, approval_request_id, connected_account_id, format, idempotency_key)
        SELECT tenant_id, workspace_id, publish_request_id, content_item_id, content_version_id, content_hash, approval_request_id, connected_account_id, 'video', %L FROM publish_jobs WHERE id = %L$q$,
        md5('v') || md5('w'), bp_test.u('JA_DUE')), '23514', 'AC-49 drop-video: format video refused');
  END IF;
END $$;
SELECT bp_test.pass('AC-49');
