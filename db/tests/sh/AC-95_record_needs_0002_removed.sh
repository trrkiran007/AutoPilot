#!/usr/bin/env bash
# covers: AC-95
# template: bp_template
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# AC-95 The rollback record needs 0002's objects removed (SPEC §2.14.6 N1). Adversarial: hiding the markers, renaming instead of dropping,
# a second record in the transaction, the writer when 0002 is not applied.
DOWN_FILE="$BP_MIG/0002_schema_b15.down.sql"
COUNTS="'{\"tenants\": 0, \"publish_attempts\": 0, \"quarantined_jobs\": 0, \"tenant_mismatch_escalations\": 0}'::jsonb"
# the fifteen triggers down drops, from the down file itself (SPEC §5.5)
docker exec "$BP_CONTAINER" sed -n 's/^[[:space:]]*DROP TRIGGER \(IF EXISTS \)\{0,1\}\([a-z_0-9]*\) ON \([a-z_.0-9]*\).*/\2 \3/p' "$DOWN_FILE" | sort -u > "$BP_OUT/triggers.txt"
n_trg="$(wc -l < "$BP_OUT/triggers.txt" | tr -d ' ')"
[ "$n_trg" = 15 ] || bp_fail "AC-95 harness: expected 15 DROP TRIGGER lines in the down file, found $n_trg"

# --- Route A, part 1: the two markers renamed away, the writer called, renamed back: refused at the call (not applied), no row
bp_newdb a bp_template; A="$BP_LAST_DB"
n0="$(bp_audit_count "$A")"
cat > "$BP_OUT/a1.sql" <<SQL
\set ON_ERROR_STOP 1
BEGIN;
ALTER FUNCTION security_self_check() RENAME TO x_hidden;
ALTER TABLE publish_attempts RENAME COLUMN call_deadline_at TO c_hidden;
SELECT bp_test.assert_true(bp_test.error_text(\$q\$SELECT bp_audit.record_schema_rollback('map', $COUNTS)\$q\$) LIKE 'BP900|%not applied%', 'AC-95 route A: the writer refuses while the markers are hidden');
ALTER FUNCTION x_hidden() RENAME TO security_self_check;
ALTER TABLE publish_attempts RENAME COLUMN c_hidden TO call_deadline_at;
COMMIT;
SQL
bp_run_ok a1 brandpilot_migrator "$A" < "$BP_OUT/a1.sql"
bp_assert_eq "$(bp_audit_count "$A")" "$n0" "AC-95 route A (hidden markers): no row"
# invalid arguments still win over the "not applied" check (22023)
bp_run_ok a1b brandpilot_migrator "$A" <<SQL
\set ON_ERROR_STOP 1
BEGIN;
ALTER FUNCTION security_self_check() RENAME TO x_hidden;
SELECT bp_test.assert_true(bp_test.error_text(\$q\$SELECT bp_audit.record_schema_rollback('bogus', $COUNTS)\$q\$) LIKE '22023|%', 'AC-95 invalid arguments are still 22023 while the marker is hidden');
ROLLBACK;
SQL

# --- Route A, part 2: the writer is called while 0002 is applied, then everything is RENAMED (not dropped) before COMMIT: refused at COMMIT
bp_newdb r bp_template; R="$BP_LAST_DB"
{
  echo '\set ON_ERROR_STOP 1'
  echo 'BEGIN;'
  echo "SELECT bp_audit.record_schema_rollback('map', $COUNTS);"
  while read -r trg tbl; do echo "ALTER TRIGGER $trg ON $tbl RENAME TO ${trg}_hid;"; done < "$BP_OUT/triggers.txt"
  for f in 'security_self_check()' 'bp_lease_digest(text)' 'bp_claim_begin(boolean, integer)' 'claim_publish_job(uuid, text, integer)' 'bind_publish_job(uuid, text)'; do
    base="${f%%(*}"; echo "ALTER FUNCTION $f RENAME TO ${base}_hid;"
  done
  echo 'ALTER TABLE worker_execution_contexts RENAME TO wec_hid;'
  echo 'ALTER TABLE publish_attempts RENAME COLUMN call_deadline_at TO c_hid;'
  echo 'COMMIT;'
} > "$BP_OUT/a2.sql"
if bp_run a2 brandpilot_migrator "$R" < "$BP_OUT/a2.sql"; then bp_fail "AC-95 route A: the commit of a record with everything renamed (not dropped) succeeded"; fi
grep -q "BP900" "$BP_OUT/a2.err" || { cat "$BP_OUT/a2.err" >&2; bp_fail "AC-95 route A: expected BP900 at commit"; }
bp_assert_eq "$(bp_audit_count "$R")" "0" "AC-95 route A (everything renamed): no row"
bp_assert "$R" "to_regprocedure('security_self_check()') IS NOT NULL AND to_regclass('worker_execution_contexts') IS NOT NULL" "AC-95 the refused commit left 0002 in place"

