# Role Split & Multi-Doctor Impact Audit (`audit/role-split-impact.md`)

## 1. Phase 1–4 Schema & Applied DB Status
Migration method: **`prisma migrate deploy`** (`backend/prisma/migrations/` has 14 migrations; all 14 applied in `_prisma_migrations`; `backend/prisma/schema.prisma` matches `frontend/prisma/schema.prisma`).

| Item | In `schema.prisma` | Applied in Live DB | Notes |
|---|---|---|---|
| `AuditLog`, `User.isActive`, `User.deletedAt`, `Treatment.showOnWeb`, `Treatment.deletedAt` | Yes | Yes | `AuditLog` + soft-delete/visibility columns live |
| `ApptStatus`: `ARRIVED`, `IN_PROGRESS`; `PaymentMethod`: `BANK_TRANSFER`, `JAZZCASH`, `EASYPAISA` | Yes | Yes | All enum values exist in PostgreSQL |
| `DailyClosing`, `Expense`, `ConsentForm`, `PatientFile`, `NotificationLog`, `WaitlistEntry`, `LabOrder`, `Feedback` | Yes | Yes | All 8 tables present |
| Refunds (`Refund` model vs `Payment`) | Via `Payment` | Via `Payment` | No `Refund` table; uses `Payment.type=REFUND` + `refundedPaymentId` |
| `SystemSettings` booking fields | Yes | Yes | `breakStart/End`, `bufferMin`, `advanceNoticeMin`, `maxBookingDaysAhead`, `cancellationCutoffHours`, `weeklyWorkingDays`, `messageTemplates`, `publicContent` |

## 2. Current Auth Model & User–Doctor Link
- **Storage**: `User.role` (`ADMIN | STAFF | PATIENT`), 1 ADMIN (`Dr. Sheriyaar`), 1 STAFF, 21 PATIENTs.
- **JWT/Session**: `backend/src/routes/auth.routes.ts` signs `session` (`1h`, `{id, email, name, role, tokenVersion}`) + `refreshToken` (`1d`) with `HS256` (`JWT_SECRET_KEY`). `frontend/lib/auth/permissions.ts` (`getServerUser`) & `backend/src/lib/auth.ts` (`authenticate`) verify JWT + check `User` (`isActive`, `deletedAt`, `tokenVersion`).
- **Middleware**: `frontend/middleware.ts` uses `decrypt()` only (no DB hit): redirects `/login` (`ADMIN->/admin`, `STAFF->/reception`->`/staff`) & blocks non-`ADMIN` from `/admin` + admin APIs.
- **User <-> Doctor link**: **None.** `Doctor` (`doc-sheriyaar`) has no `userId`; `User` has no `doctorId`. `Header.tsx` & `clinic.ts` assume `ADMIN` = lead doctor.

## 3. Role-Check Inventory (Current vs Planned)

