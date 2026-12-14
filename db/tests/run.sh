#!/usr/bin/env bash
# =============================================================================
# db/tests/run.sh: the only entry point of the BP-SCHEMA-B15 test suite (SPEC §4.2).
#
# Usage:   db/tests/run.sh [all|sql|sh|drift] [AC-pattern]
#            all    every test in sql/ and sh/            (default)
#            sql    single-session tests in sql/
#            sh     concurrency, stderr, notification and migration tests in sh/
#            drift  only AC-58 (schema.sql against the migrations)
#          AC-pattern picks tests by file name: "AC-05" or "AC-5" = that AC exactly;
#          anything else is a shell glob against the start of the file name (e.g. "AC-3*", "SEC-F1"); several globs may be joined with | (e.g. "AC-6|D5-|D7-").
#          SEC-* files are the regression tests for the bp-security findings of PR #3 (F-1 to F-4, SEC-CAP).
#          D5-* and D7-* files are the extra adversarial tests for the owner conditions on D-5 and D-7 (AC-65 to AC-86 are the ACs).
# Exit:    0 every selected test passed
#          1 at least one test failed
#          2 the harness itself failed (no docker, bad arguments, setup error, baseline altered)
#
# Environment (all optional):
#   BP_PG_IMAGE        image to run (default pgvector/pgvector:pg16). Pin it by digest once pulled,
#                      e.g. BP_PG_IMAGE=pgvector/pgvector@sha256:<digest>.
#   BP_MIGRATIONS_DIR  host directory holding 0001_baseline.sql, 0001a_rollback_audit.up.sql and the 0002_* files
#                      (default <repo>/db/migrations). A seam for testing the harness itself.
#   BP_KEEP=1          leave the container running on exit (for debugging; stop it by name).
#   BP_TEST_TIMEOUT    seconds allowed for one test (default 240).
#
# Every path is quoted: the repository path contains spaces.
# =============================================================================
set -o pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"
DBDIR="$REPO/db"
MIGDIR="${BP_MIGRATIONS_DIR:-$DBDIR/migrations}"
CONTRACTS="$REPO/docs/03-build-pack/contracts"
IMAGE="${BP_PG_IMAGE:-pgvector/pgvector:pg16}"
BASELINE_COMMIT="e1030a6"
TEST_TIMEOUT="${BP_TEST_TIMEOUT:-240}"
CN="bp-b15-$$"
SCRATCH=""
STARTED=0

usage() {
  cat <<'USAGE'
usage: db/tests/run.sh [all|sql|sh|drift] [AC-pattern]
  all    every test in sql/ and sh/ (default)
  sql    single-session tests in sql/
  sh     concurrency, stderr, notification and migration tests in sh/
  drift  only AC-58 (schema.sql against the migrations)
  AC-pattern: "AC-05" or "AC-5" selects that AC exactly; anything else is a shell glob
              against the start of the file name (for example "AC-3*" or "SEC-F1").
exit codes: 0 all passed, 1 a test failed, 2 the harness failed
environment: BP_PG_IMAGE, BP_MIGRATIONS_DIR, BP_KEEP=1, BP_TEST_TIMEOUT (see the header of this file)
USAGE
}

die() { echo "run.sh: $*" >&2; exit 2; }

cleanup() {
  if [ "$STARTED" = 1 ] && [ "${BP_KEEP:-0}" != 1 ]; then
    docker stop -t 2 "$CN" >/dev/null 2>&1 || true
  fi
  [ -n "$SCRATCH" ] && rm -rf "$SCRATCH"
}
trap cleanup EXIT
trap 'exit 2' INT TERM HUP

# ---------------------------------------------------------------- arguments
MODE="all"
PATTERN=""
case "${1:-}" in
  -h|--help) usage; exit 0 ;;
  all|sql|sh|drift) MODE="$1"; shift ;;
  "") ;;
  *) echo "run.sh: unknown mode '$1'" >&2; usage >&2; exit 2 ;;
