-- Nia's welcome screen answer (users."niaOnboarding": manage | join | explore,
-- src/auth/preferences.ts). Null for everyone already signed up: they see the
-- welcome once if they have no organization yet. Re-runnable.
BEGIN;

ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "niaOnboarding" TEXT;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_nia_onboarding_check') THEN
        ALTER TABLE "users" ADD CONSTRAINT "users_nia_onboarding_check"
            CHECK ("niaOnboarding" IS NULL OR "niaOnboarding" IN ('manage', 'join', 'explore'));
    END IF;
END $$;

COMMIT;