| Surface / File | Line(s) | Current | Recommended | Tag |
|---|---|---|---|---|
| `middleware.ts` `/login` redirect & `/admin` gate | 145–151, 217 | `ADMIN->/admin`; strict `ADMIN` | Land `DOCTOR->/doctor`; `/admin` requires `activeRole=ADMIN`; `/doctor` requires `DOCTOR` | move to DOCTOR / allow both |
| `middleware.ts` `/staff`, `/api/appointments`, `/api/patients` | 223–226 | `STAFF \| ADMIN` | `STAFF \| DOCTOR \| ADMIN` (clinical sub-routes stricter) | allow both |
| `permissions.ts` (`AppRole`, `can()`, `requireRole`) | 6–71, 112–148 | `ADMIN \| STAFF \| PATIENT` | Add `DOCTOR`, `roles[]`, `activeRole`, granular clinical/admin perms | allow both |
| `auth.middleware.ts` (`requireRole`) | 60–70 | Checks `req.user.role` | Check `activeRole` or `req.user.roles.some(...)` | allow both |
| `admin.routes.ts` (`/dashboard`, `/search`) | 39, 125 | `ADMIN` | `/dashboard` `ADMIN \| DOCTOR` (filtered); `/search` `ADMIN \| DOCTOR \| STAFF` | allow both |
| `admin.routes.ts` (`/walk-in/**`, `/sync-calendar`) | 185, 286, 339 | `ADMIN \| STAFF` | `ADMIN \| DOCTOR \| STAFF` | allow both |
| `appointments.routes.ts` (`/:id/notes` POST) | 942 | `ADMIN` | `DOCTOR` (writes); `ADMIN` read-only audited | move to DOCTOR |
| `appointments.routes.ts` (`/:id`, `/:id/notes` GET) | 578, 929 | `ADMIN \| STAFF` | `DOCTOR` (+ `ADMIN` audited); strip `clinicalNotes` for `STAFF` | move to DOCTOR |
| `appointments.routes.ts` (`today`, `search`, `list`, `status`, `reschedule`, `send-precautions`) | 260–1031 | `ADMIN \| STAFF` | `ADMIN \| DOCTOR \| STAFF` (scope doctor views by `doctorId`) | allow both |
| `patients.routes.ts` (`GET /:id`, `GET /:id/history`) | 14, 69 | `ADMIN \| STAFF` | `ADMIN \| DOCTOR \| STAFF`; omit `clinicalNotes` for `STAFF` | allow both |
| `patients.routes.ts` (`PATCH /:id`) | 42 | `ADMIN` | `DOCTOR \| ADMIN` (medical alerts) | allow both |
| `patient-treatments.routes.ts` (`POST /`, `GET /:id`, `POST /:id/payments`) | 10, 52, 109 | `ADMIN \| STAFF` | Clinical plan create/status -> `DOCTOR`; `POST /:id/payments` -> `STAFF \| ADMIN` | move to DOCTOR / allow both |
| `doctors.routes.ts` (`GET /admin/all`; `POST/PATCH/DELETE`) | 63, 93–148 | `ADMIN \| STAFF`; `ADMIN` | `GET` all; CRUD `ADMIN` only | admin only / unchanged |
| `staff.routes.ts` (`GET/POST/PUT/DELETE /`) | 175–298 | `ADMIN` | `ADMIN` only (manage `DOCTOR` & `STAFF` roles) | admin only |
| `treatments.routes.ts` (`POST/PUT/PATCH/DELETE`), `settings.routes.ts` (`PUT`, holidays) | 58–112; 177–336 | `ADMIN` | `ADMIN` only | admin only |
| `inventory.routes.ts` (`POST/PATCH/DELETE`), `upload.routes.ts` | 21–67; 40 | `ADMIN` | `ADMIN` only (avatar/service upload `ADMIN`) | admin only |
| `app/api/expenses/**`, `refunds`, `closing` (except `/submit`), `reports/**`, `backup`, `recalls`, `notifications/logs`, `staff-accounts`, `before-after` | all | `ADMIN` | `ADMIN` only (`recalls` & `before-after` optionally `DOCTOR \| ADMIN`) | admin only |
| `app/api/doctor-availability` | 12–42 | `ADMIN` | `DOCTOR` (own leave) \| `ADMIN` (any doctor) | allow both |
| `app/api/prescriptions` (`GET`, `POST`), `patient-files` | 9, 24; 9–24 | `GET ADMIN \| STAFF`, `POST ADMIN`; `ADMIN` | `POST` Rx -> `DOCTOR`; `GET` Rx/files -> `DOCTOR` + `ADMIN` audited | move to DOCTOR |
| `app/api/consents`, `waitlist`, `lab-orders` (`GET`/`PATCH`), `closing/submit`, `patient-records` | various | `ADMIN \| STAFF` | Add `DOCTOR` where clinical (`consents`, `lab-orders`, `patient-records`) | allow both |
| Server Actions: `revenue.ts` vs `appointments.ts`, `patients.ts`, `billing.ts` | 8; 12, 23, 60 | `ADMIN`; `ADMIN \| STAFF` | `revenue` -> `ADMIN`; others -> `ADMIN \| DOCTOR \| STAFF` | unchanged / allow both |
| RSC pages: `/admin/patients/**`, `/admin/appointments`, `/admin` | — | `ADMIN` | Move clinical workspace to `/doctor/**`; `/admin` requires `activeRole=ADMIN` | move to DOCTOR / admin only |

