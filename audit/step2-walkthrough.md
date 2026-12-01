# Phase 6 Step 2 — Walkthrough & Verification Report

## 1. Before vs After by User Type

| User Type | Landing Before | Landing After | Pages Allowed | Blocked / Needs Password | Header & Sidebar Display |
| --- | --- | --- | --- | --- | --- |
| **Owner (`DOCTOR + ADMIN`)** | `/admin` | `/doctor` | `/doctor`, `/staff/**`; `/admin/**` after password | `/admin/**` shows `/admin/unlock` password screen until unlocked | **Doctor**: `DOCTOR PORTAL`, Today's Appointments, Switch to Admin (`step2_doctor_landing.png`). **Admin**: `CLINICAL SUITE`, full 15-item menu, Back to Doctor (`step2_elevated_admin.png`) |
| **Admin-only (`ADMIN`)** | `/admin` | `/admin` | All `/admin/**` & `/staff/**` immediately (no unlock needed) | `/doctor` redirects to `/admin` | `CLINICAL SUITE`, full 15-item sidebar, `Admin` badge (no doctor switch button) |
| **Doctor-only (`DOCTOR`)** | *Did not exist* | `/doctor` | `/doctor`, `/staff/**` | `/admin/**` redirects to `/doctor` (API returns `403`) | `DOCTOR PORTAL`, Today's Appointments only (no Switch to Admin button) |
| **Staff (`STAFF`)** | `/staff` | `/staff` | `/staff/**` | `/admin/**` & `/doctor` redirect to `/staff` | `RECEPTION DESK`, 8 front-desk links, `STAFF · RECEPTION` (`step2_staff_view.png`) |
| **Patient (`PATIENT`)** | Blocked at login | Blocked at login | Public pages (`/`, `/doctors`, `/contact`) | `/login` rejects (`PATIENT_PORTAL_DEPRECATED`), protected UI redirects | Public site header with WhatsApp booking (`step2_patient_view.png`) |

**Screenshots (artifacts directory):** `step2_doctor_landing.png` · `step2_switch_to_admin.png` · `step2_elevated_admin.png` · `step2_staff_view.png` · `step2_patient_view.png`

---

## 2. What the Owner Sees When Switching

When you log in as the owner (`elitedental@centre.com`), the system puts you in **Doctor mode** (`/doctor`) so your daily chair view is simple and clutter-free. Clicking **Switch to Admin** opens `/admin/unlock` (password re-entry). Once verified, your role switches to **Admin** for 15 minutes and opens the full `AdminLayout`. Clicking **Back to Doctor** calls `POST /api/auth/de-elevate-admin`, clears the timer immediately, and returns you to `/doctor`.

| Area | Doctor Mode (`/doctor`) | Elevated Admin Mode (`/admin`) | Decided By |
| --- | --- | --- | --- |
| **Sidebar items** | *Today's Appointments*, *Switch to Admin* (2 items) | *Clinical Desk* (6), *Practice & Revenue* (4), *Governance* (5) = 15 items | `DoctorShell.tsx`, `Sidebar.tsx`, `isDualDoctorAdmin()` |
| **Top Header** | `DOCTOR` badge, search, shift status, Public site, bell, profile | `Back to Doctor` button, `ADMIN` badge (`Admin Mode (15m Elevated)` in menu) | `Header.tsx`, `ModeSwitchButton.tsx` |
| **Main Page** | Placeholder: today's appointments table + Switch to Admin | Full KPI dashboard, revenue charts, expenses, closing, recalls, staff, settings | `app/doctor/page.tsx`, `permissions.ts` (`requireRole`) |
| **Still Placeholder** | Only `/doctor` exists now; no `/doctor/patients`, `/doctor/lab-orders`, or clinical tabs here yet (Steps 3–4) | Clinical pages (`/admin/patients`, `/admin/appointments`) stay under `/admin` until Step 4 | Planned for Steps 3 & 4 |

---

## 3. Elevation Lifecycle

- **Starts**: `POST /api/auth/elevate-admin` sets DB column `User.adminElevatedUntil = now + 15 minutes` (never stored in JWT).
- **Ends**: (1) 15 minutes elapse without extension, (2) clicking **Back to Doctor** (`de-elevate-admin`), (3) logout (Express or Next `/api/auth/logout`), (4) password change/reset, or (5) `tokenVersion` increment (account deactivation / admin password reset). Expiry reverts `activeRole` to `DOCTOR` **without** logging you out.
- **What extends it (IMPORTANT FINDING)**:
  - `requireRole(["ADMIN"])` (all `/admin/**` page renders & refreshes), `requireActionRole(["ADMIN"])` (admin Server Actions/Next APIs), and Express `requireRole(...)` whenever `allowedRoles` includes `"ADMIN"` call `extendAdminElevationIfActive()`.
  - **Finding (Background polling keeps Admin Mode alive)**: `Header.tsx` polls `GET /api/notifications` (`requireRole('ADMIN', 'STAFF')`) every **30s**, and `ClinicDashboard.tsx` runs `router.refresh()` every **20s** on `/admin`. Because both match `normalized.includes("ADMIN")`, **admin mode will NOT auto-expire after 15 minutes while an `/admin` or `/doctor` browser tab remains open**. *Proposed fix (not applied)*: only extend `adminElevatedUntil` on explicit user-initiated admin requests (skip `/api/notifications` background polling and pass a non-extending flag on dashboard `router.refresh()`).
