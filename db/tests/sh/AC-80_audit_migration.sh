#!/usr/bin/env bash
# covers: AC-80
# template: bp_template
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# AC-80 The audit migration (SPEC §2.13.1, §2.13.2, §3.8, with the phase 2 correction: 0002 up does not need 0001a, 0002 down does).
T="$BP_DB"
AO=brandpilot_audit_owner
# owners and triggers
bp_assert "$T" "(SELECT pg_get_userbyid(nspowner) FROM pg_namespace WHERE nspname = 'bp_audit') = '$AO'" "AC-80 schema bp_audit is owned by the audit owner"
bp_assert "$T" "(SELECT pg_get_userbyid(relowner) FROM pg_class WHERE oid = 'bp_audit.schema_rollback_events'::regclass) = '$AO'" "AC-80 the table is owned by the audit owner"
bp_assert "$T" "(SELECT pg_get_userbyid(proowner) FROM pg_proc WHERE oid = 'bp_audit.record_schema_rollback(text, jsonb)'::regprocedure) = '$AO'" "AC-80 the writer is owned by the audit owner"
bp_assert "$T" "(SELECT pg_get_userbyid(proowner) FROM pg_proc WHERE oid = 'bp_audit.forbid_rollback_audit_change()'::regprocedure) = '$AO'" "AC-80 the trigger function is owned by the audit owner"
bp_assert "$T" "(SELECT prosecdef FROM pg_proc WHERE oid = 'bp_audit.record_schema_rollback(text, jsonb)'::regprocedure)" "AC-80 the writer is SECURITY DEFINER"
bp_assert "$T" "(SELECT NOT prosecdef FROM pg_proc WHERE oid = 'bp_audit.forbid_rollback_audit_change()'::regprocedure)" "AC-80 the trigger function is an invoker"
bp_assert "$T" "(SELECT count(*) FROM pg_trigger WHERE tgrelid = 'bp_audit.schema_rollback_events'::regclass AND NOT tgisinternal AND tgenabled = 'O' AND tgname IN ('schema_rollback_events_immutable', 'schema_rollback_events_no_truncate', 'schema_rollback_events_only_with_down')) = 3" "AC-80 the three triggers exist and are enabled (round 8: the deferred only-with-down trigger too)"
bp_assert "$T" "(SELECT count(*) FROM pg_trigger WHERE tgrelid = 'bp_audit.schema_rollback_events'::regclass AND NOT tgisinternal) = 3" "AC-80 and there are no other triggers"
# the role
bp_assert "$T" "(SELECT NOT rolcanlogin AND NOT rolsuper AND NOT rolbypassrls AND NOT rolcreatedb AND NOT rolcreaterole AND NOT rolinherit FROM pg_roles WHERE rolname = '$AO')" "AC-80 the audit owner is NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOINHERIT"
bp_assert "$T" "NOT EXISTS (SELECT 1 FROM pg_auth_members m JOIN pg_roles r ON r.oid = m.roleid WHERE r.rolname = '$AO')" "AC-80 nobody at all has a membership edge on the audit owner (round 8, F1: 0001a runs as a superuser)"
bp_assert "$T" "NOT EXISTS (SELECT 1 FROM pg_auth_members m JOIN pg_roles r ON r.oid = m.member WHERE r.rolname = '$AO')" "AC-80 the audit owner is a member of nothing"
# the table's columns are exactly the spec's: nothing secret, nothing extra
bp_assert_eq "$(bp_scalar "$T" "SELECT string_agg(column_name, ',' ORDER BY column_name) FROM information_schema.columns WHERE table_schema = 'bp_audit' AND table_name = 'schema_rollback_events'")" \
  "ack_source,ack_value,acknowledged,application_name,b15_objects,backend_pid,client_addr,current_user_name,database_name,id,migration,mode,publish_attempt_count,quarantined_jobs,recorded_at,session_user_name,tenant_count,tenant_mismatch_escalations,txn_started_at,xact_id" "AC-80 the column set"
