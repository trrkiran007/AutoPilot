#!/usr/bin/env bash
# covers: AC-52
# template: bp_baseline
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# AC-52 Up, down, up leaves the schema identical (SPEC §3.7, §4.7). Template bp_baseline.
check_down() {  # DB BASELINE_DUMP_FILE BASELINE_ACL
  bp_dump "$1" > "$BP_OUT/$1.down.dump"
  diff "$2" "$BP_OUT/$1.down.dump" > "$BP_OUT/$1.down.diff" || { head -40 "$BP_OUT/$1.down.diff" >&2; bp_fail "AC-52 dump(after down) differs from dump(baseline)"; }
  bp_assert_eq "$(bp_db_acl "$1")" "$3" "AC-52 database ACL after down"
  bp_assert_eq "$(bp_scalar "$1" "SELECT count(*) FROM pg_shdepend d JOIN pg_roles r ON r.oid = d.refobjid WHERE d.dbid = (SELECT oid FROM pg_database WHERE datname = current_database()) AND r.rolname IN ('brandpilot_guard', 'brandpilot_operator')")" "0" "AC-52 guard and operator own nothing and hold no privilege in the database"
}
# --- clean baseline
bp_newdb clean bp_baseline; D="$BP_LAST_DB"
bp_dump "$D" > "$BP_OUT/baseline.dump"; ACL0="$(bp_db_acl "$D")"
[ -s "$BP_OUT/baseline.dump" ] || bp_fail "AC-52 harness: empty baseline dump"
bp_up "$D" > "$BP_OUT/up1.out" 2>&1 || { cat "$BP_OUT/up1.out" >&2; bp_fail "AC-52 up failed"; }
bp_validate "$D" > "$BP_OUT/val1.out" 2>&1 || { cat "$BP_OUT/val1.out" >&2; bp_fail "AC-52 validate failed"; }
bp_dump "$D" > "$BP_OUT/up1.dump"
[ "$(wc -l < "$BP_OUT/up1.dump")" -gt "$(wc -l < "$BP_OUT/baseline.dump")" ] || bp_fail "AC-52 the migrated schema is not larger than the baseline"
bp_down "$D" > "$BP_OUT/down.out" 2>&1 || { cat "$BP_OUT/down.out" >&2; bp_fail "AC-52 down failed"; }
check_down "$D" "$BP_OUT/baseline.dump" "$ACL0"
bp_up "$D" > "$BP_OUT/up2.out" 2>&1 || { cat "$BP_OUT/up2.out" >&2; bp_fail "AC-52 second up failed"; }
bp_validate "$D" > "$BP_OUT/val2.out" 2>&1 || { cat "$BP_OUT/val2.out" >&2; bp_fail "AC-52 second validate failed"; }
bp_dump "$D" > "$BP_OUT/up2.dump"
diff "$BP_OUT/up1.dump" "$BP_OUT/up2.dump" > "$BP_OUT/up.diff" || { head -40 "$BP_OUT/up.diff" >&2; bp_fail "AC-52 dump(up1) differs from dump(up2)"; }
bp_psql brandpilot_migrator "$D" -c "SELECT security_self_check()" >/dev/null || bp_fail "AC-52 security_self_check after the second up"
# --- the same round trip on a populated database keeps the rows
bp_newdb pop bp_preup; P="$BP_LAST_DB"
bp_dump "$P" > "$BP_OUT/pop.baseline.dump"; ACLP="$(bp_db_acl "$P")"
bp_scalar "$P" "SELECT string_agg(tbl || '=' || n || ':' || digest, ',' ORDER BY tbl) FROM bp_test.table_digests('{\"publish_attempts\": [\"call_deadline_at\"]}'::jsonb)" > "$BP_OUT/pop.before"
bp_up "$P" >/dev/null 2>&1 && bp_validate "$P" >/dev/null 2>&1 || bp_fail "AC-52 populated up failed"
bp_down_ack "$P" > "$BP_OUT/pop.down.out" 2>&1 || { cat "$BP_OUT/pop.down.out" >&2; bp_fail "AC-52 populated down failed"; }
check_down "$P" "$BP_OUT/pop.baseline.dump" "$ACLP"
bp_scalar "$P" "SELECT string_agg(tbl || '=' || n || ':' || digest, ',' ORDER BY tbl) FROM bp_test.table_digests('{\"publish_attempts\": [\"call_deadline_at\"]}'::jsonb)" > "$BP_OUT/pop.after"
cmp -s "$BP_OUT/pop.before" "$BP_OUT/pop.after" || bp_fail "AC-52 data changed over up + down on a populated database"
bp_pass AC-52
