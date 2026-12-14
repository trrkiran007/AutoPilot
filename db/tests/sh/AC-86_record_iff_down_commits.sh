#!/usr/bin/env bash
# covers: AC-86
# template: bp_template
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# AC-86 The record exists if and only if down commits (SPEC §2.13.4, §3.8).
# (1) static, with grep -n: the line that calls bp_audit.record_schema_rollback comes before the first DROP, REVOKE, ALTER FUNCTION,
#     ALTER TABLE ... DROP and UPDATE statement of the down file. SQL comments are ignored. A line that only names the function inside a
#     quoted string (an existence check, 'bp_audit.record_schema_rollback(text, jsonb)'::regprocedure) is not the call.
# (2) fault injection: a view that depends on jobs.lease_owner (a column down drops; spec phase 2) makes an acknowledged down fail at the
#     column drop, AFTER the audit call. The transaction rolls back: no record, no notification, schema unchanged. The writer's WARNING
#     on stderr proves the call really ran before the failure.
DOWNFILE="$(docker exec "$BP_CONTAINER" cat "$BP_MIG/0002_schema_b15.down.sql")" || bp_fail "AC-86 cannot read the down file"
printf '%s\n' "$DOWNFILE" | sed -E 's/--.*$//' > "$BP_OUT/down.nocomment"
call="$(grep -n -E "(^|[^'\"A-Za-z_.])bp_audit\.record_schema_rollback[[:space:]]*\(" "$BP_OUT/down.nocomment" | grep -v -E "regproc|to_regproc|pg_proc" | head -1 | cut -d: -f1)"
[ -n "$call" ] || bp_fail "AC-86 no call of bp_audit.record_schema_rollback found in the down file"
first="$(grep -n -i -E "^[[:space:]]*(DROP[[:space:]]|REVOKE[[:space:]]|ALTER[[:space:]]+FUNCTION|UPDATE[[:space:]]|ALTER[[:space:]]+TABLE[^;]*[[:space:]]DROP[[:space:]]|EXECUTE[^;]*'[[:space:]]*(DROP|REVOKE|UPDATE|ALTER[[:space:]]+FUNCTION)[[:space:]])" "$BP_OUT/down.nocomment" | head -1 | cut -d: -f1)"
[ -n "$first" ] || bp_fail "AC-86 harness: found no destructive statement in the down file (pattern broken?)"
[ "$call" -lt "$first" ] || bp_fail "AC-86 the audit call is on line $call, but the first destructive statement is on line $first"
echo "# AC-86: audit call on line $call, first destructive statement on line $first"

bp_newdb f bp_template; T="$BP_LAST_DB"; bp_clear_blockers "$T"
bp_su "$T" -c "CREATE VIEW bp_test_block AS SELECT lease_owner FROM jobs" >/dev/null || bp_fail "AC-86 fixture: the blocking view"
bp_dump "$T" > "$BP_OUT/before.dump"
n0="$(bp_audit_count "$T")"
bp_psql brandpilot_migrator "$T" -v VERBOSITY=verbose -c "LISTEN bp_security_alert" -c "SET brandpilot.b15_down_ack = 'reopens-security-gaps:$T'" \
  -f "$BP_MIG/0002_schema_b15.down.sql" >"$BP_OUT/f.out" 2>"$BP_OUT/f.err" && bp_fail "AC-86 down succeeded although a view depends on jobs.lease_owner"
grep -q -E "2BP01|depend" "$BP_OUT/f.err" || { cat "$BP_OUT/f.err" >&2; bp_fail "AC-86 the failure is not the dependency error at the column drop"; }
grep -q "BP_SECURITY_ALERT schema_rollback" "$BP_OUT/f.err" || { cat "$BP_OUT/f.err" >&2; bp_fail "AC-86 the audit writer's warning is missing: the audit call did not run before the failure"; }
grep -q "Asynchronous notification" "$BP_OUT/f.out" "$BP_OUT/f.err" && bp_fail "AC-86 a notification was delivered although down rolled back"
bp_assert_eq "$(bp_audit_count "$T")" "$n0" "AC-86 no record exists after the failed down"
bp_dump "$T" > "$BP_OUT/after.dump"; cmp -s "$BP_OUT/before.dump" "$BP_OUT/after.dump" || bp_fail "AC-86 the schema changed although down failed"
bp_su "$T" -c "DROP VIEW bp_test_block" >/dev/null
# control: without the view, the same database goes down and leaves its one record
bp_down_ack "$T" >"$BP_OUT/ok.out" 2>&1 || { cat "$BP_OUT/ok.out" >&2; bp_fail "AC-86 control: down failed without the view"; }
bp_assert_eq "$(bp_audit_count "$T")" "$((n0 + 1))" "AC-86 control: one record after the committed down"
bp_pass AC-86
