#!/usr/bin/env bash
# =============================================================================
# lib/common.sh: shell helpers for run.sh and for every sh/AC-NN_*.sh test.
# Sourced, never executed. Written for bash 3.2 (macOS) as well as bash 4+.
#
# Environment (exported by run.sh before it starts a test):
#   BP_CONTAINER   name of the Postgres container (docker exec target)
#   BP_DB          database made for THIS test (a copy of the template named in the test header)
#   BP_OUT         scratch directory for this test (session files and outputs)
#   BP_MIG         migrations directory INSIDE the container (default /work/db/migrations)
#   BP_TESTS       tests directory INSIDE the container (default /work/db/tests)
# =============================================================================

BP_MIG="${BP_MIG:-/work/db/migrations}"
BP_TESTS="${BP_TESTS:-/work/db/tests}"
BP_PIDS=()
BP_PID_NAMES=()
BP_EXTRA_DBS=()

bp_fail() {
  echo "FAIL ${BP_TEST_NAME:-test}: $*" >&2
  exit 1
}

bp_pass() { echo "NOTICE:  BP_TEST_PASS $1"; }

# bp_psql ROLE DB [psql args...]   (stdin is passed through)
bp_psql() {
  local role="$1" db="$2"
  shift 2
  docker exec -i "$BP_CONTAINER" psql -X -q -v ON_ERROR_STOP=1 -U "$role" -d "$db" "$@"
}

# bp_run NAME ROLE DB [psql args...] < sql   one session; stdout -> $BP_OUT/NAME.out, stderr (notices, warnings, errors) ->
# $BP_OUT/NAME.err. Returns psql's exit code. Verbose errors, so the SQLSTATE is in the text.
bp_run() {
  local name="$1" role="$2" db="$3"
  shift 3
  bp_psql "$role" "$db" -v VERBOSITY=verbose "$@" >"$BP_OUT/$name.out" 2>"$BP_OUT/$name.err"
}

# bp_run_ok NAME ROLE DB [psql args...] < sql   as bp_run, but fails the test (showing the session's output) unless psql exits 0.
# The SQL carries its own assertions (bp_test.assert_*), which abort the session with ON_ERROR_STOP.
bp_run_ok() {
  local name="$1"
  bp_run "$@" || { echo "--- session $name: stdout" >&2; cat "$BP_OUT/$name.out" >&2; echo "--- session $name: stderr" >&2; tail -30 "$BP_OUT/$name.err" >&2; bp_fail "session $name failed"; }
}

# bp_su DB [psql args...]   as the superuser
bp_su() {
  local db="$1"
  shift
  bp_psql postgres "$db" "$@"
}

# bp_scalar DB 'SQL'  -> prints the single value (superuser, unaligned, no header)
bp_scalar() { bp_su "$1" -At -c "$2"; }

# bp_assert DB 'boolean SQL expression' label   -> fails the test unless the expression is true
bp_assert() {
  local db="$1" expr="$2" label="$3" out
  out="$(bp_su "$db" -At -c "SELECT (${expr})" 2>&1)" || bp_fail "$label: query failed: $out"
  [ "$out" = "t" ] || bp_fail "$label: expected true, got <$out> for: $expr"
}

# bp_assert_eq ACTUAL EXPECTED label
bp_assert_eq() {
  [ "$1" = "$2" ] || bp_fail "$3: expected <$2> but got <$1>"
}

# bp_mkdb NAME TEMPLATE  -> creates database NAME (owner brandpilot_migrator) from TEMPLATE.
# CREATE DATABASE does not copy the template's ACL, so it is copied here; otherwise the
# "TEMPORARY revoked from PUBLIC" state the migration produced would be lost in the copy.
bp_mkdb() {
  local name="$1" tmpl="$2"
  bp_psql postgres postgres -c "CREATE DATABASE \"$name\" OWNER brandpilot_migrator TEMPLATE \"$tmpl\"" \
    || return 1
  bp_psql postgres postgres -c "UPDATE pg_database SET datacl = (SELECT datacl FROM pg_database WHERE datname = '$tmpl') WHERE datname = '$name'" \
    || return 1
  BP_EXTRA_DBS+=("$name")
}

# bp_newdb SUFFIX TEMPLATE  -> database "${BP_DB}_SUFFIX"; name left in BP_LAST_DB
bp_newdb() {
  BP_LAST_DB="${BP_DB}_$1"
  bp_mkdb "$BP_LAST_DB" "$2" || bp_fail "cannot create database $BP_LAST_DB from $2"
}

