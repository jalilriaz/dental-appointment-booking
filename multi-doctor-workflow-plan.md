# Multi-Doctor System — Complete 5-Phase Workflow Plan

> **Rule:** Keep `ADMIN` and `STAFF` (receptionist) behavior unchanged. Work in phases and verify each phase before moving to the next.

---

## PHASE 1: DATABASE AND AUTH — ✅ DONE
- **Roles & Relations (`backend/prisma/schema.prisma`, `frontend/prisma/schema.prisma`):**
  - Added `DOCTOR` to `enum Role` (`ADMIN`, `STAFF`, `DOCTOR`, `PATIENT`).
  - Linked `Doctor.userId` one-to-one to `User`.
  - Added `User.primaryDoctorId` for patients (`Appointment.doctorId` already existed).
  - Updated `AuditLog` with `userId`, `role`, `action`, `entity`, `entityId`, `oldValue`, `newValue`, `ip`, `createdAt`.
- **Migration & Backfill (`backend/prisma/migrations/20261215113000_phase1_multi_doctor_auth/migration.sql`):**
  - Assigned existing `Appointment.doctorId` and `User.primaryDoctorId` records to the current lead doctor.
- **Auth & Role Enforcement:**
  - Login redirects: `ADMIN -> /admin`, `STAFF -> /staff`, `DOCTOR -> /doctor` (`frontend/app/login/page.tsx`, `backend/src/routes/auth.routes.ts`).
  - Rejects inactive users, inactive doctors (`403 ACCOUNT_DEACTIVATED`), and `PATIENT` logins (`403 PATIENT_PORTAL_DEPRECATED`).
  - Enforced role checks in Express (`backend/src/lib/auth.ts`, `backend/src/middleware/auth.middleware.ts`) and Next.js (`frontend/lib/auth/permissions.ts`, `frontend/middleware.ts`).

---

## PHASE 2: ADMIN CONTROLS — ✅ DONE
- **Doctor Management (`frontend/app/admin/doctors/page.tsx`, `frontend/features/operations/DoctorsAdminPanel.tsx`):**
  - Create, edit, and deactivate (never hard delete) doctors: name, email, 24h single-use hashed invite link (no plain passwords), specialization, photo (magic-byte + 5MB validated), working days/hours, breaks, and assigned services (`DoctorService`).
  - Deactivating a doctor requires reassigning/cancelling upcoming appointments first (`409` guard), invalidates active sessions (`tokenVersion` increment), blocks login, and hides them from booking.
  - Last-active-admin protection enforced on deactivation and role changes (`frontend/lib/services/staffAccounts.ts`, `backend/src/routes/staff.routes.ts`).
- **Patient Reassignment & Doctor Inspection:**
  - `PATCH /api/admin/patients/[id]/reassign-doctor` + `ReassignDoctorBar.tsx` on `/admin/patients/[id]`.
  - `doctorId` filtering on `/admin/patients` and `/admin/appointments`.
- **Read-Only Audit Logs (`frontend/app/admin/audit-logs/page.tsx`, `frontend/app/api/admin/audit-logs/route.ts`):**
  - Filterable by user, action, and date range; no edit or delete endpoints.

---

## PHASE 3: DOCTOR PANEL (`/doctor`) — ✅ DONE
- **Layout & Navigation:**
  - `frontend/app/doctor/layout.tsx` and `frontend/components/doctor/DoctorSidebar.tsx`.
- **Pages:**
  - `/doctor` — Today's appointments, next patient, and quick stats scoped to the logged-in doctor.
  - `/doctor/calendar` — Calendar showing only this doctor's appointments.
  - `/doctor/patients` & `/doctor/patients/[id]` — Scoped to patients where `primaryDoctorId = doctorId` OR who have an `Appointment` with `doctorId`. Includes search, history, clinical notes, odontogram, treatment plans, prescriptions (create/print), before/after photos, and files.
  - `/doctor/schedule` — View own hours/breaks and submit leave requests for `ADMIN` approval.
- **Actions & Strict Isolation:**
  - Mark own appointments `IN_PROGRESS` / `COMPLETED` and add clinical notes.
  - Block access to billing, refunds, expenses, revenue, settings, staff management, and other doctors' patients (return `403` from APIs).

---

## PHASE 4: BOOKING PER DOCTOR — ✅ DONE
- **Per-Doctor Booking Engine (`backend/src/lib/bookingService.ts`, `backend/src/routes/appointments.routes.ts`):**
  - Public booking flow lets patients choose a specific doctor or **"Any Available"**.
  - Slot generation, breaks, leave dates, and PostgreSQL advisory lock (`pg_advisory_xact_lock`) scoped per doctor.
- **Staff & Admin Booking Screens:**
  - `/staff/book`, `/admin/walk-in`, `/admin/book` can pick any active doctor.
  - Receptionist (`STAFF`) can view all doctors' schedules.
- **Notifications & WhatsApp Bot (`backend/src/routes/bot.routes.ts`, `email.ts`, `n8n.ts`, `googleCalendar.ts`):**
  - Include doctor's name in Email, WhatsApp, and Google Calendar confirmations.
  - Update n8n WhatsApp bot endpoints (`/api/bot/check-availability`, `/api/bot/book-appointment`) to support doctor selection.

---

## PHASE 5: AUDIT AND TESTING — ✅ DONEb
- **Full AuditLog Coverage:**
  - Log `login`, create/update/delete of `patients`, `appointments`, `prescriptions`, `payments`, `refunds`, `doctor reassignment`, and `role/account changes`.
- **Seed Data & Isolation Verification (`backend/prisma/seed.ts`):**
  - Seed 2 doctors, 1 receptionist (`STAFF`), and 1 admin (`ADMIN`).
  - Run test checklist proving Doctor A cannot view or mutate Doctor B's patients/appointments via the UI or direct API calls (`403`).
