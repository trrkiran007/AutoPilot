#!/usr/bin/env bash
# covers: AC-50
# template: bp_template
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# AC-50 (alerts) A late Published on a tenant_mismatch job, and a duplicate post, each leave a
# WARNING with BP_SECURITY_ALERT on stderr (SPEC §2.8.4, §3.6).
run() {  # JOBNAME REF OUTFILE
  local att; att="$(bp_scalar "$BP_DB" "SELECT id FROM publish_attempts WHERE publish_job_id = bp_test.u('$1') ORDER BY attempt_no DESC LIMIT 1")"
  docker exec -i "$BP_CONTAINER" psql -X -q -At -v ON_ERROR_STOP=1 -v VERBOSITY=verbose -U bp_test_worker -d "$BP_DB" > "$3.out" 2> "$3.err" <<SQL || bp_fail "AC-50 call failed for $1: $(cat "$3.err")"
BEGIN;
SELECT bp_test.wb(bp_test.u('$1')::text);
SELECT outcome FROM record_late_published('$att', '$2', 'https://example.invalid/p/$2');
COMMIT;
SQL
}
run JA_FT_MISMATCH ref-m1 "$BP_OUT/mismatch"
grep -q "recorded_state_kept" "$BP_OUT/mismatch.out" || bp_fail "AC-50 expected recorded_state_kept"
grep -E "^WARNING: +(01000: )?BP_SECURITY_ALERT late_published_on_mismatch" "$BP_OUT/mismatch.err" >/dev/null || { cat "$BP_OUT/mismatch.err" >&2; bp_fail "AC-50 no late_published_on_mismatch warning"; }
run JA_QUARANTINED ref-q1 "$BP_OUT/quar"
grep -E "^WARNING: +(01000: )?BP_SECURITY_ALERT" "$BP_OUT/quar.err" >/dev/null || { cat "$BP_OUT/quar.err" >&2; bp_fail "AC-50 no alert for a quarantined job"; }
run JA_PUBLISHED ref-other "$BP_OUT/dup"
grep -q "duplicate_post" "$BP_OUT/dup.out" || bp_fail "AC-50 expected duplicate_post"
grep -E "^WARNING: +(01000: )?BP_SECURITY_ALERT duplicate_post" "$BP_OUT/dup.err" >/dev/null || { cat "$BP_OUT/dup.err" >&2; bp_fail "AC-50 no duplicate_post warning"; }
bp_pass AC-50
