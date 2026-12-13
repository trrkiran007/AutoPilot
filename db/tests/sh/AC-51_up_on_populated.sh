#!/usr/bin/env bash
# covers: AC-51
# template: bp_preup
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# AC-51 Up applies on a populated baseline (SPEC §3.7). Template bp_preup = baseline + pre-up fixtures.
bp_scalar "$BP_DB" "SELECT string_agg(tbl || '=' || n, ',' ORDER BY tbl) FROM bp_test.row_counts()" > "$BP_OUT/before.counts"
[ "$(grep -o '[a-z_]*=[1-9]' "$BP_OUT/before.counts" | wc -l)" -ge 5 ] || bp_fail "AC-51 harness: the pre-up fixtures are missing"
bp_up "$BP_DB" > "$BP_OUT/up.out" 2>&1 || { cat "$BP_OUT/up.out" >&2; bp_fail "AC-51 up failed on a populated database"; }
bp_validate "$BP_DB" > "$BP_OUT/val.out" 2>&1 || { cat "$BP_OUT/val.out" >&2; bp_fail "AC-51 validate failed"; }
bp_psql brandpilot_migrator "$BP_DB" -c "SELECT security_self_check()" >/dev/null || bp_fail "AC-51 security_self_check failed after up"
# every table that existed before has the same number of rows (new tables, if any, are ignored)
bp_scalar "$BP_DB" "SELECT string_agg(tbl || '=' || n, ',' ORDER BY tbl) FROM bp_test.row_counts()" > "$BP_OUT/after.counts"
for pair in $(tr ',' ' ' < "$BP_OUT/before.counts"); do
  tbl="${pair%%=*}"; n="${pair##*=}"
  grep -q "\\(^\\|,\\)$tbl=$n\\(,\\|\$\\)" "$BP_OUT/after.counts" || bp_fail "AC-51 row count of $tbl changed: before $n, after: $(tr ',' '\n' < "$BP_OUT/after.counts" | grep "^$tbl=")"
done
bp_assert "$BP_DB" "(SELECT count(*) FROM publish_jobs WHERE id IN (bp_test.u('JP_FT'), bp_test.u('JP_RETRY'))) = 2" "AC-51 the two pre-up jobs are still there"
bp_pass AC-51
