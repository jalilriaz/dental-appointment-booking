# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Management system and public website for a dental clinic (Elite Dental Centre). pnpm + Turbo monorepo with two packages: `frontend` (Next.js 16, App Router, port 3000) and `backend` (Express, port 4000), both on PostgreSQL through Prisma.

## Commands

Run from the repo root unless noted.

```bash
pnpm dev                 # both servers (dev:frontend / dev:backend for one)
pnpm build               # both
pnpm db:generate         # regenerate all Prisma clients
pnpm --filter backend prisma:migrate   # create/apply a migration
pnpm db:seed             # seed
pnpm db:feed             # load demo data
pnpm db:clean            # DELETES data
pnpm --filter backend lint             # this is `tsc --noEmit`
pnpm --filter backend exec tsc --noEmit
pnpm --filter frontend exec tsc --noEmit   # takes a few minutes
pnpm --filter frontend run lint        # currently broken, see below
pnpm --filter frontend run build
pnpm test:routes         # route auth check, see below
pnpm test:money          # money rules on a disposable database, see below
```

Frontend tests (from `frontend/`; there is no `test` script, and tests use `node:test`):

```bash
pnpm exec tsx --test lib/services/__tests__/*.test.ts
pnpm exec tsx --test lib/services/__tests__/money.test.ts                  # one file
pnpm exec tsx --test --test-name-pattern="refund limit" lib/services/__tests__/money.test.ts   # one test
```

Before calling a change done, run the frontend `tsc --noEmit` and `run lint`. Lint currently only prints ESLint's help (ESLint 4 and no config file), so say that it checked nothing rather than reporting a pass. `pnpm test:money` (scenarios in `frontend/tests/money/`) is the check to run after changing checkout, invoicing, plans, discounts or receivables. It copies the local schema into `<db>_moneytest`, starts a backend on port 4100 and drops the database afterwards. Note that `lib/services/__tests__` write to whatever `DATABASE_URL` points at.

The backend has no tests of its own. `.github/workflows/ci.yml` uses `npm` at the root and does not match this pnpm workspace, so don't treat it as the source of truth.

Env files are `backend/.env` and `frontend/.env`. Both need `DATABASE_URL` and the same `JWT_SECRET_KEY` (at least 32 characters); the frontend also uses `NEXT_PUBLIC_API_URL`. Emailed links are built from `FRONTEND_URL` / `NEXT_PUBLIC_APP_URL`, never from the request. In production the backend trusts one proxy for the client address; set `TRUST_PROXY_HOPS` if that is wrong.

## Architecture

### Two API layers, plus direct database access

A feature can live in any of three places, so find which one before editing:

1. **Express routers** (`backend/src/routes/*.routes.ts`, mounted in `backend/src/index.ts`): auth (login, password flows), appointments and booking, patients, patient treatments, treatments, doctors, settings, inventory, uploads, cron, contact.
2. **Next route handlers** (`frontend/app/api/**/route.ts`): mostly the finance, clinical-record and operations modules (invoices, closing, expenses, refunds, reports, lab orders, prescriptions, files, waitlist, staff accounts). Their logic is in `frontend/lib/services/`.
3. **Server components and server actions** (`app/**/page.tsx`, `app/actions/`) query Prisma directly, via `lib/data/`.

How client requests reach them:

- `fetchApi()` (`frontend/lib/api-client.ts`) calls Express directly at `NEXT_PUBLIC_API_URL`.
- A relative `fetch("/api/...")` hits the Next handler if one exists, otherwise the `fallback` rewrite in `next.config.ts` proxies it to Express.

Some path prefixes (`/api/settings`, `/api/admin`, `/api/notifications`, `/api/staff`) exist in both layers with different subpaths.

### Auth

Express issues a JWT in the `session` cookie; both apps verify it with the shared secret and re-read the user to check `isActive`, `deletedAt` and `tokenVersion`. Roles are `ADMIN`, `STAFF`, `DOCTOR`, `PATIENT`.

- Express: `requireAuth` then `requireRole(...)` from `middleware/auth.middleware.ts`.
- Next pages: `requireRole`; handlers and actions: `requireActionRole` (`lib/auth/permissions.ts`). Doctor-scoped data also needs `requireDoctorContext` and the checks in `lib/auth/doctorScope.ts`.

**`frontend/middleware.ts` does not authorize API requests.** It returns right after rate limiting for anything under `/api`, so the role rules further down only take effect for UI pages. Every API handler must check auth itself.

`pnpm test:routes` statically scans both layers for handlers missing an auth check (it looks for those helper names near the top of each handler). Intentionally public routes go in `scripts/public-routes-allowlist.json`. If both servers are running it also logs in as each role and checks a status-code matrix in `scripts/test-routes.mjs`.

`/reception/*` is an alias of `/staff/*`.

### Duplicated code between packages

There is no shared package.