# Superuser statement that bypasses every trigger and FK (fixture surgery inside a test).
bp_su_replica() {
  local db="$1" sql="$2"
  bp_su "$db" -c "SET session_replication_role = replica; ${sql}" >/dev/null || bp_fail "surgery failed: $sql"
}

# ---------------------------------------------------------------------------
# Sessions that run in parallel (SPEC §4.6)
# ---------------------------------------------------------------------------

# bp_spawn NAME ROLE DB SQLFILE  -> starts a background psql; stdout+stderr in $BP_OUT/NAME.out
bp_spawn() {
  local name="$1" role="$2" db="$3" file="$4"
  docker exec -i "$BP_CONTAINER" psql -X -q -At -v ON_ERROR_STOP=1 -v VERBOSITY=verbose \
    -U "$role" -d "$db" < "$file" > "$BP_OUT/$name.out" 2>&1 &
  BP_PIDS+=("$!")
  BP_PID_NAMES+=("$name")
}

# bp_wait_all [SECONDS]  -> waits for every spawned session; a timeout fails the test.
bp_wait_all() {
  local limit="${1:-60}" ticks=0 alive pid i
  while :; do
    alive=0
    for pid in ${BP_PIDS[@]+"${BP_PIDS[@]}"}; do
      kill -0 "$pid" 2>/dev/null && alive=1
    done
    [ "$alive" = 0 ] && break
    if [ "$ticks" -ge $((limit * 5)) ]; then
      for pid in ${BP_PIDS[@]+"${BP_PIDS[@]}"}; do kill "$pid" 2>/dev/null; done
      bp_fail "sessions still running after ${limit}s (timeout)"
    fi
    sleep 0.2
    ticks=$((ticks + 1))
  done
  i=0
  for pid in ${BP_PIDS[@]+"${BP_PIDS[@]}"}; do
    wait "$pid" 2>/dev/null
    BP_LAST_RC="$?"
    nm="${BP_PID_NAMES[$i]//[^A-Za-z0-9_]/_}"
    eval "BP_RC_${nm}=$BP_LAST_RC"
    i=$((i + 1))
  done
  BP_PIDS=()
  BP_PID_NAMES=()
}

# Barrier: a coordinator takes advisory lock 4242 and holds it; every worker session starts with
# SELECT pg_advisory_lock_shared(4242) and blocks. Once N workers are blocked the coordinator is
# ended and all of them are released together. (SPEC §4.6 asks for a 2 s sleep; holding until the
# last worker is waiting is the same barrier without depending on how fast docker exec starts.)
bp_barrier_start() {
  local db="$1" n
  docker exec -i "$BP_CONTAINER" psql -X -q -U postgres -d "$db" \
    -c "SELECT pg_advisory_lock(4242); SELECT pg_sleep(60);" >/dev/null 2>&1 &
  BP_BARRIER_PID=$!
  local i=0
  while [ "$i" -lt 100 ]; do
    n="$(bp_scalar "$db" "SELECT count(*) FROM pg_locks WHERE locktype = 'advisory' AND objid = 4242 AND granted" 2>/dev/null)"
    [ "$n" = "1" ] && return 0
    sleep 0.1
    i=$((i + 1))
  done
  bp_fail "barrier: coordinator never took advisory lock 4242"
}

# bp_barrier_release DB N  -> waits (max 30 s) until N sessions wait on the lock, then releases them.
bp_barrier_release() {
  local db="$1" want="$2" n i=0
  while [ "$i" -lt 150 ]; do
    n="$(bp_scalar "$db" "SELECT count(*) FROM pg_locks WHERE locktype = 'advisory' AND objid = 4242 AND NOT granted" 2>/dev/null)"
    [ "$n" = "$want" ] && break
    sleep 0.2
    i=$((i + 1))
  done
  [ "$n" = "$want" ] || bp_fail "barrier: $n of $want sessions are waiting"
  bp_su "$db" -At -c "SELECT pg_terminate_backend(pid) FROM pg_locks WHERE locktype = 'advisory' AND objid = 4242 AND granted" >/dev/null
  wait "$BP_BARRIER_PID" 2>/dev/null
}

