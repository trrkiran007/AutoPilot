#!/usr/bin/env bash
# covers: AC-56
# template: bp_baseline
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# AC-56 The lock timeout is honoured (SPEC §3.7): another session holds ACCESS SHARE on publish_jobs in
# an open transaction; up must fail within 10 s with 55P03 and leave the baseline schema.
bp_dump "$BP_DB" > "$BP_OUT/before.dump"
docker exec -i "$BP_CONTAINER" psql -X -q -U postgres -d "$BP_DB" -c "BEGIN; LOCK TABLE publish_jobs IN ACCESS SHARE MODE; SELECT pg_sleep(60);" >/dev/null 2>&1 &
HOLDER=$!
i=0
while [ "$i" -lt 100 ]; do
  [ "$(bp_scalar "$BP_DB" "SELECT count(*) FROM pg_locks l JOIN pg_class c ON c.oid = l.relation WHERE c.relname = 'publish_jobs' AND l.mode = 'AccessShareLock' AND l.granted AND l.pid <> pg_backend_pid()")" -ge 1 ] && break
  sleep 0.1; i=$((i + 1))
done
t0=$(date +%s)
out="$(bp_up "$BP_DB" -v VERBOSITY=verbose 2>&1)" && bp_fail "AC-56 up succeeded while publish_jobs was locked"
t1=$(date +%s)
bp_scalar "$BP_DB" "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$BP_DB' AND query LIKE '%pg_sleep(60)%' AND pid <> pg_backend_pid()" >/dev/null
wait "$HOLDER" 2>/dev/null
case "$out" in *55P03*|*"lock timeout"*|*"lock_not_available"*) ;; *) bp_fail "AC-56 expected 55P03, got: $out";; esac
[ $((t1 - t0)) -le 10 ] || bp_fail "AC-56 up took $((t1 - t0)) s to fail (limit 10 s)"
bp_dump "$BP_DB" > "$BP_OUT/after.dump"
cmp -s "$BP_OUT/before.dump" "$BP_OUT/after.dump" || bp_fail "AC-56 the schema changed although up failed"
bp_pass AC-56
