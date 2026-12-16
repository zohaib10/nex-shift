#!/usr/bin/env bash
# Tests 2026-12-14-account-deletion.sql on two throwaway local databases
# (rosta_migtest_a, rosta_migtest_b), starting from the schema before the
# feature (commit 31e5f97). Never touches `rosta` or any remote database.
# Emulates Supabase: tables owned by a non-superuser role (as `postgres` is
# there), and anon/authenticated roles with Supabase's default table grants.
# It creates the roles anon, authenticated and mig_test_backend on the local
# server (refusing if they already exist) and drops them, and the databases,
# when it finishes.
#
# Run from backend/:  bash prisma/sql/2026-12-14-account-deletion.test.sh
set -uo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
BACKEND="$(cd "$HERE/../.." && pwd)"
MIG="$HERE/2026-12-14-account-deletion.sql"
SCHEMA_NEW="$BACKEND/prisma/schema.prisma"
BASE_COMMIT=31e5f97            # the last commit before account deletion
TMP="$(mktemp -d)"
BEFORE="$TMP/before.sql"
git -C "$BACKEND" show "$BASE_COMMIT:backend/prisma/schema.prisma" > "$TMP/schema.before.prisma" || exit 2
( cd "$BACKEND" && DATABASE_URL="postgresql://unused@localhost:1/unused" \
  npx prisma migrate diff --from-empty --to-schema-datamodel "$TMP/schema.before.prisma" --script > "$BEFORE" 2>/dev/null ) || exit 2
A=rosta_migtest_a
B=rosta_migtest_b
OWNER=mig_test_backend
PASS=0; FAIL=0

ok()   { echo "PASS  $1"; PASS=$((PASS+1)); }
bad()  { echo "FAIL  $1"; FAIL=$((FAIL+1)); }
q()    { psql -X -q -tA -d "$1" -c "$2" 2>&1; }                 # as superuser (setup / inspection)
as()   { psql -X -q -tA -d "$1" -c "SET ROLE $2" -c "$3" 2>&1; } # as a given role
run_mig() { psql -X -q -v ON_ERROR_STOP=1 -d "$1" -c "SET ROLE $OWNER" -f "$MIG" 2>&1; }

cleanup() {
  rm -rf "$TMP"
  dropdb --if-exists "$A" >/dev/null 2>&1; dropdb --if-exists "$B" >/dev/null 2>&1
  for r in anon authenticated "$OWNER"; do psql -X -q -d postgres -c "DROP ROLE IF EXISTS $r" >/dev/null 2>&1; done
}

# Refuse to run if these names are already in use: we create and drop them.
for r in anon authenticated "$OWNER"; do
  if [ "$(q postgres "select 1 from pg_roles where rolname='$r'")" = "1" ]; then echo "role $r already exists; aborting"; exit 2; fi
done
for d in "$A" "$B"; do
  if [ "$(q postgres "select 1 from pg_database where datname='$d'")" = "1" ]; then echo "database $d already exists; aborting"; exit 2; fi
done
trap cleanup EXIT

q postgres "CREATE ROLE $OWNER NOLOGIN NOSUPERUSER NOBYPASSRLS; CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN;" >/dev/null

setup_db() {  # fresh db with the committed schema, Supabase-style grants, RLS on, seed data
  local db="$1"
  createdb -O "$OWNER" "$db"
  q "$db" "GRANT USAGE ON SCHEMA public TO anon, authenticated;
           ALTER DEFAULT PRIVILEGES FOR ROLE $OWNER IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;" >/dev/null
  psql -X -q -v ON_ERROR_STOP=1 -d "$db" -c "SET ROLE $OWNER" -f "$BEFORE" >/dev/null || { echo "before schema failed"; exit 1; }
  # Production has RLS on every table.
  q "$db" "DO \$\$ DECLARE t text; BEGIN FOR t IN SELECT tablename FROM pg_tables WHERE schemaname='public' LOOP
             EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t); END LOOP; END \$\$;" >/dev/null
  as "$db" "$OWNER" "
    INSERT INTO users (id, \"supabaseId\", \"firstName\", \"lastName\", email, \"phoneNumber\", \"emailVerified\", \"hiddenDashboardCards\", \"updatedAt\")
    VALUES ('u1','sb1','Ann','Lee','ann@example.com','555-0101',true,'{coverage}', '2026-01-02 03:04:05.678'),
           ('u2','sb2','Bo','Kim','bo@example.com','',true,'{}', '2026-02-03 04:05:06.789'),
           ('u3','sb3','Cy','Diaz','cy@example.com','555-0103',false,'{}', '2026-03-04 05:06:07.891');
    INSERT INTO organizations (id, name, type, owner_id) VALUES ('o1','North Clinic','clinic','u1');
    INSERT INTO org_members (id, org_id, user_id, role) VALUES ('m1','o1','u1','owner'),('m2','o1','u2','admin');" >/dev/null
}