## 4. Clinical Features & `STAFF` Exposure
- **Write/Read map**: Notes + Odontogram written via `ClinicalNoteDialog` -> `POST /api/appointments/:id/notes` (`ADMIN` now -> `DOCTOR`). Rx written via `PrescriptionsSection` -> `POST /api/prescriptions` (`ADMIN` now -> `DOCTOR`). Plans created via `CreateTreatmentPlan` -> `POST /api/patient-treatments` (`ADMIN | STAFF` -> `DOCTOR`). After split: `DOCTOR` writes; `ADMIN` read-only with `AuditLog` view log; `STAFF` sees `medicalAlerts`/`allergies`/`medications` banner only.
- **Exact places `STAFF` currently receives `clinicalNotes` text**:
  1. `frontend/app/staff/appointments/page.tsx:66-90` (`clinicalNotes` queried & serialized to client).
  2. `frontend/lib/data/patientClinicalData.ts:32` (`loadPatientProfileBundle(..., "STAFF")` includes `clinicalNotes`).
  3. `backend/src/routes/appointments.routes.ts:578` (`GET /api/appointments/:id` sends `clinicalNotes` when `isClinicStaff`).
  4. `backend/src/routes/appointments.routes.ts:929` (`GET /api/appointments/:id/notes` allows `STAFF`).
  5. `backend/src/routes/patients.routes.ts:98,125` (`GET /api/patients/:id/history` allows `STAFF` and includes `clinicalNotes`).

## 5. Pages & Components Routing Split
| Workspace | Routes / Pages | Reusable Shared Components |
|---|---|---|
| `/doctor` (new) | `/doctor` (dashboard), `/doctor/appointments`, `/doctor/patients`, `/doctor/patients/[id]`, `/doctor/schedule` (own leave), `/doctor/lab-orders`, `/doctor/waitlist` | `ClinicDashboard`, `AppointmentsTable`, `PatientProfileView`, `ClinicalNoteDialog`, `OdontogramChart`, `PatientClinicalWorkspace`, `LabOrdersPanel`, `WaitlistPanel` |
| `/admin` (owner mode) | `/admin` (ops+finance), `/admin/doctors` (new CRUD, currently redirects to `/admin/settings`), `/admin/staff`, `/admin/services`, `/admin/revenue`, `/admin/expenses`, `/admin/closing`, `/admin/recalls`, `/admin/notifications`, `/admin/feedback`, `/admin/settings`, `/admin/walk-in` | `ReportsView`, `ExpensesView`, `ClosingView`, `StaffAccountsPanel`, `SettingsForm`, `FeedbackPanel`, `RecallsPanel` |
| `/staff` (unchanged desk) | `/staff`, `/staff/book`, `/staff/appointments`, `/staff/waitlist`, `/staff/lab-orders`, `/staff/patients/**`, `/staff/doctors`, `/staff/closing` | `ClinicDashboard("STAFF")`, `AppointmentsTable`, `ClosingView("STAFF")` |

## 6. Doctor References, Hardcoding & Global Schedules
- **Model gaps**: `Appointment.doctorId` exists (64 rows `doc-sheriyaar`, **2 rows `NULL`**). `ClinicalNote` (via `Appointment`), `PatientTreatment`, `Prescription` (`prescribedById` -> `User`, `doctorName`/`doctorPmdc` snapshot), `LabOrder`, `WaitlistEntry` lack `doctorId`.
- **Single-doctor assumptions**: `getClinicProfile()` (`clinic.ts:36`), `admin/settings/page.tsx:26` (`where: { isLead: true }`), `Header.tsx:148` (`clinicProfile.doctor`), `prescriptions.ts:35` (uses clinic lead doctor instead of acting doctor), `ReceiptDialog.tsx:98` & `billing.ts:317` & `appointments.routes.ts:1009,1061` (`"Attending Dentist"`), `n8n.ts:27`, `googleCalendar.ts:12,56` (`role: 'ADMIN'`).
- **Clinic-wide schedule**: `SystemSettings` (`workDayStart/End`, `breakStart/End`, `slotDurationMin`, `bufferMin`, `weeklyWorkingDays`) & `ClinicHoliday` are clinic-wide; `Doctor` only has display string `schedule` + `unavailableFrom/To/Reason`.
- **Booking paths needing `doctorId`**: `GET /api/appointments/availability`, `POST /api/appointments`, `PATCH /api/appointments/:id/reschedule`, `bot.routes.ts` (`/check-availability`, `/book-appointment`, `/reschedule`), `BookingForm.tsx`, `WalkInBookingForm.tsx`, `StaffBookAppointmentModal.tsx`, `SchedulePatientSessionDialog.tsx`.

