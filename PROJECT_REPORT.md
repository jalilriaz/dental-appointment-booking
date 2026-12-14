# Elite Dental & Aesthetic Centre — Complete Project Report

> **Generated from codebase analysis only.** Every claim, file path, endpoint, database model, and status in this report reflects what is actually present in the repository.

---

## 1. Project Overview

> **In simple words:** This is a complete digital management system and public website for **Elite Dental & Aesthetic Centre** (a dental clinic in G-8 Markaz, Islamabad). Patients can browse treatments and book appointments online or via WhatsApp, receptionists can manage the daily front desk and cash collection, and the clinic admin/doctor can oversee clinical records, finances, staff, and clinic settings.

### Purpose, Target Users, and Overall Summary
- **Purpose:** Combines a public-facing dental clinic website (service catalog, doctor profile, reviews, online booking) with an internal clinic operations suite (appointment scheduling, walk-in registration, multi-session treatment plans, clinical notes & odontogram, prescriptions, consent forms, lab orders, daily cash closing, expenses, financial/clinical reports, and WhatsApp/n8n automation).
- **Target Users:**
  1. **Patients (Public Visitors):** Browse treatments, view doctor credentials, read/submit feedback, and book appointments online (no web login—patient portal login is deprecated in favor of WhatsApp via n8n).
  2. **Receptionist (`STAFF` role):** Operates the `/staff` (aliased as `/reception`) front-desk portal—manages daily queue, walk-in bookings, appointments, waitlist, lab order status updates, patient directory, consent forms, and end-of-day cash closing submission.
  3. **Clinic Admin / Lead Doctor (`ADMIN` role):** Full access to `/admin`—everything Receptionists can do plus financial KPIs, profit/aging reports, expenses, refunds, closing approval/reopening, clinical notes, prescriptions, patient files, before/after gallery, staff account management, 6-month recalls, notification logs, clinic settings, holidays, and Google Calendar sync.
  4. **Automated WhatsApp Bot (`n8n`):** Authenticates with a bearer secret (`N8N_SECRET_KEY`) against `/api/bot/*` to check availability, book/cancel/reschedule appointments, and fetch daily reminders.

### Tech Stack

| Layer | Technology / Library | Version / Details | Source File |
| :--- | :--- | :--- | :--- |
| **Monorepo & Build** | `pnpm` workspaces + Turborepo | `pnpm@10.34.4`, `turbo@^2.4.4` | [package.json](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/package.json), [pnpm-workspace.yaml](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/pnpm-workspace.yaml), [turbo.json](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/turbo.json) |
| **Frontend Framework** | Next.js (App Router) + React + TypeScript | `next@16.1.6`, `react@19.2.3`, `typescript@^5` | [frontend/package.json](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/package.json) |
| **Styling & UI** | Tailwind CSS v4, Radix UI / shadcn, MUI Icons | `tailwindcss@^4`, `radix-ui@^1.4.3`, `@mui/icons-material@^9.5.0` | [frontend/package.json](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/package.json) |
| **Charts, Calendar & Motion** | Recharts, FullCalendar, Framer Motion, Sonner / react-hot-toast | `recharts@^3.7.0`, `@fullcalendar/react@^6.1.20`, `framer-motion@^12.34.2`, `sonner@^2.0.7` | [frontend/package.json](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/package.json) |
| **Forms & Validation (FE)** | React Hook Form + Zod + TanStack React Query | `react-hook-form@^7.71.1`, `zod@^4.3.6`, `@tanstack/react-query@^5.90.21` | [frontend/package.json](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/package.json) |
| **Backend API Server** | Node.js + Express + TypeScript (`tsx`) | `express@^4.21.2`, `tsx@^4.21.0` | [backend/package.json](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/package.json) |
| **Database & ORM** | PostgreSQL + Prisma ORM | `prisma@^6.19.2`, `@prisma/client@^6.19.2` | [backend/prisma/schema.prisma](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/prisma/schema.prisma) |
| **Auth & Security** | JWT (`jose`, `jsonwebtoken`), `bcryptjs`, `@upstash/ratelimit` (installed) + in-memory rate limiter | `jose@^6.1.3`, `bcryptjs@^3.0.3` | [backend/src/lib/auth.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/lib/auth.ts), [frontend/lib/auth.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/lib/auth.ts) |
| **Integrations** | Nodemailer (SMTP), Google Calendar (`googleapis`), n8n Webhooks (WhatsApp) | `nodemailer@^8.0.1`, `googleapis@^171.4.0` | [backend/src/lib/email.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/lib/email.ts), [backend/src/lib/googleCalendar.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/lib/googleCalendar.ts), [backend/src/lib/n8n.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/lib/n8n.ts) |
| **Containerization** | Docker + Docker Compose (Backend service defined) | `node:20-bookworm-slim` | [backend/Dockerfile](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/Dockerfile), [docker-compose.yml](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/docker-compose.yml) |

### Folder Structure Explained

| Path | Purpose |
| :--- | :--- |
| `/` (root) | Monorepo configuration (`package.json`, `pnpm-workspace.yaml`, `turbo.json`, `docker-compose.yml`), n8n workflow JSON backups (`n8n-workflow-*.json`), and planning markdown files. |
| `frontend/` | Next.js 16 App Router application serving public pages, `/admin` dashboard, `/staff` (`/reception`) dashboard, Next.js API routes (`frontend/app/api/*`), and Server Actions (`frontend/app/actions/*`). |
| `frontend/app/` | All Next.js App Router pages, layouts, API route handlers, and Server Actions. |
| `frontend/components/` | Reusable UI components: public site components (`Navbar.tsx`, `BookingForm.tsx`, `ReviewsSection.tsx`), `ui/` primitives, `shared/` desk components, `admin/` components, `appointments/`, `patients/`, `staff/`, `walk-in/`. |
| `frontend/features/` | Modular feature views used by Admin and Staff pages: `dashboard/`, `closing/`, `expenses/`, `operations/`, `patient-data/`, `polish/`, `reports/`, `services/`, `auth/`. |
| `frontend/lib/` | Server-side data queries (`lib/data/*`), domain services (`lib/services/*`), auth/RBAC helpers (`lib/auth/permissions.ts`), Zod schemas (`lib/validations/*`), and `api-client.ts`. |
| `backend/` | Standalone Express API server running on port `4000`, handling auth, appointments, bot webhooks, cron jobs, treatments, doctors, patients, inventory, settings, and file uploads. |
| `backend/prisma/` | Prisma schema (`schema.prisma`), 14 SQL migrations (`migrations/`), and production seed script (`seed.ts`). |
| `backend/src/` | Express entry (`index.ts`), middleware (`auth.middleware.ts`, `error.middleware.ts`), 16 modular route files (`routes/*.ts`), and shared utilities (`lib/*.ts`). |
| `storage/patient-files/` | Private local disk storage for uploaded patient X-rays, documents, and before/after clinical photos (served only through authenticated Next.js download routes). |

---

## 2. Frontend Report

> **In simple words:** The frontend is built with Next.js 16 and React 19. It powers both the public clinic website (where patients learn about treatments and book visits) and the internal portals for Admins and Receptionists, using a clean teal-and-slate design with charts, calendars, and toast notifications.

### Framework & Version
- **Next.js `16.1.6`** (App Router) with **React `19.2.3`** and **Tailwind CSS v4** ([frontend/package.json](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/package.json)).
- **Routing Rewrites** ([frontend/next.config.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/next.config.ts)):
  - `/reception` and `/reception/:path*` rewrite/redirect to `/staff` and `/staff/:path*`.
  - `/api/:path*` falls back to `${NEXT_PUBLIC_API_URL || "http://localhost:4000"}/api/:path*` whenever a route is not handled by `frontend/app/api/*`.

### List of All Pages & Routes

#### Public & Auth Pages

| Route | Purpose | File |
| :--- | :--- | :--- |
| `/` | Landing page: hero, lead doctor showcase, services preview, smile showcase, testimonials/reviews, FAQs, inline booking form, clinic contact/map. | [frontend/app/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/page.tsx) |
| `/about` | Clinic story, sterilization standards, team/facility overview. | [frontend/app/about/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/about/page.tsx) |
| `/services` | Full treatment catalog with category filtering and pricing. | [frontend/app/services/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/services/page.tsx) |
| `/services/[id]` | Individual treatment detail page with duration, pricing, description, and booking CTA. | [frontend/app/services/[id]/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/services/[id]/page.tsx) |
| `/doctors` | Doctor profile, PMDC registration, qualifications, schedule, and consultation fee. | [frontend/app/doctors/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/doctors/page.tsx) |
| `/contact` | Clinic address (G-8 Markaz, Islamabad), phone/WhatsApp links, and contact form. | [frontend/app/contact/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/contact/page.tsx) |
| `/feedback` | Public patient feedback submission form (`POST /api/feedback`). | [frontend/app/feedback/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/feedback/page.tsx) |
| `/login` | Staff & Admin login page (blocks `PATIENT` role with WhatsApp redirect notice). | [frontend/app/login/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/login/page.tsx) |
| `/forgot-password` | Request password reset email (`POST /api/auth/forgot-password`). | [frontend/app/forgot-password/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/forgot-password/page.tsx) |
| `/reset-password` | Set new password via reset token (`POST /api/auth/reset-password`). | [frontend/app/reset-password/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/reset-password/page.tsx) |
| `/setup-password` | Complete account setup via invite token (`POST /api/auth/setup-password`). | [frontend/app/setup-password/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/setup-password/page.tsx) |
| `/change-password` | Authenticated user password change (mandatory if `mustChangePassword` is true). | [frontend/app/change-password/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/change-password/page.tsx) |

#### Admin Pages (`/admin/*` — `ADMIN` role only)

