-- NexShift: password reset by code (password_reset_tokens.code_hash, .attempts)
-- Matches backend/prisma/schema.prisma; generated from `prisma migrate diff`
-- (committed schema -> working tree), then made re-runnable.
--
-- Additive only: two new columns on an existing table. No row, column,
-- constraint or index is changed or dropped, and no existing data is read.
-- Run once in the Supabase SQL editor (or psql) as the table owner (postgres),
-- before deploying the backend that writes these columns. Safe to run again.
-- Row-level security on password_reset_tokens is unchanged (already on).

BEGIN;

-- Don't queue behind long transactions while holding a lock on the table.
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- The 6-digit code in the reset email, hashed (sha256 of
-- "password-reset:<userId>:<code>"). NULL for resets requested before this
-- change: those still work by link, just not by code.
ALTER TABLE public.password_reset_tokens ADD COLUMN IF NOT EXISTS "code_hash" TEXT;

-- Wrong codes so far; at 5 the reset is spent. A constant default is a
-- catalog-only change in Postgres 11+: no table rewrite.
ALTER TABLE public.password_reset_tokens ADD COLUMN IF NOT EXISTS "attempts" INTEGER NOT NULL DEFAULT 0;

COMMENT ON COLUMN public.password_reset_tokens."code_hash" IS
  'Hash of the 6-digit reset code from the email (the app''s way to reset). NULL on resets from before codes existed.';
COMMENT ON COLUMN public.password_reset_tokens."attempts" IS
  'Wrong reset codes entered; the reset is spent at 5.';

COMMIT;


-- ─── Verify afterwards (read-only) ─────────────────────────────────────────
-- SELECT column_name, data_type, is_nullable, column_default
--   FROM information_schema.columns
--  WHERE table_schema = 'public' AND table_name = 'password_reset_tokens'
--    AND column_name IN ('code_hash', 'attempts');
--
-- SELECT relrowsecurity FROM pg_class WHERE oid = 'public.password_reset_tokens'::regclass;  -- still true
--
-- Then, from backend/ with DATABASE_URL pointing at production, this should print
-- "No difference detected" (it reads the database; it changes nothing):
--   npx prisma migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel prisma/schema.prisma


-- ─── Rollback (only if needed) ─────────────────────────────────────────────
-- Deploy the previous backend first: this one writes both columns. Dropping
-- them only stops resets by code; links keep working.
--
-- BEGIN;
-- ALTER TABLE public.password_reset_tokens DROP COLUMN IF EXISTS "attempts";
-- ALTER TABLE public.password_reset_tokens DROP COLUMN IF EXISTS "code_hash";
-- COMMIT;
