# PLAN: Lab Orders Access, Workflow & Modal Redesign

> **Mode:** Planning Only (No code changes implemented)  
> **Scope:** `/admin/lab-orders`, `/staff/lab-orders`, `/doctor/lab-orders`, `LabOrderDialog.tsx`, `LabOrdersPanel.tsx`, `/api/lab-orders`, `labOrders.ts`, `polish.ts`

---

## 1. Senior Developer & Clinical Workflow Audit (Admin, Doctor, Receptionist)

### Current Role Matrix vs. Clinical Standard

| Capability | Admin (Current) | Staff / Receptionist (Current) | Doctor (Current) | Assessment |
| :--- | :--- | :--- | :--- | :--- |
| **View Lab Orders** | All clinic orders + cost | All clinic orders + cost | Own scoped orders (`cost` hidden) | **Meets standard** |
| **Create Order** | Creates as `SENT` (vendor required) | Creates as `SENT` (vendor required) | Creates as `REQUESTED` (vendor optional) | **Needs `sentDate` (Order Date)** |
| **Lab Price (`cost`) Field** | Visible & saved | Visible & saved | **BUG:** Input shown in modal, but API silently ignores `cost`! | **Hide `cost` for `DOCTOR`** |
| **Dispatch `REQUESTED → SENT`** | Allowed | Allowed | Allowed (if vendor entered) | **Meets standard** |
| **Receive `SENT → RECEIVED`** | Allowed | Allowed | Allowed | **Meets standard** |
| **Seat `RECEIVED → DELIVERED`** | Allowed | Allowed | Allowed | **Meets standard** |
| **Reassign Vendor After Dispatch** | Allowed | Blocked (`403`) | Blocked (`403`) | **Meets standard** |
| **Delete Lab Order** | Allowed | Blocked | Blocked | **Meets standard** |