snapshot() {  # every pre-existing column of every user, plus row counts
  q "$1" "SELECT md5(string_agg((to_jsonb(u) - 'authDeletedAt')::text, '|' ORDER BY id)) FROM users u" ;
}

echo "== Database A: migrate an existing database"
setup_db "$A"
before_snap="$(snapshot "$A")"
before_counts="$(q "$A" "select (select count(*) from users)||'/'||(select count(*) from organizations)||'/'||(select count(*) from org_members)")"

out="$(run_mig "$A")"; [ $? -eq 0 ] && ok "migration runs on the committed schema" || bad "migration runs: $out"

[ "$(snapshot "$A")" = "$before_snap" ] && ok "existing user rows unchanged (all old columns, byte for byte)" || bad "user rows changed"
[ "$(q "$A" "select (select count(*) from users)||'/'||(select count(*) from organizations)||'/'||(select count(*) from org_members)")" = "$before_counts" ] \
  && ok "row counts unchanged ($before_counts users/orgs/members)" || bad "row counts changed"
[ "$(q "$A" "select count(*) from users where \"authDeletedAt\" is not null")" = "0" ] && ok "new column is NULL for every existing user" || bad "authDeletedAt not null somewhere"

out="$(run_mig "$A")"; [ $? -eq 0 ] && ok "second run succeeds (re-runnable)" || bad "second run: $out"
[ "$(snapshot "$A")" = "$before_snap" ] && ok "second run changed nothing" || bad "second run changed users"
[ "$(q "$A" "select count(*) from pg_constraint where conname='apple_credentials_user_id_fkey'")" = "1" ] && ok "second run didn't duplicate the foreign key" || bad "foreign key count wrong"

echo "== Constraints"
as "$A" "$OWNER" "INSERT INTO apple_credentials (id,user_id,apple_sub,refresh_token,updated_at) VALUES ('c1','u1','apple-1','v1:enc',now())" >/dev/null \
  && ok "owner role can insert a credential" || bad "insert failed"
out="$(as "$A" "$OWNER" "INSERT INTO apple_credentials (id,user_id,apple_sub,refresh_token,updated_at) VALUES ('c2','u1','apple-1','v1:enc',now())")"
echo "$out" | grep -q 'apple_credentials_user_id_key' && ok "unique: a second credential for the same user is rejected" || bad "unique not enforced: $out"
out="$(as "$A" "$OWNER" "INSERT INTO apple_credentials (id,user_id,apple_sub,refresh_token,updated_at) VALUES ('c3','nobody','x','v1:enc',now())")"
echo "$out" | grep -q 'apple_credentials_user_id_fkey' && ok "foreign key: a credential for a missing user is rejected" || bad "fk not enforced: $out"
out="$(as "$A" "$OWNER" "INSERT INTO apple_credentials (id,user_id,apple_sub,refresh_token) VALUES ('c4','u2','x','v1:enc')")"
echo "$out" | grep -qi 'null value in column "updated_at"' && ok "updated_at is required (Prisma sets it)" || bad "updated_at not required: $out"
[ "$(as "$A" "$OWNER" "select created_at is not null from apple_credentials where id='c1'")" = "t" ] && ok "created_at defaults to now" || bad "created_at default"
as "$A" "$OWNER" "UPDATE users SET id='u1-renamed' WHERE id='u1'" >/dev/null
[ "$(as "$A" "$OWNER" "select user_id from apple_credentials where id='c1'")" = "u1-renamed" ] && ok "ON UPDATE CASCADE follows a user id change" || bad "update cascade"
as "$A" "$OWNER" "UPDATE users SET id='u1' WHERE id='u1-renamed'" >/dev/null
as "$A" "$OWNER" "INSERT INTO users (id,\"supabaseId\",\"firstName\",\"lastName\",email,\"phoneNumber\",\"updatedAt\") VALUES ('u9','sb9','X','Y','x@example.com','',now());
                  INSERT INTO apple_credentials (id,user_id,apple_sub,refresh_token,updated_at) VALUES ('c9','u9','a9','v1:enc',now());
                  DELETE FROM users WHERE id='u9';" >/dev/null