# --- the same with only the two markers renamed AFTER the call
bp_newdb m bp_template; M="$BP_LAST_DB"
cat > "$BP_OUT/a3.sql" <<SQL
\set ON_ERROR_STOP 1
BEGIN;
SELECT bp_audit.record_schema_rollback('map', $COUNTS);
ALTER FUNCTION security_self_check() RENAME TO x_hidden;
ALTER TABLE publish_attempts RENAME COLUMN call_deadline_at TO c_hidden;
COMMIT;
SQL
if bp_run a3 brandpilot_migrator "$M" < "$BP_OUT/a3.sql"; then bp_fail "AC-95 route A: markers renamed after the call: the commit succeeded"; fi
bp_assert_eq "$(bp_audit_count "$M")" "0" "AC-95 route A (markers renamed after the call): no row"

# --- one record per transaction: two calls in one transaction on an applied database
bp_newdb t bp_template; T2="$BP_LAST_DB"
cat > "$BP_OUT/two.sql" <<SQL
\set ON_ERROR_STOP 0
BEGIN;
SELECT bp_audit.record_schema_rollback('map', $COUNTS);
SELECT bp_test.assert_true(bp_test.error_text(\$q\$SELECT bp_audit.record_schema_rollback('map', $COUNTS)\$q\$) LIKE '23505|%', 'AC-95 a second record in one transaction: 23505');
ROLLBACK;
SQL
bp_run_ok two brandpilot_migrator "$T2" < "$BP_OUT/two.sql"
bp_assert "$T2" "EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'bp_audit.schema_rollback_events'::regclass AND conname = 'schema_rollback_events_xact_uq' AND contype = 'u')" "AC-95 the unique constraint schema_rollback_events_xact_uq exists"

# --- a real down that tries a second record: the down fails (23505) and leaves nothing
bp_newdb d bp_template; D="$BP_LAST_DB"; bp_clear_blockers "$D"
docker exec "$BP_CONTAINER" cat "$DOWN_FILE" > "$BP_OUT/down.sql"
python3 - "$BP_OUT/down.sql" "$BP_OUT/down2.sql" "$D" <<'PY'
import sys,re
src=open(sys.argv[1]).read(); lines=src.split('\n'); out=[]; seen=False; done=False
for l in lines:
    out.append(l)
    if 'record_schema_rollback' in l and not l.lstrip().startswith('--'): seen=True
    if seen and not done and re.match(r'\s*END \$\$;', l):
        out.append("SELECT bp_audit.record_schema_rollback('map', '{\"tenants\": 0, \"publish_attempts\": 0, \"quarantined_jobs\": 0, \"tenant_mismatch_escalations\": 0}'::jsonb);"); done=True
assert done
open(sys.argv[2],'w').write("SET brandpilot.b15_down_ack = 'reopens-security-gaps:%s';\n" % sys.argv[3] + '\n'.join(out))
PY
[ -s "$BP_OUT/down2.sql" ] || bp_fail "AC-95 harness: could not build the two-record down"
if bp_run down2 brandpilot_migrator "$D" -v VERBOSITY=verbose < "$BP_OUT/down2.sql"; then bp_fail "AC-95 a down with a second record in its transaction succeeded"; fi
grep -q "23505" "$BP_OUT/down2.err" || { tail -20 "$BP_OUT/down2.err" >&2; bp_fail "AC-95 the second record: expected 23505"; }
bp_assert_eq "$(bp_audit_count "$D")" "0" "AC-95 the failed down left no row"
bp_assert "$D" "to_regprocedure('security_self_check()') IS NOT NULL" "AC-95 and 0002 is still applied"