## 7. Double-Booking Mechanics & Per-Doctor Changes
- **Advisory lock**: `bookingService.ts:145-146` uses `slot_${date}_${time}` (blocks all doctors concurrently -> change to `slot_${targetDoctorId}_${date}_${time}`).
- **Overlap queries**: `bookingService.ts:196-204`, `appointments.routes.ts:199,807`, `bot.routes.ts:210,444` have **no `doctorId` filter**.
- **DB constraint**: `Appointment_no_overlap_active` is `EXCLUDE USING gist (tsrange("startTime", "endTime", '[)') WITH &&) WHERE (status <> 'CANCELLED')` — global! Must alter to `EXCLUDE USING gist ("doctorId" WITH =, tsrange("startTime", "endTime", '[)') WITH &&) WHERE (status <> 'CANCELLED')` (`btree_gist` + non-null `doctorId`).

## 8. Bot & n8n
- **Workflow endpoints (`n8n-workflow-updated.json`)**: `GET /api/bot/daily-reminders`, `POST /api/bot/check-availability`, `POST /api/bot/book-appointment`, `PATCH /api/bot/cancel`, `PATCH /api/bot/reschedule` (plus `GET /api/bot/reminders` in `bot.routes.ts`).
- **Auth**: `botAuthMiddleware` (`Bearer N8N_SECRET_KEY`, timing-safe). Does not require `ADMIN` login, but `createAppointment`/`reschedule` call `googleCalendar.ts` which queries `User.role = "ADMIN"`.
- **Availability duplication**: **Yes, duplicated** (`appointments.routes.ts:108` vs `bot.routes.ts:117` vs `bookingService.ts:122`); neither shares one slot-calculation helper and `bot.routes.ts:434` still hardcodes Sunday off check instead of `weeklyWorkingDays`.

## 9. Session Impact
Existing cookies store `{id, email, name, role, tokenVersion}`. `middleware.ts` checks `session.role === "ADMIN"` directly without querying DB. Changing `role` from `ADMIN` to `DOCTOR` or requiring `activeRole` will immediately redirect active owners to `/login` or return `403` until token refresh/re-login unless middleware/helpers default `activeRole = session.activeRole ?? session.role` and allow transitional tokens (or force clean re-login via `tokenVersion` bump).

## 10. Data Migration Needs
1. Add `DOCTOR` to `Role` enum; add `roles Role[]` (or `secondaryRole Role?` / multi-role array) + `User.doctorId` (unique FK -> `Doctor.id`) or `Doctor.userId` (unique FK -> `User.id`).
2. Update `Dr. Sheriyaar` (`ADMIN`) to hold `[DOCTOR, ADMIN]` with `doctorId = 'doc-sheriyaar'`.
3. Backfill `Appointment.doctorId = 'doc-sheriyaar'` for the 2 `NULL` rows, then set `Appointment.doctorId` non-null before updating `Appointment_no_overlap_active`.
4. Add nullable `doctorId` to `PatientTreatment`, `Prescription`, `LabOrder`, `WaitlistEntry`; backfill `Prescription.doctorId` / `LabOrder.doctorId` from linked `Appointment.doctorId` or `doc-sheriyaar`.

