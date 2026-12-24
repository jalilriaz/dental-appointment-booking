# Ongoing Treatment Episodes & Grouped Visit History Plan (`1A + 2A + 3A`)

## Overview
Replace rigid hardcoded `defaultSessions` / `"Single Visit"` behavior with an **open-ended Episode-of-Care (`PatientTreatment`) workflow** where:
- **No Fixed Session Cap:** Any treatment can finish in 1 visit or continue across as many visits (`Visit #1`, `Visit #2`, `Visit #3`…) as clinically required until marked **Case Complete**.
- **`1A` (Clinical Continuation & Scheduling):** Doctors choose **"Ongoing — Needs Next Session"** or **"Final Visit — Case Complete"** when completing a visit or saving clinical notes; either the Doctor (directly from the card) or Reception (prompted at Checkout) can schedule the next visit.
- **`2A` (Unified Case Card + Visit Timeline):** Doctor Portal (`/doctor/patients/[id]`), Admin Patient Profile, and Reception `PatientHistoryDialog` group all visits of an ongoing/multi-visit treatment under **one parent Treatment Case card** with a nested visit timeline (`Visit #1 → Visit #2 → Visit #3`), while true 1-visit procedures remain compact single cards.
- **`3A` (Smart Auto-Linking + Separate-Case Override):** Follow-up bookings for the same treatment auto-attach to the patient's active `IN_PROGRESS` case (preventing duplicate PKR 90,000 charges), with an explicit **"Start as separate new treatment case"** checkbox for parallel treatments on a different tooth.

## Project Type
**WEB** (Full-Stack Next.js App Router Frontend + Express/Prisma PostgreSQL Backend — **No mobile agent**)

## Success Criteria
1. **Zero Duplicate Top-Level Cards for One Case:** On `/doctor/patients/16117488-e75c-416c-86a4-559266c5e9f2`, the 3 *American Implant Kit* visits render inside **one** *American Implant Kit* Ongoing Case card (`Visit #1 · Completed`, `Visit #2 · Scheduled`, `Visit #3 · Scheduled`) with `+ Book Next Session` and `Mark Case Complete` controls.
2. **Open-Ended Visit Numbering:** Follow-up sessions display `Visit #1`, `Visit #2`, `Visit #3`… without `"Session 4 of 3"` overflow or premature `"Single Visit"` closure.
3. **Single Package Billing Protection:** Follow-up visits linked to an `IN_PROGRESS` case carry `price = 0` at the appointment row level and settle installments against the single `PatientTreatment.totalCost` balance.
4. **Doctor → Reception Handoff:** Marking a visit *"Ongoing — Needs Next Session"* keeps `PatientTreatment.clinicalStatus = IN_PROGRESS` during Reception Checkout and highlights next-session scheduling.
5. **Parallel Same-Treatment Override:** Checking *"Start as separate new treatment case"* (`skipActivePlan: true`) creates a distinct case when treating a second tooth concurrently.

## Tech Stack & Architecture
- **Database / ORM:** PostgreSQL + Prisma (`PatientTreatment` as Episode-of-Care parent, `Appointment` as individual visit child via `patientTreatmentId` & `sessionNumber`).
- **Backend API:** Express + TypeScript (`backend/src/lib/bookingService.ts`, `appointments.routes.ts`, `patient-treatments.routes.ts`) + Next.js Route Handlers / Server Actions (`frontend/app/api/doctor/...`, `frontend/app/actions/billing.ts`).
- **Frontend UI:** Next.js App Router, React, TypeScript, Tailwind CSS (Clinical Teal / Emerald / Slate palette — strict Purple Ban compliance).

