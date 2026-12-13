-- =============================================================================
-- 0002_schema_b15.validate.sql: BP-SCHEMA-B15 (transaction 2 of 2; run after 0002_schema_b15.up.sql)
-- Validates the NOT VALID constraints from transaction 1 (SHARE UPDATE EXCLUSIVE: reads and writes continue)
-- and makes publish_attempts.call_deadline_at NOT NULL. Safe to run again.
-- =============================================================================
SET lock_timeout = '5s';
SET statement_timeout = '15min';

BEGIN;

DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT c.relname, k.conname
    FROM pg_constraint k
    JOIN pg_class c ON c.oid = k.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND NOT k.convalidated
      AND k.conname IN ('jobs_lease_ck', 'publish_attempts_call_deadline_ck', 'publish_attempts_call_deadline_nn_ck',
                        'capability_snapshots_keys_ck', 'publish_jobs_state_ck', 'escalation_events_reason_code_ck')
  LOOP
    EXECUTE format('ALTER TABLE %I VALIDATE CONSTRAINT %I', r.relname, r.conname);
  END LOOP;
END $$;

-- With a valid IS NOT NULL check in place, SET NOT NULL does not rescan the table.
ALTER TABLE publish_attempts ALTER COLUMN call_deadline_at SET NOT NULL;
ALTER TABLE publish_attempts DROP CONSTRAINT IF EXISTS publish_attempts_call_deadline_nn_ck;

SELECT security_self_check();

COMMIT;
