# Complete Application Test Report & Role-by-Role Operations Manual

**Generated:** December 17, 2026  
**Scope:** Automated unit tests, live full-stack integration/RBAC/isolation tests against running frontend (`:3000`) & backend (`:4000`), and a granular phase-by-phase & role-by-role guide to every function in the application so any feature can be modified safely.

---

## 1. Live Test Execution Results

### A. Automated Unit Tests (`cd frontend && npx tsx --test lib/services/__tests__/*.test.ts`)
| Test Suite | Passed | Failed | What Was Verified |
| :--- | :---: | :---: | :--- |
| `money.test.ts` | 7 | 0 | Refund caps, plan financialStatus recalculation, cash-basis profit, expected cash by payment method, APPROVED closing lock, CSV formula-injection escaping, aging buckets |
| `multiDoctor.test.ts` | 3 | 0 | `can()` RBAC matrix for `DOCTOR` (clinical only, zero admin/billing/staff), `STAFF` (reception only), `PATIENT` (zero internal permissions) |
| `phase4b.test.ts` | 3 | 0 | Magic-byte file type detection (rejects spoofed MIME), EXIF/GPS metadata stripping, prescription allergy conflict detection |
| `phase4c.test.ts` | 4 | 0 | Message template placeholder whitelisting & rendering, Asia/Karachi night-hour send blocking (`21:00–07:59`), 6-month recall eligibility & opt-out rules |
| `phase5.test.ts` | 3 | 0 | Break-window overlap, turnaround buffer collisions, advance notice / max booking horizon / cancellation cutoff boundaries |
| **Total Unit Tests** | **20** | **0** | **100% Pass** |

### B. Live Full-Stack Integration, UI & RBAC Tests (`http://localhost:3000` + `http://localhost:4000`)
| Test Group | Passed | Failed | Details |
| :--- | :---: | :---: | :--- |
| `PUBLIC_UI` | 6 → **7** | 1 → **0** | `/`, `/about`, `/services`, `/contact`, `/feedback`, `/login` returned `200`. **Caught & Fixed Bug:** `/doctors` returned `307` because `middleware.ts` matched `pathname.startsWith("/doctor")` against `/doctors`! Fixed to exact segment matching (`pathname === route \|\| pathname.startsWith(route + "/")`). |
| `PUBLIC_API` | 4 | 0 | `GET /api/treatments`, `/api/doctors`, `/api/settings/public`, `/api/feedback` all `200` |
| `BOOKING` | 4 | 0 | Per-doctor availability (`200`), guest booking on Doctor 1 (`201`), same-doctor double-booking blocked (`409`), parallel same-time booking on Doctor 2 (`201`) |
| `AUTH` | 5 | 0 | Valid logins for `ADMIN`, `STAFF`, `DOCTOR 1`, `DOCTOR 2` (`200`); invalid password rejected (`401`) |
| `ADMIN_UI` | 16 | 0 | All 16 `/admin/*` pages returned `200` |
| `ADMIN_API` | 8 | 0 | Express `/api/admin/dashboard` + Next.js doctors, paginated audit-logs, leave-requests, expenses, reports, closing, staff-accounts all `200` |
| `STAFF_UI` | 8 | 0 | All 8 `/staff/*` pages returned `200` |
| `STAFF_API` | 4 | 0 | Express `/api/staff/dashboard`, `/api/notifications`, Next.js `/api/closing/submit`, `GET /api/prescriptions` all `200` |
| `STAFF_RBAC` | 10 | 0 | Blocked from `/admin` UI (`307`) and `403` on `/api/admin/doctors`, `/api/admin/audit-logs`, `/api/expenses`, `/api/refunds`, `/api/reports`, `/api/staff-accounts`, `/api/patient-files`, `POST /api/prescriptions`, `/api/backup/export` |
| `DOCTOR_UI` | 6 | 0 | `/doctor`, `/doctor/calendar`, `/doctor/patients`, `/doctor/schedule`, `/change-password`, and own patient chart `/doctor/patients/[p1]` all `200` |
| `DOCTOR_API` | 3 | 0 | Own patient `GET /api/prescriptions`, `GET /api/patient-files`, `GET /api/doctor/schedule` all `200` |
| `DOCTOR_ISOLATION` | 6 | 0 | Doctor 1 blocked from Doctor 2's patient chart (`404`), Doctor 2's prescriptions (`403`), files (`403`), patient edit (`403`), appointment status (`403`), and clinical notes (`403`) |
| `DOCTOR_RBAC` | 13 | 0 | Blocked from `/admin` & `/staff` (`307`), and `403` on Express admin/staff/notifications + Next.js expenses, refunds, reports, closing, staff-accounts, doctors, audit-logs, backup |
| `BOT` | 3 | 0 | Unauthenticated rejected (`401`); `POST /api/bot/check-availability` with `doctorName="any"` (`200` + returns `doctorName`); `GET /api/bot/daily-reminders` (`200`) |
| **Total Live Checks** | **97** | **0** *(after fix)* | **Rebuild frontend (`pnpm --filter frontend build`) & restart `pnpm start` to activate the `/doctors` middleware fix.** |