## File Structure (Affected Files)
```plaintext
backend/
├── prisma/
│   └── seed.ts                                      # Sync durationMin & isMultiSession defaults from catalog
├── scripts/
│   └── backfill-treatment-episodes.ts               # Sync live DB treatments + merge existing multi-visit implant records
└── src/
    ├── lib/
    │   └── bookingService.ts                        # Open-ended Visit #N labeling, auto-link active case, skipActivePlan support
    └── routes/
        ├── appointments.routes.ts                   # Pass skipActivePlan & patientTreatmentId in /doctor-book & standard book
        ├── admin.routes.ts                          # Pass skipActivePlan in /api/admin/walk-in
        ├── bot.routes.ts                            # Smart patient-context active-case match for generic WhatsApp follow-ups
        └── patient-treatments.routes.ts             # PATCH /:id/clinical-status (complete / reopen ongoing case with RBAC)

frontend/
├── prisma/
│   └── seed.ts                                      # Keep frontend seed aligned with backend catalog
├── app/
│   ├── actions/
│   │   └── billing.ts                               # Respect IN_PROGRESS case status; remove forced "Single Visit" closure on ongoing cases
│   └── api/
│       └── doctor/
│           └── appointments/[id]/
│               ├── status/route.ts                  # Accept caseOutcome ("ONGOING" | "COMPLETED") on visit completion
│               └── notes/route.ts                   # Accept caseOutcome ("ONGOING" | "COMPLETED") when saving notes
└── components/
    ├── admin/
    │   ├── ClinicalNoteDialog.tsx                   # Outcome toggle ("Ongoing — Needs Next Session" vs "Case Complete")
    │   └── patients/
    │       └── PatientProfileView.tsx               # Unified Treatment Case cards with nested Visit #1..#N timeline + "+ Book Next Session"
    └── shared/
        ├── SchedulePatientSessionDialog.tsx         # Active-case auto-link banner + "Start as separate new case" checkbox
        ├── CheckoutDialog.tsx                       # Open-ended ongoing case checkout (no rigid totalSessions cap) + doctor follow-up prompt
        └── PatientHistoryDialog.tsx                 # Grouped case timeline consistency in Staff/Admin quick-history modal
```

---

## Task Breakdown

### Task 1: Catalog Sync & Existing Episode Backfill — ✅ DONE
- **Task ID:** `T1`
- **Agent:** `@database-architect`
- **Skills:** `database-design`, `clean-code`
- **Priority:** `P0`
- **Dependencies:** None
- **INPUT:** `frontend/lib/treatmentsData.ts`, `backend/prisma/seed.ts`, `frontend/prisma/seed.ts`, live PostgreSQL `Treatment` & `Appointment` rows.
- **OUTPUT:**
  - Update `backend/prisma/seed.ts` and `frontend/prisma/seed.ts` so realistic `durationMin` and initial `isMultiSession` hints are seeded (without enforcing fixed `defaultSessions` caps).
  - Create and run `backend/scripts/backfill-treatment-episodes.ts` (idempotent) to:
    1. Sync `durationMin` and `isMultiSession` hints on the 20 live `Treatment` rows.
    2. Group unlinked duplicate multi-visit appointments (such as the 3 *American Implant Kit* visits on patient `16117488-e75c-416c-86a4-559266c5e9f2`) under a single `IN_PROGRESS` `PatientTreatment` episode (`Visit #1`, `Visit #2`, `Visit #3`) with follow-up appointment row `price = 0` so total billed equals one implant package (`PKR 90,000`), not `3 × 90,000`.
- **VERIFY:** Query PostgreSQL for patient `16117488-e75c-416c-86a4-559266c5e9f2` and confirm 1 `PatientTreatment` (`IN_PROGRESS`) owns all 3 *American Implant Kit* appointments ordered `Visit #1..#3`.
- **Rollback:** Transaction-wrapped script; restore original `patientTreatmentId` / `sessionLabel` snapshot logged prior to update.

---

### Task 1B: Dental Lab Orders Upgrade & Searchable Patient Picker (`1A + 2A + 3A`) — ✅ DONE
- **Task ID:** `T1B`
- **Agent:** `@frontend-specialist` + `@backend-specialist`
- **Skills:** `frontend-design`, `react-best-practices`, `api-patterns`, `clean-code`
- **Priority:** `P1`
- **Dependencies:** `T1`
- **OUTPUT:**
  - Fixed 1-row Radix `Select` viewport height clipping in `frontend/components/ui/select.tsx`.
  - Built searchable, grouped Patient Picker (`Active Prosthetic / Implant / Ortho Cases` prioritized first + `All / Lab Cases` filter + active case badge & `appointmentId` linking) in `LabOrderDialog.tsx` and `polishData.ts`.
  - Added 1-tap Dental Work Type presets (smart-highlighted per active procedure), FDI Tooth # chart selector, and VITA/Bleach Shade chips.
  - Enabled chairside Doctor actions (`Edit` / `Cancel` on `REQUESTED`; `Mark Seated` / `Adjustment` return on `RECEIVED`, with strict `403` cost & cross-doctor isolation), 4-step visual progress bar, overdue alerts, and clickable patient chart links in `LabOrdersPanel.tsx` and `frontend/app/api/lab-orders/[id]/route.ts`.

