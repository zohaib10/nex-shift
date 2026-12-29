-- AI assistant (src/ai/): conversations, messages and proposed actions.
--
-- Works on three kinds of database, and re-running it changes nothing:
--   * fresh: creates everything;
--   * one where the first version of this file already ran (ai_conversations
--     and ai_messages without seq, access_role, access_scope, metadata,
--     action_id, title, and no ai_actions): adds the missing pieces and
--     backfills them, keeping every existing message;
--   * one already fully migrated.
--
-- Backfill of existing messages:
--   seq          numbered in the order they were written (created_at, the
--                question before its answer when both share a timestamp, id);
--   access_role  'owner', the most restrictive: old answers are replayed to
--                the model, and shown in history, only to owners;
--   access_scope empty.
BEGIN;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'AiMessageRole') THEN
        CREATE TYPE "AiMessageRole" AS ENUM ('user', 'assistant');
    END IF;
END $$;

-- The first version's tables, as they were.
CREATE TABLE IF NOT EXISTS "ai_conversations" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "org_id" TEXT,
    "location_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_conversations_pkey"
        PRIMARY KEY ("id"),

    CONSTRAINT "ai_conversations_user_id_fkey"
        FOREIGN KEY ("user_id")
        REFERENCES "users"("id")
        ON DELETE CASCADE ON UPDATE CASCADE,

    CONSTRAINT "ai_conversations_org_id_fkey"
        FOREIGN KEY ("org_id")
        REFERENCES "organizations"("id")
        ON DELETE CASCADE ON UPDATE CASCADE,

    CONSTRAINT "ai_conversations_location_id_fkey"
        FOREIGN KEY ("location_id")
        REFERENCES "locations"("id")
        ON DELETE CASCADE ON UPDATE CASCADE,

    CONSTRAINT "ai_conversations_scope_check"
        CHECK ("location_id" IS NULL OR "org_id" IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS "ai_messages" (
    "id" TEXT NOT NULL,
    "conversation_id" TEXT NOT NULL,
    "role" "AiMessageRole" NOT NULL,
    "content" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_messages_pkey"
        PRIMARY KEY ("id"),

    CONSTRAINT "ai_messages_conversation_id_fkey"
        FOREIGN KEY ("conversation_id")
        REFERENCES "ai_conversations"("id")
        ON DELETE CASCADE ON UPDATE CASCADE
);

-- Conversations: a title for the list.
ALTER TABLE "ai_conversations" ADD COLUMN IF NOT EXISTS "title" VARCHAR(80);

-- Messages: insertion order, backfilled before it becomes required.
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'ai_messages' AND column_name = 'seq'
    ) THEN
        CREATE SEQUENCE "ai_messages_seq_seq" AS BIGINT;
        ALTER TABLE "ai_messages" ADD COLUMN "seq" BIGINT;
        WITH ordered AS (
            SELECT "id",
                   row_number() OVER (
                       ORDER BY "created_at",
                                CASE "role" WHEN 'user' THEN 0 ELSE 1 END,
                                "id"
                   ) AS n
            FROM "ai_messages"
        )
        UPDATE "ai_messages" m SET "seq" = o.n FROM ordered o WHERE m."id" = o."id";
        PERFORM setval('"ai_messages_seq_seq"',
                       COALESCE((SELECT max("seq") FROM "ai_messages"), 0) + 1, false);
        ALTER TABLE "ai_messages"
            ALTER COLUMN "seq" SET DEFAULT nextval('"ai_messages_seq_seq"'),
            ALTER COLUMN "seq" SET NOT NULL;
        ALTER SEQUENCE "ai_messages_seq_seq" OWNED BY "ai_messages"."seq";
    END IF;
END $$;

-- What the person could see when each message was written (src/ai/ai-access.ts).
ALTER TABLE "ai_messages" ADD COLUMN IF NOT EXISTS "access_role" TEXT NOT NULL DEFAULT 'owner';
ALTER TABLE "ai_messages" ADD COLUMN IF NOT EXISTS "access_scope" TEXT[] DEFAULT ARRAY[]::TEXT[];
-- Model, steps, tool names and token counts. Never reasoning or tool payloads.
ALTER TABLE "ai_messages" ADD COLUMN IF NOT EXISTS "metadata" JSONB;
ALTER TABLE "ai_messages" ADD COLUMN IF NOT EXISTS "action_id" TEXT;

