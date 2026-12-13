#!/usr/bin/env bash
# covers: SEC-F1
# template: bp_preup
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# SEC-F1 / SPEC AC-60 (third sentence) The baseline let the app set last_error.code = tenant_mismatch on any job. Up must move
# every OPEN job that already carries it to quarantined (so an operator can release or cancel it) and write one
# schema.b15_up_quarantined audit row; a failed_terminal row with the code keeps its state (D-6).
# Made here by superuser surgery on the pre-up fixture: JP_RETRY (failed_retryable) is given the code.
bp_su_replica "$BP_DB" "UPDATE publish_jobs SET last_error = '{\"code\":\"tenant_mismatch\",\"category\":\"integrity\"}'::jsonb WHERE id = bp_test.u('JP_RETRY')"
bp_assert "$BP_DB" "(SELECT count(*) FROM publish_jobs WHERE last_error ->> 'code' = 'tenant_mismatch') = 2" "SEC-F1 precondition: an open and a terminal row carry the code"
bp_up "$BP_DB" > "$BP_OUT/up.out" 2>&1 || { cat "$BP_OUT/up.out" >&2; bp_fail "SEC-F1 up failed on a database holding a marked open job"; }
bp_assert "$BP_DB" "(SELECT state = 'quarantined' FROM publish_jobs WHERE id = bp_test.u('JP_RETRY'))" "SEC-F1 the open marked job is quarantined by up"
bp_assert "$BP_DB" "(SELECT state = 'failed_terminal' FROM publish_jobs WHERE id = bp_test.u('JP_FT'))" "SEC-F1 the terminal marked job keeps its state"
bp_assert "$BP_DB" "(SELECT count(*) FROM audit_events WHERE event_type = 'schema.b15_up_quarantined' AND entity_id = bp_test.u('JP_RETRY') AND actor_kind = 'system' AND detail ->> 'original_state' = 'failed_retryable') = 1" "SEC-F1 one schema.b15_up_quarantined audit row naming the original state"
bp_assert "$BP_DB" "(SELECT count(*) FROM audit_events WHERE event_type = 'schema.b15_up_quarantined') = 1" "SEC-F1 no other job was audited"
bp_pass SEC-F1
