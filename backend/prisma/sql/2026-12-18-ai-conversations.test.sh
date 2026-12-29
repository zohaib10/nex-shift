#!/usr/bin/env bash
# Tests 2026-12-18-ai-conversations.sql on two throwaway local databases
# (rosta_migtest_ai_a, rosta_migtest_ai_b), starting from the schema before
# the AI assistant (commit e258a65). Never touches `rosta` or any remote database.
#   A: a fresh database, migrated twice.
#   B: a database where the FIRST version of this migration already ran and
#      holds conversations; the migration must keep and backfill them.
# Emulates Supabase like 2026-12-14-account-deletion.test.sh: tables owned by
# a non-superuser role, and anon/authenticated with Supabase's default grants.
# It creates the roles anon, authenticated and mig_test_backend (refusing if
# they already exist) and drops them, and the databases, when it finishes.
#
# Run from backend/:  bash prisma/sql/2026-12-18-ai-conversations.test.sh
set -uo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
BACKEND="$(cd "$HERE/../.." && pwd)"
MIG="$HERE/2026-12-18-ai-conversations.sql"
SCHEMA_NEW="$BACKEND/prisma/schema.prisma"
BASE_COMMIT=e258a65            # the last commit before the AI assistant
TMP="$(mktemp -d)"
BEFORE="$TMP/before.sql"
V1="$TMP/v1.sql"
git -C "$BACKEND" show "$BASE_COMMIT:backend/prisma/schema.prisma" > "$TMP/schema.before.prisma" || exit 2
( cd "$BACKEND" && DATABASE_URL="postgresql://unused@localhost:1/unused" \
  npx prisma migrate diff --from-empty --to-schema-datamodel "$TMP/schema.before.prisma" --script > "$BEFORE" 2>/dev/null ) || exit 2
A=rosta_migtest_ai_a
B=rosta_migtest_ai_b
OWNER=mig_test_backend
PASS=0; FAIL=0

