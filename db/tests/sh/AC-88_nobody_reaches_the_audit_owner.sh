#!/usr/bin/env bash
# covers: AC-88
# template: bp_template
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# AC-88 Nobody reaches the audit owner (SPEC §2.14.1, F1). 0001a is run by a superuser and leaves brandpilot_audit_owner with no member.
AO=brandpilot_audit_owner
# the roles are cluster-wide: whatever this test grants it takes back, even when it fails
cleanup() { bp_psql postgres postgres -c "REVOKE $AO FROM brandpilot_migrator" -c "REVOKE $AO FROM bp_test_outsider" >/dev/null 2>&1 || true; }
trap cleanup EXIT

no_member() {   # DB LABEL
  bp_assert "$1" "NOT EXISTS (SELECT 1 FROM pg_auth_members WHERE roleid = '$AO'::regrole)" "AC-88 $2: pg_auth_members has no row for $AO"
  bp_assert "$1" "NOT EXISTS (SELECT 1 FROM pg_roles r WHERE NOT r.rolsuper AND r.rolname <> '$AO' AND (pg_has_role(r.oid, '$AO'::regrole, 'MEMBER') OR pg_has_role(r.oid, '$AO'::regrole, 'USAGE') OR pg_has_role(r.oid, '$AO'::regrole, 'SET')))" "AC-88 $2: no non-superuser role is a member (any option), directly or transitively"
  bp_assert "$1" "NOT has_schema_privilege('brandpilot_migrator', 'bp_audit', 'CREATE') AND NOT pg_has_role('brandpilot_migrator', '$AO', 'SET')" "AC-88 $2: the migrator cannot SET ROLE to the audit owner and cannot create in bp_audit"
}
# attempt DB SQL LABEL  -> as the migrator, the statement fails with 42501
attempt() {
  local out
  out="$(bp_psql brandpilot_migrator "$1" -v VERBOSITY=verbose -c "$2" 2>&1)" && bp_fail "AC-88 $3: the migrator's statement succeeded: $2"
  case "$out" in *42501*) ;; *) bp_fail "AC-88 $3: expected 42501, got: $out";; esac
}
routes() {   # DB LABEL
  local d="$1" l="$2"
  attempt "$d" "SET ROLE $AO" "$l SET ROLE"
  attempt "$d" "SET SESSION AUTHORIZATION $AO" "$l SET SESSION AUTHORIZATION"
  attempt "$d" "GRANT $AO TO brandpilot_migrator" "$l GRANT membership to itself"
  attempt "$d" "GRANT $AO TO brandpilot_migrator WITH SET TRUE, INHERIT TRUE" "$l GRANT membership with SET"
  attempt "$d" "ALTER ROLE $AO LOGIN" "$l ALTER ROLE LOGIN"
  attempt "$d" "ALTER ROLE $AO SUPERUSER" "$l ALTER ROLE SUPERUSER"
  attempt "$d" "DROP ROLE $AO" "$l DROP ROLE"
  attempt "$d" "ALTER TABLE bp_audit.schema_rollback_events DISABLE TRIGGER USER" "$l DISABLE TRIGGER USER"
  attempt "$d" "ALTER TABLE bp_audit.schema_rollback_events DISABLE TRIGGER ALL" "$l DISABLE TRIGGER ALL"
  attempt "$d" "ALTER TABLE bp_audit.schema_rollback_events DISABLE TRIGGER schema_rollback_events_immutable" "$l DISABLE TRIGGER immutable"
  attempt "$d" "ALTER TABLE bp_audit.schema_rollback_events OWNER TO brandpilot_migrator" "$l ALTER OWNER"
  attempt "$d" "ALTER TABLE bp_audit.schema_rollback_events NO FORCE ROW LEVEL SECURITY" "$l ALTER TABLE"
  attempt "$d" "DROP TRIGGER schema_rollback_events_immutable ON bp_audit.schema_rollback_events" "$l DROP TRIGGER"
  attempt "$d" "DROP TABLE bp_audit.schema_rollback_events" "$l DROP TABLE"
  attempt "$d" "DROP SCHEMA bp_audit CASCADE" "$l DROP SCHEMA"
  attempt "$d" "DROP FUNCTION bp_audit.record_schema_rollback(text, jsonb)" "$l DROP writer"
  attempt "$d" "TRUNCATE bp_audit.schema_rollback_events" "$l TRUNCATE"
  attempt "$d" "DELETE FROM bp_audit.schema_rollback_events" "$l DELETE"
  attempt "$d" "UPDATE bp_audit.schema_rollback_events SET acknowledged = NOT acknowledged" "$l UPDATE"
  attempt "$d" "CREATE OR REPLACE FUNCTION bp_audit.forbid_rollback_audit_change() RETURNS trigger LANGUAGE plpgsql AS \$f\$ BEGIN RETURN NULL; END \$f\$" "$l replace the trigger function"
  attempt "$d" "CREATE OR REPLACE FUNCTION bp_audit.record_schema_rollback(text, jsonb) RETURNS bigint LANGUAGE sql AS \$f\$ SELECT 1::bigint \$f\$" "$l replace the writer"
  attempt "$d" "ALTER SCHEMA bp_audit OWNER TO brandpilot_migrator" "$l ALTER SCHEMA OWNER"
}

