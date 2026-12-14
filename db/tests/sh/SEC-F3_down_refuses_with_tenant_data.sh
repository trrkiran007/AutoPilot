#!/usr/bin/env bash
# covers: SEC-F3
# template: bp_template
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# SEC-F3 (bp-security F-3, Medium) "Forward-only from the first pilot tenant" (D-7) must be enforced by the
# database, not by prose. With tenant data present the down migration refuses by default (BP900), even when none of
# the four older blockers (AC-53) is left, and the message names the gaps that would re-open (SPEC §5.5: G-B15-6, 7, 10,
# 12, 14 and L-1). It proceeds only with brandpilot.b15_down_ack = 'reopens-security-gaps:<database>' (or map mode).
# A refused down changes nothing.
# Control: an empty database (no tenants, no attempts) still goes down without any acknowledgement.
bp_newdb t bp_template; T="$BP_LAST_DB"
# remove the four AC-53 blockers: a quarantined job, a tenant_mismatch escalation, future jobs rows, leased running jobs rows
bp_su_replica "$T" "UPDATE publish_jobs SET state = 'failed_terminal' WHERE state = 'quarantined';
                    UPDATE escalation_events SET reason_code = 'dead_letter' WHERE reason_code = 'tenant_mismatch';
                    UPDATE jobs SET scheduled_for = NULL, next_attempt_at = NULL WHERE scheduled_for > now() OR next_attempt_at > now();
                    UPDATE jobs SET lease_owner = NULL, lease_until = NULL WHERE state = 'running';"
bp_assert "$T" "(SELECT count(*) FROM tenants) >= 2 AND (SELECT count(*) FROM publish_attempts) >= 10" "SEC-F3 the database holds tenant data"
bp_dump "$T" > "$BP_OUT/before.dump"
acl_before="$(bp_db_acl "$T")"
out="$(bp_down "$T" 2>&1)" && bp_fail "SEC-F3 down succeeded silently on a database with tenant data"
case "$out" in *BP900*) ;; *) bp_fail "SEC-F3 expected BP900, got: $out";; esac
for gap in G-B15-6 G-B15-7 G-B15-10 G-B15-12 G-B15-14 L-1; do
  printf '%s' "$out" | grep -qi "$gap" || bp_fail "SEC-F3 the refusal does not name the gap '$gap': $out"
done
bp_dump "$T" > "$BP_OUT/after.dump"
cmp -s "$BP_OUT/before.dump" "$BP_OUT/after.dump" || bp_fail "SEC-F3 the schema changed although down was refused"
bp_assert_eq "$(bp_db_acl "$T")" "$acl_before" "SEC-F3 the database ACL changed although down was refused"
# the privileges that the down would re-open are still closed
bp_assert "$T" "NOT has_database_privilege('brandpilot_app', current_database(), 'TEMPORARY')" "SEC-F3 TEMP is still revoked after a refused down"
bp_assert "$T" "NOT has_table_privilege('brandpilot_app', 'reconciliation_events', 'UPDATE')" "SEC-F3 app still cannot UPDATE reconciliation_events"
bp_assert "$T" "NOT has_table_privilege('brandpilot_worker', 'publish_attempts', 'DELETE')" "SEC-F3 worker still cannot DELETE publish_attempts"

# a wrong acknowledgement (another database's name) does not open it
out="$(bp_psql brandpilot_migrator "$T" -v VERBOSITY=verbose -c "SET brandpilot.b15_down_ack = 'reopens-security-gaps:some_other_db'" -f "$BP_MIG/0002_schema_b15.down.sql" 2>&1)" && bp_fail "SEC-F3 a wrong acknowledgement was accepted"
case "$out" in *BP900*) ;; *) bp_fail "SEC-F3 a wrong acknowledgement: expected BP900, got: $out";; esac
# with the right acknowledgement it proceeds, and says so loudly
out="$(bp_down_ack "$T" 2>&1)" || bp_fail "SEC-F3 down with the acknowledgement failed: $out"
case "$out" in *BP_SECURITY_ALERT*b15_down_with_tenant_data*) ;; *) bp_fail "SEC-F3 no b15_down_with_tenant_data warning with the acknowledgement: $out";; esac

# control: no tenants, no attempts: the default down works without an acknowledgement
bp_newdb empty bp_baseline; E="$BP_LAST_DB"
bp_up "$E" >"$BP_OUT/empty_up.out" 2>&1 || { cat "$BP_OUT/empty_up.out" >&2; bp_fail "SEC-F3 control: up on an empty database failed"; }
bp_assert "$E" "(SELECT count(*) FROM tenants) = 0" "SEC-F3 control: the control database is empty"
bp_down "$E" >"$BP_OUT/empty_down.out" 2>&1 || { cat "$BP_OUT/empty_down.out" >&2; bp_fail "SEC-F3 control: down on an empty database was refused"; }
bp_pass SEC-F3