# The first version of this migration, as it may already have been applied.
cat > "$V1" <<'SQL'
BEGIN;
CREATE TYPE "AiMessageRole" AS ENUM ('user', 'assistant');
CREATE TABLE "ai_conversations" (
    "id" TEXT NOT NULL, "user_id" TEXT NOT NULL, "org_id" TEXT, "location_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ai_conversations_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ai_conversations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ai_conversations_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ai_conversations_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "locations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ai_conversations_scope_check" CHECK ("location_id" IS NULL OR "org_id" IS NOT NULL)
);
CREATE TABLE "ai_messages" (
    "id" TEXT NOT NULL, "conversation_id" TEXT NOT NULL, "role" "AiMessageRole" NOT NULL, "content" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ai_messages_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ai_messages_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "ai_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "ai_conversations_user_id_updated_at_idx" ON "ai_conversations"("user_id", "updated_at");
CREATE INDEX "ai_conversations_org_id_idx" ON "ai_conversations"("org_id");
CREATE INDEX "ai_conversations_location_id_idx" ON "ai_conversations"("location_id");
CREATE INDEX "ai_messages_conversation_id_created_at_idx" ON "ai_messages"("conversation_id", "created_at");
ALTER TABLE "ai_conversations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ai_messages" ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE "ai_conversations" FROM anon; REVOKE ALL ON TABLE "ai_messages" FROM anon; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE "ai_conversations" FROM authenticated; REVOKE ALL ON TABLE "ai_messages" FROM authenticated; END IF;
END $$;
COMMIT;
SQL

ok()   { echo "PASS  $1"; PASS=$((PASS+1)); }
bad()  { echo "FAIL  $1"; FAIL=$((FAIL+1)); }
q()    { psql -X -q -tA -d "$1" -c "$2" 2>&1; }                 # as superuser (setup / inspection)
as()   { psql -X -q -tA -d "$1" -c "SET ROLE $2" -c "$3" 2>&1; } # as a given role
run_file() { psql -X -q -v ON_ERROR_STOP=1 -d "$1" -c "SET ROLE $OWNER" -f "$2" 2>&1; }

cleanup() {
  rm -rf "$TMP"
  dropdb --if-exists "$A" >/dev/null 2>&1; dropdb --if-exists "$B" >/dev/null 2>&1
  for r in anon authenticated "$OWNER"; do psql -X -q -d postgres -c "DROP ROLE IF EXISTS $r" >/dev/null 2>&1; done
}

for r in anon authenticated "$OWNER"; do
  if [ "$(q postgres "select 1 from pg_roles where rolname='$r'")" = "1" ]; then echo "role $r already exists; aborting"; exit 2; fi
done
for d in "$A" "$B"; do
  if [ "$(q postgres "select 1 from pg_database where datname='$d'")" = "1" ]; then echo "database $d already exists; aborting"; exit 2; fi
done
trap cleanup EXIT

q postgres "CREATE ROLE $OWNER NOLOGIN NOSUPERUSER NOBYPASSRLS; CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN;" >/dev/null

setup_db() {  # the committed schema, Supabase-style grants, RLS on, a user and an org
  local db="$1"
  createdb -O "$OWNER" "$db"
  q "$db" "GRANT USAGE ON SCHEMA public TO anon, authenticated;
           ALTER DEFAULT PRIVILEGES FOR ROLE $OWNER IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
           ALTER DEFAULT PRIVILEGES FOR ROLE $OWNER IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated;" >/dev/null
  psql -X -q -v ON_ERROR_STOP=1 -d "$db" -c "SET ROLE $OWNER" -f "$BEFORE" >/dev/null || { echo "before schema failed"; exit 1; }
  q "$db" "DO \$\$ DECLARE t text; BEGIN FOR t IN SELECT tablename FROM pg_tables WHERE schemaname='public' LOOP
             EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t); END LOOP; END \$\$;" >/dev/null
  as "$db" "$OWNER" "
    INSERT INTO users (id, \"supabaseId\", \"firstName\", \"lastName\", email, \"phoneNumber\", \"updatedAt\")
    VALUES ('u1','sb1','Ann','Lee','ann@example.com','',now()), ('u2','sb2','Bo','Kim','bo@example.com','',now());
    INSERT INTO organizations (id, name, type, owner_id) VALUES ('o1','North Clinic','clinic','u1');
    INSERT INTO locations (id, org_id, name) VALUES ('l1','o1','Main');" >/dev/null || { echo "seed failed"; exit 1; }
}

schema_matches() {  # $1 db: no difference from schema.prisma (later migrations belong to it too)
  for later in $(ls "$HERE"/*.sql | sort); do
    [[ "$later" > "$MIG" ]] && psql -X -q -v ON_ERROR_STOP=1 -d "$1" -c "SET ROLE $OWNER" -f "$later" >/dev/null
  done
  ( cd "$BACKEND" && DATABASE_URL="postgresql://$(whoami)@localhost:5432/$1" npx prisma migrate diff \
      --from-url "postgresql://$(whoami)@localhost:5432/$1" --to-schema-datamodel "$SCHEMA_NEW" --exit-code 2>&1 )
}

echo "== Database A: fresh"
setup_db "$A"
out="$(run_file "$A" "$MIG")"; [ $? -eq 0 ] && ok "migration runs on the committed schema" || bad "migration runs: $out"
out="$(run_file "$A" "$MIG")"; [ $? -eq 0 ] && ok "second run succeeds (re-runnable)" || bad "second run: $out"
out="$(schema_matches "$A")"; [ $? -eq 0 ] && ok "prisma migrate diff: no difference" || bad "schema differs: $out"
[ "$(q "$A" "select count(*) from pg_constraint where conname='ai_messages_action_id_fkey'")" = "1" ] && ok "second run didn't duplicate the action foreign key" || bad "fk count wrong"

as "$A" "$OWNER" "INSERT INTO ai_conversations (id,user_id,org_id,location_id,updated_at) VALUES ('c1','u1','o1','l1',now());
                  INSERT INTO ai_messages (id,conversation_id,role,content) VALUES ('m1','c1','user','q'),('m2','c1','assistant','a');
                  INSERT INTO ai_actions (id,conversation_id,user_id,org_id,location_id,kind,args,summary,expires_at)
                    VALUES ('x1','c1','u1','o1','l1','create_shift','{}','Create a shift',now() + interval '10 minutes');
                  UPDATE ai_messages SET action_id='x1' WHERE id='m2';" >/dev/null \
  && ok "backend role writes conversations, messages and actions" || bad "insert failed"
[ "$(as "$A" "$OWNER" "select string_agg(id, ',' order by seq) from ai_messages")" = "m1,m2" ] && ok "seq numbers new messages in insertion order" || bad "seq order"
[ "$(as "$A" "$OWNER" "select access_role || '|' || coalesce(array_length(access_scope,1),0) from ai_messages where id='m1'")" = "owner|0" ] \
  && ok "defaults: access_role owner, empty access_scope" || bad "defaults wrong"
out="$(as "$A" "$OWNER" "INSERT INTO ai_conversations (id,user_id,location_id,updated_at) VALUES ('c2','u1','l1',now())")"
echo "$out" | grep -q 'ai_conversations_scope_check' && ok "check: a location without its organization is rejected" || bad "scope check: $out"
as "$A" "$OWNER" "DELETE FROM ai_actions WHERE id='x1'" >/dev/null
[ "$(as "$A" "$OWNER" "select coalesce(action_id,'null') from ai_messages where id='m2'")" = "null" ] && ok "deleting an action keeps its message (SET NULL)" || bad "set null"
as "$A" "$OWNER" "INSERT INTO ai_actions (id,conversation_id,user_id,kind,args,summary,expires_at) VALUES ('x2','c1','u1','k','{}','s',now())" >/dev/null
as "$A" "$OWNER" "DELETE FROM users WHERE id='u1'" >/dev/null
[ "$(as "$A" "$OWNER" "select (select count(*) from ai_conversations)||'/'||(select count(*) from ai_messages)||'/'||(select count(*) from ai_actions)")" = "0/0/0" ] \
  && ok "conversations, messages and actions cascade with their user" || bad "cascade"

echo "== Row-level security and access"
for t in ai_conversations ai_messages ai_actions; do
  [ "$(q "$A" "select relrowsecurity from pg_class where oid='public.$t'::regclass")" = "t" ] && ok "RLS enabled on $t" || bad "RLS off on $t"
  [ "$(q "$A" "select count(*) from information_schema.role_table_grants where table_name='$t' and grantee in ('anon','authenticated')")" = "0" ] \
    && ok "no privileges on $t for anon/authenticated" || bad "grants remain on $t"
  for role in anon authenticated; do
    out="$(as "$A" "$role" "SELECT * FROM $t")"
    echo "$out" | grep -q "permission denied" && ok "$role: SELECT on $t denied" || bad "$role: SELECT on $t allowed: $out"
  done
done
[ "$(q "$A" "select count(*) from information_schema.role_usage_grants where object_name='ai_messages_seq_seq' and grantee in ('anon','authenticated')")" = "0" ] \
  && ok "no sequence privileges for anon/authenticated" || bad "sequence grants remain"
[ "$(q "$A" "select count(*) from information_schema.role_table_grants where table_name='organizations' and grantee='anon'")" != "0" ] \
  && ok "control: the default grant applies to other tables, so the revoke is what blocks access" || bad "control failed"

echo "== Database B: the first version already applied, with data"
setup_db "$B"
out="$(run_file "$B" "$V1")"; [ $? -eq 0 ] || { bad "first version failed: $out"; }
# Two conversations; c1's question and answer share a timestamp (one insert), c1 has a later exchange.
as "$B" "$OWNER" "
  INSERT INTO ai_conversations (id,user_id,org_id,location_id,updated_at) VALUES ('c1','u1','o1','l1',now()), ('c2','u2',NULL,NULL,now());
  INSERT INTO ai_messages (id,conversation_id,role,content,created_at) VALUES
    ('z-answer','c1','assistant','a1','2026-12-20 10:00:00'),
    ('a-question','c1','user','q1','2026-12-20 10:00:00'),
    ('q2','c1','user','q2','2026-12-20 10:05:00'),
    ('a2','c1','assistant','a2','2026-12-20 10:05:01'),
    ('g1','c2','user','hello','2026-12-19 09:00:00'),
    ('g2','c2','assistant','hi','2026-12-19 09:00:00');" >/dev/null || bad "legacy seed failed"
before="$(q "$B" "select md5(string_agg(id||role||content||created_at::text||conversation_id, '|' order by id)) from ai_messages")"
counts="$(q "$B" "select (select count(*) from ai_conversations)||'/'||(select count(*) from ai_messages)")"

out="$(run_file "$B" "$MIG")"; [ $? -eq 0 ] && ok "migration runs over the first version" || bad "upgrade failed: $out"
[ "$(q "$B" "select md5(string_agg(id||role||content||created_at::text||conversation_id, '|' order by id)) from ai_messages")" = "$before" ] \
  && ok "existing messages unchanged (id, role, content, time, conversation)" || bad "messages changed"
[ "$(q "$B" "select (select count(*) from ai_conversations)||'/'||(select count(*) from ai_messages)")" = "$counts" ] && ok "row counts unchanged ($counts conversations/messages)" || bad "counts changed"
[ "$(q "$B" "select string_agg(id, ',' order by seq) from ai_messages where conversation_id='c1'")" = "a-question,z-answer,q2,a2" ] \
  && ok "seq backfilled in written order, question before its same-time answer" || bad "backfill order: $(q "$B" "select string_agg(id, ',' order by seq) from ai_messages where conversation_id='c1'")"
[ "$(q "$B" "select count(distinct seq)=count(*) and min(seq)=1 from ai_messages")" = "t" ] && ok "seq values are unique" || bad "seq not unique"
[ "$(q "$B" "select count(*) from ai_messages where access_role <> 'owner' or access_scope <> '{}'")" = "0" ] \
  && ok "old messages get the most restrictive access (owner) and an empty scope" || bad "access backfill"
as "$B" "$OWNER" "INSERT INTO ai_messages (id,conversation_id,role,content) VALUES ('new','c1','user','q3')" >/dev/null
[ "$(q "$B" "select seq > (select max(seq) from ai_messages where id <> 'new') from ai_messages where id='new'")" = "t" ] \
  && ok "the next message numbers after the backfilled ones" || bad "sequence not advanced"
[ "$(q "$B" "select to_regclass('public.ai_messages_conversation_id_created_at_idx') is null")" = "t" ] && ok "old created_at index dropped" || bad "old index remains"
seq_before="$(q "$B" "select string_agg(id||':'||seq, ',' order by id) from ai_messages")"
out="$(run_file "$B" "$MIG")"; [ $? -eq 0 ] && ok "second run succeeds" || bad "second run: $out"
[ "$(q "$B" "select string_agg(id||':'||seq, ',' order by id) from ai_messages")" = "$seq_before" ] && ok "second run renumbers nothing" || bad "second run changed seq"
out="$(schema_matches "$B")"; [ $? -eq 0 ] && ok "prisma migrate diff after upgrade: no difference" || bad "schema differs after upgrade: $out"
for role in anon authenticated; do
  out="$(as "$B" "$role" "SELECT * FROM ai_actions")"
  echo "$out" | grep -q "permission denied" && ok "$role: ai_actions denied after upgrade" || bad "$role: ai_actions allowed: $out"
done

echo
echo "Result: $PASS passed, $FAIL failed"
[ $FAIL -eq 0 ]
