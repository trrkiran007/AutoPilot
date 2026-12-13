#!/usr/bin/env bash
# covers: D5-race
# template: bp_template
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# D5 concurrent claims of the SAME job (owner condition on D-5): 3 workers per job, two jobs of different tenants, released together by a
# barrier. Per job: exactly one winner, and only the winner is bound (to the job's tenant, with its own nonce); the losers get zero rows, no
# context, and see nothing. Nobody sees the other tenant. The winner's lease is the winner's nonce.
TA="$(bp_scalar "$BP_DB" "SELECT bp_test.u('tA')")"; TB="$(bp_scalar "$BP_DB" "SELECT bp_test.u('tB')")"
bp_barrier_start "$BP_DB"
i=0
for spec in "JA_DUE:$TA:$TB" "JB_DUE:$TB:$TA"; do
  IFS=: read -r job own other <<<"$spec"
  for k in 1 2 3; do
    i=$((i + 1)); n="$(bp_nonce)"
    printf "SELECT pg_advisory_lock_shared(4242);\nBEGIN;\nSELECT bp_test.race_run('d5r', 's%s', \$t\$SELECT * FROM claim_publish_job(bp_test.u('%s'), '%s', 60)\$t\$, '%s');\nSELECT bp_test.race_run('d5r', 's%s_bound', \$t\$SELECT 1 WHERE bp_bound_tenant() = '%s'\$t\$);\nSELECT bp_test.race_run('d5r', 's%s_unbound', \$t\$SELECT 1 WHERE bp_bound_tenant() IS NULL\$t\$);\nSELECT bp_test.race_run('d5r', 's%s_other', \$t\$SELECT 1 FROM publish_jobs WHERE tenant_id = '%s'\$t\$);\nSELECT bp_test.race_run('d5r', 's%s_vis', \$t\$SELECT 1 FROM publish_jobs\$t\$);\nCOMMIT;\n" \
      "$i" "$job" "$n" "$n" "$i" "$own" "$i" "$i" "$other" "$i" > "$BP_OUT/s$i.sql"
    bp_spawn "s$i" bp_test_worker "$BP_DB" "$BP_OUT/s$i.sql"
  done
done
bp_barrier_release "$BP_DB" 6
bp_wait_all 60
bp_assert "$BP_DB" "(SELECT count(*) FROM bp_test.race_results WHERE test_id = 'd5r' AND session ~ '^s[0-9]$' AND rows_returned = 1 AND sqlstate = '00000') = 2" "D5-race exactly two winners (one per job)"
bp_assert "$BP_DB" "(SELECT count(*) FROM bp_test.race_results WHERE test_id = 'd5r' AND session ~ '^s[0-9]$' AND rows_returned = 0 AND sqlstate = '00000') = 4" "D5-race four zero-row losers, no error"
# a winner is bound to its tenant; a loser is unbound and sees nothing; nobody sees the other tenant
bp_assert "$BP_DB" "NOT EXISTS (SELECT 1 FROM bp_test.race_results w JOIN bp_test.race_results b ON b.test_id = w.test_id AND b.session = w.session || '_bound'
                                 WHERE w.test_id = 'd5r' AND w.session ~ '^s[0-9]$' AND w.rows_returned = 1 AND b.rows_returned <> 1)" "D5-race every winner is bound to its job's tenant"
bp_assert "$BP_DB" "NOT EXISTS (SELECT 1 FROM bp_test.race_results l JOIN bp_test.race_results u ON u.test_id = l.test_id AND u.session = l.session || '_unbound'
                                 JOIN bp_test.race_results v ON v.test_id = l.test_id AND v.session = l.session || '_vis'
                                 WHERE l.test_id = 'd5r' AND l.session ~ '^s[0-9]$' AND l.rows_returned = 0 AND (u.rows_returned <> 1 OR v.rows_returned <> 0))" "D5-race every loser is unbound and sees nothing"
bp_assert "$BP_DB" "NOT EXISTS (SELECT 1 FROM bp_test.race_results WHERE test_id = 'd5r' AND session LIKE '%\\_other' AND rows_returned <> 0)" "D5-race nobody saw a row of the other tenant"
bp_assert "$BP_DB" "(SELECT lease_owner FROM publish_jobs WHERE id = bp_test.u('JA_DUE')) = (SELECT bp_lease_digest(owner_nonce) FROM bp_test.race_results r WHERE r.test_id = 'd5r' AND r.rows_returned = 1 AND r.session IN ('s1','s2','s3'))" "D5-race JA_DUE's lease is its winner's nonce"
bp_assert "$BP_DB" "(SELECT lease_owner FROM publish_jobs WHERE id = bp_test.u('JB_DUE')) = (SELECT bp_lease_digest(owner_nonce) FROM bp_test.race_results r WHERE r.test_id = 'd5r' AND r.rows_returned = 1 AND r.session IN ('s4','s5','s6'))" "D5-race JB_DUE's lease is its winner's nonce"
bp_pass D5-race
