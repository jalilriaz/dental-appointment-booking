# PLAN: Staff / Receptionist Panel Enhancements (Phase 2)

> **Mode:** Planning Only (No code changes implemented)  
> **Branch:** `feat/admin-staff-clinical-upgrades`  
> **Already Completed:** `/staff/appointments` auto-expire catch-up, `/staff/doctors` SSR hydration, and `/api/closing/petty-cash` front-desk cash outlay logging.

---

## 1. Remaining Weaknesses & Scope

1. **Duplicate 976-Line Booking Modal (`StaffBookAppointmentModal.tsx`):**
   - `/staff/book` uses the modular light-mode `WalkInRegistration`, whereas `/staff/appointments` (`StaffBookAppointmentButton`) and `/staff/doctors` (`StaffDoctorsClient`) open a separate 976-line `StaffBookAppointmentModal`.
2. **No Front-Desk Receivables / Open Balances View:**
   - Receptionists handle patient payments, yet `/staff` has no dedicated **Open Balances** queue (unlike Admin's `Balance Aging` tab in `/admin/revenue`) to follow up on `UNPAID` / `PARTIALLY_PAID` care plans and standalone visits.
3. **Unbounded Queries on `/staff/appointments` & `/staff/patients`:**
   - Both pages load **all** database rows on SSR with no `take` limit and paginate purely client-side.

---

## 2. Before vs. After Comparison

| Area | Current (Before) | Proposed (After) |
| :--- | :--- | :--- |
| **Booking Modal in Staff Appointments & Doctors** | Separate 976-line `StaffBookAppointmentModal.tsx` duplicating search, slot-fetching, and booking logic. | **Unified Booking Modal** wrapping `WalkInRegistration` (supporting optional `preselectedDoctorId` prop) so `/staff/book`, `/staff/appointments`, `/staff/doctors`, and `/admin/walk-in` share one codebase. |
| **Open Balances / Receivables** | No front-desk receivables list; staff must open individual patient profiles. | **New `/staff/receivables` page** (and sidebar link under *Front Desk Operations*) reusing `getAgingReport()` with server-side pagination, search, and direct links to `/staff/patients/[id]` to collect balance. |
| **Appointments & Patients Queries** | `findMany()` loads entire table into memory and slices client-side. | **Server-side paginated** (`skip`/`take` + `count()`) API + `ServerPaginationBar` for `/staff/patients` and `/staff/appointments`. |

---

## 3. Phased Implementation Plan

### Phase 1: Front-Desk Open Balances (`/staff/receivables`)
- **Files:** `frontend/app/staff/receivables/page.tsx`, `frontend/components/staff/StaffSidebar.tsx`, `frontend/features/reports/AgingReportTab.tsx` (or shared `ReceivablesQueue.tsx`), `frontend/app/api/staff/receivables/route.ts`.
- **Tasks:**
  1. Add `Open Balances` link to `StaffSidebar.tsx` (`/staff/receivables`).
  2. Create `/staff/receivables/page.tsx` (`requireRole(["ADMIN", "STAFF"])`) using `getAgingReport()` and linking each patient row to `/staff/patients/[patientId]`.
  3. Add `/api/staff/receivables` (protected by `STAFF | ADMIN`) for server-side pagination & search.

### Phase 2: Consolidate `StaffBookAppointmentModal` onto `WalkInRegistration`
- **Files:** `frontend/components/admin/WalkInRegistration.tsx`, `frontend/components/staff/StaffBookAppointmentButton.tsx`, `frontend/app/staff/doctors/StaffDoctorsClient.tsx`, remove `frontend/components/staff/StaffBookAppointmentModal.tsx`.
- **Tasks:**
  1. Add optional `defaultDoctorId?: string` and `onBooked?: () => void` props to `WalkInRegistration` / `RegisteredPatientWorkspace`.
  2. Replace `StaffBookAppointmentModal` in `StaffBookAppointmentButton` and `StaffDoctorsClient` with a clean `<Dialog>` hosting `WalkInRegistration`.
  3. Delete the redundant 976-line `StaffBookAppointmentModal.tsx`.

### Phase 3: Server-Side Pagination for `/staff/patients` & `/staff/appointments`
- **Files:** `frontend/app/staff/patients/page.tsx`, `frontend/components/patients/PatientsTable.tsx`, `frontend/app/api/patients/route.ts`, `frontend/app/staff/appointments/page.tsx`.
- **Tasks:**
  1. Add paginated query support (`page`, `pageSize`, `search`) to `/api/patients` and `PatientsTable.tsx` using `ServerPaginationBar`.
  2. Cap initial SSR load on `/staff/appointments` with paginated fetch support for historical (`Past & History`) records while keeping `Active Schedule` instant.

### Phase 4: Verification Checklist
- [ ] `npx next typegen && npx tsc --noEmit` passes with 0 errors.
- [ ] `/staff/receivables` loads open balances and links to `/staff/patients/[id]`.
- [ ] Booking from `/staff/appointments`, `/staff/doctors`, and `/staff/book` all use the unified `WalkInRegistration` flow.
- [ ] Pagination and search work cleanly on `/staff/patients` and `/staff/receivables`.
