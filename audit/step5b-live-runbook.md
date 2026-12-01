# Step 5B-1 Live Deployment Runbook (~10–15 min maintenance window)

## 1. Announce, Pause n8n, & Stop Live App (~2 min)
- **n8n**: In n8n UI, toggle active workflows (WhatsApp booking / daily reminders) to **Inactive**.
- **Stop live processes** (`frontend`: `next dev --webpack` on `:3000` in `frontend/`; `backend`: `tsx watch src/index.ts` on `:4000` in `backend/`):
  ```bash
  lsof -ti :3000 -ti :4000 | xargs -r kill
  ```

## 2. Fresh Backup & Second Copy (~1 min)
Strip `?schema=public` while preserving `?host=/var/run/postgresql`:
```bash
LIVE_DB_URL=$(grep "^DATABASE_URL=" backend/.env | head -n1 | cut -d= -f2- | tr -d "\"'\r" | sed "s/?schema=public//")
mkdir -p ~/elitedental_backups /tmp/elitedental_backup_copy
DUMP=~/elitedental_backups/elitedental_live_$(date +%Y%m%d_%H%M%S).dump
pg_dump -Fc --no-owner --no-acl -d "$LIVE_DB_URL" -f "$DUMP"
cp "$DUMP" /tmp/elitedental_backup_copy/
ls -lh "$DUMP"   # expect ~114K+
```

## 3. Scratch Restore Check (~1 min)
```bash
REH_DB_URL=$(echo "$LIVE_DB_URL" | sed "s/\/elitedental\([?\"']\|$\)/\/elitedental_rehearsal\1/")
psql "$LIVE_DB_URL" -c "DROP DATABASE IF EXISTS elitedental_rehearsal;" </dev/null
psql "$LIVE_DB_URL" -c "CREATE DATABASE elitedental_rehearsal;" </dev/null
pg_restore --no-owner --no-acl -d "$REH_DB_URL" "$DUMP" </dev/null
```

## 4. Git State, Tag, & Prisma Generate (~1 min)
```bash
git tag pre-step5b-live HEAD
git checkout step5b-1-ready
(cd backend && npx prisma generate)
```

## 5. Apply Migration (~1 sec; rehearsed 96–194 ms)
```bash
psql "$LIVE_DB_URL" -v ON_ERROR_STOP=1 -1 -f backend/prisma/migrations/20261201150000_step5b_doctor_scoped_booking/migration.sql </dev/null
```

## 6. Start New Code (~2 min)
```bash
(cd backend && DISABLE_EXTERNAL_NOTIFICATIONS=1 npm run dev &)
(cd frontend && npm run dev &)
```

## 7. Smoke Tests (~3 min)
- DB checks: `psql "$LIVE_DB_URL" -tAc "SELECT COUNT(*) FROM \"Appointment\" WHERE \"doctorId\" IS NULL;"` → `0`; `SELECT conname FROM pg_constraint WHERE conrelid='\"Appointment\"'::regclass AND contype='x';` → `Appointment_no_overlap_per_doctor` (and `Appointment_no_overlap_active` absent).
- Owner login (`POST /api/auth/login` → `200`, `/doctor` → `200`), Staff login (`200`).
- `GET /api/appointments/availability?date=<next-working-day>` → `200` with `slots[]`.
- `POST /api/bot/check-availability` → `200` with `isAvailable: true`.
- Test walk-in booking (`POST /api/admin/walk-in`, notifications & Calendar disabled) → `201` with non-null `doctorId`; delete only that test `Appointment` row (`DELETE FROM "Appointment" WHERE id = '<id>';` — never delete `AuditLog`).
- Restart backend without `DISABLE_EXTERNAL_NOTIFICATIONS=1` and re-activate n8n workflows.

## 8. Rollback (if any check fails, ~2 min)
```bash
lsof -ti :3000 -ti :4000 | xargs -r kill
psql "$LIVE_DB_URL" -v ON_ERROR_STOP=1 -f audit/step5b-rollback.sql </dev/null
git checkout pre-step5b-live
(cd backend && npx prisma generate && npm run dev &)
(cd frontend && npm run dev &)
```