# 1. the template, as built by the harness
T="$BP_DB"
bp_hide_helpers "$T"   # self-check item 13 (round 9): no definer helper for the worker logins
no_member "$T" "the template"
routes "$T" "template"
bp_assert "$T" "(SELECT count(*) FROM pg_trigger WHERE tgrelid = 'bp_audit.schema_rollback_events'::regclass AND NOT tgisinternal AND tgenabled = 'O') = 3" "AC-88 three enabled triggers on the audit table"
bp_psql brandpilot_migrator "$T" -c "SELECT security_self_check()" >/dev/null 2>"$BP_OUT/sc1.err" || { cat "$BP_OUT/sc1.err" >&2; bp_fail "AC-88 self-check after the attempts"; }

# 2. after an acknowledged down has written a record: the record survives every attempt
bp_newdb rec bp_template; R="$BP_LAST_DB"; bp_clear_blockers "$R"
bp_down_ack "$R" >"$BP_OUT/down.out" 2>&1 || { cat "$BP_OUT/down.out" >&2; bp_fail "AC-88 the acknowledged down"; }
bp_assert_eq "$(bp_audit_count "$R")" "1" "AC-88 one record after the down"
before="$(bp_scalar "$R" "SELECT to_jsonb(t)::text FROM bp_audit.schema_rollback_events t")"
no_member "$R" "after a down"
routes "$R" "after a down"
bp_assert_eq "$(bp_scalar "$R" "SELECT to_jsonb(t)::text FROM bp_audit.schema_rollback_events t")" "$before" "AC-88 the record is byte-identical after every attempt"
bp_assert_eq "$(bp_audit_count "$R")" "1" "AC-88 and there is still exactly one"
# up again: the self-check (item 12) holds with the record present
bp_up "$R" >"$BP_OUT/reup.out" 2>&1 || { cat "$BP_OUT/reup.out" >&2; bp_fail "AC-88 up after the attempts (item 12 must hold)"; }
bp_psql brandpilot_migrator "$R" -c "SELECT security_self_check()" >/dev/null 2>"$BP_OUT/sc2.err" || { cat "$BP_OUT/sc2.err" >&2; bp_fail "AC-88 self-check after re-up"; }
bp_assert_eq "$(bp_scalar "$R" "SELECT to_jsonb(t)::text FROM bp_audit.schema_rollback_events t")" "$before" "AC-88 the record survives the re-up"

# 3. 0001a run as the migrator is refused with BP900 and installs nothing
bp_mk_noaudit "${BP_DB}_na"; NA="${BP_DB}_na"
out="$(bp_psql brandpilot_migrator "$NA" -v VERBOSITY=verbose -f "$BP_MIG/0001a_rollback_audit.up.sql" 2>&1)" && bp_fail "AC-88 0001a succeeded as the migrator"
case "$out" in *BP900*superuser*) ;; *) bp_fail "AC-88 0001a as the migrator: expected BP900 ... superuser, got: $out";; esac
bp_assert "$NA" "NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'bp_audit')" "AC-88 the refused run created nothing"
# as another non-superuser too
out="$(bp_psql bp_test_app "$NA" -v VERBOSITY=verbose -f "$BP_MIG/0001a_rollback_audit.up.sql" 2>&1)" && bp_fail "AC-88 0001a succeeded as an application role"
bp_assert "$NA" "NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'bp_audit')" "AC-88 nor by an application role"

# 4. a pre-existing membership (an older run): 0001a as postgres removes it, whoever the member
bp_psql postgres postgres -c "GRANT $AO TO brandpilot_migrator WITH SET TRUE" -c "GRANT $AO TO bp_test_outsider WITH SET TRUE" >/dev/null || bp_fail "AC-88 fixture: pre-existing memberships"
bp_assert "$NA" "(SELECT count(*) FROM pg_auth_members WHERE roleid = '$AO'::regrole) = 2" "AC-88 fixture: two memberships exist before the run"
bp_psql postgres "$NA" -v VERBOSITY=verbose -f "$BP_MIG/0001a_rollback_audit.up.sql" >"$BP_OUT/a_up.out" 2>&1 || { cat "$BP_OUT/a_up.out" >&2; bp_fail "AC-88 0001a as postgres"; }
no_member "$NA" "after 0001a as postgres over pre-existing memberships"
bp_assert "$NA" "(SELECT pg_get_userbyid(nspowner) FROM pg_namespace WHERE nspname = 'bp_audit') = '$AO' AND (SELECT pg_get_userbyid(relowner) FROM pg_class WHERE oid = 'bp_audit.schema_rollback_events'::regclass) = '$AO'" "AC-88 the objects are owned by the audit owner"
routes "$NA" "fresh 0001a"
bp_pass AC-88
