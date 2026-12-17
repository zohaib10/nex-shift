-- NexShift: transaction and activity tracking (outbox_events, transactions)
-- Matches backend/prisma/schema.prisma; generated from `prisma migrate diff`
-- (committed schema -> working tree), then made re-runnable and locked down.
-- Apply after 2026-12-15-push-notifications.sql.
--
-- Additive only: two new empty tables and their indexes. No existing row,
-- column, constraint or index is changed or dropped. Neither table has a
-- foreign key: events outlive the rows they describe (and users are
-- anonymized, never deleted).
-- Run once in the Supabase SQL editor (or psql) as the table owner (postgres),
-- before deploying the backend that uses them. Safe to run again.
--
-- With KAFKA_ENABLED=false (production for now) the backend still writes
-- important business and security events to outbox_events, where they wait
-- for Kafka; "transactions" stays empty until a consumer runs.

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- ─── outbox_events ─────────────────────────────────────────────────────────
-- Important events, written in the same transaction as the change they
-- describe, then published to Kafka. status: pending | processing | published.
CREATE TABLE IF NOT EXISTS public.outbox_events (
    "id"              UUID         NOT NULL,
    "payload"         JSONB        NOT NULL,
    "status"          TEXT         NOT NULL DEFAULT 'pending',
    "attempts"        INTEGER      NOT NULL DEFAULT 0,
    "next_attempt_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "claimed_at"      TIMESTAMP(3),
    "created_at"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "published_at"    TIMESTAMP(3),
    CONSTRAINT "outbox_events_pkey" PRIMARY KEY ("id")
);

-- The publisher claims due rows by status and time.
CREATE INDEX IF NOT EXISTS "outbox_events_status_next_attempt_at_idx"
  ON public.outbox_events ("status", "next_attempt_at");

COMMENT ON TABLE public.outbox_events IS
  'Business and security events waiting to be published to Kafka (transactional outbox). Backend only.';

-- ─── transactions ──────────────────────────────────────────────────────────
-- Every tracked event, as consumed from Kafka. event_id is the key, so a
-- message delivered twice is stored once.
CREATE TABLE IF NOT EXISTS public.transactions (
    "event_id"        UUID         NOT NULL,
    "schema_version"  INTEGER      NOT NULL,
    "action"          TEXT         NOT NULL,
    "category"        TEXT         NOT NULL,
    "status"          TEXT         NOT NULL,
    "occurred_at"     TIMESTAMP(3) NOT NULL,
    "ingested_at"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "user_id"         TEXT,
    "target_user_id"  TEXT,
    "organization_id" TEXT,
    "location_id"     TEXT,
    "role"            TEXT,
    "entity_type"     TEXT,
    "entity_id"       TEXT,
    "session_id"      TEXT,
    "correlation_id"  TEXT,
    "source"          TEXT         NOT NULL,
    "platform"        TEXT,
    "app_version"     TEXT,
    "os_version"      TEXT,
    "timezone"        TEXT,
    "previous_state"  JSONB,
    "new_state"       JSONB,
    "metadata"        JSONB,
    "duration_ms"     INTEGER,
    "error_code"      TEXT,
    CONSTRAINT "transactions_pkey" PRIMARY KEY ("event_id")
);

CREATE INDEX IF NOT EXISTS "transactions_user_id_occurred_at_idx"
  ON public.transactions ("user_id", "occurred_at");
CREATE INDEX IF NOT EXISTS "transactions_organization_id_occurred_at_idx"
  ON public.transactions ("organization_id", "occurred_at");
CREATE INDEX IF NOT EXISTS "transactions_action_occurred_at_idx"
  ON public.transactions ("action", "occurred_at");

COMMENT ON TABLE public.transactions IS
  'Tracked business, auth, activity and system events (ids and allowlisted fields only). Backend only.';

-- ─── Row-level security ────────────────────────────────────────────────────
-- Same as the other tables: RLS on, no policies; the backend connects as the
-- table owner. No table privileges for the client-facing roles either.
ALTER TABLE public.outbox_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions  ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON public.outbox_events FROM anon;
    REVOKE ALL ON public.transactions FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON public.outbox_events FROM authenticated;
    REVOKE ALL ON public.transactions FROM authenticated;
  END IF;
END $$;

COMMIT;


-- ─── Verify afterwards (read-only) ─────────────────────────────────────────
-- SELECT relname, relrowsecurity FROM pg_class
--  WHERE relname IN ('outbox_events', 'transactions');                      -- both true
--
-- SELECT grantee, table_name, privilege_type FROM information_schema.role_table_grants
--  WHERE table_name IN ('outbox_events', 'transactions');                     -- no anon / authenticated rows
--
-- Then, from backend/ with DATABASE_URL pointing at production, this should print
-- "No difference detected" (it reads the database; it changes nothing):
--   npx prisma migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel prisma/schema.prisma


-- ─── Rollback (only if needed) ─────────────────────────────────────────────
-- Deploy the previous backend first. Dropping outbox_events loses any event
-- not yet published (check first: SELECT count(*) FROM outbox_events WHERE
-- status <> 'published'); dropping transactions loses the history.
--
-- BEGIN;
-- DROP TABLE IF EXISTS public.transactions;
-- DROP TABLE IF EXISTS public.outbox_events;
-- COMMIT;