- **Expiry while filling a form**: Typed React form state stays on screen (not wiped); submitting a Server Action/API returns `403 "Admin elevation required"` toast so you don't lose what you typed, whereas clicking another `/admin` link or refreshing routes to `/admin/unlock`.
- **Two tabs / two devices**: Consistent — because `adminElevatedUntil` lives in PostgreSQL and is read per request, elevating or clicking **Back to Doctor** in one tab/device updates both immediately.

---

## 4. Changes by Purpose

| Group | Files | Notes / Reason |
| --- | --- | --- |
| **(a) New files** | `backend/src/lib/permissions.ts`, `backend/src/routes/elevation.routes.ts`, `frontend/lib/auth/role-permissions.ts`, `frontend/app/admin/unlock/page.tsx`, `frontend/components/admin/AdminUnlockForm.tsx`, `frontend/components/admin/ModeSwitchButton.tsx`, `frontend/app/doctor/{layout,page}.tsx`, `frontend/components/doctor/DoctorShell.tsx`, `backend/prisma/migrations/20261130123500_*`, `scripts/{test-role-split,test-role-guard}.ts` | Central RBAC + DB elevation endpoints, password unlock UI, `/doctor` landing placeholder, token invalidation migration, automated Step 2 + guard tests |
| **(b) Direct-role refactor only** | `googleCalendar.ts` (backend & frontend), `settings.routes.ts`, `treatments.routes.ts`, `cron.routes.ts`, `appointments.routes.ts`, `admin/{book,patients,staff}/page.tsx`, `staff/{appointments,patients}/page.tsx`, `api/{before-after/[id]/image,lab-orders/[id]}/route.ts`, `AppointmentsTable.tsx`, `StaffManager.tsx`, `features/closing/*`, `features/dashboard/*`, `features/operations/StaffAccountsPanel.tsx`, `lib/data/*`, `lib/services/{clinicBackup,patientLifecycle,recalls}.ts` | Replaced direct `role ===` and `where: { role }` literals with `permissions.ts` / `role-permissions.ts` helpers so the guard test passes |
| **(c) Behavior changes** | `backend/src/lib/auth.ts`, `frontend/lib/auth.ts`, `frontend/lib/auth/permissions.ts` (`getServerUser`/`requireRole` enforce `roles[]` & DB elevation); `auth.middleware.ts` (enforces `ADMIN_ELEVATION_REQUIRED`); `auth.routes.ts` & `logout/route.ts` (issues `roles[]`, clears elevation); `bookingService.ts`, `patients.ts`, `staff.routes.ts`, `staffAccounts.ts` (sets `roles` on user creation, clears elevation on bump); `middleware.ts`, `login/page.tsx`, `ChangePasswordForm.tsx` (`/doctor` routing); `admin.routes.ts` (`/search` allows `DOCTOR`/`STAFF`); `admin/layout.tsx` & `Header.tsx` (unlock shell & mode switch UI); `scripts/restore-owner-roles.ts` (clears elevation) | Required for Step 2 dual-role auth, elevation, single-token cutoff, and placeholder `/doctor` landing |

*Scope note*: Group (b) also touched route/UI/data files outside auth so the repository-wide `"no direct role check outside permissions.ts"` guard test passes in Step 2; `/api/admin/search` also opened to `DOCTOR`/`STAFF` for Header search on `/doctor`.

---

## 5. Benefits Actually Delivered (with Evidence)

| Claimed Improvement | Verified Evidence |
| --- | --- |
| Central role checks & zero direct role literals | `test-role-guard.ts` scanned **399** files -> **0** violations |
| Owner needs password for `/admin/**` | Un-elevated owner: `GET /api/staff` -> `403 ADMIN_ELEVATION_REQUIRED`; browser `/admin` -> `/admin/unlock` (`step2_switch_to_admin.png`) |
| Lockout protects elevation | `test-role-split.ts`: 5 wrong passwords -> `429` + `ADMIN_ELEVATION_LOCKED` audit; 6th correct password still blocked (`429`) |
| Logout clears admin mode | `test-role-split.ts` & live check: `POST /api/auth/logout` sets `User.adminElevatedUntil = null` |
| Empty `roles` safe fallback & old tokens rejected | `test-role-split.ts`: `roles: []` -> `["STAFF"]` (`/staff`); legacy JWT without `roles` -> `401` |
| Audit log written for elevation | DB `AuditLog` recorded `ADMIN_ELEVATION_GRANTED`, `ADMIN_ELEVATION_FAILED`, `ADMIN_ELEVATION_LOCKED`, `ADMIN_ELEVATION_EXITED` |

