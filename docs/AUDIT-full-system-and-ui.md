# Elite Dental Centre — Full System and UI Audit

Date: 2026-12-31 · Branch: `feat/elite-dental-website` (with the uncommitted website-booking removal) · Mode: read-only

## How to read this

- **[V]** verified: I read the code (or ran a read-only check) myself. **[T]** traced: found by an area auditor from the code, not re-checked by me. **[M]** measured in headless Chrome.
- No bug was exploited and no mutating request was sent from a page. Repro steps are derived from code unless marked [M]. The only writes were the logins used for measurement (audit-log and last-login rows).
- Measurements: production build served on a separate port, 48 routes at 375, 390, 768 and 1440px. Phone "taps" are estimates from code and screenshots, not timed on a device.
- Scope: admin 19, staff 10, doctor 6, auth 5, `/site` 8. Legacy public pages are out of scope.
- Secret values are deliberately not reproduced here.

---

## 1. Executive Summary and Scorecard

The app builds, type-checks and passes its 27 unit tests, and the core booking lock is sound. It is **not safe to run with real patients and money**. A staff login can reach an admin account, anyone can attempt a password reset with a crafted body, money can be recorded twice or erased, and the deployed database can no longer be reproduced from this branch. These are fixable, mostly in small targeted changes, and they should come before any design work.

The most visible design problem also has a tiny root cause: **Poppins never renders on any portal or auth page** because `--font-geist-sans` is referenced but never defined (§4.1).

| Area | Grade | Verdict |
|---|---|---|
| Functional reliability | **D** | • Checkout and invoicing can double-record, overwrite or zero money.<br>• Repeat visits and stale plan ids can silently book at Rs 0; medical alerts can be erased.<br>• Several buttons report success and do nothing (waitlist notify, "Save & Print"). |
| Security / RBAC | **F** | • Three independent paths to take over an account, two starting from STAFF.<br>• Password hashes and reset tokens reach STAFF, DOCTOR and browser payloads.<br>• Secrets are committed; Google OAuth is open to anonymous users. |
| Visual design and palette | **C-** | • Brand colours are present but hand-typed: 4,805 hex literals against 162 token classes.<br>• The body font is broken, so pages fall back to the system font.<br>• Heavy obsidian sidebar with low-contrast text; gold used where it cannot be read. |
| Admin-panel UX standards | **C-** | • Lists are recognisable and consistent enough to learn.<br>• Destructive actions lack confirm or undo; tables lack server pagination.<br>• Settings is one 9,000px page with several save buttons and dead controls. |
| Mobile operability (admin/staff/doctor) | **D+** | • No page-level horizontal overflow anywhere [M].<br>• 15 routes clip tables with row actions off-screen [M].<br>• Most controls are under 44px; no bottom navigation; no installable app. |
| `/site` readiness | **C** | • Looks finished and has no overflow or console errors [M].<br>• Header is not sticky; first call-to-action is below the fold.<br>• Phone number conflicts with the portal; no local SEO; promotion to `/` needs a checklist. |
| Code maintainability | **D+** | • Two API layers with 5 appointment-status writers and 5 money writers.<br>• 31 files over 400 lines, one of 2,902.<br>• Duplicated libraries and schema, migration drift, dead components. |

---

## 2. Route-by-Route Matrix (all 48)

"Functional" reflects what a user of that route can hit. Mobile figures are measured at 375x667.

### A. Admin (19)

