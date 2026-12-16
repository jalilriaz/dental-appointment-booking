# Complete Testing Guide (0 to Full System Verification)

This guide covers **all automated and manual tests** from zero setup to full multi-doctor, receptionist, admin, guest booking, and WhatsApp bot verification.

---

## 0. Setup & Run Commands

1. **Install & Sync Database:**
   ```bash
   pnpm install
   pnpm db:generate
   pnpm db:seed
   ```
2. **Start Both Servers:**
   ```bash
   rm -rf frontend/.next && pnpm dev
   ```
   - **Frontend:** `http://localhost:3000`
   - **Backend API:** `http://localhost:4000`
3. **Run Automated Unit Tests:**
   ```bash
   cd frontend && npx tsx --test lib/services/__tests__/*.test.ts
   ```

---

## 1. Public Website & Guest Booking (Patient Flow)

1. **Public Pages:** Open `http://localhost:3000`, `/services`, `/doctors`, `/about`, `/contact`, and `/feedback`.
2. **Guest Booking (`/about` or `/services`):**
   - Click **Book Appointment** → Step 1: pick a treatment (e.g., *Basic Scaling*).
   - Step 2:
     - Select **Any Available Doctor** OR a specific active doctor from the **Select Preferred Doctor** dropdown.
     - Verify Sundays, clinic holidays, and doctor leave dates are disabled in the calendar.
     - Pick a date and an available time slot.
   - Step 3: enter **Name**, **WhatsApp Phone** (e.g., `03001234567`), optional **Email**, and **Notes** → click **Confirm & Reserve Slot**.
   - ✅ **Expected:** `"Appointment Reserved!"` confirmation appears, and the booking shows up in `/admin/appointments` and `/staff/appointments` with the assigned doctor's name.
3. **Double-Booking Check:** Try booking the **exact same doctor, date, and time** again → ✅ **Expected:** Slot is now unavailable or returns `409` (`This time slot is already booked`).
4. **Multi-Doctor Parallel Booking:** Book the **exact same date and time** with **Doctor B** → ✅ **Expected:** Succeeds! Doctor A and Doctor B have independent schedules and advisory locks.
5. **Patient Web Login Blocked:** Go to `/login` and try logging in with a `PATIENT` account → ✅ **Expected:** Rejected with `403` (*"Patient web portal has moved to WhatsApp"*).

---

## 2. WhatsApp Bot (n8n) Flow

Test using `curl` or your n8n workflow (replace `<N8N_SECRET_KEY>` with the value in `backend/.env`):

1. **Check Availability (with Doctor selection):**
   ```bash
   curl -X POST http://localhost:4000/api/bot/check-availability \
     -H "Authorization: Bearer <N8N_SECRET_KEY>" \
     -H "Content-Type: application/json" \
     -d '{"date":"2026-12-22","time":"14:00","serviceType":"Basic Scaling","doctorName":"any"}'
   ```
   - ✅ **Expected:** Returns `isAvailable: true`, `doctorId`, and `doctorName`.
2. **Book Appointment via Bot:**
   ```bash
   curl -X POST http://localhost:4000/api/bot/book-appointment \
     -H "Authorization: Bearer <N8N_SECRET_KEY>" \
     -H "Content-Type: application/json" \
     -d '{"patientName":"Ali Khan","phone":"03001112233","date":"2026-12-22","time":"14:00","serviceType":"Basic Scaling","doctorName":"any"}'
   ```
   - ✅ **Expected:** HTTP `201` with `doctorName` and `appointment`.
3. **Reschedule & Cancel via Bot:**
   - `PATCH /api/bot/reschedule` and `PATCH /api/bot/cancel` with `phone`.
   - ✅ **Expected:** Respects per-doctor slot conflicts and `cancellationCutoffHours` (12h default).

---

## 3. Receptionist (`STAFF`) Flow

Log in at `/login` with **`staff1@elitedental.com` / `staff123`** → redirects to `/staff`.

1. **Dashboard (`/staff`):** Verify today's queue, 7-day trend, and KPIs load.
2. **Walk-In / Desk Booking (`/staff/book`):**
   - Search an existing patient or register a new walk-in.
   - Pick **Attending Doctor** (specific doctor or *Any Available*), date, and time slot → book.
