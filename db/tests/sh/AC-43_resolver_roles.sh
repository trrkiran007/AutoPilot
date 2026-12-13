#!/usr/bin/env bash
# covers: AC-43
# template: bp_template
set -u
. "$(dirname "$0")/../lib/common.sh"
BP_TEST_NAME="$(basename "$0")"

# AC-43 (successful actors) uA_owner, uA_admin and uA_approver may resolve; each runs on a fresh
# database (SPEC §3.5, D-3). Also: an exhausted job accepts a `published` resolution with a URL.
JU="$(bp_scalar "$BP_DB" "SELECT bp_test.u('JA_UNKNOWN')")"
for actor in uA_owner uA_admin uA_approver; do
  bp_newdb "$actor" bp_template
  id="$(bp_scalar "$BP_LAST_DB" "SELECT bp_test.u('$actor')")"
  r="$(bp_psql bp_test_app "$BP_LAST_DB" -At -c "SELECT bp_test.as_tenant('tA')" -c "SELECT state FROM resolve_unknown_publish_job('$JU', 1, '$id', 'not_published', NULL, 'checked the page')" | tail -1)"
  bp_assert_eq "$r" "queued" "AC-43 $actor resolves"
done
bp_newdb exhausted bp_template
JX="$(bp_scalar "$BP_LAST_DB" "SELECT bp_test.u('JA_UNKNOWN_EXHAUSTED')")"; ADM="$(bp_scalar "$BP_LAST_DB" "SELECT bp_test.u('uA_admin')")"
r="$(bp_psql bp_test_app "$BP_LAST_DB" -At -c "SELECT bp_test.as_tenant('tA')" -c "SELECT state FROM resolve_unknown_publish_job('$JX', 3, '$ADM', 'published', 'https://www.instagram.com/p/SYNTHETIC2/', 'seen on the page')" | tail -1)"
bp_assert_eq "$r" "published" "AC-43 exhausted job, published with a URL"
bp_pass AC-43
