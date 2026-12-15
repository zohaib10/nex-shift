-- NexShift: account deletion schema (users."authDeletedAt", apple_credentials)
-- Matches backend/prisma/schema.prisma; generated from `prisma migrate diff`
-- (committed schema -> working tree), then made re-runnable and guarded.
--
-- Additive only: one nullable column, one new empty table. No existing row,
-- column, constraint or index is changed or dropped.
-- Run once in the Supabase SQL editor (or psql) as the table owner (postgres).
-- Safe to run again: every step checks whether it's already done.

BEGIN;

-- Don't queue behind long transactions while holding a lock on "users".
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- ─── Pre-flight ────────────────────────────────────────────────────────────
-- The new deletion sweep (AccountDeletionService.resumePending) treats any
-- user with "deletedAt" set and "authDeletedAt" NULL as a deletion to finish,
-- and deletes their Supabase auth user. No code before this feature wrote
-- "deletedAt", but if a row was set by hand, stop here and decide what to do
-- with it before deploying the new backend.
DO $$
DECLARE
  n bigint;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'authDeletedAt'
  ) THEN
    SELECT count(*) INTO n FROM public.users WHERE "deletedAt" IS NOT NULL AND "authDeletedAt" IS NULL;
  ELSE
    SELECT count(*) INTO n FROM public.users WHERE "deletedAt" IS NOT NULL;
  END IF;
  IF n > 0 THEN
    RAISE EXCEPTION 'Aborting: % user(s) already have "deletedAt" set. The deletion sweep would delete their Supabase auth users. Review them first.', n;
  END IF;
END $$;

-- ─── users."authDeletedAt" ─────────────────────────────────────────────────
-- Nullable, no default: a catalog-only change in Postgres 11+, no table
-- rewrite. Existing rows read as NULL ("Supabase user not deleted"), which is
-- correct for every account that hasn't been deleted.
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS "authDeletedAt" TIMESTAMP(3);

COMMENT ON COLUMN public.users."authDeletedAt" IS
  'Account deletion: when the Supabase auth user was deleted. NULL = not deleted (or deletion still pending).';

-- ─── apple_credentials ─────────────────────────────────────────────────────
-- One row per user at most: their Sign in with Apple refresh token,
-- AES-256-GCM encrypted by the backend, kept only to revoke on deletion.
-- "id" and "updated_at" have no DB default: Prisma sets them (uuid, @updatedAt).
CREATE TABLE IF NOT EXISTS public.apple_credentials (
    "id"            TEXT         NOT NULL,
    "user_id"       TEXT         NOT NULL,
    "apple_sub"     TEXT         NOT NULL,
    "refresh_token" TEXT         NOT NULL,
    "created_at"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at"    TIMESTAMP(3) NOT NULL,
    CONSTRAINT "apple_credentials_pkey" PRIMARY KEY ("id")
);

-- One credential per user; also the index the foreign key and its cascade use.
CREATE UNIQUE INDEX IF NOT EXISTS "apple_credentials_user_id_key"
  ON public.apple_credentials ("user_id");

-- Users are never hard-deleted (deletion anonymizes the row), so the cascade
-- is a backstop. Briefly locks "users" (SHARE ROW EXCLUSIVE); validation is
-- instant because the table is empty.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'apple_credentials_user_id_fkey'
      AND conrelid = 'public.apple_credentials'::regclass
  ) THEN
    ALTER TABLE public.apple_credentials
      ADD CONSTRAINT "apple_credentials_user_id_fkey"
      FOREIGN KEY ("user_id") REFERENCES public.users ("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

COMMENT ON TABLE public.apple_credentials IS
  'Sign in with Apple refresh tokens (encrypted), kept only to revoke Apple access on account deletion. Backend only.';

-- ─── Row-level security ────────────────────────────────────────────────────
-- Same as the other tables: RLS on, no policies, so Supabase's anon and
-- authenticated roles (the public anon key) can't read or write it. The
-- backend connects as the table owner, which RLS doesn't apply to.
ALTER TABLE public.apple_credentials ENABLE ROW LEVEL SECURITY;

-- Belt and braces for a table holding tokens: no table privileges for the
-- client-facing roles either. Skipped where those roles don't exist (local Postgres).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON public.apple_credentials FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON public.apple_credentials FROM authenticated;
  END IF;
END $$;

COMMIT;


-- ─── Verify afterwards (read-only) ─────────────────────────────────────────
-- SELECT column_name, data_type, is_nullable
--   FROM information_schema.columns
--  WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'authDeletedAt';
--
-- SELECT relname, relrowsecurity FROM pg_class WHERE relname = 'apple_credentials';   -- relrowsecurity = true
--
-- SELECT conname, pg_get_constraintdef(oid) FROM pg_constraint
--  WHERE conrelid = 'public.apple_credentials'::regclass;
--
-- SELECT grantee, privilege_type FROM information_schema.role_table_grants
--  WHERE table_name = 'apple_credentials';                                          -- no anon / authenticated rows
--
-- Then, from backend/ with DATABASE_URL pointing at production, this should print
-- "No difference detected" (it reads the database; it changes nothing):
--   npx prisma migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel prisma/schema.prisma


-- ─── Rollback (only if needed, and only before the feature is used) ────────
-- Destructive once data exists: dropping apple_credentials loses the tokens
-- needed to revoke Apple access, and dropping "authDeletedAt" makes finished
-- deletions look pending to the sweep. Deploy the previous backend first.
--
-- BEGIN;
-- DROP TABLE IF EXISTS public.apple_credentials;
-- ALTER TABLE public.users DROP COLUMN IF EXISTS "authDeletedAt";
-- COMMIT;
