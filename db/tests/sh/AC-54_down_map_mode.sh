#!/usr/bin/env bash
# covers: AC-54
# template: bp_template
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"


# neutralise FLAGS...  q=quarantined job, e=tenant_mismatch escalation, f=future jobs row, l=leased running jobs row
neutralise() {  # DB FLAGS  (a flag listed here is REMOVED from the data)
  local db="$1" flags="$2" sql=""
  case "$flags" in *q*) sql="$sql UPDATE publish_jobs SET state = 'failed_terminal' WHERE state = 'quarantined';";; esac
  case "$flags" in *e*) sql="$sql UPDATE escalation_events SET reason_code = 'dead_letter' WHERE reason_code = 'tenant_mismatch';";; esac
  case "$flags" in *f*) sql="$sql UPDATE jobs SET scheduled_for = NULL, next_attempt_at = NULL WHERE scheduled_for > now() OR next_attempt_at > now();";; esac
  case "$flags" in *l*) sql="$sql UPDATE jobs SET lease_owner = NULL, lease_until = NULL WHERE state = 'running';";; esac
  [ -z "$sql" ] || bp_su_replica "$db" "$sql"
}

# AC-54 Down in map mode (SPEC §3.7, §5.5 step 2). The fixture database minus its future-scheduled and
# leased jobs rows. A3-style note: version/updated_at/state of mapped jobs are not specified, so mapped
# jobs are compared on every other column.
# Security R2-1: with tenant data (the fixtures have it) map mode also needs the acknowledgement, so MAPCMD sets it.
# That map mode alone is refused is tested in sh/SEC-R2-1_map_mode_ack.sh.
MAPCMD() { bp_psql brandpilot_migrator "$1" -v VERBOSITY=verbose -c "SET brandpilot.b15_down_mode = 'map'" -c "SET brandpilot.b15_down_ack = 'reopens-security-gaps:$1'" -f "$BP_MIG/0002_schema_b15.down.sql"; }
DROPPED='{"publish_attempts": ["call_deadline_at"], "jobs": ["lease_owner", "lease_until", "next_attempt_at", "scheduled_for"]}'
bp_newdb map bp_template; D="$BP_LAST_DB"
neutralise "$D" fl
nq="$(bp_scalar "$D" "SELECT count(*) FROM publish_jobs WHERE state = 'quarantined'")"
ne="$(bp_scalar "$D" "SELECT count(*) FROM escalation_events WHERE reason_code = 'tenant_mismatch'")"
[ "$nq" -ge 1 ] && [ "$ne" -ge 1 ] || bp_fail "AC-54 harness: no quarantined job or tenant_mismatch escalation in the fixtures"
# the default mode still refuses
out="$(bp_down "$D" 2>&1)" && bp_fail "AC-54 default-mode down succeeded"
case "$out" in *BP900*) ;; *) bp_fail "AC-54 default mode: expected BP900, got: $out";; esac
# snapshot: everything except the rows that map mode is allowed to touch
bp_scalar "$D" "CREATE TABLE bp_test.mapped_jobs AS SELECT id, to_jsonb(j) - ARRAY['state', 'version', 'updated_at'] AS j FROM publish_jobs j WHERE state = 'quarantined'; CREATE TABLE bp_test.mapped_esc AS SELECT id, to_jsonb(e) - 'reason_code' AS j FROM escalation_events e WHERE reason_code = 'tenant_mismatch'" >/dev/null
bp_scalar "$D" "SELECT string_agg(tbl || '=' || n || ':' || digest, ',' ORDER BY tbl) FROM bp_test.table_digests('$DROPPED'::jsonb, ARRAY['audit_events', 'publish_jobs', 'escalation_events', 'worker_execution_contexts'])" > "$BP_OUT/map.before"
bp_scalar "$D" "SELECT count(*) FROM audit_events" > "$BP_OUT/audit.before"
bp_scalar "$D" "SELECT string_agg(id::text, ',' ORDER BY id) FROM publish_jobs WHERE state <> 'quarantined'" > "$BP_OUT/otherjobs.before"
bp_scalar "$D" "SELECT md5(string_agg(to_jsonb(j)::text, ',' ORDER BY id)) FROM publish_jobs j WHERE state <> 'quarantined'" > "$BP_OUT/otherjobs.digest.before"
MAPCMD "$D" > "$BP_OUT/map.out" 2>&1 || { cat "$BP_OUT/map.out" >&2; bp_fail "AC-54 map-mode down failed"; }
bp_assert "$D" "(SELECT count(*) FROM bp_test.mapped_jobs m JOIN publish_jobs j ON j.id = m.id WHERE j.state = 'failed_terminal' AND to_jsonb(j) - ARRAY['state', 'version', 'updated_at'] = m.j) = $nq" "AC-54 quarantined jobs are failed_terminal, last_error and the rest unchanged"
bp_assert "$D" "(SELECT count(*) FROM bp_test.mapped_esc m JOIN escalation_events e ON e.id = m.id WHERE e.reason_code = 'dead_letter' AND to_jsonb(e) - 'reason_code' = m.j) = $ne" "AC-54 tenant_mismatch escalations are dead_letter"
bp_assert "$D" "(SELECT count(*) FROM audit_events WHERE event_type = 'schema.b15_down_mapped' AND actor_kind = 'system') = $nq" "AC-54 one schema.b15_down_mapped audit row per mapped job"
bp_assert_eq "$(bp_scalar "$D" "SELECT count(*) FROM audit_events")" "$(( $(cat "$BP_OUT/audit.before") + nq ))" "AC-54 audit_events grew by the mapped jobs only"
bp_scalar "$D" "SELECT string_agg(tbl || '=' || n || ':' || digest, ',' ORDER BY tbl) FROM bp_test.table_digests('$DROPPED'::jsonb, ARRAY['audit_events', 'publish_jobs', 'escalation_events', 'worker_execution_contexts'])" > "$BP_OUT/map.after"
cmp -s "$BP_OUT/map.before" "$BP_OUT/map.after" || { diff <(tr ',' '\n' < "$BP_OUT/map.before") <(tr ',' '\n' < "$BP_OUT/map.after") >&2; bp_fail "AC-54 other rows changed"; }
bp_assert_eq "$(bp_scalar "$D" "SELECT md5(string_agg(to_jsonb(j)::text, ',' ORDER BY id)) FROM publish_jobs j WHERE id NOT IN (SELECT id FROM bp_test.mapped_jobs)")" "$(cat "$BP_OUT/otherjobs.digest.before")" "AC-54 unmapped publish_jobs rows unchanged"
bp_assert "$D" "(SELECT count(*) FROM escalation_events) = (SELECT count(*) FROM bp_test.mapped_esc) + (SELECT count(*) FROM escalation_events WHERE id NOT IN (SELECT id FROM bp_test.mapped_esc))" "AC-54 escalation row count equal"
# map mode still refuses future-scheduled and leased jobs rows
bp_newdb future bp_template; F="$BP_LAST_DB"
neutralise "$F" l
out="$(MAPCMD "$F" 2>&1)" && bp_fail "AC-54 map mode accepted a future-scheduled jobs row"
case "$out" in *BP900*) ;; *) bp_fail "AC-54 future jobs: expected BP900, got: $out";; esac
bp_newdb leased bp_template; L="$BP_LAST_DB"
neutralise "$L" f
out="$(MAPCMD "$L" 2>&1)" && bp_fail "AC-54 map mode accepted a leased running jobs row"
case "$out" in *BP900*) ;; *) bp_fail "AC-54 leased jobs: expected BP900, got: $out";; esac
bp_pass AC-54
