#!/usr/bin/env bash
# covers: AC-89
# template: bp_template
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# AC-89 Self-check guards the audit owner (SPEC §2.14.1, F1): each change makes security_self_check() raise BP901 naming the owner;
# undoing it makes the check pass again. Roles are cluster-wide, so every change is undone, also when the test fails.
AO=brandpilot_audit_owner
T="$BP_DB"
bp_hide_helpers "$T"   # self-check item 13 (round 9): no definer helper for the worker logins
bp_psql postgres postgres -c "DO \$\$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'bp_test_x') THEN CREATE ROLE bp_test_x NOLOGIN; END IF; END \$\$" >/dev/null
cleanup() {
  bp_psql postgres postgres -c "REVOKE bp_test_x FROM brandpilot_migrator" -c "REVOKE $AO FROM bp_test_x" -c "REVOKE $AO FROM brandpilot_migrator" \
    -c "ALTER ROLE $AO NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB" >/dev/null 2>&1 || true
}
trap cleanup EXIT
check() {   # LABEL EXPECT(fail|pass) [named: the message must name the audit owner (spec: the four listed cases)]
  local out
  out="$(bp_psql postgres "$T" -v VERBOSITY=verbose -c "SELECT security_self_check()" 2>&1)"; local rc=$?
  if [ "$2" = fail ]; then
    [ $rc -ne 0 ] || bp_fail "AC-89 $1: the self-check passed"
    case "$out" in *BP901*) ;; *) bp_fail "AC-89 $1: expected BP901, got: $out";; esac
    if [ "${3:-}" = named ]; then case "$out" in *"$AO"*) ;; *) bp_fail "AC-89 $1: the message does not name $AO: $out";; esac; fi
  else
    [ $rc -eq 0 ] || bp_fail "AC-89 $1: the self-check failed: $out"
  fi
}
sql() { bp_psql postgres "$T" -c "$1" >/dev/null || bp_fail "AC-89 fixture: $1"; }

check "baseline" pass
# a direct membership, with each option
for opt in "WITH ADMIN OPTION" "WITH INHERIT FALSE, SET FALSE" "WITH SET TRUE"; do
  sql "GRANT $AO TO brandpilot_migrator $opt"
  check "GRANT to the migrator $opt" fail named
  sql "REVOKE $AO FROM brandpilot_migrator"
  check "membership revoked ($opt)" pass
done
# a transitive membership
sql "GRANT $AO TO bp_test_x"
check "GRANT to bp_test_x alone (a member exists)" fail
sql "GRANT bp_test_x TO brandpilot_migrator"
check "bp_test_x granted to the migrator" fail named
sql "REVOKE bp_test_x FROM brandpilot_migrator"
sql "REVOKE $AO FROM bp_test_x"
check "transitive membership removed" pass
# the role's own attributes
for attr in "LOGIN:NOLOGIN" "SUPERUSER:NOSUPERUSER" "BYPASSRLS:NOBYPASSRLS" "CREATEROLE:NOCREATEROLE" "CREATEDB:NOCREATEDB"; do
  sql "ALTER ROLE $AO ${attr%%:*}"
  if [ "${attr%%:*}" = LOGIN ]; then check "ALTER ROLE LOGIN" fail named; else check "ALTER ROLE ${attr%%:*}" fail; fi
  sql "ALTER ROLE $AO ${attr##*:}"
  check "${attr##*:} again" pass
done
# the third trigger
sql "ALTER TABLE bp_audit.schema_rollback_events DISABLE TRIGGER schema_rollback_events_only_with_down"
check "the deferred trigger disabled" fail named
sql "ALTER TABLE bp_audit.schema_rollback_events ENABLE TRIGGER schema_rollback_events_only_with_down"
check "the deferred trigger enabled again" pass
sql "DROP TRIGGER schema_rollback_events_only_with_down ON bp_audit.schema_rollback_events"
check "the deferred trigger dropped" fail
bp_pass AC-89
