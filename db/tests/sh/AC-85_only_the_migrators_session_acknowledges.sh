#!/usr/bin/env bash
# covers: AC-85
# template: bp_template
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# AC-85 Only the migrator's own session supplies the acknowledgement (SPEC §2.13.4, §3.8, phase 2 wording: stored defaults are found in
# pg_db_role_setting). The cluster-wide ALTER ROLE at the end is undone by the trap, whatever happens.
trap 'bp_psql postgres postgres -c "ALTER ROLE brandpilot_migrator RESET brandpilot.b15_down_ack" >/dev/null 2>&1' EXIT
bp_newdb x bp_template; T="$BP_LAST_DB"; bp_clear_blockers "$T"
ACK="reopens-security-gaps:$T"
# app, worker, migrator (and dual): the stored defaults cannot be set
for role in bp_test_app bp_test_worker brandpilot_migrator bp_test_dual; do
  for stmt in "ALTER DATABASE \"$T\" SET brandpilot.b15_down_ack = '$ACK'" "ALTER ROLE CURRENT_USER SET brandpilot.b15_down_ack = '$ACK'" "ALTER ROLE $role SET brandpilot.b15_down_ack = '$ACK'"; do
    out="$(bp_psql "$role" "$T" -v VERBOSITY=verbose -c "$stmt" 2>&1)" && bp_fail "AC-85 $role: <$stmt> was accepted"
    case "$out" in *42501*) ;; *) bp_fail "AC-85 $role: <$stmt> expected 42501, got: $out";; esac
  done
done
bp_assert_eq "$(bp_scalar "$T" "SELECT count(*) FROM pg_db_role_setting WHERE setconfig::text LIKE '%b15_down_ack%'")" "0" "AC-85 nothing was stored"
# superuser stores it: the role default (cluster-wide), the database default, the role-in-database default; each makes down refuse, no record
n0="$(bp_audit_count "$T")"
bp_dump "$T" > "$BP_OUT/before.dump"
try_persisted() {   # LABEL SETUP_SQL TEARDOWN_SQL
  bp_psql postgres postgres -c "$2" >/dev/null || bp_fail "AC-85 fixture: $2"
  out="$(bp_down "$T" 2>&1)" && bp_fail "AC-85 $1: down succeeded with a persisted acknowledgement"
  case "$out" in *BP900*persisted*) ;; *) bp_fail "AC-85 $1: expected BP900 ... acknowledgement persisted, got: $out";; esac
  bp_assert_eq "$(bp_audit_count "$T")" "$n0" "AC-85 $1: no record was written"
  bp_dump "$T" > "$BP_OUT/after.dump"; cmp -s "$BP_OUT/before.dump" "$BP_OUT/after.dump" || bp_fail "AC-85 $1: the schema changed"
  bp_psql postgres postgres -c "$3" >/dev/null || bp_fail "AC-85 fixture teardown: $3"
}
try_persisted "ALTER ROLE migrator SET" "ALTER ROLE brandpilot_migrator SET brandpilot.b15_down_ack = '$ACK'" "ALTER ROLE brandpilot_migrator RESET brandpilot.b15_down_ack"
try_persisted "ALTER DATABASE SET" "ALTER DATABASE \"$T\" SET brandpilot.b15_down_ack = '$ACK'" "ALTER DATABASE \"$T\" RESET brandpilot.b15_down_ack"
try_persisted "ALTER ROLE IN DATABASE SET" "ALTER ROLE brandpilot_migrator IN DATABASE \"$T\" SET brandpilot.b15_down_ack = '$ACK'" "ALTER ROLE brandpilot_migrator IN DATABASE \"$T\" RESET brandpilot.b15_down_ack"
try_persisted "ALTER ROLE ALL SET" "ALTER ROLE ALL SET brandpilot.b15_down_ack = '$ACK'" "ALTER ROLE ALL RESET brandpilot.b15_down_ack"
# a stored default is refused even when no acknowledgement would be needed (an empty database), and even with a session SET on top
bp_newdb e bp_baseline; E="$BP_LAST_DB"
bp_up "$E" >/dev/null 2>&1 || bp_fail "AC-85 up on an empty database"; bp_validate "$E" >/dev/null 2>&1
bp_psql postgres postgres -c "ALTER DATABASE \"$E\" SET brandpilot.b15_down_ack = 'reopens-security-gaps:$E'" >/dev/null
out="$(bp_down "$E" 2>&1)" && bp_fail "AC-85 empty database with a stored acknowledgement: down succeeded"
case "$out" in *BP900*persisted*) ;; *) bp_fail "AC-85 empty database: expected BP900 persisted, got: $out";; esac
out="$(bp_down_ack "$E" 2>&1)" && bp_fail "AC-85 a session SET on top of a stored default made down succeed"
case "$out" in *BP900*persisted*) ;; *) bp_fail "AC-85 session SET over a stored default: expected BP900 persisted, got: $out";; esac
bp_assert_eq "$(bp_audit_count "$E")" "0" "AC-85 no record in the empty database"
# the down file run by the app, worker or dual login: 42501 or BP900, no record, no change
for role in bp_test_app bp_test_worker bp_test_dual bp_test_operator; do
  out="$(bp_down_ack_as "$role" "$T")" && true
  case "$out" in *42501*|*BP900*) ;; *) bp_fail "AC-85 $role running the down file: expected 42501 or BP900, got: $out";; esac
  printf '%s' "$out" | grep -q "COMMIT\b" && : 
  bp_assert_eq "$(bp_audit_count "$T")" "$n0" "AC-85 $role: no record was written"
  bp_dump "$T" > "$BP_OUT/after.dump"; cmp -s "$BP_OUT/before.dump" "$BP_OUT/after.dump" || bp_fail "AC-85 $role: the schema changed"
done
bp_pass AC-85
