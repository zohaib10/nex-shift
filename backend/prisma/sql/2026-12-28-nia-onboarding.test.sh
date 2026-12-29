#!/usr/bin/env bash
# Tests 2026-12-28-nia-onboarding.sql on a throwaway local database
# (rosta_migtest_nia) built from the schema before Nia's onboarding (commit
# e258a65) plus the earlier migrations. Never touches `rosta` or a remote
# database. Run from backend/:  bash prisma/sql/2026-12-28-nia-onboarding.test.sh
set -uo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
BACKEND="$(cd "$HERE/../.." && pwd)"
MIG="$HERE/2026-12-28-nia-onboarding.sql"
SCHEMA_NEW="$BACKEND/prisma/schema.prisma"
BASE_COMMIT=e258a65
TMP="$(mktemp -d)"
DB=rosta_migtest_nia
PASS=0; FAIL=0
ok()  { echo "PASS  $1"; PASS=$((PASS+1)); }
bad() { echo "FAIL  $1"; FAIL=$((FAIL+1)); }
q()   { psql -X -q -tA -d "$DB" -c "$1" 2>&1; }
run() { psql -X -q -v ON_ERROR_STOP=1 -d "$DB" -f "$1" 2>&1; }

if [ "$(psql -X -tA -d postgres -c "select 1 from pg_database where datname='$DB'")" = "1" ]; then echo "database $DB already exists; aborting"; exit 2; fi
trap 'rm -rf "$TMP"; dropdb --if-exists "$DB" >/dev/null 2>&1' EXIT

git -C "$BACKEND" show "$BASE_COMMIT:backend/prisma/schema.prisma" > "$TMP/before.prisma" || exit 2
( cd "$BACKEND" && DATABASE_URL="postgresql://unused@localhost:1/unused" \
  npx prisma migrate diff --from-empty --to-schema-datamodel "$TMP/before.prisma" --script > "$TMP/before.sql" 2>/dev/null ) || exit 2
createdb "$DB"
run "$TMP/before.sql" >/dev/null || { echo "before schema failed"; exit 1; }
for earlier in $(ls "$HERE"/*.sql | sort); do
  [[ "$earlier" < "$MIG" ]] && [[ "$earlier" > "$HERE/2026-12-17" ]] && run "$earlier" >/dev/null
done
q "INSERT INTO users (id, \"supabaseId\", \"firstName\", \"lastName\", email, \"phoneNumber\", \"updatedAt\") VALUES ('u1','sb1','Ann','Lee','ann@example.com','',now())" >/dev/null
before="$(q "SELECT md5(to_jsonb(u)::text) FROM users u WHERE id='u1'")"

out="$(run "$MIG")"; [ $? -eq 0 ] && ok "migration runs" || bad "migration: $out"
out="$(run "$MIG")"; [ $? -eq 0 ] && ok "second run succeeds (re-runnable)" || bad "second run: $out"
[ "$(q "SELECT md5((to_jsonb(u) - 'niaOnboarding')::text) FROM users u WHERE id='u1'")" = "$before" ] && ok "existing user unchanged" || bad "user changed"
[ "$(q "SELECT \"niaOnboarding\" IS NULL FROM users WHERE id='u1'")" = "t" ] && ok "existing users start at null (welcome not answered)" || bad "not null"
q "UPDATE users SET \"niaOnboarding\"='join' WHERE id='u1'" >/dev/null
[ "$(q "SELECT \"niaOnboarding\" FROM users WHERE id='u1'")" = "join" ] && ok "accepts an allowed value" || bad "allowed value"
out="$(q "UPDATE users SET \"niaOnboarding\"='owner' WHERE id='u1'")"
echo "$out" | grep -q users_nia_onboarding_check && ok "check: rejects other values" || bad "check not enforced: $out"
[ "$(q "select count(*) from pg_constraint where conname='users_nia_onboarding_check'")" = "1" ] && ok "constraint not duplicated" || bad "constraint count"
for later in $(ls "$HERE"/*.sql | sort); do [[ "$later" > "$MIG" ]] && run "$later" >/dev/null; done
out="$(cd "$BACKEND" && DATABASE_URL="postgresql://$(whoami)@localhost:5432/$DB" npx prisma migrate diff --from-url "postgresql://$(whoami)@localhost:5432/$DB" --to-schema-datamodel "$SCHEMA_NEW" --exit-code 2>&1)"
[ $? -eq 0 ] && ok "prisma migrate diff: no difference" || bad "schema differs: $out"

echo; echo "Result: $PASS passed, $FAIL failed"
[ $FAIL -eq 0 ]