# ---------------------------------------------------------------------------
# Gates and signals: forced overlap without sleeps.
#   A gate is an advisory lock that the coordinator (a background session) holds until bp_gate_open. A session
#   that must stay open mid-transaction takes a "held" lock (pg_advisory_xact_lock(HELD), so the shell can see
#   it got that far) and then waits on the gate (pg_advisory_xact_lock_shared(GATE)), keeping its transaction
#   and its row locks open until the shell has finished what it wanted to do in the overlap.
#   Use keys other than 4242 (the barrier). One gate at a time.
# ---------------------------------------------------------------------------
# bp_wait_true DB 'boolean SQL' label [SECONDS]  -> polls (every 0.1 s) until the expression is true; fails after SECONDS (default 30)
bp_wait_true() {
  local db="$1" expr="$2" label="$3" limit="${4:-30}" i=0 out
  while [ "$i" -lt $((limit * 10)) ]; do
    out="$(bp_scalar "$db" "SELECT (${expr})" 2>/dev/null)"
    [ "$out" = "t" ] && return 0
    sleep 0.1
    i=$((i + 1))
  done
  bp_fail "timed out after ${limit}s waiting for: $label"
}

# bp_gate_start DB GATE_KEY  -> returns once the coordinator holds the gate
bp_gate_start() {
  local db="$1" key="$2"
  docker exec -i "$BP_CONTAINER" psql -X -q -U postgres -d "$db" \
    -c "SELECT pg_advisory_lock($key); SELECT pg_sleep(300);" >/dev/null 2>&1 &
  BP_GATE_PID=$!
  bp_wait_true "$db" "EXISTS (SELECT 1 FROM pg_locks WHERE locktype = 'advisory' AND objid = $key AND granted)" "the coordinator to take gate $key" 10
}

# bp_gate_open DB GATE_KEY  -> releases everyone waiting on the gate
bp_gate_open() {
  local db="$1" key="$2"
  bp_su "$db" -At -c "SELECT pg_terminate_backend(pid) FROM pg_locks WHERE locktype = 'advisory' AND objid = $key AND granted" >/dev/null
  wait "$BP_GATE_PID" 2>/dev/null
}

# bp_lock_state DB KEY -> 'granted' or 'waiting' or 'none' (how many sessions: see bp_scalar on pg_locks)
bp_advisory_waiting() { echo "EXISTS (SELECT 1 FROM pg_locks WHERE locktype = 'advisory' AND objid = $1 AND NOT granted)"; }
bp_advisory_granted() { echo "EXISTS (SELECT 1 FROM pg_locks WHERE locktype = 'advisory' AND objid = $1 AND granted)"; }

# bp_race_results DB TEST_ID -> "session|rows|sqlstate" lines, ordered by session
bp_race_results() {
  bp_su "$1" -At -c "SELECT session || '|' || rows_returned || '|' || sqlstate FROM bp_test.race_results WHERE test_id = '$2' ORDER BY session"
}

# ---------------------------------------------------------------------------
# Migration helpers
# ---------------------------------------------------------------------------
# Round 7 (SPEC §2.13.1): the forward-only audit migration. run.sh loads it into bp_baseline; tests that build a
# database from nothing use this.
bp_audit_up() { bp_psql postgres "$1" -v VERBOSITY=verbose -f "$BP_MIG/0001a_rollback_audit.up.sql"; }
# bp_mk_noaudit NAME  -> a database with the frozen baseline and the harness fixtures but WITHOUT 0001a (SPEC §2.13.1).
# Built as run.sh builds bp_baseline, minus the audit migration.
bp_mk_noaudit() {
  local name="$1"
  bp_psql postgres postgres -c "CREATE DATABASE \"$name\" OWNER brandpilot_migrator" || bp_fail "cannot create $name"
  BP_EXTRA_DBS+=("$name")
  bp_psql postgres "$name" -c 'CREATE EXTENSION IF NOT EXISTS vector' -c 'GRANT CREATE ON SCHEMA public TO brandpilot_lookup' || bp_fail "$name prerequisites"
  bp_psql brandpilot_migrator "$name" -f "$BP_MIG/0001_baseline.sql" >/dev/null 2>"$BP_OUT/noaudit.err" || { cat "$BP_OUT/noaudit.err" >&2; bp_fail "$name baseline"; }
  bp_psql postgres "$name" -c 'REVOKE CREATE ON SCHEMA public FROM brandpilot_lookup' -f "$BP_TESTS/lib/10_helpers.sql" || bp_fail "$name helpers"
}

