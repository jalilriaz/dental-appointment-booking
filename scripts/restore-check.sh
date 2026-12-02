#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BACKUP_DIR="$HOME/elitedental_backups"
LATEST=$(ls -1t "$BACKUP_DIR"/daily/elitedental_*.dump "$BACKUP_DIR"/elitedental_*.dump 2>/dev/null | head -n1)
[ -n "$LATEST" ] || { echo "NO_DUMP_FOUND"; exit 1; }

LIVE_DB_URL=$(grep "^DATABASE_URL=" "$ROOT/backend/.env" | head -n1 | cut -d= -f2- | tr -d "\"'\r" | sed "s/?schema=public//")
REH_DB_URL=$(echo "$LIVE_DB_URL" | sed "s/\/elitedental\([?\"']\|$\)/\/elitedental_rehearsal\1/")

psql "$LIVE_DB_URL" -c "DROP DATABASE IF EXISTS elitedental_rehearsal;" </dev/null
psql "$LIVE_DB_URL" -c "CREATE DATABASE elitedental_rehearsal;" </dev/null
pg_restore --no-owner --no-acl -d "$REH_DB_URL" "$LATEST" </dev/null

echo "RESTORE_CHECK_DUMP=$(basename "$LATEST")"
for tbl in "\"User\"" "\"Doctor\"" "\"Appointment\"" "\"Payment\"" "\"PatientTreatment\"" "\"ClinicalNote\"" "\"AuditLog\""; do
  CNT=$(psql "$REH_DB_URL" -tAc "SELECT COUNT(*) FROM $tbl;" </dev/null)
  echo "  $tbl: $CNT"
done
echo "  uploads_files: $(find "$HOME/elitedental-uploads" -type f 2>/dev/null | wc -l)"