### Ideal Standard Workflow (How Roles Work Together)
1. **Doctor (Clinical Request & Chairside Seating):**
   - Creates a **`REQUESTED`** lab case from `/doctor/lab-orders` or patient dossier (Patient, Work Type, Tooth # FDI, VITA Shade, Expected Return Date, Clinical Instructions).
   - *Does not* enter lab vendor pricing (`Lab price` hidden for `DOCTOR` so there is no silent data loss).
   - Once the clinic receives the crown/prosthetic (`RECEIVED`), the Doctor marks it **`DELIVERED`** (seated in patient's mouth) or **`IN_PROGRESS`** (sent back for shade/fit adjustment).
2. **Receptionist / Staff (Logistics & Dispatch Desk):**
   - Picks up **`REQUESTED`** cases in `/staff/lab-orders`, assigns the **Dental Lab Vendor**, sets the **Order / Sent Date**, and clicks **Dispatch (`SENT`)**.
   - Marks incoming lab deliveries as **`RECEIVED`** (recording optional lab invoice price if not entered at dispatch).
   - Cannot delete orders or override an already-dispatched vendor.
3. **Admin (Financial & Governance Oversight):**
   - Full visibility and control (vendor reassignment, price edits, status reversal, deletion).
   - Every priced lab order (`cost > 0`) automatically deducts from Cash-Basis Profit in `/admin/revenue` using `receivedDate ?? sentDate`.

---

## 2. Modal & UX Audit (`LabOrderDialog.tsx` — Before vs. After)

Looking at the current **New dental lab order** modal (814 lines):

| Element | Current State (Before) | Proposed Standard (After) | Reason |
| :--- | :--- | :--- | :--- |
| **Work Type** | 8 preset pill buttons spanning 3 rows + text input below (~150px height, pushes bottom fields off-screen). | **Single `<Select>` Dropdown** (with *"Recommended for [Treatment]"* group at top + *"Custom Work Type..."* option that reveals a compact text input only when chosen). | Cuts ~110px vertical height, eliminates visual clutter, keeps entire modal visible without scrolling. |
| **Order Date (`sentDate`)** | **Missing.** Hardcoded to `now()` on the server. | **Add `Order / Sent Date` DatePicker** (defaults to today in Asia/Karachi; hidden/locked to `today` for `DOCTOR` `REQUESTED` drafts, editable by `ADMIN`/`STAFF` on create & edit). | Allows back-dating or accurately logging the exact dispatch/order date (also keeps `/admin/revenue` lab cost dates accurate). |
| **Lab Price (`PKR`)** | Shown to all roles including `DOCTOR` (even though API discards `cost` for `DOCTOR`). | **Show only to `ADMIN` and `STAFF`**. Hide completely for `DOCTOR`. | Prevents confusing silent-discard bug. |
| **Requesting Doctor** | Shown to `ADMIN`/`STAFF`, hidden for `DOCTOR` (auto-scoped). | Keep as-is (`ADMIN`/`STAFF` can assign doctor). | Already clean. |
| **Tooth # (FDI) & VITA Shade** | Inline inputs + collapsible 32-tooth FDI chart + 10 VITA shade pills. | Keep collapsible FDI chart; convert 10 VITA shade pills into a compact `<Select>` or keep 1 compact row with `"Custom"` option. | Cleaner density while preserving 1-tap clinical speed. |
| **Duplicate Validation File** | Unused `frontend/lib/validations/lab-order.ts` duplicates `polish.ts`. | **Remove** unused `lab-order.ts` (keep `polish.ts` as single source of truth). | Clean-code deduplication. |

---

## 3. Phased Implementation Plan

### Phase 1: Validation & Service Layer (`Order Date` + Cleanup)
- **Files:** `frontend/lib/validations/polish.ts`, `frontend/lib/services/labOrders.ts`, `frontend/app/api/lab-orders/route.ts`, `frontend/app/api/lab-orders/[id]/route.ts`, remove `frontend/lib/validations/lab-order.ts`.
- **Tasks:**
  1. Add optional `sentDate` (`YYYY-MM-DD`) to `labOrderCreateSchema` and `labOrderUpdateSchema` in `polish.ts`.
  2. Update `createLabOrder()` and `updateLabOrder()` in `labOrders.ts` to persist `sentDate` (defaulting to `new Date()` when omitted; using `${sentDate}T12:00:00+05:00` when provided).
  3. Delete unused `frontend/lib/validations/lab-order.ts`.

### Phase 2: Modal Redesign (`LabOrderDialog.tsx`)
- **File:** `frontend/features/polish/LabOrderDialog.tsx`.
- **Tasks:**
  1. Replace the 8 multi-row `Work type` preset chips with a structured **`<Select>` dropdown** (showing recommended presets first based on patient's treatment, plus `"Other / Custom"`).
  2. Add **`Order / Sent Date`** `DatePicker` (defaulting to today in Karachi) in the Logistics row alongside `Dental lab vendor` and `Expected return date` (for `ADMIN` & `STAFF`).
  3. Hide `Lab price (PKR)` when `role === "DOCTOR"`.
  4. Verify all inputs have explicit `<Label>` associations and zero vertical clipping on 768p/900p laptop screens.

### Phase 3: Panel & Table Polish (`LabOrdersPanel.tsx`)
- **File:** `frontend/features/polish/LabOrdersPanel.tsx`.
- **Tasks:**
  1. Ensure `Order / Sent Date` displays clearly in the `Timeline & Due` column and updates optimistically when edited.
  2. Confirm role-based action buttons (`Doctor`: Request / Mark Seated / Adjustment; `Staff`: Dispatch / Mark Received / Add Price; `Admin`: Full controls).

### Phase 4: Verification Checklist
- [ ] `npx next typegen && npx tsc --noEmit` passes with 0 errors.
- [ ] Test as **Doctor**: `Lab price` hidden, creates `REQUESTED` order, cannot edit another doctor's patient.
- [ ] Test as **Receptionist/Staff**: creates `SENT` order with custom `Order / Sent Date`, dispatches `REQUESTED` order with vendor, cannot reassign vendor after dispatch.
- [ ] Test as **Admin**: full create/edit/delete, back-dated `Order / Sent Date` reflects accurately in `/admin/revenue`.
