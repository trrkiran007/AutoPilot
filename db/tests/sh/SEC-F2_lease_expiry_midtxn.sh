#!/usr/bin/env bash
# covers: SEC-F2
# template: bp_template
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# SEC-F2 (bp-security F-2, second half) A worker whose claim lease runs out inside its own transaction cannot
# take E01 (queued -> sending). now() is the transaction's start time, so a check against now() still sees the
# lease as live; the check must use the clock. The wait is forced with pg_sleep past lease_until inside ONE
# transaction. The claim function refuses leases under 30 s, so the lease is shortened by superuser surgery
# (replica mode: owner unchanged, only lease_until set to 5 s ahead), as the other lease tests do.
JOB="$(bp_scalar "$BP_DB" "SELECT bp_test.u('JA_DUE')")"
N1="$(bp_nonce)"
bp_psql bp_test_worker "$BP_DB" -c "SELECT bp_test.as_tenant('tA')" -c "SELECT count(*) FROM claim_publish_job('$JOB', '$N1', 60)" >/dev/null

# control: inside the lease, in one transaction, E01 with its intent row is accepted. (A fresh copy of the database.)
bp_newdb ctl bp_template; CTL="$BP_LAST_DB"
bp_psql bp_test_worker "$CTL" >/dev/null <<SQL || bp_fail "SEC-F2 control: E01 inside a live lease was refused"
BEGIN;
SELECT bp_test.as_tenant('tA');
SELECT bp_test.assert_eq(bp_test.e01('$JOB', 130, '$N1'), 1::bigint, 'control claim and E01');
SELECT bp_test.attempt_insert('$JOB', 120);
COMMIT;
SQL
bp_assert "$CTL" "(SELECT state = 'sending' FROM publish_jobs WHERE id = '$JOB')" "SEC-F2 control: the job is sending"

# the test: the transaction starts inside the lease, sleeps past it, then tries E01.
bp_su_replica "$BP_DB" "UPDATE publish_jobs SET lease_until = now() + interval '5 seconds' WHERE id = '$JOB'"
out="$(bp_psql bp_test_worker "$BP_DB" -v VERBOSITY=verbose 2>&1 <<SQL
BEGIN;
SELECT bp_test.assert_eq((SELECT count(*) FROM bind_publish_job('$JOB', '$N1')), 1::bigint, 'the lease holder binds inside its lease');
SELECT bp_test.assert_eq((SELECT count(*) FROM publish_jobs WHERE id = '$JOB' AND lease_until > now()), 1::bigint, 'the lease is live at the start of the transaction');
SELECT pg_sleep(6.5);
SELECT bp_test.assert_true((SELECT lease_until < clock_timestamp() FROM publish_jobs WHERE id = '$JOB'), 'the lease has expired by the clock');
SELECT bp_test.assert_true((SELECT lease_until > now() FROM publish_jobs WHERE id = '$JOB'), 'but not by the transaction start time now()');
SELECT bp_test.expect_error(\$q\$UPDATE publish_jobs SET state = 'sending', attempt_count = attempt_count + 1, version = version + 1 WHERE id = '$JOB'\$q\$,
                            'BP003', 'SEC-F2 E01 on an expired lease inside one transaction', 'transition_guard_failed: E01');
ROLLBACK;
SQL
)" || bp_fail "SEC-F2 expired-lease E01 was not rejected: $out"
bp_assert "$BP_DB" "(SELECT state = 'queued' AND attempt_count = 0 AND lease_owner = bp_lease_digest('$N1') FROM publish_jobs WHERE id = '$JOB')" "SEC-F2 the job is still queued with its old lease"
bp_assert "$BP_DB" "(SELECT count(*) FROM publish_attempts WHERE publish_job_id = '$JOB') = 0" "SEC-F2 no attempt row was written"

# and without the helper's catch: a plain UPDATE then a commit must fail at the UPDATE, so the job never reaches sending
bp_su_replica "$BP_DB" "UPDATE publish_jobs SET lease_until = now() + interval '5 seconds' WHERE id = '$JOB'"
if bp_psql bp_test_worker "$BP_DB" -v VERBOSITY=verbose >"$BP_OUT/plain.out" 2>&1 <<SQL
BEGIN;
SELECT * FROM bind_publish_job('$JOB', '$N1');
SELECT pg_sleep(6.5);
UPDATE publish_jobs SET state = 'sending', attempt_count = attempt_count + 1, version = version + 1 WHERE id = '$JOB';
SELECT bp_test.attempt_insert('$JOB', 120);
COMMIT;
SQL
then bp_fail "SEC-F2 the plain E01 transaction on an expired lease committed"; fi
grep -q "BP003" "$BP_OUT/plain.out" || bp_fail "SEC-F2 expected BP003 from the plain transaction: $(cat "$BP_OUT/plain.out")"
bp_assert "$BP_DB" "(SELECT state = 'queued' FROM publish_jobs WHERE id = '$JOB')" "SEC-F2 still queued after the plain transaction"
bp_pass SEC-F2