## 11. Risks & Lock-Out Scenarios
1. **Owner locked out of Admin or Clinical**: If `Dr. Sheriyaar` is migrated to `role = DOCTOR` without multi-role support (`roles[]`) or `activeRole` switch, owner loses access to Finance/Settings/Staff; conversely if admin-mode timeout logs them out instead of reverting `activeRole` to `DOCTOR`, active chair workflow interrupts.
2. **Global DB exclusion constraint (`Appointment_no_overlap_active`)**: Adding a 2nd doctor fails with Postgres `23P01` on concurrent slots unless constraint + advisory lock + overlap queries + availability check all include `doctorId`.
3. **2 existing `Appointment` rows with `doctorId = NULL`**: Altering `Appointment_no_overlap_active` (`"doctorId" WITH =`) fails or skips overlap checks unless null rows are backfilled first.
4. **`STAFF` clinical text leak**: Even if UI hides tabs, 5 backend/RSC paths still serialize `clinicalNotes` to `STAFF`.
5. **Single-doctor settings & Google Calendar coupling**: `admin/settings/page.tsx` edits `isLead` doctor, `prescriptions.ts` stamps `getClinicProfile().doctor`, and `googleCalendar.ts` reads `role: "ADMIN"` tokens instead of the appointment's doctor's `User`.

## 12. Proposed Minimal Design (Additive, Backward Compatible)
- **Multi-role**: Keep `User.role` as primary landing role (`DOCTOR` for doctors, `ADMIN` for non-doctor owner if any, `STAFF`, `PATIENT`), add `User.roles Role[]` (default empty, backfilled `[DOCTOR, ADMIN]` for Dr. Sheriyaar, `[STAFF]` for staff) + `Doctor.userId String? @unique`.
- **Session & Admin Switch**: JWT carries `{ id, role, roles, activeRole, adminElevatedUntil?, tokenVersion }`. Doctors land on `/doctor` (`activeRole = "DOCTOR"`). `"Switch to admin"` prompts password re-entry (`POST /api/auth/elevate-admin`), sets `activeRole = "ADMIN"` + `adminElevatedUntil = now + 30m`, writes `AuditLog`; expiry or `"Back to Doctor"` reverts `activeRole` to `"DOCTOR"` without logging out.
- **Routes**: New `/doctor/**` workspace sharing `features/**` & `components/admin/shared`; `/admin/**` requires `activeRole === "ADMIN"` & `"ADMIN" in roles`; `/admin/doctors` unlocked as multi-doctor CRUD.
- **Per-doctor schedule inheritance**: `Doctor` adds nullable `workDayStart`, `workDayEnd`, `breakStart`, `breakEnd`, `weeklyWorkingDays`, `slotDurationMin`, `bufferMin` falling back to `SystemSettings` when `null`. Booking UI hides doctor selector automatically when active bookable doctors `<= 1`.

## 13. Implementation Order & Verification
1. **Schema & Data Migration (`S`)**: Add `Role.DOCTOR`, `User.roles`, `Doctor.userId`, per-doctor schedule overrides, nullable `doctorId` on clinical tables; backfill 2 `NULL` appointments + Dr. Sheriyaar `[DOCTOR, ADMIN]`; update `Appointment_no_overlap_active`. *Test*: migration apply + Prisma query check + overlapping slot for Doc A vs Doc B succeeds, same doctor fails.
2. **Auth, Session & RBAC (`M`)**: Update JWT (`roles`, `activeRole`, `adminElevatedUntil`), `middleware.ts`, `permissions.ts`, `auth.middleware.ts`, and `elevate-admin` / `switch-role` endpoints + AuditLog. *Test*: doctor login lands on `/doctor`, blocked from `/admin` until password re-entry, auto-reverts on timeout, `STAFF` gets 403 on clinical notes.
3. **Strip `STAFF` clinical note leaks & Doctor Workspace (`M`)**: Remove `clinicalNotes` from 5 `STAFF` loaders/routes; mount `/doctor/**` pages + sidebar + Header role switcher; update `ClinicalNote`/`Prescription` to stamp acting `doctorId`. *Test*: `STAFF` API responses contain no `clinicalNotes`; doctor writes note/Rx/plan; admin read-only writes `AuditLog`.
4. **Shared Availability Engine & Multi-Doctor Booking (`L`)**: Extract single `getDoctorSlots()` used by website, staff booking, `bookingService.ts`, and `bot.routes.ts`; scope advisory lock & reschedule checks by `doctorId`; keep doctor selector hidden when `activeDoctors.length <= 1`; add `/admin/doctors` CRUD. *Test*: 1-doctor booking flow unchanged; with 2 seeded doctors, selector appears and concurrent slots work independently.
