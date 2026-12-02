#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LIVE_DB_URL=$(grep "^DATABASE_URL=" "$ROOT/backend/.env" | head -n1 | cut -d= -f2- | tr -d "\"'\r" | sed "s/?schema=public//")
DEV_DB_URL=$(echo "$LIVE_DB_URL" | sed "s/\/elitedental\([?\"']\|$\)/\/elitedental_dev\1/")
echo "$DEV_DB_URL" | grep -q "elitedental_dev"
DUMP="/tmp/elitedental_dev_refresh.dump"
pg_dump -Fc --no-owner --no-acl -d "$LIVE_DB_URL" -f "$DUMP"
psql "$LIVE_DB_URL" -c "DROP DATABASE IF EXISTS elitedental_dev;" </dev/null
psql "$LIVE_DB_URL" -c "CREATE DATABASE elitedental_dev;" </dev/null
pg_restore --no-owner --no-acl -d "$DEV_DB_URL" "$DUMP" </dev/null
rm -f "$DUMP"
echo "DEV_DB_REFRESHED: elitedental_dev"