esac
if [ $# -ge 1 ]; then PATTERN="$1"; shift; fi
[ $# -eq 0 ] || { usage >&2; exit 2; }
if [[ "$PATTERN" =~ ^AC-([0-9]{1,2})$ ]]; then
  PATTERN="$(printf 'AC-%02d_' "$((10#${BASH_REMATCH[1]}))")"
fi
[ "$MODE" = drift ] && [ -z "$PATTERN" ] && PATTERN="AC-58_"

# ---------------------------------------------------------------- preflight
command -v docker >/dev/null 2>&1 || die "docker is not installed or not on PATH"
docker info >/dev/null 2>&1 || die "the docker daemon is not reachable"
docker image inspect "$IMAGE" >/dev/null 2>&1 || die "image $IMAGE is not present locally (docker pull $IMAGE)"
[ -f "$MIGDIR/0001_baseline.sql" ] || die "missing $MIGDIR/0001_baseline.sql"
for f in 0001a_rollback_audit.up.sql 0002_schema_b15.up.sql 0002_schema_b15.validate.sql 0002_schema_b15.down.sql; do
  [ -f "$MIGDIR/$f" ] || die "missing $MIGDIR/$f (the migration is not written yet?)"
done
for f in lib/00_cluster_roles.sql lib/10_helpers.sql lib/15_pre_up_fixtures.sql lib/20_fixtures.sql lib/common.sh; do
  [ -f "$HERE/$f" ] || die "missing $HERE/$f"
done

# shellcheck source=lib/common.sh
. "$HERE/lib/common.sh"

# Baseline integrity: 0001_baseline.sql must be a byte copy of schema.sql at e1030a6.
if command -v git >/dev/null 2>&1 && git -C "$REPO" rev-parse --git-dir >/dev/null 2>&1 \
   && git -C "$REPO" cat-file -e "$BASELINE_COMMIT:docs/03-build-pack/contracts/schema.sql" 2>/dev/null; then
  want="$(git -C "$REPO" show "$BASELINE_COMMIT:docs/03-build-pack/contracts/schema.sql" | bp_sha256)"
  have="$(bp_sha256 < "$MIGDIR/0001_baseline.sql")"
  [ "$want" = "$have" ] || die "0001_baseline.sql (sha256 $have) differs from schema.sql at $BASELINE_COMMIT (sha256 $want)"
  echo "# baseline ok: sha256 $have = schema.sql at $BASELINE_COMMIT"
else
  echo "# warning: git or commit $BASELINE_COMMIT not available; baseline integrity check skipped" >&2
fi

SCRATCH="$(mktemp -d "${TMPDIR:-/tmp}/bp-b15-run.XXXXXX")" || die "cannot create a scratch directory"

# ---------------------------------------------------------------- container
MOUNTS=(-v "$DBDIR:/work/db:ro" -v "$CONTRACTS:/work/contracts:ro")
BP_MIG="/work/db/migrations"
if [ -n "${BP_MIGRATIONS_DIR:-}" ]; then   # a nested mount under a read-only mount is refused, so mount beside it
  MOUNTS+=(-v "$MIGDIR:/work/mig:ro")
  BP_MIG="/work/mig"
fi
BP_TESTS="/work/db/tests"

echo "# starting container $CN from $IMAGE"
docker run -d --rm --name "$CN" \
  -e POSTGRES_HOST_AUTH_METHOD=trust -e POSTGRES_PASSWORD=unused \
  "${MOUNTS[@]}" "$IMAGE" \
  -c fsync=off -c synchronous_commit=off -c full_page_writes=off -c max_connections=200 \
  >/dev/null || die "docker run failed"
STARTED=1
export BP_CONTAINER="$CN" BP_MIG BP_TESTS

ready=0
for _ in $(seq 1 60); do      # 60 x 0.5 s = 30 s
  if docker logs "$CN" 2>&1 | grep -q 'PostgreSQL init process complete' \
     && docker exec "$CN" pg_isready -q -U postgres >/dev/null 2>&1; then
    ready=1; break
  fi
  sleep 0.5
done
[ "$ready" = 1 ] || { docker logs "$CN" 2>&1 | tail -20 >&2; die "postgres was not ready within 30 s"; }

digest="$(docker image inspect "$IMAGE" --format '{{if .RepoDigests}}{{index .RepoDigests 0}}{{else}}{{.Id}}{{end}}' 2>/dev/null)"
echo "# image:   $IMAGE"
echo "# digest:  $digest"
echo "# server:  $(bp_scalar postgres 'SELECT version()')"

# ---------------------------------------------------------------- templates (SPEC §4.3)
setup_failed() { echo "run.sh: setup step failed: $1" >&2; sed 's/^/  | /' "$SCRATCH/setup.out" >&2; exit 2; }
# Setup output is kept out of the report and shown only if a step fails.
step() {   # step "label" cmd...
  local label="$1"
  shift
  "$@" >"$SCRATCH/setup.out" 2>&1 || setup_failed "$label"
}
psql_su() { bp_psql postgres "$@"; }

echo "# building templates"
step "00_cluster_roles" psql_su postgres -f "$BP_TESTS/lib/00_cluster_roles.sql"
step "create bp_baseline" psql_su postgres -c 'CREATE DATABASE bp_baseline OWNER brandpilot_migrator'
step "bp_baseline prerequisites" psql_su bp_baseline -c 'CREATE EXTENSION IF NOT EXISTS vector' \
                    -c 'GRANT CREATE ON SCHEMA public TO brandpilot_lookup'
step "0001_baseline.sql" bp_psql brandpilot_migrator bp_baseline -f "$BP_MIG/0001_baseline.sql"
# Round 7 (SPEC §2.13.1, §4.3 step 2): the forward-only audit migration is part of the baseline, so that every
# template and every dump(baseline) includes it. Round 8 (§2.14.1, §4.3 step 2): it is run as a superuser, never as the migrator.
step "0001a_rollback_audit.up.sql" psql_su bp_baseline -v VERBOSITY=verbose -f "$BP_MIG/0001a_rollback_audit.up.sql"
step "10_helpers" psql_su bp_baseline -c 'REVOKE CREATE ON SCHEMA public FROM brandpilot_lookup' \
                    -f "$BP_TESTS/lib/10_helpers.sql"
step "create bp_preup" bp_mkdb bp_preup bp_baseline
step "15_pre_up_fixtures" psql_su bp_preup -f "$BP_TESTS/lib/15_pre_up_fixtures.sql"
step "create bp_template" bp_mkdb bp_template bp_baseline
step "0002 up" bp_up bp_template
step "0002 validate" bp_validate bp_template
step "20_fixtures" psql_su bp_template -f "$BP_TESTS/lib/20_fixtures.sql"
# Round 9 (SPEC §2.14.6 N4): the definer helpers reach the worker logins only now, after the last self-check of the build
step "helpers for the worker logins" psql_su bp_template -c 'SELECT bp_test.helpers_to_workers(true)'
BP_EXTRA_DBS=()   # templates are kept; only per-test databases are dropped

# ---------------------------------------------------------------- test loop
header_value() {   # header_value FILE KEY   -> text after "-- KEY:" or "# KEY:"
  grep -m1 -E "^(--|#) $2:" "$1" | sed -E "s/^(--|#) $2: *//"
}

run_timeout() {    # run_timeout SECONDS OUTFILE cmd...   (portable: macOS has no `timeout`)
  local secs="$1" out="$2" pid ticks=0
  shift 2
  "$@" >"$out" 2>&1 &
  pid=$!
  while kill -0 "$pid" 2>/dev/null; do
    if [ "$ticks" -ge $((secs * 5)) ]; then
      kill "$pid" 2>/dev/null; sleep 1; kill -9 "$pid" 2>/dev/null
      wait "$pid" 2>/dev/null
      echo "TIMEOUT: test exceeded ${secs}s" >>"$out"
      return 124
    fi
    sleep 0.2
    ticks=$((ticks + 1))
  done
  wait "$pid"
}

N=0; PASSED=0; FAILED=0
FAILED_LIST=""

run_test() {       # run_test KIND FILE
  local kind="$1" file="$2" base name covers tmpl db out rc ok ac
  base="$(basename "$file")"
  name="${base%.*}"
  covers="$(header_value "$file" covers | tr ',' ' ')"
  tmpl="$(header_value "$file" template)"
  [ -n "$tmpl" ] || tmpl="bp_template"
  [ -n "$covers" ] || { echo "run.sh: $base has no 'covers:' header" >&2; exit 2; }
  N=$((N + 1))
  db="t_$(printf '%s' "$name" | tr 'A-Z-' 'a-z_' | cut -c1-48)"
  out="$SCRATCH/$name.log"
  export BP_DB="$db" BP_OUT="$SCRATCH/$name.d" BP_TEST_NAME="$name"
  mkdir -p "$BP_OUT"
  if [ "$tmpl" != none ]; then
    bp_mkdb "$db" "$tmpl" || { echo "not ok $N - $name (cannot create database from $tmpl)"; FAILED=$((FAILED + 1)); FAILED_LIST="$FAILED_LIST $name"; return; }
    BP_EXTRA_DBS=()
  fi
  if [ "$kind" = sql ]; then
    run_timeout "$TEST_TIMEOUT" "$out" \
      docker exec -i "$CN" psql -X -q -v ON_ERROR_STOP=1 -U postgres -d "$db" -f "$BP_TESTS/sql/$base"
  else
    run_timeout "$TEST_TIMEOUT" "$out" bash "$file"
  fi
  rc=$?
  ok=1
  [ "$rc" = 0 ] || ok=0
  for ac in $covers; do
    grep -q "BP_TEST_PASS $ac\$" "$out" || ok=0
  done
  if [ "$ok" = 1 ]; then
    PASSED=$((PASSED + 1))
    echo "ok $N - $name (covers: $(echo $covers))"
  else
    FAILED=$((FAILED + 1))
    FAILED_LIST="$FAILED_LIST $name"
    echo "not ok $N - $name (covers: $(echo $covers); exit $rc)"
    tail -n 20 "$out" | sed 's/^/#   /'
  fi
  # drop the per-test database and any extra database a test made from it
  local d
  for d in $(bp_scalar postgres "SELECT datname FROM pg_database WHERE datname = '$db' OR datname LIKE '${db}\\_%'" 2>/dev/null); do
    bp_psql postgres postgres -c "DROP DATABASE IF EXISTS \"$d\" WITH (FORCE)" >/dev/null 2>&1
  done
}

select_tests() {   # select_tests KIND
  local kind="$1" f base ok pat PATTERNS
  IFS='|' read -ra PATTERNS <<< "$PATTERN"
  for f in "$HERE/$kind"/AC-* "$HERE/$kind"/SEC-* "$HERE/$kind"/D5-* "$HERE/$kind"/D7-*; do
    [ -f "$f" ] || continue
    base="$(basename "$f")"
    if [ -n "$PATTERN" ]; then
      ok=0
      for pat in "${PATTERNS[@]}"; do case "$base" in $pat*) ok=1 ;; esac; done
      [ "$ok" = 1 ] || continue
    fi
    echo "$f"
  done
}

kinds="sql sh"
case "$MODE" in sql) kinds="sql" ;; sh|drift) kinds="sh" ;; esac
for kind in $kinds; do
  # the list is read from fd 3: the tests run docker exec -i, which would swallow it from stdin
  while IFS= read -r f <&3; do
    [ -n "$f" ] && run_test "$kind" "$f"
  done 3< <(select_tests "$kind")
done

echo "1..$N"
echo "# tests: $N  passed: $PASSED  failed: $FAILED"
if [ "$N" = 0 ]; then
  echo "run.sh: no test matched mode '$MODE' pattern '$PATTERN'" >&2
  exit 2
fi
[ "$FAILED" = 0 ] || { echo "# failed:$FAILED_LIST"; exit 1; }
exit 0
