# PLAN: Doctor Portal (`/doctor/*`) Audit & Redesign

> **Mode:** Planning Only (No code changes implemented)  
> **Scope:** `/doctor`, `/doctor/calendar`, `/doctor/patients`, `/doctor/patients/[id]`, `/doctor/lab-orders`, `/doctor/schedule`, `Header.tsx`, `LabOrdersPanel.tsx`, `polishData.ts`

---

## 1. Senior Developer & Designer Audit Findings

### 🔴 Critical Bugs & Security/Privacy Leaks

1. **Global Header Search Routes Doctors to `/admin/*` (`Header.tsx` lines 258–269):**
   - **Finding:** `Header.tsx` checks `isStaffMode` only (`isStaffMode ? "/staff/..." : "/admin/..."`) and ignores `DOCTOR` role (`label="Doctor Portal"` / `/doctor` path).
   - **Impact:** When a doctor searches in the top bar or clicks a search result / notification, it redirects them to `/admin/appointments` or `/admin/patients/[id]`, kicking them out to `/login`!

2. **Lab Order Financial Cost Exposed to `DOCTOR` on SSR & Table (`polishData.ts` + `LabOrdersPanel.tsx`):**
   - **Finding:** `GET /api/lab-orders` strips `cost` for `DOCTOR`, **but** `loadLabOrdersBundle("DOCTOR")` in `polishData.ts` sends `cost` directly to the client on SSR, and `LabOrdersPanel.tsx` renders the `Lab price` column (`Rs. 19,200 ✎`) with an edit button for `DOCTOR` (even though `PATCH` ignores `cost` for doctors).
   - **Impact:** Violates financial privacy boundaries and misleads doctors with a non-working price edit button.

### 🟠 UI/UX & Functional Weaknesses

3. **Text Collision & Raw Date Inputs on `/doctor/schedule` (`DoctorScheduleClient.tsx`):**
   - **Finding:** `doctor.workingDays` (`"Monday,Tuesday,Wednesday,Thursday,Friday,Saturday"`) has no spaces after commas, causing the string to overflow horizontally and collide into `SHIFT HOURS` (`...Saturday12:00 - 20:00`).
   - **Finding:** Leave request form uses raw browser `<input type="date">` (`mm / dd / yyyy`) instead of the clinical `<DatePicker>` component, and `new Date(...).toLocaleDateString()` without `Asia/Karachi` formatting.

4. **Static `/doctor/calendar` with No Filters or Quick Actions:**
   - **Finding:** `/doctor/calendar` is a plain read-only list of the last 7 days + upcoming with no status filter, no search, and no quick `Start` / `Complete` visit buttons (forcing the doctor to click `Open Chart` or go back to Dashboard).

5. **Odontogram Legend Low Contrast (`/doctor/patients/[id]`):**
   - **Finding:** On the `#0B1528` dark dental chart card, the bottom legend labels (`Caries`, `Filling`, `Crown`, `Extraction`, `RCT`, `Missing`) have low contrast against the dark background.

6. **Missing `expirePastAppointments()` & Unbounded Query on `/doctor/patients`:**
   - `/doctor/page.tsx` and `/doctor/calendar/page.tsx` do not call `expirePastAppointments()`, and `/doctor/patients/page.tsx` has no `take` limit.

---

## 2. Before vs. After Comparison

| Area | Current (Before) | Proposed (After) |
| :--- | :--- | :--- |
| **Header Search & Notifications** | Routes doctors to `/admin/appointments` & `/admin/patients/[id]` (causes 403/redirect to `/login`). | Role-aware routing for `DOCTOR`: routes to `/doctor/calendar` and `/doctor/patients/[id]`. |
| **Doctor Lab Orders (`/doctor/lab-orders`)** | Shows `Lab price` column (`Rs. 19,200 ✎`) on SSR and allows opening the price edit modal. | **Strips `cost` in `loadLabOrdersBundle("DOCTOR")`** and hides the `Lab price` column & edit modal completely when `role === "DOCTOR"`. |
| **My Schedule (`/doctor/schedule`)** | `Monday,Tuesday...Saturday12:00 - 20:00` text collision + raw `<input type="date">`. | Formats `workingDays` as clean day pills (`Mon`, `Tue`, `Wed`...) with proper spacing + replaces raw date inputs with clinical `<DatePicker>` + Karachi date formatting. |
| **My Calendar (`/doctor/calendar`)** | Static read-only list with no filters or status actions. | Interactive client view with **Status filter pills** (`All`, `Scheduled`, `In Progress`, `Completed`), search, and direct `Open Chart` link. |
| **Odontogram Legend** | Low-contrast muted legend text on `#0B1528`. | High-contrast `text-slate-200` / crisp color-coded legend pills meeting WCAG AA contrast. |
| **Data Consistency** | Past unattended visits stay `SCHEDULED`; `/doctor/patients` unbounded. | Calls `expirePastAppointments()` on `/doctor` & `/doctor/calendar`, and bounds `/doctor/patients` (`take: 500`). |

---

## 3. Phased Implementation Plan

### Phase 1: Critical Routing & Privacy Fixes
- **Files:** `frontend/components/admin/Header.tsx`, `frontend/lib/data/polishData.ts`, `frontend/features/polish/LabOrdersPanel.tsx`.
- **Tasks:**
  1. Update `Header.tsx` to detect `isDoctorMode` (`pathname.startsWith("/doctor")` or `user?.role === "DOCTOR"`) and route search/patient links to `/doctor/calendar` and `/doctor/patients/[id]`.
  2. Strip `cost` (set to `0` / omit) in `loadLabOrdersBundle("DOCTOR")` and hide the `Lab price` column and cost edit dialog in `LabOrdersPanel.tsx` when `isDoctor` is true.

### Phase 2: Schedule UI, DatePicker & Odontogram Contrast
- **Files:** `frontend/features/doctor/DoctorScheduleClient.tsx`, Odontogram component in `frontend/components/admin/patients/`.
- **Tasks:**
  1. Render `doctor.workingDays` as clean wrapped day chips (`Mon`, `Tue`, `Wed`...) so it never collides with `Shift Hours`.
  2. Replace raw `<input type="date">` with `<DatePicker>` and use `formatKarachiDate()` for leave history dates.
  3. Brighten the Odontogram legend text/badges on `#0B1528` for WCAG AA contrast.

### Phase 3: Calendar Interactivity & Data Hygiene
- **Files:** `frontend/app/doctor/page.tsx`, `frontend/app/doctor/calendar/page.tsx`, `frontend/features/doctor/DoctorCalendarClient.tsx` (new), `frontend/app/doctor/patients/page.tsx`.
- **Tasks:**
  1. Add `await expirePastAppointments()` to `/doctor/page.tsx` and `/doctor/calendar/page.tsx`.
  2. Add `DoctorCalendarClient.tsx` with search + status filter pills (`All`, `Scheduled`, `In Progress`, `Completed`) while keeping the clean grouped-by-day layout.
  3. Add `take: 500` bound to `/doctor/patients/page.tsx`.

### Phase 4: Verification Checklist
- [ ] `npx next typegen && npx tsc --noEmit` passes with 0 errors.
- [ ] Doctor header search navigates to `/doctor/patients/[id]` and `/doctor/calendar` without hitting `/admin/*`.
- [ ] `/doctor/lab-orders` hides all lab prices from Doctor role.
- [ ] `/doctor/schedule` displays clean day chips with zero text collision and uses `<DatePicker>`.
