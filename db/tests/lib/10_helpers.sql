-- =============================================================================
-- lib/10_helpers.sql  (SPEC §4.4 "Assertion helpers", §4.6 "race table")
-- Run as superuser on the BASELINE database (before up), so every database
-- cloned from it (baseline, pre-up and test templates) has the helpers.
-- Schema bp_test is never part of a `dump()` (SPEC §4.7 dumps schema public only).
--
-- Everything here is SECURITY INVOKER: it acts as the role of the test session,
-- so privileges, RLS and the guard triggers apply to it exactly as to a caller.
-- Nothing here references an object that only exists after the migration.
-- =============================================================================
\set ON_ERROR_STOP 1

CREATE SCHEMA bp_test;
GRANT USAGE ON SCHEMA bp_test TO PUBLIC;

-- -----------------------------------------------------------------------------
-- Deterministic fixture IDs. The SAME functions are used by lib/15, lib/20 and
-- by every test, so no ID is ever typed twice.
--   u('JA_DUE')        uuid of a fixture row (tenants, users, jobs, posts ...)
--   jid('GA_QUEUED')   id of a generic `jobs` row ('job_' + 20 hex chars)
--   pa('JA_UNKNOWN',1) id of attempt no. 1 of that publish job
--                      (SPEC name PA_A_UNKNOWN_1 == pa('JA_UNKNOWN', 1),
--                       PA_A_PUBLISHED_1 == pa('JA_PUBLISHED', 1))
--   nonce('n1')        a valid claim owner nonce (38 chars of [A-Za-z0-9_-])
-- -----------------------------------------------------------------------------
CREATE FUNCTION bp_test.u(p_name text) RETURNS uuid
LANGUAGE sql IMMUTABLE AS $$ SELECT md5('bp-b15:' || p_name)::uuid $$;
CREATE FUNCTION bp_test.jid(p_name text) RETURNS text
LANGUAGE sql IMMUTABLE AS $$ SELECT 'job_' || substr(md5('bp-b15:job:' || p_name), 1, 20) $$;
CREATE FUNCTION bp_test.pa(p_job text, p_no integer) RETURNS uuid
LANGUAGE sql IMMUTABLE AS $$ SELECT md5('bp-b15:pa:' || p_job || ':' || p_no)::uuid $$;
CREATE FUNCTION bp_test.nonce(p_label text) RETURNS text
LANGUAGE sql IMMUTABLE AS $$ SELECT 'nonce_' || md5('bp-b15:nonce:' || p_label) $$;