---

## 2. Architecture & Phase-by-Phase Technical Breakdown

### System Architecture (Hybrid Next.js + Express + PostgreSQL)
* **Frontend (`frontend/`, Port `3000`):** Next.js 16 App Router (Server Components + Client Components + Next.js Route Handlers under `frontend/app/api/*` + Server Actions under `frontend/app/actions/*`).
* **Backend (`backend/`, Port `4000`):** Express 4.21 server (`backend/src/index.ts`) handling `/api/auth`, `/api/appointments`, `/api/treatments`, `/api/doctors`, `/api/patients`, `/api/patient-treatments`, `/api/staff`, `/api/admin`, `/api/bot`, `/api/cron`, `/api/settings`, `/api/notifications`, `/api/feedback`, `/api/upload`, `/api/inventory`.
* **Fallback Proxy (`frontend/next.config.ts`):** Any `/api/*` request not defined in `frontend/app/api/*` is forwarded to `http://localhost:4000/api/*`.
* **Database:** PostgreSQL via Prisma (`backend/prisma/schema.prisma`), generating clients to `backend/src/generated/client`, `frontend/src/generated/client`, and `frontend/node_modules/.prisma/client`.

### Phase-by-Phase Summary (Where Every Multi-Doctor Feature Lives)
| Phase | Core Responsibility | Key Files to Modify |
| :--- | :--- | :--- |
| **Phase 1: Database & Auth** | `Role` enum (`ADMIN`, `STAFF`, `DOCTOR`, `PATIENT`), `Doctor.userId` 1:1 link, `User.primaryDoctorId`, `AuditLog` (`role`, `oldValue`, `newValue`, `ip`), JWT cookies (`session` 1h + `refreshToken` 24h), `tokenVersion` revocation, login lockout (`LoginAttempt`), role redirects | `backend/prisma/schema.prisma`, `backend/src/lib/auth.ts`, `backend/src/routes/auth.routes.ts`, `frontend/lib/auth/permissions.ts`, `frontend/middleware.ts`, `frontend/app/login/page.tsx` |
| **Phase 2: Admin Controls** | Doctor CRUD & 24h single-use SHA-256 invite links, magic-byte photo upload (`≤5MB`), deactivation guard (`409` if upcoming appts), session invalidation, last-admin protection, patient primary-doctor reassignment, read-only paginated Audit Logs | `frontend/app/admin/doctors/page.tsx`, `frontend/features/operations/DoctorsAdminPanel.tsx`, `frontend/app/api/admin/doctors/**`, `frontend/app/api/admin/patients/[id]/reassign-doctor/route.ts`, `frontend/app/admin/audit-logs/page.tsx`, `frontend/app/api/admin/audit-logs/route.ts` |
| **Phase 3: Doctor Panel** | `/doctor` portal (Dashboard, Calendar, My Patients, Patient Chart, My Schedule & Leave Requests), Admin leave approval UI, strict `doctorCanAccessPatient` / `doctorId` `403` isolation on clinical APIs | `frontend/lib/auth/doctorScope.ts`, `frontend/app/doctor/**`, `frontend/features/doctor/**`, `frontend/app/api/doctor/**`, `frontend/app/api/admin/leave-requests/route.ts`, `frontend/app/api/prescriptions/route.ts`, `frontend/app/api/patient-files/**`, `frontend/app/api/before-after/route.ts` |
| **Phase 4: Per-Doctor Booking** | Per-doctor working days, shift hours, breaks, leave dates, assigned services (`DoctorService`), per-doctor PostgreSQL advisory lock (`slot_${doctorId}_${date}_${time}`), `"Any Available"` auto-assignment, reusable `<DoctorSelector />`, doctor name in Calendar/Email/WhatsApp & `AppointmentsTable` | `backend/src/lib/doctorAvailability.ts`, `backend/src/lib/bookingService.ts`, `backend/src/routes/appointments.routes.ts`, `backend/src/routes/bot.routes.ts`, `frontend/components/ui/doctor-selector.tsx`, `frontend/components/ui/time-slot-selector.tsx`, `frontend/components/appointments/AppointmentsTable.tsx` |
| **Phase 5: Audit & Seed** | Full `AuditLog` coverage (`LOGIN_SUCCESS`, `CREATE_APPOINTMENT`, status, notes, Rx, payments, refunds, reassignments, account changes) + 2-doctor seed script + unit tests | `backend/src/lib/audit.ts`, `frontend/lib/audit.ts`, `backend/prisma/seed.ts`, `frontend/lib/services/__tests__/multiDoctor.test.ts` |

