#!/usr/bin/env bash
# covers: AC-03
# template: bp_template
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# AC-03 A claim that finds nothing says nothing (SPEC §3.1, F-6). Zero rows must be indistinguishable
# for: a missing id, a forged id, another tenant's id, a not-due job, a leased job, a terminal job. The
# stderr of each call is captured; at notice level it is empty, and at debug5 the normalised streams
# are equal (A4: a literal "empty with debug5" is impossible, PostgreSQL prints transaction messages).
NONCE="$(bp_nonce)"
# 'othertenant' is a tenant-B job that is not claimable: a DUE tenant-B job is claimable by id from a tA context (AC-04, D-5).
ids() { bp_scalar "$BP_DB" "SELECT bp_test.u('$1')"; }
CASES="missing 00000000-0000-4000-8000-000000000001
forged 11111111-1111-4111-8111-111111111111
othertenant $(ids JB_UNKNOWN)
othertenantfuture $(ids JB_FUTURE)
notdue $(ids JA_NOT_DUE)
leased $(ids JA_LEASED)
terminal $(ids JA_PUBLISHED)"
for level in notice debug5; do
  : > "$BP_OUT/seen_$level"
  echo "$CASES" | while read -r name id; do
    docker exec -i "$BP_CONTAINER" psql -X -q -At -U bp_test_worker -d "$BP_DB" > "$BP_OUT/$name.$level.out" 2> "$BP_OUT/$name.$level.err" <<SQL
SET client_min_messages = $level;
SELECT bp_test.as_tenant('tA');
SELECT count(*) FROM claim_publish_job('$id', '$NONCE', 60);
SQL
    cat "$BP_OUT/$name.$level.out" >> "$BP_OUT/seen_$level"
    if [ "$level" = notice ] && [ -s "$BP_OUT/$name.$level.err" ]; then
      echo "FAIL AC-03 $name: stderr at notice level is not empty: $(cat "$BP_OUT/$name.$level.err")" >&2; exit 1
    fi
  done
  [ $? -eq 0 ] || exit 1
  if grep -v "^$" "$BP_OUT/seen_$level" | grep -v "^0$" | head -3 | grep -q .; then cat "$BP_OUT/seen_$level" >&2; bp_fail "AC-03: a case returned rows at $level"; fi
done
norm() { sed -E 's/[0-9a-f]{8}-[0-9a-f-]{27}/UUID/g; s/[0-9]+/N/g' "$1" | grep -v '^$'; }
norm "$BP_OUT/missing.debug5.err" > "$BP_OUT/ref.norm"
for name in forged othertenant notdue leased terminal; do
  norm "$BP_OUT/$name.debug5.err" > "$BP_OUT/$name.norm"
  cmp -s "$BP_OUT/ref.norm" "$BP_OUT/$name.norm" || { diff "$BP_OUT/ref.norm" "$BP_OUT/$name.norm" | head -10 >&2; bp_fail "AC-03: the debug5 stream of '$name' differs from the one for a missing id"; }
done
bp_pass AC-03
