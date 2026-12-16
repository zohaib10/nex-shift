-- NexShift: push notifications (push_devices, users."mutedPushCategories")
-- Matches backend/prisma/schema.prisma; generated from `prisma migrate diff`
-- (committed schema -> working tree), then made re-runnable and locked down.
-- Apply after 2026-12-15-password-reset-code.sql.
--
-- Additive only: one new empty table and one new column with a default. No
-- existing row, column, constraint or index is changed or dropped.
-- Run once in the Supabase SQL editor (or psql) as the table owner (postgres),
-- before deploying the backend that uses them. Safe to run again.

BEGIN;

-- Don't queue behind long transactions while holding a lock on "users".
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- ─── users."mutedPushCategories" ───────────────────────────────────────────
-- Push categories the person turned off (schedule | requests | manager).
-- Same shape as "hiddenDashboardCards": a text array defaulting to empty, so
-- everyone starts with every category on. A constant default is a
-- catalog-only change in Postgres 11+: no table rewrite.
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS "mutedPushCategories" TEXT[] DEFAULT ARRAY[]::TEXT[];

COMMENT ON COLUMN public.users."mutedPushCategories" IS
  'Push notification categories this person turned off (schedule, requests, manager). Emails are unaffected.';

-- ─── push_devices ──────────────────────────────────────────────────────────
-- Each phone's Expo push token, for the user signed in on it. Not a secret
-- on its own (sending also needs the Expo access token), but personal: kept
-- away from the public roles below.
CREATE TABLE IF NOT EXISTS public.push_devices (
    "id"           TEXT         NOT NULL,
    "user_id"      TEXT         NOT NULL,
    "token"        TEXT         NOT NULL,
    "platform"     TEXT         NOT NULL,
    "last_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "push_devices_pkey" PRIMARY KEY ("id")
);

-- One row per token (a phone that switches account moves to the new user).
CREATE UNIQUE INDEX IF NOT EXISTS "push_devices_token_key" ON public.push_devices ("token");
-- Every send looks devices up by user.
CREATE INDEX IF NOT EXISTS "push_devices_user_id_idx" ON public.push_devices ("user_id");

-- Users are anonymized rather than deleted, and deletion removes their
-- devices itself; the cascade is a backstop. Validation is instant: the table is empty.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'push_devices_user_id_fkey'
      AND conrelid = 'public.push_devices'::regclass
  ) THEN
    ALTER TABLE public.push_devices
      ADD CONSTRAINT "push_devices_user_id_fkey"
      FOREIGN KEY ("user_id") REFERENCES public.users ("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

COMMENT ON TABLE public.push_devices IS
  'Expo push tokens of the phones each user is signed in on. Backend only.';

-- ─── Row-level security ────────────────────────────────────────────────────
-- Same as the other tables: RLS on, no policies; the backend connects as the
-- table owner. No table privileges for the client-facing roles either.
ALTER TABLE public.push_devices ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON public.push_devices FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON public.push_devices FROM authenticated;
  END IF;
END $$;

COMMIT;


-- ─── Verify afterwards (read-only) ─────────────────────────────────────────
-- SELECT column_name, data_type, column_default FROM information_schema.columns
--  WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'mutedPushCategories';
--
-- SELECT relname, relrowsecurity FROM pg_class WHERE relname = 'push_devices';   -- relrowsecurity = true
--
-- SELECT grantee, privilege_type FROM information_schema.role_table_grants
--  WHERE table_name = 'push_devices';                                         -- no anon / authenticated rows
--
-- Then, from backend/ with DATABASE_URL pointing at production, this should print
-- "No difference detected" (it reads the database; it changes nothing):
--   npx prisma migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel prisma/schema.prisma


-- ─── Rollback (only if needed) ─────────────────────────────────────────────
-- Deploy the previous backend first. Dropping the table forgets every
-- registered phone (the app registers again on next launch); dropping the
-- column turns every muted category back on.
--
-- BEGIN;
-- DROP TABLE IF EXISTS public.push_devices;
-- ALTER TABLE public.users DROP COLUMN IF EXISTS "mutedPushCategories";
-- COMMIT;
