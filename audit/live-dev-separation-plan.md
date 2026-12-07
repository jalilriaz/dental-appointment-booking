# Live vs. Development Separation Plan (Updated)

## 1. Current Inventory & Stored File Paths (Read-Only)
- **Live**: `backend` on `:4000`, `frontend` on `:3000`, `elitedental` DB via `?host=/var/run/postgresql&schema=public`, n8n in Docker calling `http://host.docker.internal:4000/api/bot/*`.
- **Stored file paths in live DB**: `PatientFile`: `0`, `ConsentForm(signatureData)`: `0`, `BeforeAfterPhoto`: `0`, `Doctor(image)`: `1` (`/uploads/treatments/1796018872385-doctor_sheiryaar.webp`).

## 2. Live vs. Dev Isolation & Secrets
- **Live**: `/opt/elitedental-live` (`git worktree` on release tag), `systemd` (`elitedental-backend` `:4000`, `elitedental-frontend` `:3000`), `/etc/elitedental/*.env` (`chmod 600`).
- **Dev**: `elitedental_dev` DB, `:4100` / `:3100`, duplicate n8n workflow pointing at `:4100` with test/no WhatsApp credentials.
- **Secrets that MUST differ**: `DATABASE_URL`, `JWT_SECRET_KEY`, `N8N_SECRET_KEY`, `N8N_WEBHOOK_URL`, `N8N_BOOKING_WEBHOOK_URL`, `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET`/`GOOGLE_REDIRECT_URI` (or disabled in dev), `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_APP_URL`, `FRONTEND_URL`, `PORT`.
- **Startup guard**: Refuse to run dev/test scripts if `DATABASE_URL` targets `/elitedental` when `NODE_ENV !== 'production'`.

## 3. Private vs. Public Uploads
- **Private** (`/var/lib/elitedental/uploads/`, outside git & web root, backed up daily): `PatientFile`, `ConsentForm` signatures, `BeforeAfterPhoto`, expense receipts — served only via authenticated API routes; releases never touch `/var/lib/elitedental/uploads/`.
- **Public** (`frontend/public/uploads/treatments/`): treatment & doctor images (existing `/uploads/treatments/...` URLs stay intact).

## 4. External Access Options (Choose One)

| Option | Steps | Public Surface | Risks / Notes |
|---|---|---|---|
| **A. Cloudflare Tunnel + Access** | Run `cloudflared` tunnel to `:3000`/`:4000`; put Cloudflare Access (email OTP/SSO) on `/admin`, `/doctor`, `/staff`. | `/`, `/book`, `/doctors`, `/services`, `/api/bot/*` | No open router ports; depends on Cloudflare edge. |
| **B. Nginx + HTTPS + IP/VPN** | Nginx reverse proxy with Let's Encrypt TLS; `allow <clinic-IP/VPN>; deny all;` on `/admin`, `/doctor`, `/staff`. | `/`, `/book`, `/doctors`, `/services`, `/api/bot/*` | Requires static IP or WireGuard VPN + port 80/443 forwarding. |

## 5. Backups, Monthly Restore-Check, Health & Receptionist Guide
- **Daily (`02:00 PKT`, `systemd` timer)** `/opt/elitedental-live/scripts/backup-live.sh`: `pg_dump -Fc` + tar of `/var/lib/elitedental/uploads/` → `/var/backups/elitedental/` (**14 daily**, **8 weekly**) + external USB disk + `rclone` encrypted remote (`rclone crypt`, key stored separately). Failure alerts via webhook/email.
- **Monthly restore-check**: Restores latest dump into `elitedental_rehearsal`, verifies `User`, `Doctor`, `Appointment`, `Payment`, `PatientTreatment`, `ClinicalNote`, `AuditLog` row counts + upload file counts.
- **Health endpoint**: `GET /api/health` (`200 { ok: true, db: "up" }` / `503`).
- **One-page receptionist guide**: Refresh → check LAN/Wi-Fi → run `Restart Clinic App` (`systemctl restart elitedental-backend elitedental-frontend`) → call support.

## 6. Workstation Risks & Mitigations

| Risk | Mitigation |
|---|---|
| Power outage / abrupt shutdown | UPS on workstation + PostgreSQL WAL + daily encrypted off-site backups. |
| Disk failure | External USB backup + `rclone` off-site encrypted copy + monthly restore-check. |
| Unattended OS/Node updates | Disable unattended-upgrades auto-reboot during clinic hours; pin Node LTS. |
| Sharing machine with dev | Separate `/opt/elitedental-live` worktree, `:4100`/`:3100` dev ports, `elitedental_dev` DB, and `DATABASE_URL` startup guard. |
