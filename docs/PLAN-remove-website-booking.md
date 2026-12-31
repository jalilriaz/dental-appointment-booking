# Plan: Remove Website Self-Booking

Status: UI and API removal done on branch `feat/elite-dental-website`, 2026-12-31. The "Cleanup that becomes possible" section is not done. The tables below describe the code as it was before the change.

After this change only signed-in staff and admin (and doctors, for follow-ups) can create appointments. Visitors are sent to a `wa.me` chat or a phone call.

## What stays working

| Flow | Endpoint |
|---|---|
| Walk-in booking (`/admin/walk-in`, `/admin/book`, `/staff/book`) | `POST /api/admin/walk-in` |
| Schedule next session dialog, checkout follow-up (`app/actions/billing.ts`) | `POST /api/admin/walk-in` |
| Doctor follow-up | `POST /api/appointments/doctor-book` |
| Reschedule | `PATCH /api/appointments/:id/reschedule` |

None of these uses `POST /api/appointments` or `BookingForm`. `createAppointment` stays, with the two walk-in/doctor callers.

## Entry points and replacements

### Live UI (a visitor can open the form today)

| Entry point | Shown on | Replacement |
|---|---|---|
| `components/AppointmentCtaBanner.tsx`: "Book Online" button and dialog | `/`, `/about`, `/services`, `/doctors`, `/contact` | Delete the button and dialog. Put a "Call us" (`tel:`) button beside the existing "Book Appointment on WhatsApp". Change "Instant WhatsApp Confirmation", since nothing confirms automatically. Keep `id="book"` on the section: `Footer.tsx` (`/#book`) and `SmileShowcase.tsx` (`#book`) link to it. |
| `components/AboutHero.tsx`: "Book Appointment" button and dialog | `/about` | Replace with a WhatsApp link (`getWhatsAppBookingUrl()`); the phone link is already next to it. |

### Dead code (nothing opens it)

| Code | Why it is dead | Action |
|---|---|---|
| Booking dialog in `components/AboutClient.tsx` | `openBooking` is never called | Delete state, effect and dialog |
| Booking dialog in `app/services/ServicesClient.tsx` | `openBookingModal` is never called | Delete state, function and dialog |
| `components/shared/DeskBookingClient.tsx`, `app/staff/book/StaffBookingClient.tsx` | No page imports them (`/staff/book` renders `WalkInRegistration`) | Delete both |
| `components/BookingForm.tsx` | All its users are removed above | Delete |

### Wording

| Where | Change |
|---|---|
| `components/ContactHero.tsx`, step 1 "Book Online" (and the phone mock-up) | "Message or call us" |
| `components/Footer.tsx`, "Online Appointment Booking" | "Book an Appointment" |
| `app/page.tsx` FAQ, "or book online for same-day priority clinical triage" | "or call us" |

The other "Book" buttons (`Navbar.tsx`, `services/[id]`, `/site`) already open `wa.me` and need no change.

### API (callable directly, even with every button gone)

| Route (`backend/src/routes/appointments.routes.ts`) | Today | Change |
|---|---|---|
| `POST /api/appointments` | Anonymous; creates a `WEBSITE` appointment and a patient record | Delete the handler. Its only caller in this repo is `BookingForm`. |
| `GET /api/appointments/availability` | Anonymous; returns free slots | Require `ADMIN`, `STAFF` or `DOCTOR`. The staff time-slot picker sends the session cookie already. |

Then:

- `scripts/public-routes-allowlist.json`: remove both routes.
- `frontend/middleware.ts`: remove both from the public list and fix the comments.
- Delete imports and `bookingSchema` copies that end up unused.

## Cleanup that becomes possible

Do this as a second commit, so the removal stays easy to review.

- `bookingService.ts`: the `isPublicChannel` branches (`showOnWeb` filter, advance notice) can no longer be reached.
- "Advance notice" in `features/polish/BookingRulesCard.tsx` and the settings screen has no effect any more. Hide it; keep the database column.
- `maxBookingDaysAhead` still applies to staff bookings. Keep it.

## Keep

- `WEBSITE` and `WHATSAPP_BOT` enum values, historical rows, and the `bookedBy` labels and reports. No migration.
- `showOnWeb` on treatments: it still controls what the public catalogue lists.
- Public `GET /api/treatments`, `GET /api/doctors`, `GET /api/settings/public`.
- The contact form (`POST /api/contact`): it emails an inquiry and creates no appointment.
- Confirmation emails.

## Order and verification

1. UI changes and deletions.
2. API changes, allowlist and middleware.
3. Cleanup.
4. Update the booking section of `CLAUDE.md`.

Checks:

- `pnpm --filter backend exec tsc --noEmit` and `pnpm --filter frontend exec tsc --noEmit`
- `pnpm test:routes`, with both servers running for the role matrix
- `pnpm --filter frontend run build`
- Signed out: `POST /api/appointments` returns 404, `GET /api/appointments/availability` returns 401
- Signed in: walk-in (new and returning patient), schedule next session, doctor follow-up, reschedule, and each time-slot picker
- Public pages: every "Book" control opens WhatsApp or a call

## Decisions to confirm

1. **"Book on WhatsApp" links.** This plan treats them as chat links that stay, as `PLAN-remove-whatsapp-n8n.md` does. Staff then enter the appointment by hand.
2. **External callers.** Anything outside this repo that posts to `POST /api/appointments` will stop working.

## Not part of this change

`POST /api/auth/register-request` lets anyone create a patient account and has no caller in the frontend. It does not book anything, but is worth reviewing separately.
