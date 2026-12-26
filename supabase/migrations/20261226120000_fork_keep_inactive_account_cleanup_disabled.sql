-- Fork-only. Upstream's later migrations (20261204015030, 20261204020017) move
-- `inactive-account-cleanup` to a nightly run with a shorter grace period. They are
-- skipped here (supabase/fork-migration-plan.json). This repeats 20261121150000 so that
-- a database which received them anyway still never deletes accounts for inactivity.
-- Accounts are deleted only through the main site (POST /api/fork/account-delete).
--
-- Idempotent: nothing happens when the job is not scheduled, or pg_cron is not installed.
DO $$
BEGIN
  IF to_regclass('cron.job') IS NOT NULL
    AND EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'inactive-account-cleanup') THEN
    PERFORM cron.unschedule('inactive-account-cleanup');
  END IF;
END;
$$;
