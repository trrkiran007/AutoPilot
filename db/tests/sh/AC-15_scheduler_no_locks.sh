#!/usr/bin/env bash
# covers: AC-15
# template: bp_template
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# AC-15 (second half) The scheduler listing takes no locks and changes nothing (SPEC §2.4.6).
# A worker transaction keeps due_reconcile_job_ids' result open; meanwhile a superuser must be able to
# lock every listed row with FOR UPDATE NOWAIT, and the rows must be as before.
before="$(bp_scalar "$BP_DB" "SELECT md5(string_agg(to_jsonb(j)::text, ',' ORDER BY id)) FROM publish_jobs j")"
cat > "$BP_OUT/holder.sql" <<'SQL'
BEGIN;
SELECT count(*) FROM due_reconcile_job_ids(100);
SELECT pg_sleep(4);
COMMIT;
SQL
bp_spawn holder bp_test_worker "$BP_DB" "$BP_OUT/holder.sql"
sleep 1.5
out="$(bp_su "$BP_DB" -At -c "BEGIN; SELECT id FROM publish_jobs WHERE state IN ('reconciling', 'sending') FOR UPDATE NOWAIT; COMMIT;" 2>&1)" \
  || bp_fail "AC-15 FOR UPDATE NOWAIT was refused while the listing was open: $out"
bp_wait_all 30
after="$(bp_scalar "$BP_DB" "SELECT md5(string_agg(to_jsonb(j)::text, ',' ORDER BY id)) FROM publish_jobs j")"
bp_assert_eq "$after" "$before" "AC-15 no row was changed by the listing"
bp_pass AC-15