| Route | Role | Backing component(s) | API endpoint(s) | Functional | UI/UX | Mobile 375px | Key issues (file:line) |
|---|---|---|---|---|---|---|---|
| /admin | ADMIN | app/admin/page.tsx, features/dashboard/*, CheckoutDialog, RescheduleDialog, UnifiedBookingModal | server Prisma (lib/data/dashboard*); actions changeAppointmentStatusAction, checkoutAppointment; PATCH /api/appointments/:id/reschedule; POST /api/admin/walk-in | Buggy | Good hierarchy; "Save & Print" does nothing | No page overflow; 27/47 targets <44px. Measured: 27/47 targets <44px, 2 inputs <16px, page 3387px tall | dashboardQueries.ts:56-58 (no plan payments); ClinicDashboard.tsx:104-110 (no submitting/print); dashboardFinanceQueries.ts (outstanding double count) |
| /admin/walk-in | ADMIN | app/admin/walk-in/page.tsx, WalkInRegistration, components/walk-in/*, ui/time-slot-selector | GET /api/admin/walk-in/search, /api/patients/:id/history, /api/appointments/availability, /api/doctors; POST /api/admin/walk-in | Buggy | Clear two-tab flow; stale and hardcoded copy | No overflow; 6/28 targets <44px, 2 inputs <16px. Measured: 6/28 targets <44px, 2 inputs <16px, page 2134px tall | RegisteredPatientWorkspace.tsx:182,195; WalkInBookingForm.tsx:91; NewPatientIntake.tsx:97-99 |
| /admin/book | ADMIN | app/admin/book/page.tsx, same WalkInRegistration | GET /api/admin/walk-in/search, /api/patients/:id/history, /api/appointments/availability, /api/doctors; POST /api/admin/walk-in | Buggy | Duplicate screen reachable only by typing the URL; two-tab booking flow with stale and hardcoded copy | No page overflow; React #418 logged. Measured: 6/28 targets <44px, 2 inputs <16px, page 2102px tall | Orphan duplicate of /admin/walk-in (book/page.tsx:5-35, nothing links to it); inherits RegisteredPatientWorkspace.tsx:182,195; WalkInBookingForm.tsx:91; NewPatientIntake.tsx:97-99 |
| /admin/appointments | ADMIN | page.tsx, components/appointments/AppointmentsTable, RescheduleDialog, CheckoutDialog, CreateInvoiceModal, ReceiptDialog, SendPrecautionsModal | server Prisma + expirePastAppointments; PATCH :id/status, :id/reschedule; GET :id/send-precautions; checkoutAppointment; POST /api/invoices; GET /api/live/appointments-version | Buggy | Dense; no Arrived/Start actions; one-tap Missed | Cards used, no overflow; 4 full-width KPIs push list below fold; 28/49 targets <44px. Measured: 28/49 targets <44px, 2 inputs <16px, page 1724px tall | AppointmentsTable.tsx:930,1193,1324; page.tsx:48-75 |
| /admin/waitlist | ADMIN | features/polish/WaitlistPanel, WaitlistDialog | GET/POST /api/waitlist; PATCH/POST /api/waitlist/:id | Buggy | "Notify" never sends; no Book action | Table 473px in 349px; Status/Actions off-screen. Measured: 9/29 targets <44px, 2 inputs <16px, table 473px in 349px box, page 858px tall | waitlist.ts:77-97; WaitlistPanel.tsx:41,123 |
| /admin/lab-orders | ADMIN | features/polish/LabOrdersPanel, LabOrderDialog | server Prisma; GET/POST /api/lab-orders; PATCH /api/lab-orders/:id | Buggy | Good stage model; rows go stale | Table 673px in 349px; 30/51 targets <44px. Measured: 30/51 targets <44px, 3 inputs <16px, table 673px in 349px box, page 1489px tall | LabOrdersPanel.tsx:158,174,305 |
| /admin/patients | ADMIN | app/admin/patients/*, components/patients/PatientsTable, RegisterPatientDialog, PatientHistoryDialog, SchedulePatientSessionDialog | server Prisma; registerNewPatient; POST /api/patient-records/:id; GET /api/patients/:id/history | Buggy | Good search/filters; unbounded load; misleading labels | Card view, no overflow; 46/69 targets <44px. Measured: 46/69 targets <44px, 2 inputs <16px, page 2277px tall | app/admin/patients/page.tsx:13-49; PatientsTable.tsx:281 |
| /admin/patients/[id] | ADMIN | page.tsx, ReassignDoctorBar, PatientProfileView, billing/*, patient-data/*, ClinicalNoteDialog, RecordPayment, RefundDialog, CreateTreatmentPlan, MedicalAlertEditor | lib/data/patientClinicalData; /api/invoices[/:id], /api/refunds, /api/patient-treatments*, /api/patient-records/:id, /api/patient-files, /api/consents, /api/prescriptions, /api/before-after, POST /api/appointments/:id/notes, reassign-doctor | Buggy (leaks password hash) | Feature rich but overloaded (2901-line view) | No page overflow; 20/40 targets <44px; white on #CA8A04 2.94:1. Measured: 20/40 targets <44px, 1 inputs <16px, page 1741px tall | patientClinicalData.ts:168-170; PatientProfileView.tsx:376-379,546-590 |
| /admin/services | ADMIN | app/admin/services/page.tsx; features/services/ServicesView, ServicesTable, ServicesGrid, ServicesToolbar, ServiceFormDialog | Express POST/PUT/DELETE /api/treatments, PATCH /:id/archive, POST /api/upload | OK | Clean list; "Show on website", website description and image have no consumer on /site | Poor: 793px table in 349px box; 94/114 targets <44px. Measured: 94/114 targets <44px, 2 inputs <16px, table 793px in 349px box, page 1903px tall | frontend/features/services/ServiceFormDialog.tsx:135; backend/src/lib/treatmentHelpers.ts:35-40; backend/src/routes/treatments.routes.ts:60 |
| /admin/revenue | ADMIN | features/reports/ReportsView, ProfitOverviewTab, AgingReportTab, ClinicalReportsTab, ServerPaginationBar; RefundDialog | GET /api/reports, /api/reports/export, POST /api/refunds | Buggy | Dense; off-palette chart colours; raw channel enums; gold-on-white contrast 2.94 | Usable page, four tables scroll sideways (531-705px in 349px); 5176px tall. Measured: 43/63 targets <44px, 7 inputs <16px, table 682px in 349px box, page 5176px tall | frontend/lib/data/agingReport.ts:23-47; frontend/lib/data/financeReports.ts:313-327; frontend/lib/services/refunds.ts:53-96 |
| /admin/expenses | ADMIN | features/expenses/ExpensesView, ExpensesTable, ExpenseFormDialog | /api/expenses, /api/expenses/[id] | OK | Mostly consistent; slate Search button; no CSV export | Table 543px in 347px; 30/50 targets <44px. Measured: 30/50 targets <44px, 3 inputs <16px, table 543px in 347px box, page 1236px tall | frontend/features/expenses/ExpensesView.tsx:166; frontend/lib/validations/billing.ts |
| /admin/inventory | ADMIN | app/admin/inventory/page.tsx; features/operations/InventoryAdminPanel (432) | Express GET/POST/PATCH/DELETE /api/inventory | Buggy | Delete without confirm; no edit/search/pagination | Table 551px in 349px; row actions off-screen; 4 inputs <16px. Measured: 16/36 targets <44px, 4 inputs <16px, table 551px in 349px box, page 698px tall | frontend/features/operations/InventoryAdminPanel.tsx:80-93,133-142,325; backend/src/routes/inventory.routes.ts:93,132-137,170-179 |
| /admin/closing | ADMIN | features/closing/ClosingView (301), DailyClosingForm, ClosingHistoryPanel | /api/closing, /api/closing/submit, /api/closing/petty-cash, /api/closing/export | Buggy | Clear cash formula; typed count resets on refresh; history rows mouse-only | Form reflows well; history table 590px in 349px. Measured: 18/41 targets <44px, 1 inputs <16px, table 590px in 349px box, page 1837px tall | frontend/features/closing/DailyClosingForm.tsx:31-38; frontend/lib/services/dailyClosing.ts:77-100; frontend/lib/validations/billing.ts:44,52 |
| /admin/notifications | ADMIN | features/operations/NotificationLogPanel; lib/data/notificationLogs | GET /api/notifications/logs, POST /[id]/retry | Buggy | Copy still tells admin to configure removed n8n; Retry can never succeed for WhatsApp | Table 854px in 349px. Measured: 13/33 targets <44px, 2 inputs <16px, table 854px in 349px box, page 1703px tall | frontend/features/operations/NotificationLogPanel.tsx:102,171-175; frontend/lib/services/notificationTransports.ts:75-88; frontend/lib/services/notifications.ts:75-77 |
| /admin/feedback | ADMIN | features/polish/FeedbackPanel; lib/services/feedbackAdmin | GET/PATCH/DELETE /api/feedback-admin | OK | Card list; native window.confirm; silent 200 cap | Good; only 6/26 targets <44px. Measured: 6/26 targets <44px, 1 inputs <16px, page 986px tall | frontend/features/polish/FeedbackPanel.tsx:78; frontend/lib/services/feedbackAdmin.ts (take 200) |
| /admin/doctors | ADMIN | app/admin/doctors/page.tsx; features/operations/DoctorsAdminPanel (531) | /api/admin/doctors, /[id], /[id]/deactivate, /upload-photo, /api/admin/leave-requests | Buggy | Card grid good; hand-rolled modal without focus trap/Escape; off-palette | Good cards; white-on-green 3.65 contrast. Measured: 17/37 targets <44px, 1 inputs <16px, page 1239px tall | frontend/features/operations/DoctorsAdminPanel.tsx:219-233,352,387; frontend/app/api/admin/leave-requests/route.ts:45-62 |
| /admin/staff | ADMIN | features/operations/StaffAccountsPanel, StaffFormDialog, TempPasswordDialog | /api/staff-accounts, /[id], /[id]/reset-password | OK | Confirm dialogs present; sky/teal stat tones; dev env-file instructions shown in UI | Table 737px in 349px. Measured: 9/29 targets <44px, 1 inputs <16px, table 737px in 349px box, page 805px tall | frontend/features/operations/StaffAccountsPanel.tsx:91-93,96; frontend/features/operations/TempPasswordDialog.tsx:49; frontend/lib/services/staffAccounts.ts:120-127 |
| /admin/audit-logs | ADMIN | app/admin/audit-logs/page.tsx; features/operations/AuditLogsPanel | GET /api/admin/audit-logs | Buggy | Raw JSON cells; fetch errors swallowed | Poor: 1163px table in 349px (also overflows at 1440: 1234 in 1118). Measured: 10/30 targets <44px, 3 inputs <16px, table 1163px in 349px box, page 2344px tall | frontend/features/operations/AuditLogsPanel.tsx:63-70,162 |
| /admin/settings | ADMIN | app/admin/settings/page.tsx; components/admin/settings/SettingsForm (1533); features/operations/DoctorAvailabilityCard, MessageTemplatesEditor; features/polish/BookingRulesCard, PublicContentCard, ReceiptTemplateCard, BackupExportCard | Express PUT /api/settings, /api/settings/holidays, /api/doctors/:id, /api/admin/sync-calendar; Next /api/settings/rules, /receipt-template, /templates, /api/doctor-availability, /api/backup/export | Buggy | Many dead or duplicated settings; "Single-Doctor" copy; several save buttons; off-brand h1 | Very poor: 9073px page, 93/122 targets <44px, 29 inputs <16px; logo-transparent.png 404. Measured: 93/122 targets <44px, 29 inputs <16px, page 9073px tall | frontend/app/admin/settings/page.tsx:26-29,80-82; frontend/components/admin/settings/SettingsForm.tsx:1328; frontend/lib/services/doctorLeave.ts:6-8 |

### B. Staff (10)

| Route | Role | Backing component(s) | API endpoint(s) | Functional | UI/UX | Mobile 375px | Key issues (file:line) |
|---|---|---|---|---|---|---|---|
| /staff | STAFF, ADMIN | features/dashboard/{ClinicDashboard,PatientQueueRow,useDashboardActions}; CheckoutDialog; UnifiedBookingModal | action checkoutAppointment, appointment status/reschedule actions; GET /api/treatments | Buggy | Good overview; checkout balance and price wrong in some cases | 3131px tall, 25 of 37 targets <44px, 2 inputs <16px, gold-on-ivory 1.37:1. Measured: 25/37 targets <44px, 2 inputs <16px, page 3131px tall | frontend/lib/data/dashboardQueries.ts:56; frontend/features/dashboard/useDashboardActions.ts:45-52; frontend/features/dashboard/ClinicDashboard.tsx:104-110 |
| /staff/book | STAFF | app/staff/book/page.tsx; WalkInRegistration, RegisteredPatientWorkspace, NewPatientIntake | GET /api/admin/walk-in/search, /api/patients/:id/history, /api/appointments/availability; POST /api/admin/walk-in | OK | Clear two-mode flow; hard-coded status chips | 2253px; 6 of 20 targets <44px. Measured: 6/20 targets <44px, 2 inputs <16px, page 2253px tall | frontend/app/staff/book/page.tsx:32,51; frontend/components/walk-in/RegisteredPatientWorkspace.tsx:85 |
| /staff/appointments | STAFF | app/staff/appointments/page.tsx; AppointmentsTable; RescheduleDialog; CheckoutDialog; CreateInvoiceModal | server actions; Express status/reschedule; /api/invoices | Buggy | Dense; no Mark arrived; some states have no actions | Cards exist; 30 of 42 targets <44px; React hydration error #418. Measured: 30/42 targets <44px, 2 inputs <16px, page 1744px tall | frontend/app/staff/appointments/page.tsx:27-52; frontend/components/appointments/AppointmentsTable.tsx:920,1183,1246 |
| /staff/waitlist | STAFF | features/polish/{WaitlistPanel,WaitlistDialog} | GET/POST /api/waitlist; PATCH /api/waitlist/:id | Broken (notify) | "Notify slot" reports success and sends nothing | 473px table in 349px box; status and actions off screen. Measured: 9/21 targets <44px, 2 inputs <16px, table 473px in 349px box, page 858px tall | frontend/lib/services/notificationTransports.ts:75-85; frontend/features/polish/WaitlistPanel.tsx:35-43,119 |
| /staff/lab-orders | STAFF | features/polish/{LabOrdersPanel,LabOrderDialog} | GET/POST /api/lab-orders; PATCH /api/lab-orders/:id | OK with gaps | Good pipeline; STAFF status changes unguarded | 659px table in 349px; 27 of 39 targets <44px; 3 inputs <16px. Measured: 27/39 targets <44px, 3 inputs <16px, table 659px in 349px box, page 1489px tall | frontend/app/api/lab-orders/[id]/route.ts:13,100-115; frontend/lib/data/polishData.ts:85 |
| /staff/patients | STAFF | app/staff/patients/page.tsx; PatientsTable; PatientHistoryDialog | GET /api/patients/:id/history | Buggy above 500 patients | Good filters | Mobile cards exist; 46 of 61 targets <44px; low contrast item. Measured: 46/61 targets <44px, 2 inputs <16px, page 2277px tall | frontend/app/staff/patients/page.tsx:8-28; frontend/components/patients/PatientsTable.tsx:394,539 |
| /staff/patients/[id] | STAFF | PatientProfileView; PatientSafetyEditDialog; SchedulePatientSessionDialog; RecordPayment; CreateTreatmentPlan | PATCH /api/patient-records/:id; POST /patient-treatments[/:id/payments]; /api/invoices | Broken (data exposure) | Call and WhatsApp present; no way to collect a single-visit balance | 1445px; 15 of 27 targets <44px; white-on-gold 2.94:1. Measured: 15/27 targets <44px, 1 inputs <16px, page 1445px tall | frontend/lib/data/patientClinicalData.ts:26-28,168-181; frontend/app/staff/patients/[id]/page.tsx:17-23 |
| /staff/receivables | STAFF | features/staff/ReceivablesQueue | GET /api/staff/receivables | Buggy | "Collect" is only a link to the profile | 746px table in 349px; Collect is off screen; 3 inputs <16px. Measured: 23/35 targets <44px, 3 inputs <16px, table 746px in 349px box, page 1347px tall | frontend/features/staff/ReceivablesQueue.tsx:87,126-129; frontend/lib/data/agingReport.ts:36 |
| /staff/doctors | STAFF | app/staff/doctors/StaffDoctorsClient; UnifiedBookingModal | GET /api/doctors/admin/all, /api/appointments/today | Buggy | Clear roster cards | Good; 7 of 20 targets <44px. Measured: 7/20 targets <44px, 1 inputs <16px, page 1209px tall | frontend/app/staff/doctors/StaffDoctorsClient.tsx:53,215-216,229-235 |
| /staff/closing | STAFF | features/closing/{ClosingView,DailyClosingForm,ClosingHistoryPanel} | GET /api/closing; POST /api/closing/submit, /petty-cash; export | Buggy (minor) | Typed cash lost on refresh | 1234px; 11 of 23 targets <44px; transaction table scrolls. Measured: 11/23 targets <44px, 1 inputs <16px, page 1234px tall | frontend/features/closing/DailyClosingForm.tsx:31-36; frontend/features/closing/ClosingView.tsx:155 |

### C. Doctor (6)

| Route | Role | Backing component(s) | API endpoint(s) | Functional | UI/UX | Mobile 375px | Key issues (file:line) |
|---|---|---|---|---|---|---|---|
| /doctor | DOCTOR | app/doctor/page.tsx; features/doctor/DoctorDashboardClient; ClinicalNoteDialog | PATCH /api/doctor/appointments/:id/status; POST /api/doctor/appointments/:id/notes; POST /api/appointments/doctor-book | Buggy | Best phone screen in the set; no call button | 926px; 11 of 18 targets <44px. Measured: 11/18 targets <44px, 1 inputs <16px, page 926px tall | frontend/features/doctor/DoctorDashboardClient.tsx:68,95-96,420-435; frontend/app/doctor/page.tsx:97 |
| /doctor/calendar | DOCTOR | app/doctor/calendar/page.tsx; DoctorCalendarClient | SSR only | Buggy at volume | List, not a calendar; no date jump; today is not anchored | Usable; 23 of 30 targets <44px; 3 inputs <16px. Measured: 23/30 targets <44px, 3 inputs <16px, page 1674px tall | frontend/app/doctor/calendar/page.tsx:19-26 |
| /doctor/patients | DOCTOR | DoctorPatientsClient; SchedulePatientSessionDialog | POST /api/appointments/doctor-book | OK with gaps | No call link; visit count includes other doctors | 652px table in 349px, no cards. Measured: 8/45 targets <44px, 3 inputs <16px, table 652px in 349px box, page 1602px tall | frontend/app/doctor/patients/page.tsx:29,38; frontend/features/doctor/DoctorPatientsClient.tsx:73 |
| /doctor/patients/[id] | DOCTOR | PatientProfileView; PatientOdontogramTab; PatientClinicalWorkspace; SchedulePatientSessionDialog | doctor status/notes; /api/{patient-files,before-after,consents,prescriptions}; PATCH /api/patient-records/:id | Broken (data exposure, 403 actions) | Offers actions the server refuses; money leaks into payload | 1661px; 27 of 34 targets <44px; white-on-gold 2.94:1. Measured: 27/34 targets <44px, 2 inputs <16px, page 1661px tall | frontend/lib/data/patientClinicalData.ts:26-28,69; frontend/components/admin/patients/PatientProfileView.tsx:1018,2859 |
| /doctor/lab-orders | DOCTOR | LabOrdersPanel; LabOrderDialog | GET/POST /api/lab-orders; PATCH /api/lab-orders/:id | OK | Cost hidden correctly | 564px table in 349px; 21 of 28 targets <44px; 3 inputs <16px. Measured: 21/28 targets <44px, 3 inputs <16px, table 564px in 349px box, page 1128px tall | frontend/features/polish/LabOrdersPanel.tsx:405-440 |
| /doctor/schedule | DOCTOR | DoctorScheduleClient | GET/POST /api/doctor/schedule | Buggy | Request only; cannot cancel; accepts past or overlapping leave | Measured: 6/14 targets <44px, 2 inputs <16px, page 894px tall | frontend/app/api/doctor/schedule/route.ts:45-87 |

### D. Auth (5)

| Route | Role | Backing component(s) | API endpoint(s) | Functional | UI/UX | Mobile 375px | Key issues (file:line) |
|---|---|---|---|---|---|---|---|
| /login | Public | frontend/app/login/page.tsx; components/shared/AuthShell.tsx | POST Express /api/auth/login | Buggy | OK: clear, branded; patient WhatsApp banner sits above the form | code: 40px targets at :99,:154, below 44. Measured: 4/8 targets <44px, 2 inputs <16px, page 672px tall | Unvalidated callbackUrl (app/login/page.tsx:26,56); 1h session, no refresh (backend/src/routes/auth.routes.ts:156-170); XFF-spoofable lockout (auth.routes.ts:46-49); no autocomplete (page.tsx:115-150) |
| /forgot-password | Public | app/forgot-password/page.tsx; AuthShell | POST Express /api/auth/forgot-password | Buggy | OK | Measured: 2/5 targets <44px, 1 inputs <16px, page 667px tall | Demo mode returns reset link (auth.routes.ts:352); no rate limit (auth.routes.ts:298) |
| /reset-password | Public (token) | app/reset-password/page.tsx; AuthShell | POST Express /api/auth/reset-password | Broken (security) | OK; duplicate heading level inside AuthShell h1 | Measured: 1/3 targets <44px, page 667px tall | Non-string token accepted (auth.routes.ts:362-372); no tokenVersion bump (:379-386); min 6 only client-side (page.tsx:214) |
| /setup-password | Public (token) | app/setup-password/page.tsx; components/SimpleNavbar.tsx | POST Express /api/auth/setup-password | Buggy | Off-brand: slate-* (page.tsx:123-198), different shell from other auth pages | code: unpadded eye button size-4 (page.tsx:133-139). Measured: 3/10 targets <44px, 4 inputs <16px, page 972px tall | Redirects to /login while already signed in (:74 vs auth.routes.ts:500-515); 6-char minimum (auth.routes.ts:29); SimpleNavbar links "/" (components/SimpleNavbar.tsx:11); eye button unlabeled |
| /change-password | ADMIN, STAFF, DOCTOR | app/change-password/page.tsx; features/auth/ChangePasswordForm.tsx | POST Express /api/auth/change-password | Buggy | OK; no back/logout when forced | Measured: 1/6 targets <44px, 3 inputs <16px, page 667px tall | Forced change not enforced by any API (lib/auth/permissions.ts:134-136 is pages only); new may equal temp password (auth.routes.ts:237-264) |

### E. /site (8)

| Route | Role | Backing component(s) | API endpoint(s) | Functional | UI/UX | Mobile 375px | Key issues (file:line) |
|---|---|---|---|---|---|---|---|
| /site | Public | frontend/app/site/page.tsx, layout.tsx; HeroConsultation, AboutSection, ServicesSection, CasesSection, WhyChooseUsSection, ReviewsCarousel+FeedbackModal, LocationHoursSection, SiteHeader, SiteFooter, SiteNoticeBanner, WhatsAppFloat | GET /api/settings/public; GET, POST /api/feedback (Express) | Buggy | Header not sticky; layout shifts while typewriter runs | Poor: first CTA at y=1235 on a 667px screen; 11,700px page. Measured: 29/42 targets <44px, page 11700px tall | frontend/app/site/elite-site.css:25,36-47; frontend/components/elite-site/HeroConsultation.tsx:58-69,87-91 |
| /site/about | Public | AboutSection.tsx + layout | layout: settings/public | OK | Oversized 25px body text; Arial, not Poppins | OK, no overflow; photo only 29% wide. Measured: 12/16 targets <44px, page 2123px tall | frontend/app/site/elite-site.css:797-803,882-887,911; frontend/components/elite-site/AboutSection.tsx:8,21 |
| /site/services | Public | ServicesSection.tsx + layout | layout: settings/public | Buggy (3rd-party hotlinks) | Stock images, one reused twice; no H1 | Loads 3.75 MB at 390px. Measured: 19/25 targets <44px, page 2578px tall | frontend/lib/elite-site/data.ts:42-96; frontend/components/elite-site/ServicesSection.tsx:30-39 |
| /site/treatments (+?service=) | Public | app/site/treatments/page.tsx, ActionButtons, FaqAccordion | layout: settings/public | Buggy (500 on some values) | Good structure; separate olive palette | OK, no overflow; breadcrumb links 15px high. Measured: 23/32 targets <44px, page 4685px tall | frontend/app/site/treatments/page.tsx:22,42,43; frontend/app/site/elite-site.css:1715-1720 |
| /site/cases | Public | CasesSection.tsx + layout | layout: settings/public | OK | No H1; same generic alt on all cases; swipe strip has no affordance | OK, but cases are cropped with object-fit cover. Measured: 12/17 targets <44px, page 1915px tall | frontend/components/elite-site/CasesSection.tsx:16-29; frontend/app/site/elite-site.css:1079-1115 |
| /site/gallery | Public | app/site/gallery/page.tsx, GalleryLightbox | layout: settings/public | Buggy (lightbox a11y/touch) | No prev/next; "Contact Us" silently dials | Close target 23px wide; no swipe; page scrolls behind. Measured: 12/26 targets <44px, page 2699px tall | frontend/components/elite-site/GalleryLightbox.tsx:14-69; frontend/app/site/gallery/page.tsx:37-39 |
| /site/reviews | Public | ReviewsCarousel.tsx, FeedbackModal.tsx | GET, POST /api/feedback; settings/public | Buggy | Stars always 5; gold-on-white 1.64:1 | 8x8 dots; 14px inputs; modal taller than 667px screen. Measured: 20/26 targets <44px, page 2247px tall | frontend/components/elite-site/ReviewsCarousel.tsx:118,168,186-193; frontend/app/site/elite-site.css:2356-2365,2431 |
| /site/why-choose-us | Public | WhyChooseUsSection.tsx + layout | layout: settings/public | OK | Glyph icons; one duplicated photo; no H1 | OK, no overflow; 5,000px. Measured: 12/17 targets <44px, page 5005px tall | frontend/components/elite-site/WhyChooseUsSection.tsx:23-64; frontend/lib/elite-site/data.ts:162,168 |


---

## 3. Confirmed Bugs, Logic Flaws and RBAC Gaps

### 3.1 P0 — fix before real use

#### Security

**S-1 [V] Password reset accepts a non-string token**
- Where: `backend/src/routes/auth.routes.ts:362-376` (issue: `:298-329`)
- Root cause: `token` from the body gets only a truthiness check and goes straight into a Prisma `where`. A JSON object is read as a query filter, not a value.
- Repro: request a reset for any email, then post reset-password with a filter object instead of a string. It matches without knowing the token.
- Fix: validate as a fixed-length string; store and compare only a hash.

**S-2 [V] STAFF can read any user's full row; hashes also reach the browser**
- Where: `backend/src/routes/patients.routes.ts:14-34`; `backend/src/lib/bookingService.ts:527-531`; `frontend/lib/data/patientClinicalData.ts:26-28,168-184`
- Root cause: `findUnique` with `include` and no `select` or role filter. Password hash, `resetToken`, Google tokens and `tokenVersion` are returned, and spread into a client-component prop on admin, staff and doctor profile pages.
- Repro: as STAFF, trigger forgot-password for the admin, `GET /api/patients/<adminId>`, use the returned token. Or open any patient profile and search the page payload for `resetToken`.
- Fix: one shared safe `select`, plus `role: 'PATIENT'`.

**S-3 [V] STAFF can change an ADMIN's email through patient edit**
- Where: `frontend/app/api/patient-records/[id]/route.ts:14-37`; `frontend/lib/services/patientLifecycle.ts:8-53`
- Root cause: the update has no target-role filter.
- Repro: STAFF PATCHes the admin's id with their own email, then uses "Forgot password".
- Fix: require the target to be a PATIENT.

**S-4 [V] Google Calendar OAuth is open to anyone**
- Where: `backend/src/routes/auth.routes.ts:531-605`
- Root cause: both routes are public, there is no `state`, and with no session the callback binds tokens to the first ADMIN (`:583-592`).
- Repro: an outsider completes consent with their own Google account; appointments with patient names then sync to it.
- Fix: require ADMIN on both and sign the `state`.

**S-5 [V] Secrets committed to the repository**
- Where: `docker-compose.yml:13,14,17`; seeded account passwords at `backend/prisma/seed.ts:38,39,63`
- Root cause: literal database URL, JWT signing key and cron secret.
- Repro: read the file; with that signing key an ADMIN session can be forged on any deployment that used it.
- Fix: environment substitution, **rotate all of them**, force a password change for seeded users. Removing them from the file does not remove them from git history.

**S-6 [V] Reset link returned to the requester (applies to the Docker setup)**
- Where: `backend/src/routes/auth.routes.ts:334-353`; `backend/Dockerfile` sets `NODE_ENV=development`
- Root cause: "demo mode" returns `resetLink` when not production and SMTP is unset.
- Repro: request a reset for any email on such a deployment; the response contains the link.
- Fix: production Dockerfile; gate the demo link behind an explicit opt-in.

#### Money

**M-1 [V] Status change writes or zeroes collected money**
- Where: `backend/src/routes/appointments.routes.ts:648-709`, especially `:687`
- Root cause: `amountPaid` is the client value for COMPLETED and `0` for every other status; COMPLETED to COMPLETED is allowed; no Payment row and no closed-day lock. `price` and `discount` are unbounded.
- Repro: STAFF PATCHes a paid completed visit with status COMPLETED and no amount.
- Fix: the status endpoint must never accept or change money.

**M-2 [V] Staff discount cap is never enforced**
- Where: `frontend/lib/services/invoiceMath.ts:122` (only tests call it); `frontend/app/api/invoices/route.ts:115-130`; `frontend/app/actions/billing.ts:141-162`
- Root cause: the limit is loaded and then ignored.
- Repro: STAFF creates an invoice or checks out with a 100% discount.
- Fix: enforce server-side in both write paths.

**M-3 [V] Receivables count partial invoices twice and miss unpaid ones**
- Where: `frontend/app/api/invoices/route.ts:189-251`; `frontend/lib/data/agingReport.ts:23-47`
- Root cause: the invoice creates a ledger plan only when there are payments and never links it to the appointment; aging reads plans and unlinked visits, never invoices.
- Repro: partially pay an invoice on an appointment and two receivable rows appear; an unpaid invoice with no appointment appears nowhere.
- Fix: make Invoice the receivable source, or link and include in one transaction.

**M-4 [V] Checkout can record the same payment twice**
- Where: `frontend/app/actions/billing.ts:105-135,246-271`; `frontend/features/dashboard/ClinicDashboard.tsx:104-110` [T]
- Root cause: no status guard or idempotency key; `amountPaid` is read outside the transaction; the dashboard passes no busy flag.
- Repro: double-tap "Save" on the dashboard over a slow connection, or check out again from a stale tab.
- Fix: conditional status update inside the transaction, idempotency key, disable while submitting.

**M-5 [V] Dashboard checkout shows the whole package as still due**
- Where: `frontend/lib/data/dashboardQueries.ts:56-58`; `frontend/components/shared/CheckoutDialog.tsx:147-149`
- Root cause: the plan query omits `payments`, so "paid" computes as 0.
- Repro: part-pay a plan, then complete its next visit from the dashboard. This invites over-collection.
- Fix: select payments with their type and subtract refunds.

**M-6 [V] Invoicing a checked-out visit bills it again and overwrites its money**
- Where: `frontend/app/api/invoices/route.ts:238-251`
- Root cause: `price`, `discount` and `amountPaid` are replaced by this invoice's values; no check that the appointment belongs to the patient or is unbilled.
- Repro: invoice the same appointment twice, the second with no payment; `amountPaid` drops to 0.
- Fix: validate ownership and state; add, do not replace.

**M-7 [V] Doctors can create treatment plans and payments with no controls**
- Where: `backend/src/routes/patient-treatments.routes.ts:10-64`
- Root cause: DOCTOR is in the role list; arbitrary `totalCost` and `initialPayment`, no schema, closed-day lock, audit or `recordedById`.
- Repro: DOCTOR posts a plan with an initial payment on an already approved day.
- Fix: ADMIN/STAFF only for money, one shared money service.

#### Clinical and data integrity

**C-1 [V] Medical alerts can be erased by the next booking**
- Where: `frontend/components/walk-in/RegisteredPatientWorkspace.tsx:126-138,182,195-204`; `backend/src/lib/bookingService.ts:261-267`
- Root cause: after a booking the form resets without `medicalAlerts` while the patient stays selected; the next submit sends an empty string and the server stores null.
- Repro: select a patient with an alert, book, book again without reselecting.
- Fix: send the field only when edited; a booking must never clear it.

**C-2 [V] A stale plan id books a different procedure at Rs 0**
- Where: `frontend/components/walk-in/WalkInBookingForm.tsx:91`; `backend/src/lib/bookingService.ts:466-500`
- Root cause: changing the procedure keeps `patientTreatmentId`; the server does not check the plan's patient or treatment and sets price 0.
- Repro: patient with an active root-canal plan, change procedure to implant, book.
- Fix: clear the id on change and validate it server-side.

**C-3 [V] Unrelated repeat visits are merged into a "plan" and priced 0**
- Where: `backend/src/lib/bookingService.ts:411-465`
- Root cause: any earlier unlinked visit of the same treatment is promoted to a two-session plan automatically.
- Repro: book a scaling today and another next month; the second is Rs 0.
- Fix: link sessions only on an explicit choice.

**D-1 [V] The live database cannot be rebuilt from this branch**
- Where: `backend/prisma/migrations/` versus the `_prisma_migrations` table of the local database; `backend/prisma/migrations/20261125165000_phase1_security_integrity/migration.sql:51-53`
- Root cause: 11 applied migrations are missing from this branch (for example `20261201150000_step5b_doctor_scoped_booking`); they exist on `dev/step5b2` and `phase6/role-split`. The live database has only the per-doctor overlap constraint, but a fresh `migrate deploy` here would also keep the clinic-wide `Appointment_no_overlap_active`.
- Repro: deploy to an empty database, then book two doctors at the same time; the second is rejected.
- Fix: decide which branch owns the schema, bring the migrations across, and test a from-empty deploy in CI. **Do this before any schema change.**

### 3.2 P1

| ID | Finding and root cause | Repro | Evidence |
|---|---|---|---|
| S-7 [V] | Password reset does not end existing sessions or clear lockout: no `tokenVersion` bump | Reset while logged in elsewhere; the old session keeps working | `backend/src/routes/auth.routes.ts:379-386` |
| S-8 [T] | Sessions die after 1 hour: a refresh cookie is issued but never used | Sign in, wait, save: 401 | `auth.routes.ts:156-170` |
| S-9 [T] | Public `register-request` still live: unthrottled, enumerates emails, can overwrite an invite | POST an existing email: 409 | `auth.routes.ts:394-447` |
| S-10 [T] | Next handlers have no CSRF/Origin check with `SameSite=None`; emailed link base comes from request Origin | Cross-site POST by a logged-in admin mails a link to a foreign host | `auth.routes.ts:160,168`; `frontend/app/api/staff-accounts/[id]/reset-password/route.ts:12` |
| S-11 [T] | Login throttle trusts raw `X-Forwarded-For`; 5 failures lock any account | Rotate the header to bypass; spam one email to lock the admin out | `auth.routes.ts:46-49`; `frontend/middleware.ts:102-104` |
| S-12 [T] | Forced password change is enforced by pages only; staff default password in source | Call any API with a temporary password | `backend/src/middleware/auth.middleware.ts:39-55`; `backend/src/routes/staff.routes.ts:212-222` |
| S-13 [T] | DOCTOR receives money data | Read the plan endpoints or profile payload as DOCTOR | `patient-treatments.routes.ts:67-133`; `appointments.routes.ts:610-641`; `patientClinicalData.ts:69,175-180` |
| S-14 [V] | Patient file storage is not git-ignored | `git add -A` would commit X-rays | `frontend/lib/services/secureFiles.ts:9` |
| S-15 [T] | Open redirect after login via `callbackUrl` | `/login?callbackUrl=https://elsewhere` | `frontend/app/login/page.tsx:26,55-56` |
| S-16 [T] | If UI and API are on different hosts the host-only cookie breaks login (depends on hosting) | Deploy on two hosts | `frontend/lib/api-client.ts:6-7,24`; `auth.routes.ts:156-162` |
| M-8 [T] | Refunds do not update the invoice; refund and payment limits are checked outside the transaction | Refund an invoiced payment: invoice still "Paid"; two desks submit together | `frontend/lib/services/refunds.ts:22-96`; `frontend/app/api/invoices/[id]/route.ts:83-140` |
| M-9 [T] | Installment endpoint accepts overpayment; no transaction | Record more than the balance | `patient-treatments.routes.ts:130-207` |
| M-10 [T] | Staff dashboard checkout can overwrite booked price and discount with list price | Complete a discounted booking as STAFF | `frontend/lib/data/dashboardMappers.ts:24-25`; `useDashboardActions.ts:45-52` |
| M-11 [T] | Payment ledger lists each checkout payment twice | Open a plan patient's ledger | `frontend/components/admin/patients/PatientProfileView.tsx:546-590` |
| M-12 [T] | No way to collect a single-visit balance from where staff are sent | Part-pay a visit, open Receivables, press Collect | `frontend/features/staff/ReceivablesQueue.tsx:126-129` |
| M-13 [T] | Invoice revenue credited to the wrong doctor and treatment | Two-item invoice by two doctors | `frontend/lib/data/financeReports.ts:313-327` |
| M-14 [T] | Daily closing accepts future dates; approve skips the note rule | Approve tomorrow | `frontend/lib/validations/billing.ts:44,52`; `frontend/lib/services/dailyClosing.ts:77-100` |
| F-1 [T] | Past times and holidays can be booked: only availability checks them | Use a custom start time | `backend/src/lib/bookingService.ts:120-187` |
| F-2 [T] | Cancel and reschedule accept finished visits | Cancel a COMPLETED visit via API | `appointments.routes.ts:777-1010` |
| F-3 [T] | Arrived and in-chair visits lose actions; no "Mark arrived" in the table | Mark arrived from the dashboard, open Appointments | `frontend/components/appointments/AppointmentsTable.tsx:920,1183` |
| F-4 [T] | One tap marks Missed, even future visits; no confirm or undo | Tap the icon | `AppointmentsTable.tsx:930,1193` |
| F-5 [T] | Doctor can complete a future appointment | Press Complete on a later visit | `frontend/app/api/doctor/appointments/[id]/status/route.ts:49-67` |
| F-6 [T] | "Complete Visit" opens an ongoing case for single visits; differs by screen | Complete from a profile, then from the dashboard | `PatientProfileView.tsx:1018`; `frontend/lib/services/treatmentEpisodes.ts:31-99` |
| F-7 [T] | Waitlist "Notify slot" sends nothing but shows success and marks NOTIFIED | Press Notify | `frontend/lib/services/notificationTransports.ts:75-88` [V]; `frontend/lib/services/waitlist.ts:77-97` |
| F-8 [T] | Dead WhatsApp retry, templates and n8n copy remain | Retry a WhatsApp row | `frontend/features/operations/NotificationLogPanel.tsx:102,171-175` |
| F-9 [T] | "Save & Print Receipt" does not print from the dashboard | Press it | `frontend/features/dashboard/useDashboardActions.ts:57-85` |
| F-10 [T] | "Next session" at checkout drops fee, doctor and duration | Enter a fee, open the new visit | `frontend/app/actions/billing.ts:319-343` |
| F-11 [T] | Appointments-page checkout omits `isMultiSession`, so package fees are unavailable and a case is costed at one visit | Compare the two checkouts | `frontend/app/admin/appointments/page.tsx:52-54` |
| F-12 [T] | Age required then discarded; CNIC collected then dropped | Register, reopen the patient | `frontend/components/walk-in/NewPatientIntake.tsx:97-99`; `backend/src/routes/admin.routes.ts:312-331` |
| F-13 [T] | Second family member on one phone is saved with no phone, no warning | Register two on one number | `bookingService.ts:335-375` |
| F-14 [T] | Directory search keeps the old page, showing empty results | Go to page 3, type a name | `RegisteredPatientWorkspace.tsx:249` |
| F-15 [T] | First alphabetical procedure is preselected | Open booking, submit | `RegisteredPatientWorkspace.tsx:135` |
| F-16 [T] | Doctor header search always returns nothing: endpoint is ADMIN/STAFF only | Search as DOCTOR | `frontend/components/admin/Header.tsx:236`; `appointments.routes.ts:381` [V] |
| F-17 [T] | Doctor is shown actions that return 403 (consents, before/after, file delete) | Press them | `frontend/app/api/consents/route.ts:23-24`; `frontend/app/api/before-after/route.ts:81-82` |
| F-18 [T] | Doctor booking dialog shows Rs 0 for every procedure | Open it | `PatientProfileView.tsx:854,1339,2859` |
| F-19 [T] | "Book with Dr. X" ignores the chosen doctor; its modal hides non-website procedures | Press it | `frontend/app/staff/doctors/StaffDoctorsClient.tsx:215-235`; `frontend/components/staff/UnifiedBookingModal.tsx:29` |
| F-20 [T] | "Any available" reschedule shows slots the server rejects | Reschedule with Any | `appointments.routes.ts:855,871` |
| F-21 [T] | "Last visit" and "Next session" are wrong (newest-first list) | Patient with past and future visits | `PatientProfileView.tsx:376-379` |
| F-22 [T] | Lab table goes stale after actions once filtered or paged | Filter, advance a stage | `frontend/features/polish/LabOrdersPanel.tsx:158,174,305` |
| F-23 [T] | Doctor leave dates shift one day earlier on reload | Set the 10th, reload | `frontend/lib/services/doctorLeave.ts:6-8,81-82` |
| F-24 [T] | Availability card handles only the lead doctor; approvals overwrite earlier leave | Approve two leaves | `doctorLeave.ts:11,74`; `frontend/app/api/admin/leave-requests/route.ts:52-61` |
| F-25 [T] | Inventory delete is immediate, hard and unaudited; quantity edits overwrite | Tap the bin | `frontend/features/operations/InventoryAdminPanel.tsx:80-93,133-142`; `backend/src/routes/inventory.routes.ts:132-179` |
| F-26 [T] | "Full data export" truncates and omits invoices, clinical records, inventory | Download backup | `frontend/lib/services/clinicBackup.ts:5-47` |
| F-27 [T] | Several settings do nothing (public content, advance notice, cancellation cutoff) | Toggle "show reviews" off | `frontend/features/polish/PublicContentCard.tsx:43-55`; `frontend/features/polish/BookingRulesCard.tsx:59,67` |
| F-28 [T] | Holiday and "today" boundaries use server-local time | Run on a UTC host | `backend/src/routes/settings.routes.ts:94,139,246-248,310`; `appointments.routes.ts:694` |
| W-1 [T] | `/site` phone 0303 5080011 conflicts with settings and portal 0314 5475528 | Compare footer and a portal WhatsApp message | `frontend/lib/elite-site/routes.ts:24-26`; `backend/src/routes/settings.routes.ts:13-15` |
| W-2 [M] | Header is not sticky: `overflow-x:hidden` ancestors defeat `position:sticky` | Scroll; header top = -2000 after 2000px | `frontend/app/site/elite-site.css:25,36-47`; `frontend/app/globals.css:7-11` |
| W-3 [M] | First mobile call-to-action at y=1235 on a 667px screen | Open `/site` on a phone | `elite-site.css:769-790` |
| W-4 [T] | Setting `SITE_BASE=""` alone breaks links and collides with legacy pages | See checklist in §6.5 | `frontend/lib/elite-site/routes.ts:1,19` |
| W-5 [M] | Service images hotlinked from five third-party sites, 3.75 MB at 390px; usage rights unverified | Open `/site/services` | `frontend/lib/elite-site/data.ts:42-96` |
| W-6 [T] | Ratings always show five stars; hardcoded testimonials labelled "Google Review" (authenticity unverified) | View a 1-star database review | `frontend/components/elite-site/ReviewsCarousel.tsx:118,168`; `data.ts:177-227` |
| W-7 [T] | No Dentist schema, canonical, sitemap or robots; duplicate section pages | Inspect source | `frontend/app/site/layout.tsx:32-36` |

### 3.3 P2

| ID | Finding, cause and repro | Evidence |
|---|---|---|
| P2-1 | "Today" from `toISOString()` is yesterday between 00:00 and 05:00 PKT | `WalkInBookingForm.tsx:43`; `NewPatientIntake.tsx:123`; `CheckoutDialog.tsx:286`; `RescheduleDialog.tsx:58` |
| P2-2 | Device or server-local day maths instead of Karachi | `frontend/app/admin/appointments/page.tsx:33-45`; `AppointmentsTable.tsx:151-165`; `DoctorDashboardClient.tsx:68`; `frontend/app/staff/appointments/page.tsx:27-52` (bad `status` param can also 500) |
| P2-3 | Patient lists capped at 500/500/300: older patients unsearchable | `frontend/app/staff/patients/page.tsx:28`; `frontend/app/doctor/patients/page.tsx:38`; `frontend/lib/data/polishData.ts:85` |
| P2-4 | Doctor calendar takes 150 ascending from 7 days ago: future visits drop when busy | `frontend/app/doctor/calendar/page.tsx:19-26` |
| P2-5 | Silent caps on feedback (200), expenses (300), refunds and invoices (100) | `frontend/lib/services/feedbackAdmin.ts:9` |
| P2-6 | Only pages 1-5 reachable in Appointments pagination | `AppointmentsTable.tsx:1246` |
| P2-7 | Hydration error #418 on 16 routes [M]; cause not yet identified | Seen on admin and staff routes; `frontend/app/admin/appointments/page.tsx:33` date handling is an unverified suspect |
| P2-8 | `?service=constructor` or `__proto__` returns HTTP 500 [M]; unknown value is a soft 404 | `frontend/app/site/treatments/page.tsx:22,42-43` |
| P2-9 | Gallery lightbox, mobile menu and feedback modal are not full dialogs (focus, scroll lock, 23px close) | `frontend/components/elite-site/GalleryLightbox.tsx:46-72`; `SiteHeader.tsx:104-146`; `elite-site.css:2344-2365` |
| P2-10 | Hero video (397 KB) preloads but never autoplays, no poster; typewriter shifts layout | `frontend/components/elite-site/HeroConsultation.tsx:14-91` |
| P2-11 | `/site` content errors: missing office number, hardcoded year, duplicate photo, two clinic names | `routes.ts:31-41`; `SiteFooter.tsx:98,121`; `data.ts:162,168` |
| P2-12 | Receipt logo `/logo-transparent.png` is 404 [M] | `frontend/components/admin/receipt/ReceiptDocument.tsx:60`; `frontend/lib/services/receiptPrintHtml.ts:307` |
| P2-13 | Settings: lead-doctor fallback never runs; doctor save errors show success; hardcoded Google account shown as "Active" | `frontend/app/admin/settings/page.tsx:26-29`; `SettingsForm.tsx:364-381,1323-1328` |
| P2-14 | CSV and audit-log times are UTC or browser-local | `frontend/app/api/reports/export/route.ts:26-63`; `frontend/features/operations/AuditLogsPanel.tsx:63-70` |
| P2-15 | Typed counted cash is wiped on preview refresh | `frontend/features/closing/DailyClosingForm.tsx:31-38` |
| P2-16 | Upload keeps client extension into the public folder; file view is logged before the ownership check | `backend/src/routes/upload.routes.ts:20-36`; `frontend/app/api/patient-files/[id]/download/route.ts:16-27` |
| P2-17 | Cron secret accepted in query string; raw error text and JWT returned in bodies | `backend/src/routes/cron.routes.ts:18-31`; `auth.routes.ts:191,194` |
| P2-18 | `pnpm test:routes` checks only that a guard exists, so none of S-2, S-3, M-1, M-2 is caught; its live matrix also has a stale `/api/recalls` entry | `scripts/test-routes.mjs:134`; `scripts/public-routes-allowlist.json` |
| P2-19 | Retired-channel copy still shown ("Website, WhatsApp", "booking portal") | `WalkInBookingForm.tsx:56`; `SettingsForm.tsx:983,1175,1452`; `AppointmentsTable.tsx:1310` |
| P2-20 | Waitlist has no try/catch or phone normalisation; doctor leave accepts past or overlapping dates | `frontend/app/api/waitlist/[id]/route.ts:13-26`; `frontend/app/api/doctor/schedule/route.ts:45-87` |

### 3.4 RBAC answers

| Question | Answer |
|---|---|
| Can STAFF call ADMIN-only finance APIs (revenue, expenses, refunds)? | No direct path [T], but M-1 lets STAFF rewrite collected money |
| Can STAFF read audit logs, backup, notification logs or write settings? | No [T] |
| Can STAFF become ADMIN? | **Yes**, by S-2 or S-3 [V] |
| Is DOCTOR limited to own patients? | Yes on the Next patient pages and record APIs [T]; finance fields leak (S-13) |
| Does `frontend/middleware.ts` protect APIs? | No. It returns early for `/api`; each handler must check [V] |

---

## 4. UI Styling and Colour Palette Critique

### 4.1 Why it feels unsatisfying

1. **The body font is not loading (highest impact, smallest fix).** [V][M] `frontend/app/globals.css:17` sets `--font-sans: var(--font-poppins), var(--font-geist-sans), sans-serif`, and `--font-geist-sans` is defined nowhere. An undefined `var()` with no fallback invalidates the whole value, so every page renders in the system font. Defining the variable in the live page immediately restored Poppins. Fix: remove the Geist references (`:17,19`). Expect small reflows; re-check layouts after.
2. **Cinzel is applied per page, by hand.** 12 routes have a system-font `h1` [M]: walk-in, book, appointments, patients, patient profile, settings and their staff twins. The same app looks like two products.
3. **Obsidian is heavy and gold is decorative.** A near-black sidebar beside near-white content gives the hardest contrast on screen to navigation rather than to the task. Its inactive labels are `#737373` on `#0A0A0A` (4.18:1, fails).
4. **Gold is used where it cannot be read.** `#FFD700` on ivory is 1.37:1; `#F5C400` on white is 1.64:1.
5. **Too many near-identical values.** 65 distinct hex values, including four blacks, several greys (`#525252`, `#5C5C5C`, `#666666`, `#737373`) and several off-whites.
6. **Geometry drifts.** `rounded-xl` 455, `rounded-lg` 242, `rounded-full` 218, `rounded-2xl` 202, `rounded-md` 72, `rounded-3xl` 63 uses.
7. **Off-brand hues remain.** 134 `slate-*` uses, plus blue 33, sky 23, cyan 12, indigo 3.

### 4.2 Measured hex usage against tokens

In-scope TSX (legacy and `/site` excluded): **4,805 hex literals, 65 distinct; 4,559 arbitrary `-[#hex]` classes against 162 token classes.**

| Hex | Uses | Hex | Uses |
|---|---|---|---|
| #E7E2D8 | 681 | #525252 | 214 |
| #111111 | 567 | #737373 | 212 |
| #666666 | 412 | #CA8A04 | 203 |
| #8A5E00 | 379 | #0A0A0A | 199 |
| #404040 | 321 | #F0ECE3 | 143 |
| #FAFAF9 | 262 | #F5F3EE | 136 |
| #FFFDF2 | 242 | #FFD700, #EADBC1 | 238 each |

Heaviest files: `PatientProfileView.tsx` 409, `AppointmentsTable.tsx` 285, `SettingsForm.tsx` 197, `PatientsTable.tsx` 192, `ProfitOverviewTab.tsx` 135.

### 4.3 WCAG contrast, every main pair

AA needs 4.5:1 for normal text, 3:1 for large text and UI borders.

| Foreground | #FFFFFF | #FAFAF9 | #FFFDF2 | #F5F3EE | #0A0A0A | Use it for |
|---|---|---|---|---|---|---|
| #111111 | 18.88 | 18.08 | 18.51 | 17.03 | 1.05 | Primary text |
| #525252 | 7.81 | 7.48 | 7.66 | 7.05 | 2.53 | Secondary text |
| #666666 | 5.74 | 5.50 | 5.63 | 5.18 | 3.45 | Merge into #525252 |
| #737373 | 4.74 | 4.54 | 4.65 | **4.28** | **4.18** | Fails on muted and sidebar |
| #8A5E00 | 5.70 | 5.46 | 5.59 | 5.14 | 3.47 | Gold text on light |
| #9A6B00 | 4.69 | **4.49** | 4.60 | **4.23** | 4.22 | Drop for text |
| #CA8A04 | **2.94** | **2.81** | **2.88** | **2.65** | 6.74 | Chart and focus only; not text |
| #FFD700 | **1.40** | **1.34** | **1.37** | **1.26** | 14.12 | Dark surfaces only |
| #F5C400 | **1.64** | **1.57** | **1.61** | **1.48** | 12.05 | Dark surfaces only |
| #A3A3A3 | **2.52** | **2.42** | **2.47** | **2.27** | 7.85 | Sidebar labels only |
| #EF4444 | 3.76 | 3.60 | 3.69 | 3.39 | 5.26 | Icons; use #B91C1C for text |
| #15803D | 5.02 | 4.80 | 4.92 | 4.52 | 3.95 | Success text |
| #B68A47 | 3.13 | 2.99 | 3.07 | 2.82 | 6.33 | Large text only |

Other pairs: `#111111` on `#FFD700` 13.46 (good primary button); white on `#CA8A04` 2.94 (fails); `#8A8276` on white 3.79 (fails); borders `#EADBC1` 1.36 and `#E7E2D8` 1.29 on white, fine as decoration but too weak to be the only edge of an input (needs 3:1).

#### Failing pairs found on the live pages [M]

| Pair (text on background) | Ratio | Text nodes | Where (sample) |
|---|---|---|---|
| #737373 on #0A0A0A | 4.18:1 | 73 | /admin, /admin/appointments, /admin/audit-logs +32 more |
| #D4D4D4 on #FFFDF2 | 1.45:1 | 35 | /admin, /admin/appointments, /admin/audit-logs +32 more |
| #F5C400 on #FFFFFF | 1.64:1 | 20 | /site, /site/reviews |
| #9A7800 on #FFFFFF | 4.15:1 | 16 | /site, /site/reviews |
| #CAD5E2 on #FFFFFF | 1.49:1 | 11 | /admin/settings, /doctor/calendar |
| #CAD5E2 on #FAFAF9 | 1.42:1 | 5 | /admin/patients, /admin/patients/:id, /doctor/patients/:id +2 more |
| #FFFFFF on #CA8A04 | 2.94:1 | 3 | /admin/patients/:id, /doctor/patients/:id, /staff/patients/:id |
| #FFD700 on #FFFDF2 | 1.37:1 | 2 | /admin, /staff |
| #CA8A04 on #FFFFFF | 2.94:1 | 2 | /admin/revenue |
| #FF2056 on #FFFFFF | 3.75:1 | 2 | /admin/closing, /staff/closing |
| #F43F5E on #FFFFFF | 3.67:1 | 1 | /admin/revenue |
| #F59E0B on #FFFFFF | 2.15:1 | 1 | /admin/revenue |
| #0284C7 on #FFFFFF | 4.1:1 | 1 | /admin/revenue |
| #FFFFFF on #009966 | 3.65:1 | 1 | /admin/doctors |
| #FFFFFF on #87898D | 3.51:1 | 1 | /admin/settings |
| #FFFFFF on #E17100 | 3.2:1 | 1 | /admin/settings |

(`#D4D4D4` text is often a disabled or decorative state; confirm per case. `#CAD5E2` is leftover slate.)

### 4.4 Gold, ivory and obsidian diagnosis

The palette itself is right. The problem is roles: obsidian takes large areas, gold is asked to be text, icon, border, badge and button, and ivory and white differ so little (1.04:1) that cards rely entirely on a faint border.

### 4.5 Recommended tokens (60-30-10)

**60% canvas and surfaces · 30% ink and structure · 10% or less gold and status.** Target 85-90% neutral or ivory by area.

| Token | Value | Role |
|---|---|---|
| `--canvas` | #FAFAF9 | Page |
| `--surface` | #FFFFFF | Cards, tables, dialogs |
| `--surface-muted` | #F5F3EE | Table headers, hover |
| `--surface-gold` | #FFFDF2 | Selected row, highlight only |
| `--ink` | #111111 | Text, primary button fill |
| `--ink-2` | #525252 | Secondary text |
| `--border` | #E7E2D8 | Cards, dividers |
| `--border-input` | #8A8276 | Inputs (3.79:1) |
| `--gold-text` | #8A5E00 | Links, active labels on light |
| `--gold` | #FFD700 | Fill with ink text, or accent on dark |
| `--focus` | #CA8A04 | Focus ring (2px plus offset) |
| `--sidebar` / `--sidebar-text` | #111111 / #A3A3A3 | Or a light sidebar (see §8) |
| `--success` / `--warning` / `--danger` | #166534 / #92400E / #B91C1C on #F0FDF4 / #FFFBEB / #FEF2F2 | Status only (6.8, 6.8, 5.9) |

Rules: one primary action per view; gold never carries meaning alone; no gold text on light; no hex in components once tokens exist (lint it).

### 4.6 Typography, spacing and components

- **Cinzel helps** on the wordmark, page titles and `/site` headings. **It hurts** in table headers, buttons, dialog titles under 18px and anything with numbers. Apply it through one `PageHeader` component.
- Poppins: 14px body in dense desktop tables, 16px for every input (prevents iOS zoom), tabular numerals for money.
- Cards `rounded-2xl`, controls `rounded-lg`, pills `rounded-full`; delete `rounded-3xl` and `xl` on cards. `components/ui/card.tsx` defaults to `xl`; change the default.
- Spacing: 4px base; page padding 16 mobile, 24 desktop.
- `/site` uses four palettes and three body fonts including Arial (`elite-site.css:268,802,1050,1720`).
- Missing patterns: consistent empty states, inline field validation, undo, a shared confirm dialog (native `window.confirm` at `FeedbackPanel.tsx:78`, none on inventory delete), focus trap and Escape on hand-rolled modals (`DoctorsAdminPanel.tsx:219-233`), keyboard access to closing-history rows.

### 4.7 Missing features by role

- **Admin:** collect balance from any list, inventory edit/search/history, expense CSV, feedback search, audit export, a day/chair grid.
- **Staff:** Mark arrived everywhere, book from waitlist, duplicate-patient warning, call button on rows.
- **Doctor:** real calendar with date jump, allergies on the queue card, call button, cancel a leave request.

---

## 5. Mobile Operability Gap Analysis

Measured: no page-level horizontal overflow at any of the four widths. Tables are clipped on 15 routes at 375 and 390px, 9 routes at 768px (appointments, patients, services, notifications, staff, audit logs, staff appointments, staff patients, receivables) and audit logs even at 1440px.

### 5.1 Workflow friction

| Role | Daily job | Today (estimated) | Ideal |
|---|---|---|---|
| Reception | Book walk-in | ~8 taps, 2-3 screens | 4: date and doctor preset, next free slots |
| Reception | Mark arrived | 1 tap after 2-3 screens of scrolling, dashboard only | Queue first, 1 tap |
| Reception | Check out and collect | 2-4 taps, long dialog | 3: bottom sheet with balance, method, Collect |
| Reception | Find patient, call, balance | 3 taps, balance a screen down | 1-2 from the result row |
| Reception | Reschedule or cancel | 5-7 taps; impossible once arrived | 3-4 from an action sheet |
| Admin | See today's money | Scroll a 3,000px+ page | Sticky summary |
| Admin | Approve closing | History table scrolls sideways | Card per day with Approve |
| Admin | Refund | Four stacked report tables | Search patient, payment card, Refund |
| Admin | Restock inventory | Actions off-screen | Card with stepper |
| Admin | Approve leave | Works; modal lacks focus trap | Bottom sheet |
| Doctor | Next patient and chart | 1 tap (already good) | Add allergies and call |
| Doctor | Start / complete | 1 tap | Sticky primary button |
| Doctor | Note and tooth chart | ~5 taps; 32 teeth too small at 375px | Quadrant zoom, tap tooth, finding |
| Doctor | Follow-up | ~5 taps, only after Start | "1 week / 2 weeks" chips, 2 taps |
| Doctor | Prescription or lab | ~4-6 taps | From the visit card, prefilled |

### 5.2 Patterns to adopt

- **Bottom tab bar** (Queue, Book, Patients, More); today there is only a drawer (`frontend/components/shared/PortalShell.tsx`).
- **Card layout below 768px** for every table; `components/patients/PatientsTable.tsx:394` already does this well.
- **Bottom sheets** for checkout, reschedule and row actions; sticky footer buttons.
- **Stepper** for walk-in: patient, visit, time, confirm. Phone-first lookup.
- **Touch odontogram:** one quadrant at a time, 44px teeth, finding chips.
- 44px targets, 16px inputs, no hover-only actions, `dvh` for overlays.
- **PWA:** there is no manifest or service worker [V]. Add manifest, icons and install prompt. Do not cache patient data offline without a decision (§8).
- **Sharing receipts and reports:** add the Web Share API with a PDF, plus a `wa.me` link.

---

## 6. Architecture, Dual-API and Clean-Code Debt

### 6.1 API map

E = Express (`backend/src/routes`), N = Next (`frontend/app/api`), A = server action or page query.

| Feature | Endpoints | Duplicated? |
|---|---|---|
| Auth | E login, logout, me, password flows, register-request, google; N logout | Logout twice; `lib/auth.ts` twins |
| Booking | E walk-in, doctor-book, availability; A next-session calls walk-in over HTTP | One service (good) |
| Appointment status | E status and reschedule; A status and checkout; N doctor status, invoices | **5 writers, different rules** |
| Money | A checkout; N invoices, invoice payments, refunds; E plans and installments | **5 writers** |
| Patients | E get/patch, history, three searches; N patient-records, reassign | Edit twice |
| Doctors / staff | E `/api/doctors`, `/api/staff`; N admin/doctors, staff-accounts | Yes; E `/api/staff` unused and weaker |
| Settings | E settings, holidays; N rules, templates, receipt-template | Split over one row |
| Expenses | N expenses, petty-cash; E inventory creates expenses | Yes |
| Reports | N closing, reports, receivables; A revenue; E dashboards (no caller) | Several revenue definitions |
| Notifications | E `/api/notifications` (PATCH is a no-op); N logs | Same prefix, two features |
| Dead call | `PaymentStatusToggle` calls a route that does not exist; component unused | |

**Direction:** one money service and one status transition map, used by every writer. Then move features to one layer each; do not attempt a big-bang merge.

### 6.2 Files over 400 lines (31 in scope)

| File | Lines | Split into |
|---|---|---|
| `components/admin/patients/PatientProfileView.tsx` | 2902 | Header, one file per tab, shared `VisitActions`, receipt builders |
| `app/site/elite-site.css` | 2494 | Per-section files |
| `components/appointments/AppointmentsTable.tsx` | 1572 | Filters hook, row, card, detail dialog, action rules |
| `components/admin/settings/SettingsForm.tsx` | 1534 | Profile, doctor, hours, holidays, calendar sub-pages |
| `backend/src/routes/appointments.routes.ts` | 1306 | Availability, booking, status, reschedule, notes |
| `features/polish/LabOrdersPanel.tsx` | 1004 | Table, stage dialogs, data hook |
| `lib/treatmentDetails.ts` (+ identical backend copy) | 882 ×2 | Data file plus helpers, one owner |
| `LabOrderDialog.tsx` | 862 | Form sections, hook |
| `CreateInvoiceModal.tsx` | 799 | Items, discount, payments, hook |
| `components/patients/PatientsTable.tsx` | 790 | Table, cards, filters |
| `lib/data/financeReports.ts` | 780 | Profit, per-doctor, pagination |
| `CheckoutDialog.tsx` | 747 | Billing summary, payment, next session |
| `ProfitOverviewTab.tsx` | 742 | Cards, doctor table, ledgers |
| `backend/src/lib/bookingService.ts` | 707 | Patient resolution, plan linking, create |
| `backend/src/routes/auth.routes.ts` | 629 | Session, password, Google |
| `app/globals.css` | 592 | Tokens, base, utilities |

Remaining 14, between 405 and 582: `StaffManager` (delete), `admin/Header`, `PatientHistoryDialog`, `DoctorsAdminPanel`, `TodayAppointments`, `ClinicalNoteDialog`, `DoctorDashboardClient`, `SchedulePatientSessionDialog`, backend `email.ts`, `InventoryAdminPanel`, `app/actions/billing.ts`, `time-slot-selector`, `receiptPrintHtml`, `lib/elite-site/data.ts`.

### 6.3 Duplication and drift

- Schema, generated clients and many `lib/` files are copied between packages; several have diverged. Zod v4 in the frontend, v3 in the backend.
- Status rules exist twice (`frontend/lib/constants/status.ts:81` and inline in the Express route).
- Three password minimums and two bcrypt costs.
- `.github/workflows/ci.yml` uses `npm` and does not match the pnpm workspace; frontend `lint` checks nothing; the backend has no tests.
- Migration drift (D-1).

### 6.4 Legacy links and safe-to-delete list

**In-scope files that still touch legacy:**
- `frontend/app/setup-password/page.tsx:21` imports `SimpleNavbar`, whose logo links to `/` (`components/SimpleNavbar.tsx:11`).
- `frontend/app/error.tsx:40` links to `/`.
- `frontend/middleware.ts:157` and `frontend/app/api/auth/logout/route.ts:5` redirect to `/`.
- `frontend/app/login/page.tsx:11` imports `app/constants/mockData`.
- `/site` imports no legacy component [V] (`components/elite-site/FaqAccordion` is its own file).

**No importers today [V], safe to delete later:** `StaffSidebar`, `DoctorSidebar`, `StaffManager`, `PaymentStatusToggle`, `app/admin/appointments/AppointmentsTable.tsx`, `TestimonialCard`, `PageTransition`, `ScrollReveal`, `AnimatedCounter`.

**Deletable together with the legacy pages:** `Navbar`, `Footer`, `AboutClient`, `AboutHero`, `ContactForm`, `ContactHero`, `FaqSection`, `FaqAccordion`, `ReviewsSection`, `SmileShowcase`, `AppointmentCtaBanner`, `LeaveFeedbackModal`, `NoticeBanner`, `ToothOrbitalBadge`. `SimpleNavbar` only after setup-password moves to `AuthShell`.

### 6.5 Promoting `/site` to `/`

1. Move `app/site/*` into a route group `app/(site)/`; the constant does not move files.
2. Delete or redirect the colliding `app/page.tsx`, `app/about`, `app/services` (including `[id]`), and decide on `/contact`, `/doctors`, `/feedback`.
3. Make `siteAnchor()` return `/#hash` when the base is empty (`lib/elite-site/routes.ts:19`).
4. Replace hardcoded `/site` in `components/shared/AuthShell.tsx:38,59,75`, `components/admin/Header.tsx:462`, `app/setup-password/page.tsx:234`.
5. Add permanent redirects from `/site/:path*`, preserving `?service=`.
6. Set `SITE_BASE = ""`, then click through every link.

Before promoting, fix W-1 to W-7.

---

## 7. Phased Action Plan (needs your approval)

Effort: S under a day, M a few days, L over a week.

### Phase 0 — Containment (S, do first)
- Rotate committed secrets and seeded passwords (S-5). Confirm whether any deployment used them or the development Docker setup (S-6).
- **Verify:** old keys rejected; no reset link in any response.

### Phase 1 — P0 security, money and data (M-L)

| Step | Work | Effort | Depends on | Verify |
|---|---|---|---|---|
| 1a | Reconcile migrations (D-1) | M | branch decision | Empty-database deploy matches live schema; two doctors book the same time |
| 1b | Safe user `select`, role filters, token validation and hashing, OAuth guard (S-1..S-4, S-6, S-7) | M | — | Negative tests per role; no hash or token in any response |
| 1c | One money service: no money in status route, idempotency, discount cap, invoice and ledger linked, doctor blocked (M-1..M-7) | L | 1a if schema changes | Unit tests for double submit, cap, refund, receivables totals |
| 1d | Alerts and plan safety (C-1..C-3) | S | — | Repro steps no longer reproduce |
| 1e | Extend `test:routes` with role and ownership cases; fix CI to pnpm | S | 1b | CI fails if a guard is removed |

### Phase 2 — Design system and palette (M)
- Fix the font variable (S, immediate win), tokens from §4.5, replace hex by codemod, one `PageHeader`, card and table primitives, dialog and empty-state patterns.
- **Depends on:** Phase 1 for files both touch. **Verify:** zero contrast failures on the 48 routes; no `slate-*`; hex literals near zero; screenshots reviewed.

### Phase 3 — Mobile-first workflows and features (L)
- Order: bottom tabs and 44px/16px pass (M), card layouts (M), checkout sheet and collect-balance (M), walk-in stepper (M), status actions (S), doctor odontogram (M), PWA (S). Include P1 F-1 to F-28.
- **Depends on:** 1c, 2. **Verify:** tap counts in §5.1 met on a real phone; no clipped table at 375px.

### Phase 4 — Decomposition and `/site` (M-L)
- `/site` fixes W-1..W-7 (M), then promotion checklist (S). Split large files as they are touched; remove dead code; consolidate APIs feature by feature.
- **Verify:** build, `tsc`, tests; Lighthouse on `/site`; redirects work.

W-1 (wrong phone number) and W-2 (sticky header) are small enough to do alongside Phase 1.

---

## 8. Open Product and Design Decisions

1. **Which branch owns the database schema** — this one, or `dev/step5b2` / `phase6/role-split`? Is there a production database, and which branch built it?
2. **Which phone number is correct:** 0303 5080011 (`/site`) or 0314 5475528 (settings and portal)?
3. **May STAFF ever see or change money already collected,** or should every correction be an ADMIN refund or void with a reason?
4. **Should doctors see any price information at all?**
5. **Repeat visits:** should reception always choose "new treatment" or "session of a plan", with no automatic linking?
6. **How long should a shift session last,** and is there a shared reception device that needs quick user switching?
7. **Sidebar:** keep obsidian for brand, or move to a light sidebar with a gold active marker to reduce heaviness?
8. **Phones:** are reception and doctors actually on phones daily, or mainly tablets? This decides whether Phase 3 starts with 375px or 768px.
9. **Offline:** is an installable app enough, or must the queue work without a connection (with patient data cached on the device)?
10. **Testimonials and service photos:** are the seven "Google Review" quotes real and permitted, and do you have your own treatment photos?