3. **Appointments (`/staff/appointments`):**
   - Verify all doctors' appointments are visible.
   - Change status: `SCHEDULED` → `ARRIVED` → `IN_PROGRESS` → `COMPLETED` (Checkout modal collects payment & generates receipt).
   - Test **Reschedule**, **Cancel**, and **Send Precautions** (WhatsApp preview/n8n).
4. **Patient Records (`/staff/patients/[id]`):**
   - View treatment plans, record installment payment, and view/print prescriptions & consents.
5. **Daily Closing (`/staff/closing`):**
   - Enter actual cash count and **Submit Daily Closing**.
6. **Blocked Routes Check:**
   - Try opening `/admin`, `/admin/doctors`, `/admin/revenue`, `/admin/audit-logs`, or calling `GET /api/expenses` → ✅ **Expected:** Redirected to `/login` or HTTP `403`.

---

## 4. Admin (`ADMIN`) Flow

Log in at `/login` with **`admin@elitedental.com` / `admin123`** → redirects to `/admin`.

1. **Create & Invite a Doctor (`/admin/doctors`):**
   - Click **+ Add Doctor**, fill in details, upload a valid JPG/PNG/WEBP photo (≤ 5MB), choose working days/hours/breaks/services, and submit.
   - ✅ **Expected:** Generates a 24-hour single-use invite link (and emails it if SMTP is configured).
   - Open the invite link in Incognito → set password (with DOB year dropdown) → verify link cannot be reused.
2. **Deactivate Guard (`/admin/doctors`):**
   - Try deactivating a doctor who has an upcoming appointment → ✅ **Expected:** Blocked (`409`) until appointments are reassigned/cancelled.
   - Once clear, click **Deactivate** → ✅ **Expected:** Doctor's existing session is invalidated and new logins fail (`403`).
3. **Patient Reassignment & Doctor Filters:**
   - Open `/admin/patients/[id]` → use **Primary Doctor** bar to reassign a patient to another doctor.
   - On `/admin/doctors`, click **View Patients** and **View Calendar** to inspect that doctor's filtered data.
4. **Leave Approval (`/admin/doctors`):**
   - Approve or Reject a doctor's pending leave request → verify approved leave blocks booking on those dates.
5. **Finance, Reports & Governance:**
   - Test `/admin/services`, `/admin/expenses`, `/admin/closing` (Approve/Reopen), `/admin/revenue` (CSV export), `/admin/recalls`, `/admin/feedback`, `/admin/staff`, `/admin/settings`, and `/admin/audit-logs` (filter by user, action, date; confirm read-only).

---

## 5. Multi-Doctor (`DOCTOR`) Flow & Isolation

Log in at `/login` in **Incognito** as Doctor A (e.g., `dryasir@gmail.com`).

1. **Header & Redirect:**
   - ✅ Redirects to `/doctor`.
   - ✅ Top-right avatar/dropdown shows Doctor A's own name, `DOCTOR` badge, and `Doctor Access`.
   - ✅ Clicking **Change password** opens `/change-password` and redirects back to `/doctor` on save.
2. **Dashboard (`/doctor`) & Calendar (`/doctor/calendar`):**
   - ✅ Shows **only** Doctor A's appointments.
   - Test **Start Visit (`IN_PROGRESS`)**, **Mark Completed (`COMPLETED`)**, and **+ Clinical Note**.
3. **My Patients (`/doctor/patients` & `/doctor/patients/[id]`):**
   - ✅ Shows **only** patients where `primaryDoctorId = Doctor A` OR who have an appointment with Doctor A.
   - Open a patient chart → add a **Clinical Note**, update **Odontogram**, create a **Treatment Plan**, create/print a **Prescription**, and upload a **Patient File / Before-After Photo**.
4. **My Schedule (`/doctor/schedule`):**
   - ✅ Shows Doctor A's shift hours/breaks and lets them submit a **Leave Request**.
5. **Cross-Doctor & Admin Isolation (`403` / `404`):**
   - Try opening Doctor B's patient ID at `/doctor/patients/<doctor-b-patient-id>` → ✅ **Expected:** `404`.
   - Try calling `GET /api/admin/audit-logs`, `GET /api/expenses`, `GET /api/reports`, or `POST /api/prescriptions` (for Doctor B's patient) with Doctor A's session → ✅ **Expected:** HTTP `403 Forbidden`.
