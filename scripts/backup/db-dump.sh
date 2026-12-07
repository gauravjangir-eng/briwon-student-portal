#!/usr/bin/env bash
# Briwon Academy · READ-ONLY logical backup of the Supabase database.
#
# Takes three files (roles, schema, data) with the Supabase CLI. It only READS
# the database; it never changes, deletes or restores anything.
#
# Usage (from the project folder, Docker running):
#   export SUPABASE_DB_URL='postgresql://postgres.<ref>:<password>@<pooler-host>:5432/postgres'
#   bash scripts/backup/db-dump.sh            # writes backups/db-YYYYMMDD-HHMM/
#
# Get the URL from Supabase → Connect → "Session pooler". Never commit it,
# never paste it into chat. The backups/ folder is git-ignored: move the files
# to encrypted storage (they contain student personal data).
set -euo pipefail
: "${SUPABASE_DB_URL:?Set SUPABASE_DB_URL first (see the comment at the top of this file).}"
OUT="${1:-backups/db-$(date +%Y%m%d-%H%M)}"
mkdir -p "$OUT"
echo "Backing up to $OUT (read-only) ..."
npx supabase db dump --remote="$SUPABASE_DB_URL" --role-only -f "$OUT/roles.sql"
npx supabase db dump --remote="$SUPABASE_DB_URL" -f "$OUT/schema.sql"
npx supabase db dump --remote="$SUPABASE_DB_URL" --data-only --use-copy -f "$OUT/data.sql"
( cd "$OUT" && sha256sum roles.sql schema.sql data.sql > SHA256SUMS )
echo "Done:"; ls -lh "$OUT"
echo "Check: schema.sql should mention 'create table' for students, fees, certificates; data.sql should contain 'COPY "public"."students"'."
