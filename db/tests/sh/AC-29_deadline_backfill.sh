#!/usr/bin/env bash
# covers: AC-29
# template: bp_preup
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# AC-29 (backfill) Up on a populated database gives every existing attempt a deadline of
# started_at + 900 s (SPEC §2.5.4). Template bp_preup holds three attempts with known started_at values.
bp_up "$BP_DB" >"$BP_OUT/up.out" 2>&1 || { cat "$BP_OUT/up.out" >&2; bp_fail "up failed"; }
bp_validate "$BP_DB" >"$BP_OUT/val.out" 2>&1 || { cat "$BP_OUT/val.out" >&2; bp_fail "validate failed"; }
bp_assert "$BP_DB" "(SELECT count(*) FROM bp_test.pre_up_attempts) = 3" "AC-29 three pre-up attempts are recorded"
bp_assert "$BP_DB" "NOT EXISTS (SELECT 1 FROM publish_attempts a JOIN bp_test.pre_up_attempts p ON p.id = a.id WHERE a.call_deadline_at IS DISTINCT FROM p.started_at + interval '900 seconds')" "AC-29 every backfilled deadline is started_at + 900 s"
bp_assert "$BP_DB" "(SELECT count(*) FROM publish_attempts a JOIN bp_test.pre_up_attempts p ON p.id = a.id WHERE a.started_at = p.started_at) = 3" "AC-29 started_at values were not touched"
bp_assert "$BP_DB" "(SELECT attnotnull FROM pg_attribute WHERE attrelid = 'public.publish_attempts'::regclass AND attname = 'call_deadline_at')" "AC-29 NOT NULL after backfill"
bp_pass AC-29
