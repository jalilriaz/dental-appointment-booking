# Step 3 Verification & Closure Report

**Branch**: `phase6/role-split` | **Test DB**: `elitedental_phase6_test` | **Live DB**: `elitedental` (`npx prisma migrate status`: 19 migrations, up to date)

---

## 1. Full 25-Endpoint × 7-Role Test Matrix (`scripts/test-step3-matrix.ts` on `elitedental_phase6_test`)

| Endpoint / Action | owner_doctor | owner_elevated | admin_only | doctor_only | staff | patient | unauth | Pass |
|---|---|---|---|---|---|---|---|---|
| `GET /api/admin/dashboard` | 403 | 200 | 200 | 403 | 403 | 403 | 401 | PASS |
| `GET /api/staff` | 403 | 200 | 200 | 403 | 403 | 403 | 401 | PASS |
| `PUT /api/settings` | 403 | 200 | 200 | 403 | 403 | 403 | 401 | PASS |
| `GET /api/appointments/:id` | 200 | 200 | 200 | 200 | 200 | 200 | 401 | PASS |
| `GET /api/appointments/:id/notes` | 200 | 200 | 200 | 200 | 403 | 403 | 401 | PASS |
| `POST /api/appointments/:id/notes` | 201 | 403 | 403 | 201 | 403 | 403 | 401 | PASS |
| `PATCH /api/appointments/:id/follow-up` | 200 | 403 | 403 | 200 | 403 | 403 | 401 | PASS |
| `PATCH /api/appointments/:id/status` (`IN_PROGRESS`) | 200 | 403 | 403 | 200 | 403 | 403 | 401 | PASS |
| `GET /api/patients/:id/history` | 200 | 200 | 200 | 200 | 200 | 403 | 401 | PASS |
| `PATCH /api/patients/:id` | 200 | 200 | 200 | 200 | 403 | 403 | 401 | PASS |
| `GET /api/prescriptions` (Next) | 200 | 200 | 200 | 200 | 403 | 403 | 401 | PASS |
| `POST /api/prescriptions` (Next) | 400 | 403 | 403 | 400 | 403 | 403 | 401 | PASS |
| `GET /api/lab-orders` (Next) | 200 | 200 | 200 | 200 | 200 | 403 | 401 | PASS |
| `POST /api/lab-orders` (Next) | 201 | 201 | 201 | 201 | 201 | 403 | 401 | PASS |
| `PATCH /api/lab-orders/:id` cost (Next) | 403 | 200 | 200 | 403 | 403 | 403 | 401 | PASS |
| `PATCH /api/lab-orders/:id` status (Next) | 200 | 200 | 200 | 200 | 200 | 403 | 401 | PASS |
| `GET /api/patient-files` (Next) | 200 | 200 | 200 | 200 | 403 | 403 | 401 | PASS |
| `POST /api/consents` (Next) | 201 | 403 | 403 | 201 | 403 | 403 | 401 | PASS |
| `PATCH /api/before-after` publish (Next) | 403 | 400 | 400 | 403 | 403 | 403 | 401 | PASS |
| `GET /api/waitlist` (disabled) | 404 | 404 | 404 | 404 | 404 | 404 | 404 | PASS |
| `POST /api/waitlist` (disabled) | 404 | 404 | 404 | 404 | 404 | 404 | 404 | PASS |
| `GET /api/closing/submit` (Next) | 403 | 200 | 200 | 403 | 200 | 403 | 401 | PASS |
| `PUT /api/settings/rules` (Next) | 403 | 200 | 200 | 403 | 403 | 403 | 401 | PASS |
| `GET /api/doctor-availability` (Next) | 403 | 200 | 200 | 403 | 403 | 403 | 401 | PASS |
| `PATCH /api/patient-records/:id` (Next) | 200 | 200 | 200 | 200 | 403 | 403 | 401 | PASS |

**Coverage check**: All protected Express & Next.js endpoints above covered (`25/25 PASS`). Server actions (`checkoutAppointment`, `changeAppointmentStatusAction`, `registerNewPatient`) are guarded by `requireActionRole(["ADMIN", "DOCTOR", "STAFF"])`.

---

