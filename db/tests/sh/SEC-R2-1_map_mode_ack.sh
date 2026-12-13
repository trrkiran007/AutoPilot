#!/usr/bin/env bash
# covers: SEC-R2-1
# template: bp_template
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# SEC-R2-1 (bp-security round 2, R2-1) Map mode must not be a way round the acknowledgement. With tenant data present
# the down migration re-opens TEMP for app, DELETE on publish_attempts for the worker and UPDATE on
# reconciliation_events for the app; BOTH the default mode and map mode refuse unless
# brandpilot.b15_down_ack = 'reopens-security-gaps:<database>' is set. The refusal names the gaps it would re-open
# and must not recommend map mode (or any other bypass). Written from the finding and the coordinator's brief.
set_state() {  # DB FLAGS: remove blockers  q=quarantined job, e=tenant_mismatch escalation, f=future jobs row, l=leased running jobs row
  local db="$1" flags="$2" sql=""
  case "$flags" in *q*) sql="$sql UPDATE publish_jobs SET state = 'failed_terminal' WHERE state = 'quarantined';";; esac
  case "$flags" in *e*) sql="$sql UPDATE escalation_events SET reason_code = 'dead_letter' WHERE reason_code = 'tenant_mismatch';";; esac
  case "$flags" in *f*) sql="$sql UPDATE jobs SET scheduled_for = NULL, next_attempt_at = NULL WHERE scheduled_for > now() OR next_attempt_at > now();";; esac
  case "$flags" in *l*) sql="$sql UPDATE jobs SET lease_owner = NULL, lease_until = NULL WHERE state = 'running';";; esac
  [ -z "$sql" ] || bp_su_replica "$db" "$sql"
}
run_down() {  # DB MODE(default|map) ACK(none|right|wrong)
  local db="$1" mode="$2" ack="$3" args=()
  [ "$mode" = map ] && args+=(-c "SET brandpilot.b15_down_mode = 'map'")
  case "$ack" in
    right) args+=(-c "SET brandpilot.b15_down_ack = 'reopens-security-gaps:$db'");;
    wrong) args+=(-c "SET brandpilot.b15_down_ack = 'reopens-security-gaps:some_other_db'");;
  esac
  bp_psql brandpilot_migrator "$db" -v VERBOSITY=verbose ${args[@]+"${args[@]}"} -f "$BP_MIG/0002_schema_b15.down.sql"
}
untouched() {  # DB LABEL  -> schema, ACL and the three privileges are as after up
  bp_dump "$1" > "$BP_OUT/$2.after"
  cmp -s "$BP_OUT/$2.before" "$BP_OUT/$2.after" || bp_fail "SEC-R2-1 $2: the schema changed although down was refused"
  bp_assert_eq "$(bp_db_acl "$1")" "$(cat "$BP_OUT/$2.acl")" "SEC-R2-1 $2: the database ACL changed"
  bp_assert "$1" "NOT has_database_privilege('brandpilot_app', current_database(), 'TEMPORARY')" "SEC-R2-1 $2: TEMP for app was re-opened"
  bp_assert "$1" "NOT has_table_privilege('brandpilot_worker', 'publish_attempts', 'DELETE')" "SEC-R2-1 $2: worker DELETE on publish_attempts was re-opened"
  bp_assert "$1" "NOT has_table_privilege('brandpilot_app', 'reconciliation_events', 'UPDATE')" "SEC-R2-1 $2: app UPDATE on reconciliation_events was re-opened"
}
refused() {  # DB MODE ACK LABEL
  local out
  bp_dump "$1" > "$BP_OUT/$4.before"; bp_db_acl "$1" > "$BP_OUT/$4.acl"
  out="$(run_down "$1" "$2" "$3" 2>&1)" && bp_fail "SEC-R2-1 $4: down was accepted ($2 mode, ack $3)"
  case "$out" in *BP900*) ;; *) bp_fail "SEC-R2-1 $4: expected BP900, got: $out";; esac
  for gap in G-B15-6 G-B15-7 G-B15-10; do
    printf '%s' "$out" | grep -q "$gap" || bp_fail "SEC-R2-1 $4: the refusal does not name $gap: $out"
  done
  printf '%s' "$out" | grep -qiE 'use map|or map mode|map mode to' && bp_fail "SEC-R2-1 $4: the refusal recommends map mode: $out"
  untouched "$1" "$4"
}

# 1. map mode WITHOUT the acknowledgement (the quarantined job and the mismatch escalation stay: map mode would map them)
bp_newdb map bp_template; M="$BP_LAST_DB"; set_state "$M" fl
bp_assert "$M" "(SELECT count(*) FROM tenants) >= 2 AND (SELECT count(*) FROM publish_attempts) >= 10 AND EXISTS (SELECT 1 FROM publish_jobs WHERE state = 'quarantined')" "SEC-R2-1 precondition: tenant data and a quarantined job"
refused "$M" map none map_no_ack
refused "$M" map wrong map_wrong_ack
# 2. map mode WITH the acknowledgement proceeds, maps, and says so
out="$(run_down "$M" map right 2>&1)" || bp_fail "SEC-R2-1 map mode with the acknowledgement failed: $out"
case "$out" in *BP_SECURITY_ALERT*b15_down_with_tenant_data*) ;; *) bp_fail "SEC-R2-1 no b15_down_with_tenant_data warning: $out";; esac
bp_assert "$M" "NOT EXISTS (SELECT 1 FROM publish_jobs WHERE state = 'quarantined') AND EXISTS (SELECT 1 FROM audit_events WHERE event_type = 'schema.b15_down_mapped')" "SEC-R2-1 map mode with the acknowledgement mapped the quarantined job"

# 3. default mode behaves the same (no other blocker left, so only the tenant data can refuse)
bp_newdb def bp_template; D="$BP_LAST_DB"; set_state "$D" qefl
refused "$D" default none default_no_ack
refused "$D" default wrong default_wrong_ack
out="$(run_down "$D" default right 2>&1)" || bp_fail "SEC-R2-1 default mode with the acknowledgement failed: $out"
case "$out" in *BP_SECURITY_ALERT*b15_down_with_tenant_data*) ;; *) bp_fail "SEC-R2-1 default mode: no b15_down_with_tenant_data warning: $out";; esac
bp_assert "$D" "has_database_privilege('brandpilot_app', current_database(), 'TEMPORARY')" "SEC-R2-1 control: with the acknowledgement the gaps do re-open (so the refusals above protected something)"
bp_pass SEC-R2-1