-- Changes the assistant proposed; each runs at most once, when confirmed.
CREATE TABLE IF NOT EXISTS "ai_actions" (
    "id" TEXT NOT NULL,
    "conversation_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "org_id" TEXT,
    "location_id" TEXT,
    "kind" TEXT NOT NULL,
    "args" JSONB NOT NULL,
    "summary" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "result" JSONB,
    "result_message" TEXT,
    "error_code" TEXT,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),

    CONSTRAINT "ai_actions_pkey"
        PRIMARY KEY ("id"),

    CONSTRAINT "ai_actions_conversation_id_fkey"
        FOREIGN KEY ("conversation_id")
        REFERENCES "ai_conversations"("id")
        ON DELETE CASCADE ON UPDATE CASCADE,

    CONSTRAINT "ai_actions_user_id_fkey"
        FOREIGN KEY ("user_id")
        REFERENCES "users"("id")
        ON DELETE CASCADE ON UPDATE CASCADE,

    CONSTRAINT "ai_actions_org_id_fkey"
        FOREIGN KEY ("org_id")
        REFERENCES "organizations"("id")
        ON DELETE CASCADE ON UPDATE CASCADE,

    CONSTRAINT "ai_actions_location_id_fkey"
        FOREIGN KEY ("location_id")
        REFERENCES "locations"("id")
        ON DELETE CASCADE ON UPDATE CASCADE
);

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ai_messages_action_id_fkey') THEN
        ALTER TABLE "ai_messages" ADD CONSTRAINT "ai_messages_action_id_fkey"
            FOREIGN KEY ("action_id") REFERENCES "ai_actions"("id")
            ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;

-- Indexes. The first version ordered by created_at; history is read by seq now.
DROP INDEX IF EXISTS "ai_messages_conversation_id_created_at_idx";

CREATE INDEX IF NOT EXISTS "ai_conversations_user_id_updated_at_idx"
    ON "ai_conversations"("user_id", "updated_at");
CREATE INDEX IF NOT EXISTS "ai_conversations_org_id_idx"
    ON "ai_conversations"("org_id");
CREATE INDEX IF NOT EXISTS "ai_conversations_location_id_idx"
    ON "ai_conversations"("location_id");
CREATE INDEX IF NOT EXISTS "ai_messages_conversation_id_seq_idx"
    ON "ai_messages"("conversation_id", "seq");
CREATE INDEX IF NOT EXISTS "ai_messages_action_id_idx"
    ON "ai_messages"("action_id");
CREATE INDEX IF NOT EXISTS "ai_actions_conversation_id_status_idx"
    ON "ai_actions"("conversation_id", "status");
CREATE INDEX IF NOT EXISTS "ai_actions_user_id_idx"
    ON "ai_actions"("user_id");
CREATE INDEX IF NOT EXISTS "ai_actions_org_id_idx"
    ON "ai_actions"("org_id");
CREATE INDEX IF NOT EXISTS "ai_actions_location_id_idx"
    ON "ai_actions"("location_id");

-- Row-level security: only the backend's own role reads these.
ALTER TABLE "ai_conversations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ai_messages" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ai_actions" ENABLE ROW LEVEL SECURITY;

-- No direct access through Supabase's client roles.
DO $$
DECLARE r text;
BEGIN
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
            EXECUTE format('REVOKE ALL ON TABLE "ai_conversations" FROM %I', r);
            EXECUTE format('REVOKE ALL ON TABLE "ai_messages" FROM %I', r);
            EXECUTE format('REVOKE ALL ON TABLE "ai_actions" FROM %I', r);
            EXECUTE format('REVOKE ALL ON SEQUENCE "ai_messages_seq_seq" FROM %I', r);
        END IF;
    END LOOP;
END $$;

COMMIT;