| Route | Purpose | File |
| :--- | :--- | :--- |
| `/admin` | Main Admin dashboard (KPIs, revenue/appointment charts, today's queue, upcoming schedule, needs attention, popular treatments). | [frontend/app/admin/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/admin/page.tsx) |
| `/admin/walk-in` | Walk-in registration & registered patient desk booking workspace. | [frontend/app/admin/walk-in/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/admin/walk-in/page.tsx) |
| `/admin/book` | Standalone desk booking page (`DeskBookingClient`). | [frontend/app/admin/book/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/admin/book/page.tsx) |
| `/admin/appointments` | Appointments list + FullCalendar schedule view, status updates, reschedule, clinical notes. | [frontend/app/admin/appointments/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/admin/appointments/page.tsx) |
| `/admin/waitlist` | Cancellation waitlist management and slot notification. | [frontend/app/admin/waitlist/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/admin/waitlist/page.tsx) |
| `/admin/lab-orders` | Dental lab order tracking (create, update status, delete). | [frontend/app/admin/lab-orders/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/admin/lab-orders/page.tsx) |
| `/admin/patients` | Searchable patients directory with registration dialog. | [frontend/app/admin/patients/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/admin/patients/page.tsx) |
| `/admin/patients/[id]` | Full patient profile: treatment plans, payments/refunds, odontogram, clinical notes, prescriptions, consents, files, before/after photos. | [frontend/app/admin/patients/[id]/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/admin/patients/[id]/page.tsx) |
| `/admin/services` | Treatments & pricing catalog manager (create, edit, archive/delete, image upload). | [frontend/app/admin/services/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/admin/services/page.tsx) |
| `/admin/revenue` | Reports & Profit: Profit Overview, Aging (receivables), Appointments, and Retention tabs + CSV export. | [frontend/app/admin/revenue/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/admin/revenue/page.tsx) |
| `/admin/expenses` | Clinic expense tracker (add, edit, soft-delete expenses by category/method). | [frontend/app/admin/expenses/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/admin/expenses/page.tsx) |
| `/admin/closing` | Daily Cash Closing: preview, approve/lock, reopen, and history/CSV export. | [frontend/app/admin/closing/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/admin/closing/page.tsx) |
| `/admin/recalls` | 6-month hygiene/checkup recall reminders (scan & send via n8n/WhatsApp). | [frontend/app/admin/recalls/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/admin/recalls/page.tsx) |
| `/admin/notifications` | Outbound notification delivery log (WhatsApp/Email) with retry button. | [frontend/app/admin/notifications/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/admin/notifications/page.tsx) |
| `/admin/feedback` | Manage patient reviews (publish/unpublish, clinic reply, send invite). | [frontend/app/admin/feedback/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/admin/feedback/page.tsx) |
| `/admin/staff` | Staff & Admin accounts management (create, toggle active, reset password). | [frontend/app/admin/staff/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/admin/staff/page.tsx) |
| `/admin/settings` | Clinic identity, doctor profile, hours, holidays, Google Calendar OAuth, doctor leave, message templates, booking rules, public content, JSON backup export. | [frontend/app/admin/settings/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/admin/settings/page.tsx) |
| `/admin/doctors` | Redirects to `/admin/settings`. | [frontend/app/admin/doctors/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/admin/doctors/page.tsx) |
| `/admin/inventory` | Redirects to `/admin` (inventory UI is disabled/redirected). | [frontend/app/admin/inventory/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/admin/inventory/page.tsx) |

#### Receptionist Pages (`/staff/*` and `/reception/*` — `STAFF` and `ADMIN` roles)

| Route | Purpose | File |
| :--- | :--- | :--- |
| `/staff` | Reception dashboard (appointment KPIs, volume trend chart, today's queue, upcoming schedule, needs attention—finance data hidden for `STAFF`). | [frontend/app/staff/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/staff/page.tsx) |
| `/staff/book` | Walk-in & registered patient booking terminal. | [frontend/app/staff/book/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/staff/book/page.tsx) |
| `/staff/appointments` | Appointments management (view, status changes, reschedule, checkout, precautions). | [frontend/app/staff/appointments/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/staff/appointments/page.tsx) |
| `/staff/waitlist` | Waitlist management (add, update status, notify). | [frontend/app/staff/waitlist/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/staff/waitlist/page.tsx) |
| `/staff/lab-orders` | View lab orders and update delivery/receipt statuses. | [frontend/app/staff/lab-orders/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/staff/lab-orders/page.tsx) |
| `/staff/patients` | Searchable patients directory and new patient registration. | [frontend/app/staff/patients/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/staff/patients/page.tsx) |
| `/staff/patients/[id]` | Patient profile (non-financial clinical summary, consent forms, prescriptions view, medical alerts—finance/files restricted). | [frontend/app/staff/patients/[id]/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/staff/patients/[id]/page.tsx) |
| `/staff/doctors` | Live "Doctor on Duty" status card and today's patient count. | [frontend/app/staff/doctors/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/staff/doctors/page.tsx) |
| `/staff/closing` | Daily Cash Closing submission (count cash, submit for Admin approval). | [frontend/app/staff/closing/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/staff/closing/page.tsx) |

### Key Components
- **`ClinicDashboard`** ([frontend/features/dashboard/ClinicDashboard.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/features/dashboard/ClinicDashboard.tsx)): Shared 20-second auto-refreshing dashboard for both Admin and Staff, adapting KPIs, charts, and queue columns based on `role`.
- **`BookingForm`** ([frontend/components/BookingForm.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/components/BookingForm.tsx)): Public online appointment booking form with live time-slot availability checking and holiday/Sunday warnings.
- **`WalkInRegistration`** ([frontend/components/admin/WalkInRegistration.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/components/admin/WalkInRegistration.tsx)): Dual-mode desk intake (`NewPatientIntake` + `RegisteredPatientWorkspace`) for MRN/phone lookup and instant booking.
- **`AppointmentsCalendar`** ([frontend/components/admin/AppointmentsCalendar.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/components/admin/AppointmentsCalendar.tsx)) & **`AppointmentsTable`** ([frontend/components/appointments/AppointmentsTable.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/components/appointments/AppointmentsTable.tsx)): Interactive calendar (FullCalendar) and filterable table with status transitions, reschedule dialog, and checkout.
- **`PatientProfileView`** ([frontend/components/admin/patients/PatientProfileView.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/components/admin/patients/PatientProfileView.tsx)) & **`PatientClinicalWorkspace`** ([frontend/features/patient-data/PatientClinicalWorkspace.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/features/patient-data/PatientClinicalWorkspace.tsx)): Patient dossier combining treatment plans, billing/refunds, 32-tooth `OdontogramChart`, prescriptions, digital signature consent forms (`SignaturePad`), private file uploads, and before/after gallery.
- **`CheckoutDialog`** ([frontend/components/shared/CheckoutDialog.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/components/shared/CheckoutDialog.tsx)): Completes an appointment, records payment method/amount/discount, and optionally schedules the next multi-session visit.

### State Management, Form Handling & Validation
- **Server-First Data Loading:** Most `/admin/*` and `/staff/*` pages are Next.js Server Components that query PostgreSQL directly via Prisma (`frontend/lib/data/*` and `frontend/lib/services/*`) and pass initial props to Client Components, refreshing via `router.refresh()`.
- **Client State & Caching:** `QueryClientProvider` from `@tanstack/react-query` is configured in [frontend/app/providers.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/providers.tsx) (1-minute `staleTime`, `refetchOnWindowFocus: false`), alongside React `useState`/`useEffect` in interactive views.
- **Forms & Validation:** `react-hook-form` + `zod` schemas in [frontend/lib/validations/](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/lib/validations/index.ts) (`billing.ts`, `clinical-records.ts`, `lab-order.ts`, `operations.ts`, `polish.ts`, `settings.ts`) and [frontend/lib/validation.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/lib/validation.ts).

### Frontend-to-Backend API Mapping

| Frontend File | Method & Endpoint | Target Server |
| :--- | :--- | :--- |
| [frontend/app/login/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/login/page.tsx) | `POST /api/auth/login` | Express Backend |
| [frontend/app/forgot-password/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/forgot-password/page.tsx) | `POST /api/auth/forgot-password` | Express Backend |
| [frontend/app/reset-password/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/reset-password/page.tsx) | `POST /api/auth/reset-password` | Express Backend |
| [frontend/app/setup-password/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/setup-password/page.tsx) | `POST /api/auth/setup-password` | Express Backend |
| [frontend/features/auth/ChangePasswordForm.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/features/auth/ChangePasswordForm.tsx) | `POST /api/auth/change-password` | Express Backend |
| [frontend/lib/logout.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/lib/logout.ts) | `POST /api/auth/logout` | Both Next.js API & Express |
| [frontend/components/admin/Header.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/components/admin/Header.tsx) | `GET /api/auth/me`, `GET /api/notifications`, `GET /api/settings/public`, `GET /api/appointments/search` | Express Backend |
| [frontend/components/BookingForm.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/components/BookingForm.tsx) | `GET /api/settings/public`, `POST /api/appointments` | Express Backend |
| [frontend/components/ui/time-slot-selector.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/components/ui/time-slot-selector.tsx) | `GET /api/appointments/availability` | Express Backend |
| [frontend/components/walk-in/NewPatientIntake.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/components/walk-in/NewPatientIntake.tsx) & `RegisteredPatientWorkspace.tsx` | `GET /api/admin/walk-in/search`, `GET /api/patients/:id/history`, `POST /api/admin/walk-in` | Express Backend |
| [frontend/components/appointments/AppointmentsTable.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/components/appointments/AppointmentsTable.tsx) & `RescheduleDialog.tsx` | `PATCH /api/appointments/:id/status`, `PATCH /api/appointments/:id/reschedule`, `GET /api/appointments/availability` | Express Backend |
| [frontend/components/admin/ClinicalNoteDialog.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/components/admin/ClinicalNoteDialog.tsx) | `POST /api/appointments/:id/notes` | Express Backend |
| [frontend/components/shared/SendPrecautionsModal.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/components/shared/SendPrecautionsModal.tsx) | `GET` & `POST /api/appointments/:id/send-precautions` | Express Backend |
| [frontend/components/admin/patients/CreateTreatmentPlan.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/components/admin/patients/CreateTreatmentPlan.tsx) & `RecordPayment.tsx` | `POST /api/patient-treatments`, `POST /api/patient-treatments/:id/payments` | Express Backend |
| [frontend/components/admin/patients/RefundDialog.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/components/admin/patients/RefundDialog.tsx) | `POST /api/refunds` | Next.js API |
| [frontend/components/admin/settings/SettingsForm.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/components/admin/settings/SettingsForm.tsx) | `PUT /api/settings`, `PATCH /api/doctors/:id`, `POST /api/upload`, `POST /api/admin/sync-calendar`, `POST/PATCH/DELETE /api/settings/holidays`, `GET /api/auth/google` | Express Backend |
| [frontend/features/services/ServicesView.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/features/services/ServicesView.tsx) & `ServiceFormDialog.tsx` | `POST /api/upload`, `POST/PUT /api/treatments/:id`, `PATCH /api/treatments/:id/archive`, `DELETE /api/treatments/:id` | Express Backend |
| [frontend/features/closing/](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/features/closing/ClosingView.tsx) | `GET/POST /api/closing/submit`, `GET/POST /api/closing`, `GET /api/closing/export` | Next.js API |
| [frontend/features/expenses/](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/features/expenses/ExpensesView.tsx) | `POST /api/expenses`, `PUT/DELETE /api/expenses/:id` | Next.js API |
| [frontend/features/reports/ReportsView.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/features/reports/ReportsView.tsx) | `GET /api/reports`, `GET /api/reports/export` | Next.js API |
| [frontend/features/patient-data/](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/features/patient-data/PatientClinicalWorkspace.tsx) | `/api/patient-files`, `/api/consents`, `/api/prescriptions`, `/api/before-after`, `/api/patient-records/:id` | Next.js API |
| [frontend/features/operations/](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/features/operations/StaffAccountsPanel.tsx) | `/api/staff-accounts`, `/api/doctor-availability`, `/api/settings/templates`, `/api/recalls`, `/api/notifications/logs` | Next.js API |
| [frontend/features/polish/](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/features/polish/WaitlistPanel.tsx) | `/api/waitlist`, `/api/lab-orders`, `/api/feedback-admin`, `/api/settings/rules`, `/api/backup/export` | Next.js API |
| [frontend/app/feedback/page.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/feedback/page.tsx) & `ReviewsSection.tsx` | `GET` & `POST /api/feedback` | Express Backend |

### UI/UX Features
- **Responsive Design:** Mobile-first Tailwind v4 layout with collapsible slide-over sidebars (`Sidebar.tsx`, `StaffSidebar.tsx`) and responsive tables/cards.
- **Data Visualization:** Recharts area/bar charts (`DashboardTrendChart.tsx`, `Charts.tsx`, `BusiestDaysCharts.tsx`, `ProfitOverviewTab.tsx`) and FullCalendar (`AppointmentsCalendar.tsx`) for Day/Week/Month appointment scheduling.
- **Notifications:** Toast feedback via `sonner` ([frontend/app/layout.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/layout.tsx)) and `react-hot-toast`, plus header live notification dropdown (`AdminNotifications.tsx`).
- **Interactive Clinical Tools:** 32-tooth interactive `OdontogramChart.tsx`, HTML5 canvas `SignaturePad.tsx` for digital patient consent, and printable receipts (`ReceiptDialog.tsx`) / prescriptions (`PrescriptionPrintDialog.tsx`).

---

## 3. Backend Report

> **In simple words:** The backend is split across two places that work together: a standalone **Express.js server** (port 4000) for authentication, appointments, WhatsApp bot webhooks, and core CRUD, plus **Next.js API Routes & Server Actions** (port 3000) for newer clinic modules like daily cash closing, expenses, reports, lab orders, waitlist, and private patient files.

### Framework and Language
- **Express `^4.21.2`** with **TypeScript** (`tsx`) in [backend/src/index.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/index.ts).
- **Next.js App Router Route Handlers** (`frontend/app/api/**/route.ts`) and **Server Actions** (`frontend/app/actions/*.ts`) sharing the same PostgreSQL database via Prisma.

### Complete List of API Endpoints

#### A. Express Backend Endpoints (`backend/src/routes/*.ts`)

| Method | URL | Purpose | Auth Required | Allowed Roles | Source |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/health` | Health check | No | Public | [index.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/index.ts) |
| `POST` | `/api/auth/login` | Email/password login, sets `session` + `refreshToken` cookies | No | `ADMIN`, `STAFF` (`PATIENT` blocked) | [auth.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/auth.routes.ts) |
| `GET/POST` | `/api/auth/logout` | Clears auth cookies | No | Public | [auth.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/auth.routes.ts) |
| `GET` | `/api/auth/me` | Returns current authenticated user | Yes | `ADMIN`, `STAFF` | [auth.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/auth.routes.ts) |
| `POST` | `/api/auth/change-password` | Change own password & bump `tokenVersion` | Yes | `ADMIN`, `STAFF` | [auth.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/auth.routes.ts) |
| `POST` | `/api/auth/forgot-password` | Generate reset token & send reset email | No | Public | [auth.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/auth.routes.ts) |
| `POST` | `/api/auth/reset-password` | Verify reset token & update password | No | Public | [auth.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/auth.routes.ts) |
| `POST` | `/api/auth/register-request` | Request account setup email | No | Public | [auth.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/auth.routes.ts) |
| `POST` | `/api/auth/setup-password` | Complete account setup via token | No | Public | [auth.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/auth.routes.ts) |
| `GET` | `/api/auth/google` | Redirect to Google Calendar OAuth consent | No | Admin setup flow | [auth.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/auth.routes.ts) |
| `GET` | `/api/auth/google/callback` | Store Google OAuth tokens on Admin user | No (OAuth callback) | Admin | [auth.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/auth.routes.ts) |
| `GET` | `/api/appointments/availability` | Get available time slots for a date/treatment | Optional | Public | [appointments.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/appointments.routes.ts) |
| `GET` | `/api/appointments/today` | List today's appointments | Yes | `ADMIN`, `STAFF` | [appointments.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/appointments.routes.ts) |
| `GET` | `/api/appointments/search` | Search appointments by query | Yes | `ADMIN`, `STAFF` | [appointments.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/appointments.routes.ts) |
| `GET` | `/api/appointments` | List appointments with filters | Yes | `ADMIN`, `STAFF` | [appointments.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/appointments.routes.ts) |
| `POST` | `/api/appointments` | Book an appointment (public or desk) | Optional | Public / Authenticated | [appointments.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/appointments.routes.ts) |
| `GET` | `/api/appointments/:id` | Get single appointment details | Yes | `ADMIN`, `STAFF` | [appointments.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/appointments.routes.ts) |
| `PATCH` | `/api/appointments/:id/status` | Update appointment status (arrived, completed, cancelled, etc.) | Yes | `ADMIN`, `STAFF` | [appointments.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/appointments.routes.ts) |
| `PATCH` | `/api/appointments/:id/reschedule` | Reschedule appointment date/time | Yes | `ADMIN`, `STAFF` | [appointments.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/appointments.routes.ts) |
| `GET` | `/api/appointments/:id/notes` | Get clinical notes for an appointment | Yes | `ADMIN`, `STAFF` | [appointments.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/appointments.routes.ts) |
| `POST` | `/api/appointments/:id/notes` | Add clinical note & odontogram data | Yes | `ADMIN` | [appointments.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/appointments.routes.ts) |
| `GET/POST` | `/api/appointments/:id/send-precautions` | Preview or send post-treatment precautions via n8n | Yes | `ADMIN`, `STAFF` | [appointments.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/appointments.routes.ts) |
| `PATCH` | `/api/appointments/:id/payment` | **Deprecated stub (returns HTTP 410)** | No | Deprecated | [appointments.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/appointments.routes.ts) |
| `GET` | `/api/admin/dashboard` | Admin dashboard stats | Yes | `ADMIN` | [admin.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/admin.routes.ts) |
| `GET` | `/api/admin/search` | Global admin search (patients/appointments) | Yes | `ADMIN` | [admin.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/admin.routes.ts) |
| `GET` | `/api/admin/walk-in/search` | Search patients for walk-in desk | Yes | `ADMIN`, `STAFF` | [admin.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/admin.routes.ts) |
| `POST` | `/api/admin/walk-in` | Create walk-in patient & book appointment | Yes | `ADMIN`, `STAFF` | [admin.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/admin.routes.ts) |
| `POST` | `/api/admin/sync-calendar` | Sync upcoming appointments to Google Calendar | Yes | `ADMIN`, `STAFF` | [admin.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/admin.routes.ts) |
| `GET` | `/api/staff/dashboard` | Staff dashboard summary | Yes | `ADMIN`, `STAFF` | [staff.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/staff.routes.ts) |
| `GET/POST/PUT/DELETE` | `/api/staff`, `/api/staff/:id` | Legacy staff CRUD | Yes | `ADMIN` | [staff.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/staff.routes.ts) |
| `GET` | `/api/patients/:id` | Get patient details | Yes | `ADMIN`, `STAFF` | [patients.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/patients.routes.ts) |
| `PATCH` | `/api/patients/:id` | Update patient medical alerts/details | Yes | `ADMIN` | [patients.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/patients.routes.ts) |
| `GET` | `/api/patients/:id/history` | Get patient appointment & treatment history | Yes | `ADMIN`, `STAFF` | [patients.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/patients.routes.ts) |
| `POST` | `/api/patient-treatments` | Create multi-session treatment plan | Yes | `ADMIN`, `STAFF` | [patient-treatments.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/patient-treatments.routes.ts) |
| `GET` | `/api/patient-treatments/:id` | Get treatment plan details | Yes | `ADMIN`, `STAFF` | [patient-treatments.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/patient-treatments.routes.ts) |
| `POST` | `/api/patient-treatments/:id/payments` | Record installment payment on a treatment plan | Yes | `ADMIN`, `STAFF` | [patient-treatments.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/patient-treatments.routes.ts) |
| `GET` | `/api/treatments`, `/:id` | List or get treatments | Optional | Public | [treatments.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/treatments.routes.ts) |
| `POST/PUT/PATCH/DELETE` | `/api/treatments`, `/:id`, `/:id/archive` | Manage treatment catalog | Yes | `ADMIN` | [treatments.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/treatments.routes.ts) |
| `GET` | `/api/doctors` | Public active doctors list | No | Public | [doctors.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/doctors.routes.ts) |
| `GET` | `/api/doctors/admin/all` | All doctors for admin/staff | Yes | `ADMIN`, `STAFF` | [doctors.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/doctors.routes.ts) |
| `POST/PATCH/DELETE` | `/api/doctors`, `/:id` | Create/update/delete doctor profile | Yes | `ADMIN` | [doctors.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/doctors.routes.ts) |
| `GET` | `/api/settings/public` | Public clinic info, hours, holidays | No | Public | [settings.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/settings.routes.ts) |
| `GET` | `/api/settings` | Full settings | Optional | Public/Auth | [settings.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/settings.routes.ts) |
| `PUT` | `/api/settings` | Update clinic settings | Yes | `ADMIN` | [settings.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/settings.routes.ts) |
| `POST/PATCH/DELETE` | `/api/settings/holidays`, `/:id` | Manage clinic holidays | Yes | `ADMIN` | [settings.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/settings.routes.ts) |
| `GET/PATCH` | `/api/notifications`, `/:id` | Live clinic activity notifications | Yes | `ADMIN`, `STAFF` | [notifications.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/notifications.routes.ts) |
| `GET/POST` | `/api/feedback` | Public reviews list & feedback submission (rate-limited) | No | Public | [feedback.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/feedback.routes.ts) |
| `POST` | `/api/upload` | Upload treatment/doctor image (max 5MB JPG/PNG/WEBP) | Yes | `ADMIN` | [upload.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/upload.routes.ts) |
| `GET` | `/api/inventory` | List inventory items | Yes | `ADMIN`, `STAFF` | [inventory.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/inventory.routes.ts) |
| `POST/PATCH/DELETE` | `/api/inventory`, `/:id` | Manage inventory items | Yes | `ADMIN` | [inventory.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/inventory.routes.ts) |
| `POST` | `/api/medical-records` | **Deprecated stub (returns HTTP 410)** | No | Deprecated | [medical-records.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/medical-records.routes.ts) |
| `POST/PATCH/GET` | `/api/bot/*` (`check-availability`, `book-appointment`, `cancel`, `reschedule`, `daily-reminders`, `reminders`) | WhatsApp n8n bot integration | Bearer `N8N_SECRET_KEY` | Bot (`n8n`) | [bot.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/bot.routes.ts) |
| `GET/POST` | `/api/cron/mark-missed`, `/api/cron/mark-Not Visited` | Auto-mark expired scheduled appointments as `Not_Visited` | Bearer/Query secret or Session | Cron / `ADMIN`, `STAFF` | [cron.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/cron.routes.ts) |

#### B. Next.js API Routes (`frontend/app/api/**/route.ts`) & Server Actions (`frontend/app/actions/*.ts`)

| Method | URL / Action | Purpose | Auth Required | Allowed Roles | Source |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET/POST` | `/api/auth/logout` | Clears session cookies on Next.js origin | No | Public | [logout/route.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/api/auth/logout/route.ts) |
| `GET/POST` | `/api/closing/submit` | Preview or submit daily cash closing | Yes | `ADMIN`, `STAFF` | [closing/submit/route.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/api/closing/submit/route.ts) |
| `GET/POST` | `/api/closing`, `GET /api/closing/export` | Approve/reopen closing, history & CSV export | Yes | `ADMIN` | [closing/route.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/api/closing/route.ts), [closing/export/route.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/api/closing/export/route.ts) |
| `GET/POST/PUT/DELETE` | `/api/expenses`, `/api/expenses/:id` | Clinic expenses CRUD | Yes | `ADMIN` | [expenses/route.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/api/expenses/route.ts) |
| `GET/POST` | `/api/refunds` | List and issue payment refunds | Yes | `ADMIN` | [refunds/route.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/api/refunds/route.ts) |
| `GET` | `/api/reports`, `/api/reports/export` | Profit, aging, clinical reports & CSV export | Yes | `ADMIN` | [reports/route.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/api/reports/route.ts) |
| `GET/POST` | `/api/waitlist`, `PATCH/POST /api/waitlist/:id` | Waitlist CRUD & slot notification | Yes | `ADMIN`, `STAFF` | [waitlist/route.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/api/waitlist/route.ts) |
| `GET` | `/api/lab-orders`, `PATCH /api/lab-orders/:id` | View & update lab order statuses | Yes | `ADMIN`, `STAFF` | [lab-orders/route.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/api/lab-orders/route.ts) |
| `POST/DELETE` | `/api/lab-orders`, `/api/lab-orders/:id` | Create or delete lab orders | Yes | `ADMIN` | [lab-orders/route.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/api/lab-orders/route.ts) |
| `PATCH/POST` | `/api/patient-records/:id` | Update patient safety/profile or restore archived patient | Yes | `ADMIN`, `STAFF` | [patient-records/[id]/route.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/api/patient-records/[id]/route.ts) |
| `DELETE` | `/api/patient-records/:id` | Soft-archive patient (blocked if unpaid/upcoming) | Yes | `ADMIN` | [patient-records/[id]/route.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/api/patient-records/[id]/route.ts) |
| `GET/POST` | `/api/consents` | List or sign digital consent forms | Yes | `ADMIN`, `STAFF` | [consents/route.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/api/consents/route.ts) |
| `GET` | `/api/prescriptions` | List patient prescriptions | Yes | `ADMIN`, `STAFF` | [prescriptions/route.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/api/prescriptions/route.ts) |
| `POST` | `/api/prescriptions` | Issue new prescription (with allergy check) | Yes | `ADMIN` | [prescriptions/route.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/api/prescriptions/route.ts) |
| `GET/POST/DELETE` | `/api/patient-files`, `/:id`, `/:id/download` | Private patient X-rays/docs upload & download | Yes | `ADMIN` | [patient-files/route.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/api/patient-files/route.ts) |
| `GET/POST/PATCH` | `/api/before-after` | Manage before/after clinical photos | Yes | `ADMIN` | [before-after/route.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/api/before-after/route.ts) |
| `GET` | `/api/before-after/:id/image` | Serve photo (public only if `hasConsent && showOnWeb`) | Conditional | Public or `ADMIN` | [before-after/[id]/image/route.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/api/before-after/[id]/image/route.ts) |
| `GET/POST/PATCH` | `/api/staff-accounts`, `/:id`, `/:id/reset-password` | Manage staff accounts & temp passwords | Yes | `ADMIN` | [staff-accounts/route.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/api/staff-accounts/route.ts) |
| `GET/PATCH/POST` | `/api/doctor-availability` | Toggle doctor leave & notify affected patients | Yes | `ADMIN` | [doctor-availability/route.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/api/doctor-availability/route.ts) |
| `GET/POST/PATCH` | `/api/recalls` | 6-month recall queue & batch WhatsApp send | Yes | `ADMIN` | [recalls/route.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/api/recalls/route.ts) |
| `GET/POST` | `/api/notifications/logs`, `/:id/retry` | View outbound notification logs & retry failed | Yes | `ADMIN` | [notifications/logs/route.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/api/notifications/logs/route.ts) |
| `GET` | `/api/settings/rules`, `/api/settings/templates` | Read booking rules & message templates | Yes | `ADMIN`, `STAFF` | [settings/rules/route.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/api/settings/rules/route.ts) |
| `PUT` | `/api/settings/rules`, `/api/settings/templates` | Update booking rules, public content & templates | Yes | `ADMIN` | [settings/rules/route.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/api/settings/rules/route.ts) |
| `GET/POST` | `/api/feedback-admin` | View feedback & send post-visit invites | Yes | `ADMIN`, `STAFF` | [feedback-admin/route.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/api/feedback-admin/route.ts) |
| `PATCH` | `/api/feedback-admin/:id` | Publish/unpublish review or add clinic response | Yes | `ADMIN` | [feedback-admin/[id]/route.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/api/feedback-admin/[id]/route.ts) |
| `GET` | `/api/backup/export` | Export full clinic JSON backup | Yes | `ADMIN` | [backup/export/route.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/api/backup/export/route.ts) |
| Server Action | `changeAppointmentStatusAction` | Update appointment status | Yes | `ADMIN`, `STAFF` | [actions/appointments.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/actions/appointments.ts) |
| Server Action | `registerNewPatient` | Register a new patient | Yes | `ADMIN`, `STAFF` | [actions/patients.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/actions/patients.ts) |
| Server Action | `checkoutAppointment` | Checkout appointment & record payment | Yes | `ADMIN`, `STAFF` | [actions/billing.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/actions/billing.ts) |
| Server Action | `getRevenueData` | Fetch revenue report data | Yes | `ADMIN` | [actions/revenue.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/actions/revenue.ts) |

### Authentication, Authorization & Middleware
- **JWT Cookie Sessions:** Login (`POST /api/auth/login` in [backend/src/routes/auth.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/auth.routes.ts)) verifies passwords with `bcryptjs`, signs HS256 JWTs via `jose` (`accessToken` 1h in `session` cookie, `refreshToken` 1d in `refreshToken` cookie; `httpOnly: true`), and validates `isActive`, `deletedAt`, and `tokenVersion` on every authenticated request ([backend/src/lib/auth.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/lib/auth.ts)).
- **RBAC:** Enforced via `requireAuth` + `requireRole(...)` on Express routes ([backend/src/middleware/auth.middleware.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/middleware/auth.middleware.ts)), `requireActionRole(...)` on Next.js API routes/Server Actions, and `requireRole(...)` in Server Components ([frontend/lib/auth/permissions.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/lib/auth/permissions.ts)).
- **Error Handling & Validation:** Centralized Express `errorHandler` ([backend/src/middleware/error.middleware.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/middleware/error.middleware.ts)) formats `ZodError` as `400` and logs errors via `pino` (`logger.ts`).

### Third-Party Integrations
- **n8n / WhatsApp Cloud API** ([backend/src/lib/n8n.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/lib/n8n.ts), [backend/src/routes/bot.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/bot.routes.ts), `n8n-workflow-*.json`): Sends booking confirmations, precautions, waitlist notifications, 6-month recalls, and feedback invites; receives inbound WhatsApp bot actions.
- **SMTP Email (`nodemailer`)** ([backend/src/lib/email.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/lib/email.ts)): Password reset, account setup, appointment confirmation, and reschedule emails (gracefully skipped if `SMTP_USER`/`SMTP_PASS` are absent).
- **Google Calendar (`googleapis`)** ([backend/src/lib/googleCalendar.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/lib/googleCalendar.ts)): OAuth2 connection for the `ADMIN` user to sync appointments to the clinic's primary Google Calendar.
- **Online Payment Gateways:** **Not implemented** (payment methods like `CARD`, `ONLINE`, `BANK_TRANSFER`, `JAZZCASH`, `EASYPAISA` are recorded manually at checkout, with no Stripe/PayFast/JazzCash API integration).

---

## 4. Database Report

> **In simple words:** The project uses a PostgreSQL database managed by Prisma ORM. It stores everything in 19 tables—covering users (patients, staff, admins), doctors, treatments, appointments, clinical notes, multi-session treatment plans, payments/refunds, daily cash closings, expenses, lab orders, consent forms, private files, prescriptions, waitlist, recalls, notification logs, feedback, and security audit logs.

### Database Type & Connection
- **Database:** PostgreSQL (`provider = "postgresql"`).
- **Connection:** Configured via `DATABASE_URL` environment variable in [backend/prisma/schema.prisma](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/prisma/schema.prisma) and [frontend/prisma/schema.prisma](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/prisma/schema.prisma) (both schemas are identical).

### Tables / Models Summary

| Table (Model) | Key Fields & Data Types | Constraints & Relationships |
| :--- | :--- | :--- |
| `User` | `id` (UUID PK), `email` (unique), `phone` (unique), `password`, `name`, `role` (`ADMIN`/`STAFF`/`PATIENT`), `patientCode` (Int, unique), `noShowCount`, `isActive`, `deletedAt`, `tokenVersion`, `mustChangePassword`, `recallOptOut`, `dateOfBirth`, `gender`, `address`, `medicalAlerts`, `allergies` (Json), `medications` (Json), Google Calendar & reset token fields | Central identity table; relates to `Appointment`, `PatientTreatment`, `Payment`, `LabOrder`, `ConsentForm`, `PatientFile`, `BeforeAfterPhoto`, `Prescription`, `WaitlistEntry`, `RecallReminder`, `NotificationLog`, `Feedback`, `AuditLog`, `DailyClosing`, `Expense`. |
| `Doctor` | `id` (UUID PK), `name`, `role`, `pmdcReg`, `qualifications`, `experience`, `specialty`, `operatory`, `schedule`, `consultationFee`, `patientsThisMonth`, `image`, `isLead`, `isActive`, `unavailableFrom`, `unavailableTo`, `unavailableReason` | `1:N` with `Appointment`. |
| `Treatment` | `id` (UUID PK), `name`, `durationMin`, `price`, `discountedPrice`, `description`, `instructions`, `isActive`, `showOnWeb`, `deletedAt`, `imageUrl`, `category`, `isMultiSession`, `defaultSessions` | `1:N` with `Appointment`, `PatientTreatment`, `BeforeAfterPhoto`, `WaitlistEntry`, `RecallReminder`. |
| `Appointment` | `id` (UUID PK), `startTime`, `endTime`, `status` (`ApptStatus`), `notes`, `patientId`, `treatmentId`, `doctorId`, `googleEventId` (unique), `bookedBy` (`BookingSource`), `amountPaid`, `price`, `discount`, `isEmergency`, `checkoutTime`, guest fields, `patientTreatmentId`, `sessionNumber`, `sessionLabel`, `plannedFee` | Links `User` (`patient`), `Treatment`, `Doctor?`, `PatientTreatment?`; `1:N` with `ClinicalNote`, `Payment`, `LabOrder`, `ConsentForm`, `PatientFile`, `Prescription`, `NotificationLog`, `Feedback`. |
| `ClinicalNote` | `id` (UUID PK), `appointmentId` (FK), `diagnosis`, `treatmentDone`, `prescription`, `remarks`, `odontogramData` (Json) | Belongs to `Appointment`. |
| `PatientTreatment` | `id` (UUID PK), `patientId`, `treatmentId`, `totalCost`, `totalSessions`, `clinicalStatus`, `financialStatus`, `status`, `startDate` | Multi-session treatment plan; `1:N` with `Appointment`, `Payment`, `PlanChangeLog`. |
| `PlanChangeLog` | `id` (UUID PK), `patientTreatmentId`, `changedByUserId`, `field`, `oldValue`, `newValue`, `createdAt` | Audit trail for plan cost/session/status edits. |
| `Payment` | `id` (UUID PK), `amount`, `type` (`PAYMENT`/`REFUND`), `method` (`CASH`/`CARD`/`ONLINE`/`BANK_TRANSFER`/`JAZZCASH`/`EASYPAISA`), `date`, `notes`, `refundedPaymentId` (self-FK), `recordedById`, `patientTreatmentId`, `appointmentId` | Tracks payments and self-referencing refunds. |
| `Expense` | `id` (UUID PK), `title`, `category` (`ExpenseCategory`), `amount`, `method`, `expenseDate`, `vendor`, `notes`, `receiptFileId`, `deletedAt`, `recordedById` | Clinic operating expenses. |
| `DailyClosing` | `id` (UUID PK), `closingDate` (unique), `openingCash`, method totals, `refundsTotal`, `expensesTotal`, `expectedCash`, `actualCash`, `variance`, `status` (`SUBMITTED`/`APPROVED`/`REOPENED`), `submittedById`, `approvedById`, `reopenedById`, `closedById` | End-of-day cash reconciliation & locking. |
| `LabOrder` | `id` (UUID PK), `patientId`, `appointmentId`, `labName`, `workType`, `toothNumbers`, `shade`, `cost`, `status` (`LabOrderStatus`), `sentDate`, `expectedDate`, `receivedDate`, `deliveredDate`, `notes` | External dental lab work tracking. |
| `ConsentForm` | `id` (UUID PK), `patientId`, `appointmentId`, `title`, `procedureName`, `content`, `version`, `supersededById` (self-FK), `signatureData`, `signedByName`, `signedAt`, `witnessName`, `createdById` | Versioned signed patient consents. |
| `PatientFile` | `id` (UUID PK), `patientId`, `appointmentId`, `fileType` (`XRAY`/`PHOTO`/`REPORT`/`DOCUMENT`), `title`, `storagePath`, `mimeType`, `sizeBytes`, `hasConsent`, `visibleToPatient`, `uploadedById`, `deletedAt` | Private clinical files metadata. |
| `BeforeAfterPhoto` | `id` (UUID PK), `patientId`, `treatmentId`, `title`, `beforeImagePath`, `afterImagePath`, `hasConsent`, `showOnWeb`, `takenAt`, `createdById` | Clinical gallery photos. |
| `Prescription` | `id` (UUID PK), `patientId`, `appointmentId`, `prescribedById`, `doctorName`, `doctorPmdc`, `entries` (Json), `allergyWarnings` (Json), `notes` | Structured digital prescriptions. |
| `WaitlistEntry` | `id` (UUID PK), `patientId`, `patientName`, `patientPhone`, `treatmentId`, `preferredDate`, `preferredTimeSlot`, `status` (`WaitlistStatus`), `notifiedAt` | Cancellation waitlist queue. |
| `RecallReminder` | `id` (UUID PK), `patientId`, `treatmentId`, `dueDate`, `intervalMonths`, `status` (`RecallStatus`), `sentAt`, `notes` | 6-month recall reminders. |
| `NotificationLog` | `id` (UUID PK), `patientId`, `appointmentId`, `channel` (`WHATSAPP`/`EMAIL`/`SMS`), `recipient`, `templateKey`, `messagePreview`, `status`, `providerResponse`, `errorMessage`, `sentAt` | Outbound notification delivery log. |
| `Feedback` | `id` (UUID PK), `appointmentId`, `patientId`, `patientName`, `patientEmail`, `treatmentName`, `rating`, `comment`, `source`, `isPublished`, `clinicResponse`, `respondedAt` | Patient reviews & clinic replies. |
| `SystemSettings` | `id` (`"settings"`), clinic info, `workDayStart/End`, `breakStart/End`, `slotDurationMin`, `bufferMin`, `advanceNoticeMin`, `maxBookingDaysAhead`, `cancellationCutoffHours`, `weeklyWorkingDays`, `messageTemplates` (Json), `publicContent` (Json) | Singleton clinic configuration. |
| `ClinicHoliday` | `id` (UUID PK), `title`, `startDate`, `endDate`, `reason`, `showOnWeb`, `isActive` | Clinic closure dates. |
| `Inventory` | `id` (UUID PK), `itemName`, `quantity`, `minThreshold` | Defined in schema & backend API; UI redirected. |
| `AuditLog` | `id` (UUID PK), `userId`, `action`, `entity`, `entityId`, `details` (Json), `ipAddress`, `createdAt` | Security & operational audit trail. |
| `LoginAttempt` | `id` (UUID PK), `identifier` (unique), `failedCount`, `lastFailedAt`, `lockedUntil` | Brute-force login lockout tracking. |

### Entity-Relationship Diagram (Mermaid)

```mermaid
erDiagram
    User ||--o{ Appointment : "books / attends"
    Doctor ||--o{ Appointment : "assigned to"
    Treatment ||--o{ Appointment : "for treatment"
    Treatment ||--o{ PatientTreatment : "template for"
    User ||--o{ PatientTreatment : "enrolled in"
    PatientTreatment ||--o{ Appointment : "schedules sessions"
    PatientTreatment ||--o{ Payment : "receives"
    Appointment ||--o{ Payment : "settled at"
    Appointment ||--o{ ClinicalNote : "has"
    Appointment ||--o{ LabOrder : "triggers"
    User ||--o{ LabOrder : "for patient"
    User ||--o{ ConsentForm : "signs"
    User ||--o{ PatientFile : "owns"
    User ||--o{ Prescription : "prescribed"
    User ||--o{ BeforeAfterPhoto : "featured in"
    User ||--o{ WaitlistEntry : "joins"
    User ||--o{ RecallReminder : "due for"
    User ||--o{ NotificationLog : "receives"
    User ||--o{ Feedback : "submits"
    User ||--o{ DailyClosing : "submits / approves"
    User ||--o{ Expense : "records"
    User ||--o{ AuditLog : "performs"
```

### Seed Data
- **File:** [backend/prisma/seed.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/prisma/seed.ts) (and identical [frontend/prisma/seed.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/prisma/seed.ts)).
- Creates **2 default users** (`admin@elitedental.com` / `admin123` as `ADMIN`, `staff1@elitedental.com` / `staff123` as `STAFF`), **20 dental treatments**, and default **`SystemSettings`** (`Elite Dental Centre`, `12:00`–`20:00`, 30-min slots). Zero mock patients or appointments are seeded.

---

## 5. Features Implemented

> **In simple words:** Most core clinic operations—online & walk-in booking, WhatsApp bot integration, treatment plans, checkout billing, daily cash closing, expenses, lab orders, waitlist, consents, prescriptions, and reports—are fully built. A few legacy or secondary features (like inventory UI, standalone medical records dialog, and online payment gateway) are either deprecated, disabled, or not implemented.

| Module | Feature | Status | Implementing Files |
| :--- | :--- | :--- | :--- |
| **Appointment Booking** | Public online booking with live slot availability & holiday check | Complete | [BookingForm.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/components/BookingForm.tsx), [appointments.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/appointments.routes.ts) |
| **Appointment Booking** | Walk-in & registered patient desk booking | Complete | [WalkInRegistration.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/components/admin/WalkInRegistration.tsx), [admin.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/admin.routes.ts) |
| **Appointment Booking** | Calendar view, status transitions, rescheduling, precautions | Complete | [AppointmentsCalendar.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/components/admin/AppointmentsCalendar.tsx), [AppointmentsTable.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/components/appointments/AppointmentsTable.tsx) |
| **Appointment Booking** | WhatsApp bot booking/cancel/reschedule/reminders (n8n) | Complete | [bot.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/bot.routes.ts), [n8n.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/lib/n8n.ts) |
| **Appointment Booking** | Waitlist queue & cancellation slot notification | Complete | [WaitlistPanel.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/features/polish/WaitlistPanel.tsx), [waitlist/route.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/api/waitlist/route.ts) |
| **Patient Records** | Patient directory, MRN (`patientCode`), safety alerts, archive/restore | Complete | [PatientsTable.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/components/patients/PatientsTable.tsx), [patient-records/[id]/route.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/api/patient-records/[id]/route.ts) |
| **Patient Records** | Clinical notes & 32-tooth Odontogram chart | Complete | [ClinicalNoteDialog.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/components/admin/ClinicalNoteDialog.tsx), [OdontogramChart.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/components/admin/OdontogramChart.tsx) |
| **Patient Records** | Prescriptions with allergy conflict warnings & print view | Complete | [PrescriptionsSection.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/features/patient-data/PrescriptionsSection.tsx), [prescriptions/route.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/api/prescriptions/route.ts) |
| **Patient Records** | Digital consent forms with signature pad & versioning | Complete | [ConsentFormsSection.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/features/patient-data/ConsentFormsSection.tsx), [SignaturePad.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/features/patient-data/SignaturePad.tsx) |
| **Patient Records** | Private patient files (X-rays/docs) & before/after gallery | Complete | [PatientFilesSection.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/features/patient-data/PatientFilesSection.tsx), [BeforeAfterSection.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/features/patient-data/BeforeAfterSection.tsx) |
| **Patient Records** | Legacy `AddRecordDialog` (`POST /api/medical-records`) | Partial / Deprecated | [AddRecordDialog.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/components/admin/patients/AddRecordDialog.tsx), [medical-records.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/medical-records.routes.ts) (returns 410) |
| **Treatments** | Treatment catalog CRUD, pricing, categories, archiving | Complete | [ServicesView.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/features/services/ServicesView.tsx), [treatments.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/treatments.routes.ts) |
| **Treatments** | Multi-session treatment plans & installment tracking | Complete | [CreateTreatmentPlan.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/components/admin/patients/CreateTreatmentPlan.tsx), [patient-treatments.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/patient-treatments.routes.ts) |
| **Billing & Finance** | Checkout billing, receipts, refunds, expenses, daily closing | Complete | [CheckoutDialog.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/components/shared/CheckoutDialog.tsx), [RefundDialog.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/components/admin/patients/RefundDialog.tsx), [ClosingView.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/features/closing/ClosingView.tsx), [ExpensesView.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/features/expenses/ExpensesView.tsx) |
| **Billing & Finance** | Legacy `PaymentStatusToggle` (`PATCH /api/appointments/:id/payment`) | Partial / Deprecated | [PaymentStatusToggle.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/components/admin/patients/PaymentStatusToggle.tsx), [appointments.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/appointments.routes.ts) (returns 410) |
| **Billing & Finance** | Online payment gateway (Stripe / JazzCash / EasyPaisa API) | Not implemented | Manual method recording only |
| **Lab Orders** | Dental lab order tracking & status workflow | Complete | [LabOrdersPanel.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/features/polish/LabOrdersPanel.tsx), [lab-orders/route.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/api/lab-orders/route.ts) |
| **Inventory** | Dental supplies inventory | Partial | Schema + [inventory.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/inventory.routes.ts) + [InventoryManager.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/components/admin/InventoryManager.tsx) exist, but `/admin/inventory` redirects to `/admin` |
| **Reports** | Profit, Aging receivables, Appointments, Retention + CSV export | Complete | [ReportsView.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/features/reports/ReportsView.tsx), [reports/route.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/api/reports/route.ts) |
| **Governance & Comms** | 6-month recalls, notification logs, feedback moderation, staff accounts, backup export, Google Calendar sync | Complete | `frontend/features/operations/*`, `frontend/features/polish/*`, [SettingsForm.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/components/admin/settings/SettingsForm.tsx) |
| **Patient Portal** | Patient web login & self-service portal | Not implemented (Deprecated) | Blocked in [auth.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/auth.routes.ts) (moved to WhatsApp) |

---

## 6. Admin Dashboard Details

> **In simple words:** The Admin Dashboard (`/admin`) is the clinic owner/doctor's command center. It shows live revenue, unpaid balances, daily patient queues, charts, and gives full control over clinical records, finances, staff, and clinic settings.

| Section / Page | Information, Charts & Tables Shown | Actions Admin Can Perform | Data Sources (DB Tables & APIs) |
| :--- | :--- | :--- | :--- |
| **Overview** ([/admin](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/admin/page.tsx)) | 4 KPI cards (Monthly Revenue, Today's Appointments, Total Patients, Outstanding Balance); Revenue & Volume trend chart (`DashboardTrendChart`); Today's Queue table; Upcoming Schedule; Needs Attention alerts; Status Breakdown; Top 5 Popular Treatments. | Check in, start visit, checkout & collect payment, reschedule, cancel, book walk-in/new appointment. | Prisma via `getDashboardData("ADMIN")` (`Appointment`, `Payment`, `PatientTreatment`, `User`, `Treatment`, `SystemSettings`, `Doctor`); actions call `/api/appointments/*`, `/api/admin/walk-in`, `checkoutAppointment`. |
| **Walk-In Booking** ([/admin/walk-in](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/admin/walk-in/page.tsx)) | Patient search by MRN/phone/name, active plan banner, patient history timeline. | Register new walk-in patient, book single or multi-session appointment. | `User`, `Treatment`, `Appointment`, `PatientTreatment`; `/api/admin/walk-in/search`, `/api/admin/walk-in`, `/api/patients/:id/history`. |
| **Appointments** ([/admin/appointments](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/admin/appointments/page.tsx)) | Filterable appointments table + FullCalendar Day/Week/Month view. | Update status, reschedule, checkout, add clinical note + odontogram, send precautions. | `Appointment`, `ClinicalNote`, `User`, `Treatment`; `/api/appointments/*`. |
| **Waitlist & Lab Orders** (`/admin/waitlist`, `/admin/lab-orders`) | Waitlist entries table; Lab orders table with status badges & costs. | Add/notify/update waitlist; Create, update status, and delete lab orders. | `WaitlistEntry`, `LabOrder`; `/api/waitlist/*`, `/api/lab-orders/*`. |
| **Patients & Dossier** (`/admin/patients`, `/admin/patients/[id]`) | Searchable patient directory; Dossier with treatment plans, payments/refunds, odontogram, prescriptions, consents, private files, before/after photos. | Register/edit/archive/restore patient; create treatment plans; record payments & issue refunds; issue prescriptions; sign consents; upload/download/delete files & photos. | `User`, `PatientTreatment`, `Payment`, `ClinicalNote`, `Prescription`, `ConsentForm`, `PatientFile`, `BeforeAfterPhoto`; `/api/patient-records/*`, `/api/patient-treatments/*`, `/api/refunds`, `/api/prescriptions`, `/api/consents`, `/api/patient-files/*`, `/api/before-after/*`. |
| **Services & Pricing** ([/admin/services](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/admin/services/page.tsx)) | Grid/table of treatments, categories, durations, prices, discounted prices. | Create, edit, upload image, toggle active/web visibility, archive or delete treatments. | `Treatment`; `/api/treatments/*`, `/api/upload`. |
| **Reports & Profit** ([/admin/revenue](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/admin/revenue/page.tsx)) | 4 tabs: Profit Overview (revenue vs expenses chart), Aging Report (unpaid receivables), Clinical Appointments report, Retention report. | Filter date ranges, export CSV reports. | `Payment`, `Expense`, `PatientTreatment`, `Appointment`, `User`; `/api/reports`, `/api/reports/export`. |
| **Expenses & Daily Closing** (`/admin/expenses`, `/admin/closing`) | Expenses table by category/method; Daily cash closing breakdown (expected vs actual cash, variance, days not closed). | Add/edit/delete expenses; submit, approve/lock, or reopen daily closings; export closing CSV. | `Expense`, `DailyClosing`, `Payment`; `/api/expenses/*`, `/api/closing/*`. |
| **Governance** (`/admin/recalls`, `/admin/notifications`, `/admin/feedback`, `/admin/staff`, `/admin/settings`) | Recall queue; notification delivery logs; patient reviews; staff accounts list; clinic/doctor/holiday/template/booking-rule settings. | Send 6-month recalls; retry failed notifications; publish/reply to feedback; create/deactivate/reset-password for staff; configure clinic hours, holidays, doctor leave, Google Calendar sync, and export JSON backup. | `RecallReminder`, `NotificationLog`, `Feedback`, `User`, `SystemSettings`, `ClinicHoliday`, `Doctor`; `/api/recalls`, `/api/notifications/logs/*`, `/api/feedback-admin/*`, `/api/staff-accounts/*`, `/api/settings/*`, `/api/doctor-availability`, `/api/backup/export`. |

---

## 7. Receptionist Dashboard Details

> **In simple words:** The Receptionist Dashboard (`/staff` or `/reception`) is designed for front-desk operations. Receptionists can manage today's patient queue, register walk-ins, schedule appointments, collect payments at checkout, handle waitlist and lab deliveries, and submit the end-of-day cash count—while sensitive financial reports, expenses, clinic settings, and private files remain hidden.

| Section / Page | Information Shown | Actions Receptionist Can Perform | Data Sources (DB Tables & APIs) |
| :--- | :--- | :--- | :--- |
| **Overview** ([/staff](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/staff/page.tsx)) | Appointment volume chart, Today's Queue, Upcoming Schedule, Needs Attention (unconfirmed tomorrow & recent no-shows). Revenue KPIs and unpaid balance totals are masked (`null` / hidden). | Check in (`ARRIVED`), start visit (`IN_PROGRESS`), checkout & record payment (`COMPLETED`), reschedule, cancel, book walk-in/new appointment. | Prisma via `getDashboardData("STAFF")`; `/api/appointments/*`, `/api/admin/walk-in`, `checkoutAppointment`. |
| **Walk-In Booking** ([/staff/book](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/staff/book/page.tsx)) | Patient search by MRN/phone/name, active treatment plans, visit history. | Register new walk-in patient and book appointment. | `User`, `Treatment`, `Appointment`; `/api/admin/walk-in/search`, `/api/admin/walk-in`, `/api/patients/:id/history`. |
| **Appointments** ([/staff/appointments](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/staff/appointments/page.tsx)) | Appointments table & schedule. | Change status, reschedule, checkout, send precautions. | `Appointment`; `/api/appointments/*`. |
| **Waitlist** ([/staff/waitlist](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/staff/waitlist/page.tsx)) | Waitlist queue with preferred dates/slots. | Add waitlist entry, update status, trigger slot notification. | `WaitlistEntry`; `/api/waitlist/*`. |
| **Lab Orders** ([/staff/lab-orders](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/staff/lab-orders/page.tsx)) | Lab orders list (work type, lab name, expected date, status). | Update order status (e.g., mark Received/Delivered). Cannot create or delete lab orders. | `LabOrder`; `PATCH /api/lab-orders/:id`. |
| **Patients Directory & Profile** (`/staff/patients`, `/staff/patients/[id]`) | Patient directory, medical alerts, allergies/medications, consent forms, prescriptions (read-only). | Register patient, update safety/profile, restore archived patient, record consent forms. Cannot archive patient, issue prescriptions, issue refunds, or view/upload private files. | `User`, `ConsentForm`, `Prescription`; `/api/patient-records/:id`, `/api/consents`. |
| **Doctor on Duty** ([/staff/doctors](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/staff/doctors/page.tsx)) | Lead doctor's credentials, specialty, operatory, schedule, fee, today's patient count. | View status and open quick booking modal. | `Doctor`, `Appointment`; `GET /api/doctors`, `GET /api/appointments?filter=today`. |
| **Daily Closing** ([/staff/closing](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/app/staff/closing/page.tsx)) | End-of-day cash count form (expected cash vs actual counted cash, variance). | Submit daily cash closing for Admin approval. Cannot approve/lock or reopen closings. | `DailyClosing`, `Payment`; `GET/POST /api/closing/submit`. |

---

## 8. Role Comparison

> **In simple words:** Only **Admin** and **Receptionist (`STAFF`)** can log into the web dashboard. **Patients** interact via the public website and WhatsApp bot, and there is no separate **Doctor** login—the lead doctor uses the `ADMIN` account.

| Feature / Capability | Admin (`ADMIN`) | Receptionist (`STAFF`) | Patient (`PATIENT`) | Bot (`n8n`) |
| :--- | :---: | :---: | :---: | :---: |
| Web Dashboard Login (`/login`) | ✅ | ✅ | ❌ (Blocked → WhatsApp) | ❌ (Bearer key) |
| Public Booking (`POST /api/appointments`) | ✅ | ✅ | ✅ | ✅ (`/api/bot/book-appointment`) |
| Walk-In & Desk Booking | ✅ | ✅ | ❌ | ❌ |
| Appointment Status & Reschedule | ✅ | ✅ | ❌ (Via WhatsApp bot) | ✅ (`/api/bot/*`) |
| Checkout & Record Payments | ✅ | ✅ | ❌ | ❌ |
| Issue Refunds (`/api/refunds`) | ✅ | ❌ | ❌ | ❌ |
| Clinical Notes & Odontogram | ✅ | ❌ (`POST` Admin-only) | ❌ | ❌ |
| Issue Prescriptions | ✅ | ❌ (View only) | ❌ | ❌ |
| Digital Consent Forms | ✅ | ✅ | ❌ | ❌ |
| Private Patient Files & Before/After | ✅ | ❌ | ❌ | ❌ |
| Archive / Delete Patient | ✅ | ❌ | ❌ | ❌ |
| Waitlist Management | ✅ | ✅ | ❌ | ❌ |
| Lab Orders (Create / Delete) | ✅ | ❌ (Status update only) | ❌ | ❌ |
| Daily Closing (Submit) | ✅ | ✅ | ❌ | ❌ |
| Daily Closing (Approve / Reopen / Export) | ✅ | ❌ | ❌ | ❌ |
| Expenses, Profit & Aging Reports | ✅ | ❌ | ❌ | ❌ |
| Treatments, Staff, Settings, Recalls, Backup | ✅ | ❌ | ❌ | ❌ |

---

## 9. User Flows

> **In simple words:** Below are the three main journeys through the system: a patient booking online, a receptionist checking in and checking out a patient, and an admin managing clinical care and closing the books.

### 1. Patient Booking an Appointment
1. Patient visits `/` or `/services/[id]` and fills out `BookingForm` ([frontend/components/BookingForm.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/components/BookingForm.tsx)).
2. Selecting a treatment and date triggers `GET /api/appointments/availability` to fetch open slots (checking `SystemSettings`, `ClinicHoliday`, `Doctor` leave, and existing `Appointment` records).
3. Patient submits name, phone, email (optional), and notes to `POST /api/appointments`.
4. Backend creates/links the `User` (`PATIENT`), assigns a `patientCode`, creates the `Appointment`, syncs to Google Calendar (if connected), sends an email confirmation (if SMTP configured), and dispatches a WhatsApp confirmation webhook to n8n (`dispatchN8nBookingWebhook`).

### 2. Receptionist Handling a Patient
1. Receptionist logs in at `/login` → redirected to `/staff`.
2. For walk-ins, Receptionist opens `/staff/book`, searches by phone/MRN (`GET /api/admin/walk-in/search`) or registers a new patient (`POST /api/admin/walk-in`).
3. On `/staff` or `/staff/appointments`, Receptionist marks the patient `ARRIVED`, then `IN_PROGRESS` (`PATCH /api/appointments/:id/status`).
4. After the visit, Receptionist clicks **Checkout**, enters payment amount/method/discount (`checkoutAppointment`), marking the appointment `COMPLETED` and creating a `Payment` record.
5. At end of day, Receptionist opens `/staff/closing`, counts cash, and submits via `POST /api/closing/submit`.

### 3. Admin Managing the Clinic
1. Admin logs in at `/login` → redirected to `/admin`.
2. Reviews revenue KPIs, charts, and `NeedsAttentionCard`.
3. Opens `/admin/patients/[id]` to record `ClinicalNote` + `OdontogramChart`, issue `Prescription` (with allergy checks), upload X-rays (`PatientFile`), or create multi-session `PatientTreatment` plans.
4. Reviews `/admin/revenue`, `/admin/expenses`, approves/locks `/admin/closing`, manages staff in `/admin/staff`, and configures clinic rules/holidays/calendar sync in `/admin/settings`.

### Booking & Desk Checkout Sequence Diagram

```mermaid
sequenceDiagram
    actor Patient
    participant Web as Next.js Frontend
    participant API as Express Backend
    participant DB as PostgreSQL
    participant n8n as n8n / WhatsApp

    Patient->>Web: Select treatment & date
    Web->>API: GET /api/appointments/availability
    API->>DB: Query settings, holidays, doctor leave, appointments
    DB-->>API: Busy intervals
    API-->>Web: Available time slots
    Patient->>Web: Submit BookingForm
    Web->>API: POST /api/appointments
    API->>DB: Upsert Patient + Create Appointment
    API->>n8n: POST webhook (WhatsApp confirmation)
    API-->>Web: 201 Created (appointment + patientCode)
    Web-->>Patient: Show confirmation
```

---

## 10. Security Review

> **In simple words:** The app has strong password hashing, account lockout protection, HTTP-only session cookies, and role checks on routes. However, there are a few important security issues found in the code—most notably hardcoded secrets in `docker-compose.yml` and `cron.routes.ts`, an overly permissive CORS setting on the Express server, and an in-memory rate limiter that resets on server restart.

### Implemented Security Controls
- **Password Hashing:** `bcryptjs` with cost factor `12` in [backend/src/lib/auth.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/lib/auth.ts) (and `10` in [backend/src/lib/security.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/lib/security.ts) & `seed.ts`).
- **Token Handling:** HS256 JWTs signed via `jose` (`JWT_SECRET_KEY` min 32 chars enforced at startup in [backend/src/lib/auth.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/lib/auth.ts)), stored in `httpOnly` cookies (`session` 1h, `refreshToken` 1d), with `tokenVersion` revocation on password change.
- **Brute-Force Protection:** Database-backed `LoginAttempt` lockout in [backend/src/lib/loginLockout.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/lib/loginLockout.ts) (5 email failures or 20 IP failures → 15-minute lockout) + `AuditLog` tracking.
- **Input Validation:** Zod schemas validate inputs on both frontend (`frontend/lib/validations/*`) and backend (`backend/src/routes/*`).
- **Security Headers:** `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Strict-Transport-Security`, `Referrer-Policy`, `Permissions-Policy`, and `Content-Security-Policy` applied in [frontend/middleware.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/middleware.ts).

### Vulnerabilities & Risks Found

| Severity | Finding | Exact Location |
| :--- | :--- | :--- |
| **High** | **Hardcoded credentials & secrets in `docker-compose.yml`** (`DATABASE_URL` password, `JWT_SECRET_KEY`, `N8N_SECRET_KEY`). | [docker-compose.yml](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/docker-compose.yml#L13-L18) |
| **High** | **Hardcoded fallback secret in cron auth** (`'elite-dental-n8n-bot-secret-key-2026'`), allowing anyone who reads the repo to trigger cron endpoints if `N8N_SECRET_KEY` is unset or as a fallback. | [backend/src/routes/cron.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/cron.routes.ts#L10-L23) |
| **High** | **Permissive CORS with `credentials: true`**: The Express CORS `origin` callback executes `callback(null, true)` in its `else` branch, allowing any origin to make credentialed requests. | [backend/src/index.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/index.ts#L43-L48) |
| **Medium** | **Unreachable API auth logic in Next.js middleware**: `frontend/middleware.ts` returns early at line 132 for all `/api/*` requests, leaving lines 136 and 168–285 dead code for API routes (mitigated because individual Next.js API routes call `requireActionRole`, and Express routes call `requireAuth`/`requireRole`). | [frontend/middleware.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/middleware.ts#L104-L133) |
| **Medium** | **In-memory rate limiting**: Both Express ([backend/src/lib/rateLimit.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/lib/rateLimit.ts)) and Next.js ([frontend/lib/rateLimit.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/lib/rateLimit.ts)) use an in-memory `Map` (even though `@upstash/ratelimit` is installed in `package.json`), which clears on restart and does not share state across instances. | [backend/src/lib/rateLimit.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/lib/rateLimit.ts) |
| **Medium** | **CSP allows `'unsafe-inline'` and `'unsafe-eval'`** (noted by existing TODOs). | [frontend/middleware.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/middleware.ts#L62-L80) |
| **Low** | **`cookies.txt` committed/present in project root**, plus `.env` files present in `backend/` and `frontend/` (ensure `.gitignore` excludes them in production). | [cookies.txt](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/cookies.txt) |

---

## 11. How to Run the Project

> **In simple words:** To run the clinic website locally, you need Node.js, `pnpm`, and a PostgreSQL database. After configuring your environment variables (database URL, secret keys, etc.), you install dependencies, run the database migrations and seed script, and start both the frontend and backend together.

### Prerequisites
- **Node.js** (v20+, matching [backend/Dockerfile](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/Dockerfile))
- **pnpm** (`pnpm@10.34.4` per [package.json](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/package.json))
- **PostgreSQL** database server
- *(Optional)* **Docker & Docker Compose** (for containerized backend), **n8n** (for WhatsApp bot/webhooks), **Google Cloud OAuth credentials** (for Calendar sync), **SMTP credentials** (for emails)

### Required Environment Variables (Names Only)
- **Backend (`backend/.env`):** `PORT`, `DATABASE_URL`, `JWT_SECRET_KEY` (min 32 chars), `FRONTEND_URL`, `NEXT_PUBLIC_APP_URL`, `N8N_SECRET_KEY`, `N8N_WEBHOOK_URL`, `N8N_BOOKING_WEBHOOK_URL`, `LOG_LEVEL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` *(optional SMTP: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`; optional cron: `CRON_SECRET`)*.
- **Frontend (`frontend/.env`):** `DATABASE_URL`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_APP_URL`, `JWT_SECRET_KEY`, `N8N_SECRET_KEY`, `N8N_WEBHOOK_URL`, `N8N_BOOKING_WEBHOOK_URL`.

### Install & Run Commands

```bash
# 1. Install all monorepo dependencies
pnpm install

# 2. Generate Prisma Client
pnpm run db:generate

# 3. Apply database migrations (from backend/)
pnpm --filter backend exec prisma migrate deploy

# 4. Seed initial Admin, Staff, Treatments, and SystemSettings
pnpm run db:seed

# 5. Start both Frontend (port 3000) and Backend (port 4000) in development mode
pnpm run dev
```

*(Or run individually: `pnpm run dev:backend` and `pnpm run dev:frontend`. Build for production with `pnpm run build`.)*

### Default Seeded Login Credentials
From [backend/prisma/seed.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/prisma/seed.ts):
- **Admin:** `admin@elitedental.com` / `admin123`
- **Staff (Receptionist):** `staff1@elitedental.com` / `staff123`

---

## 12. Gaps and Recommendations

> **In simple words:** The core clinic workflow is very solid, but there are a few broken/deprecated buttons left in the UI (such as the old medical record and payment toggle dialogs), some security hardening needed before going live (removing hardcoded secrets and locking down CORS), and a few missing clinic features like online payments and active inventory tracking.

### Missing Features for a Dental Clinic System
1. **Online Payment Gateway Integration:** No Stripe, JazzCash API, EasyPaisa API, or PayFast integration for online booking deposits or invoice links.
2. **Active Inventory & Stock Deduction UI:** `Inventory` table and `/api/inventory` exist, but `/admin/inventory` redirects to `/admin` and is absent from the sidebar.
3. **Automated Scheduled Cron Runner:** `/api/cron/mark-missed` exists but relies on an external scheduler (e.g., n8n or server cron) to be called periodically.
4. **Patient Self-Service Portal:** Intentionally deprecated in favor of WhatsApp, so patients cannot view past receipts, prescriptions, or X-rays on the web.

### Bugs, Incomplete Code, TODOs & Bad Practices Found
- **Dead UI calls to HTTP 410 endpoints:**
  - [AddRecordDialog.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/components/admin/patients/AddRecordDialog.tsx) still calls `POST /api/medical-records`, which returns `410 Gone` ([medical-records.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/medical-records.routes.ts)).
  - [PaymentStatusToggle.tsx](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/components/admin/patients/PaymentStatusToggle.tsx) still calls `PATCH /api/appointments/:id/payment`, which returns `410 Gone` ([appointments.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/appointments.routes.ts)).
- **Cron route with space in URL:** `/api/cron/mark-Not Visited` in [cron.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/cron.routes.ts) contains a literal space.
- **Unreachable middleware code & TODOs:** [frontend/middleware.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/middleware.ts) has unreachable API auth logic after line 132 and two `TODO` comments for strict CSP nonces.
- **Empty directory:** `frontend/app/api/admin/live-sync` is an empty folder.
- **Dual Prisma schema/seed copies:** Both `backend/prisma/` and `frontend/prisma/` maintain copies of `schema.prisma` and `seed.ts`, risking drift if one is edited without the other.

### Prioritized Recommendations

| Priority | Recommendation |
| :--- | :--- |
| **High** | Remove hardcoded secrets from [docker-compose.yml](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/docker-compose.yml) and remove the fallback secret string from [cron.routes.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/routes/cron.routes.ts); rotate `JWT_SECRET_KEY`, `N8N_SECRET_KEY`, and DB passwords before production deploy. |
| **High** | Fix CORS in [backend/src/index.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/backend/src/index.ts) so unknown origins are rejected (`callback(new Error('Not allowed by CORS'))`) instead of allowed with `credentials: true`. |
| **High** | Remove or replace dead `AddRecordDialog.tsx` and `PaymentStatusToggle.tsx` components so staff/admin never hit `410 Gone` errors. |
| **Medium** | Clean up dead API auth code in [frontend/middleware.ts](file:///media/loadex/DATA1/root/Jalil/dental-appointment-booking/frontend/middleware.ts) and replace in-memory rate limiting with `@upstash/ratelimit` (already in `package.json`). |
| **Medium** | Consolidate `backend/prisma` and `frontend/prisma` to a single source of truth, and remove unused `frontend/app/api/admin/live-sync` and `cookies.txt`. |
| **Low** | Re-enable or remove the unused `Inventory` module (`/admin/inventory`, `InventoryManager.tsx`), implement CSP nonces, and rename `/api/cron/mark-Not Visited` to a URL-safe slug. |