## 2. Lab Fee & Expense Edge Cases (Verified on `elitedental_phase6_test`)
- **Expense date used**: Fee entry date (`new Date()` when `Expense` is created; existing `expenseDate` preserved on updates). Profit reports sum `Expense` where `deletedAt IS NULL`, so each active lab fee is counted **once**.
- **Delete policy chosen**: **Block deleting a lab-linked expense** from the Expenses screen (`DELETE /api/expenses/:id` returns `409`: `"Cannot delete an expense linked to a lab order. Cancel or update the lab order fee instead."`).
- **Automated test results**:
  - `a. Cancel voids expense`: `voidedOnCancel=true` (`Expense.deletedAt` set, `VOID_LAB_EXPENSE` audit logged).
  - `b. Fee update`: `initialExp=6500, updatedSameExp=7200` (same `Expense` updated, `UPDATE_LAB_EXPENSE` audit logged).
  - `c. Closed day lock`: `closedDay=409` (`"Day 2026-12-01 is closed and locked. Reopen it in Daily Closing before modifying entries."`).
  - `d. Delete linked expense`: `delBlocked=409`.
  - `e/f. AuditLog samples`:
    - Lab status: `{"status":"CANCELLED","costChanged":false,"previousStatus":"SENT"}`
    - `waitlistEnabled`: `{"updatedFields":["waitlistEnabled"],"waitlistEnabled":{"newValue":false,"oldValue":true}}`

---

## 3. Earlier Fixes & Step 3 Closure Items
- `BG_POLL_TEST`: `pollNotExtended=true, adminExtended=true, nonGetWithHeaderExtended=true`
- `STAFF_LEAK_TEST`: `clean=true, alertsAndFollowUpVisible=true`, `PATIENT_FOLLOWUP_EXCLUDED: excluded=true`
- `LAB_COST_TEST`: `staff=null, doctor=null, admin=5000`
- `ADMIN_CLINICAL_AUDIT_DEDUP`: `calls=6, auditRows=3` (10-min window)
- `WAITLIST_TOGGLE_TEST`: `onAdmin=200, onStaff=200, onPat=403, offAdmin=404`
- `STAFF_COMPLETE_FALLBACK_TEST`: `falseStatus=403, noReasonStatus=400, withReasonStatus=200`
- **Patient files (`STAFF`)**: Cannot upload, view/list, or download (`403` in `patient-files/route.ts`, `[id]/route.ts`, `[id]/download/route.ts`; omitted in `patientClinicalData.ts`).
- **Status duplication**: `backend/src/lib/appointmentStatus.ts` handles Express `PATCH /api/appointments/:id/status` (syncs Google Calendar), while `frontend/lib/services/appointmentStatus.ts` handles `changeAppointmentStatusAction` (updates `noShowCount`, checks future date, revalidates Next paths).

---

## 4. Split File Line Counts, `tsc`, Guard, & Live Regression
- `frontend/lib/services/labExpenseSync.ts`: `92` | `frontend/lib/services/labOrders.ts`: `147` | `frontend/features/polish/LabOrdersTable.tsx`: `81` | `frontend/features/polish/LabOrdersPanel.tsx`: `101` (all `< 150`).
- `backend tsc --noEmit`: **0 errors** | `frontend tsc --noEmit`: **0 errors** | `test-role-guard.ts`: `checked=407, violations=0`.
- **Live app regression (`:4000`, labeled `STEP3_LIVE_TEST_PAT` removed afterward)**:
  - Receptionist: `search=200, walkIn=201, arrived=200, noShow=200` (**PASS**); `cancel` after `Not_Visited` returned `400` because `ALLOWED_TRANSITIONS["Not_Visited"]` only allows `SCHEDULED`/`RESCHEDULED` (not `CANCELLED` directly — expected state machine behavior).
  - Owner: `docMe=200, dash=200, settings=200, staff=200, services=200` (**PASS**).
  - Bot: `avail=200, book=201, resched=200, cancel=200, rem=200` (**PASS**).
- **Git**: Untracked `backend/dist`, `backend/src/generated`, `frontend/src/generated` via `git rm -r --cached` (kept on disk, ignored in `.gitignore`).
- **Screenshots**: `google-chrome --headless=new` timed out (`ETIMEDOUT`) in this Linux sandbox even with `--disable-dev-shm-usage`, and `playwright` is not installed offline; SSR responses for `/staff/lab-orders` (`200`, no `/staff/waitlist` link) and `/staff/waitlist` (`404`) were verified directly.
