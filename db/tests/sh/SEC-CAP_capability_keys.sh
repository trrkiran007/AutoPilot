#!/usr/bin/env bash
# covers: SEC-CAP
# template: bp_template
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# SEC-CAP Every capability key that openapi.yaml documents for CapabilitySnapshot.capabilities (the
# "Keys: ..." description, around line 3650), plus publish.video (SPEC D-2), is accepted by capability_snapshots;
# an unknown key is still refused. The keys are read from openapi.yaml here, so a key added to the contract is
# tested without editing this file. (bp-reviewer item 3: the first migration refused comments.read,
# comments.reply and dm.read, which the contract still lists.)
OPENAPI="$(cd "$(dirname "$0")/../../.." && pwd)/docs/03-build-pack/contracts/openapi.yaml"
[ -f "$OPENAPI" ] || bp_fail "SEC-CAP cannot find $OPENAPI"
line="$(grep -m1 -E 'description: *"Keys: ' "$OPENAPI")" || bp_fail "SEC-CAP no 'Keys:' description in openapi.yaml"
KEYS="$(printf '%s' "$line" | sed -E 's/.*"Keys: *([^"]*)".*/\1/' | tr ',' '\n' | sed -E 's/^ +//; s/[ .]+$//' | grep -E '^[a-z]+\.[a-z]+$')"
n="$(printf '%s\n' "$KEYS" | wc -l | tr -d ' ')"
[ "$n" -ge 9 ] || bp_fail "SEC-CAP expected at least 9 keys in openapi.yaml, parsed $n: $KEYS"
case "$KEYS" in *comments.read*) ;; *) bp_fail "SEC-CAP comments.read missing from the parsed keys: $KEYS";; esac
ALL="$(printf '%s\npublish.video\n' "$KEYS" | sort -u)"
echo "SEC-CAP keys under test: $(echo $ALL)"

ins() {  # KEY SOURCE  -> INSERT text
  printf "INSERT INTO capability_snapshots (tenant_id, connected_account_id, platform, source, adapter_version, platform_api_version, account_type, capabilities, captured_at, expires_at) VALUES (bp_test.u('tA'), bp_test.u('CA_A1'), 'instagram', '%s', 'synthetic-0', 'v0', 'business', jsonb_build_object('%s', jsonb_build_object('status', 'available')), now(), now() + interval '1 day');" "$2" "$1"
}
for src in static_matrix manual_admin; do
  for k in $ALL; do
    bp_psql bp_test_app "$BP_DB" -c "SELECT bp_test.as_tenant('tA')" -c "$(ins "$k" "$src")" >"$BP_OUT/ins.out" 2>&1 \
      || { cat "$BP_OUT/ins.out" >&2; bp_fail "SEC-CAP key '$k' (source $src) was refused by capability_snapshots"; }
  done
done
# all keys in one snapshot
allkeys="$(for k in $ALL; do printf "'%s', jsonb_build_object('status', 'available'), " "$k"; done)"
allkeys="${allkeys%, }"
bp_psql bp_test_app "$BP_DB" -c "SELECT bp_test.as_tenant('tA')" -c "INSERT INTO capability_snapshots (tenant_id, connected_account_id, platform, source, adapter_version, platform_api_version, account_type, capabilities, captured_at, expires_at) VALUES (bp_test.u('tA'), bp_test.u('CA_A1'), 'instagram', 'manual_admin', 'synthetic-0', 'v0', 'business', jsonb_build_object($allkeys), now(), now() + interval '1 day');" >"$BP_OUT/all.out" 2>&1 \
  || { cat "$BP_OUT/all.out" >&2; bp_fail "SEC-CAP a snapshot carrying every key was refused"; }
bp_assert "$BP_DB" "(SELECT count(*) FROM capability_snapshots WHERE source IN ('static_matrix', 'manual_admin') AND adapter_version = 'synthetic-0') = $(( $(echo "$ALL" | wc -l) * 2 + 1 ))" "SEC-CAP every accepted snapshot was stored"
# an unknown key is still refused, alone and mixed with valid ones
out="$(bp_psql bp_test_app "$BP_DB" -v VERBOSITY=verbose -c "SELECT bp_test.as_tenant('tA')" -c "$(ins publish.gif static_matrix)" 2>&1)" && bp_fail "SEC-CAP publish.gif was accepted"
case "$out" in *23514*) ;; *) bp_fail "SEC-CAP expected 23514 for publish.gif, got: $out";; esac
out="$(bp_psql bp_test_app "$BP_DB" -v VERBOSITY=verbose -c "SELECT bp_test.as_tenant('tA')" -c "INSERT INTO capability_snapshots (tenant_id, connected_account_id, platform, source, adapter_version, platform_api_version, account_type, capabilities, captured_at, expires_at) VALUES (bp_test.u('tA'), bp_test.u('CA_A1'), 'instagram', 'manual_admin', 'synthetic-0', 'v0', 'business', jsonb_build_object('publish.image', '{}'::jsonb, 'comments.write', '{}'::jsonb), now(), now() + interval '1 day');" 2>&1)" && bp_fail "SEC-CAP a snapshot with one unknown key among valid ones was accepted"
case "$out" in *23514*) ;; *) bp_fail "SEC-CAP expected 23514 for comments.write, got: $out";; esac
bp_pass SEC-CAP