[ "$(as "$A" "$OWNER" "select count(*) from apple_credentials where id='c9'")" = "0" ] && ok "ON DELETE CASCADE removes the credential with its user" || bad "delete cascade"

echo "== Row-level security and access"
[ "$(q "$A" "select relrowsecurity from pg_class where oid='public.apple_credentials'::regclass")" = "t" ] && ok "RLS enabled on apple_credentials" || bad "RLS off"
[ "$(q "$A" "select count(*) from information_schema.role_table_grants where table_name='apple_credentials' and grantee in ('anon','authenticated')")" = "0" ] \
  && ok "no table privileges for anon/authenticated (Supabase's default grant was revoked)" || bad "grants remain"
[ "$(q "$A" "select count(*) from information_schema.role_table_grants where table_name='organizations' and grantee='anon'")" != "0" ] \
  && ok "control: the default grant does apply to other tables, so the revoke is what blocks access" || bad "control failed: default grants not emulated"
for role in anon authenticated; do
  for stmt in "SELECT * FROM apple_credentials" "INSERT INTO apple_credentials (id,user_id,apple_sub,refresh_token,updated_at) VALUES ('z','u2','z','z',now())" "UPDATE apple_credentials SET apple_sub='z'" "DELETE FROM apple_credentials"; do
    out="$(as "$A" "$role" "$stmt")"
    echo "$out" | grep -q "permission denied" && ok "$role: ${stmt%% *} denied" || bad "$role: ${stmt%% *} allowed: $out"
  done
done
[ "$(as "$A" "$OWNER" "select count(*) from apple_credentials")" = "1" ] && ok "backend (owning) role reads through RLS" || bad "owner read"
as "$A" "$OWNER" "UPDATE apple_credentials SET apple_sub='apple-2', updated_at=now() WHERE id='c1'; DELETE FROM apple_credentials WHERE id='c1';" >/dev/null
[ "$(as "$A" "$OWNER" "select count(*) from apple_credentials")" = "0" ] && ok "backend role updates and deletes" || bad "owner write"
[ "$(as "$A" "$OWNER" "select rolsuper or rolbypassrls from pg_roles where rolname=current_user")" = "f" ] && ok "(backend role is not superuser and has no BYPASSRLS: the test is meaningful)" || bad "owner role too powerful"

echo "== Schema matches backend/prisma/schema.prisma"
# Later migrations belong to the current schema too: apply them before comparing.
for later in $(ls "$HERE"/*.sql | sort); do
  [[ "$later" > "$MIG" ]] && psql -X -q -v ON_ERROR_STOP=1 -d "$A" -c "SET ROLE $OWNER" -f "$later" >/dev/null
done
out="$(cd "$(dirname "$SCHEMA_NEW")/.." && DATABASE_URL="postgresql://$(whoami)@localhost:5432/$A" npx prisma migrate diff --from-url "postgresql://$(whoami)@localhost:5432/$A" --to-schema-datamodel "$SCHEMA_NEW" --exit-code 2>&1)"
code=$?
[ $code -eq 0 ] && ok "prisma migrate diff: no difference" || bad "schema differs (exit $code): $out"

echo "== Database B: abort when a user already has deletedAt"
setup_db "$B"
q "$B" "UPDATE users SET \"deletedAt\" = now() WHERE id='u3'" >/dev/null
b_snap="$(q "$B" "SELECT md5(string_agg(to_jsonb(u)::text, '|' ORDER BY id)) FROM users u")"
out="$(run_mig "$B")"; code=$?
[ $code -ne 0 ] && echo "$out" | grep -q 'Aborting: 1 user(s)' && ok "migration aborts: \"$(echo "$out" | grep -o 'Aborting[^.]*')\"" || bad "did not abort (exit $code): $out"
[ "$(q "$B" "select count(*) from information_schema.columns where table_name='users' and column_name='authDeletedAt'")" = "0" ] && ok "abort left no column behind" || bad "column created despite abort"
[ "$(q "$B" "select to_regclass('public.apple_credentials') is null")" = "t" ] && ok "abort left no table behind" || bad "table created despite abort"
[ "$(q "$B" "SELECT md5(string_agg(to_jsonb(u)::text, '|' ORDER BY id)) FROM users u")" = "$b_snap" ] && ok "abort left user rows unchanged" || bad "abort changed users"

echo
echo "Result: $PASS passed, $FAIL failed"
[ $FAIL -eq 0 ]
