#!/usr/bin/env bash
# covers: AC-37
# template: bp_template
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# AC-37 (fresh-database paths) uA_admin may cancel an unknown outcome; so may an operator (SPEC §3.4).
# Also the race between resolve (not_published) and cancel on the same job: exactly one wins.
JU="$(bp_scalar "$BP_DB" "SELECT bp_test.u('JA_UNKNOWN')")"
ADM="$(bp_scalar "$BP_DB" "SELECT bp_test.u('uA_admin')")"; OWN="$(bp_scalar "$BP_DB" "SELECT bp_test.u('uA_owner')")"; TA="$(bp_scalar "$BP_DB" "SELECT bp_test.u('tA')")"

bp_newdb adm bp_template
r="$(bp_psql bp_test_app "$BP_LAST_DB" -At -c "SELECT bp_test.as_tenant('tA')" -c "SELECT state FROM cancel_unknown_publish_job('$JU', 1, '$ADM', 'duplicate risk')" | tail -1)"
bp_assert_eq "$r" "cancelled" "AC-37 uA_admin cancels"
bp_assert "$BP_LAST_DB" "EXISTS (SELECT 1 FROM audit_events WHERE entity_id = '$JU' AND event_type = 'publish_job.unknown_cancelled' AND actor_ref = '$ADM')" "AC-37 audit row names uA_admin"

bp_newdb op bp_template
r="$(bp_psql bp_test_operator "$BP_LAST_DB" -At -c "SELECT set_config('app.tenant_id', '$TA', false)" -c "SELECT state FROM operator_cancel_publish_job('$JU', 'oncall-7', 'closing it')" | tail -1)"
bp_assert_eq "$r" "cancelled" "AC-37 operator cancels an unknown outcome"

# race: resolve(not_published) against cancel, forced to overlap
bp_newdb race bp_template
RDB="$BP_LAST_DB"
cat > "$BP_OUT/res.sql" <<SQL
SELECT bp_test.as_tenant('tA');
BEGIN;
SELECT bp_test.race_run('ac37', 'resolve', \$t\$SELECT * FROM resolve_unknown_publish_job('$JU', 1, '$OWN', 'not_published', NULL, 'checked the page')\$t\$);
SELECT pg_sleep(3);
COMMIT;
SQL
cat > "$BP_OUT/can.sql" <<SQL
SELECT pg_sleep(1);
SELECT bp_test.as_tenant('tA');
SELECT bp_test.race_run('ac37', 'cancel', \$t\$SELECT * FROM cancel_unknown_publish_job('$JU', 1, '$OWN', 'duplicate risk')\$t\$);
SQL
bp_spawn res bp_test_app "$RDB" "$BP_OUT/res.sql"
bp_spawn can bp_test_app "$RDB" "$BP_OUT/can.sql"
bp_wait_all 40
bp_assert "$RDB" "(SELECT count(*) FROM bp_test.race_results WHERE test_id = 'ac37' AND rows_returned = 1) = 1" "AC-37 exactly one of resolve and cancel succeeded"
bp_assert "$RDB" "(SELECT count(*) FROM bp_test.race_results WHERE test_id = 'ac37' AND sqlstate = 'BP409') = 1" "AC-37 the other raised BP409"
bp_assert "$RDB" "(SELECT count(*) FROM audit_events WHERE entity_id = '$JU' AND event_type IN ('publish_job.unknown_resolved', 'publish_job.unknown_cancelled')) = 1" "AC-37 exactly one decision audit row"
bp_assert "$RDB" "(SELECT state FROM publish_jobs WHERE id = '$JU') IN ('queued', 'cancelled')" "AC-37 job ended in the winner's state"
bp_pass AC-37
