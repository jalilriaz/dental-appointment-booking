# Live Migration Reconcile Runbook (~5 min)

1. **Fresh Backup (~1 min)**:
   ```bash
   LIVE_DB_URL=$(grep "^DATABASE_URL=" backend/.env | head -n1 | cut -d= -f2- | tr -d "\"'\r" | sed "s/?schema=public//")
   mkdir -p ~/elitedental_backups
   DUMP=~/elitedental_backups/elitedental_pre_reconcile_$(date +%Y%m%d_%H%M%S).dump
   pg_dump -Fc --no-owner --no-acl -d "$LIVE_DB_URL" -f "$DUMP"
   ls -lh "$DUMP"
   ```

2. **Restore-Check into Scratch DB (~1 min)**:
   ```bash
   REH_DB_URL=$(echo "$LIVE_DB_URL" | sed "s/\/elitedental\([?\"']\|$\)/\/elitedental_rehearsal\1/")
   psql "$LIVE_DB_URL" -c "DROP DATABASE IF EXISTS elitedental_rehearsal;" </dev/null
   psql "$LIVE_DB_URL" -c "CREATE DATABASE elitedental_rehearsal;" </dev/null
   pg_restore --no-owner --no-acl -d "$REH_DB_URL" "$DUMP" </dev/null
   ```

3. **Copy-Off-Machine Pause**: Copy `$DUMP` to a second machine/location before proceeding.

4. **Resolve Already-Applied Migrations (~2 sec)**:
   ```bash
   (cd backend && npx prisma migrate resolve --applied 20261201150000_step5b_doctor_scoped_booking)
   (cd backend && npx prisma migrate resolve --applied 20261201190000_slot_packing_enabled)
   ```

5. **Apply Drift Migration, Generate, & Verify (~4 sec)**:
   ```bash
   (cd backend && npx prisma migrate deploy)
   (cd backend && npx prisma generate)
   (cd backend && npx prisma migrate status)   # expect: Database schema is up to date!
   (cd backend && npx prisma migrate diff --from-url "$LIVE_DB_URL" --to-schema-datamodel prisma/schema.prisma --script)   # expect: empty
   ```

6. **Smoke Tests (~2 min, `DISABLE_EXTERNAL_NOTIFICATIONS=1`, Calendar ENABLED)**:
   - Owner login (`/doctor` → `200`), Staff login (`/staff` → `200`), Settings page (`/admin/settings` → `200`).
   - `GET /api/appointments/availability?date=<next-working-day>` (public & staff) → `200`.
   - `POST /api/bot/check-availability` → `200`.
   - `GET /api/doctors/bookable` → `200` (`count: 1`, `isMultiDoctor: false`, no `operatory`).
   - One test booking on a **FUTURE** date (`POST /api/admin/walk-in`) with notifications disabled & Calendar enabled → `201` with `googleEventId`; confirm event in owner's calendar, then delete the test `Appointment` row (`DELETE FROM "Appointment" WHERE id = '<id>';`, never audit rows) and delete the calendar event.

7. **Rollback (if needed, ~1 min)**:
   ```bash
   psql "$LIVE_DB_URL" -v ON_ERROR_STOP=1 -f audit/drift-rollback.sql </dev/null
   ```