**Not yet improved (coming in later steps):** `STAFF` still receives `clinicalNotes` text on 5 paths (**Step 3**); clinical pages (`/admin/patients`, odontogram, Rx) still live under `/admin` rather than `/doctor` (**Step 4**); multi-doctor CRUD, per-doctor availability/locks, and per-doctor `Appointment_no_overlap_active` (**Step 5**).

---

## 6. Live App Regression Run (`elitedental`, No Test DB)

- **Owner (`elitedental@centre.com`) — PASS**: login (`landing=/doctor`), `/doctor` (`200` when un-elevated), `/admin/unlock` (`200`), `POST /api/auth/elevate-admin` (`200`), `/admin`, `/admin/revenue`, `/admin/settings`, `/admin/staff`, `/admin/services`, `/admin/appointments`, `/admin/patients/[id]` (all `200`), today appts (`200`), search (`200`), profile (`200`), notifications (`200`), future walk-in (`201`), reschedule (`200`), mark missed (`200`), cancel (`200`).
- **Owner edge case — FAIL**: `GET /doctor` **while already elevated** returned `307 -> /doctor` (redirect loop) because `requireRole(["DOCTOR"])` checked `activeRole === "DOCTOR"` while `activeRole` was `"ADMIN"`. (Also `GET /admin` raw `fetch` returns `200` Next.js redirect stream rather than `307` header, though browsers navigate cleanly to `/admin/unlock`.)
- **Staff (`staff1@elitedental.com`) — PASS**: login (`landing=/staff`), `/staff`, `/staff/appointments`, `/staff/book`, `/staff/patients/[id]` (all `200`), `/admin` blocked (`307 -> /staff`), today appts (`200`), search (`200`), profile (`200`), notifications (`200`), today walk-in (`201`), mark arrived (`200`), mark completed (`200`, `amountPaid: 0`; `billing.ts` / `ReceiptDialog.tsx` unchanged).
- **Patient — PASS**: `Wasif` verified in DB; login page blocks patient accounts (`403 PATIENT_PORTAL_DEPRECATED`), `getLandingPathForUser` returns `/`.
- **Bot & Google Calendar — PASS**: `check-availability` (`200`, `isAvailable: true`), `book-appointment` (`201`), `reschedule` (`200`), `cancel` (`200`), `daily-reminders` (`200`); `googleCalendar` resolves `elitedental@centre.com` via `prismaUsersWithRole("ADMIN")`.
- **DB cleanup**: All temporary rows deleted; `before === after` (`User: 23`, `Appointment: 66`, `Payment: 17`, `PatientTreatment: 13`), `adminElevatedUntil: null`.

---

## 7. Risks & Lock-Out Check

- **CLI Recovery verified**: Ran `cd backend && npx tsx ../scripts/restore-owner-roles.ts` → exited `0` (`RESTORED_OWNER`, `roles: ["DOCTOR", "ADMIN"]`, `doc-sheriyaar` linked, `adminElevatedUntil: null`).
- **Lock-out scenarios**:
  1. *Elevated owner visits `/doctor` without clicking "Back to Doctor"*: hits `307` loop (workaround now: click **Back to Doctor** or wait/logout; permanent fix: allow `DOCTOR` effective role on `/doctor`).
  2. *Elevation expires while editing a form*: form text stays intact; saving shows `403` error until re-unlocking in another tab or after navigating.
  3. *Deactivated owner or emptied `roles`*: run `npx tsx ../scripts/restore-owner-roles.ts` from `backend/` to restore instantly.

---

## 8. Manual Browser Test Script (12 Steps)

1. Open `http://localhost:3000/login` and sign in as `elitedental@centre.com`. **Expect**: lands on `/doctor` (`Today's Appointments`, `DOCTOR` badge).
2. Click **Switch to Admin** (header or sidebar). **Expect**: opens `/admin/unlock` password prompt (not `/login`, not `403`).
3. Type a wrong password and submit. **Expect**: red error `"Incorrect password."`, stays on `/admin/unlock`.
4. *(Optional)* Enter wrong password 5 times. **Expect**: `Too many failed password attempts...` lockout message.
5. Enter the correct password and submit. **Expect**: opens `/admin` dashboard with `Revenue this month`, 15-item sidebar, `Back to Doctor` button.
6. Visit `/admin/revenue`, `/admin/staff`, `/admin/settings`, `/admin/services`. **Expect**: all load without asking for password again.
7. Open a second browser tab to `/admin/staff`. **Expect**: already unlocked (consistent across tabs).
8. Click **Back to Doctor** in the header. **Expect**: returns to `/doctor`.
9. Visit `/admin` again. **Expect**: asks for password at `/admin/unlock`.
10. Unlock `/admin`, then click your profile menu -> **Sign out session**. **Expect**: redirects to `/login`; signing back in lands on `/doctor` (elevation cleared).
11. Sign in as `staff1@elitedental.com`. **Expect**: lands on `/staff`; visiting `/admin` or `/doctor` redirects back to `/staff`.
12. Open `http://localhost:3000/` logged out. **Expect**: patient-facing site works normally.