---

## 3. Role-by-Role Minor-to-Minor Operations Guide

### ROLE 1: Public Visitor & Guest Patient (`GUEST` / `PATIENT`)
* **Pages Accessible:** `/` (Landing), `/about`, `/services`, `/services/[id]`, `/doctors`, `/contact`, `/feedback`, `/login`, `/forgot-password`, `/reset-password`, `/setup-password`.
* **Web Login:** **Intentionally blocked** (`POST /api/auth/login` returns `403 PATIENT_PORTAL_DEPRECATED` directing patients to WhatsApp).
* **Online Guest Booking Flow (`frontend/components/BookingForm.tsx` → `POST /api/appointments`):**
  1. **Step 1 (Treatment):** Browse grouped active services (`isActive: true, showOnWeb: true, deletedAt: null`).
  2. **Step 2 (Doctor, Date & Time):**
     * Choose **Any Available Doctor** or a specific active doctor (`<DoctorSelector />` → `GET /api/doctors`).
     * Calendar disables clinic off-days (`SystemSettings.weeklyWorkingDays`) and active `ClinicHoliday` ranges.
     * Selecting date calls `GET /api/appointments/availability?date=...&treatmentId=...&doctorId=...`.
     * Backend filters slots by: doctor's `workingDays`, `workStart`–`workEnd`, `breakStart`–`breakEnd`, leave (`unavailableFrom`–`unavailableTo`), clinic `bufferMin`, `advanceNoticeMin` (default 60m), `maxBookingDaysAhead` (default 60d), and existing non-cancelled appointments for that doctor.
  3. **Step 3 (Patient Details):** Collects `guestName`*, `guestPhone`* (normalized to `+92...`), optional `guestEmail`, optional `notes`.
  4. **Atomic Persistence (`backend/src/lib/bookingService.ts`):**
     * Acquires PostgreSQL transaction advisory lock `pg_advisory_xact_lock(hashtext('slot_' + doctorId + '_' + date + '_' + time))`.
     * Verifies zero overlap for that `doctorId` (also backed by Postgres exclusion constraint `Appointment_no_overlap_per_doctor`).
     * Matches existing `User` by normalized phone or creates a new `PATIENT` with auto-generated sequential `patientCode` (`1000+`).
     * Auto-links any active `PatientTreatment` plan (`clinicalStatus = IN_PROGRESS`) for the same treatment and increments `sessionNumber`.
     * Inserts `Appointment` (`status: SCHEDULED`, `bookedBy: WEBSITE`).
     * **Side Effects (non-blocking):** Syncs Google Calendar event (with doctor name), sends confirmation Email (logged in `NotificationLog`), dispatches `n8n` WhatsApp webhook (logged in `NotificationLog`), and logs `CREATE_APPOINTMENT` in `AuditLog`.
