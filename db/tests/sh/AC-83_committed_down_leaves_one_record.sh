#!/usr/bin/env bash
# covers: AC-83
# template: bp_template
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# AC-83 A committed down leaves exactly one record (SPEC §2.13.2, §2.13.3, §3.8): an acknowledged down in the default mode, one in map
# mode (each on its own database), and a down of an empty database (no acknowledgement needed, acknowledged = false).
DOWN="$BP_MIG/0002_schema_b15.down.sql"
# run_down DB MODE ACK(1/0)  -> output in $BP_OUT/down.out; LISTEN first, one command after the commit so psql prints the notification
run_down() {
  local db="$1" mode="$2" ack="$3" args=(-c "LISTEN bp_security_alert")
  [ "$ack" = 1 ] && args+=(-c "SET brandpilot.b15_down_ack = 'reopens-security-gaps:$db'")
  [ "$mode" = map ] && args+=(-c "SET brandpilot.b15_down_mode = 'map'")
  bp_psql brandpilot_migrator "$db" -v VERBOSITY=verbose "${args[@]}" -f "$DOWN" -c "SELECT 'after-commit'" >"$BP_OUT/down.out" 2>"$BP_OUT/down.err" \
    || { cat "$BP_OUT/down.err" >&2; bp_fail "AC-83 down failed on $db"; }
}
check_row() {   # DB MODE ACKNOWLEDGED(t/f) TENANTS ATTEMPTS QUARANTINED ESCALATIONS
  local db="$1" mode="$2" ackd="$3"
  bp_assert_eq "$(bp_audit_count "$db")" "1" "AC-83 $db: exactly one record"
  bp_assert "$db" "(SELECT migration = '0002_schema_b15' AND database_name = '$db' AND session_user_name = 'brandpilot_migrator' AND current_user_name = 'brandpilot_migrator'
                          AND mode = '$mode' AND acknowledged = '$ackd' AND tenant_count = $4 AND publish_attempt_count = $5 AND quarantined_jobs = $6 AND tenant_mismatch_escalations = $7
                          AND backend_pid > 0 AND xact_id IS NOT NULL AND txn_started_at <= recorded_at AND recorded_at > now() - interval '10 minutes'
                     FROM bp_audit.schema_rollback_events)" "AC-83 $db: the record's fields ($mode, acknowledged $ackd, counts $4/$5/$6/$7)"
  if [ "$ackd" = t ]; then
    bp_assert "$db" "(SELECT ack_value = 'reopens-security-gaps:$db' AND ack_source = 'session' FROM bp_audit.schema_rollback_events)" "AC-83 $db: ack_value and ack_source"
  else
    bp_assert "$db" "(SELECT ack_value IS NULL AND ack_source IS NULL FROM bp_audit.schema_rollback_events)" "AC-83 $db: no ack_value, no ack_source"
  fi
  grep -q "BP_SECURITY_ALERT schema_rollback" "$BP_OUT/down.err" "$BP_OUT/down.out" || bp_fail "AC-83 $db: no BP_SECURITY_ALERT schema_rollback on stderr"
  grep -q "Asynchronous notification \"bp_security_alert\"" "$BP_OUT/down.out" || { cat "$BP_OUT/down.out" >&2; bp_fail "AC-83 $db: no notification after the commit"; }
  grep "Asynchronous notification" "$BP_OUT/down.out" | grep -q "schema_rollback" || bp_fail "AC-83 $db: the notification does not name kind schema_rollback"
  grep "Asynchronous notification" "$BP_OUT/down.out" | grep -q "$db" || bp_fail "AC-83 $db: the notification does not name the database"
}

# default mode, tenant data present, acknowledged
bp_newdb d bp_template; D="$BP_LAST_DB"; bp_clear_blockers "$D"
cnt() { bp_scalar "$1" "SELECT (SELECT count(*) FROM tenants) || ' ' || (SELECT count(*) FROM publish_attempts) || ' ' || (SELECT count(*) FROM publish_jobs WHERE state = 'quarantined') || ' ' || (SELECT count(*) FROM escalation_events WHERE reason_code = 'tenant_mismatch')"; }
read -r t a q e <<<"$(cnt "$D")"
run_down "$D" refuse 1
check_row "$D" refuse t "$t" "$a" "$q" "$e"

# map mode, with the quarantined row and the mismatch escalation that map mode maps (so the counts are not all zero)
bp_newdb m bp_template; M="$BP_LAST_DB"
bp_su_replica "$M" "UPDATE jobs SET scheduled_for = NULL, next_attempt_at = NULL WHERE scheduled_for > now() OR next_attempt_at > now(); UPDATE jobs SET lease_owner = NULL, lease_until = NULL WHERE state = 'running';"
read -r t a q e <<<"$(cnt "$M")"
[ "$q" -ge 1 ] && [ "$e" -ge 1 ] || bp_fail "AC-83 fixture: expected a quarantined job and a tenant_mismatch escalation in the map database (got $q, $e)"
run_down "$M" map 1
check_row "$M" map t "$t" "$a" "$q" "$e"

# an empty database: no acknowledgement needed, one record with acknowledged = false
bp_newdb e bp_baseline; E="$BP_LAST_DB"
bp_up "$E" >"$BP_OUT/e_up.out" 2>&1 || { cat "$BP_OUT/e_up.out" >&2; bp_fail "AC-83 up on an empty database"; }
bp_validate "$E" >/dev/null 2>&1
run_down "$E" refuse 0
check_row "$E" refuse f 0 0 0 0
bp_pass AC-83
