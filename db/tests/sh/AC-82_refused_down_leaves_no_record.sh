#!/usr/bin/env bash
# covers: AC-82
# template: bp_template
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# AC-82 A refused down leaves no record (SPEC §2.13.4, §3.8). Six refusals; after each, the record count is unchanged
# and the schema is exactly as it was. Control: AC-83 shows the same database goes down with the right acknowledgement.
DOWN="$BP_MIG/0002_schema_b15.down.sql"
# check DB LABEL PATTERN OUTPUT  -> the output names PATTERN (BP900 ...), the count is as before, the schema is untouched
check() {
  local db="$1" label="$2" pat="$3" out="$4"
  case "$out" in *BP900*) ;; *) bp_fail "AC-82 $label: expected BP900, got: $out";; esac
  printf '%s' "$out" | grep -q "$pat" || bp_fail "AC-82 $label: expected the message to match <$pat>, got: $out"
  [ -z "${5:-}" ] || bp_assert_eq "$(bp_audit_count "$db")" "$5" "AC-82 $label: the record count"
  bp_dump "$db" > "$BP_OUT/after.dump"
  cmp -s "$BP_OUT/before.dump" "$BP_OUT/after.dump" || bp_fail "AC-82 $label: the schema changed although down was refused"
  bp_assert "$db" "(SELECT count(*) FROM worker_execution_contexts) >= 0 AND NOT has_database_privilege('brandpilot_app', current_database(), 'TEMPORARY')" "AC-82 $label: TEMP is still revoked"
}
prep() { bp_newdb "$1" bp_template; PDB="$BP_LAST_DB"; }

# (1) the quarantined-row refusal, default mode
prep q; bp_dump "$PDB" > "$BP_OUT/before.dump"; n0="$(bp_audit_count "$PDB")"
check "$PDB" "quarantined row (default mode)" "quarantined" "$(bp_down "$PDB" 2>&1)" "$n0"

# (2) tenant data, no acknowledgement, default mode (blockers removed so that this is the only reason)
prep t; bp_clear_blockers "$PDB"; bp_dump "$PDB" > "$BP_OUT/before.dump"; n0="$(bp_audit_count "$PDB")"
check "$PDB" "tenant data without acknowledgement (default mode)" "G-B15-6" "$(bp_down "$PDB" 2>&1)" "$n0"

# (3) the same in map mode
prep m; bp_su_replica "$PDB" "UPDATE jobs SET scheduled_for = NULL, next_attempt_at = NULL WHERE scheduled_for > now() OR next_attempt_at > now(); UPDATE jobs SET lease_owner = NULL, lease_until = NULL WHERE state = 'running';"
bp_dump "$PDB" > "$BP_OUT/before.dump"; n0="$(bp_audit_count "$PDB")"
check "$PDB" "tenant data without acknowledgement (map mode)" "G-B15-6" "$(bp_psql brandpilot_migrator "$PDB" -v VERBOSITY=verbose -c "SET brandpilot.b15_down_mode = 'map'" -f "$DOWN" 2>&1)" "$n0"

# (4) a wrong-database acknowledgement
prep w; bp_clear_blockers "$PDB"; bp_dump "$PDB" > "$BP_OUT/before.dump"; n0="$(bp_audit_count "$PDB")"
check "$PDB" "a wrong-database acknowledgement" "BP900" "$(bp_psql brandpilot_migrator "$PDB" -v VERBOSITY=verbose -c "SET brandpilot.b15_down_ack = 'reopens-security-gaps:some_other_db'" -f "$DOWN" 2>&1)" "$n0"

# (5) a persisted acknowledgement (AC-85): database default, then role-in-database default
prep p; bp_clear_blockers "$PDB"; bp_dump "$PDB" > "$BP_OUT/before.dump"; n0="$(bp_audit_count "$PDB")"
bp_su "$PDB" -c "ALTER DATABASE \"$PDB\" SET brandpilot.b15_down_ack = 'reopens-security-gaps:$PDB'" >/dev/null || bp_fail "AC-82 fixture: ALTER DATABASE SET"
check "$PDB" "a persisted acknowledgement (database)" "persisted" "$(bp_down "$PDB" 2>&1)" "$n0"
bp_su "$PDB" -c "ALTER DATABASE \"$PDB\" RESET brandpilot.b15_down_ack" >/dev/null
bp_su "$PDB" -c "ALTER ROLE brandpilot_migrator IN DATABASE \"$PDB\" SET brandpilot.b15_down_ack = 'reopens-security-gaps:$PDB'" >/dev/null || bp_fail "AC-82 fixture: ALTER ROLE IN DATABASE SET"
check "$PDB" "a persisted acknowledgement (role in database)" "persisted" "$(bp_down "$PDB" 2>&1)" "$n0"

# (6) a missing audit migration
prep a; bp_su "$PDB" -c "DROP SCHEMA bp_audit CASCADE" >/dev/null; bp_dump "$PDB" > "$BP_OUT/before.dump"
check "$PDB" "a missing audit migration" "rollback_audit_missing" "$(bp_down_ack_as brandpilot_migrator "$PDB")"
bp_pass AC-82