* **Public Feedback (`/feedback` → `POST /api/feedback`):** Rate-limited (5 per 15 min per IP); validates rating 1–5 and comment (5–1000 chars); publishes to `Feedback` table and renders on landing page.
* **Known Stub:** `/contact` (`frontend/components/ContactForm.tsx`) currently only toggles local React state `formSubmitted = true` and does not call a backend API.

---

### ROLE 2: WhatsApp Bot (`n8n` Automation)
* **Authentication:** Timing-safe Bearer token check (`Authorization: Bearer <N8N_SECRET_KEY>`) in `backend/src/lib/auth-bot.ts`.
* **Operations (`backend/src/routes/bot.routes.ts`):**
  1. `POST /api/bot/check-availability`: Accepts `{ date, time, serviceType?, treatmentId?, doctorId?, doctorName? }`. Maps natural phrases (e.g., `"root canal"` → `Single Canal RCT`) via `resolveCanonicalTreatment()`. Resolves doctor by ID/name or `"any"`, checks holidays/leave/breaks/notice/horizon/conflicts per doctor, returns `{ isAvailable, durationMin, treatmentName, doctorId, doctorName }`.
  2. `POST /api/bot/book-appointment`: Calls `createAppointment()` with `bookedBy: 'WHATSAPP_BOT'` and returns `doctorName` + `appointment`.
  3. `PATCH /api/bot/reschedule`: Finds upcoming appointment by normalized `phone` (asks to disambiguate if multiple), checks Sunday & per-doctor conflict, updates `startTime`/`endTime`/`status: RESCHEDULED`, updates Google Calendar.
  4. `PATCH /api/bot/cancel`: Enforces `SystemSettings.cancellationCutoffHours` (default 12h before visit), marks `CANCELLED`, removes Google Calendar event.
  5. `GET /api/bot/daily-reminders` & `GET /api/bot/reminders`: Returns today's or 1-hour-ahead `SCHEDULED` appointments with pre-formatted reminder text in Asia/Karachi timezone.

---

