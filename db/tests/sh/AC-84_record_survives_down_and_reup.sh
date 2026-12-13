#!/usr/bin/env bash
# covers: AC-84
# template: bp_template
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# AC-84 The record survives down and re-up (SPEC §2.13.1, §3.8). After an acknowledged down: the row is present, dump(after down) equals
# dump(baseline) (0001 plus 0001a), and bp_audit is unchanged apart from the new row. After up and validate again the row is unchanged
# (to_jsonb). A second acknowledged down leaves a second row with a higher id.
audit_dump() { docker exec "$BP_CONTAINER" pg_dump -U postgres --schema-only --schema=bp_audit --no-comments "$1" | grep -v -e '^--' -e '^[[:space:]]*$' -e '^\\restrict' -e '^\\unrestrict'; }
rows_json() { bp_scalar "$1" "SELECT coalesce(string_agg(to_jsonb(t)::text, E'\n' ORDER BY id), '') FROM bp_audit.schema_rollback_events t"; }
bp_newdb x bp_template; T="$BP_LAST_DB"; bp_clear_blockers "$T"
audit_dump "$T" > "$BP_OUT/audit.before"
[ -s "$BP_OUT/audit.before" ] || bp_fail "AC-84 harness: empty bp_audit dump"
bp_down_ack "$T" >"$BP_OUT/down1.out" 2>&1 || { cat "$BP_OUT/down1.out" >&2; bp_fail "AC-84 first down"; }
bp_assert_eq "$(bp_audit_count "$T")" "1" "AC-84 one record after down"
r1="$(rows_json "$T")"
bp_dump "$T" > "$BP_OUT/after_down.dump"; bp_dump bp_baseline > "$BP_OUT/baseline.dump"
cmp -s "$BP_OUT/after_down.dump" "$BP_OUT/baseline.dump" || { diff "$BP_OUT/baseline.dump" "$BP_OUT/after_down.dump" | head -30 >&2; bp_fail "AC-84 dump(after down) differs from dump(baseline = 0001 + 0001a)"; }
bp_assert_eq "$(bp_db_acl "$T")" "$(bp_db_acl bp_baseline)" "AC-84 the database ACL after down equals the baseline's"
audit_dump "$T" > "$BP_OUT/audit.after"
cmp -s "$BP_OUT/audit.before" "$BP_OUT/audit.after" || { diff "$BP_OUT/audit.before" "$BP_OUT/audit.after" | head >&2; bp_fail "AC-84 bp_audit (schema, grants, owners) changed by down"; }
# the protections still hold after down
bp_assert "$T" "NOT has_table_privilege('brandpilot_app', 'bp_audit.schema_rollback_events', 'SELECT') AND NOT has_function_privilege('brandpilot_worker', 'bp_audit.record_schema_rollback(text, jsonb)', 'EXECUTE')" "AC-84 the audit protections still hold after down"
bp_assert "$T" "(SELECT count(*) FROM pg_trigger WHERE tgrelid = 'bp_audit.schema_rollback_events'::regclass AND tgenabled = 'O' AND NOT tgisinternal) = 2" "AC-84 the triggers are still enabled after down"
# re-up
bp_up "$T" >"$BP_OUT/up2.out" 2>&1 || { cat "$BP_OUT/up2.out" >&2; bp_fail "AC-84 up after down"; }
bp_validate "$T" >/dev/null 2>&1 || bp_fail "AC-84 validate after down"
bp_assert_eq "$(rows_json "$T")" "$r1" "AC-84 the record is unchanged after re-up (to_jsonb)"
audit_dump "$T" > "$BP_OUT/audit.reup"
cmp -s "$BP_OUT/audit.before" "$BP_OUT/audit.reup" || bp_fail "AC-84 bp_audit changed by re-up"
# a second acknowledged down: a second row, a higher id, the first untouched
bp_down_ack "$T" >"$BP_OUT/down2.out" 2>&1 || { cat "$BP_OUT/down2.out" >&2; bp_fail "AC-84 second down"; }
bp_assert_eq "$(bp_audit_count "$T")" "2" "AC-84 two records after the second down"
bp_assert "$T" "(SELECT max(id) > min(id) FROM bp_audit.schema_rollback_events)" "AC-84 the second record has a higher id"
bp_assert_eq "$(bp_scalar "$T" "SELECT to_jsonb(t)::text FROM bp_audit.schema_rollback_events t ORDER BY id LIMIT 1")" "$(printf '%s' "$r1")" "AC-84 the first record is untouched by the second down"
bp_pass AC-84
