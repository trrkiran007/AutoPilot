#!/usr/bin/env bash
# covers: AC-53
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

# AC-53 Down refuses to lose data by default (SPEC §3.7, §5.5). The fixture database holds all four
# blockers; for each one, the other three are removed first so that the refusal is attributable.
try_blocker() {  # NAME REMOVE_FLAGS
  local name="$1" remove="$2" db
  bp_newdb "$name" bp_template; db="$BP_LAST_DB"
  neutralise "$db" "$remove"
  bp_dump "$db" > "$BP_OUT/$name.before"
  out="$(bp_down "$db" 2>&1)" && bp_fail "AC-53 $name: down succeeded with a blocking row present"
  case "$out" in *BP900*) ;; *) bp_fail "AC-53 $name: expected BP900, got: $out";; esac
  bp_dump "$db" > "$BP_OUT/$name.after"
  cmp -s "$BP_OUT/$name.before" "$BP_OUT/$name.after" || bp_fail "AC-53 $name: the schema changed although down was refused"
  echo "$out" | grep -qi "BP900" || true
  echo "AC-53 $name: refused with: $(echo "$out" | grep BP900 | head -1)"
}
try_blocker quarantined_job efl
try_blocker mismatch_escalation qfl
try_blocker future_jobs_row qel
try_blocker leased_running_job qef
# control: with every blocker gone, down succeeds in the default mode. The control database holds no tenants and no
# attempts (up applied to a clean baseline). Changed after bp-security F-3 on PR #3: a database that holds tenant data
# is refused even without the four blockers (sh/SEC-F3_down_refuses_with_tenant_data.sh), so the fixture database can no
# longer serve as the "all clear" control.
bp_newdb control bp_baseline; C="$BP_LAST_DB"
bp_up "$C" > "$BP_OUT/control_up.out" 2>&1 || { cat "$BP_OUT/control_up.out" >&2; bp_fail "AC-53 control: up on a clean baseline failed"; }
bp_down "$C" > "$BP_OUT/control.out" 2>&1 || { cat "$BP_OUT/control.out" >&2; bp_fail "AC-53 control: down failed although no blocker is left"; }
bp_pass AC-53