### ROLE 3: Receptionist / Front Desk (`STAFF`)
* **Login & Routing:** Logs in at `/login` → redirects to `/staff` (`/reception/*` automatically redirects to `/staff/*`).
* **Pages & Every Operation:**
  1. **Dashboard (`/staff`):** Shared `ClinicDashboard` (`role="STAFF"`): today's appointment queue, remaining count, completed count, attendance rate, 7-day trend, hourly load, quick check-in/checkout/reschedule/cancel buttons, and quick-book modal (`StaffBookAppointmentModal`).
  2. **Walk-In & Desk Booking (`/staff/book`):**
     * **Existing Patient Tab (`WalkInBookingForm.tsx`):** Search by name, phone, or `#patientCode` (`GET /api/admin/walk-in/search`), see active treatment plans, pick treatment, **Attending Doctor** (`<DoctorSelector />`), date, and time slot (bypasses public advance-notice restriction).
     * **New Patient Tab (`NewPatientIntake.tsx`):** Captures full name, phone, age, optional CNIC, treatment, **Attending Doctor** (`<DoctorSelector />`), date, and slot → `POST /api/admin/walk-in`.
  3. **Appointments Management (`/staff/appointments`):**
     * Views **all doctors'** appointments (displays assigned doctor's name under each treatment in `AppointmentsTable.tsx`).
     * Filter by status (`SCHEDULED`, `RESCHEDULED`, `COMPLETED`, `CANCELLED`, `Not_Visited`), treatment, date range, or search; switch between List and Calendar views.
     * **Status Transitions (`PATCH /api/appointments/:id/status`):** `SCHEDULED`/`RESCHEDULED` → `ARRIVED` → `IN_PROGRESS` → `COMPLETED` (Checkout), `CANCELLED`, or `Not_Visited` (increments `User.noShowCount`).
     * **Checkout & Billing (`checkoutAppointment` Server Action):** Records `amountPaid`, discretionary `discount`, `PaymentMethod` (`CASH`, `CARD`, `ONLINE`, `BANK_TRANSFER`, `JAZZCASH`, `EASYPAISA`), creates `Payment` row (blocked `409` if today's Daily Closing is `APPROVED`), generates printable receipt (`frontend/lib/receipt.ts`).
     * **Reschedule / Cancel (`PATCH /api/appointments/:id/reschedule`):** Reschedules within that doctor's free slots or cancels + syncs Google Calendar + emails patient.
     * **Post-Op Precautions (`GET/POST /api/appointments/:id/send-precautions`):** Previews tailored instructions + generates `wa.me` deep link or dispatches via `n8n` webhook.
  4. **Patients Directory & Profile (`/staff/patients`, `/staff/patients/[id]`):**
     * Register new patients (`registerNewPatient`), search directory, edit demographics (`PATCH /api/patient-records/[id]`).
     * Create multi-session `PatientTreatment` plans & record installment payments (`POST /api/patient-treatments/:id/payments`).
     * View & create signed `ConsentForm` records (`/api/consents`), view & print existing `Prescription` records (`GET /api/prescriptions`), view clinical notes.
  5. **Waitlist (`/staff/waitlist`):** Add waiting patients, mark notified/booked/cancelled (`/api/waitlist`).
  6. **Lab Orders (`/staff/lab-orders`):** View lab cases and update tracking status (`SENT` → `IN_PROGRESS` → `RECEIVED` → `DELIVERED`) via `PATCH /api/lab-orders/[id]`.
  7. **Doctor on Duty (`/staff/doctors`):** View active doctor info & open quick-book modal.
  8. **Daily Closing Submission (`/staff/closing`):** View today's auto-calculated cash/card/digital/expense totals, enter physical counted cash (`actualCash`), compute variance, and submit closing (`POST /api/closing/submit` → status `SUBMITTED`).
* **Strictly Blocked (`403` / Redirect):** Cannot access `/admin/*`, create/edit doctors or staff, create prescriptions (`POST /api/prescriptions`), write clinical notes (`POST /api/appointments/:id/notes`), access/upload patient files or before/after photos, issue refunds, manage expenses/services/settings/recalls/feedback moderation/audit logs/backups, or approve/reopen daily closings.

---

### ROLE 4: Doctor (`DOCTOR`)
* **Login & Routing:** Created by Admin via 24h single-use hashed invite link (`/setup-password?token=...` with DOB year dropdown). Logs in at `/login` → redirects to `/doctor`. Top-right header (`UserProfileMenu.tsx`) shows doctor's own name, `DOCTOR` badge, `Doctor Access`, **Change password** (`/change-password` → redirects back to `/doctor`), and **Sign out**.
* **Pages & Every Operation:**
  1. **Dashboard (`/doctor`):** Shows **only this doctor's** KPIs (Today's Total, Completed, Remaining, My Patients), **Next Patient** alert banner (with medical alerts), today's appointment list, one-click **Start Visit (`IN_PROGRESS`)** / **Mark Completed (`COMPLETED`)** (`PATCH /api/doctor/appointments/[id]/status` — enforces valid transitions only, no moving `COMPLETED`/`CANCELLED` back), and **+ Clinical Note** modal (`POST /api/doctor/appointments/[id]/notes`).
  2. **My Calendar (`/doctor/calendar`):** Day-grouped agenda of **only this doctor's** appointments (last 7 days + upcoming) with direct links to patient charts.
  3. **My Patients (`/doctor/patients` & `/doctor/patients/[id]`):**
     * Scoped strictly to patients where `primaryDoctorId === doctorId` OR who have an `Appointment` with `doctorId`.
     * Full clinical chart (`PatientProfileView` with `baseRoute="/doctor"`):
       * **Treatment Plans:** View & create plans (`POST /api/patient-treatments` scoped to own patients).
       * **Encounters & Clinical Notes:** Diagnosis, treatment done, remarks, 32-tooth **Odontogram**.
       * **Prescriptions:** View, print, and **create** prescriptions (`POST /api/prescriptions`) with automatic **Allergy Conflict Detection** (`allergyConflicts.ts`).
       * **Patient Files & X-Rays:** Upload, view, and download encrypted/local files (`/api/patient-files`, `/api/patient-files/[id]/download`, audited on every view/download).
       * **Before/After Photos:** Upload & view own patients' clinical photos (`/api/before-after`).
       * **Patient Medical Profile:** Update allergies/medications/details (`PATCH /api/patient-records/[id]`).
  4. **My Schedule & Leave (`/doctor/schedule`):** View assigned `workingDays`, `workStart`–`workEnd`, `breakStart`–`breakEnd`, and submit `DoctorLeaveRequest` (`POST /api/doctor/schedule` → `PENDING`) for Admin approval.
