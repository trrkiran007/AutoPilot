#!/usr/bin/env bash
# covers: AC-36
# template: bp_template
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# AC-36 A blocked change still raises an alert (SPEC §2.7, G-B15-14).
JF="$(bp_scalar "$BP_DB" "SELECT bp_test.u('JA_FT_MISMATCH')")"
docker exec -i "$BP_CONTAINER" psql -X -q -At -v ON_ERROR_STOP=1 -v VERBOSITY=verbose -U bp_test_app -d "$BP_DB" > "$BP_OUT/blocked.out" 2> "$BP_OUT/blocked.err" <<SQL
SELECT bp_test.as_tenant('tA');
UPDATE publish_jobs SET state = 'queued', last_error = NULL WHERE id = '$JF';
SQL
[ $? -ne 0 ] || bp_fail "AC-36 the update was not refused"
grep -q "BP005" "$BP_OUT/blocked.err" || { cat "$BP_OUT/blocked.err" >&2; bp_fail "AC-36 expected BP005"; }
grep -E "^WARNING: +(01000: )?BP_SECURITY_ALERT tenant_mismatch_change" "$BP_OUT/blocked.err" | grep -q "$JF" \
  || { cat "$BP_OUT/blocked.err" >&2; bp_fail "AC-36 no WARNING line with BP_SECURITY_ALERT tenant_mismatch_change and the job id"; }
bp_pass AC-36
