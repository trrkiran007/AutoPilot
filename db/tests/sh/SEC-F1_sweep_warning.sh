#!/usr/bin/env bash
# covers: SEC-F1
# template: bp_template
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# SEC-F1 / SPEC AC-59 (stderr half) A due row marked tenant_mismatch does not stop the sweep, and the sweep says so:
# lease_due_publish_jobs warns BP_SECURITY_ALERT tenant_mismatch_due_skipped, leases tenant B's due job, raises nothing.
# A by-ID claim on the marked row returns zero rows with an EMPTY stderr (AC-3: zero rows are silent).
JA="$(bp_scalar "$BP_DB" "SELECT bp_test.u('JA_DUE')")"; JB="$(bp_scalar "$BP_DB" "SELECT bp_test.u('JB_DUE')")"
bp_su_replica "$BP_DB" "UPDATE publish_jobs SET last_error = '{\"code\":\"tenant_mismatch\",\"category\":\"integrity\"}'::jsonb WHERE id = '$JA'"
docker exec -i "$BP_CONTAINER" psql -X -q -At -U bp_test_worker -d "$BP_DB" > "$BP_OUT/claim.out" 2> "$BP_OUT/claim.err" <<SQL || bp_fail "SEC-F1 claim on a marked row failed: $(cat "$BP_OUT/claim.err")"
SELECT count(*) FROM claim_publish_job('$JA', '$(bp_nonce)', 60);
SQL
bp_assert_eq "$(cat "$BP_OUT/claim.out")" "0" "SEC-F1 claim on the marked row returns zero rows"
[ ! -s "$BP_OUT/claim.err" ] || bp_fail "SEC-F1 the zero-row claim wrote to stderr: $(cat "$BP_OUT/claim.err")"
docker exec -i "$BP_CONTAINER" psql -X -q -At -U bp_test_worker -d "$BP_DB" > "$BP_OUT/sweep.out" 2> "$BP_OUT/sweep.err" <<SQL || bp_fail "SEC-F1 the sweep raised: $(cat "$BP_OUT/sweep.err")"
SELECT job_id FROM lease_due_publish_jobs(100, '$(bp_nonce)', 60);
SQL
grep -q "$JB" "$BP_OUT/sweep.out" || bp_fail "SEC-F1 tenant B's due job was not leased: $(cat "$BP_OUT/sweep.out")"
grep -q "$JA" "$BP_OUT/sweep.out" && bp_fail "SEC-F1 the marked job was leased"
grep -E "BP_SECURITY_ALERT tenant_mismatch_due_skipped job=$JA" "$BP_OUT/sweep.err" >/dev/null || bp_fail "SEC-F1 no tenant_mismatch_due_skipped warning for the marked job: $(cat "$BP_OUT/sweep.err")"
bp_pass SEC-F1