# bp_audit_count DB -> number of rows in bp_audit.schema_rollback_events
bp_audit_count() { bp_scalar "$1" "SELECT count(*) FROM bp_audit.schema_rollback_events"; }

# bp_clear_blockers DB -> removes the rows that make down refuse before the tenant-data acknowledgement (as SEC-F3 does)
bp_clear_blockers() {
  bp_su_replica "$1" "UPDATE publish_jobs SET state = 'failed_terminal' WHERE state = 'quarantined';
                      UPDATE escalation_events SET reason_code = 'dead_letter' WHERE reason_code = 'tenant_mismatch';
                      UPDATE jobs SET scheduled_for = NULL, next_attempt_at = NULL WHERE scheduled_for > now() OR next_attempt_at > now();
                      UPDATE jobs SET lease_owner = NULL, lease_until = NULL WHERE state = 'running';"
}

# bp_down_ack_as ROLE DB  -> the down file, acknowledged for DB, run as ROLE; output on stdout+stderr
bp_down_ack_as() { bp_psql "$1" "$2" -v VERBOSITY=verbose -c "SET brandpilot.b15_down_ack = 'reopens-security-gaps:$2'" -f "$BP_MIG/0002_schema_b15.down.sql" 2>&1; }

# bp_hide_helpers DB -> takes the definer helpers away from the worker logins (SPEC §2.14.6 N4: self-check item 13), in a copy of the template
bp_hide_helpers() { bp_psql postgres "$1" -c "SELECT bp_test.helpers_to_workers(false)" >/dev/null 2>&1 || true; }
bp_up()       { bp_hide_helpers "$1"; bp_psql brandpilot_migrator "$1" -v VERBOSITY=verbose -f "$BP_MIG/0002_schema_b15.up.sql"; }
bp_validate() { bp_hide_helpers "$1"; bp_psql brandpilot_migrator "$1" -v VERBOSITY=verbose -f "$BP_MIG/0002_schema_b15.validate.sql"; }
bp_down()     { bp_psql brandpilot_migrator "$1" -v VERBOSITY=verbose -f "$BP_MIG/0002_schema_b15.down.sql"; }
# Down with the acknowledgement that SPEC section 5.5 (round 5) requires once tenant data exists.
bp_down_ack() { bp_psql brandpilot_migrator "$1" -v VERBOSITY=verbose -c "SET brandpilot.b15_down_ack = 'reopens-security-gaps:$1'" -f "$BP_MIG/0002_schema_b15.down.sql"; }

# bp_dump DB  -> normalised schema dump of schema public on stdout (SPEC §4.7).
# Comment lines and blank lines are dropped. pg_dump 16.10+ also writes \restrict / \unrestrict
# lines with a random key on every run; they are dropped too, or no two dumps could be equal.
bp_dump() {
  docker exec "$BP_CONTAINER" pg_dump -U postgres --schema-only --schema=public --no-comments "$1" \
    | grep -v -e '^--' -e '^[[:space:]]*$' -e '^\\restrict' -e '^\\unrestrict'
}

# bp_db_acl DB -> the database ACL, with NULL spelled out as the default ACL so that "never
# changed" and "revoked then granted back" compare equal (PostgreSQL does not reset an ACL to NULL).
bp_db_acl() {
  bp_scalar postgres "SELECT coalesce(datacl, acldefault('d', datdba))::text FROM pg_database WHERE datname = '$1'"
}

bp_roles() {
  bp_scalar postgres "SELECT string_agg(rolname || ':' || rolsuper || rolinherit || rolcreaterole || rolcreatedb || rolcanlogin || rolbypassrls, ',' ORDER BY rolname) FROM pg_roles WHERE rolname LIKE 'brandpilot\\_%'"
}

# bp_sha256  (stdin -> hex digest)
bp_sha256() {
  if command -v sha256sum >/dev/null 2>&1; then sha256sum | cut -d' ' -f1; else shasum -a 256 | cut -d' ' -f1; fi
}

# bp_nonce: a fresh lease-owner nonce that satisfies SPEC §2.4 (^[A-Za-z0-9_-]{22,128}$): 32 base64url characters.
bp_nonce() { openssl rand -base64 33 | tr '+/' '-_' | tr -d '=\n' | cut -c1-32; }
