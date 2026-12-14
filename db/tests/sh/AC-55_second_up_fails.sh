#!/usr/bin/env bash
# covers: AC-55
# template: bp_baseline
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# AC-55 A second up fails cleanly on its first guard statement and changes nothing (SPEC §3.7).
bp_up "$BP_DB" > "$BP_OUT/up1.out" 2>&1 || { cat "$BP_OUT/up1.out" >&2; bp_fail "AC-55 first up failed"; }
bp_validate "$BP_DB" >/dev/null 2>&1 || bp_fail "AC-55 validate failed"
bp_dump "$BP_DB" > "$BP_OUT/before.dump"
out="$(bp_up "$BP_DB" 2>&1)" && bp_fail "AC-55 a second up succeeded"
case "$out" in *BP900*) ;; *) bp_fail "AC-55 expected BP900, got: $out";; esac
bp_dump "$BP_DB" > "$BP_OUT/after.dump"
cmp -s "$BP_OUT/before.dump" "$BP_OUT/after.dump" || bp_fail "AC-55 the schema changed"
bp_pass AC-55