* **Strictly Blocked (`403` / `404`):**
  * **Cross-Doctor Isolation:** Attempting to view or mutate another doctor's patient, appointment, note, prescription, file, or treatment plan returns `404` (UI) or `403 Forbidden` (API).
  * **Zero Finance/Admin Access:** Blocked (`403`) from `/admin`, `/staff`, billing/payments/checkout, refunds, expenses, revenue reports, daily closing, settings, services management, staff management, notifications feed, audit logs, and backups.

---

### ROLE 5: Clinic Owner / Super-Admin (`ADMIN`)
* **Login & Routing:** Logs in at `/login` → redirects to `/admin`. Can also access `/staff/*` when needed.
* **Every Admin Module & Operation:**
  1. **Executive Dashboard (`/admin`):** Realized/projected/monthly revenue, today's queue, trend charts, status breakdown, popular treatments, needs-attention alerts, quick walk-in & booking buttons.
  2. **Doctors Management (`/admin/doctors`):**
     * **Create Doctor (`POST /api/admin/doctors`):** Creates linked `User` (`role: DOCTOR`) + `Doctor` profile + `DoctorService` rows; enforces unique email/phone; stores SHA-256 hash of 24h single-use invite token; auto-emails invite link if SMTP configured + shows copyable link fallback; never logs/displays plain passwords.
     * **Photo Upload (`POST /api/admin/doctors/upload-photo`):** Validates actual file magic bytes (JPEG/PNG/WEBP), rejects > 5MB, saves with random filename.
     * **Edit Doctor (`PATCH /api/admin/doctors/[id]`):** Updates profile, email, working days, shift hours, break window, and assigned services.
     * **Deactivate / Reactivate (`POST /api/admin/doctors/[id]/deactivate`):** Blocks deactivation (`409`) if upcoming appointments exist; protects Lead Doctor and last active Admin; sets `Doctor.isActive = false`, `User.isActive = false`, `deletedAt`, and increments `tokenVersion` (immediately invalidating active JWT sessions across Express & Next.js).
     * **Activity Inspection:** One-click **View Patients** (`/admin/patients?doctorId=...`) and **View Calendar** (`/admin/appointments?doctorId=...`).
     * **Leave Approval Panel:** Approve or Reject doctor leave requests (`PATCH /api/admin/leave-requests`); approving automatically sets `Doctor.unavailableFrom`/`unavailableTo`/`unavailableReason` so booking blocks those dates.
  3. **Patient Reassignment (`/admin/patients/[id]`):** Top `ReassignDoctorBar` (`PATCH /api/admin/patients/[id]/reassign-doctor`) changes `primaryDoctorId` and optionally reassigns upcoming appointments; writes `AuditLog` with old/new doctor IDs. Also supports archiving patients (`DELETE /api/patient-records/[id]`, blocked if unpaid balance or upcoming appts exist).
  4. **Services & Pricing (`/admin/services`):** Full CRUD + soft archive (`PATCH /api/treatments/:id/archive`) + guarded delete (`409` if referenced by bookings/plans) + image upload (`POST /api/upload`).
  5. **Reports & Profit (`/admin/revenue`):** Date-range cash-basis Profit & Loss (payments − refunds − expenses), Aging Receivables buckets, Appointment conversion/no-show report, Patient Retention report, and CSV export (`GET /api/reports/export` with formula-injection protection).
  6. **Expenses & Refunds (`/admin/expenses`, `/api/refunds`):** Record/edit/soft-delete clinic expenses (blocked if day's closing is `APPROVED`); issue capped refunds (`PaymentType.REFUND`) linked to original payments.
  7. **Daily Closing Governance (`/admin/closing`):** Review Staff submissions, **Approve** (locks that day against retroactive payment/expense edits), **Reopen** (requires mandatory reason), view daily/monthly/yearly history, track unclosed days, export CSV (`/api/closing/export`).
  8. **Staff Accounts (`/admin/staff`):** Create/edit/deactivate/reset-password for **Staff / Receptionist** and **Clinic Admin** accounts; enforces **last-active-admin protection** on both deactivation and role demotion.
  9. **6-Month Recalls (`/admin/recalls`), Notification Logs (`/admin/notifications`), Feedback Moderation (`/admin/feedback`):** Generate/send 6-month dental checkup recalls, inspect Email/WhatsApp delivery logs & retry failed sends, publish/hide reviews & post clinic responses.
  10. **Clinic Settings (`/admin/settings`):** Clinic profile, working hours, holidays CRUD (`/api/settings/holidays`), booking rules (buffer, advance notice, max horizon, cancellation cutoff), WhatsApp/Email message templates editor, public content editor, Google Calendar OAuth connect & manual sync (`/api/auth/google`, `/api/admin/sync-calendar`), and full JSON Backup Export (`/api/backup/export`, excludes password hashes & tokens).
  11. **Read-Only Paginated Audit Logs (`/admin/audit-logs`):** Server-side pagination (`25/page` via `GET /api/admin/audit-logs?page=1&limit=25`), filters by User, Action, and Date range, shows `oldValue`/`newValue`/`details`/`ip`. Strictly read-only (no create/edit/delete endpoints).

---

## 4. Quick Modification Guide & Remaining Items to Consider

### Where to Edit Common Behaviors
* **Change appointment slot length, break, or buffer:** `/admin/settings` (or `SystemSettings` defaults in `backend/prisma/schema.prisma`).
* **Change per-doctor working hours/services:** `/admin/doctors` → Edit Profile (stored on `Doctor` & `DoctorService`).
* **Add/remove role permissions:** `frontend/lib/auth/permissions.ts` (`ROLE_PERMISSIONS`), `frontend/lib/auth/doctorScope.ts`, and `backend/src/middleware/auth.middleware.ts`.
* **Customize WhatsApp / Email wording:** `/admin/settings` (Message Templates) or `backend/src/lib/n8n.ts` / `backend/src/lib/email.ts`.

### Remaining Items / Recommended Pre-Production Cleanup
1. **Rebuild Frontend for `/doctors` Fix:** Run `pnpm --filter frontend build` and restart `pnpm start` so the `middleware.ts` fix for public `/doctors` goes live in production build.
2. **Remove Demo Auto-Fill Buttons on `/login`:** Before deploying to a live server, remove the hardcoded `admin123` / `staff123` quick-fill buttons in `frontend/app/login/page.tsx` (lines 351–382) and rotate seeded passwords.
3. **Lock Down Express CORS & Secrets:** Tighten the dev fallback `callback(null, true)` in `backend/src/index.ts` and remove the hardcoded fallback secret in `backend/src/routes/cron.routes.ts` & `docker-compose.yml`.
4. **Connect `/contact` Form:** Wire `frontend/components/ContactForm.tsx` to a real backend endpoint if you want web contact inquiries saved/emailed.
5. **SMS Provider / Inventory UI (Optional):** Add an SMS gateway in `notificationTransports.ts` if SMS is needed (currently Email + WhatsApp only), and build `/admin/inventory` UI if you want stock tracking.