- `backend/prisma/schema.prisma` and `frontend/prisma/schema.prisma` are identical copies; change both. The backend one generates clients into `backend/src/generated/client`, `frontend/src/generated/client` and `frontend/node_modules/.prisma/client`.
- Add migrations only in `backend/prisma/migrations`; the frontend migration folder is stale. The history starts at `20270101000000_baseline`; the no-overlap constraint at the end of it is hand-written SQL that `schema.prisma` cannot express. A database created before the baseline has to adopt it (`docs/MIGRATIONS-baseline.md`) before `migrate dev` or `migrate deploy` is run on it.
- Generated clients are committed. Frontend code imports enums and types from `@/src/generated/client`.
- Many files in `frontend/lib/` have a twin in `backend/src/lib/`. Some are identical (e.g. `timezone.ts`, `validation.ts`, `time-slots.ts`), others have diverged (e.g. `auth.ts`, `booking-utils.ts`). Check the twin when changing one.
- Zod is v4 in the frontend and v3 in the backend.

### Domain rules

- All booking goes through `createAppointment` in `backend/src/lib/bookingService.ts`, which runs in a transaction with a per-doctor Postgres advisory lock. Don't create appointments by another path.
- Clinic time is Asia/Karachi (UTC+5) regardless of server timezone. Use `lib/timezone.ts`, `lib/karachi-date.ts` and `parseKarachiDateTime`, not local `Date` arithmetic. The clinic is closed on Sundays.
- Booking rules (slot length, default 10 minutes; booking horizon; advance notice; buffers) come from the `SystemSettings` row with id `"settings"`.
- Money and booking calculations are kept in pure modules (`moneyMath.ts`, `invoiceMath.ts`, `bookingRuleMath.ts`), which is what the tests cover.
- The backend process itself schedules the midnight job that marks past appointments as not visited.

### UI

Role portals are `app/admin`, `app/staff` and `app/doctor`; their screens are mostly in `frontend/features/<module>/`, shared pieces in `components/`. Tailwind v4 is configured in `app/globals.css`. `app/site/` is a separate marketing site with its own `elite-site.css`, data in `lib/elite-site/` and components in `components/elite-site/`.

## Brand design rules

These are strict for all new and edited UI. The brand is black, white and gold, matching `/site`. Older portal code does not fully comply (many `slate-*` classes remain), so don't copy its colors.

### Color tokens

Defined in `frontend/app/globals.css`; prefer the token class (`bg-card`, `border-border`, `text-muted-foreground`) over a raw hex.

| Use | Value |
|---|---|
| Canvas / card | `#FAFAF9` / `#FFFFFF` |
| Ink and dark chrome | `#111111`, sidebar `#0A0A0A` |
| Brand gold (on dark surfaces) | `#FFD700`, secondary `#F5C400` |
| Gold text on light surfaces | `#9A6B00` or `#8A5E00` (`#FFD700` is unreadable there) |
| Focus ring, chart gold | `#CA8A04` |
| Soft gold wash | `#FFFDF2` |
| Muted surface / muted text | `#F5F3EE` / `#525252` |
| Borders | `#E7E2D8`, gold-tinted `#EADBC1` |

- No `slate-*` (cool blue-gray). Use the warm neutrals above.
- No `indigo-*`, `purple-*`, `violet-*`, `sky-*` or `cyan-*`.
- Other hues are for status only: green = paid/completed, amber = pending, red = cancelled/alert.

### Typography

- **Cinzel**: page titles and headings, including portal `PageHeader` titles (`font-[family-name:var(--font-cinzel)]`).
- **Poppins**: all body and UI text (the default `font-sans`).
- **Cormorant Garamond**: quotes on `/site` only.

### Card borders

- Portals and auth: `rounded-2xl border border-[#EADBC1]` (or `border-[#E7E2D8]`). Never `border-slate-*`, and don't mix in `rounded-xl` or `rounded-3xl`.
- `components/ui/card.tsx` defaults to `rounded-xl`, so pass `rounded-2xl`.
- `/site`: gold hairline, `rgba(255, 215, 0, 0.3)`.

## Booking channels

**WhatsApp and website booking channels are removed.** Don't build or restore online self-booking, a WhatsApp bot or an n8n integration. Appointments are created only by signed-in admin and staff (`POST /api/admin/walk-in`) and by doctors for follow-ups (`POST /api/appointments/doctor-book`). There is no public booking endpoint; public "Book" controls open a `wa.me` chat or a phone call.

- `wa.me` click-to-chat links stay. They open a chat and are not a booking channel.
- Keep the `WHATSAPP_BOT` and `WEBSITE` enum values and the `NotificationLog` table for historical rows. Email notifications stay.
- The WhatsApp bot and n8n code is gone (backup branch `backup/whatsapp-n8n-integration`, tag `v1-with-whatsapp-n8n`).
- The `isPublicChannel` branches in `bookingService.ts` and the "advance notice" setting are no longer reachable; optional cleanup is listed in `docs/PLAN-remove-website-booking.md`.

The many `*-plan.md` and report files at the root and in `docs/` are historical planning notes; verify against the code.