# privileges: nobody but the migrator holds anything
for r in public brandpilot_app brandpilot_worker brandpilot_operator brandpilot_guard brandpilot_lookup bp_test_app bp_test_worker bp_test_operator bp_test_dual bp_test_outsider; do
  bp_assert "$T" "NOT has_schema_privilege('$r', 'bp_audit', 'USAGE') AND NOT has_schema_privilege('$r', 'bp_audit', 'CREATE')" "AC-80 $r has no privilege on schema bp_audit"
  for p in SELECT INSERT UPDATE DELETE TRUNCATE REFERENCES TRIGGER; do
    bp_assert "$T" "NOT has_table_privilege('$r', 'bp_audit.schema_rollback_events', '$p')" "AC-80 $r has no $p on the table"
  done
  bp_assert "$T" "NOT has_function_privilege('$r', 'bp_audit.record_schema_rollback(text, jsonb)', 'EXECUTE')" "AC-80 $r cannot execute the writer"
  bp_assert "$T" "NOT has_function_privilege('$r', 'bp_audit.forbid_rollback_audit_change()', 'EXECUTE')" "AC-80 $r cannot execute the trigger function"
done
m=brandpilot_migrator
bp_assert "$T" "has_schema_privilege('$m', 'bp_audit', 'USAGE') AND has_table_privilege('$m', 'bp_audit.schema_rollback_events', 'SELECT') AND has_function_privilege('$m', 'bp_audit.record_schema_rollback(text, jsonb)', 'EXECUTE')" "AC-80 the migrator has USAGE, SELECT and EXECUTE"
bp_assert "$T" "NOT has_schema_privilege('$m', 'bp_audit', 'CREATE')" "AC-80 the migrator cannot create in bp_audit"
for p in INSERT UPDATE DELETE TRUNCATE REFERENCES TRIGGER; do
  bp_assert "$T" "NOT has_table_privilege('$m', 'bp_audit.schema_rollback_events', '$p')" "AC-80 the migrator has no $p on the table"
done
# a second run of 0001a
out="$(bp_audit_up "$T" 2>&1)" && bp_fail "AC-80 a second run of 0001a succeeded"
case "$out" in *BP900*already*applied*) ;; *) bp_fail "AC-80 second run: expected BP900 ... 0001a already applied, got: $out";; esac
# without 0001a: up succeeds (phase 2), down is refused with rollback_audit_missing and changes nothing
bp_mk_noaudit "${BP_DB}_na"; NA="${BP_DB}_na"
bp_assert "$NA" "NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'bp_audit')" "AC-80 harness: the database really has no bp_audit"
bp_up "$NA" >"$BP_OUT/na_up.out" 2>&1 || { cat "$BP_OUT/na_up.out" >&2; bp_fail "AC-80 0002 up must succeed without 0001a (phase 2)"; }
bp_validate "$NA" >/dev/null 2>&1 || bp_fail "AC-80 validate without 0001a"
bp_dump "$NA" > "$BP_OUT/na.before"
out="$(bp_down "$NA" 2>&1)" && bp_fail "AC-80 0002 down succeeded without 0001a"
case "$out" in *BP900*rollback_audit_missing*) ;; *) bp_fail "AC-80 down without 0001a: expected BP900 rollback_audit_missing, got: $out";; esac
bp_dump "$NA" > "$BP_OUT/na.after"; cmp -s "$BP_OUT/na.before" "$BP_OUT/na.after" || bp_fail "AC-80 a refused down changed the schema"
# the writer present but not owned by the audit owner: down refuses the same way (step 0)
bp_newdb own bp_template; OW="$BP_LAST_DB"
bp_su "$OW" -c "ALTER FUNCTION bp_audit.record_schema_rollback(text, jsonb) OWNER TO postgres" >/dev/null || bp_fail "AC-80 fixture: alter owner"
out="$(bp_down "$OW" 2>&1)" && bp_fail "AC-80 down succeeded with a writer of the wrong owner"
case "$out" in *BP900*rollback_audit_missing*) ;; *) bp_fail "AC-80 wrong owner: expected BP900 rollback_audit_missing, got: $out";; esac
# the schema dropped from an upped database
bp_newdb drop bp_template; DR="$BP_LAST_DB"
bp_su "$DR" -c "DROP SCHEMA bp_audit CASCADE" >/dev/null || bp_fail "AC-80 fixture: drop schema"
out="$(bp_down "$DR" 2>&1)" && bp_fail "AC-80 down succeeded with bp_audit dropped"
case "$out" in *BP900*rollback_audit_missing*) ;; *) bp_fail "AC-80 bp_audit dropped: expected BP900 rollback_audit_missing, got: $out";; esac
bp_pass AC-80