# --- a real down: the record's b15_objects, and every recorded object gone
bp_newdb g bp_template; G="$BP_LAST_DB"; bp_clear_blockers "$G"
trg_oids="$(while read -r trg tbl <&3; do bp_scalar "$G" "SELECT t.oid FROM pg_trigger t WHERE t.tgname = '$trg' AND t.tgrelid = to_regclass('$tbl')" </dev/null; done 3< "$BP_OUT/triggers.txt" | tr '\n' ' ')"
fn_oids="$(for f in 'security_self_check()' 'bp_lease_digest(text)' 'bp_claim_begin(boolean, integer)' 'claim_publish_job(uuid, text, integer)' 'bind_publish_job(uuid, text)'; do bp_scalar "$G" "SELECT to_regprocedure('$f')::oid"; done | tr '\n' ' ')"
rel_oid="$(bp_scalar "$G" "SELECT 'worker_execution_contexts'::regclass::oid")"
col_rel="$(bp_scalar "$G" "SELECT 'publish_attempts'::regclass::oid")"
col_no="$(bp_scalar "$G" "SELECT attnum FROM pg_attribute WHERE attrelid = 'publish_attempts'::regclass AND attname = 'call_deadline_at'")"
[ "$(echo $trg_oids | wc -w | tr -d ' ')" = 15 ] && [ "$(echo $fn_oids | wc -w | tr -d ' ')" = 5 ] || bp_fail "AC-95 harness: could not resolve 15 trigger and 5 function OIDs ($trg_oids / $fn_oids)"
bp_down_ack "$G" >"$BP_OUT/g_down.out" 2>&1 || { cat "$BP_OUT/g_down.out" >&2; bp_fail "AC-95 the acknowledged down"; }
bp_assert_eq "$(bp_audit_count "$G")" "1" "AC-95 a committed down leaves exactly one record"
bp_assert "$G" "(SELECT jsonb_typeof(b15_objects) IN ('object', 'array') FROM bp_audit.schema_rollback_events)" "AC-95 b15_objects is a json object or array"
txt="$(bp_scalar "$G" "SELECT b15_objects::text FROM bp_audit.schema_rollback_events")"
for o in $trg_oids $fn_oids $rel_oid $col_rel; do
  echo "$txt" | grep -Eq "(^|[^0-9])$o([^0-9]|\$)" || bp_fail "AC-95 b15_objects does not contain OID $o: $txt"
done
echo "$txt" | grep -Eq "(^|[^0-9])$col_no([^0-9]|\$)" || bp_fail "AC-95 b15_objects does not contain the column number $col_no"
for o in $trg_oids; do bp_assert "$G" "NOT EXISTS (SELECT 1 FROM pg_trigger WHERE oid = $o)" "AC-95 trigger OID $o is gone after the commit"; done
for o in $fn_oids; do bp_assert "$G" "NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid = $o)" "AC-95 function OID $o is gone after the commit"; done
bp_assert "$G" "NOT EXISTS (SELECT 1 FROM pg_class WHERE oid = $rel_oid)" "AC-95 the context table is gone after the commit"

# --- Route B: after the committed down, before re-up, the writer refuses and the number of rows is unchanged
bp_run_ok b brandpilot_migrator "$G" <<SQL
\set ON_ERROR_STOP 1
BEGIN;
SELECT bp_test.assert_true(bp_test.error_text(\$q\$SELECT bp_audit.record_schema_rollback('map', $COUNTS)\$q\$) LIKE 'BP900|%not applied%', 'AC-95 route B: the writer refuses after a committed down');
SELECT bp_test.assert_true(bp_test.error_text(\$q\$SELECT bp_audit.record_schema_rollback('bogus', $COUNTS)\$q\$) LIKE '22023|%', 'AC-95 route B: invalid arguments are still 22023');
ROLLBACK;
SQL
bp_assert_eq "$(bp_audit_count "$G")" "1" "AC-95 route B: still one row"
# and also as a commit of the call (not only inside a rolled-back block)
if bp_run b2 brandpilot_migrator "$G" <<SQL
SELECT bp_audit.record_schema_rollback('map', $COUNTS);
SQL
then bp_fail "AC-95 route B: the writer wrote after a committed down"; fi
bp_assert_eq "$(bp_audit_count "$G")" "1" "AC-95 route B: the number of rows is unchanged"
bp_pass AC-95
