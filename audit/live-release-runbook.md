# Live Release & Cutover Runbook (~3–5 min downtime)

## 1. Normal Release
1. Tag release: `git tag vYYYYMMDD-N`
2. Fresh backup + off-machine copy: `./scripts/backup-live.sh` (pause until copied off-machine).
3. Update live worktree:
   ```bash
   git -C ~/elitedental-live fetch --tags && git -C ~/elitedental-live checkout <tag>
   (cd ~/elitedental-live/backend && npx prisma migrate deploy && npx prisma generate && npm run build)
   (cd ~/elitedental-live/frontend && npm run build)
   ```
4. Restart managed services:
   ```bash
   systemctl --user restart elitedental-backend elitedental-frontend
   ```
5. Smoke tests: `GET /api/health`, `GET /api/doctors/bookable`, `GET /api/appointments/availability`, owner/staff login.
6. **Rollback (1 command)**:
   ```bash
   git -C ~/elitedental-live checkout <prev-tag> && (cd ~/elitedental-live/backend && npm run build) && (cd ~/elitedental-live/frontend && npm run build) && systemctl --user restart elitedental-backend elitedental-frontend
   ```

## 2. Cutover from Dev Servers to Managed Production (`:3000` / `:4000`)
- n8n requires **no changes** (ports `:4000` / `:3000` and `host.docker.internal:4000` stay identical).
- Stop dev watchers (`lsof -ti :3000 -ti :4000 | xargs -r kill`), enable & start `elitedental-backend` (`:4000`) and `elitedental-frontend` (`:3000`) `systemd --user` units, verify `GET /api/health`.

## 3. Receptionist "App Is Down" Guide
1. Refresh the browser (`Ctrl+R`).
2. Check clinic Wi-Fi / LAN connection.
3. Open terminal and run: `systemctl --user restart elitedental-backend elitedental-frontend`
4. Wait 10 seconds and refresh; if still down, call clinic IT support.
