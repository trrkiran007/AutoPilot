#!/usr/bin/env bash
# covers: AC-58
# template: none
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# AC-58 schema.sql matches the migrations (SPEC §3.7, §4.7 drift check). bp_drift_a = baseline template
# + up + validate; bp_drift_b = a fresh database built from contracts/schema.sql (mounted at
# /work/contracts/schema.sql). Their normalised dumps must be byte-identical.
trap 'bp_psql postgres postgres -c "DROP DATABASE IF EXISTS bp_drift_a WITH (FORCE)" >/dev/null 2>&1; bp_psql postgres postgres -c "DROP DATABASE IF EXISTS bp_drift_b WITH (FORCE)" >/dev/null 2>&1' EXIT
SCHEMA="${BP_CONTRACT_SCHEMA:-/work/contracts/schema.sql}"
docker exec "$BP_CONTAINER" test -s "$SCHEMA" || bp_fail "AC-58 harness: $SCHEMA is not mounted"
bp_mkdb bp_drift_a bp_baseline || bp_fail "AC-58 cannot create bp_drift_a"
bp_up bp_drift_a > "$BP_OUT/up.out" 2>&1 || { cat "$BP_OUT/up.out" >&2; bp_fail "AC-58 up failed"; }
bp_validate bp_drift_a >/dev/null 2>&1 || bp_fail "AC-58 validate failed"
# bp_drift_b: the same preparation as bp_baseline (roles, extension, CREATE for lookup), then schema.sql
bp_psql postgres postgres -c 'CREATE DATABASE bp_drift_b OWNER brandpilot_migrator' || bp_fail "AC-58 cannot create bp_drift_b"
BP_EXTRA_DBS+=(bp_drift_b)
bp_psql postgres bp_drift_b -c 'CREATE EXTENSION IF NOT EXISTS vector' || bp_fail "AC-58 extension"
bp_psql postgres bp_drift_b -c 'GRANT CREATE ON SCHEMA public TO brandpilot_lookup' || bp_fail "AC-58 grant"
bp_psql brandpilot_migrator bp_drift_b -f "$SCHEMA" > "$BP_OUT/schema.out" 2>&1 || { tail -20 "$BP_OUT/schema.out" >&2; bp_fail "AC-58 schema.sql failed on a fresh database"; }
bp_psql postgres bp_drift_b -c 'REVOKE CREATE ON SCHEMA public FROM brandpilot_lookup' || bp_fail "AC-58 revoke"
bp_dump bp_drift_a > "$BP_OUT/a.dump"
bp_dump bp_drift_b > "$BP_OUT/b.dump"
[ -s "$BP_OUT/a.dump" ] || bp_fail "AC-58 harness: empty dump"
diff "$BP_OUT/a.dump" "$BP_OUT/b.dump" > "$BP_OUT/drift.diff" || { head -60 "$BP_OUT/drift.diff" >&2; bp_fail "AC-58 drift: schema.sql and the migrations build different schemas"; }
bp_pass AC-58
