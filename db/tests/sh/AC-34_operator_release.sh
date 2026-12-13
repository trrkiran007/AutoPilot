#!/usr/bin/env bash
# covers: AC-34
# template: bp_template
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# AC-34 Quarantine is released only by an operator (SPEC §3.4). Worker and app refusals (BP005) are
# in sql/AC-33 and sql/AC-31; this file covers the operator path, the audit rows and the notification.
JQ="$(bp_scalar "$BP_DB" "SELECT bp_test.u('JA_QUARANTINED')")"
TA="$(bp_scalar "$BP_DB" "SELECT bp_test.u('tA')")"; TB="$(bp_scalar "$BP_DB" "SELECT bp_test.u('tB')")"
WS="$(bp_scalar "$BP_DB" "SELECT bp_test.u('wsA1')")"; JD="$(bp_scalar "$BP_DB" "SELECT bp_test.u('JA_DUE')")"

# worker and app: any update is BP005. The worker acts only on the job its transaction is bound to (D-5), so it is bound first (fixture lease);
# an unbound worker does not even see the row, which is the stronger result: its update touches nothing.
for role in bp_test_worker bp_test_app; do
  if [ "$role" = bp_test_worker ]; then pre=(-c "BEGIN" -c "SELECT bp_test.wb('$JQ')"); else pre=(-c "SELECT bp_test.as_tenant('tA')"); fi
  out="$(bp_psql $role "$BP_DB" -At "${pre[@]}" -c "UPDATE publish_jobs SET version = version + 1 WHERE id = '$JQ'" -v VERBOSITY=verbose 2>&1)" && bp_fail "AC-34 $role updated a quarantined job"
  case "$out" in *BP005*) ;; *) bp_fail "AC-34 $role: expected BP005, got: $out";; esac
done
bp_assert_eq "$(bp_psql bp_test_worker "$BP_DB" -At -c "SELECT bp_test.rows_affected('UPDATE publish_jobs SET version = version + 1 WHERE id = ''$JQ''')")" "0" "AC-34 an unbound worker update of a quarantined job touches no row"

# the operator: locate, then (a) no context and (b) another tenant's context return zero rows
loc="$(bp_psql bp_test_operator "$BP_DB" -At -c "SELECT * FROM operator_locate_publish_job('$JQ')")"
bp_assert_eq "$loc" "$JQ|$TA|$WS|quarantined" "AC-34 operator_locate_publish_job"
bp_assert_eq "$(bp_psql bp_test_operator "$BP_DB" -At -c "SELECT count(*) FROM operator_locate_publish_job('$JD')")" "0" "AC-34 locate of a job that is not quarantined"
bp_assert_eq "$(bp_psql bp_test_operator "$BP_DB" -At -c "SELECT count(*) FROM operator_release_quarantined_job('$JQ', 'oncall-7', 'investigated')")" "0" "AC-34 release with no tenant context"
bp_assert_eq "$(bp_psql bp_test_operator "$BP_DB" -At -c "SELECT set_config('app.tenant_id', '$TB', false)" -c "SELECT count(*) FROM operator_release_quarantined_job('$JQ', 'oncall-7', 'investigated')" | tail -1)" "0" "AC-34 release under tenant tB"
bp_assert "$BP_DB" "(SELECT state FROM publish_jobs WHERE id = '$JQ') = 'quarantined'" "AC-34 still quarantined after the refused releases"

# the release itself: one transaction, LISTEN first
cat > "$BP_OUT/release.sql" <<SQL
LISTEN bp_security_alert;
BEGIN;
SET LOCAL app.tenant_id = '$TA';
SELECT * FROM operator_release_quarantined_job('$JQ', 'oncall-7', 'investigated');
COMMIT;
SELECT 'after-commit';
SQL
docker exec -i "$BP_CONTAINER" psql -X -q -At -v ON_ERROR_STOP=1 -U bp_test_operator -d "$BP_DB" < "$BP_OUT/release.sql" > "$BP_OUT/release.out" 2>&1 || { cat "$BP_OUT/release.out" >&2; bp_fail "AC-34 release failed"; }
grep -q "^$JQ|queued|" "$BP_OUT/release.out" || { cat "$BP_OUT/release.out" >&2; bp_fail "AC-34 the release did not return (job, queued, audit id)"; }
grep -q "Asynchronous notification \"bp_security_alert\" with payload .*$JQ" "$BP_OUT/release.out" || { cat "$BP_OUT/release.out" >&2; bp_fail "AC-34 no notification naming the job"; }
bp_assert "$BP_DB" "(SELECT state = 'queued' AND last_error IS NULL AND lease_owner IS NULL AND lease_until IS NULL FROM publish_jobs WHERE id = '$JQ')" "AC-34 queued, no last_error, no lease"
bp_assert "$BP_DB" "EXISTS (SELECT 1 FROM audit_events WHERE entity_id = '$JQ' AND event_type = 'publish_job.operator_released' AND detail->>'operator_ref' = 'oncall-7' AND detail->>'db_session_user' = 'bp_test_operator')" "AC-34 operator_released audit row"
bp_assert "$BP_DB" "EXISTS (SELECT 1 FROM audit_events WHERE entity_id = '$JQ' AND event_type = 'publish_job.tenant_mismatch_changed')" "AC-34 tenant_mismatch_changed audit row"

# fresh database: operator_cancel takes it to cancelled
bp_newdb cancel bp_template
bp_assert_eq "$(bp_psql bp_test_operator "$BP_LAST_DB" -At -c "SELECT set_config('app.tenant_id', '$TA', false)" -c "SELECT state FROM operator_cancel_publish_job('$JQ', 'oncall-7', 'closing it') " | tail -1)" "cancelled" "AC-34 operator_cancel_publish_job"
bp_assert "$BP_LAST_DB" "(SELECT state FROM publish_jobs WHERE id = '$JQ') = 'cancelled'" "AC-34 job is cancelled"
bp_pass AC-34