---

### Task 2: Open-Ended Auto-Linking & Separate-Case Override in Booking Engine (`3A`) — ✅ DONE
- **Task ID:** `T2`
- **Agent:** `@backend-specialist`
- **Skills:** `api-patterns`, `nodejs-best-practices`, `clean-code`
- **Priority:** `P1`
- **Dependencies:** `T1`
- **INPUT:** `backend/src/lib/bookingService.ts`, `backend/src/routes/appointments.routes.ts`, `backend/src/routes/admin.routes.ts`.
- **OUTPUT:**
  - In `bookingService.ts`:
    - When `skipActivePlan` is **not** set, auto-detect either:
      - An existing `PatientTreatment` with `clinicalStatus = "IN_PROGRESS"` for `(patientId, treatmentId)`, **or**
      - An existing active uncancelled/unmissed `Appointment` for `(patientId, treatmentId)` that is not yet closed as a single-visit case (auto-promoting both into one `IN_PROGRESS` `PatientTreatment` episode so Visit #1 and Visit #2 link immediately even before Visit #1 is checked out).
    - Compute open-ended visit numbers (`Visit #1`, `Visit #2`, `Visit #3`…) based on active visits (excluding `CANCELLED` and `Not_Visited`), updating `PatientTreatment.totalSessions` dynamically to match active visit count instead of `"Session X of Y"`.
    - Set follow-up visit `Appointment.price = 0` when linked to an existing `PatientTreatment` so package cost is billed only once.
  - Accept `skipActivePlan?: boolean` in `/api/appointments/doctor-book`, `/api/appointments`, and `/api/admin/walk-in` so Staff/Doctor can explicitly start a parallel case on another tooth.
  - In `backend/src/routes/bot.routes.ts` (`/api/bot/book-appointment`): keep all n8n request/response contracts 100% unchanged, and add patient-aware active-case resolution so if a patient with an ongoing *American Implant Kit* texts generic *"next implant session"* or *"follow-up visit"* on WhatsApp, it resolves to their active ongoing treatment instead of defaulting to *German Implant Kit* or *General Consultation*.
- **VERIFY:** Book a follow-up for an active case → links as `Visit #N` with `price = 0`; book with `skipActivePlan: true` → creates a separate new case thread.
- **Rollback:** Revert `bookingService.ts` and route schema additions via `git checkout`.

---

### Task 3: Doctor Clinical Continuation API & Checkout Alignment (`1A`) — ✅ DONE
- **Task ID:** `T3`
- **Agent:** `@backend-specialist`
- **Skills:** `api-patterns`, `nodejs-best-practices`, `clean-code`
- **Priority:** `P1`
- **Dependencies:** `T1`
- **INPUT:** `frontend/app/api/doctor/appointments/[id]/status/route.ts`, `frontend/app/api/doctor/appointments/[id]/notes/route.ts`, `backend/src/routes/patient-treatments.routes.ts`, `frontend/app/actions/billing.ts`.
- **OUTPUT:**
  - Extend Doctor `PATCH .../status` and `POST .../notes` with optional `caseOutcome?: "ONGOING" | "COMPLETED"`:
    - If `"ONGOING"`: ensure an `IN_PROGRESS` `PatientTreatment` exists and links this appointment (`Visit #1` if new), keeping the case open regardless of treatment type.
    - If `"COMPLETED"`: mark the linked `PatientTreatment.clinicalStatus = "COMPLETED"` (and `status = "COMPLETED"` if financially settled, or keep financial balance trackable while clinically completed).
  - Add `PATCH /api/patient-treatments/:id/clinical-status` (`ADMIN`, `STAFF`, `DOCTOR` with strict doctor-patient ownership `403` guard + AuditLog) to mark an ongoing case **Completed** or **Reopen (`IN_PROGRESS`)** directly from the case card header.
  - Update `processCheckout` in `frontend/app/actions/billing.ts` so checking out a visit on an `IN_PROGRESS` case **never** overwrites `sessionLabel` to `"Single Visit"` or prematurely closes `clinicalStatus` unless explicitly completed, and removes rigid `defaultSessions || 10` assumptions.
- **VERIFY:** Doctor marks a visit `"ONGOING"` → Reception checks out partial/full payment → `clinicalStatus` remains `IN_PROGRESS` and label stays `Visit #1`. Doctor B calling status update on Doctor A's unshared patient returns `403`.
- **Rollback:** Revert route handler schemas and `billing.ts` conditional branches.

---

### Task 4: Doctor Visit Outcome Prompt & Next-Session Booking Dialogs (`1A` + `3A`) — ✅ DONE
- **Task ID:** `T4`
- **Agent:** `@frontend-specialist`
- **Skills:** `react-best-practices`, `frontend-design`, `clean-code`
- **Priority:** `P2`
- **Dependencies:** `T2`, `T3`
- **INPUT:** `frontend/components/admin/ClinicalNoteDialog.tsx`, `frontend/components/shared/SchedulePatientSessionDialog.tsx`, `frontend/components/shared/CheckoutDialog.tsx`.
- **OUTPUT:**
  - **`ClinicalNoteDialog.tsx`:** Add a clear clinical outcome selector at the bottom of the charting modal:
    - `Ongoing — Needs Next Session` (with optional *"Save & Book Next Session"* button)
    - `Final Visit — Case Complete`
  - **`PatientProfileView.tsx` Quick Complete Action:** When a Doctor clicks `Complete` on a visit, offer a lightweight 1-click popover/choice: **"Complete Visit (Needs Next Session)"** vs **"Complete Visit & Finish Case"** (defaulting smartly based on whether the treatment is already an active ongoing case or multi-session procedure).
  - **`SchedulePatientSessionDialog.tsx`:**
    - When `plan` is passed (from `+ Book Next Session`), lock onto that case (`Next: Visit #N`).
    - When booking generally (`Book Visit`) and the patient already has an `IN_PROGRESS` case for the selected treatment, show an informative teal banner: *"Active ongoing case found — will attach as Visit #N"* with a checkbox **"Start as separate new treatment case (different tooth)"** (`skipActivePlan`).
  - **`CheckoutDialog.tsx`:** Remove hardcoded `Total Expected Sessions` cap requirement; display open-ended ongoing package summary and highlight *"Ongoing Treatment — Schedule Next Visit"* when `clinicalStatus === "IN_PROGRESS"`.
- **VERIFY:** Complete Visit #1 as `"Ongoing"` in Doctor Portal → click `+ Book Next Session` → books `Visit #2` directly into the same case.
- **Rollback:** Revert dialog prop additions while keeping existing endpoints functional.

---

### Task 5: Unified Treatment Case Cards with Nested Visit Timeline (`2A`) — ✅ DONE
- **Task ID:** `T5`
- **Agent:** `@frontend-specialist`
- **Skills:** `frontend-design`, `react-best-practices`, `tailwind-patterns`, `clean-code`
- **Priority:** `P2`
- **Dependencies:** `T3`, `T4`
- **INPUT:** `frontend/components/admin/patients/PatientProfileView.tsx`, `frontend/components/shared/PatientHistoryDialog.tsx`.
- **OUTPUT:**
  - Refactor `ENCOUNTERS` in `PatientProfileView.tsx` (powers both `/doctor/patients/[id]` and `/admin/patients/[id]`) and `PatientHistoryDialog.tsx`:
    - **Grouped Case Card (for any `IN_PROGRESS` case OR any `PatientTreatment` with 2+ visits):**
      - **Card Header:** Treatment Title (`American Implant Kit`), Case Status Badge (`Ongoing · In Progress` or `Case Completed`), Visit Counter (`3 Visits`), Participating Doctors, **`+ Book Next Session`** CTA (when `Ongoing`), and **`Mark Case Complete` / `Reopen Case`** toggle.
      - **Nested Visit Timeline:** Vertical connected timeline inside the card listing `Visit #1`, `Visit #2`, `Visit #3` chronologically — each showing Date/Time, Doctor badge, Visit Status (`Completed`, `Scheduled`, `In Progress`, `Missed`), per-visit `Start` / `Complete` / `Add or View Notes` actions, and inline charted diagnosis/procedure/Rx summary.
    - **Compact Standalone Card (for 1-visit completed/scheduled procedures with no ongoing plan, e.g., `Basic Scaling`):**
      - Keeps a clean single-card layout without redundant parent/child nesting, plus a *"Continue as Ongoing Case (+ Next Session)"* action if an unexpected follow-up visit is ever needed.
    - Include a quick view filter pill (`Grouped by Treatment` [default] | `Chronological Visits`) so doctors/staff always have instant access to either perspective.
- **VERIFY:** Open `/doctor/patients/16117488-e75c-416c-86a4-559266c5e9f2` → verify the 3 *American Implant Kit* cards collapse into **1 unified Ongoing Case card** with all 3 visits, notes, and `+ Book Next Session` clearly visible, while *Basic Scaling* remains a single compact card below it.
- **Rollback:** Toggle back to flat encounter map component if needed.

---

### Task 6 (Phase X): Verification, Security, & Build Audit — ✅ DONE
- **Task ID:** `T6`
- **Agent:** `@test-engineer` + `@security-auditor`
- **Skills:** `testing-patterns`, `lint-and-validate`, `vulnerability-scanner`
- **Priority:** `P3`
- **Dependencies:** `T1`–`T5`
- **INPUT:** All modified backend & frontend files.
- **OUTPUT & VERIFY:**
  - [x] Type-check & lint both workspaces: `pnpm --filter backend exec tsc --noEmit && pnpm --filter frontend exec tsc --noEmit`
  - [x] Production build check: `pnpm --filter backend build`
  - [x] Run project audit scripts: `security_scan.py` and `ux_audit.py`
  - [x] Verify RBAC & Doctor Isolation (`403` on unauthorized cross-doctor mutations; `DOCTOR` role never sees clinic revenue/profit reports).
  - [x] Verify zero purple/violet colors (`Purple Ban` check) and responsive layout on desktop & mobile viewports.

---

## Phase 2: Optional Lab Order Pricing & Single-Ledger Revenue Reconciliation (`T7`–`T10`)

### Task 7: Optional Lab Order Pricing Across Doctor, Receptionist & Admin (`T7`) — ✅ DONE
- **Task ID:** `T7`
- **Agent:** `@backend-specialist` + `@frontend-specialist`
- **Skills:** `api-patterns`, `frontend-design`, `clean-code`
- **Priority:** `P0`
- **INPUT:** `frontend/lib/data/polishData.ts`, `frontend/app/api/lab-orders/route.ts`, `frontend/app/api/lab-orders/[id]/route.ts`, `frontend/features/polish/LabOrderDialog.tsx`, `frontend/features/polish/LabOrdersPanel.tsx`.
- **OUTPUT:**
  - Allow optional `cost` (`>= 0`, never mandatory) to be viewed, entered, or updated on Lab Orders by `DOCTOR` (strictly scoped to own patients), `STAFF` (Receptionist), and `ADMIN`:
    - When creating/requesting a lab order (`LabOrderDialog`),
    - On **Dispatch to lab** (`REQUESTED → SENT` modal for Receptionist, Doctor, or Admin),
    - On **Mark received** (`SENT / IN_PROGRESS → RECEIVED` modal for Receptionist, Doctor, or Admin — pre-filled if already priced on dispatch so remakes/adjustments never double-charge),
    - Via quick **Set / Edit price** action on active lab orders.
  - Keep `/admin/revenue`, `/api/reports`, and `/admin/expenses` strictly `ADMIN`-only (`403` for `STAFF` and `DOCTOR`).

---

### Task 8: Dedicated Dental Lab Costs Deduction & Breakdown in `/admin/revenue` (`T8`) — ✅ DONE
- **Task ID:** `T8`
- **Agent:** `@backend-specialist` + `@frontend-specialist`
- **Skills:** `database-design`, `frontend-design`, `react-best-practices`, `clean-code`
- **Priority:** `P0`
- **Dependencies:** `T7`
- **INPUT:** `frontend/lib/services/moneyMath.ts`, `frontend/lib/data/financeReports.ts`, `frontend/features/reports/ProfitOverviewTab.tsx`, `frontend/app/api/reports/export/route.ts`, `frontend/features/expenses/ExpenseFormDialog.tsx`.
- **OUTPUT:**
  - Update cash-basis clinic P&L formula: `Net Profit = (Payments Received − Refunds Issued) − Dental Lab Costs − Operating Expenses`.
  - Automatically deduct non-cancelled, dispatched/received Lab Orders (`status` in `SENT`, `IN_PROGRESS`, `RECEIVED`, `DELIVERED` with `cost > 0`), dated by `receivedDate ?? sentDate` without overlap across months and without touching Reception's physical `DailyClosing` cash drawer.
  - Display in `/admin/revenue`:
    - Dedicated **Dental lab costs** KPI card,
    - **Dental Lab Vendor Subtotals** + **Itemized Lab Orders Deduction Table** (*Date, Patient `#Code`, Doctor, Work Type + Tooth # + Shade, Lab Vendor, Status, Deducted Lab Price PKR*),
    - **Lab costs** & **Net after lab** columns in *Revenue by doctor*,
    - CSV export inclusion + duplicate-entry warning banner in `ExpenseFormDialog.tsx` when selecting `LAB_FEES`.

---

### Task 9: Single-Ledger Revenue Unification, Legacy Payment Backfill & Refund/Billing Fixes (`T9`) — ✅ DONE
- **Task ID:** `T9`
- **Agent:** `@database-architect` + `@backend-specialist`
- **Skills:** `database-design`, `api-patterns`, `clean-code`
- **Priority:** `P1`
- **INPUT:** `backend/scripts/backfill-legacy-payments.ts`, `frontend/lib/data/dashboardFinanceQueries.ts`, `frontend/lib/data/dashboardAggregates.ts`, `frontend/lib/data/dashboard.ts`, `backend/src/routes/admin.routes.ts`, `backend/src/routes/patients.routes.ts`, `frontend/lib/receipt.ts`, `frontend/app/actions/billing.ts`, `frontend/components/admin/patients/PatientProfileView.tsx`.
- **OUTPUT:**
  - Run idempotent backfill script to create missing `PatientTreatment` + `Payment` ledger rows for the 3 legacy completed `Rs. 2,500` *Basic Scaling* visits (`Rs. 7,500`) and normalize follow-up linked visit `price = 0`.
  - Unify `/admin` Dashboard KPIs, trend charts, popular-treatment revenue, and outstanding receivables with `/admin/revenue` (`Payment` ledger net of `REFUND`s, removing `take: 25` caps).
  - Fix `REFUND` addition bug in `backend/src/routes/patients.routes.ts` & `frontend/lib/receipt.ts`, and guard linked follow-up `appointment.price` in `billing.ts` & `PatientProfileView.tsx`.

---

### Task 10: Automated Financial Reconciliation & RBAC Verification (`T10`) — ✅ DONE
- **Task ID:** `T10`
- **Agent:** `@test-engineer` + `@security-auditor`
- **Skills:** `testing-patterns`, `lint-and-validate`, `vulnerability-scanner`
- **Priority:** `P1`
- **Dependencies:** `T7`, `T8`, `T9`
- **OUTPUT & VERIFY:**
  - [x] `pnpm --filter backend exec tsc --noEmit`, `pnpm --filter frontend exec tsc --noEmit`, `pnpm --filter backend build` — all exited `0`.
  - [x] `cd frontend && pnpm exec tsx --test lib/services/__tests__/*.test.ts` — `27/27` passed (`0` failed).
  - [x] Live PostgreSQL & HTTP reconciliation passed: `/admin` Dashboard == `/admin/revenue` Net Revenue == Backend `/api/admin/dashboard` (`Rs. 120,500`), Lab Costs == `Rs. 25,700`, Operating Expenses == `Rs. 500`, Net Profit == `Rs. 94,300`, Outstanding == Aging (`Rs. 184,500`), Projected == Collected + Outstanding (`Rs. 305,000`).
  - [x] RBAC verified: `STAFF` and `DOCTOR` receive `403` on `/api/reports` and `/api/expenses`; `ADMIN`, `STAFF`, and scoped `DOCTOR` all see/edit optional lab prices on `/api/lab-orders` and SSR pages.
  - [x] Color ban check (`purple`/`violet`/`indigo`): `0` matches across edited UI files.

## ✅ PHASE X COMPLETE — Phase 1 & Phase 2 Verified