-- -----------------------------------------------------------------------------
-- Assertions. A failure raises P0001 with a message that starts with 'FAIL '.
-- -----------------------------------------------------------------------------
CREATE FUNCTION bp_test.assert_true(p_cond boolean, p_label text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  IF p_cond IS NOT TRUE THEN
    RAISE EXCEPTION 'FAIL %', p_label;
  END IF;
END $$;

CREATE FUNCTION bp_test.assert_eq(p_actual anyelement, p_expected anyelement, p_label text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  IF p_actual IS DISTINCT FROM p_expected THEN
    RAISE EXCEPTION 'FAIL %: expected <%> but got <%>', p_label, p_expected, p_actual;
  END IF;
END $$;

-- Runs p_sql; passes only if it raises exactly p_sqlstate (and, optionally, a
-- message that starts with p_msg_prefix). The statement runs in a sub-transaction,
-- so a failed statement leaves no trace and the caller's transaction goes on.
CREATE FUNCTION bp_test.expect_error(p_sql text, p_sqlstate text, p_label text, p_msg_prefix text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_state text;
  v_msg   text;
BEGIN
  BEGIN
    EXECUTE p_sql;
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_msg = MESSAGE_TEXT;
    IF v_state <> p_sqlstate THEN
      RAISE EXCEPTION 'FAIL %: expected SQLSTATE % but got % (%)', p_label, p_sqlstate, v_state, v_msg;
    END IF;
    IF p_msg_prefix IS NOT NULL AND left(v_msg, length(p_msg_prefix)) <> p_msg_prefix THEN
      RAISE EXCEPTION 'FAIL %: message should start with <%> but is <%>', p_label, p_msg_prefix, v_msg;
    END IF;
    RETURN;
  END;
  RAISE EXCEPTION 'FAIL %: expected SQLSTATE % but no error was raised', p_label, p_sqlstate;
END $$;

-- As expect_error, but any one of several SQLSTATEs is accepted. Used ONLY where the
-- spec is internally inconsistent about which check fires first (see README, "A1").
CREATE FUNCTION bp_test.expect_error_any(p_sql text, p_sqlstates text[], p_label text)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_state text;
  v_msg   text;
BEGIN
  BEGIN
    EXECUTE p_sql;
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_msg = MESSAGE_TEXT;
    IF NOT (v_state = ANY (p_sqlstates)) THEN
      RAISE EXCEPTION 'FAIL %: expected one of % but got % (%)', p_label, p_sqlstates, v_state, v_msg;
    END IF;
    RETURN;
  END;
  RAISE EXCEPTION 'FAIL %: expected one of % but no error was raised', p_label, p_sqlstates;
END $$;

-- 'SQLSTATE|message' of the error p_sql raises, or NULL if it raises none.
CREATE FUNCTION bp_test.error_text(p_sql text) RETURNS text
LANGUAGE plpgsql AS $$
DECLARE
  v_state text;
  v_msg   text;
BEGIN
  BEGIN
    EXECUTE p_sql;
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_msg = MESSAGE_TEXT;
    RETURN v_state || '|' || v_msg;
  END;
  RETURN NULL;
END $$;

-- 'rows=N' for the rows p_sql returns, or 'error=SQLSTATE:message' if it raises. Side effects of a statement
-- that succeeds stay; one that fails leaves none (sub-transaction).
CREATE FUNCTION bp_test.outcome(p_sql text) RETURNS text
LANGUAGE plpgsql AS $$
DECLARE
  n       bigint;
  v_state text;
  v_msg   text;
BEGIN
  BEGIN
    EXECUTE 'SELECT count(*) FROM (' || p_sql || ') q' INTO n;
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE, v_msg = MESSAGE_TEXT;
    RETURN 'error=' || v_state || ':' || v_msg;
  END;
  RETURN 'rows=' || n;
END $$;

-- Everything a rejected statement must leave alone for one publish job: the job row itself (state, attempt
-- count, version, lease, error, post) and the number of rows it owns in the tables a guard path could write
-- (attempts, audit, posts, reconciliation, escalations). Read as the caller, so the tenant context must be set.
CREATE FUNCTION bp_test.footprint(p_job uuid) RETURNS text
LANGUAGE sql STABLE AS $$
  SELECT concat_ws('|', j.state, j.attempt_count::text, j.version::text, coalesce(j.lease_owner, '-'),
                   coalesce(j.lease_until::text, '-'), coalesce(j.last_error::text, '-'),
                   coalesce(j.platform_post_id::text, '-'), coalesce(j.next_attempt_at::text, '-'),
                   'attempts=' || (SELECT count(*) FROM publish_attempts x WHERE x.publish_job_id = j.id),
                   'audit=' || (SELECT count(*) FROM audit_events x WHERE x.entity_id = j.id),
                   'posts=' || (SELECT count(*) FROM platform_posts x WHERE x.publish_job_id = j.id),
                   'recon=' || (SELECT count(*) FROM reconciliation_events x WHERE x.publish_job_id = j.id),
                   'escalations=' || (SELECT count(*) FROM escalation_events x WHERE x.subject_id = j.id))
    FROM publish_jobs j WHERE j.id = p_job
$$;

-- expect_error (SQLSTATE and message prefix), and afterwards the job's footprint is exactly what it was:
-- no row state change and no side-effect row in any table.
CREATE FUNCTION bp_test.expect_error_clean(p_sql text, p_sqlstate text, p_label text, p_msg_prefix text, p_job uuid)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE v_before text := bp_test.footprint(p_job);
BEGIN
  IF v_before IS NULL THEN
    RAISE EXCEPTION 'FAIL %: job % is not visible to this session (tenant context?)', p_label, p_job;
  END IF;
  PERFORM bp_test.expect_error(p_sql, p_sqlstate, p_label, p_msg_prefix);
  IF bp_test.footprint(p_job) IS DISTINCT FROM v_before THEN
    RAISE EXCEPTION 'FAIL %: the rejected statement left a trace. before <%> after <%>', p_label, v_before, bp_test.footprint(p_job);
  END IF;
END $$;

-- As expect_error_clean, but several SQLSTATEs are accepted (a fix may stop the write at the column grant, 42501,
-- or in a trigger, BP002 to BP005; the property is that it is rejected and leaves nothing behind).
CREATE FUNCTION bp_test.expect_rejected_clean(p_sql text, p_sqlstates text[], p_label text, p_job uuid)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE v_before text := bp_test.footprint(p_job);
BEGIN
  IF v_before IS NULL THEN
    RAISE EXCEPTION 'FAIL %: job % is not visible to this session (tenant context?)', p_label, p_job;
  END IF;
  PERFORM bp_test.expect_error_any(p_sql, p_sqlstates, p_label);
  IF bp_test.footprint(p_job) IS DISTINCT FROM v_before THEN
    RAISE EXCEPTION 'FAIL %: the rejected statement left a trace. before <%> after <%>', p_label, v_before, bp_test.footprint(p_job);
  END IF;
END $$;

-- Rows touched by a DML statement, or returned by a SELECT.
CREATE FUNCTION bp_test.rows_affected(p_sql text) RETURNS bigint
LANGUAGE plpgsql AS $$
DECLARE n bigint;
BEGIN
  EXECUTE p_sql;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;

-- count(*) of any SELECT.
CREATE FUNCTION bp_test.count_of(p_select text) RETURNS bigint
LANGUAGE plpgsql AS $$
DECLARE n bigint;
BEGIN
  EXECUTE 'SELECT count(*) FROM (' || p_select || ') q' INTO n;
  RETURN n;
END $$;

-- -----------------------------------------------------------------------------
-- Round 7 (D-5, D-7) helpers. A worker session sees nothing until it claims or binds, so a test that acts as the
-- worker cannot also look at the whole database. These two superuser-owned definer helpers let it ask the question
-- "what is really in the table" from inside its own transaction (an uncommitted claim is visible to them).
-- They exist ONLY in schema bp_test. No assertion about a protection is ever made through them as the actor.
--   su(select)        first column of the first row of a SELECT, as text (null when no row)
--   su_exec(dml)      runs a statement with session_replication_role = replica (fixture surgery); returns the rows touched
-- -----------------------------------------------------------------------------
CREATE FUNCTION bp_test.su(p_sql text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE r text;
BEGIN
  IF p_sql !~* '^\s*select' THEN RAISE EXCEPTION 'bp_test.su runs SELECT statements only'; END IF;
  EXECUTE p_sql INTO r;
  RETURN r;
END $$;

CREATE FUNCTION bp_test.su_exec(p_sql text) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE n bigint;
BEGIN
  PERFORM set_config('session_replication_role', 'replica', true);
  EXECUTE p_sql;
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM set_config('session_replication_role', 'origin', true);
  RETURN n;
END $$;

-- The whole row, as superuser, as text: "unchanged" from inside a worker transaction.
CREATE FUNCTION bp_test.pj_json(p_id uuid) RETURNS text
LANGUAGE sql AS $$ SELECT bp_test.su(format('SELECT to_jsonb(t)::text FROM publish_jobs t WHERE id = %L', p_id)) $$;
CREATE FUNCTION bp_test.job_json(p_id text) RETURNS text
LANGUAGE sql AS $$ SELECT bp_test.su(format('SELECT to_jsonb(t)::text FROM jobs t WHERE id = %L', p_id)) $$;
-- The contexts of the current transaction, as 'kind:job:nonce:tenant' (one per line, sorted), as superuser.
CREATE FUNCTION bp_test.my_ctx() RETURNS text
LANGUAGE sql AS $$
  SELECT bp_test.su($q$SELECT string_agg(kind || ':' || coalesce(publish_job_id::text, job_id) || ':' || owner_digest || ':' || tenant_id, ',' ORDER BY publish_job_id, job_id)
                         FROM worker_execution_contexts WHERE xact_id = pg_current_xact_id()$q$)
$$;

-- E04 as the caller: queued -> paused (the lease is cleared by the database). Rows touched.
CREATE FUNCTION bp_test.e04(p_job uuid) RETURNS bigint
LANGUAGE plpgsql AS $$
DECLARE n bigint;
BEGIN
  UPDATE publish_jobs SET state = 'paused', version = version + 1 WHERE id = p_job;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;

-- Run as superuser: copies fixture job p_src to a new job p_dst of the same tenant (a second due job, for
-- confinement tests). No attempts, no lease. `u(p_dst)` is its id.
CREATE FUNCTION bp_test.clone_pj(p_src text, p_dst text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('session_replication_role', 'replica', true);
  EXECUTE format($q$INSERT INTO publish_jobs
      SELECT (jsonb_populate_record(NULL::publish_jobs, to_jsonb(j) || jsonb_build_object('id', %L::text, 'idempotency_key', %L::text,
              'lease_owner', NULL, 'lease_until', NULL))).* FROM publish_jobs j WHERE j.id = %L$q$,
    bp_test.u(p_dst), md5(p_dst) || md5('k:' || p_dst), bp_test.u(p_src));
  PERFORM set_config('session_replication_role', 'origin', true);
END $$;

-- wb(id [, nonce]): worker bind. Called by a WORKER session inside its transaction; binds the transaction to a publish job (uuid text) or a
-- running generic job (job_ id), exactly as bind_publish_job / bind_job would. Round 8 (SPEC §2.14.3): lease_owner holds a digest, so a bind
-- needs the real nonce. With p_nonce the bind uses it (the test claimed the job itself). Without, a fixture lease is put on the job
-- (replica role, superuser-owned, the fixture nonce's digest; the previous owner and expiry are remembered for the transaction) so that the worker has
-- something to bind to. Returns the nonce used. wb_end(id) puts the previous lease back (call it before COMMIT when the test later
-- looks at the lease columns).
CREATE FUNCTION bp_test.wb(p_id text, p_nonce text DEFAULT NULL) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE o text := coalesce(p_nonce, 'qa-fixture-bind-lease-nonce'); n integer; prev record;
BEGIN
  IF p_id LIKE 'job\_%' THEN
    IF p_nonce IS NULL THEN
      IF NOT EXISTS (SELECT 1 FROM jobs WHERE id = p_id AND state = 'running') THEN RAISE EXCEPTION 'wb: generic job % is not running; claim it first', p_id; END IF;
      PERFORM set_config('session_replication_role', 'replica', true);
      UPDATE jobs SET lease_owner = bp_lease_digest(o), lease_until = clock_timestamp() + interval '10 minutes' WHERE id = p_id;
      PERFORM set_config('session_replication_role', 'origin', true);
    END IF;
    SELECT count(*) INTO n FROM bind_job(p_id, o);
  ELSE
    IF p_nonce IS NULL THEN
      SELECT lease_owner, lease_until INTO prev FROM publish_jobs WHERE id = p_id::uuid;
      PERFORM set_config('bp_test.wb_prev_' || md5(p_id), coalesce(prev.lease_owner, '') || '|' || coalesce(prev.lease_until::text, ''), true);
      PERFORM set_config('session_replication_role', 'replica', true);
      UPDATE publish_jobs SET lease_owner = bp_lease_digest(o), lease_until = greatest(coalesce(lease_until, clock_timestamp()), clock_timestamp() + interval '10 minutes') WHERE id = p_id::uuid;
      PERFORM set_config('session_replication_role', 'origin', true);
    END IF;
    SELECT count(*) INTO n FROM bind_publish_job(p_id::uuid, o);
  END IF;
  IF n <> 1 THEN RAISE EXCEPTION 'wb: could not bind to %', p_id; END IF;
  RETURN o;
END $$;
CREATE FUNCTION bp_test.wb_end(p_id uuid) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE n bigint; prev text := nullif(current_setting('bp_test.wb_prev_' || md5(p_id::text), true), '');
BEGIN
  PERFORM set_config('session_replication_role', 'replica', true);
  UPDATE publish_jobs SET lease_owner = nullif(split_part(coalesce(prev, '|'), '|', 1), ''), lease_until = nullif(split_part(coalesce(prev, '|'), '|', 2), '')::timestamptz
   WHERE id = p_id AND lease_owner = bp_lease_digest('qa-fixture-bind-lease-nonce');
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM set_config('session_replication_role', 'origin', true);
  RETURN n;
END $$;

CREATE FUNCTION bp_test.pass(p_ac text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  RAISE NOTICE 'BP_TEST_PASS %', p_ac;
END $$;

-- -----------------------------------------------------------------------------
-- Tenant context. SESSION-level (not SET LOCAL) so a test can issue several
-- statements; a new `\c` always starts with no context.
-- -----------------------------------------------------------------------------
CREATE FUNCTION bp_test.as_tenant(p_name text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('app.tenant_id', bp_test.u(p_name)::text, false);
END $$;

CREATE FUNCTION bp_test.no_tenant() RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('app.tenant_id', '', false);
END $$;

-- -----------------------------------------------------------------------------
-- "Unchanged" (SPEC §3): the full to_jsonb of the row, read as superuser.
-- -----------------------------------------------------------------------------
CREATE FUNCTION bp_test.row_snapshot(p_table regclass, p_id text) RETURNS jsonb
LANGUAGE plpgsql AS $$
DECLARE j jsonb;
BEGIN
  EXECUTE format('SELECT to_jsonb(t) FROM %s t WHERE t.id::text = $1', p_table) INTO j USING p_id;
  RETURN j;
END $$;

CREATE TABLE bp_test.snap (
  label text NOT NULL,
  tbl   text NOT NULL,
  id    text NOT NULL,
  j     jsonb,
  PRIMARY KEY (label, tbl, id)
);

CREATE FUNCTION bp_test.snap_take(p_label text, p_table regclass, p_ids text[]) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE v_id text;
BEGIN
  FOREACH v_id IN ARRAY p_ids LOOP
    INSERT INTO bp_test.snap (label, tbl, id, j)
    VALUES (p_label, p_table::text, v_id, bp_test.row_snapshot(p_table, v_id))
    ON CONFLICT (label, tbl, id) DO UPDATE SET j = EXCLUDED.j;
  END LOOP;
END $$;

-- Fails if any row snapshotted under p_label differs now (or has gone, or appeared).
CREATE FUNCTION bp_test.assert_unchanged(p_label text) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE r record; v_now jsonb; v_bad text := '';
BEGIN
  FOR r IN SELECT * FROM bp_test.snap WHERE label = p_label LOOP
    v_now := bp_test.row_snapshot(r.tbl::regclass, r.id);
    IF v_now IS DISTINCT FROM r.j THEN
      v_bad := v_bad || ' ' || r.tbl || ':' || r.id;
    END IF;
  END LOOP;
  IF v_bad <> '' THEN
    RAISE EXCEPTION 'FAIL %: rows changed:%', p_label, v_bad;
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- The edge table of SPEC §2.6 as (from, to) pairs. Used by AC-31 to compute the
-- set of forbidden pairs. 44 distinct pairs; AC-31 asserts that count.
-- -----------------------------------------------------------------------------
CREATE TABLE bp_test.edges (
  edge       text NOT NULL,
  from_state text NOT NULL,
  to_state   text NOT NULL,
  PRIMARY KEY (from_state, to_state)
);
INSERT INTO bp_test.edges (edge, from_state, to_state) VALUES
  ('E01', 'queued', 'sending'),
  ('E02', 'queued', 'reconciling'),
  ('E03', 'queued', 'quarantined'), ('E03', 'reconciling', 'quarantined'),
  ('E04', 'queued', 'paused'), ('E04', 'queued', 'held'), ('E04', 'queued', 'rate_limited'),
  ('E04', 'queued', 'needs_reauth'), ('E04', 'queued', 'assisted_pending'),
  ('E05', 'paused', 'queued'), ('E05', 'held', 'queued'), ('E05', 'needs_reauth', 'queued'),
  ('E06', 'rate_limited', 'queued'), ('E06', 'failed_retryable', 'queued'),
  ('E07', 'held', 'assisted_pending'),
  ('E08', 'queued', 'cancelled'), ('E08', 'paused', 'cancelled'), ('E08', 'held', 'cancelled'),
  ('E08', 'rate_limited', 'cancelled'), ('E08', 'needs_reauth', 'cancelled'),
  ('E09', 'sending', 'published'),
  ('E10', 'sending', 'failed_retryable'), ('E10', 'sending', 'rate_limited'),
  ('E10', 'sending', 'failed_terminal'), ('E10', 'sending', 'needs_reauth'),
  ('E10', 'sending', 'assisted_pending'),
  ('E11', 'sending', 'reconciling'),
  ('E12', 'reconciling', 'published'),
  ('E13', 'reconciling', 'unknown_needs_review'),
  ('E14', 'failed_retryable', 'failed_terminal'),
  ('E15', 'unknown_needs_review', 'published'),
  ('E16', 'unknown_needs_review', 'queued'),
  ('E17', 'unknown_needs_review', 'cancelled'),
  ('E18', 'failed_terminal', 'published'),
  ('E19', 'quarantined', 'queued'), ('E19', 'quarantined', 'cancelled'),
  ('E20', 'assisted_pending', 'published'),
  ('E21', 'assisted_pending', 'cancelled'),
  ('E22', 'queued', 'published'), ('E22', 'paused', 'published'), ('E22', 'held', 'published'),
  ('E22', 'rate_limited', 'published'), ('E22', 'needs_reauth', 'published'),
  ('E22', 'failed_retryable', 'published');
GRANT SELECT ON bp_test.edges TO PUBLIC;

-- -----------------------------------------------------------------------------
-- Valid E01 pieces (SPEC §2.6 E01 and §2.5.4). Both run as the caller (invoker).
--   e01(job)            moves a leased `queued` job to `sending`, attempt_count + 1.
--   attempt_insert(...) writes the intent row for that attempt in the same transaction.
-- -----------------------------------------------------------------------------
-- Round 5 (SPEC §2.11): E01 leaves the lease columns alone; the call lease is set by the attempt insert (p_lease_secs is ignored).
-- E01 needs a live claim lease (SPEC §2.6): pass p_owner (a §2.4 nonce) to claim first, in the
-- same transaction; with NULL the caller must already hold the lease from claim_publish_job.
CREATE FUNCTION bp_test.e01(p_job uuid, p_lease_secs integer DEFAULT 130, p_owner text DEFAULT NULL) RETURNS bigint
LANGUAGE plpgsql AS $$
DECLARE n bigint;
BEGIN
  IF p_owner IS NOT NULL THEN
    PERFORM 1 FROM claim_publish_job(p_job, p_owner, 60);
  END IF;
  UPDATE publish_jobs
     SET state = 'sending',
         attempt_count = attempt_count + 1,
         version = version + 1
   WHERE id = p_job AND state = 'queued';
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;

-- p_started NULL = leave to the default (the database must set it to now() anyway).
CREATE FUNCTION bp_test.attempt_insert(p_job uuid, p_deadline_secs integer DEFAULT 120,
                                       p_started timestamptz DEFAULT NULL) RETURNS bigint
LANGUAGE plpgsql AS $$
DECLARE n bigint;
BEGIN
  INSERT INTO publish_attempts (tenant_id, publish_job_id, attempt_no, status, started_at, call_deadline_at)
  SELECT j.tenant_id, j.id, j.attempt_count, 'sending', COALESCE(p_started, now()),
         now() + make_interval(secs => p_deadline_secs)
    FROM publish_jobs j
   WHERE j.id = p_job;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;

-- -----------------------------------------------------------------------------
-- Concurrency (SPEC §4.6). No RLS; PUBLIC may INSERT and SELECT.
-- -----------------------------------------------------------------------------
CREATE TABLE bp_test.race_results (
  test_id       text NOT NULL,
  session       text NOT NULL,
  rows_returned integer,
  sqlstate      text,
  owner_nonce   text,
  t_start       timestamptz,
  t_end         timestamptz
);
GRANT INSERT, SELECT ON bp_test.race_results TO PUBLIC;

-- Runs one statement, counts the rows it returned / touched, catches its error,
-- and records (rows, sqlstate, start, end) in race_results. Returns the row count
-- (-1 on error). Call it as the FIRST statement of a fresh transaction when the
-- statement is a claim (SPEC §0 "Time").
CREATE FUNCTION bp_test.race_run(p_test text, p_session text, p_query text, p_owner text DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql AS $$
DECLARE
  v_n  integer := -1;
  v_st text := '00000';
  v_rc bigint;
  t0   timestamptz := clock_timestamp();
BEGIN
  BEGIN
    EXECUTE p_query;
    GET DIAGNOSTICS v_rc = ROW_COUNT;
    v_n := v_rc;
  EXCEPTION WHEN OTHERS THEN
    v_st := SQLSTATE;
    v_n := -1;
  END;
  INSERT INTO bp_test.race_results (test_id, session, rows_returned, sqlstate, owner_nonce, t_start, t_end)
  VALUES (p_test, p_session, v_n, v_st, p_owner, t0, clock_timestamp());
  RETURN v_n;
END $$;
GRANT EXECUTE ON FUNCTION bp_test.race_run(text, text, text, text) TO PUBLIC;

-- -----------------------------------------------------------------------------
-- Whole-database row comparison, for the migration tests (run as superuser).
-- -----------------------------------------------------------------------------
CREATE FUNCTION bp_test.row_counts() RETURNS TABLE (tbl text, n bigint)
LANGUAGE plpgsql AS $$
DECLARE r record;
BEGIN
  FOR r IN SELECT c.relname FROM pg_class c
            WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p')
            ORDER BY c.relname
  LOOP
    tbl := r.relname;
    EXECUTE format('SELECT count(*) FROM public.%I', r.relname) INTO n;
    RETURN NEXT;
  END LOOP;
END $$;

-- Per-table (count, md5 of every row's to_jsonb). p_skip_cols = {"table": ["col", ...]}
-- removes columns that the down migration drops; p_skip_tables leaves tables out.
CREATE FUNCTION bp_test.table_digests(p_skip_cols jsonb DEFAULT '{}'::jsonb, p_skip_tables text[] DEFAULT '{}')
RETURNS TABLE (tbl text, n bigint, digest text)
LANGUAGE plpgsql AS $$
DECLARE
  r      record;
  v_cols text[];
BEGIN
  FOR r IN SELECT c.relname FROM pg_class c
            WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p')
            ORDER BY c.relname
  LOOP
    CONTINUE WHEN r.relname = ANY (p_skip_tables);
    v_cols := ARRAY(SELECT jsonb_array_elements_text(p_skip_cols -> r.relname));
    tbl := r.relname;
    EXECUTE format(
      'SELECT count(*), md5(COALESCE(string_agg(j::text, '','' ORDER BY j::text), '''')) '
      'FROM (SELECT to_jsonb(t) - %L::text[] AS j FROM public.%I t) q', v_cols, r.relname)
      INTO n, digest;
    RETURN NEXT;
  END LOOP;
END $$;

-- -----------------------------------------------------------------------------
-- Fixtures are loaded with session_replication_role = replica, so foreign keys are
-- NOT checked while loading. This re-checks every foreign key (single and composite,
-- MATCH SIMPLE semantics: a null column skips the check) and fails if one is broken.
-- -----------------------------------------------------------------------------
CREATE FUNCTION bp_test.check_fixture_fks() RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  r     record;
  v_bad bigint;
  v_sql text;
BEGIN
  FOR r IN
    SELECT c.conname, c.conrelid::regclass AS child, c.confrelid::regclass AS parent, c.conkey, c.confkey
      FROM pg_constraint c
     WHERE c.contype = 'f' AND c.connamespace = 'public'::regnamespace
  LOOP
    SELECT format(
      'SELECT count(*) FROM %s c WHERE %s AND NOT EXISTS (SELECT 1 FROM %s p WHERE %s)',
      r.child,
      (SELECT string_agg(format('c.%I IS NOT NULL', a.attname), ' AND ')
         FROM unnest(r.conkey) k JOIN pg_attribute a ON a.attrelid = r.child AND a.attnum = k),
      r.parent,
      (SELECT string_agg(format('p.%I = c.%I', pa.attname, ca.attname), ' AND ' ORDER BY o.ord)
         FROM unnest(r.conkey) WITH ORDINALITY AS o(ck, ord)
         JOIN unnest(r.confkey) WITH ORDINALITY AS f(fk, ord2) ON f.ord2 = o.ord
         JOIN pg_attribute ca ON ca.attrelid = r.child  AND ca.attnum = o.ck
         JOIN pg_attribute pa ON pa.attrelid = r.parent AND pa.attnum = f.fk))
      INTO v_sql;
    EXECUTE v_sql INTO v_bad;
    IF v_bad > 0 THEN
      RAISE EXCEPTION 'fixtures: % row(s) break foreign key % on %', v_bad, r.conname, r.child;
    END IF;
  END LOOP;
END $$;

-- -----------------------------------------------------------------------------
-- Round 8 (SPEC §2.14.4, self-check item 13): the worker role executes no superuser-owned SECURITY DEFINER function except the reviewed
-- ones. The harness's own definer helpers (su, su_exec, wb, ...) are fixtures for the test LOGINS, never for the role brandpilot_worker
-- (or PUBLIC): they are granted to the bp_test_* logins and to the other brandpilot_* roles by name.
-- -----------------------------------------------------------------------------
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT p.oid::regprocedure AS fn FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
            WHERE n.nspname = 'bp_test' AND p.prosecdef LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', r.fn);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO bp_test_app, bp_test_operator, bp_test_outsider, brandpilot_migrator', r.fn);
  END LOOP;
END $$;

-- Round 9 (SPEC §2.14.6 N4): self-check item 13 rejects a SECURITY DEFINER function that any role reachable from a worker login can execute, whoever owns
-- it. The harness's definer helpers (su, su_exec, wb, ...) are therefore granted to the worker logins (bp_test_worker, bp_test_dual,
-- bp_test_temp_worker) only AFTER 0002 up and validate, in the test template, by helpers_to_workers(true). A test that runs 0002 up or the
-- self-check on a copy of that template first calls helpers_to_workers(false) (the copy is thrown away afterwards). The roles brandpilot_app,
-- brandpilot_worker and PUBLIC never hold them.
CREATE FUNCTION bp_test.helpers_to_workers(p_on boolean) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE r record;
BEGIN
  FOR r IN SELECT p.oid::regprocedure AS fn FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
            WHERE n.nspname = 'bp_test' AND p.prosecdef LOOP
    IF p_on THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO bp_test_worker, bp_test_dual, bp_test_temp_worker', r.fn);
    ELSE
      EXECUTE format('REVOKE ALL ON FUNCTION %s FROM bp_test_worker, bp_test_dual, bp_test_temp_worker', r.fn);
    END IF;
  END LOOP;
END $$;
