#!/usr/bin/env bash
# covers: AC-96
# template: bp_template
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# AC-96 Self-check item 13 is an exact allowlist over every role a worker login can reach (SPEC §2.14.6 N4), whatever the function owner.
T="$BP_DB"
bp_hide_helpers "$T"   # self-check item 13 (round 9): no definer helper for the worker logins
cleanup() {
  bp_psql postgres postgres -c "DROP SCHEMA IF EXISTS qa_n4 CASCADE" -c "GRANT brandpilot_worker TO bp_test_dual" >/dev/null 2>&1 || true
  bp_psql postgres postgres -c "DROP OWNED BY bp_test_n4" -c "DROP ROLE IF EXISTS bp_test_n4" >/dev/null 2>&1 || true
}
trap cleanup EXIT
check() {   # LABEL EXPECT(fail|pass) [NAME the message must contain]
  local out
  out="$(bp_psql postgres "$T" -v VERBOSITY=verbose -c "SELECT security_self_check()" 2>&1)"; local rc=$?
  if [ "$2" = fail ]; then
    [ $rc -ne 0 ] || bp_fail "AC-96 $1: the self-check passed"
    case "$out" in *BP901*) ;; *) bp_fail "AC-96 $1: expected BP901, got: $out";; esac
    case "$out" in *"${3:-qa_n4}"*) ;; *) bp_fail "AC-96 $1: the message does not name ${3:-qa_n4}: $out";; esac
  else
    [ $rc -eq 0 ] || bp_fail "AC-96 $1: the self-check failed: $out"
  fi
}
sql() { bp_psql postgres "$T" -c "$1" >/dev/null || bp_fail "AC-96 fixture: $1"; }

check "baseline (every function a worker can reach is on the allowlist)" pass
# (1) an owner without BYPASSRLS, granted to the worker role
sql "CREATE SCHEMA qa_n4"
sql "CREATE FUNCTION qa_n4.f() RETURNS int LANGUAGE sql SECURITY DEFINER AS 'SELECT 1'"
sql "ALTER FUNCTION qa_n4.f() OWNER TO brandpilot_migrator"
sql "REVOKE ALL ON FUNCTION qa_n4.f() FROM PUBLIC"
check "owned by the migrator, nobody can execute it" pass
sql "GRANT EXECUTE ON FUNCTION qa_n4.f() TO brandpilot_worker"
check "granted to brandpilot_worker (owner without BYPASSRLS)" fail
sql "REVOKE EXECUTE ON FUNCTION qa_n4.f() FROM brandpilot_worker"
check "revoked again" pass
# (2) granted only to the app, with a login that is in both roles. bp_test_dual is such a login: take it out of the worker role for the control.
sql "REVOKE brandpilot_worker FROM bp_test_dual"
sql "GRANT EXECUTE ON FUNCTION qa_n4.f() TO brandpilot_app"
check "granted only to brandpilot_app, no login in both roles (control)" pass
sql "CREATE ROLE bp_test_n4 LOGIN NOSUPERUSER NOBYPASSRLS IN ROLE brandpilot_app, brandpilot_worker"
check "granted only to brandpilot_app, with a login in both roles" fail
sql "REVOKE brandpilot_worker FROM bp_test_n4"
check "the login leaves the worker role" pass
sql "GRANT brandpilot_worker TO bp_test_n4"
check "and joins it again" fail
sql "REVOKE EXECUTE ON FUNCTION qa_n4.f() FROM brandpilot_app"
check "revoked from the app" pass
# (3) PUBLIC can execute it (the default of CREATE FUNCTION)
sql "GRANT EXECUTE ON FUNCTION qa_n4.f() TO PUBLIC"
check "executable by PUBLIC" fail
sql "REVOKE EXECUTE ON FUNCTION qa_n4.f() FROM PUBLIC"
check "revoked from PUBLIC" pass
# (4) an allowlisted function whose body no longer refers to the execution context
def="$(bp_scalar "$T" "SELECT pg_get_functiondef('resolve_session(bytea)'::regprocedure)")"
[ -n "$def" ] || bp_fail "AC-96 harness: no definition of resolve_session"
stripped="$(printf '%s' "$def" | sed -e 's/worker_execution_contexts/pg_catalog.pg_class/g' -e 's/bp_worker_context/bp_x_context/g' -e 's/bp_claim_begin/bp_x_begin/g' -e 's/bp_assert_worker_context/bp_x_assert/g')"
[ "$stripped" != "$def" ] || bp_fail "AC-96 harness: resolve_session does not mention the execution context at all (the N3 refusal is missing)"
bp_psql postgres "$T" -c "$stripped" >/dev/null || bp_fail "AC-96 fixture: recreate resolve_session without the context reference"
check "resolve_session without a reference to the execution context" fail resolve_session
bp_pass AC-96
