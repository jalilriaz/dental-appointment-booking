#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BACKUP_DIR="$HOME/elitedental_backups"
DAILY_DIR="$BACKUP_DIR/daily"
WEEKLY_DIR="$BACKUP_DIR/weekly"
UPLOADS_DIR="$HOME/elitedental-uploads"
LOG_FILE="$BACKUP_DIR/backup.log"
mkdir -p "$DAILY_DIR" "$WEEKLY_DIR" "$UPLOADS_DIR"

log() { echo "[$(date -Is)] $*" | tee -a "$LOG_FILE"; }
trap 'log "ERROR: Backup failed at line $LINENO"; exit 1' ERR

LIVE_DB_URL=$(grep "^DATABASE_URL=" "$ROOT/backend/.env" | head -n1 | cut -d= -f2- | tr -d "\"'\r" | sed "s/?schema=public//")
STAMP=$(date +%Y%m%d_%H%M%S)
DUMP="$DAILY_DIR/elitedental_${STAMP}.dump"
UPLOADS_TAR="$DAILY_DIR/uploads_${STAMP}.tar.gz"

pg_dump -Fc --no-owner --no-acl -d "$LIVE_DB_URL" -f "$DUMP"
tar -czf "$UPLOADS_TAR" -C "$UPLOADS_DIR" .
log "BACKUP_OK: dump=$(basename "$DUMP") size=$(ls -lh "$DUMP" | awk '{print $5}') uploads=$(basename "$UPLOADS_TAR")"

# Weekly snapshot on Sundays (or if weekly dir is empty)
if [ "$(date +%u)" -eq 7 ] || [ -z "$(ls -A "$WEEKLY_DIR" 2>/dev/null)" ]; then
  cp "$DUMP" "$WEEKLY_DIR/"
  cp "$UPLOADS_TAR" "$WEEKLY_DIR/"
fi

# Retention: 14 daily, 8 weekly
ls -1t "$DAILY_DIR"/elitedental_*.dump 2>/dev/null | tail -n +15 | xargs -r rm -f
ls -1t "$DAILY_DIR"/uploads_*.tar.gz 2>/dev/null | tail -n +15 | xargs -r rm -f
ls -1t "$WEEKLY_DIR"/elitedental_*.dump 2>/dev/null | tail -n +9 | xargs -r rm -f
ls -1t "$WEEKLY_DIR"/uploads_*.tar.gz 2>/dev/null | tail -n +9 | xargs -r rm -f

# Off-site encrypted upload (enable once rclone crypt remote 'elitedental-crypt:' is configured)
# rclone copy "$DUMP" elitedental-crypt:daily/ --log-file="$LOG_FILE"
# rclone copy "$UPLOADS_TAR" elitedental-crypt:daily/ --log-file="$LOG_FILE"
